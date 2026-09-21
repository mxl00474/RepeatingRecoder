# CD Slack通知 セットアップ手順書

GitHub Actionsの各種ビルドWorkflowが完了した際に、Slackへ成功/失敗を通知するための設定手順です。

---

## 概要

| 項目 | 内容 |
|------|------|
| 目的 | 数十分かかるビルドの完了を、Actions画面を開かずにSlackで即座に把握できるようにする |
| 仕組み | 各Workflowの最終ステップで`curl`を実行し、Slack Incoming Webhookへ結果を送信する |
| 通知タイミング | 対象Workflowが**成功・失敗のいずれで終了しても**通知する（`if: always()`） |
| 対象Workflow | 下記「対象Workflow」を参照 |
| Webhook URLの管理 | GitHub Secrets（`SLACK_WEBHOOK_URL`）にのみ保存し、コードにはハードコードしない |
| Secrets未設定時の挙動 | 通知処理をスキップするのみで、Workflow自体は失敗させない |

### 対象Workflow

| Workflowファイル | 内容 | 通知内で使う名前 |
|---|---|---|
| `.github/workflows/android-cloud-build.yml` | Cloud Build上でのAndroidネイティブビルド(release、APK単体で起動可能)。`develop`ブランチへのマージ時に自動実行 | Android Native Build (Cloud Build) |
| `.github/workflows/android-dev-client-build.yml` | Cloud Build上でのAndroid開発ビルド(debug、Metro接続前提)。`feature/*`等を指定した手動実行のみ | Android Dev Client Build (Cloud Build) |

> `backend-ci.yml` / `mobile-ci.yml`（PRごとのLint/Type Check/Test）は対象外です。バックエンドはMVPスコープ外のため、Cloud Runデプロイの通知は現時点で存在しません（`docs/design/architecture.md`参照）。`main`ブランチ(本番リリース)のビルド・デプロイ方式は未確定のため、そちらの通知は別途決定次第整備します（`docs/operations/deploy-android.md`「将来の拡張性」参照）。

### 全体の流れ

```mermaid
sequenceDiagram
    participant GHA as GitHub Actions
    participant Job as ビルドジョブ
    participant Notify as Notify Slackステップ
    participant Slack as Slack Incoming Webhook

    GHA->>Job: ビルドを実行
    Job-->>GHA: 成功 または 失敗
    GHA->>Notify: if: always() で必ず実行
    alt SLACK_WEBHOOK_URL 未設定
        Notify->>Notify: 何もせず終了
    else SLACK_WEBHOOK_URL 設定済み
        Notify->>Slack: job.statusに応じたメッセージをPOST
        Slack-->>Notify: 200 OK
    end
```

---

## 手順

### ステップ1: Slack Incoming Webhookを作成する

1. Slackの [Incoming Webhooks アプリページ](https://api.slack.com/messaging/webhooks) を開く
2. 「Create your Slack app」または既存アプリの設定から「Incoming Webhooks」を有効化
3. 通知を送りたいチャンネル（例: `#ci-cd`）を選択して「Add Incoming Webhooks integration」をクリック
4. 発行された **Webhook URL** をコピーする（形式: `https://hooks.slack.com/services/xxx/yyy/zzz`）

### ステップ2: GitHub Secretsに登録する

1. GitHubリポジトリの `Settings` → `Secrets and variables` → `Actions` を開く
2. `Repository secrets` タブで `New repository secret` をクリック
3. 以下を入力して保存する:
   - **Name**: `SLACK_WEBHOOK_URL`
   - **Secret**: コピーしたWebhook URL

> **なぜSecretsか**: Webhook URLはトークン相当の秘密情報のため、Workflow YAMLやドキュメントにハードコードせず、GitHub Secretsで管理します。

### ステップ3: 動作確認

1. 対象Workflow（例: `android-cloud-build.yml`）を `workflow_dispatch` で手動実行する
2. Workflowの実行が完了（成功/失敗いずれか）したタイミングで、指定したSlackチャンネルに通知が届くことを確認する
3. 届かない場合は「トラブルシューティング」を参照する

---

## 通知メッセージのカスタマイズ

各Workflowの`Notify Slack`ステップ内、`curl`の`--data`に渡すJSONを変更することでメッセージをカスタマイズできます。

### 例: より詳細なBlock Kit形式にする

```bash
curl -s -X POST -H 'Content-type: application/json' \
  --data "{\"blocks\":[{\"type\":\"section\",\"text\":{\"type\":\"mrkdwn\",\"text\":\"${EMOJI} *Android Native Build (Cloud Build)* が${RESULT}しました\nbranch: \`${{ github.ref_name }}\`\n<${RUN_URL}|実行結果を見る>\"}}]}" \
  "$SLACK_WEBHOOK_URL"
```

### 例: 実行者を通知に含める

```bash
--data "{\"text\":\"${EMOJI} *Android Native Build (Cloud Build)* が${RESULT}しました (実行者: ${{ github.actor }})\n<${RUN_URL}|実行結果を見る>\"}"
```

---

## トラブルシューティング

| 症状 | 原因 | 対処 |
|------|------|------|
| 通知が来ない | `SLACK_WEBHOOK_URL` が未設定 | GitHub Secretsに登録済みか確認する（`Settings` → `Secrets and variables` → `Actions`） |
| 通知が来ない | Workflow自体がトリガーされていない | Actionsタブで該当Workflowの実行履歴を確認する。`android-cloud-build.yml`は`develop`ブランチへの`mobile/**`変更マージ、または手動実行時のみ動く。`android-dev-client-build.yml`は常に手動実行（対象の`feature/*`ブランチを指定）のみで、pushでは動かない点に注意 |
| Actions画面で`Notify Slack`ステップが赤くなる（他は成功） | Webhook URLが無効・削除済み、またはネットワークエラー | `continue-on-error: true`によりジョブ全体の結果には影響しないが、Slack側でWebhook URLを再発行し、Secretsを更新する |
| 通知は来るが本文が空・崩れている | JSONの特殊文字エスケープ漏れ | `--data`に渡す文字列に動的な外部入力（PRタイトル等）を直接埋め込んでいないか確認する |

---

## 注意事項

- Webhook URLは秘密情報のため、Workflow YAMLや本ドキュメントにハードコードしないでください
- `SLACK_WEBHOOK_URL`が未設定のリポジトリ（フォーク等）でも、通知処理はスキップされるだけでビルド自体は正常に実行されます
- 通知メッセージには、APIキーや内部IPアドレスなどの秘匿情報を含めないでください
