# 設計: GitHub Actions への Artifact アップロード廃止

## 実装アプローチ

### ワークフロー変更
両ワークフローで `Download build artifacts from GCS` と `actions/upload-artifact@v4` を削除し、
代わりに `Publish artifact links to job summary` ステップを置く。feature 用の `Determine artifact name` は不要になるので削除する。

追加ステップのスクリプト(両ワークフロー共通、ラベルのみ異なる):

```bash
PREFIX="gs://${BUCKET}/${BUILD_ID}/"
FILES=$(gcloud storage ls "$PREFIX" | grep -E '\.(apk|aab)$' || true)
if [ -z "$FILES" ]; then
  echo "::error::No apk/aab found under $PREFIX"
  exit 1
fi
# $GITHUB_STEP_SUMMARY にMarkdownで表とリンクを出力
```

- 値は `env:` 経由で渡し、`run:` 内に `${{ }}` を直接展開しない(スクリプトインジェクション対策、既存 Slack ステップの `env:` パターンに合わせる)
- ダウンロードURL: `https://storage.cloud.google.com/<bucket>/<BUILD_ID>/<file>`(ブラウザの Google ログインで認証ダウンロード)
- Console 詳細: `https://console.cloud.google.com/storage/browser/_details/<bucket>/<BUILD_ID>/<file>?project=<project>`
- フォルダ: `https://console.cloud.google.com/storage/browser/<bucket>/<BUILD_ID>?project=<project>`
- ビルド詳細: `https://console.cloud.google.com/cloud-build/builds;region=<region>/<BUILD_ID>?project=<project>`
- 本プロジェクトのビルドは APK のみだが、将来の AAB に備え `apk|aab` を対象とする(issue の仕様通り)

### 権限
`gha-android-builder` は手順4で成果物バケットの `roles/storage.objectViewer` を付与済み。`gcloud storage ls` は `storage.objects.list` のみで足りるため IAM 変更は不要。

### ドキュメント変更
- `docs/operations/deploy-android.md`: 手順3のライフサイクル説明、手順4の objectViewer の説明、ステップ内訳、実行結果の確認場所、動作確認手順、日常運用、「成果物をGitHub Actions Artifactに置かない理由」節の追加
- `docs/operations/setup.md`: 方法A の手順2

## 影響範囲
- `.github/workflows/android-cloud-build.yml`
- `.github/workflows/android-dev-client-build.yml`
- `docs/operations/deploy-android.md`
- `docs/operations/setup.md`
- アプリコード(`mobile/`, `backend/`)への影響なし

## 検証方法
- `python3 -c 'import yaml; ...'` で両 YAML のパース確認
- スクリプトを抜き出し、`gcloud` をスタブ関数に差し替えてローカル実行(apk あり / なし)
- `mobile/` の `npm test` / `lint` / `typecheck` を回帰確認として実行
