# 音響分析API Cloud Run デプロイ手順書

> 対象: `backend/`(音響分析API。スペクトログラム・フォルマント表示、Issue #11)
> 設計: `docs/design/architecture.md`「音響分析機能(Issue #11)」「GCPプロジェクトの構成」「Cloud Run の推奨設定」

## 概要

| 項目 | 内容 |
|------|------|
| 目的 | 音響分析API(FastAPI)を Google Cloud Run で動かす |
| トリガー | `develop` へのマージ(`backend/**` の変更時)で自動デプロイ。`backend/scripts/**`(動作確認用の開発ツール)だけの変更では実行しない。手動実行(`workflow_dispatch`)も可 |
| ワークフロー | `.github/workflows/backend-deploy.yml` |
| Cloud Build設定 | `cloudbuild/backend/cloudbuild.yaml`(Dockerイメージのビルドと push のみ) |
| 課金方針 | **最小インスタンス数0(都度起動)**。リクエストがない時は課金されない。最大インスタンス数2で費用の上限を固定 |
| 認証 | 静的APIキー(`X-API-Key` ヘッダー)。キーは Secret Manager で管理 |

### プロジェクト構成(ビルド用と実行用を分ける)

ビルド用のプロジェクトと、APIが動作する実行用のプロジェクトを分ける。ビルド用のサービスアカウントの権限で実行環境(APIキー・Cloud Run)を操作できないようにし、ビルド側の設定ミスや割り当て(クォータ)の消費が実行環境に影響しないようにするため(設計の詳細は `docs/design/architecture.md`「GCPプロジェクトの構成」)。

| プロジェクト | 役割 | 置くもの |
|------------|------|---------|
| `repeatingrecorder-build`(既存) | ビルド | Cloud Build、Artifact Registry(`analysis-api` リポジトリ)、Workload Identity プール、GitHub Actions 用SA(`gha-android-builder`)、Cloud Build 実行SA(`cloud-build-android`) |
| `repeatingrecorder-dev`(本書で作成) | 実行(開発・個人利用) | Cloud Run サービス、APIキー(Secret Manager)、実行用SA、デプロイ用SA |
| `repeatingrecorder-prod`(一般公開時に作成) | 実行(本番) | `dev` と同じ構成(下記「本番プロジェクトの追加」) |

- イメージはビルド用プロジェクトで1回だけビルドし、実行用プロジェクトの Cloud Run はそのイメージを参照する
- **プロジェクトを分けても料金は増えない**。プロジェクトの作成自体は無料で、課金は利用したリソースの量のみ。無料枠は請求先アカウント単位で計算される(Google Cloud 公式ドキュメント: "monthly usage limits that are calculated per billing account")ため、全プロジェクトを同じ請求先アカウントに紐付ければ、無料枠はプロジェクト数に関係なく共有される

```
GitHub Actions (develop へ push)
  ├─ [ビルド] Workload Identity 連携で gha-android-builder として認証(repeatingrecorder-build)
  │     └─ gcloud builds submit backend/ → Cloud Build(cloud-build-android として実行)
  │           └─ docker build → Artifact Registry (repeatingrecorder-build/analysis-api) に push
  ├─ [デプロイ] 同じ Workload Identity 連携で analysis-deployer として認証(repeatingrecorder-dev)
  │     └─ gcloud run deploy repeating-recorder-analysis(repeatingrecorder-dev)
  │           ├─ イメージの読み取り権限を確認: analysis-deployer / Cloud Run サービスエージェント(analysis-api の reader)
  │           └─ 実行SA: analysis-api-runtime / Secret: analysis-api-key → ANALYSIS_API_KEY
  └─ GET /health でスモークテスト
```

## 前提条件

Android ネイティブビルドの手順書(`docs/operations/deploy-android.md`)の手順1〜6が完了していること。本書はそこで作成した以下のリソースを再利用する。

| リソース | 名前(deploy-android.md の例) | 本書での用途 |
|---------|--------------------------|------|
| ビルド用プロジェクト | `repeatingrecorder-build` | イメージのビルドと保管 |
| Workload Identity プール | `github-pool` / `github-provider` | GitHub Actions からの認証(実行用プロジェクトのデプロイ用SAにも使う) |
| GitHub Actions 用SA | `gha-android-builder` | ビルドの投入のみ(実行用プロジェクトへの権限は付与しない) |
| Cloud Build 実行SA | `cloud-build-android` | イメージのビルド・push |
| ソース転送用バケット | `vars.CLOUDBUILD_STAGING_BUCKET` | `gcloud builds submit` のソースアップロード先 |

以下のコマンドでは、プロジェクトIDとリージョンを環境変数に入れておく。

```bash
export BUILD_PROJECT_ID=repeatingrecorder-build
export APP_PROJECT_ID=repeatingrecorder-dev     # 本番を追加する際は repeatingrecorder-prod
export REGION=asia-northeast1
```

## 手順1: 実行用プロジェクトの作成

```bash
gcloud projects create "$APP_PROJECT_ID" --name="RepeatingRecorder dev"

# ビルド用プロジェクトと同じ請求先アカウントに紐付ける(無料枠を共有するため)
BILLING_ACCOUNT=$(gcloud billing projects describe "$BUILD_PROJECT_ID" \
  --format='value(billingAccountName)' | sed 's#billingAccounts/##')
gcloud billing projects link "$APP_PROJECT_ID" --billing-account="$BILLING_ACCOUNT"

gcloud services enable run.googleapis.com secretmanager.googleapis.com \
  --project="$APP_PROJECT_ID"

# ビルド用プロジェクト側(deploy-android.md で有効化済みであれば不要)
gcloud services enable artifactregistry.googleapis.com cloudbuild.googleapis.com \
  --project="$BUILD_PROJECT_ID"
```

> 請求先アカウントに予算アラート(例: 月1,000円)を設定しておくと、APIキーの漏洩などで想定外の利用があった場合に気付ける(コンソールの「お支払い > 予算とアラート」)。

## 手順2: Artifact Registry リポジトリの作成(ビルド用プロジェクト)

```bash
gcloud artifacts repositories create analysis-api \
  --project="$BUILD_PROJECT_ID" \
  --repository-format=docker \
  --location="$REGION" \
  --description="Repeating Recorder 音響分析API"

# Cloud Build 実行SAに push 権限を付与
gcloud artifacts repositories add-iam-policy-binding analysis-api \
  --project="$BUILD_PROJECT_ID" --location="$REGION" \
  --member="serviceAccount:cloud-build-android@${BUILD_PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/artifactregistry.writer"

# 実行用プロジェクトの Cloud Run(サービスエージェント)にイメージの取得権限だけを付与
APP_PROJECT_NUMBER=$(gcloud projects describe "$APP_PROJECT_ID" --format='value(projectNumber)')
gcloud artifacts repositories add-iam-policy-binding analysis-api \
  --project="$BUILD_PROJECT_ID" --location="$REGION" \
  --member="serviceAccount:service-${APP_PROJECT_NUMBER}@serverless-robot-prod.iam.gserviceaccount.com" \
  --role="roles/artifactregistry.reader"
```

> Cloud Run のサービスエージェント(`service-<プロジェクト番号>@serverless-robot-prod.iam.gserviceaccount.com`)は、実行用プロジェクトで Cloud Run API を有効化した時点(手順1)で作成される。

古いイメージが溜まり続けないよう、クリーンアップポリシー(例: 最新5件のみ保持)を設定しておくとよい。

```bash
cat > /tmp/cleanup-policy.json <<'JSON'
[
  {"name": "keep-latest-5", "action": {"type": "Keep"}, "mostRecentVersions": {"keepCount": 5}},
  {"name": "delete-old", "action": {"type": "Delete"}, "condition": {"olderThan": "1d"}}
]
JSON
gcloud artifacts repositories set-cleanup-policies analysis-api \
  --project="$BUILD_PROJECT_ID" --location="$REGION" --policy=/tmp/cleanup-policy.json
```

## 手順3: APIキーの作成(実行用プロジェクトの Secret Manager)

```bash
# 推測されにくいランダムなキーを生成して登録する(キーはターミナル履歴に残さない)
python3 -c "import secrets; print(secrets.token_urlsafe(32), end='')" \
  | gcloud secrets create analysis-api-key --project="$APP_PROJECT_ID" \
      --data-file=- --replication-policy=automatic
```

モバイルアプリに設定するため、キーの値を確認する場合:

```bash
gcloud secrets versions access latest --secret=analysis-api-key --project="$APP_PROJECT_ID"
```

## 手順4: 実行用サービスアカウントの作成(実行用プロジェクト)

Cloud Run のコンテナが動作するSA。APIキーの読み取りだけを許可する(他のGCPリソースへの権限は付与しない)。

```bash
gcloud iam service-accounts create analysis-api-runtime \
  --project="$APP_PROJECT_ID" --display-name="Analysis API runtime"

gcloud secrets add-iam-policy-binding analysis-api-key --project="$APP_PROJECT_ID" \
  --member="serviceAccount:analysis-api-runtime@${APP_PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

## 手順5: デプロイ用サービスアカウントの作成(実行用プロジェクト)

GitHub Actions が Cloud Run へデプロイするためだけのSA。ビルド用の `gha-android-builder` には実行用プロジェクトの権限を与えず、デプロイはこのSAで行う。

```bash
DEPLOYER_SA="analysis-deployer@${APP_PROJECT_ID}.iam.gserviceaccount.com"

gcloud iam service-accounts create analysis-deployer \
  --project="$APP_PROJECT_ID" --display-name="Analysis API deployer (GitHub Actions)"

# Cloud Run サービスの作成・更新(IAMポリシーの設定を含むため run.admin)
gcloud projects add-iam-policy-binding "$APP_PROJECT_ID" \
  --member="serviceAccount:${DEPLOYER_SA}" \
  --role="roles/run.admin"

# 実行用SAとして Cloud Run をデプロイする権限(actAs)
gcloud iam service-accounts add-iam-policy-binding \
  "analysis-api-runtime@${APP_PROJECT_ID}.iam.gserviceaccount.com" \
  --project="$APP_PROJECT_ID" \
  --member="serviceAccount:${DEPLOYER_SA}" \
  --role="roles/iam.serviceAccountUser"

# ビルド用プロジェクトの Artifact Registry(analysis-api)からイメージを読み取る権限。
# 別プロジェクトのイメージを指定した gcloud run deploy は、Cloud Run サービスエージェント(手順2)
# だけでなく、デプロイを実行するアカウント自身にもイメージの読み取り権限を要求する
gcloud artifacts repositories add-iam-policy-binding analysis-api \
  --project="$BUILD_PROJECT_ID" --location="$REGION" \
  --member="serviceAccount:${DEPLOYER_SA}" \
  --role="roles/artifactregistry.reader"

# ビルド用プロジェクトの Workload Identity プール経由で、このリポジトリの
# GitHub Actions だけがこのSAを名乗れるようにする(プール・プロバイダーは新設しない)
BUILD_PROJECT_NUMBER=$(gcloud projects describe "$BUILD_PROJECT_ID" --format='value(projectNumber)')
gcloud iam service-accounts add-iam-policy-binding "$DEPLOYER_SA" \
  --project="$APP_PROJECT_ID" \
  --role="roles/iam.workloadIdentityUser" \
  --member="principalSet://iam.googleapis.com/projects/${BUILD_PROJECT_NUMBER}/locations/global/workloadIdentityPools/github-pool/attribute.repository/mxl00474/RepeatingRecoder"
```

> イメージの読み取りには2つの権限付与が必要になる。デプロイ時に `analysis-deployer`(本手順)の権限が確認され、コンテナ起動時のイメージ取得には Cloud Run サービスエージェント(手順2)の権限が使われる。付与するのは `analysis-api` リポジトリの読み取り(`roles/artifactregistry.reader`)だけで、ビルド用プロジェクトの他のリソースへの権限は与えない。
>
> `--allow-unauthenticated`(未認証の呼び出しを許可し、アプリ側のAPIキーで認証する)を指定してデプロイするため、`roles/run.admin` が必要になる(`roles/run.developer` では IAM ポリシーを設定できない)。組織ポリシーで「ドメイン制限付き共有」が有効な場合は `allUsers` を付与できないため、プロジェクトの組織ポリシーを確認すること。

## 手順6: GitHub Actions Secrets/Variables の設定

`Settings > Secrets and variables > Actions` で以下を**追加**する。

| 種別 | 名前 | 値 |
|------|------|-----|
| Variable | `ANALYSIS_GCP_PROJECT_ID` | `repeatingrecorder-dev` |
| Secret | `ANALYSIS_DEPLOY_SERVICE_ACCOUNT` | `analysis-deployer@repeatingrecorder-dev.iam.gserviceaccount.com` |

以下は `deploy-android.md` 手順6で設定済みのものをそのまま使う(ビルド用プロジェクトの値)。

| 種別 | 名前 | 本書での用途 |
|------|------|------|
| Secret | `GCP_WORKLOAD_IDP` | Workload Identity プロバイダー(ビルド・デプロイ共通) |
| Secret | `GCP_SERVICE_ACCOUNT` | `gha-android-builder`(ビルドの投入のみ) |
| Variable | `GCP_PROJECT_ID` | `repeatingrecorder-build`(ビルド・イメージの保管先) |
| Variable | `GCP_REGION` | `asia-northeast1`(Cloud Run・Artifact Registry・Cloud Build 共通) |
| Variable | `CLOUDBUILD_SERVICE_ACCOUNT` | `cloud-build-android` のリソース名 |
| Variable | `CLOUDBUILD_STAGING_BUCKET` | ソース転送用バケット |
| Secret(任意) | `SLACK_WEBHOOK_URL` | デプロイ結果の通知 |

## 手順7: 初回デプロイと動作確認

GitHub の Actions 画面で「Backend Deploy (Cloud Run)」を手動実行(`workflow_dispatch`)する。完了後、サービスのURLを確認する。

```bash
URL=$(gcloud run services describe repeating-recorder-analysis \
  --project="$APP_PROJECT_ID" --region="$REGION" --format='value(status.url)')
echo "$URL"

# ヘルスチェック(認証不要)。初回はコールドスタートで数秒かかる
curl -sS "$URL/health"

# 解析(手元の音声ファイルで確認)
API_KEY=$(gcloud secrets versions access latest --secret=analysis-api-key --project="$APP_PROJECT_ID")
# --compressed: gzip で受け取り(アプリと同じ条件)、展開して保存する
curl -sS --compressed -o /tmp/result.json \
  -w "HTTP %{http_code} 送信 %{size_upload}B 受信 %{size_download}B %{time_total}s\n" \
  -H "X-API-Key: $API_KEY" \
  -F "file=@voice.m4a;type=audio/mp4" \
  "$URL/api/v1/analysis"
```

- `-F` の値は必ず `@` で始める(`file=@<パス>`)。`@` がないとファイルの中身ではなくパスの文字列が送られ、`400 INVALID_PARAMETER`(`Invalid fields: body.file`)になる
- `送信` のバイト数が音声ファイルのサイズとほぼ同じであれば、ファイルは正しく送られている

結果のスペクトログラムは、`backend/scripts/view_spectrogram.py` でPNG画像にして確認できる(`numpy` と `matplotlib` が必要)。画像の見方・エラー時の対処など、詳しい使い方は [`backend/scripts/README.md`](../../backend/scripts/README.md) を参照。

```bash
pip install numpy matplotlib
python3 backend/scripts/view_spectrogram.py /tmp/result.json -o spectrogram.png
```

### 処理時間・コールドスタートの計測(Phase 1 のタスク)

10秒・30秒・60秒の音声で、ウォーム時(連続実行の2回目以降)とコールドスタート時(15分以上間隔を空けた初回)の `time_total` を記録し、`.steering/20260926-spectrogram-formant-display/design.md` の見積もりを更新する。サーバー内の処理時間は、実行用プロジェクトの Cloud Logging の `analysis done ... elapsed_ms=...` で確認できる。

## モバイルアプリへの設定

アプリはビルド時の環境変数で解析APIのURLとキーを埋め込む。**未設定のビルドでは音響分析機能のUI(表示切替ボタン)が表示されない**。

| 環境変数 | 値 |
|---------|----|
| `EXPO_PUBLIC_ANALYSIS_API_URL` | 手順7で確認した Cloud Run のURL(末尾の `/` なし) |
| `EXPO_PUBLIC_ANALYSIS_API_KEY` | 手順3のAPIキー |

- **ローカル開発・feature ブランチの dev client**(`android-dev-client-build.yml`): JSはローカルの Metro から配信されるため、`mobile/.env.local` に記載する(`.gitignore` 済み。コミットしない)。`.env.local` を変更したら Metro を再起動する
- **develop の release ビルド**(`android-cloud-build.yml`): JSをバンドルに埋め込むため、以下を設定する。未設定の場合もビルドは成功し、音響分析機能のUIが非表示になる
  - GitHub Variable `ANALYSIS_API_URL` に Cloud Run のURLを設定する。ワークフローはこれと `ANALYSIS_GCP_PROJECT_ID`(手順6)を、置換変数 `_ANALYSIS_API_URL` / `_ANALYSIS_PROJECT_ID` として `cloudbuild/android/cloudbuild.yaml` に渡す
  - APIキーは、ビルド中に実行用プロジェクトの Secret Manager(手順3の `analysis-api-key`)から直接取得する。置換変数で渡すとビルド設定・ログに平文で残るため、GitHub Secret には登録しない。Cloud Build 実行SAには、**このSecretだけ**の読み取り権限を付与する(実行用プロジェクトの他のリソースへの権限は付与しない):

```bash
gcloud secrets add-iam-policy-binding analysis-api-key --project="$APP_PROJECT_ID" \
  --member="serviceAccount:cloud-build-android@${BUILD_PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

> ⚠️ `EXPO_PUBLIC_` 付きの環境変数はアプリのJSバンドルにそのまま埋め込まれるため、APKから抽出可能。APIキーは不正利用の完全な防止にはならず、最大インスタンス数で費用の上限を固定している(`docs/design/architecture.md`「音響分析機能のデータ送信」)。

## 本番プロジェクトの追加(一般公開時)

一般公開する際は、本番用の実行プロジェクト `repeatingrecorder-prod` を追加し、`dev` とは別のAPIキー・Cloud Run サービスで運用する。ビルド用プロジェクトとイメージは共用する(`dev` で確認したイメージをそのまま本番へデプロイできる)。

1. `APP_PROJECT_ID=repeatingrecorder-prod` として手順1・3〜5を実行し、手順2の「実行用プロジェクトの Cloud Run にイメージの取得権限を付与」を `prod` のプロジェクト番号で実行する
2. 本番へのデプロイ用ワークフローを用意する(例: `main` へのマージやリリースタグで起動し、`ANALYSIS_GCP_PROJECT_ID` / `ANALYSIS_DEPLOY_SERVICE_ACCOUNT` に `prod` の値を使う)。GitHub Environments(`dev` / `prod`)で同名の Variable/Secret を環境ごとに持たせると、ワークフローを共通化でき、`prod` への実行に承認(Required reviewers)を必須にできる
3. 本番用アプリのビルドには `prod` のURL・APIキーを埋め込む(本番ビルドの方式は `deploy-android.md` の範囲外として別途整備する)
4. 公開時には、静的APIキーから Firebase App Check または OAuth 認証への移行を検討する(`docs/design/architecture.md`「音響分析機能のデータ送信」)

## ローカルでの起動

```bash
cd backend
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
ANALYSIS_API_KEY=local-key uvicorn main:app --reload --host 0.0.0.0 --port 8080
```

実機からローカルのAPIに接続する場合は、`mobile/.env.local` の `EXPO_PUBLIC_ANALYSIS_API_URL` に `http://<PCのLAN IP>:8080` を指定する。

## 運用

### APIキーのローテーション

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(32), end='')" \
  | gcloud secrets versions add analysis-api-key --project="$APP_PROJECT_ID" --data-file=-
# Cloud Run は "latest" を参照しているため、新しいリビジョンのデプロイで反映される
gcloud run services update repeating-recorder-analysis \
  --project="$APP_PROJECT_ID" --region="$REGION" \
  --update-secrets=ANALYSIS_API_KEY=analysis-api-key:latest
```

新しいキーを埋め込んだアプリを配布するまで、古いキーのアプリはAPIを使えなくなる点に注意する。

### コスト

- 最小インスタンス数0のため、リクエストがない時間は課金されない
- 1リクエストあたり数秒程度のCPU時間のみで、個人利用では無料枠の範囲に収まる見込み
- ビルド用・実行用でプロジェクトを分けても、無料枠は請求先アカウント単位のため料金は増えない(上記「プロジェクト構成」)
- 最大インスタンス数2で、APIキーが漏洩した場合も費用の上限が固定される。不審な利用があれば「APIキーのローテーション」を行う

## トラブルシューティング

| 症状 | 原因と対処 |
|------|-----------|
| デプロイ用の認証で `Permission 'iam.serviceAccounts.getAccessToken' denied` | 手順5の `roles/iam.workloadIdentityUser` を確認する(principalSet のプロジェクト番号は**ビルド用**プロジェクトのもの) |
| デプロイで `PERMISSION_DENIED: Permission 'iam.serviceaccounts.actAs' denied` | 手順5の `roles/iam.serviceAccountUser` が不足している |
| `gcloud run deploy` が `[analysis-deployer@...] does not have permission to access namespaces instance [...]: Permission 'artifactregistry.repositories.downloadArtifacts' denied on resource '.../repositories/analysis-api'` で失敗する(GitHub Actions のログではSA名が Secret のため `***` と表示される) | デプロイ用SA自身にイメージの読み取り権限がない。手順5の、`analysis-deployer` への `analysis-api` リポジトリの `roles/artifactregistry.reader` 付与を確認する |
| デプロイで `Revision ... is not ready` / コンテナ起動時のイメージ取得(`artifactregistry.repositories.downloadArtifacts`)が拒否される(エラーの主体が `service-<番号>@serverless-robot-prod...`) | 手順2の、実行用プロジェクトの Cloud Run サービスエージェントへの `roles/artifactregistry.reader` 付与を確認する |
| デプロイで `Secret ... not found` / 起動時に `ANALYSIS_API_KEY` の検証エラー | 手順3のSecret作成、手順4の `secretAccessor` 付与を確認する |
| `gcloud builds submit` が `storage.objects.get` で失敗 | `deploy-android.md` 手順2・4のソース転送用バケットの権限を確認する |
| イメージの push で `artifactregistry.repositories.uploadArtifacts` 拒否 | 手順2の `roles/artifactregistry.writer` 付与を確認する |
| develop のAPKで切替ボタンが表示されない | `vars.ANALYSIS_API_URL` / `vars.ANALYSIS_GCP_PROJECT_ID` が未設定、または Cloud Build のログに `analysis-api-key is not available` が出ている(「モバイルアプリへの設定」の `secretAccessor` の付与を確認) |
| アプリで「解析サーバーに接続できませんでした」 | URL(`EXPO_PUBLIC_ANALYSIS_API_URL`)の誤り、またはコールドスタート中のタイムアウト(30秒)。`/health` を確認する |
| デプロイは成功するが、スモークテストが `curl: (22) The requested URL returned error: 404` で失敗する | ヘルスチェックのパスが `/healthz` になっていないか確認する。Cloud Run では末尾が `z` の1階層パスが予約されている場合があり、アプリに届かず Google 側の 404 が返る。本プロジェクトは `/health` を使う |
| 解析で 400 `INVALID_PARAMETER`(`Invalid fields: body.file`) | 音声ファイルが送られていない。curl の `-F` が `file=@<パス>` になっているか(`@` の付け忘れ)を確認する |
| 401 `UNAUTHORIZED` | アプリに埋め込んだキーと Secret Manager の最新バージョンが一致していない |

> 本書の手順とワークフローは、GCP実環境にアクセスできない環境で作成したため、初回実行時に手順どおりに動くことを確認し、差分があれば本書を更新すること。
