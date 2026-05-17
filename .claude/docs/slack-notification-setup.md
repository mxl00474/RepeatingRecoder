# Claude Code Slack通知 セットアップ手順書

Claude Codeがタスクを完了したタイミング（Stopイベント）でSlackに通知を送る設定手順です。

---

## 概要

- **仕組み**: Claude Codeの `Stop` フック（Claudeが応答を終えて入力待ちになったタイミング）で `curl` を実行し、Slack Incoming Webhookに通知を送る
- **対象**: Claude Code on the Web（リモート環境）

---

## 手順

### ステップ1: Slack Incoming Webhookを作成する

1. Slackの [Incoming Webhooks アプリページ](https://api.slack.com/messaging/webhooks) を開く
2. 「Create your Slack app」または既存アプリの設定から「Incoming Webhooks」を有効化
3. 通知を送りたいチャンネルを選択して「Add Incoming Webhooks integration」をクリック
4. 発行された **Webhook URL** をコピーする（形式: `https://hooks.slack.com/services/xxx/yyy/zzz`）

### ステップ2: Webhook URLを環境変数として設定する

Claude Code on the Webの「Secrets」設定でWebhook URLを登録します。

1. Claude Code on the Webの設定画面を開く
2. 「Secrets」または「Environment Variables」セクションで以下を追加:
   - **Key**: `SLACK_WEBHOOK_URL`
   - **Value**: コピーしたWebhook URL

> **なぜ環境変数か**: Webhook URLはトークン相当の秘密情報のため、ファイルにハードコードせず環境変数で管理します。

### ステップ3: settings.json に Stop フックを追加する

`.claude/settings.json` の `hooks` セクションに `Stop` フックを追加します。

```json
{
  "hooks": {
    "SessionStart": [ ... ],
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "curl -s -X POST -H 'Content-type: application/json' --data '{\"text\":\"Claude Codeのタスクが完了しました！\"}' \"${SLACK_WEBHOOK_URL}\""
          }
        ]
      }
    ]
  }
}
```

### ステップ4: 動作確認

1. Claude Code on the Webでこのリポジトリを開く
2. 何かタスクを依頼する（例: 「こんにちは」と話しかける）
3. Claudeが応答を終えたタイミングでSlackの指定チャンネルに通知が届くことを確認する

---

## 通知メッセージのカスタマイズ

Stopフックのコマンド内の `text` フィールドを変更することでメッセージをカスタマイズできます。

### 例: リポジトリ名を含める

```bash
curl -s -X POST -H 'Content-type: application/json' \
  --data "{\"text\":\"[$(basename $CLAUDE_PROJECT_DIR)] Claude Codeのタスクが完了しました！\"}" \
  "${SLACK_WEBHOOK_URL}"
```

### 例: より詳細なBlock Kit形式

```bash
curl -s -X POST -H 'Content-type: application/json' \
  --data "{\"blocks\":[{\"type\":\"section\",\"text\":{\"type\":\"mrkdwn\",\"text\":\":white_check_mark: *Claude Codeのタスクが完了しました*\nリポジトリ: $(basename $CLAUDE_PROJECT_DIR)\"}}]}" \
  "${SLACK_WEBHOOK_URL}"
```

---

## トラブルシューティング

| 症状 | 原因 | 対処 |
|------|------|------|
| 通知が来ない | `curl` がサンドボックスでブロックされている | session-start.shに `apt-get install -y curl` を追加 |
| 通知が来ない | `SLACK_WEBHOOK_URL` が未設定 | Secretsに環境変数を登録済みか確認 |
| 毎回通知が来る | Stopフックはすべての応答終了時に発火 | `matcher` で特定の条件に絞ることを検討 |
| 403エラー | Webhook URLが無効または削除済み | Slack側でWebhook URLを再発行 |

---

## 注意事項

- `Stop` フックはClaudeが応答を終えるたびに毎回発火します（1会話に複数回通知が来る場合があります）
- Claude Code on the Webのサンドボックス環境で `curl` が使えない場合は、`session-start.sh` に `apt-get install -y curl` を追加してください
- Webhook URLは秘密情報のため、`.claude/settings.json` や他のファイルにハードコードしないでください
