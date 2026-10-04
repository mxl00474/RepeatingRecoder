# 設計: Androidビルド失敗の予防

## 実装アプローチ

両 YAML に同じ変更を入れる。ステップ順は `restore-cache → install-deps → prebuild → (fetch-analysis-api-key) → build → upload-artifacts → save-cache` とする。

### restore-cache
`gsutil cp` を `gcloud storage cp` に置き換える。キャッシュが無い・取得失敗時は従来通り `|| echo ...` でスキップして続行する。

### upload-artifacts(build の直後へ移動)
```bash
gcloud storage cp mobile/android/app/build/outputs/apk/<variant>/*.apk gs://${_ARTIFACT_BUCKET}/${BUILD_ID}/
```
- `gsutil -m` の並列化は `gcloud storage` では既定で行われるため `-m` 相当の指定は不要
- `env: CLOUDSDK_STORAGE_PARALLEL_COMPOSITE_UPLOAD_ENABLED=False`
- 成果物の保存はビルドの目的そのものなので `allowFailure` は付けない(失敗はビルド失敗として検知する)

### save-cache(最後へ移動)
- `allowFailure: true`
- `env: CLOUDSDK_STORAGE_PARALLEL_COMPOSITE_UPLOAD_ENABLED=False`
- Gradle の保存が失敗しても npm キャッシュの保存は試みる。どちらかが失敗したら最後に非0で終了し、Cloud Build 上では「失敗したが許容されたステップ」として見えるようにする(Cloud Build の置換と衝突しないよう bash 変数は `$$` でエスケープする)

### なぜ gcloud storage か
`gcloud storage` は 429/5xx などの一時エラーを指数バックオフで自動リトライする。`gsutil` は Resumable Upload 中の 503 で `ResumableUploadException` を投げて終了することがある。

### なぜ並列コンポジットアップロードを無効にするか
`gcloud storage` は大きなファイル(Gradle キャッシュは数GiB)を並列コンポジットアップロードすることがある。コンポジットオブジェクトは MD5 を持たず CRC32C で検証されるため、crcmod(コンパイル済み)の無い環境での `gsutil` 等によるダウンロードで検証に問題が出る。キャッシュは別ビルド・別ツールで読まれうるため、通常のオブジェクトとして保存する。

## 影響範囲
- `cloudbuild/android/cloudbuild.yaml`
- `cloudbuild/android/cloudbuild-dev-client.yaml`
- `docs/operations/deploy-android.md`(トラブルシューティング)
- アプリコード(`mobile/`, `backend/`)・GitHub Actions ワークフローへの影響なし(`allowFailure` のステップが失敗してもビルド全体の status は `SUCCESS` になるため、ワークフロー側の成否判定は変更不要)
- IAM: `gcloud storage cp` に必要な権限は `gsutil cp` と同じ(`roles/storage.objectAdmin` 付与済み)

## 検証方法
- `python3 -c 'import yaml'` で両 YAML のパース確認、ステップ順・`allowFailure`・`gsutil` 不在をスクリプトで確認
- save-cache / restore-cache スクリプトを抜き出し、`gcloud` をスタブ関数にして成功・失敗パターンを実行
- `mobile/` の `npm test` / `lint` / `typecheck` を回帰確認として実行
