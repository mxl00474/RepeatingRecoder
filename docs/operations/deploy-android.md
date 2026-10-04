# Android ネイティブビルド環境 構築手順書 (Cloud Build)

> 本書は、姉妹プロジェクト([mxl00474/VoiceTranscript](https://github.com/mxl00474/VoiceTranscript))で実績のある
> Google Cloud Build を用いた Android ネイティブビルドの仕組みを、本プロジェクト向けにゼロから構築する手順を
> まとめたものです。

## 概要

| 項目 | 内容 |
|------|------|
| 目的 | `develop` / `feature/*` ブランチの動作確認用に、Androidネイティブビルドを Cloud Build 上で実行する |
| 対象範囲 | **`develop` ブランチ(自動)と `feature/*` ブランチ(手動)のみ**。`main`(本番リリース)ブランチのビルド方式は本書の対象外で、別途検討する |
| 課金方針 | ビルド実行時間(vCPU分)のみの従量課金。VMやディスクを常設しない |
| ワークフロー | 2本に分かれている(下記「ビルドの使い分け」参照) |

### ビルドの使い分け

| | `develop`(自動) | `feature/*`(手動) |
|---|---|---|
| ワークフローファイル | `.github/workflows/android-cloud-build.yml` | `.github/workflows/android-dev-client-build.yml` |
| Cloud Build設定 | `cloudbuild/android/cloudbuild.yaml` | `cloudbuild/android/cloudbuild-dev-client.yaml` |
| トリガー | `develop`へのpush(`mobile/**`変更時)で自動実行 | `workflow_dispatch`で対象ブランチを指定して手動実行 |
| ビルドタイプ | `assembleRelease`(JSバンドルを埋め込み) | `assembleDebug`(Metro接続が前提) |
| 起動方法 | APK単体でそのまま起動する(Metro不要) | インストール後 `npm run dev:client` でMetroに接続して初めて起動する |
| 用途 | developの日常的な稼働確認(APKを入れてそのまま使う) | 「OTAインストールの箱」。一度入れておけば、ネイティブ依存を変更しない限り以降はMetro経由でJS変更を都度確認でき、再ビルド不要 |
| 署名 | Android Gradle Pluginが自動生成する`debug.keystore`を流用(下記「署名について」参照) | 同上(debugビルドタイプの標準動作) |
| applicationId | ベースの`android.package`に **`.develop`** サフィックスが付く | ベースの`android.package`に **`.dev`** サフィックスが付く |
| アプリ表示名(ホーム画面) | **`[Develop] Repeating Recorder`** | **`[Feature] Repeating Recorder`** |

`develop`用と`feature/*`用は**別アプリとして同一端末に共存インストール**でき、ホーム画面のアイコン下の表示名でも見分けが付く(下記「applicationIdSuffixによる共存」参照)。毎回APKを入れ替える必要がなく、どちらのアイコンを起動すればよいか迷わない。

### 署名について

`assembleRelease`(develop用ビルド)は、通常はストア提出用に専用の署名鍵(keystore)を用意するが、本プロジェクトの`develop`ビルドは**あくまで内部の動作確認用**であり、ストアには提出しない。Expo(`npx expo prebuild`)が生成する`mobile/android/app/build.gradle`は、`release`ビルドタイプのデフォルト設定として

```groovy
buildTypes {
    release {
        signingConfig signingConfigs.debug
        ...
    }
}
```

のように、**標準で debug 用の鍵(`debug.keystore`、Expo prebuild時に自動生成される)を使う設定になっている**。本プロジェクトはこのデフォルトをそのまま利用し、Secret Manager等での署名鍵管理は行わない(この構成は実際に`npx expo prebuild`を実行し生成される`build.gradle`で確認済み)。

> ⚠️ この署名方式は**ストア提出には使えない**(Play Storeはdebug鍵で署名されたアプリを受け付けない)。`main`(本番リリース)ブランチのビルド方式が確定した際に、ストア提出用の実署名鍵を別途用意する。

### applicationIdSuffixによる共存

`mobile/plugins/withAndroidApplicationIdSuffix.js`(Expo Config Plugin)が、`npx expo prebuild`のたびに`android/app/build.gradle`の`buildTypes`ブロックへ以下を自動的に注入する:

| buildType | 付与されるapplicationIdSuffix | アプリ表示名(`resValue "app_name"`で上書き) |
|---|---|---|
| `debug` | `.dev` | `[Feature] <app.jsonのname>` |
| `release` | `.develop` | `[Develop] <app.jsonのname>` |

例えば`android.package`が`com.example.repeatingrecorder`、`app.json`の`name`が`Repeating Recorder`の場合、実際のapplicationId・表示名は以下のようになる:

- `feature/*`ビルド(debug): applicationId `com.example.repeatingrecorder.dev` / 表示名 `[Feature] Repeating Recorder`
- `develop`ビルド(release): applicationId `com.example.repeatingrecorder.develop` / 表示名 `[Develop] Repeating Recorder`
- 将来の本番ビルド(main、未確定): サフィックス無しの`com.example.repeatingrecorder` / 表示名も`Repeating Recorder`のみを想定

**アプリ表示名を先頭にタグ付けしている理由**: Androidのホームランチャーはアイコン下の表示名を一定文字数(端末・ランチャーにより異なるが10〜14文字程度が目安)で省略表示することが多い。タグをアプリ名の末尾に付けると(例:`Repeating Recorder Develop`)、共通の接頭辞(`Repeating Recorder`)だけが見えて肝心の区別部分が省略されてしまう。先頭に`[Feature]` / `[Develop]`を置くことで、表示が短く切られてもどちらのアプリか一目で判別できるようにしている。

この設定は既にリポジトリに実装済みで、追加の手動作業は不要(`mobile/app.json`の`plugins`に登録済み)。実際に`npx expo prebuild --clean`を実行し、`android/app/build.gradle`の`buildTypes.debug`/`buildTypes.release`双方に`applicationIdSuffix`と`resValue "string", "app_name", ...`が意図通り挿入されることを確認済み(`android:label="@string/app_name"`が`AndroidManifest.xml`から参照しているリソースを、buildType単位で上書きする標準的なAndroid Gradle Pluginの仕組みを利用している)。

---

## 前提条件

- Google Cloudアカウント(課金アカウントを保有・作成できること)
- ローカル環境に`gcloud` CLIがインストール済み、かつGCPへの認証(`gcloud auth login`)が完了していること
- GitHubリポジトリの`Settings > Secrets and variables > Actions`を編集できる権限(Admin)を持っていること
- **本書のコマンド例(`gcloud builds submit cloudbuild/android`等)は、クローンした本リポジトリの<u>ルートディレクトリ</u>で実行すること**。`cloudbuild/android`はカレントディレクトリからの相対パスのため、リポジトリのルート以外(ホームディレクトリ等)で実行すると`could not find source [cloudbuild/android]`のようなエラーになる。各手順のコマンドを実行する前に`cd <クローンしたRepeatingRecoderのパス>`で移動しておくこと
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

> 📌 いずれのビルドも署名鍵管理を行わないため、`secretmanager.googleapis.com`(Secret Manager)は本手順書では有効化不要。

---

## 手順2: Androidビルド用コンテナイメージの作成

JDK17・Android SDK・Node.jsを含むビルド用イメージを Artifact Registry に登録する。定義は`cloudbuild/android/Dockerfile`。`develop`用・`feature/*`用の両ビルドで共用する。

新規プロジェクトでは、プロジェクト作成直後は**Cloud Buildのデフォルトサービスアカウントが存在しない(または権限が伝播していない)ことがある**。`--service-account`を指定せずに`gcloud builds submit`を実行すると、このデフォルトSAへのアクセスを試みて`PERMISSION_DENIED: ... iam.serviceAccounts.get ...`のようなエラーになることがあるため、本書では最初から`cloud-build-android`サービスアカウント(手順4で本格的に権限を整備するもの)を使う。

```bash
PROJECT_ID=repeatingrecorder-build
REGION=asia-northeast1

# Cloud Buildの実行用サービスアカウントを先に作成(手順4で残りの権限を追加する)
gcloud iam service-accounts create cloud-build-android \
  --project=$PROJECT_ID \
  --display-name="Cloud Build Android runtime"

# ログ書き込み権限(カスタムサービスアカウントでビルドを実行するために必須)
gcloud projects add-iam-policy-binding $PROJECT_ID \
  --member="serviceAccount:cloud-build-android@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/logging.logWriter"

# ソース転送用バケットを作成(手順3のキャッシュ・成果物バケットより先にここで作る)。
# gcloud builds submit は --gcs-source-staging-dir を指定しない場合、
# <プロジェクトID>_cloudbuild という自動生成バケットにソースをアップロードするが、
# このバケットには cloud-build-android からの読み取り権限が無く
# "could not resolve source: ... storage.objects.get ..." で失敗するため、
# 権限を制御できる専用バケットを明示的に使う。
gcloud storage buckets create gs://repeatingrecorder-build-cloudbuild-source \
  --project=$PROJECT_ID \
  --location=$REGION \
  --uniform-bucket-level-access

# 上記バケットからソースコードを読み取る権限(Cloud Build本体がcloud-build-androidとして取得するため)
gcloud storage buckets add-iam-policy-binding gs://repeatingrecorder-build-cloudbuild-source \
  --member="serviceAccount:cloud-build-android@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/storage.objectViewer"

# Artifact Registryリポジトリを作成(Dockerイメージ格納用)
gcloud artifacts repositories create android-build \
  --repository-format=docker \
  --location=$REGION \
  --project=$PROJECT_ID

# 上記リポジトリへのpush権限(このイメージのビルド用途と、後述のCI実行時のpull用途を兼ねる)
gcloud artifacts repositories add-iam-policy-binding android-build \
  --location=$REGION \
  --project=$PROJECT_ID \
  --member="serviceAccount:cloud-build-android@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/artifactregistry.writer"

# イメージをビルドしてpush(ローカルDocker不要、Cloud Build自体でビルドする)。
# --service-accountを指定する場合はoptions.loggingの明示が必須のため、
# `--tag`のショートハンドではなく専用の設定ファイル(cloudbuild-builder-image.yaml)を使う。
# --gcs-source-staging-dirで上記の専用バケットを明示することで、
# cloud-build-androidが読み取れない自動生成バケットへのフォールバックを避ける。
gcloud builds submit cloudbuild/android \
  --config=cloudbuild/android/cloudbuild-builder-image.yaml \
  --project=$PROJECT_ID \
  --service-account="projects/${PROJECT_ID}/serviceAccounts/cloud-build-android@${PROJECT_ID}.iam.gserviceaccount.com" \
  --gcs-source-staging-dir="gs://repeatingrecorder-build-cloudbuild-source/source" \
  --substitutions="_IMAGE=${REGION}-docker.pkg.dev/${PROJECT_ID}/android-build/android-builder:latest"
```

> 📌 `cloudbuild/android/Dockerfile`(Android SDKバージョンやNode.jsバージョン)を変更した場合、最後の`gcloud builds submit`コマンドを再実行してイメージを更新すること(サービスアカウント作成・権限付与・バケット作成は初回のみでよい)。

---

## 手順3: キャッシュ・成果物用GCSバケットの作成

`develop`用・`feature/*`用の両ビルドで共用する。ソース転送用バケット(`repeatingrecorder-build-cloudbuild-source`)は手順2で作成済み。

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
```

> 📌 `gcloud builds submit`は、`--gcs-source-staging-dir`を指定しない場合、`<プロジェクトID>_cloudbuild`という名前のバケットを自動生成してソースの転送に使おうとする。この自動生成バケットには`cloud-build-android`からの読み取り権限が無く、GitHub Actions実行時・手順2の手動実行時のいずれでもエラーになるため、本手順書では用途を限定した専用バケット(手順2で作成した`repeatingrecorder-build-cloudbuild-source`)を明示的に指定する構成にしている。
>
> `gcloud builds submit`はアップロード前に**バケット自体の存在確認**(`storage.buckets.get`)を行う。`roles/storage.objectAdmin`は「オブジェクト(ファイル)」に対する権限(`storage.objects.*`)のみで`storage.buckets.get`を含まないため、これだけでは`storage.buckets.get`が拒否され、`The user is forbidden from accessing the bucket [...]. ... "serviceusage.services.use" ...`という(実態とは異なる原因を示唆する)汎用エラーになる。手順4で`roles/storage.legacyBucketReader`をあわせて付与することで解消する。

成果物バケットは、ライフサイクルルールで**作成から14日で自動削除**する(手動でのクリーンアップ漏れによる際限ない容量増加を防ぐ)。APKはGitHub Actions Artifactには置かず、このバケットが唯一の保存先になる(下記「成果物をGitHub Actions Artifactに置かない理由」参照)。長期保存が必要な成果物は、14日以内に手動で別の場所へ退避すること。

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

`develop`用・`feature/*`用の両ワークフローで同じサービスアカウントを共用する。

### Cloud Buildの実行用サービスアカウント(手順2で作成済み、残りの権限を付与)

`cloud-build-android`サービスアカウント自体と、Artifact Registryへのpush権限・ログ書き込み権限・ソース転送用バケットの読み取り権限は手順2で付与済み。ここでは残りの権限(キャッシュ・成果物バケットへのアクセス)を付与する。

```bash
PROJECT_ID=repeatingrecorder-build

# キャッシュ・成果物バケットの読み書き権限
gcloud storage buckets add-iam-policy-binding gs://repeatingrecorder-build-android-cache \
  --member="serviceAccount:cloud-build-android@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/storage.objectAdmin"
gcloud storage buckets add-iam-policy-binding gs://repeatingrecorder-build-android-artifacts \
  --member="serviceAccount:cloud-build-android@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/storage.objectAdmin"
```

> 📌 `cloud-build-android`はArtifact Registryに対して(手順2で付与した)`roles/artifactregistry.writer`を持っており、これは書き込み権限に読み取り(pull)権限も含む。そのため、後述のCI実行時にこのSAがビルド用イメージをpullする用途もこの権限でカバーされ、別途`artifactregistry.reader`を付与する必要はない。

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

# 成果物バケットの閲覧権限(ジョブサマリーにリンクを出す前に gcloud storage ls で成果物の存在を確認する)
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

`gha-android-builder`を鍵ファイルなしでGitHub Actionsから名乗れるようにする。`develop`用・`feature/*`用の両ワークフローで共用する。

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

> 📌 `feature/*`ブランチからの手動実行を許可する運用のため、`main`(将来別方式で構築予定)の場合と異なり、WIF側でブランチを限定する設定は行わない(リポジトリ単位の制限のみで十分と判断)。

---

## 手順6: GitHub Actions Secrets/Variablesの設定

`Settings > Secrets and variables > Actions`で設定する。`develop`用・`feature/*`用の両ワークフローで共通の値を使う。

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

`.github/workflows/android-cloud-build.yml`(develop用・release)と`.github/workflows/android-dev-client-build.yml`(feature用・debug、実装済み)。ワークフローファイル自体は変更不要だが、実行前に手順1〜6の設定が漏れなく反映されているかをここで確認する。

### トリガー条件

| ワークフロー | きっかけ | 条件 |
|------|------|------|
| `android-cloud-build.yml`(develop・release) | `develop`ブランチへのpush(マージ含む) | `mobile/**`配下に変更がある場合のみ自動実行 |
| `android-cloud-build.yml`(develop・release) | 手動実行 | `Actions`タブ → `Android Native Build (Cloud Build)` → `Run workflow` |
| `android-dev-client-build.yml`(feature・debug) | 手動実行のみ | `Actions`タブ → `Android Dev Client Build (Cloud Build)` → `Run workflow` → `Use workflow from` で対象の`feature/*`ブランチ等を選択して実行 |

### 実行前チェックリスト(手順1〜6が反映されているか)

ワークフロー内の`${{ secrets.* }}` / `${{ vars.* }}`は、`Settings > Secrets and variables > Actions`に以下がすべて登録されていないと解決できずジョブが失敗する(両ワークフローで共通)。

| ワークフロー内の参照 | 種別 | 設定元 |
|------|------|------|
| `secrets.GCP_WORKLOAD_IDP` | Secret | 手順5・6 |
| `secrets.GCP_SERVICE_ACCOUNT` | Secret | 手順4・6 |
| `vars.GCP_PROJECT_ID` | Variable | 手順6 |
| `vars.GCP_REGION` | Variable | 手順6 |
| `vars.CLOUDBUILD_SERVICE_ACCOUNT` | Variable | 手順2・6(手順2で作成した`cloud-build-android`のフルパス) |
| `vars.CLOUDBUILD_BUILDER_IMAGE` | Variable | 手順2・6(手順2でpushしたイメージ) |
| `vars.CLOUDBUILD_CACHE_BUCKET` | Variable | 手順3・6(手順3で作成したキャッシュ用バケット) |
| `vars.CLOUDBUILD_ARTIFACT_BUCKET` | Variable | 手順3・6(手順3で作成した成果物用バケット) |
| `vars.CLOUDBUILD_STAGING_BUCKET` | Variable | 手順2・6(手順2で作成したソース転送用バケット) |

### ジョブのステップ内訳

| # | ステップ | 内容 |
|---|---------|------|
| 1 | `actions/checkout@v4` | リポジトリを取得。`cloudbuild/android/`配下の設定ファイルと`mobile/`のソースをCloud Buildへの送信対象に含める |
| 2 | `google-github-actions/auth@v2` | Workload Identity Federation経由で`gha-android-builder`サービスアカウントとしてGCPに認証(長期鍵ファイルなし) |
| 3 | `google-github-actions/setup-gcloud@v2` | 以降のステップで`gcloud`コマンドを使えるようにする |
| 4 | `Submit Cloud Build` | `gcloud builds submit --async`でビルドを起動しログをストリーミング、完了後`gcloud builds describe`で成否判定(`SUCCESS`以外は`exit 1`) |
| 5 | `Publish artifact links to job summary` | ビルド成功後、`cloudbuild.yaml`/`cloudbuild-dev-client.yaml`の`upload-artifacts`ステップがGCS(`gs://<成果物バケット>/<BUILD_ID>/`)に置いたapk/aabを`gcloud storage ls`で確認し、各ファイルのダウンロードリンク・Console詳細リンク・保存フォルダへのリンク・Cloud Buildのビルド詳細へのリンクをジョブサマリー(`$GITHUB_STEP_SUMMARY`)に書き出す。成果物が1つも見つからない場合はジョブを失敗させる |
| 6 | `Notify Slack` | `docs/operations/cd-notifications.md`参照 |

### 実行結果の確認場所

- **リアルタイムのビルドログ**: GitHub Actionsの実行画面(`Submit Cloud Build`ステップのログにストリーミング表示される)
- **過去のビルド履歴**: GCP Console → Cloud Build → 履歴(`https://console.cloud.google.com/cloud-build/builds`)。ビルドIDで検索・再確認できる
- **成果物(APK)**: GitHub Actionsの実行結果画面(Summary)に出力される表のリンクから取得する。実体はGCSの`gs://repeatingrecorder-build-android-artifacts/<BUILD_ID>/`に保存されている
  - `ダウンロード`リンク(`https://storage.cloud.google.com/...`)を開くと、ブラウザでそのままAPKをダウンロードできる
  - リンクを開くには、`repeatingrecorder-build`プロジェクトの閲覧権限(例: `roles/storage.objectViewer`)を持つGoogleアカウントでのログインが必要
  - 成果物は**作成から14日で自動削除**される(手順3のライフサイクルルール)。長期保存が必要なものは手動で退避すること

### 成果物をGitHub Actions Artifactに置かない理由

以前は、GCSに置いたAPKをランナーへダウンロードし、`actions/upload-artifact@v4`でGitHub Actions Artifactにも保存していた。この方式は次の理由で廃止した(issue #13。姉妹プロジェクトで`Failed to CreateArtifact: Artifact storage quota has been hit.`によりビルドが失敗し続けた事例を受けた対応)。

- PrivateリポジトリのActions Artifactストレージは、**アカウント単位の無料枠**(GitHub Freeで500MB)を使う
- この枠は「その月に積み上がった使用量(GB×保持時間)」で判定されるため、数十MBのAPKを14日保持するビルドを繰り返すと月の途中で枠を使い切る
- 枠を超えた後は、Artifactを削除しても**翌請求サイクルまで回復しない**。その間`upload-artifact`ステップが失敗し続け、ビルド自体は成功していてもジョブが失敗扱いになる
- APKはCloud Buildの`upload-artifacts`ステップでGCSに保存済みのため、GitHub側への保存は二重保存にすぎない

そのため、GitHub側にはGCS上の成果物へのリンクだけをジョブサマリーとして残す構成にしている。

---

## 動作確認手順

1. `mobile/app.json`の`expo.android.package`が設定済みであることを確認する(前提条件参照)
2. `Actions`タブから`Android Native Build (Cloud Build)`ワークフローを`workflow_dispatch`で手動実行する
3. `gcloud builds submit`のログがGitHub Actionsのジョブログにストリーミングされることを確認する(Cloud Build ConsoleでもビルドID単位で確認可能)
4. ビルド成功後、実行結果画面(Summary)に成果物リンクの表が出力され、`ダウンロード`リンクからAPKを取得できることを確認する
5. 2回目以降の実行で、`restore-cache`ステップのログに`no gradle cache yet`が出ず、キャッシュが復元されていることを確認する
6. ダウンロードしたAPKを実機/エミュレータにインストールし、**Metroを起動しなくてもそのまま正常に起動する**ことを確認する
7. `mobile/**`を変更したコミットを`develop`にマージし、自動実行されることを確認する
8. `Actions`タブから`Android Dev Client Build (Cloud Build)`ワークフローを`workflow_dispatch`で手動実行し、`Use workflow from`で任意の`feature/*`ブランチを選択して実行する
9. 同様にSummaryのリンクからダウンロードしたAPKをインストールし、`npm run dev:client`でMetroに接続して初めて起動することを確認する(Metro未接続では赤い画面になるのが正常な挙動)
10. develop用・feature用の両APKを同一端末に同時にインストールできる(applicationIdSuffixにより別アプリとして扱われる)ことを確認する
11. ホーム画面で両アプリのアイコン下の表示名が`[Develop] Repeating Recorder` / `[Feature] Repeating Recorder`のようにそれぞれ異なり、どちらを起動すればよいか一目で判別できることを確認する

---

## 使い方(日常運用)

- **developの日常的な稼働確認**: 特に操作不要。`mobile/**`に変更を含むマージで自動的にAPKがビルドされる。実行結果画面(Summary)の`ダウンロード`リンクから取得してインストールし、そのまま日常的に使う(Metro不要)
- **featureブランチでの動作確認**: `Actions`タブ → `Android Dev Client Build (Cloud Build)` → `Run workflow` → 対象の`feature/*`ブランチを選択して実行する。一度インストールすれば、ネイティブ依存を変更しない限り`npm run dev:client`でMetroに接続するだけで以降のJS変更を確認できる(再ビルド不要)
- APKのインストール方法(いずれも):
  - PCでダウンロードしたAPKを、USBケーブル経由で`adb install <ファイル名>.apk`する
  - スマホのブラウザでGitHub Actionsの実行結果ページ(Summary)を開き、`ダウンロード`リンクから(`repeatingrecorder-build`プロジェクトの閲覧権限を持つGoogleアカウントでログインした状態で)APKをダウンロード→APKをタップしてインストール
- 成果物は作成から14日で自動削除されるため、それより古いビルドのAPKが必要な場合は再ビルドする

---

## 安全策・コスト最適化

### 待機コストがそもそも存在しない

Cloud Buildはビルド実行中のみリソースを確保するサーバーレスモデルのため、GCEのように「停止し忘れる」「ディスクだけ残る」という事故が構造的に起こらない。無料枠(1日あたり一定のビルド分数)を超えた分のみ従量課金される。

### キャッシュ・成果物バケットのコスト管理

- 成果物バケットには手順3でライフサイクルルール(14日で自動削除)を設定済み
- キャッシュバケット(`gradle-cache.tar.gz` / `npm-cache.tar.gz`)は`develop`用・`feature/*`用のビルドで共有し、常に最新版で上書きされるため容量は増え続けない

---

## セキュリティ考慮事項

- **鍵ファイルレス認証**: Workload Identity Federationを使用し、長期有効なJSON鍵ファイルをGitHub Secretsに保存しない
- **サービスアカウント権限の最小化**: `cloud-build-android`(ビルド実行用)と`gha-android-builder`(GitHub Actionsからの呼び出し用)を分離し、それぞれ必要最小限のロールのみ付与する
- **debug鍵での署名は内部テスト専用**: `develop`用のreleaseビルドも含め、いずれもdebug鍵で署名されるためPlay Storeには提出できない。ストア提出用の実署名鍵の管理は`main`のビルド方式確定時に別途設計する(誤って内部テスト用ビルドをストアに提出してしまうリスクは、署名の非互換によって構造的に防がれる)
- **applicationIdSuffixによるアプリの分離**: `develop`用(`.develop`)・`feature/*`用(`.dev`)は別のapplicationIdを持つため、誤って互いを上書きインストールすることがない。あわせてアプリ表示名も`[Develop]` / `[Feature]`で区別されるため、利用者がホーム画面で誤ったアプリを起動するリスクも低減する
- **Slack Webhook URL の秘匿**: GitHub Secrets(`SLACK_WEBHOOK_URL`)にのみ保存し、コードやドキュメントにハードコードしない

---

## トラブルシューティング

| 事象 | 確認・対処 |
|------|-----------|
| `gcloud builds submit cloudbuild/android` が `ERROR: (gcloud.builds.submit) could not find source [cloudbuild/android]` になる | クローンした本リポジトリの**ルートディレクトリ**以外(ホームディレクトリ等)でコマンドを実行している。`cd <クローンしたRepeatingRecoderのパス>`でリポジトリのルートに移動してから再実行する(前提条件参照) |
| `npx expo prebuild`が`android.package`未設定でエラーになる | `mobile/app.json`の`expo.android.package`に逆ドメイン形式のパッケージ名を設定する(前提条件参照) |
| 手順2の`gcloud builds submit`(`--service-account`を指定しない場合)が `ERROR: ... PERMISSION_DENIED: generic::permission_denied: Permission 'iam.serviceAccounts.get' denied on resource (or it may not exist).` になる | 作成直後のプロジェクトではCloud Buildのデフォルトサービスアカウントが存在しない(または権限未伝播)ことがある。手順2の通り`cloud-build-android`を先に作成し、`--service-account`で明示的に指定してビルドする |
| 手順2の`gcloud builds submit`(`--service-account`指定時)が `ERROR: ... INVALID_ARGUMENT: invalid argument: if 'build.service_account' is specified, the build must either (a) specify 'build.logs_bucket', (b) use the REGIONAL_USER_OWNED_BUCKET ..., or (c) use either CLOUD_LOGGING_ONLY / NONE logging options` になる | カスタムサービスアカウントを指定する場合、Cloud Buildは`options.logging`の明示を要求する(`--suppress-logs`フラグではこの要件を満たせないことを確認済み)。`--tag`のショートハンドではなく、`options.logging: CLOUD_LOGGING_ONLY`を設定した`cloudbuild/android/cloudbuild-builder-image.yaml`(`--config`)を使う(手順2の最新のコマンド例を参照) |
| GitHub Actionsのログが`Waiting for build to complete. Polling interval: 1 second(s).`のまま進まない(ように見える) | **これは仕様であり、ハングしているわけではない**(`options.logging: CLOUD_LOGGING_ONLY`環境で`gcloud builds log --stream`(非beta)を使うとログ内容が一切表示されないため)。本当に進行しているかどうかは、GCP Console、`gcloud builds describe <BUILD_ID> --region=asia-northeast1 --format="value(status)"`(`WORKING`なら進行中)で確認する |
| `gcloud builds submit`が権限エラーで失敗する | `gha-android-builder`に`roles/cloudbuild.builds.editor`と、`cloud-build-android`への`roles/iam.serviceAccountUser`が付与されているか確認(手順4) |
| `ERROR: (gcloud.builds.submit) The user is forbidden from accessing the bucket [...]` + `"serviceusage.services.use"`という文言のエラー | このエラー文言は汎用的な案内文で、実際の原因が別にあっても表示される。`--verbosity=debug`を付けて再実行すると、実際には`storage.buckets.get`の403であることが多い。`gha-android-builder`にソース転送用バケットへの`roles/storage.legacyBucketReader`(手順4)が付与されているか確認する |
| `restore-cache`/`save-cache`が失敗する(権限エラー) | `cloud-build-android`にキャッシュバケットへの`roles/storage.objectAdmin`が付与されているか確認 |
| `save-cache`ステップが`ResumableUploadException: 503 Server Error`等のGCS一時エラーで失敗する | GCS側の一時的な障害であり、ビルド自体の問題ではない。`save-cache`には`allowFailure: true`を設定しているため、ここで失敗してもビルド全体は`SUCCESS`扱いになり、成果物(APK)はその前の`upload-artifacts`ステップでGCSに保存済み(次回ビルドは前回保存分のキャッシュ、または無しで動く)。キャッシュの復元・保存・成果物のアップロードには、429/5xxを自動リトライする`gcloud storage`を使っている(`gsutil`はResumable Upload中の503でリトライせず終了することがある。issue #19)。並列コンポジットアップロードは`CLOUDSDK_STORAGE_PARALLEL_COMPOSITE_UPLOAD_ENABLED=False`で無効化しており、キャッシュは通常のオブジェクトとして保存される(その分、数GiBのGradleキャッシュは分割されず単一のアップロードになる)。一時エラーが頻発する場合は、Gradleキャッシュ(数GiB)から`daemon/`などの不要なディレクトリを保存対象から外してアップロード量を減らすことを検討する |
| `upload-artifacts`ステップがGCSの5xxエラーで失敗する | `gcloud storage`の自動リトライでも回復しなかった場合。成果物の保存はビルドの目的そのものなので`allowFailure`は付けておらず、ビルドは失敗扱いになる。GCSの障害状況(Google Cloud Status Dashboard)を確認し、ワークフローを再実行する |
| `FAILED_PRECONDITION: ... due to quota restrictions, Cloud Build cannot run builds of this machine type in this region` | `E2_HIGHCPU_32`等の上位マシンタイプはプロジェクト/リージョンにquotaが無いと使えない。GCP Console → IAM と管理 → 割り当て(Quotas)でCloud Build APIのマシンタイプ別quotaを確認し、引き上げ申請するか、`E2_HIGHCPU_8`(quota申請不要な標準サイズ)に留める |
| `develop`へマージしたのに`android-cloud-build.yml`が起動しない | `mobile/**`配下に変更が含まれているか確認する(`paths`フィルタで絞り込んでいるため、`mobile/`以外だけの変更では起動しない)。手動確認したい場合は`workflow_dispatch`で実行する |
| developビルド(release)のAPKをインストールしても起動しない・クラッシュする | `main`向けのdebug鍵署名は問題の原因になりにくいが、`mobile/android/app/build.gradle`が想定通り生成されているか(`buildTypes.release`に`applicationIdSuffix ".develop"`が入っているか)を`cloudbuild.yaml`の`prebuild`ステップ後のログで確認する。想定外のエラーの場合はCloud Build/Android側のスタックトレースを確認する |
| feature用ビルド(debug)のAPKを起動すると赤い画面(`Unable to load script`等)になる | debugビルドはMetro経由でJSを読み込む構成のため、`npm run dev:client`でMetroを起動して端末と接続していない状態では正常な画面が表示されない。これは既知の挙動であり不具合ではない |
| develop用・feature用のAPKを両方インストールしようとすると片方が上書き/失敗する | `mobile/plugins/withAndroidApplicationIdSuffix.js`が有効か(`mobile/app.json`の`plugins`に登録されているか)を確認する。`npx expo prebuild --clean`を実行し、`android/app/build.gradle`の`buildTypes`に`applicationIdSuffix`が入っているか確認する |
| ホーム画面の2つのアプリのアイコン下の表示名が同じ(`Repeating Recorder`のまま)になっている | 同上の確認に加え、`android/app/build.gradle`の`buildTypes.debug`/`buildTypes.release`それぞれに`resValue "string", "app_name", ...`が入っているか確認する。古いビルドのAPKが端末にキャッシュされている場合は一度アンインストールしてから最新のAPKを入れ直す |
| 明示的なエラーメッセージが出ないまま`Cloud Build finished with status INTERNAL_ERROR`になる | `gcloud logging read 'resource.type="build" AND resource.labels.build_id="<BUILD_ID>"' --project=<PROJECT_ID> --format=json`でCloud Logging側を確認する。React NativeのNew Architecture(Fabric)は複数モジュールのCMakeネイティブビルドが同時実行されるタイミングでハングする事象が姉妹プロジェクトで報告されている。`mobile/plugins/withGradleParallelDisabled.js`で`org.gradle.parallel=false`を設定済みのため通常は発生しないはずだが、再発する場合はCloud Build上の実際のマシンリソース(メモリ/ディスク)使用状況もあわせて確認する |
| Cloud Buildのログで`Task :app:configureCMakeDebug[<ABI>]`や`Task :xxx:configureCMakeDebug[<ABI>]`が長時間出力される | New Architecture有効時、CMakeの構成(configure)自体がABI・モジュールごとに数分〜十数分かかることがあり、それ自体は異常ではない。ただし**異なるモジュール・異なるABIのタスクが入り乱れて出力される場合はGradleが並列実行している兆候**であり、上記のハング事象につながりうる。`mobile/plugins/withGradleParallelDisabled.js`が有効になっているか(`mobile/app.json`の`plugins`に登録されているか)を確認する |

---

## 将来の拡張性(本書の対象外)

- **`main`ブランチ(本番リリース)のビルド・デプロイ方式**: ストア提出用の実署名鍵によるビルド生成、および将来のGoogle Play / Play Storeへの自動デプロイの方式は未確定。決定次第、本書とは別のドキュメントとして整備する
