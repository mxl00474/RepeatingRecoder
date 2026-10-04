# 要求内容: Androidビルド失敗の予防(GCSアップロードの一時エラー対策)

対応 issue: [#19 Androidビルド失敗の予防](https://github.com/mxl00474/RepeatingRecoder/issues/19)

## 背景

姉妹プロジェクトで、Gradleビルド自体は成功したのに、その後の `save-cache` ステップで
`npm-cache.tar.gz` を GCS へアップロードする途中に GCS が `ResumableUploadException: 503 Server Error`
を返し、`gsutil` がリトライせずに終了したため、ビルド全体が失敗扱いになった。
また `save-cache` が `upload-artifacts` より前にあったため、ビルドできた APK/AAB も GCS に保存されなかった。

本プロジェクトの `cloudbuild/android/cloudbuild.yaml` / `cloudbuild-dev-client.yaml` も同じ構成のため、同様の対応を行う。

## 要求

対象: `cloudbuild/android/cloudbuild.yaml`(develop用 release ビルド)と `cloudbuild/android/cloudbuild-dev-client.yaml`(dev client)の両方

- R1: `upload-artifacts` を `save-cache` より前に移動し、成果物を先に保存する
- R2: `save-cache` に `allowFailure: true` を設定する(キャッシュは最適化のためのもので、保存失敗でビルドを失敗扱いにしない)
- R3: `gsutil` を、5xx エラーを自動でリトライする `gcloud storage` に置き換える(キャッシュの復元・保存、成果物のアップロードすべて)
- R4: `CLOUDSDK_STORAGE_PARALLEL_COMPOSITE_UPLOAD_ENABLED=False` で並列コンポジットアップロードを無効にする(crcmod の無い環境でもコンポジットオブジェクトのダウンロード時検証で問題が出ないようにする)
- R5: `docs/operations/deploy-android.md`(姉妹プロジェクトの `cloud-build-android-setup.md` に相当)のトラブルシューティングに、このエラーが出たときの対応を追記する

## 受け入れ条件

- [ ] 両 YAML で `upload-artifacts` が `build` の直後、`save-cache` より前にある
- [ ] 両 YAML の `save-cache` に `allowFailure: true` がある
- [ ] 両 YAML に `gsutil` の呼び出しが残っていない
- [ ] アップロードを行うステップで `CLOUDSDK_STORAGE_PARALLEL_COMPOSITE_UPLOAD_ENABLED=False` が設定されている
- [ ] 両 YAML がパースできる
- [ ] トラブルシューティングに 503 / `ResumableUploadException` の項目がある

## スコープ外

- Gradle キャッシュ(数GiB)の保存対象の削減(`daemon/` 等の除外)。一時エラーが頻発する場合に検討する
- Cloud Build 上での実行確認(マージ後の次回ビルドで確認する)
