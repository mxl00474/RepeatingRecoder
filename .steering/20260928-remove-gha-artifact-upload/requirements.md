# 要求内容: GitHub Actions への Artifact アップロード廃止

対応 issue: [#13 github actionsへのartifactのアップロードを廃止したい](https://github.com/mxl00474/RepeatingRecoder/issues/13)

## 背景

姉妹プロジェクト(VoiceTranscript)で、`Android Native Build (Cloud Build)` が `actions/upload-artifact@v4` ステップで
`Failed to CreateArtifact: Artifact storage quota has been hit.` により失敗し続ける問題が発生した。

- Privateリポジトリの Actions Artifact ストレージはアカウント単位の無料枠(GitHub Free で 500MB)を使う
- 枠は「その月に積み上がった使用量(GB×保持時間)」で判定されるため、数十MBのAPKを14日保持するビルドを繰り返すと月の途中で枠を使い切る
- 枠超過後は Artifact を削除しても翌請求サイクルまで回復しない

本プロジェクトも同じ構成(APKを GCS と GitHub Artifact に二重保存)のため、同様の対応を行う。
APK は Cloud Build の `upload-artifacts` ステップで GCS バケットに保存済みなので、GitHub 側への二重保存をやめる。

## 要求

### R1: ワークフローから Artifact アップロードを削除する
- 対象: `.github/workflows/android-cloud-build.yml` / `.github/workflows/android-dev-client-build.yml`
- 次のステップを削除する
  - `Download build artifacts from GCS`
  - `actions/upload-artifact@v4`
- feature 用ワークフローの `Determine artifact name` ステップは Artifact 名にしか使っていないため削除する

### R2: ジョブサマリーに成果物リンクを出力する
- `Publish artifact links to job summary` ステップを追加する
- `gcloud storage ls` で `gs://<bucket>/<BUILD_ID>/` 配下の apk/aab を確認する
- `$GITHUB_STEP_SUMMARY` に次のリンクを書き出す
  - 各ファイルのダウンロードリンク(`storage.cloud.google.com`)と Console 詳細へのリンク
  - 保存フォルダへのリンク
  - Cloud Build のビルド詳細へのリンク
- 成果物が見つからない場合はジョブを失敗させる(従来のダウンロード失敗と同じ検知を残すため)

### R3: ドキュメントを更新する
- `docs/operations/deploy-android.md`(姉妹プロジェクトの `cloud-build-android-setup.md` に相当)
  - ステップの内訳、成果物の確認場所、動作確認手順、日常運用(APK の入手・インストール手順)を新方式に更新する
  - 「成果物をGitHub Actions Artifactに置かない理由」の節を追加する
  - ライフサイクルルールの説明から GitHub Artifact 保持期間への言及を外す
- `docs/operations/setup.md` の dev client 入手手順を新方式に更新する

## 注意点(ドキュメントに明記する)
- 成果物は GCS バケットのライフサイクルルールにより作成から14日で自動削除される。長期保存が必要なものは手動で退避すること
- リンクを開くには、`repeatingrecorder-build` プロジェクトの閲覧権限を持つ Google アカウントでのログインが必要

## 受け入れ条件
- [ ] 両ワークフローに `actions/upload-artifact` / GCS ダウンロードのステップが存在しない
- [ ] 両ワークフローの YAML がパースできる
- [ ] 追加したスクリプトを `gcloud` スタブで実行し、apk があるときサマリー表が出力され、何もないとき `exit 1` になる
- [ ] ドキュメントから GitHub Artifact 経由の入手手順が無くなり、GCS リンク経由の手順になっている

## スコープ外
- GCS バケット・IAM 構成の変更(`gha-android-builder` は既に成果物バケットの `roles/storage.objectViewer` を持つため `gcloud storage ls` に追加権限は不要)
- 実環境(GitHub Actions 上)での動作確認(マージ後の `develop` への push で走るビルドで確認する)
