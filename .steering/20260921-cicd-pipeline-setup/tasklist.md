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

## フェーズ2(初版・訂正済み): main限定・署名付きリリースビルド一式

- [x] ~~`.github/workflows/android-cloud-build.yml`(main限定トリガー) / `android-dev-client-build.yml`(手動専用) / 署名付き`cloudbuild.yaml` / `cloudbuild-dev-client.yaml`を作成~~(ユーザーフィードバックにより方針を訂正: トリガーは`main`ではなく`feature/*`(手動)・`develop`(自動)、署名は不要。フェーズ3で作り直し)

## フェーズ3: 方針訂正後の再実装

- [x] ユーザーからのフィードバックを反映し `requirements.md` / `design.md` を改訂(改訂履歴を明記)
- [x] `.github/workflows/android-dev-client-build.yml` を削除(1ワークフローに統合)
- [x] `cloudbuild/android/cloudbuild-dev-client.yaml` を削除(`cloudbuild.yaml` に統合)
- [x] `cloudbuild/android/cloudbuild.yaml` を書き直す(署名なし・`assembleDebug`のみ)
- [x] `.github/workflows/android-cloud-build.yml` を書き直す
  - [x] トリガーを `develop` への push(自動)+ `workflow_dispatch`(任意ブランチでの手動実行)に変更
  - [x] アーティファクト名にブランチ名を含める(複数`feature/*`ブランチの成果物を区別するため)
  - [x] Slack通知ステップを維持
- [x] `cloudbuild/android/Dockerfile` は変更不要(署名有無に依存しないビルド用イメージ定義のため)

## フェーズ4: 手順書の作り直し

- [x] `docs/operations/deploy-android.md` を書き直す
  - [x] 対象範囲を「`feature/*`(手動)・`develop`(自動)のみ、`main`は対象外」と明記
  - [x] 署名鍵管理(Secret Manager)関連の手順をすべて削除
  - [x] GCPプロジェクト作成〜API有効化(secretmanagerは不要である旨を明記)
  - [x] ビルド用コンテナイメージ(Artifact Registry)登録手順
  - [x] キャッシュ/成果物/ソース転送用GCSバケット作成手順
  - [x] サービスアカウント権限設定(署名鍵アクセス権限を除く)
  - [x] WIF設定(ブランチ限定は行わない旨を明記。手動実行が任意ブランチを対象とするため)
  - [x] GitHub Secrets/Variables設定一覧(Secret Manager関連を削除)
  - [x] 「Native Build」の考え方・日常運用の使い方を追加
  - [x] 動作確認手順・トラブルシューティングを更新(署名関連の項目を削除、debug特有の項目を追加)
  - [x] 「将来の拡張性」節に `main`/EAS Build の言及を最小限にとどめて記載
- [x] `docs/operations/cd-notifications.md` を更新
  - [x] 対象Workflowの表を1ワークフローのみに更新
  - [x] トラブルシューティング内の`main`限定という誤記を`develop`限定に修正

## フェーズ5: 品質チェックと修正

- [x] 追加・変更した YAML ファイルの構文検証(`python3 -c "import yaml; ..."`)
  - [x] `.github/workflows/android-cloud-build.yml`
  - [x] `cloudbuild/android/cloudbuild.yaml`
- [x] 既存の `backend-ci.yml` / `mobile-ci.yml` に差分がないことを `git diff` で確認
- [x] Markdown ドキュメントに `main`/EAS Build 関連の記述が(将来の拡張性節を除き)残っていないことを目視確認

## フェーズ6: ドキュメント更新・コミット

- [x] `CLAUDE.md` のディレクトリ構造表が新規ファイルと矛盾しないことを確認(`deploy-android.md` / `cd-notifications.md` は既に記載済みのため変更不要)
- [x] 変更を追加コミットとしてpush(初版コミットを打ち消すのではなく、訂正の経緯が分かる形で積む)
- [x] 実装後の振り返り(このファイルの下部に記録)

---

## 実装後の振り返り

### 実装完了日
2026-09-21

### 計画と実績の差分

**計画と異なった点**:
- **初版の設計を大きく訂正した**。当初「Expoのcloud buildは待ち時間がかかるので、今後本番リリース用にmainブランチにマージするときのみ利用することを考えています」という要求を「Google Cloud Buildをmainマージ時のみ使う」と読み違え、`main`限定・署名付きリリースビルドとして実装した。実際の要求は逆で、「EAS Build(Expoのクラウドビルド)をmain限定で使う」という意味であり、`feature/*`・`develop`は Google Cloud Build(署名不要のdebugビルド)を使うという内容だった。ユーザーからのフィードバックで訂正し、フェーズ3以降で作り直した

**新たに必要になったタスク**:
- ユーザーとの認識合わせ(AskUserQuestion)による要求の再確認
- 誤って作成した`main`限定・署名付き設定一式の削除、および`requirements.md`/`design.md`の改訂

**技術的理由でスキップしたタスク**:
- なし(誤りは技術的理由ではなく要求の読み違えによるものであり、`tasklist.md`のスキップ許可条件には該当しないため、削除・作り直しという形で全タスクを完了させた)

### 学んだこと

**技術的な学び**:
- Cloud Build の「Native Build」パターン(ネイティブビルドを1回行えば、以降はMetro接続のみでJS変更を確認できる)は、`assembleDebug`(署名不要)で実現でき、`feature/*`・`develop`のような日常的な動作確認用途には署名済みリリースビルドより大幅にシンプルな構成で済む
- `workflow_dispatch`はGitHub Actionsの実行画面で対象ブランチ(`Use workflow from`)を選択できるため、「featureブランチを手動指定してビルド」という要求は追加のinput定義なしで標準機能だけで満たせる

**プロセス上の改善点**:
- 自然文の要求(特に「〜の場合のみ利用する」のような条件節)は、主語(利用するのはCloud BuildかEAS Buildか)を取り違えるリスクがある。姉妹プロジェクトの実装から類推して補完する際は、类推した内容を要求文と改めて突き合わせ、曖昧な場合はAskUserQuestionで確認してから実装すべきだった(今回は実装後に判明し、手戻りが発生した)

### 次回への改善提案
- 「AをBの場合のみ使う」という条件文が出てきた場合、AとBそれぞれが何を指すか(特に複数のクラウドビルドサービスが登場する文脈)を実装前に明示的に復唱・確認する
- `main`ブランチのビルド・デプロイ方式(EAS Build、将来のGoogle Play / Play Store自動デプロイ)を正式に整備する際は、`docs/operations/deploy-android.md`とは別のドキュメント(例: `docs/operations/deploy-android-release.md`等)として新規に作成すること。本書の「対象範囲」を書き換えて混在させないこと
