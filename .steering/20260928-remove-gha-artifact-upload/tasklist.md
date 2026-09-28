# タスクリスト

## 🚨 タスク完全完了の原則

**このファイルの全タスクが完了するまで作業を継続すること**(詳細は `.claude/skills/steering/SKILL.md` 参照)

---

## フェーズ1: ワークフロー変更

- [x] `android-cloud-build.yml` から `Download build artifacts from GCS` / `actions/upload-artifact@v4` を削除し、`Publish artifact links to job summary` を追加
- [x] `android-dev-client-build.yml` から `Determine artifact name` / `Download build artifacts from GCS` / `actions/upload-artifact@v4` を削除し、`Publish artifact links to job summary` を追加

## フェーズ2: ドキュメント更新

- [x] `docs/operations/deploy-android.md` を新方式に更新
  - [x] 手順3(ライフサイクルルール)・手順4(objectViewer)の説明を更新
  - [x] ステップ内訳・実行結果の確認場所を更新
  - [x] 動作確認手順・日常運用(APK入手・インストール)を更新
  - [x] 「成果物をGitHub Actions Artifactに置かない理由」節を追加
- [x] `docs/operations/setup.md` の dev client 入手手順を更新

## フェーズ3: 検証

- [x] 両ワークフローの YAML パースを確認
- [x] 追加スクリプトを `gcloud` スタブでローカル実行(apk あり → サマリー出力 / なし → exit 1)
- [x] `mobile/` で `npm test` / `npm run lint` / `npm run typecheck` を実行し回帰がないことを確認

---

## 実装後の振り返り

(実装完了後に記載)
