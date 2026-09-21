# 設計書

## アーキテクチャ概要

姉妹プロジェクト(VoiceTranscript)の Cloud Build アーキテクチャをベースに、トリガー条件のみ「`develop` への push」から「`main` への push(+ 手動実行)」へ変更する。バックエンドを持たない(オフライン完結の)MVP であるため、`EXPO_PUBLIC_API_BASE_URL` のような API 接続先の埋め込みは行わない(姉妹プロジェクトとの差分)。

```mermaid
sequenceDiagram
    participant Dev as 開発者
    participant GHA as GitHub Actions<br/>(ubuntu-latest)
    participant CB as Cloud Build<br/>(ビルド専用コンテナ、実行時のみ起動)
    participant SM as Secret Manager
    participant GCS as GCS<br/>(キャッシュ/成果物)
    participant Artifact as Actions Artifact
    participant Slack as Slack

    Dev->>GHA: main へマージ(mobile/** 変更時)/ workflow_dispatch
    GHA->>CB: gcloud builds submit --config=cloudbuild/android/cloudbuild.yaml
    CB->>GCS: Gradle/npmキャッシュを復元
    CB->>SM: 署名用keystoreと各種パスワードを取得
    CB->>CB: expo prebuild + ./gradlew assembleRelease/bundleRelease
    CB->>GCS: 更新後キャッシュとAPK/AABを保存
    CB-->>GHA: ビルド完了(成功/失敗)
    GHA->>GCS: 成果物(APK/AAB)をダウンロード
    GHA->>Artifact: APK/AABをアップロード
    GHA->>Slack: 成功/失敗を通知(if: always())
    Dev->>Artifact: Actions実行結果画面からダウンロード
```

## コンポーネント設計

### 1. `.github/workflows/android-cloud-build.yml`

**責務**:
- `main` ブランチへの `mobile/**` 変更 push、または `workflow_dispatch` をトリガーに Cloud Build を非同期起動し、ログをストリーミングしつつ完了を待つ
- ビルド成功可否を `gcloud builds describe` で判定し、失敗時は GitHub Actions ジョブ自体も失敗として扱う
- 成果物(APK/AAB)を GCS からダウンロードして Actions アーティファクトとして保存
- 完了時に Slack へ通知(`if: always()`)

**実装の要点**:
- `concurrency` グループで同時実行を防止(連続マージ時のビルド競合回避)
- 認証は Workload Identity Federation(鍵ファイルレス)。`permissions: id-token: write` が必須
- 姉妹プロジェクトと異なり `_API_BASE_URL` 系の substitution は不要(オフライン完結アプリのため)

### 2. `.github/workflows/android-dev-client-build.yml`

**責務**:
- `workflow_dispatch` 専用。`cloudbuild-dev-client.yaml` を使い `assembleDebug` のみを実行

**実装の要点**:
- release ビルドと `concurrency` グループを共有し、同時実行を防止
- GCS キャッシュバケット・Builder イメージは release ビルドと共通のものを再利用する

### 3. `cloudbuild/android/cloudbuild.yaml` / `cloudbuild-dev-client.yaml`

**責務**:
- Gradle/npm キャッシュの復元 → `npm ci` → `npx expo prebuild --platform android --clean` → (release のみ)keystore復号 → Gradle ビルド → キャッシュ保存 → 成果物アップロード、の一連のステップを定義

**実装の要点**:
- 署名鍵(`release.keystore` および各パスワード)は `availableSecrets`(Secret Manager)経由で取得し、ビルド後に `trap` で確実に削除する
- `options.logging: CLOUD_LOGGING_ONLY`(カスタムサービスアカウント指定時の必須設定)
- マシンタイプ・ディスクサイズは姉妹プロジェクトの実績値(`E2_HIGHCPU_8` / 200GB)を踏襲する(quota 制約・ネイティブビルドのディスク消費実績に基づく値のため)

