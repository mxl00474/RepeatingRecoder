# 要求内容

> ⚠️ **改訂履歴**: 初版ではトリガー条件を「`main`ブランチへのマージ時のみ」としていたが、ユーザーからのフィードバックにより「`feature/*`(手動)・`develop`(自動)」に訂正した。`main`(本番リリース)のビルド方式はEAS Buildを想定しているが、混乱を避けるため本タスクのスコープからは除外し、別途整備することとした。

## 概要

RepeatingRecoder に CI/CD の仕組みを整備する。特に、姉妹プロジェクト(VoiceTranscript)で実績のある Google Cloud Build を用いた Android ネイティブビルドの仕組みを、`feature/*` / `develop` ブランチの動作確認用に移植する。

## 背景

姉妹プロジェクト(VoiceTranscript)では、EAS Build(Expo のクラウドビルドサービス)のビルドキュー待ち時間が長いという課題があり、Google Cloud Build 上で Android ネイティブビルド(dev client / debug APK 生成)を実行する仕組みに移行した実績がある(`android-dev-client-build.yml` / `cloudbuild-dev-client.yaml` 参照)。姉妹プロジェクトはこの「一度ネイティブビルドしておけば、以降は Metro 接続のみでJS変更を確認できる(Native Build)」という仕組みを、日常の開発ビルド用に使っている。

本プロジェクトでも、日常の開発サイクル(`feature/*` ブランチでの実装・`develop` へのマージ)で同じ課題が見込まれるため、Cloud Build ベースの仕組みを整備する。

## ブランチ運用方針(確定)

| ブランチ | ビルド方式 | トリガー | 成果物 |
|---|---|---|---|
| `feature/*` | Google Cloud Build(署名不要のdebugビルド) | 手動(`workflow_dispatch`でブランチを指定) | debug APK(GitHub Actionsアーティファクト) |
| `develop` | Google Cloud Build(署名不要のdebugビルド) | マージ時に自動(`mobile/**`変更時) | debug APK(GitHub Actionsアーティファクト) |
| `main`(未作成) | EAS Build(想定) | 未確定(本タスクの対象外) | 将来的にGoogle Play / Play Storeへ自動デプロイ(想定) |

`feature/*` / `develop` のビルドは**署名を行わない**(`assembleDebug`のみ)。ストア提出物の生成・署名鍵の管理は今回のスコープに含めない(`main`のビルド方式が確定した際に別途整備する)。

## 実装対象の機能

### 1. Android Native Build (Cloud Build) ワークフロー

- `develop` ブランチへの push(マージ)、または `workflow_dispatch`(手動実行、任意のブランチを指定可能)をトリガーに、Cloud Build 上で `mobile/` の Android ネイティブビルド(debug APK)を実行する
- ビルド成果物(APK)を GitHub Actions のアーティファクトとしてダウンロード可能にする(複数ブランチからの実行を区別できるよう、アーティファクト名にブランチ名を含める)

### 2. Cloud Build 設定ファイル一式

- `cloudbuild/android/cloudbuild.yaml`(debugビルド: `assembleDebug`のみ、署名鍵不要)
- `cloudbuild/android/Dockerfile`(JDK17 + Android SDK + Node.js を含むビルド用コンテナイメージ)

### 3. CD Slack 通知の仕組み

- ワークフロー完了時(成功/失敗いずれも)に Slack へ通知する(姉妹プロジェクトの仕組みを流用)

### 4. セットアップ手順書

- `docs/operations/deploy-android.md`: GCP プロジェクト作成から Cloud Build 実行までの構築手順。署名鍵管理(Secret Manager)は不要なため、姉妹プロジェクトの `cloud-build-android-setup.md` より簡素化した構成
- `docs/operations/cd-notifications.md`: Slack 通知のセットアップ手順

## 受け入れ条件

### Android Native Build (Cloud Build)
- [ ] `develop` ブランチへの `mobile/**` を含む push で自動起動する設定になっている
- [ ] `workflow_dispatch` により、任意のブランチ(`feature/*` 含む)を指定して手動実行できる
- [ ] ビルドは署名を行わない(debugビルドのみ)
- [ ] ビルド成功時に APK が Actions のアーティファクトとして保存される(ブランチ名を含む名前で区別できる)
- [ ] `main` ブランチへの push では本ワークフローは起動しない(EAS Build 等、別方式を別途検討するため)

### ドキュメント
- [ ] `docs/operations/deploy-android.md` に、GCP プロジェクト作成〜GitHub Secrets/Variables 設定〜動作確認までの手順が過不足なく記載されている(署名鍵管理は含まない)
- [ ] `docs/operations/cd-notifications.md` に、Slack Incoming Webhook の作成〜GitHub Secrets 登録〜動作確認までの手順が記載されている
- [ ] EAS Build に関する記述は、`main` ブランチが対象外である旨を示す最小限の言及にとどめ、`feature/*` / `develop` の文脈には登場させない(混乱防止)

### 既存 CI への影響
- [ ] 既存の `.github/workflows/backend-ci.yml` / `mobile-ci.yml`(PR ごとの Lint/Type Check/Test)に変更を加えない

## 成功指標

- 手順書(`deploy-android.md` / `cd-notifications.md`)のみを参照すれば、GCP アカウントを持つ担当者が実際に GCP リソースを構築し、`feature/*` の手動実行・`develop` マージ時の自動実行で Android debug ビルドが動作する状態を再現できる(定性的な目標)

## スコープ外

- **`main` ブランチのビルド・デプロイ方式(EAS Build / Google Play・Play Storeへの自動デプロイ)**: `main` ブランチ自体が未作成であり、ビルド方式も未確定のため、本タスクでは扱わない。確定次第、別途ドキュメント・ワークフローを整備する
- **バックエンド(FastAPI)の Cloud Run デプロイ**: `docs/design/architecture.md` の通りバックエンドは MVP スコープ外であり、現時点でデプロイ対象となるアプリケーションコードが存在しない
- **Google Play ストアへの実際の申請・提出手順**: ストア提出用の署名済みビルドは本タスクでは生成しない(`main`のビルド方式確定後に別途整備)
- **実際の GCP リソースのプロビジョニング**: 本セッションには GCP アクセス権がないため、手順書の整備とワークフロー/設定ファイルの定義までを行う。実際の `gcloud` コマンド実行はユーザー側で行う
- **iOS ビルドの Cloud Build 化**: 今回は対象外とする

## 参照ドキュメント

- `docs/design/architecture.md` - アーキテクチャ設計書(ビルド・デプロイ戦略、バックエンドのスコープ)
- `docs/design/repository-structure.md` - リポジトリ構造定義書
- 姉妹プロジェクト [mxl00474/VoiceTranscript](https://github.com/mxl00474/VoiceTranscript)
  - `.github/workflows/android-dev-client-build.yml`(本タスクの `android-cloud-build.yml` の直接の参考元)
  - `cloudbuild/android/cloudbuild-dev-client.yaml` / `Dockerfile`
  - `docs/operations/cloud-build-android-setup.md` / `cd-notifications.md`
