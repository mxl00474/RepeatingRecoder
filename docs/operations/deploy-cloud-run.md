# 音響分析API Cloud Run デプロイ手順書

> 対象: `backend/`(音響分析API。スペクトログラム・フォルマント表示、Issue #11)
> 設計: `docs/design/architecture.md`「音響分析機能(Issue #11)」「Cloud Run の推奨設定」

## 概要

| 項目 | 内容 |
|------|------|
| 目的 | 音響分析API(FastAPI)を Google Cloud Run で動かす |
| トリガー | `develop` へのマージ(`backend/**` の変更時)で自動デプロイ。手動実行(`workflow_dispatch`)も可 |
| ワークフロー | `.github/workflows/backend-deploy.yml` |
| Cloud Build設定 | `cloudbuild/backend/cloudbuild.yaml`(Dockerイメージのビルドと push のみ) |
| 課金方針 | **最小インスタンス数0(都度起動)**。リクエストがない時は課金されない。最大インスタンス数2で費用の上限を固定 |
| 認証 | 静的APIキー(`X-API-Key` ヘッダー)。キーは Secret Manager で管理 |

```
GitHub Actions (develop へ push)
  ├─ Workload Identity 連携で gha-android-builder として認証
  ├─ gcloud builds submit backend/ → Cloud Build(cloud-build-android として実行)
  │     └─ docker build → Artifact Registry (analysis-api) に push
  ├─ gcloud run deploy repeating-recorder-analysis
  │     └─ 実行SA: analysis-api-runtime / Secret: analysis-api-key → ANALYSIS_API_KEY
  └─ GET /healthz でスモークテスト
```

## 前提条件

Android ネイティブビルドの手順書(`docs/operations/deploy-android.md`)の手順1・4〜6が完了していること。本書はそこで作成した以下のリソースを再利用する。

| リソース | 名前(deploy-android.md の例) | 用途 |
|---------|--------------------------|------|
| GCPプロジェクト | `repeatingrecorder-build` | 同じプロジェクトに Cloud Run サービスを作る |
| Workload Identity プール | `github-pool` / `github-provider` | GitHub Actions からの認証 |
| GitHub Actions 用SA | `gha-android-builder` | ビルドの投入と Cloud Run へのデプロイ(本書で権限を追加) |
| Cloud Build 実行SA | `cloud-build-android` | イメージのビルド・push(本書で権限を追加) |
| ソース転送用バケット | `vars.CLOUDBUILD_STAGING_BUCKET` | `gcloud builds submit` のソースアップロード先 |

以下のコマンドでは、プロジェクトIDとリージョンを環境変数に入れておく。

```bash
export PROJECT_ID=repeatingrecorder-build
export REGION=asia-northeast1
gcloud config set project "$PROJECT_ID"
```

## 手順1: 必要なAPIの有効化

```bash
gcloud services enable \
  run.googleapis.com \
  secretmanager.googleapis.com \
  artifactregistry.googleapis.com \
  cloudbuild.googleapis.com
```

## 手順2: Artifact Registry リポジトリの作成

```bash
gcloud artifacts repositories create analysis-api \
  --repository-format=docker \
  --location="$REGION" \
  --description="Repeating Recorder 音響分析API"

# Cloud Build 実行SAに push 権限を付与
gcloud artifacts repositories add-iam-policy-binding analysis-api \
  --location="$REGION" \
  --member="serviceAccount:cloud-build-android@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/artifactregistry.writer"
```

古いイメージが溜まり続けないよう、クリーンアップポリシー(例: 最新5件のみ保持)を設定しておくとよい。

```bash
cat > /tmp/cleanup-policy.json <<'EOF'
[
  {"name": "keep-latest-5", "action": {"type": "Keep"}, "mostRecentVersions": {"keepCount": 5}},
  {"name": "delete-old", "action": {"type": "Delete"}, "condition": {"olderThan": "1d"}}
]
EOF
gcloud artifacts repositories set-cleanup-policies analysis-api \
  --location="$REGION" --policy=/tmp/cleanup-policy.json
```

## 手順3: APIキーの作成(Secret Manager)

```bash
# 推測されにくいランダムなキーを生成して登録する(キーはターミナル履歴に残さない)
python3 -c "import secrets; print(secrets.token_urlsafe(32), end='')" \
  | gcloud secrets create analysis-api-key --data-file=- --replication-policy=automatic
```

モバイルアプリに設定するため、キーの値を確認する場合:

```bash
gcloud secrets versions access latest --secret=analysis-api-key
```

## 手順4: 実行用サービスアカウントの作成

Cloud Run のコンテナが動作するSA。APIキーの読み取りだけを許可する(他のGCPリソースへの権限は付与しない)。

```bash
gcloud iam service-accounts create analysis-api-runtime \
  --display-name="Analysis API runtime"

gcloud secrets add-iam-policy-binding analysis-api-key \
  --member="serviceAccount:analysis-api-runtime@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

## 手順5: GitHub Actions 用SAへのデプロイ権限の追加

```bash
GHA_SA="gha-android-builder@${PROJECT_ID}.iam.gserviceaccount.com"

# Cloud Run サービスの作成・更新(IAMポリシーの設定を含むため run.admin)
gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="serviceAccount:${GHA_SA}" \
  --role="roles/run.admin"

# 実行用SAとして Cloud Run をデプロイする権限(actAs)
gcloud iam service-accounts add-iam-policy-binding \
  "analysis-api-runtime@${PROJECT_ID}.iam.gserviceaccount.com" \
  --member="serviceAccount:${GHA_SA}" \
  --role="roles/iam.serviceAccountUser"
```

> `--allow-unauthenticated`(未認証の呼び出しを許可し、アプリ側のAPIキーで認証する)を指定してデプロイするため、`roles/run.admin` が必要になる(`roles/run.developer` では IAM ポリシーを設定できない)。組織ポリシーで「ドメイン制限付き共有」が有効な場合は `allUsers` を付与できないため、プロジェクトの組織ポリシーを確認すること。

## 手順6: GitHub Actions Secrets/Variables の確認

新しく追加する Secret/Variable はない。以下が `deploy-android.md` 手順6で設定済みであることを確認する。

| 種別 | 名前 | 用途 |
|------|------|------|
| Secret | `GCP_WORKLOAD_IDP` | Workload Identity プロバイダー |
| Secret | `GCP_SERVICE_ACCOUNT` | `gha-android-builder` のメールアドレス |
| Variable | `GCP_PROJECT_ID` | プロジェクトID |
| Variable | `GCP_REGION` | `asia-northeast1`(Cloud Run・Artifact Registry・Cloud Build 共通) |
| Variable | `CLOUDBUILD_SERVICE_ACCOUNT` | `cloud-build-android` のリソース名 |
| Variable | `CLOUDBUILD_STAGING_BUCKET` | ソース転送用バケット |
| Secret(任意) | `SLACK_WEBHOOK_URL` | デプロイ結果の通知 |

## 手順7: 初回デプロイと動作確認

GitHub の Actions 画面で「Backend Deploy (Cloud Run)」を手動実行(`workflow_dispatch`)する。完了後、サービスのURLを確認する。

```bash
URL=$(gcloud run services describe repeating-recorder-analysis \
  --region="$REGION" --format='value(status.url)')
echo "$URL"

# ヘルスチェック(認証不要)。初回はコールドスタートで数秒かかる
curl -sS "$URL/healthz"

# 解析(手元の音声ファイルで確認)
API_KEY=$(gcloud secrets versions access latest --secret=analysis-api-key)
curl -sS -o /tmp/result.json -w "HTTP %{http_code} %{time_total}s\n" \
  -H "X-API-Key: $API_KEY" -H "Accept-Encoding: gzip" \
  -F "file=@voice.m4a;type=audio/mp4" \
  "$URL/api/v1/analysis"
```

### 処理時間・コールドスタートの計測(Phase 1 のタスク)

10秒・30秒・60秒の音声で、ウォーム時(連続実行の2回目以降)とコールドスタート時(15分以上間隔を空けた初回)の `time_total` を記録し、`.steering/20260926-spectrogram-formant-display/design.md` の見積もりを更新する。サーバー内の処理時間は Cloud Logging の `analysis done ... elapsed_ms=...` で確認できる。

## モバイルアプリへの設定

アプリはビルド時の環境変数で解析APIのURLとキーを埋め込む。**未設定のビルドでは音響分析機能のUI(表示切替ボタン)が表示されない**。

| 環境変数 | 値 |
|---------|----|
| `EXPO_PUBLIC_ANALYSIS_API_URL` | 手順7で確認した Cloud Run のURL(末尾の `/` なし) |
| `EXPO_PUBLIC_ANALYSIS_API_KEY` | 手順3のAPIキー |

- **ローカル開発・feature ブランチの dev client**(`android-dev-client-build.yml`): JSはローカルの Metro から配信されるため、`mobile/.env.local` に記載する(`.gitignore` 済み。コミットしない)。`.env.local` を変更したら Metro を再起動する
- **develop の release ビルド**(`android-cloud-build.yml`): JSをバンドルに埋め込むため、以下を設定する。未設定の場合もビルドは成功し、音響分析機能のUIが非表示になる
  - GitHub Variable `ANALYSIS_API_URL` に Cloud Run のURLを設定する(ワークフローが置換変数 `_ANALYSIS_API_URL` として `cloudbuild/android/cloudbuild.yaml` に渡す)
  - APIキーは、ビルド中に Secret Manager(手順3の `analysis-api-key`)から直接取得する。置換変数で渡すとビルド設定・ログに平文で残るため、GitHub Secret には登録しない。Cloud Build 実行SAに読み取り権限を付与する:

```bash
gcloud secrets add-iam-policy-binding analysis-api-key \
  --member="serviceAccount:cloud-build-android@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

> ⚠️ `EXPO_PUBLIC_` 付きの環境変数はアプリのJSバンドルにそのまま埋め込まれるため、APKから抽出可能。APIキーは不正利用の完全な防止にはならず、最大インスタンス数で費用の上限を固定している(`docs/design/architecture.md`「音響分析機能のデータ送信」)。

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
  | gcloud secrets versions add analysis-api-key --data-file=-
# Cloud Run は "latest" を参照しているため、新しいリビジョンのデプロイで反映される
gcloud run services update repeating-recorder-analysis --region="$REGION" \
  --update-secrets=ANALYSIS_API_KEY=analysis-api-key:latest
```

新しいキーを埋め込んだアプリを配布するまで、古いキーのアプリはAPIを使えなくなる点に注意する。

### コスト

- 最小インスタンス数0のため、リクエストがない時間は課金されない
- 1リクエストあたり数秒程度のCPU時間のみで、個人利用では無料枠の範囲に収まる見込み
- 最大インスタンス数2で、APIキーが漏洩した場合も費用の上限が固定される。不審な利用があれば手順「APIキーのローテーション」を行う

## トラブルシューティング

| 症状 | 原因と対処 |
|------|-----------|
| デプロイで `PERMISSION_DENIED: Permission 'iam.serviceaccounts.actAs' denied` | 手順5の `roles/iam.serviceAccountUser` が不足している |
| デプロイで `Secret ... not found` / 起動時に `ANALYSIS_API_KEY` の検証エラー | 手順3のSecret作成、手順4の `secretAccessor` 付与を確認する |
| `gcloud builds submit` が `storage.objects.get` で失敗 | `deploy-android.md` 手順2・4のソース転送用バケットの権限を確認する |
| イメージの push で `artifactregistry.repositories.uploadArtifacts` 拒否 | 手順2の `roles/artifactregistry.writer` 付与を確認する |
| develop のAPKで切替ボタンが表示されない | `vars.ANALYSIS_API_URL` が未設定、または Cloud Build のログに `analysis-api-key is not available` が出ている(上記 `secretAccessor` の付与を確認) |
| アプリで「解析サーバーに接続できませんでした」 | URL(`EXPO_PUBLIC_ANALYSIS_API_URL`)の誤り、またはコールドスタート中のタイムアウト(30秒)。`/healthz` を確認する |
| 401 `UNAUTHORIZED` | アプリに埋め込んだキーと Secret Manager の最新バージョンが一致していない |

> 本書の手順とワークフローは、GCP実環境にアクセスできない環境で作成したため、初回実行時に手順どおりに動くことを確認し、差分があれば本書を更新すること。
