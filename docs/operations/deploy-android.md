# Android ネイティブビルド環境 構築手順書 (Cloud Build)

> 本書は、姉妹プロジェクト([mxl00474/VoiceTranscript](https://github.com/mxl00474/VoiceTranscript))で実績のある
> Google Cloud Build を用いた Android ネイティブビルド(dev client / debug APK 生成)の仕組みを、
> 本プロジェクト向けにゼロから構築する手順をまとめたものです。

## 概要

| 項目 | 内容 |
|------|------|
| 目的 | `feature/*` / `develop` ブランチの動作確認用に、Androidネイティブビルド(debug APK)をCloud Build上で実行する |
| 対象範囲 | **`feature/*` ブランチ(手動実行)と `develop` ブランチ(自動実行)のみ**。`main`(本番リリース)ブランチのビルド方式は本書の対象外で、別途検討する |
| ビルド種別 | **署名不要のdebugビルドのみ**(`assembleDebug`)。ストア提出用の署名済みビルド(AAB)は生成しない |
| 課金方針 | ビルド実行時間(vCPU分)のみの従量課金。VMやディスクを常設しない |
| トリガー | `develop` ブランチへのpush(マージ)時、`mobile/**` に変更があれば自動実行。または `workflow_dispatch`(手動実行、任意のブランチを指定可能) |
| 成果物 | debug APK(実機での動作確認用)をGitHub Actionsのアーティファクトとしてダウンロード可能にする |
| ワークフローファイル | `.github/workflows/android-cloud-build.yml` |

### 「Native Build」の考え方

一度このワークフローでビルドしたAPKを端末にインストールしておけば、ネイティブ依存(ネイティブモジュールの追加、`app.json`のネイティブ設定変更等)に変更が無い限り、以降は `npm run dev:client` でMetroに接続するだけでJS側の変更を都度確認できる。Cloud Buildを毎回実行する必要はない。ネイティブ依存を変更した場合のみ、このワークフローを再実行して新しいAPKを作り直す(姉妹プロジェクトの`android-dev-client-build.yml`と同じ考え方)。

### 全体アーキテクチャ

```mermaid
sequenceDiagram
    participant Dev as 開発者
    participant GHA as GitHub Actions<br/>(ubuntu-latest)
    participant CB as Cloud Build<br/>(ビルド専用コンテナ、実行時のみ起動)
    participant GCS as GCS<br/>(キャッシュ/成果物)
    participant Artifact as Actions Artifact

    Dev->>GHA: feature/*ブランチをworkflow_dispatchで手動指定 / developへマージ
    GHA->>CB: gcloud builds submit --config=cloudbuild/android/cloudbuild.yaml
    CB->>GCS: Gradle/npmキャッシュを復元
    CB->>CB: expo prebuild + ./gradlew assembleDebug
    CB->>GCS: 更新後キャッシュとAPKを保存
    CB-->>GHA: ビルド完了(成功/失敗)
    GHA->>GCS: 成果物(APK)をダウンロード
    GHA->>Artifact: APKをアップロード
    Dev->>Artifact: Actions実行結果画面からダウンロードし、端末にインストール
```

Cloud Buildはビルド実行中のみリソースを確保するサーバーレスモデルのため、VMのように「停止し忘れる」「ディスクだけ残る」という事故が構造的に起こらない。無料枠(1日あたり一定のビルド分数)を超えた分のみ従量課金される。

---

## 前提条件

- Google Cloudアカウント(課金アカウントを保有・作成できること)
- ローカル環境に`gcloud` CLIがインストール済み、かつGCPへの認証(`gcloud auth login`)が完了していること
- GitHubリポジトリの`Settings > Secrets and variables > Actions`を編集できる権限(Admin)を持っていること
- **`mobile/app.json` に Android のパッケージ名(`expo.android.package`、例: `com.example.repeatingrecorder` 形式の逆ドメイン表記)が設定済みであること**。`npx expo prebuild --platform android` はパッケージ名が未設定だと失敗するため、本書の手順に着手する前にアプリ側の設定として追加しておくこと

---

## 手順1: プロジェクト作成・必要なAPIの有効化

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
  storage.googleapis.com \
  iam.googleapis.com
```

> 📌 署名済みビルドを生成しないため、`secretmanager.googleapis.com`(Secret Manager)は本手順書では有効化不要。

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

# ビルド成果物(APK)の一時保管用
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
> `gcloud builds submit`はアップロード前に**バケット自体の存在確認**(`storage.buckets.get`)を行う。`roles/storage.objectAdmin`は「オブジェクト(ファイル)」に対する権限(`storage.objects.*`)のみで`storage.buckets.get`を含まないため、これだけでは`storage.buckets.get`が拒否され、`The user is forbidden from accessing the bucket [...]. ... "serviceusage.services.use" ...`という(実態とは異なる原因を示唆する)汎用エラーになる。手順4で`roles/storage.legacyBucketReader`をあわせて付与することで解消する。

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

## 手順4: サービスアカウント権限の設定

### Cloud Buildの実行用サービスアカウント(新規作成)

ビルド自体を実行するサービスアカウントを新規作成し、GCS・Artifact Registryへのアクセス権を付与する。

```bash
PROJECT_ID=repeatingrecorder-build
REGION=asia-northeast1

gcloud iam service-accounts create cloud-build-android \
  --project=$PROJECT_ID \
  --display-name="Cloud Build Android runtime"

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

## 手順5: Workload Identity Federationの設定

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

> 📌 本ワークフローは `feature/*` (任意ブランチ)からの手動実行を許可する運用のため、`main` の場合(`docs/operations/deploy-android.md` 対象外・別途検討)と異なり、WIF側でブランチを限定する設定は行わない(リポジトリ単位の制限のみで十分と判断)。

---

## 手順6: GitHub Actions Secrets/Variablesの設定

`Settings > Secrets and variables > Actions`で設定する。

| 種別 | 名前 | 値 |
|------|------|-----|
| Secret | `GCP_WORKLOAD_IDP` | `projects/<PROJECT_NUMBER>/locations/global/workloadIdentityPools/github-pool/providers/github-provider`(手順5の`PROJECT_NUMBER`) |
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

## 手順7: ワークフローの確認

`.github/workflows/android-cloud-build.yml`(実装済み)。ワークフローファイル自体は変更不要だが、実行前に手順1〜6の設定が漏れなく反映されているかをここで確認する。

### トリガー条件

| きっかけ | 条件 |
|------|------|
| `develop`ブランチへのpush(マージ含む) | `mobile/**`配下に変更がある場合のみ自動実行 |
| 手動実行(`workflow_dispatch`) | `Actions`タブ → `Android Native Build (Cloud Build)` → `Run workflow` → `Use workflow from` で対象の`feature/*`ブランチ等を選択して実行 |

### 実行前チェックリスト(手順1〜6が反映されているか)

ワークフロー内の`${{ secrets.* }}` / `${{ vars.* }}`は、`Settings > Secrets and variables > Actions`に以下がすべて登録されていないと解決できずジョブが失敗する。

| ワークフロー内の参照 | 種別 | 設定元 |
|------|------|------|
| `secrets.GCP_WORKLOAD_IDP` | Secret | 手順5・6 |
| `secrets.GCP_SERVICE_ACCOUNT` | Secret | 手順4・6 |
| `vars.GCP_PROJECT_ID` | Variable | 手順6 |
| `vars.GCP_REGION` | Variable | 手順6 |
| `vars.CLOUDBUILD_SERVICE_ACCOUNT` | Variable | 手順4・6(手順4で作成した`cloud-build-android`のフルパス) |
| `vars.CLOUDBUILD_BUILDER_IMAGE` | Variable | 手順2・6(手順2でpushしたイメージ) |
| `vars.CLOUDBUILD_CACHE_BUCKET` | Variable | 手順3・6(手順3で作成したキャッシュ用バケット) |
| `vars.CLOUDBUILD_ARTIFACT_BUCKET` | Variable | 手順3・6(手順3で作成した成果物用バケット) |
| `vars.CLOUDBUILD_STAGING_BUCKET` | Variable | 手順3・6(手順3で作成したソース転送用バケット) |

### ジョブのステップ内訳

| # | ステップ | 内容 |
|---|---------|------|
| 1 | `actions/checkout@v4` | リポジトリを取得。`cloudbuild/android/`配下の設定ファイルと`mobile/`のソースをCloud Buildへの送信対象に含める |
| 2 | `google-github-actions/auth@v2` | Workload Identity Federation経由で`gha-android-builder`サービスアカウントとしてGCPに認証(長期鍵ファイルなし) |
| 3 | `google-github-actions/setup-gcloud@v2` | 以降のステップで`gcloud`/`gsutil`コマンドを使えるようにする |
| 4 | `Determine artifact name` | ブランチ名を含んだアーティファクト名(`android-build-<ブランチ名>-<実行番号>`)を組み立てる。複数の`feature/*`ブランチから実行した際に成果物を区別しやすくする |
| 5 | `Submit Cloud Build` | `gcloud builds submit --async`でビルドを起動しログをストリーミング、完了後`gcloud builds describe`で成否判定(`SUCCESS`以外は`exit 1`) |
| 6 | `Download build artifacts from GCS` | ビルド成功後、`cloudbuild.yaml`の`upload-artifacts`ステップがGCSに置いたAPKを`gsutil cp`でGitHub Actionsのランナーへダウンロードする |
| 7 | `actions/upload-artifact@v4` | ダウンロードしたAPKをGitHub Actions Artifactとして保存(`retention-days: 14`) |
| 8 | `Notify Slack` | `docs/operations/cd-notifications.md`参照 |

### 実行結果の確認場所

- **リアルタイムのビルドログ**: GitHub Actionsの実行画面(`Submit Cloud Build`ステップのログにストリーミング表示される)
- **過去のビルド履歴**: GCP Console → Cloud Build → 履歴(`https://console.cloud.google.com/cloud-build/builds`)。ビルドIDで検索・再確認できる
- **成果物(APK)**: GitHub Actionsの実行結果画面下部の`Artifacts`セクション(`android-build-<ブランチ名>-<実行番号>`)

---

## 動作確認手順

1. `mobile/app.json`の`expo.android.package`が設定済みであることを確認する(前提条件参照)
2. `Actions`タブから`Android Native Build (Cloud Build)`ワークフローを`workflow_dispatch`で手動実行する(対象ブランチとして任意の`feature/*`ブランチ、または`develop`を選択できる)
3. `gcloud builds submit`のログがGitHub Actionsのジョブログにストリーミングされることを確認する(Cloud Build ConsoleでもビルドID単位で確認可能)
4. ビルド成功後、`Artifacts`にAPKがアップロードされることを確認する
5. 2回目以降の実行で、`restore-cache`ステップのログに`no gradle cache yet`が出ず、キャッシュが復元されていることを確認する
6. ダウンロードしたAPKを実機/エミュレータにインストールし、正常に起動することを確認する(起動後、JS側の動作確認をしたい場合は`npm run dev:client`でMetroに接続する)
7. `mobile/**`を変更したコミットを`develop`にマージし、自動実行されることを確認する

---

## 使い方(日常運用)

1. **featureブランチでの動作確認**: `Actions`タブ → `Android Native Build (Cloud Build)` → `Run workflow` → 対象の`feature/*`ブランチを選択して実行する
2. **developへのマージ後の動作確認**: 特に操作不要。`mobile/**`に変更を含むマージで自動実行される
3. 完了後、`Artifacts`からAPKをダウンロードし、Android端末にインストールする
   - PCでダウンロードしたzipを展開し、USBケーブル経由で`adb install app-debug.apk`する
   - スマホのブラウザでGitHub Actionsの実行結果ページを開き、ログインした状態でzipをダウンロード→スマホの ファイル管理アプリで展開→APKをタップしてインストール
4. インストール後、JS側の変更を素早く確認したい場合は`npm run dev:client`でMetroを起動しQRコード/USB接続する(ネイティブ依存を変更していない限り、この時点で再度Cloud Buildを実行する必要はない)

---

## 安全策・コスト最適化

### 待機コストがそもそも存在しない

Cloud Buildはビルド実行中のみリソースを確保するサーバーレスモデルのため、GCEのように「停止し忘れる」「ディスクだけ残る」という事故が構造的に起こらない。無料枠(1日あたり一定のビルド分数)を超えた分のみ従量課金される。

### キャッシュ・成果物バケットのコスト管理

- 成果物バケットには手順3でライフサイクルルール(14日で自動削除)を設定済み
- キャッシュバケット(`gradle-cache.tar.gz` / `npm-cache.tar.gz`)は常に最新版で上書きされるため容量は増え続けない

---

## セキュリティ考慮事項

- **鍵ファイルレス認証**: Workload Identity Federationを使用し、長期有効なJSON鍵ファイルをGitHub Secretsに保存しない
- **サービスアカウント権限の最小化**: `cloud-build-android`(ビルド実行用)と`gha-android-builder`(GitHub Actionsからの呼び出し用)を分離し、それぞれ必要最小限のロールのみ付与する
- **署名鍵を扱わない**: 本ワークフローは`assembleDebug`のみを実行し、ストア提出用の署名済みビルドは生成しない。署名鍵の管理(Secret Manager登録・IAM権限)自体が不要なため、この観点での攻撃対象領域が構造的に存在しない
- **Slack Webhook URL の秘匿**: GitHub Secrets(`SLACK_WEBHOOK_URL`)にのみ保存し、コードやドキュメントにハードコードしない

---

## トラブルシューティング

| 事象 | 確認・対処 |
|------|-----------|
| `npx expo prebuild`が`android.package`未設定でエラーになる | `mobile/app.json`の`expo.android.package`に逆ドメイン形式のパッケージ名を設定する(前提条件参照) |
| GitHub Actionsのログが`Waiting for build to complete. Polling interval: 1 second(s).`のまま進まない(ように見える) | **これは仕様であり、ハングしているわけではない**(`options.logging: CLOUD_LOGGING_ONLY`環境で`gcloud builds log --stream`(非beta)を使うとログ内容が一切表示されないため)。本当に進行しているかどうかは、GCP Console、`gcloud builds describe <BUILD_ID> --region=asia-northeast1 --format="value(status)"`(`WORKING`なら進行中)で確認する |
| `gcloud builds submit`が権限エラーで失敗する | `gha-android-builder`に`roles/cloudbuild.builds.editor`と、`cloud-build-android`への`roles/iam.serviceAccountUser`が付与されているか確認(手順4) |
| `ERROR: (gcloud.builds.submit) The user is forbidden from accessing the bucket [...]` + `"serviceusage.services.use"`という文言のエラー | このエラー文言は汎用的な案内文で、実際の原因が別にあっても表示される。`--verbosity=debug`を付けて再実行すると、実際には`storage.buckets.get`の403であることが多い。`gha-android-builder`にソース転送用バケットへの`roles/storage.legacyBucketReader`(手順4)が付与されているか確認する |
| `restore-cache`/`save-cache`が失敗する | `cloud-build-android`にキャッシュバケットへの`roles/storage.objectAdmin`が付与されているか確認 |
| `FAILED_PRECONDITION: ... due to quota restrictions, Cloud Build cannot run builds of this machine type in this region` | `E2_HIGHCPU_32`等の上位マシンタイプはプロジェクト/リージョンにquotaが無いと使えない。GCP Console → IAM と管理 → 割り当て(Quotas)でCloud Build APIのマシンタイプ別quotaを確認し、引き上げ申請するか、`E2_HIGHCPU_8`(quota申請不要な標準サイズ)に留める |
| `develop`へマージしたのに`android-cloud-build.yml`が起動しない | `mobile/**`配下に変更が含まれているか確認する(`paths`フィルタで絞り込んでいるため、`mobile/`以外だけの変更では起動しない)。手動確認したい場合は`workflow_dispatch`で実行する |
| インストールしたAPKを起動すると赤い画面(`Unable to load script`等)になる | debugビルドはMetro経由でJSを読み込む構成のため、`npm run dev:client`でMetroを起動して端末と接続していない状態では正常な画面が表示されない。これは既知の挙動であり不具合ではない(「Native Buildの考え方」参照) |
| 明示的なエラーメッセージが出ないまま`Cloud Build finished with status INTERNAL_ERROR`になる | `gcloud logging read 'resource.type="build" AND resource.labels.build_id="<BUILD_ID>"' --project=<PROJECT_ID> --format=json`でCloud Logging側を確認する。React NativeのNew Architecture(Fabric)は複数モジュールのCMakeネイティブビルドが同時実行されるタイミングでハングする事象が姉妹プロジェクトで報告されている。再発する場合は`org.gradle.parallel=false`をConfig Plugin経由で設定することを検討する |

---

## 将来の拡張性(本書の対象外)

- **`main`ブランチ(本番リリース)のビルド・デプロイ方式**: ストア提出用の署名済みビルド生成、および将来のGoogle Play / Play Storeへの自動デプロイの方式は未確定。決定次第、本書とは別のドキュメント(例: `docs/operations/release-checklist.md`等)として整備する
