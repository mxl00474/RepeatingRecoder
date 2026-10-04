# タスクリスト

## 🚨 タスク完全完了の原則

**このファイルの全タスクが完了するまで作業を継続すること**(詳細は `.claude/skills/steering/SKILL.md` 参照)

---

## フェーズ1: Cloud Build 設定の変更

- [x] `cloudbuild/android/cloudbuild.yaml` を変更(gcloud storage 化・upload-artifacts の移動・save-cache の allowFailure・並列コンポジットアップロード無効化)
- [x] `cloudbuild/android/cloudbuild-dev-client.yaml` に同じ変更を入れる

## フェーズ2: ドキュメント更新

- [x] `docs/operations/deploy-android.md` のトラブルシューティングに 503 / ResumableUploadException の項目を追加し、`restore-cache`/`save-cache` 失敗時の説明を更新

## フェーズ3: 検証

- [x] 両 YAML のパース・ステップ順・allowFailure・gsutil 不在を確認
- [x] save-cache / restore-cache スクリプトを gcloud スタブでローカル実行(成功 / 一部失敗)
- [x] `mobile/` で `npm test` / `npm run lint` / `npm run typecheck` を実行し回帰がないことを確認

---

## 実装後の振り返り

**実装完了日**: 2026-10-04

**対応issue**: #19 Androidビルド失敗の予防

### 計画と実績の差分

**計画と異なった点**:
- 姉妹プロジェクトの `cloud-build-android-setup.md` に相当する本プロジェクトの手順書は `docs/operations/deploy-android.md` のため、こちらのトラブルシューティングに追記した
- 503 の項目に加え、`upload-artifacts` が5xxで失敗した場合(こちらは `allowFailure` を付けないためビルド失敗になる)の項目も追加した

**新たに必要になったタスク**:
- implementation-validator の指摘を受け、並列コンポジットアップロード無効化の理由コメントを「コンポジットオブジェクトはMD5を持たず、crcmodの無い環境のgsutil等では検証できない」と正確な表現に直した
- 同じく、無効化によって数GiBのGradleキャッシュが単一のアップロードになる旨をドキュメントに追記した

### 学んだこと

**技術的な学び**:
- `gsutil` は Resumable Upload 中の 503 でリトライせず `ResumableUploadException` で終了することがある。`gcloud storage` は 429/5xx を指数バックオフで自動リトライする
- Cloud Build の `allowFailure: true` のステップが失敗しても、他が成功していればビルド status は `SUCCESS` になる。GitHub Actions 側の `gcloud builds describe` による成否判定はそのままでよい
- 「最適化のためのステップ(キャッシュ保存)」は「目的のステップ(成果物保存)」より後に置き、失敗を許容する、という順序設計が重要

**プロセス上の改善点**:
- Cloud Build のステップスクリプトを YAML から抜き出し、`gcloud` をスタブ関数にすることで、成功 / Gradleのみ失敗 / 全失敗 のパターンをローカルで検証できた(Cloud Build の `$$` エスケープを `$` に戻してから実行する点に注意)

### 次回への改善提案
- Cloud Build 上での実行確認はマージ後の次回ビルドで行う。`upload-artifacts` が `save-cache` より先に動くこと、ログに `gsutil` が出ないことを確認する
- Gradle キャッシュは数GiBあり、毎回の保存・復元に時間がかかる。GCSの一時エラーが頻発する場合は `daemon/` などの不要なディレクトリを保存対象から外すことを検討する(本issueのスコープ外)
