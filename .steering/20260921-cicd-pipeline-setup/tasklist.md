# タスクリスト

## 🚨 タスク完全完了の原則

**このファイルの全タスクが完了するまで作業を継続すること**(詳細は `.claude/skills/steering/SKILL.md` 参照)

---

## フェーズ1: 姉妹プロジェクト調査

- [x] VoiceTranscript リポジトリを取得
  - [x] `.github/workflows/*.yml`(ci.yml, android-cloud-build.yml, android-dev-client-build.yml, backend-cloud-run-deploy.yml)を確認
  - [x] `cloudbuild/android/*.yaml` / `Dockerfile` を確認
  - [x] `docs/operations/cloud-build-android-setup.md` / `cd-notifications.md` / `gcp-project-setup.md` / `deploy-cloud-run.md` を確認
- [x] RepeatingRecoder の現状確認
  - [x] 既存の `.github/workflows/backend-ci.yml` / `mobile-ci.yml` を確認
  - [x] `docs/design/architecture.md`(ビルド・デプロイ戦略、バックエンドのスコープ)を確認
  - [x] `mobile/package.json` / `app.json`(Expo 構成)を確認

## フェーズ2: Cloud Build 設定ファイル作成

- [x] `cloudbuild/android/Dockerfile` 作成(JDK17 + Android SDK + Node.js 24)
- [x] `cloudbuild/android/cloudbuild.yaml` 作成(リリースビルド、Secret Manager経由の署名)
- [x] `cloudbuild/android/cloudbuild-dev-client.yaml` 作成(開発ビルド)

## フェーズ3: GitHub Actions ワークフロー作成

- [x] `.github/workflows/android-cloud-build.yml` 作成(`main` への push + `workflow_dispatch`、`mobile/**` paths限定)
  - [x] Slack通知ステップを含める
- [x] `.github/workflows/android-dev-client-build.yml` 作成(`workflow_dispatch` 専用)
  - [x] Slack通知ステップを含める

## フェーズ4: 手順書整備

- [x] `docs/operations/deploy-android.md` 作成
  - [x] GCPプロジェクト作成〜API有効化
  - [x] ビルド用コンテナイメージ(Artifact Registry)登録手順
  - [x] キャッシュ/成果物/ソース転送用GCSバケット作成手順
  - [x] 署名鍵のSecret Manager登録手順
  - [x] サービスアカウント権限設定(ビルド実行用・GitHub Actions呼び出し用)
  - [x] WIF設定(`main`ブランチ限定のオプション手順を含む)
  - [x] GitHub Secrets/Variables設定一覧
  - [x] 動作確認手順・トラブルシューティング
- [x] `docs/operations/cd-notifications.md` 作成
  - [x] Slack Incoming Webhook作成手順
  - [x] GitHub Secrets登録手順
  - [x] 動作確認・トラブルシューティング

## フェーズ5: 品質チェックと修正

- [x] 追加した YAML ファイルの構文検証(`python3 -c "import yaml; ..."`)
  - [x] `.github/workflows/android-cloud-build.yml`
  - [x] `.github/workflows/android-dev-client-build.yml`
  - [x] `cloudbuild/android/cloudbuild.yaml`
  - [x] `cloudbuild/android/cloudbuild-dev-client.yaml`
- [x] 既存の `backend-ci.yml` / `mobile-ci.yml` に差分がないことを `git diff` で確認
- [x] Markdown ドキュメントの内部リンク・手順の整合性を目視レビュー

## フェーズ6: ドキュメント更新

- [x] `CLAUDE.md` のディレクトリ構造表が新規ファイルと矛盾しないことを確認(`deploy-android.md` / `cd-notifications.md` は既に記載済みのため変更不要)
- [x] 実装後の振り返り(このファイルの下部に記録)

---

## 実装後の振り返り

### 実装完了日
2026-09-21

### 計画と実績の差分

**計画と異なった点**:
- なし。姉妹プロジェクトの構成をそのままベースにでき、差分は「トリガーを `main` 限定にする」「`_API_BASE_URL` 系の substitution を削除する(バックエンド非依存のため)」「GCE移行の前提を除いてゼロからのセットアップ手順として書き直す」の3点のみで完結した

**新たに必要になったタスク**:
- なし

**技術的理由でスキップしたタスク**:
- なし

### 学んだこと

**技術的な学び**:
- Cloud Build を「特定ブランチへのマージ時のみ」に限定する場合、GitHub Actions 側のトリガー条件だけでなく、Workload Identity Federation の `--attribute-condition` に `attribute.ref` を含めることで、認証レベルでもブランチを制限できる(コスト・セキュリティ両面でより安全な構成にできる)
- オフライン完結型アプリ(バックエンド非依存)の場合、姉妹プロジェクトの `EXPO_PUBLIC_API_BASE_URL` のような接続先切り替えロジックがまるごと不要になり、ワークフロー・Cloud Build設定がシンプルになる

**プロセス上の改善点**:
- 姉妹プロジェクトを実際に clone して一次情報(ワークフローYAML本体)を確認したことで、ドキュメントの記述だけでは分からない実装の細部(`trap` によるkeystore削除、`CLOUD_LOGGING_ONLY` 時のログ非表示挙動など)を正確に移植できた

### 次回への改善提案
- 実際に GCP リソースを構築する際は、本手順書の「動作確認手順」に沿って一つずつ確認し、つまずいた箇所があれば「トラブルシューティング」節に追記していくこと
- バックエンド(FastAPI)を P2 で新設する際は、姉妹プロジェクトの `deploy-cloud-run.md` を参考に本タスクと同様の手順で `docs/operations/deploy-cloud-run.md` を整備すること
