# Android ネイティブビルド環境 構築手順書 (Cloud Build)

> 本書は、姉妹プロジェクト([mxl00474/VoiceTranscript](https://github.com/mxl00474/VoiceTranscript))で実績のある
> Google Cloud Build を用いた Android ネイティブビルド(APK/AAB 生成)の仕組みを、本プロジェクト向けにゼロから
> 構築する手順をまとめたものです。

## 概要

| 項目 | 内容 |
|------|------|
| 目的 | ネイティブビルド(APK/AAB生成)をCloud Build上で実行する。EAS Build(Expoのクラウドビルドサービス)はビルドキュー待ちが発生しやすいため、待ち時間を避けたい本番リリース時にCloud Buildを使う |
| 課金方針 | ビルド実行時間(vCPU分)のみの従量課金。VMやディスクを常設しない |
| トリガー | **`main` ブランチへのマージ(push)時のみ**(`mobile/**` に変更がある場合)、または `workflow_dispatch`(手動実行)。姉妹プロジェクトは `develop` へのマージ毎に実行するが、本プロジェクトは本番リリース用途に限定し、日常の `develop` 開発では実行しない(コスト・待ち時間を抑える方針) |
| 成果物 | APK(実機確認用)・AAB(ストア提出用)をGitHub Actionsのアーティファクトとしてダウンロード可能にする |
| ワークフローファイル | `.github/workflows/android-cloud-build.yml`(リリースビルド、`main` 限定)/ `.github/workflows/android-dev-client-build.yml`(開発ビルド、手動実行専用) |

### 全体アーキテクチャ

```mermaid
sequenceDiagram
    participant Dev as 開発者
    participant GHA as GitHub Actions<br/>(ubuntu-latest)
    participant CB as Cloud Build<br/>(ビルド専用コンテナ、実行時のみ起動)
    participant SM as Secret Manager
    participant GCS as GCS<br/>(キャッシュ/成果物)
    participant Artifact as Actions Artifact

    Dev->>GHA: develop → main へのマージ(mobile/**の変更) / 手動実行
    GHA->>CB: gcloud builds submit --config=cloudbuild/android/cloudbuild.yaml
    CB->>GCS: Gradle/npmキャッシュを復元
    CB->>SM: 署名用keystoreと各種パスワードを取得
    CB->>CB: expo prebuild + ./gradlew assembleRelease/bundleRelease
    CB->>GCS: 更新後キャッシュとAPK/AABを保存
    CB-->>GHA: ビルド完了(成功/失敗)
    GHA->>GCS: 成果物(APK/AAB)をダウンロード
    GHA->>Artifact: APK/AABをアップロード
    Dev->>Artifact: Actions実行結果画面からダウンロード
```

Cloud Buildはビルド実行中のみリソースを確保するサーバーレスモデルのため、VMのように「停止し忘れる」「ディスクだけ残る」という事故が構造的に起こらない。無料枠(1日あたり一定のビルド分数)を超えた分のみ従量課金される。

---

## 前提条件

- Google Cloudアカウント(課金アカウントを保有・作成できること)
- ローカル環境に`gcloud` CLIがインストール済み、かつGCPへの認証(`gcloud auth login`)が完了していること
- リリース署名用のkeystoreファイル(`release.keystore`)を手元に用意できること(未作成の場合は「手順4」の「新規作成」を参照)
- GitHubリポジトリの`Settings > Secrets and variables > Actions`を編集できる権限(Admin)を持っていること
- **`mobile/app.json` に Android のパッケージ名(`expo.android.package`、例: `com.example.repeatingrecorder` 形式の逆ドメイン表記)が設定済みであること**。`npx expo prebuild --platform android` はパッケージ名が未設定だと失敗するため、本書の手順に着手する前にアプリ側の設定として追加しておくこと(未設定の場合は `mobile/app.json` の `expo.android` に `"package": "<逆ドメイン形式のパッケージ名>"` を追加する)

---

## 手順1: 必要なAPIの有効化

```bash
PROJECT_ID=repeatingrecorder-build

gcloud projects create $PROJECT_ID --name="RepeatingRecoder Build"
gcloud config set project $PROJECT_ID
```

Google Cloud Console(https://console.cloud.google.com/billing )で、作成したプロジェクトに課金アカウントをリンクし、予期しない課金を防ぐため予算アラートの設定を推奨する。

```
Console: 課金 > 予算とアラート > 予算を作成
例: 月額上限 ¥500 を設定し、50%/80%/100%到達時にメール通知
```

必要なAPIを有効化する:

```bash
gcloud services enable \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  secretmanager.googleapis.com \
  storage.googleapis.com \
  iam.googleapis.com
```

---

## 手順2: Androidビルド用コンテナイメージの作成

JDK17・Android SDK・Node.jsを含むビルド用イメージを Artifact Registry に登録する。定義は`cloudbuild/android/Dockerfile`。

```bash
PROJECT_ID=repeatingrecorder-build
REGION=asia-northeast1

# Artifact Registryリポジトリを作成(Dockerイメージ格納用)
gcloud artifacts repositories create android-build \
  --repository-format=docker \
  --location=$REGION \
  --project=$PROJECT_ID

# イメージをビルドしてpush(ローカルDocker不要、Cloud Build自体でビルドする)
gcloud builds submit cloudbuild/android \
  --tag=${REGION}-docker.pkg.dev/${PROJECT_ID}/android-build/android-builder:latest \
  --project=$PROJECT_ID
```

> 📌 `cloudbuild/android/Dockerfile`(Android SDKバージョンやNode.jsバージョン)を変更した場合、このコマンドを再実行してイメージを更新すること。

---

## 手順3: キャッシュ・成果物・ソース転送用GCSバケットの作成

```bash
PROJECT_ID=repeatingrecorder-build
REGION=asia-northeast1

# Gradle/npmキャッシュの保存用
gcloud storage buckets create gs://repeatingrecorder-build-android-cache \
  --project=$PROJECT_ID \
  --location=$REGION \
  --uniform-bucket-level-access

# ビルド成果物(APK/AAB)の一時保管用
gcloud storage buckets create gs://repeatingrecorder-build-android-artifacts \
  --project=$PROJECT_ID \
  --location=$REGION \
  --uniform-bucket-level-access

# gcloud builds submit がソースコード(リポジトリのtarball)をCloud Buildへ渡すための一時置き場
gcloud storage buckets create gs://repeatingrecorder-build-cloudbuild-source \
  --project=$PROJECT_ID \
  --location=$REGION \
  --uniform-bucket-level-access
```

> 📌 `gcloud builds submit`は、`--gcs-source-staging-dir`を指定しない場合、`<プロジェクトID>_cloudbuild`という名前のバケットを自動生成してソースの転送に使おうとする。デフォルトの自動生成バケットにアクセスできないGitHub Actions実行時のエラーを避けるため、本手順書では用途を限定した専用バケット(上記)を明示的に指定する構成にしている。
>
> `gcloud builds submit`はアップロード前に**バケット自体の存在確認**(`storage.buckets.get`)を行う。`roles/storage.objectAdmin`は「オブジェクト(ファイル)」に対する権限(`storage.objects.*`)のみで`storage.buckets.get`を含まないため、これだけでは`storage.buckets.get`が拒否され、`The user is forbidden from accessing the bucket [...]. ... "serviceusage.services.use" ...`という(実態とは異なる原因を示唆する)汎用エラーになる。手順5で`roles/storage.legacyBucketReader`をあわせて付与することで解消する。

成果物バケットは、GitHub Actions Artifactの保持期間(`retention-days: 14`)に合わせてライフサイクルルールで自動削除する(手動でのクリーンアップ漏れによる際限ない容量増加を防ぐ)。

```bash
cat <<'EOF' > /tmp/artifact-lifecycle.json
{
  "rule": [
    { "action": { "type": "Delete" }, "condition": { "age": 14 } }
  ]
}
EOF
gcloud storage buckets update gs://repeatingrecorder-build-android-artifacts \
  --lifecycle-file=/tmp/artifact-lifecycle.json
```

---

## 手順4: 署名用シークレットをSecret Managerに登録

Cloud Buildからは**Secret Manager**経由で署名鍵を読み込む構成にする(`cloudbuild/android/cloudbuild.yaml`の`availableSecrets`参照)。GitHub Secretsには保存しない。

### `release.keystore`が手元にない場合(新規作成)

```bash
keytool -genkeypair -v \
  -keystore release.keystore \
  -alias repeatingrecorder-release \
  -keyalg RSA -keysize 2048 -validity 10000
```

対話式で入力する値がそのまま各シークレットに対応する。

| 入力項目 | 対応するシークレット |
|---|---|
| keystoreパスワード | `KEYSTORE_PASSWORD` |
| `-alias`で指定した値(例: `repeatingrecorder-release`) | `KEY_ALIAS` |
| keystoreパスワードと同じ値 | `KEY_PASSWORD`(JDK9+のPKCS12形式は鍵ごとの個別パスワードを持てないため、keystoreパスワードと同一になる) |

> ⚠️ **公開済みでPlay App Signingを利用していない場合**、`release.keystore`の紛失は致命的(ストア側の署名鍵を変更する手段がない)。日頃からのバックアップ(パスワードマネージャー等の安全な場所)を必ず行うこと。

### Secret Managerへの登録

```bash
PROJECT_ID=repeatingrecorder-build

gcloud secrets create android-keystore-base64 --project=$PROJECT_ID --replication-policy=automatic
base64 -w0 release.keystore | gcloud secrets versions add android-keystore-base64 --project=$PROJECT_ID --data-file=-

gcloud secrets create android-keystore-password --project=$PROJECT_ID --replication-policy=automatic
echo -n "<KEYSTORE_PASSWORDの値>" | gcloud secrets versions add android-keystore-password --project=$PROJECT_ID --data-file=-

gcloud secrets create android-key-alias --project=$PROJECT_ID --replication-policy=automatic
echo -n "<KEY_ALIASの値>" | gcloud secrets versions add android-key-alias --project=$PROJECT_ID --data-file=-

gcloud secrets create android-key-password --project=$PROJECT_ID --replication-policy=automatic
echo -n "<KEY_PASSWORDの値>" | gcloud secrets versions add android-key-password --project=$PROJECT_ID --data-file=-
```

---

## 手順5: サービスアカウント権限の設定

### Cloud Buildの実行用サービスアカウント(新規作成)

ビルド自体を実行するサービスアカウントを新規作成し、Secret Manager・GCS・Artifact Registryへのアクセス権を付与する。

```bash
PROJECT_ID=repeatingrecorder-build
REGION=asia-northeast1

gcloud iam service-accounts create cloud-build-android \
  --project=$PROJECT_ID \
  --display-name="Cloud Build Android runtime"

# Secret Managerからkeystore/パスワードを読み取る権限
for secret in android-keystore-base64 android-keystore-password android-key-alias android-key-password; do
  gcloud secrets add-iam-policy-binding $secret \
    --project=$PROJECT_ID \
    --member="serviceAccount:cloud-build-android@${PROJECT_ID}.iam.gserviceaccount.com" \
    --role="roles/secretmanager.secretAccessor"
done

# キャッシュ・成果物バケットの読み書き権限
gcloud storage buckets add-iam-policy-binding gs://repeatingrecorder-build-android-cache \
  --member="serviceAccount:cloud-build-android@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/storage.objectAdmin"
gcloud storage buckets add-iam-policy-binding gs://repeatingrecorder-build-android-artifacts \
  --member="serviceAccount:cloud-build-android@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/storage.objectAdmin"

# ビルド用コンテナイメージのpull権限
gcloud artifacts repositories add-iam-policy-binding android-build \
  --location=$REGION \
  --project=$PROJECT_ID \
  --member="serviceAccount:cloud-build-android@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/artifactregistry.reader"

# ソース転送用バケットからソースコードを取得する権限
gcloud storage buckets add-iam-policy-binding gs://repeatingrecorder-build-cloudbuild-source \
  --member="serviceAccount:cloud-build-android@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/storage.objectViewer"

# ログ書き込み権限
gcloud projects add-iam-policy-binding $PROJECT_ID \
  --member="serviceAccount:cloud-build-android@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/logging.logWriter"
```

### GitHub Actionsから使うサービスアカウント(新規作成)

GitHub Actionsから`gcloud builds submit`を実行するための専用サービスアカウント。

```bash
PROJECT_ID=repeatingrecorder-build

gcloud iam service-accounts create gha-android-builder \
  --project=$PROJECT_ID \
  --display-name="RepeatingRecoder Android builder (GitHub Actions)"

# Cloud Buildのsubmit・ログ閲覧権限
gcloud projects add-iam-policy-binding $PROJECT_ID \
  --member="serviceAccount:gha-android-builder@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/cloudbuild.builds.editor"

# gcloud builds submit が内部でService Usage APIを呼ぶために必要(バケットのIAMとは別に必須)
gcloud projects add-iam-policy-binding $PROJECT_ID \
  --member="serviceAccount:gha-android-builder@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/serviceusage.serviceUsageConsumer"

# 成果物バケットからのダウンロード権限
gcloud storage buckets add-iam-policy-binding gs://repeatingrecorder-build-android-artifacts \
  --member="serviceAccount:gha-android-builder@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/storage.objectViewer"

# ソース転送用バケットへのアップロード権限(gcloud builds submit がリポジトリのtarballを置く)
gcloud storage buckets add-iam-policy-binding gs://repeatingrecorder-build-cloudbuild-source \
  --member="serviceAccount:gha-android-builder@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/storage.objectAdmin"

# gcloud builds submit がアップロード前に行うバケット存在確認(storage.buckets.get)用。
# roles/storage.objectAdminにはこの権限が含まれないため別途必要
gcloud storage buckets add-iam-policy-binding gs://repeatingrecorder-build-cloudbuild-source \
  --member="serviceAccount:gha-android-builder@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/storage.legacyBucketReader"

# cloud-build-androidサービスアカウントを指定してビルドをsubmitするための権限(actAs)
gcloud iam service-accounts add-iam-policy-binding \
  cloud-build-android@${PROJECT_ID}.iam.gserviceaccount.com \
  --member="serviceAccount:gha-android-builder@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/iam.serviceAccountUser"
```

---

## 手順6: Workload Identity Federationの設定

`gha-android-builder`を鍵ファイルなしでGitHub Actionsから名乗れるようにする。

```bash
PROJECT_ID=repeatingrecorder-build
PROJECT_NUMBER=$(gcloud projects describe $PROJECT_ID --format='value(projectNumber)')

gcloud iam workload-identity-pools create "github-pool" \
  --project=$PROJECT_ID \
  --location="global"

gcloud iam workload-identity-pools providers create-oidc "github-provider" \
  --project=$PROJECT_ID \
  --location="global" \
  --workload-identity-pool="github-pool" \
  --issuer-uri="https://token.actions.githubusercontent.com" \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref" \
  --attribute-condition="assertion.repository=='mxl00474/RepeatingRecoder'"

gcloud iam service-accounts add-iam-policy-binding \
  gha-android-builder@${PROJECT_ID}.iam.gserviceaccount.com \
  --project=$PROJECT_ID \
  --role="roles/iam.workloadIdentityUser" \
  --member="principalSet://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/github-pool/attribute.repository/mxl00474/RepeatingRecoder"
```

> 📌 **`main`ブランチ限定の追加制限(推奨)**: 本プロジェクトのビルドは`main`ブランチへのマージ時のみ実行する運用のため、`attribute.ref`もマッピング済みの`--attribute-mapping`を活かし、認証自体を`main`ブランチからのpushに限定することを推奨する。手動実行(`workflow_dispatch`)は既定でデフォルトブランチ(`main`)から実行されるため、この制限を付けても通常の運用に支障はない。制限する場合は上記`--member`を以下に置き換える:
>
> ```bash
> gcloud iam service-accounts add-iam-policy-binding \
>   gha-android-builder@${PROJECT_ID}.iam.gserviceaccount.com \
>   --project=$PROJECT_ID \
>   --role="roles/iam.workloadIdentityUser" \
>   --member="principalSet://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/github-pool/attribute.repository/mxl00474/RepeatingRecoder/attribute.ref/refs%2Fheads%2Fmain"
> ```
>
> (`/`はURLエンコードして`%2F`にする点に注意)

---

## 手順7: GitHub Actions Secrets/Variablesの設定

`Settings > Secrets and variables > Actions`で設定する。

| 種別 | 名前 | 値 |
|------|------|-----|
| Secret | `GCP_WORKLOAD_IDP` | `projects/<PROJECT_NUMBER>/locations/global/workloadIdentityPools/github-pool/providers/github-provider`(手順6の`PROJECT_NUMBER`) |
| Secret | `GCP_SERVICE_ACCOUNT` | `gha-android-builder@repeatingrecorder-build.iam.gserviceaccount.com` |
| Secret | `SLACK_WEBHOOK_URL`(任意) | `docs/operations/cd-notifications.md`参照 |
| Variable | `GCP_PROJECT_ID` | `repeatingrecorder-build` |
| Variable | `GCP_REGION` | `asia-northeast1` |
| Variable | `CLOUDBUILD_SERVICE_ACCOUNT` | `projects/repeatingrecorder-build/serviceAccounts/cloud-build-android@repeatingrecorder-build.iam.gserviceaccount.com` |
| Variable | `CLOUDBUILD_BUILDER_IMAGE` | `asia-northeast1-docker.pkg.dev/repeatingrecorder-build/android-build/android-builder:latest` |
| Variable | `CLOUDBUILD_CACHE_BUCKET` | `repeatingrecorder-build-android-cache` |
| Variable | `CLOUDBUILD_ARTIFACT_BUCKET` | `repeatingrecorder-build-android-artifacts` |
| Variable | `CLOUDBUILD_STAGING_BUCKET` | `repeatingrecorder-build-cloudbuild-source` |

---

## 手順8: ワークフローの確認

`.github/workflows/android-cloud-build.yml`(リリースビルド)と`.github/workflows/android-dev-client-build.yml`(開発ビルド、実装済み)。ワークフローファイル自体は変更不要だが、実行前に手順1〜7の設定が漏れなく反映されているかをここで確認する。

### トリガー条件

| ワークフロー | きっかけ | 条件 |
|------|------|------|
| `android-cloud-build.yml`(リリースビルド) | `main`ブランチへのpush(マージ含む) | `mobile/**`配下に変更がある場合のみ自動実行。`develop`へのマージでは実行されない |
| `android-cloud-build.yml`(リリースビルド) | 手動実行 | `Actions`タブ → `Android Native Build (Cloud Build)` → `Run workflow` |
| `android-dev-client-build.yml`(開発ビルド) | 手動実行のみ | `Actions`タブ → `Android Dev Client Build (Cloud Build)` → `Run workflow`(ネイティブ依存を変更した時だけ実行すればよい) |

### 実行前チェックリスト(手順1〜7が反映されているか)

ワークフロー内の`${{ secrets.* }}` / `${{ vars.* }}`は、`Settings > Secrets and variables > Actions`に以下がすべて登録されていないと解決できずジョブが失敗する。

| ワークフロー内の参照 | 種別 | 設定元 |
|------|------|------|
| `secrets.GCP_WORKLOAD_IDP` | Secret | 手順6・7 |
| `secrets.GCP_SERVICE_ACCOUNT` | Secret | 手順5・7 |
| `vars.GCP_PROJECT_ID` | Variable | 手順7 |
| `vars.GCP_REGION` | Variable | 手順7 |
| `vars.CLOUDBUILD_SERVICE_ACCOUNT` | Variable | 手順5・7(手順5で作成した`cloud-build-android`のフルパス) |
| `vars.CLOUDBUILD_BUILDER_IMAGE` | Variable | 手順2・7(手順2でpushしたイメージ) |
| `vars.CLOUDBUILD_CACHE_BUCKET` | Variable | 手順3・7(手順3で作成したキャッシュ用バケット) |
| `vars.CLOUDBUILD_ARTIFACT_BUCKET` | Variable | 手順3・7(手順3で作成した成果物用バケット) |
| `vars.CLOUDBUILD_STAGING_BUCKET` | Variable | 手順3・7(手順3で作成したソース転送用バケット) |

`cloudbuild.yaml`側の`availableSecrets`(手順4で登録したSecret Manager上の4つの値)は、GitHub側の設定ではなくCloud Build実行用サービスアカウント(`cloud-build-android`)のIAM権限経由で参照されるため、GitHub Secrets/Variablesには含まれない。

### ジョブのステップ内訳

| # | ステップ | 内容 |
|---|---------|------|
| 1 | `actions/checkout@v4` | リポジトリを取得。`cloudbuild/android/`配下の設定ファイルと`mobile/`のソースをCloud Buildへの送信対象に含める |
| 2 | `google-github-actions/auth@v2` | Workload Identity Federation経由で`gha-android-builder`サービスアカウントとしてGCPに認証(長期鍵ファイルなし) |
| 3 | `google-github-actions/setup-gcloud@v2` | 以降のステップで`gcloud`/`gsutil`コマンドを使えるようにする |
| 4 | `Submit Cloud Build` | `gcloud builds submit --async`でビルドを起動しログをストリーミング、完了後`gcloud builds describe`で成否判定(`SUCCESS`以外は`exit 1`) |
| 5 | `Download build artifacts from GCS` | ビルド成功後、`cloudbuild.yaml`の`upload-artifacts`ステップがGCSに置いたAPK/AABを`gsutil cp`でGitHub Actionsのランナーへダウンロードする |
| 6 | `actions/upload-artifact@v4` | ダウンロードしたAPK/AABをGitHub Actions Artifactとして保存(`retention-days: 14`) |
| 7 | `Notify Slack` | `docs/operations/cd-notifications.md`参照 |

### 実行結果の確認場所

- **リアルタイムのビルドログ**: GitHub Actionsの実行画面(`Submit Cloud Build`ステップのログにストリーミング表示される)
- **過去のビルド履歴**: GCP Console → Cloud Build → 履歴(`https://console.cloud.google.com/cloud-build/builds`)。ビルドIDで検索・再確認できる
- **成果物(APK/AAB)**: GitHub Actionsの実行結果画面下部の`Artifacts`セクション(`android-build-<run番号>` / `android-dev-client-<run番号>`)

---

## 動作確認手順

1. `mobile/app.json`の`expo.android.package`が設定済みであることを確認する(前提条件参照)
2. `Actions`タブから`Android Native Build (Cloud Build)`ワークフローを`workflow_dispatch`で手動実行する(初回は`main`ブランチへのマージを待たずに動作確認できる)
3. `gcloud builds submit`のログがGitHub Actionsのジョブログにストリーミングされることを確認する(Cloud Build ConsoleでもビルドID単位で確認可能)
4. ビルド成功後、`Artifacts`にAPK/AABがアップロードされることを確認する
5. 2回目以降の実行で、`restore-cache`ステップのログに`no gradle cache yet`が出ず、キャッシュが復元されていることを確認する
6. ダウンロードしたAPKを実機/エミュレータにインストールし、正常に起動することを確認する
7. `mobile/**`を変更したコミットを`main`にマージし、自動実行されることを確認する(`develop`へのマージでは実行されないことも合わせて確認する)

---

## 開発ビルド(dev client)の使い方

1. `Actions`タブから`Android Dev Client Build (Cloud Build)`ワークフローを`workflow_dispatch`で手動実行する
2. 完了後、`Artifacts`(`android-dev-client-<run番号>`)からAPKをダウンロードする
3. EAS Buildの場合と異なり、スマホ上でQRコードから直接ダウンロードすることはできない。以下のいずれかの方法でスマホに転送する
   - PCでダウンロードしたzipを展開し、USBケーブル経由で`adb install app-debug.apk`する
   - スマホのブラウザでGitHub Actionsの実行結果ページを開き、ログインした状態でzipをダウンロード→スマホの ファイル管理アプリで展開→APKをタップしてインストール
4. インストール後の使い方(Metro起動・QRコード接続)は`npm run dev`のときと同じ

EAS Buildのキュー待ちが気にならない場合は、引き続きEAS Build(`npx eas build --profile development`)を使っても問題ない。どちらも最終的に同じ「dev clientアプリ」ができる。

---

## 安全策・コスト最適化

### 待機コストがそもそも存在しない

Cloud Buildはビルド実行中のみリソースを確保するサーバーレスモデルのため、GCEのように「停止し忘れる」「ディスクだけ残る」という事故が構造的に起こらない。無料枠(1日あたり一定のビルド分数)を超えた分のみ従量課金される。

### `main`限定トリガーによるコスト最適化

姉妹プロジェクト(`develop`へのマージ毎に実行)と異なり、本プロジェクトは`main`ブランチへのマージ時(本番リリース時)のみ実行する。日常の`develop`開発サイクルではビルド課金が発生しない。

### キャッシュ・成果物バケットのコスト管理

- 成果物バケットには手順3でライフサイクルルール(14日で自動削除)を設定済み
- キャッシュバケット(`gradle-cache.tar.gz` / `npm-cache.tar.gz`)は常に最新版で上書きされるため容量は増え続けない

---

## セキュリティ考慮事項

- **署名鍵の取り扱い**: Secret Managerに保管し、ビルド時にのみ復号してディスクに書き出す。`cloudbuild.yaml`の`build`ステップは`trap`で終了時に確実に`release.keystore`を削除する
- **サービスアカウント権限の最小化**: `cloud-build-android`(ビルド実行用)と`gha-android-builder`(GitHub Actionsからの呼び出し用)を分離し、それぞれ必要最小限のロールのみ付与する
- **鍵ファイルレス認証**: Workload Identity Federationを使用し、長期有効なJSON鍵ファイルをGitHub Secretsに保存しない
- **`main`ブランチへのWIF制限(推奨)**: 手順6の「追加制限」を適用すると、`main`ブランチからのpush以外ではWIF認証自体が失敗するようになり、誤って他ブランチからビルドを起動するリスクを構造的に防げる

---

## トラブルシューティング

| 事象 | 確認・対処 |
|------|-----------|
| `npx expo prebuild`が`android.package`未設定でエラーになる | `mobile/app.json`の`expo.android.package`に逆ドメイン形式のパッケージ名を設定する(前提条件参照) |
| GitHub Actionsのログが`Waiting for build to complete. Polling interval: 1 second(s).`のまま進まない(ように見える) | **これは仕様であり、ハングしているわけではない**(`options.logging: CLOUD_LOGGING_ONLY`環境で`gcloud builds log --stream`(非beta)を使うとログ内容が一切表示されないため)。本当に進行しているかどうかは、GCP Console、`gcloud builds describe <BUILD_ID> --region=asia-northeast1 --format="value(status)"`(`WORKING`なら進行中)で確認する |
| `gcloud builds submit`が権限エラーで失敗する | `gha-android-builder`に`roles/cloudbuild.builds.editor`と、`cloud-build-android`への`roles/iam.serviceAccountUser`が付与されているか確認(手順5) |
| `ERROR: (gcloud.builds.submit) The user is forbidden from accessing the bucket [...]` + `"serviceusage.services.use"`という文言のエラー | このエラー文言は汎用的な案内文で、実際の原因が別にあっても表示される。`--verbosity=debug`を付けて再実行すると、実際には`storage.buckets.get`の403であることが多い。`gha-android-builder`にソース転送用バケットへの`roles/storage.legacyBucketReader`(手順5)が付与されているか確認する |
| ビルドステップが`Permission denied`でSecret Managerを読めない | `cloud-build-android`サービスアカウントに各シークレットの`roles/secretmanager.secretAccessor`が付与されているか確認(手順5) |
| `restore-cache`/`save-cache`が失敗する | `cloud-build-android`にキャッシュバケットへの`roles/storage.objectAdmin`が付与されているか確認 |
| `FAILED_PRECONDITION: ... due to quota restrictions, Cloud Build cannot run builds of this machine type in this region` | `E2_HIGHCPU_32`等の上位マシンタイプはプロジェクト/リージョンにquotaが無いと使えない。GCP Console → IAM と管理 → 割り当て(Quotas)でCloud Build APIのマシンタイプ別quotaを確認し、引き上げ申請するか、`E2_HIGHCPU_8`(quota申請不要な標準サイズ)に留める |
| `main`へマージしたのに`android-cloud-build.yml`が起動しない | `mobile/**`配下に変更が含まれているか確認する(`paths`フィルタで絞り込んでいるため、`mobile/`以外だけの変更では起動しない)。手動確認したい場合は`workflow_dispatch`で実行する |
| 明示的なエラーメッセージが出ないまま`Cloud Build finished with status INTERNAL_ERROR`になる | `gcloud logging read 'resource.type="build" AND resource.labels.build_id="<BUILD_ID>"' --project=<PROJECT_ID> --format=json`でCloud Logging側を確認する。React NativeのNew Architecture(Fabric)は複数モジュールのCMakeネイティブビルドが同時実行されるタイミングでハングする事象が姉妹プロジェクトで報告されている。再発する場合は`org.gradle.parallel=false`をConfig Plugin経由で設定することを検討する |

---

## 移行後の後片付け

本手順書はゼロからのセットアップのため、姉妹プロジェクトのような旧環境(GCE VM等)の後片付けは不要。
