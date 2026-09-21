# 設計書

> ⚠️ **改訂履歴**: 初版では「`main`マージ時のみCloud Build実行、署名付きリリースビルド」を設計していたが、
> ユーザーからのフィードバックにより「`feature/*`(手動)・`develop`(自動)でCloud Buildによる署名不要のdebugビルド、
> `main`はEAS Build(本タスク対象外)」に訂正した。`requirements.md`の改訂履歴も参照。

## アーキテクチャ概要

姉妹プロジェクト(VoiceTranscript)の `android-dev-client-build.yml` / `cloudbuild-dev-client.yaml`(署名不要のdebugビルド、常に手動実行)をベースに、トリガー条件を「`develop`への自動push + 任意ブランチでの手動実行」に拡張する。

```mermaid
sequenceDiagram
    participant Dev as 開発者
    participant GHA as GitHub Actions<br/>(ubuntu-latest)
    participant CB as Cloud Build<br/>(ビルド専用コンテナ、実行時のみ起動)
    participant GCS as GCS<br/>(キャッシュ/成果物)
    participant Artifact as Actions Artifact
    participant Slack as Slack

    Dev->>GHA: feature/*ブランチをworkflow_dispatchで手動指定 / developへマージ
    GHA->>CB: gcloud builds submit --config=cloudbuild/android/cloudbuild.yaml
    CB->>GCS: Gradle/npmキャッシュを復元
    CB->>CB: expo prebuild + ./gradlew assembleDebug
    CB->>GCS: 更新後キャッシュとAPKを保存
    CB-->>GHA: ビルド完了(成功/失敗)
    GHA->>GCS: 成果物(APK)をダウンロード
    GHA->>Artifact: APKをアップロード
    GHA->>Slack: 成功/失敗を通知(if: always())
    Dev->>Artifact: Actions実行結果画面からダウンロードし端末にインストール
```

## コンポーネント設計

### 1. `.github/workflows/android-cloud-build.yml`

**責務**:
- `develop` ブランチへの `mobile/**` 変更 push、または `workflow_dispatch`(任意ブランチ指定可)をトリガーに Cloud Build を非同期起動し、ログをストリーミングしつつ完了を待つ
- ビルド成功可否を `gcloud builds describe` で判定し、失敗時は GitHub Actions ジョブ自体も失敗として扱う
- 成果物(APK)を GCS からダウンロードして Actions アーティファクトとして保存(ブランチ名を含むアーティファクト名で区別)
- 完了時に Slack へ通知(`if: always()`)

**実装の要点**:
- `concurrency` グループで同時実行を防止(同時に複数の`feature/*`ブランチから実行されるケースを想定した競合回避)
- 認証は Workload Identity Federation(鍵ファイルレス)。`permissions: id-token: write` が必須
- `main` へのトリガーは持たない(EAS Buildを想定した別方式のため、本ワークフローの対象外)

### 2. `cloudbuild/android/cloudbuild.yaml`

**責務**:
- Gradle/npm キャッシュの復元 → `npm ci` → `npx expo prebuild --platform android --clean` → `assembleDebug` → キャッシュ保存 → 成果物アップロード、の一連のステップを定義

**実装の要点**:
- 署名を行わない(Android Gradle Pluginが自動生成する開発用鍵で署名される)。Secret Manager連携・keystore復号ステップは持たない
- `options.logging: CLOUD_LOGGING_ONLY`(カスタムサービスアカウント指定時の必須設定)
- マシンタイプ・ディスクサイズは姉妹プロジェクトの実績値(`E2_HIGHCPU_8` / 200GB)を踏襲する

### 3. `cloudbuild/android/Dockerfile`

**責務**:
- JDK17 + Android SDK(cmdline-tools, platform-tools, platforms;android-34, build-tools;34.0.0)+ Node.js 24 を含むビルド用コンテナイメージを定義

**実装の要点**:
- 姉妹プロジェクトと同一のベースイメージ・SDKバージョンを踏襲し、既存の知見を再利用する

### 4. `docs/operations/deploy-android.md`

**責務**:
- GCP プロジェクト作成〜API有効化〜ビルド用コンテナイメージ登録〜GCSバケット作成〜サービスアカウント権限設定〜GitHub Secrets/Variables設定〜動作確認、までの一連の構築手順を提供する

**実装の要点**:
- 署名鍵管理(Secret Manager)を行わないため、姉妹プロジェクトの手順書より簡素な構成にする
- 冒頭で「対象範囲は`feature/*`・`develop`のみ、`main`は対象外」と明記し、`main`のビルド方式(EAS Build想定)は「将来の拡張性」節に最小限の言及のみ残す(混乱防止のため、本文中の手順には一切登場させない)

### 5. `docs/operations/cd-notifications.md`

**責務**:
- Slack Incoming Webhook 作成 → GitHub Secrets(`SLACK_WEBHOOK_URL`)登録 → 動作確認、の手順を提供する

**実装の要点**:
- 対象ワークフローは `android-cloud-build.yml` の1つのみ

## データフロー

### developマージ時の自動ビルド

