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

**実装完了日**: 2026-09-28

**対応issue**: #13 github actionsへのartifactのアップロードを廃止したい

### 計画と実績の差分

**計画と異なった点**:
- 姉妹プロジェクトの `cloud-build-android-setup.md` に相当する本プロジェクトの手順書は `docs/operations/deploy-android.md` だったため、こちらを更新対象とした。また dev client の入手手順は `docs/operations/setup.md` にもあったため、あわせて更新した
- 本プロジェクトは「構成図」の節を持たないため、構成図の更新は該当なし

**新たに必要になったタスク**:
- implementation-validator の指摘を受け、`gcloud storage ls` 自体の失敗(権限・通信エラー、またはオブジェクト0件)と「apk/aabが見つからない」を別メッセージで報告するよう修正した。当初の `ls | grep || true` では失敗原因がすべて「No apk/aab found」に丸められていた
- 同じく指摘を受け、`deploy-android.md` のステップ内訳から不要になった `gsutil` の記述を削除した

### 学んだこと

**技術的な学び**:
- Privateリポジトリの Actions Artifact 無料枠は「GB×保持時間」の月次累積で判定され、枠超過後は削除しても翌請求サイクルまで回復しない。大きな成果物を毎回保存する構成はビルド頻度に比例して枠を圧迫する
- GitHub Actions のデフォルトシェル(`bash -eo pipefail`)では、`cmd | grep || true` の `|| true` がパイプライン先頭の失敗も握りつぶすため、エラー原因を区別したいときはコマンド単位で終了コードを判定する必要がある

**プロセス上の改善点**:
- `gcloud` をスタブに差し替えることで、GCP環境なしでワークフローのスクリプト部分を「成功 / 0件 / 権限エラー」の3パターンで検証できた

### 次回への改善提案
- 実環境での確認はマージ後の `develop` への push(`mobile/**` 変更時)で走るビルドで行う。Summary にリンク表が出ること、リンクからAPKを取得できることを確認する
- 将来 `main` 向けのリリースビルド(AAB)を追加する場合も、同じく GCS 保存 + ジョブサマリーのリンク方式に揃える。ストア提出済みのAABは14日で自動削除されるため、長期保存先を別途用意する