### 4. `cloudbuild/android/Dockerfile`

**責務**:
- JDK17 + Android SDK(cmdline-tools, platform-tools, platforms;android-34, build-tools;34.0.0)+ Node.js 24 を含むビルド用コンテナイメージを定義

**実装の要点**:
- 姉妹プロジェクトと同一のベースイメージ・SDKバージョンを踏襲し、既存の知見(quota・ビルド時間の実績)を再利用する

### 5. `docs/operations/deploy-android.md`

**責務**:
- GCP プロジェクト作成〜API有効化〜ビルド用コンテナイメージ登録〜GCSバケット作成〜署名鍵のSecret Manager登録〜サービスアカウント権限設定〜GitHub Secrets/Variables設定〜動作確認、までの一連の構築手順を提供する

**実装の要点**:
- 姉妹プロジェクトの `cloud-build-android-setup.md` は「GCE VM運用からの移行」という前提で書かれているが、本プロジェクトはゼロから構築するため、その前提を除いた素直な手順として書き直す
- リソース名は `repeatingrecorder-build`(GCPプロジェクトID)をベースに命名する
- トリガー条件が `main` 限定である点を明記し、WIF の `--attribute-condition` を `main` ブランチからの push に限定するオプション手順を追加する(姉妹プロジェクトはリポジトリ単位の制限のみだが、本プロジェクトはブランチ運用そのものが `main` 限定デプロイのため、より狭い条件にしておく方が実態と整合する)

### 6. `docs/operations/cd-notifications.md`

**責務**:
- Slack Incoming Webhook 作成 → GitHub Secrets(`SLACK_WEBHOOK_URL`)登録 → 動作確認、の手順を提供する

**実装の要点**:
- 対象ワークフローは `android-cloud-build.yml` / `android-dev-client-build.yml` の2つ(バックエンドデプロイは今回スコープ外のため対象外)

## データフロー

### `main` マージ時の自動リリースビルド

```
1. 開発者が develop → main へのマージ(PR)を実行し、mobile/** に変更がある
2. GitHub Actions が android-cloud-build.yml を起動
3. Workload Identity Federation で GCP へ認証
4. gcloud builds submit で Cloud Build を非同期起動、BUILD_ID を取得
5. gcloud builds log --stream でログを表示しつつ完了を待機
6. gcloud builds describe で最終ステータスを確認、失敗なら exit 1
7. 成功時: GCS から成果物を gsutil cp でダウンロードし、Actions アーティファクトへアップロード
8. Slack へ成功/失敗を通知
```

## エラーハンドリング戦略

- Cloud Build 自体が失敗(`FAILURE`/`TIMEOUT`等)した場合、`gcloud builds describe` の結果を見て明示的に `exit 1` し、GitHub Actions のジョブも失敗として扱う(Cloud Build 側の失敗が GitHub Actions 側で見過ごされる事故を防ぐ、姉妹プロジェクトと同じ設計)
- Slack 通知ステップは `continue-on-error: true` とし、Webhook 未設定・通信エラーでもジョブ全体の成否には影響させない

## テスト戦略

このタスクはインフラ定義(YAML)とドキュメントが成果物であり、アプリケーションコードのユニット/統合テストは対象外。代わりに以下で妥当性を検証する:

- **静的検証**: 追加した YAML ファイル(`cloudbuild.yaml` 系・`.github/workflows/*.yml`)が構文的に妥当であることを `python3 -c "import yaml; yaml.safe_load(...)"` 等で確認する
- **既存 CI への非干渉確認**: `backend-ci.yml` / `mobile-ci.yml` に差分がないことを `git diff` で確認する
- **手動レビュー**: 姉妹プロジェクトの実績設定(マシンタイプ・ディスクサイズ・タイムアウト等)からの差分が、トリガー条件の変更(`main` 限定)と `_API_BASE_URL` 系の削除以外に無いことを確認する