```
1. 開発者が feature/* → develop へのマージ(PR)を実行し、mobile/** に変更がある
2. GitHub Actions が android-cloud-build.yml を起動
3. Workload Identity Federation で GCP へ認証
4. gcloud builds submit で Cloud Build を非同期起動、BUILD_ID を取得
5. gcloud builds log --stream でログを表示しつつ完了を待機
6. gcloud builds describe で最終ステータスを確認、失敗なら exit 1
7. 成功時: GCS から成果物(APK)を gsutil cp でダウンロードし、Actions アーティファクトへアップロード
8. Slack へ成功/失敗を通知
```

### featureブランチでの手動ビルド

```
1. 開発者が Actions タブから android-cloud-build.yml を workflow_dispatch で実行し、
   「Use workflow from」で対象の feature/* ブランチを指定する
2. 以降のステップは develop マージ時と同一
3. 開発者は Artifacts から APK をダウンロードし、Android端末にインストールして動作確認する
```

## エラーハンドリング戦略

- Cloud Build 自体が失敗(`FAILURE`/`TIMEOUT`等)した場合、`gcloud builds describe` の結果を見て明示的に `exit 1` し、GitHub Actions のジョブも失敗として扱う
- Slack 通知ステップは `continue-on-error: true` とし、Webhook 未設定・通信エラーでもジョブ全体の成否には影響させない

## テスト戦略

このタスクはインフラ定義(YAML)とドキュメントが成果物であり、アプリケーションコードのユニット/統合テストは対象外。代わりに以下で妥当性を検証する:

- **静的検証**: 追加した YAML ファイル(`cloudbuild.yaml`・`.github/workflows/android-cloud-build.yml`)が構文的に妥当であることを `python3 -c "import yaml; yaml.safe_load(...)"` 等で確認する
- **既存 CI への非干渉確認**: `backend-ci.yml` / `mobile-ci.yml` に差分がないことを `git diff` で確認する
- **手動レビュー**: ドキュメント内に`main`向けの手順やEAS Build関連の手順が誤って混入していないか目視確認する

## 依存ライブラリ

新規に追加する npm/pip 依存はなし(GitHub Actions のマーケットプレイスアクションのみ利用: `google-github-actions/auth@v2`, `google-github-actions/setup-gcloud@v2`, `actions/upload-artifact@v4`)。

## ディレクトリ構造

```
RepeatingRecoder/
├── .github/workflows/
│   ├── backend-ci.yml              # 既存・変更なし
│   ├── mobile-ci.yml               # 既存・変更なし
│   └── android-cloud-build.yml     # 新規: feature(手動)/develop(自動) の Android debug ビルド
├── cloudbuild/android/
│   ├── Dockerfile                  # 新規: ビルド用コンテナイメージ定義
│   └── cloudbuild.yaml             # 新規: debugビルド定義(署名なし)
└── docs/operations/
    ├── deploy-android.md           # 新規: Cloud Build セットアップ手順書
    └── cd-notifications.md         # 新規: Slack通知セットアップ手順書
```

## 実装の順序

1. `cloudbuild/android/Dockerfile` 作成
2. `cloudbuild/android/cloudbuild.yaml` 作成(debugビルドのみ、署名なし)
3. `.github/workflows/android-cloud-build.yml` 作成(`develop`自動 + 任意ブランチでの手動実行)
4. `docs/operations/deploy-android.md` 作成(署名鍵管理を含まない簡素な構成)
5. `docs/operations/cd-notifications.md` 作成
6. YAML構文検証・既存CIへの非干渉確認

## セキュリティ考慮事項

- **鍵ファイルレス認証**: Workload Identity Federation を使用し、長期有効な JSON 鍵ファイルを GitHub Secrets に保存しない
- **署名鍵を扱わない**: `feature/*` / `develop` のビルドは debug ビルドのみで、署名鍵の管理自体が不要(この観点での攻撃対象領域が構造的に存在しない)
- **サービスアカウントの最小権限**: ビルド実行用(`cloud-build-android`)と GitHub Actions 呼び出し用(`gha-android-builder`)を分離し、それぞれ必要最小限のロールのみ付与する
- **Slack Webhook URL の秘匿**: GitHub Secrets(`SLACK_WEBHOOK_URL`)にのみ保存し、コードやドキュメントにハードコードしない

## パフォーマンス考慮事項

- Gradle/npm キャッシュを GCS 経由で永続化し、2回目以降のビルド時間を短縮する

## 将来の拡張性

- **`main`ブランチ(本番リリース)のビルド・デプロイ方式**: EAS Build を用いた本番ビルド、および将来の Google Play / Play Store への自動デプロイは、`main` ブランチ作成・ビルド方式確定のタイミングで別途設計・実装する(本タスクのスコープ外)
- **署名済みビルドが必要になった場合**: ストア提出等で署名済みビルドが必要になった際は、姉妹プロジェクトの `cloudbuild.yaml`(Secret Manager経由の署名)を参考に、本プロジェクト向けの署名付きビルド設定を別途追加する
- **バックエンド Cloud Run デプロイ**: P2(AI発音変換)でバックエンドを新設する際、姉妹プロジェクトの `deploy-cloud-run.md` を参考に別ワークフローを追加する