## 依存ライブラリ

新規に追加する npm/pip 依存はなし(GitHub Actions のマーケットプレイスアクションのみ利用: `google-github-actions/auth@v2`, `google-github-actions/setup-gcloud@v2`, `actions/upload-artifact@v4` — いずれも姉妹プロジェクトで実績のあるバージョンをそのまま踏襲)。

## ディレクトリ構造

```
RepeatingRecoder/
├── .github/workflows/
│   ├── backend-ci.yml              # 既存・変更なし
│   ├── mobile-ci.yml               # 既存・変更なし
│   ├── android-cloud-build.yml     # 新規: main マージ時の Android リリースビルド
│   └── android-dev-client-build.yml # 新規: 手動実行のみの dev client ビルド
├── cloudbuild/android/
│   ├── Dockerfile                  # 新規: ビルド用コンテナイメージ定義
│   ├── cloudbuild.yaml             # 新規: リリースビルド定義
│   └── cloudbuild-dev-client.yaml  # 新規: 開発ビルド定義
└── docs/operations/
    ├── deploy-android.md           # 新規: Cloud Build セットアップ手順書
    └── cd-notifications.md         # 新規: Slack通知セットアップ手順書
```

## 実装の順序

1. `cloudbuild/android/Dockerfile` 作成
2. `cloudbuild/android/cloudbuild.yaml` 作成
3. `cloudbuild/android/cloudbuild-dev-client.yaml` 作成
4. `.github/workflows/android-cloud-build.yml` 作成(`main` 限定トリガー)
5. `.github/workflows/android-dev-client-build.yml` 作成(手動実行専用)
6. `docs/operations/deploy-android.md` 作成
7. `docs/operations/cd-notifications.md` 作成
8. YAML構文検証・既存CIへの非干渉確認

## セキュリティ考慮事項

- **鍵ファイルレス認証**: Workload Identity Federation を使用し、長期有効な JSON 鍵ファイルを GitHub Secrets に保存しない
- **署名鍵の分離管理**: Android 署名鍵(keystore・各パスワード)は Secret Manager にのみ保管し、ビルド時にのみ復号・使用後は `trap` で確実に削除する
- **サービスアカウントの最小権限**: ビルド実行用(`cloud-build-android`)と GitHub Actions 呼び出し用(`gha-android-builder`)を分離し、それぞれ必要最小限のロールのみ付与する
- **WIF のブランチ制限(推奨)**: 本プロジェクトのビルドトリガーは `main` ブランチ限定であるため、WIF の `--attribute-condition` に `attribute.ref=='refs/heads/main'` を含める設定をドキュメントで案内し、リポジトリ単位の制限より一段狭い制御を可能にする
- **Slack Webhook URL の秘匿**: GitHub Secrets(`SLACK_WEBHOOK_URL`)にのみ保存し、コードやドキュメントにハードコードしない

## パフォーマンス考慮事項

- Gradle/npm キャッシュを GCS 経由で永続化し、2回目以降のビルド時間を短縮する(姉妹プロジェクトの実績を踏襲)
- `main` へのマージ頻度は `develop` より低いため、姉妹プロジェクトと比較してもビルド実行(課金)回数は自然に少なくなる設計

## 将来の拡張性

- **バックエンド Cloud Run デプロイ**: P2(AI発音変換)でバックエンドを新設する際、姉妹プロジェクトの `deploy-cloud-run.md`(Cloud Build を使わず GitHub Actions ランナー上で直接 `docker build` する構成)を参考に別ワークフローを追加する
- **iOS ビルド**: 将来 Cloud Build 化が必要になった場合、`cloudbuild/ios/` を新設し同様の構成を追加できる
- **develop へのトリガー追加**: 実機での早期動作確認ニーズが高まった場合、`android-cloud-build.yml` のトリガーに `develop` を追加することも容易(ワークフロー構造自体は姉妹プロジェクトと共通のため)
