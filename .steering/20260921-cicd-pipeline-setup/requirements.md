# 要求内容

## 概要

RepeatingRecoder に CI/CD の仕組みを整備する。特に、姉妹プロジェクト(VoiceTranscript)で実績のある Google Cloud Build を用いた Android ネイティブビルドの仕組みを、本プロジェクト向けに移植する。

## 背景

姉妹プロジェクト(VoiceTranscript)では、EAS Build(Expo のクラウドビルドサービス)のビルドキュー待ち時間が長いという課題があり、Google Cloud Build 上で Android ネイティブビルド(APK/AAB 生成)を実行する仕組みに移行した実績がある(`docs/operations/cloud-build-android-setup.md` 参照)。

本プロジェクトでも将来同じ課題が見込まれるため、あらかじめ Cloud Build ベースの仕組みを整備したい。ただし本プロジェクトでは、姉妹プロジェクト(`develop` への毎回のマージで実行)とは運用方針が異なり、**「`main` ブランチへのマージ時(= 本番リリース時)」のみ**自動実行する方針とする。日常の開発サイクル(`develop` へのマージ)では Cloud Build のビルド時間課金を発生させず、Lint / Type Check / Test の CI(既存の `backend-ci.yml` / `mobile-ci.yml`)のみで完結させる。

## 実装対象の機能

### 1. Android Cloud Build (release) ワークフロー

- `main` ブランチへの push(マージ)、または `workflow_dispatch`(手動実行)をトリガーに、Cloud Build 上で `mobile/` の Android ネイティブビルド(APK + AAB)を実行する
- ビルド成果物(APK/AAB)を GitHub Actions のアーティファクトとしてダウンロード可能にする

### 2. Android Dev Client Build ワークフロー

- `workflow_dispatch` 専用(常に手動実行のみ)。ネイティブモジュールの追加/更新時など、開発ビルド(dev client)を作り直したい時に使う
- EAS Build のキュー待ちを避け、リリースビルドと同じ Cloud Build 基盤で実行する

### 3. Cloud Build 設定ファイル一式

- `cloudbuild/android/cloudbuild.yaml`(リリースビルド: assembleRelease + bundleRelease、署名鍵は Secret Manager 経由)
- `cloudbuild/android/cloudbuild-dev-client.yaml`(開発ビルド: assembleDebug のみ、署名鍵不要)
- `cloudbuild/android/Dockerfile`(JDK17 + Android SDK + Node.js を含むビルド用コンテナイメージ)

### 4. CD Slack 通知の仕組み

- 各ワークフロー完了時(成功/失敗いずれも)に Slack へ通知する(姉妹プロジェクトの仕組みを流用)

### 5. セットアップ手順書

- `docs/operations/deploy-android.md`: GCP プロジェクト作成から Cloud Build 実行までの構築手順(姉妹プロジェクトの `cloud-build-android-setup.md` を本プロジェクト向けに再構成したもの。GCE からの移行という前提は本プロジェクトには存在しないため、ゼロからのセットアップ手順として書き直す)
- `docs/operations/cd-notifications.md`: Slack 通知のセットアップ手順(姉妹プロジェクトの仕組みを本プロジェクトの対象ワークフローに合わせて再構成)

## 受け入れ条件

### Android Cloud Build (release)
- [ ] `main` ブランチへの `mobile/**` を含む push で自動起動する設定になっている
- [ ] `develop` ブランチへのマージでは起動しない(既存の Lint/Test CI のみが動く)
- [ ] `workflow_dispatch` による手動実行もできる
- [ ] ビルド成功時に APK/AAB が Actions のアーティファクトとして保存される

### Android Dev Client Build
- [ ] `workflow_dispatch` でのみ起動し、push では起動しない

### ドキュメント
- [ ] `docs/operations/deploy-android.md` に、GCP プロジェクト作成〜GitHub Secrets/Variables 設定〜動作確認までの手順が過不足なく記載されている
- [ ] `docs/operations/cd-notifications.md` に、Slack Incoming Webhook の作成〜GitHub Secrets 登録〜動作確認までの手順が記載されている

### 既存 CI への影響
- [ ] 既存の `.github/workflows/backend-ci.yml` / `mobile-ci.yml`(PR ごとの Lint/Type Check/Test)に変更を加えない

## 成功指標

- 手順書(`deploy-android.md` / `cd-notifications.md`)のみを参照すれば、GCP アカウントを持つ担当者が実際に GCP リソースを構築し、`main` マージで Android ビルドが自動実行される状態を再現できる(定性的な目標)

## スコープ外

- **バックエンド(FastAPI)の Cloud Run デプロイ**: `docs/design/architecture.md` の通りバックエンドは MVP スコープ外であり、現時点でデプロイ対象となるアプリケーションコードが存在しない。P2(AI発音変換)着手時に、姉妹プロジェクトの `deploy-cloud-run.md`(Cloud Build を使わず GitHub Actions ランナー上で直接 `docker build` する構成)を参考に別途整備する
- **Google Play ストアへの実際の申請・提出手順**: 本タスクはビルド成果物(APK/AAB)の生成までを対象とし、ストア提出(審査・リリースノート等)は別途 `release-checklist.md` 等で扱う
- **実際の GCP リソースのプロビジョニング**: 本セッションには GCP アクセス権がないため、手順書の整備とワークフロー/設定ファイルの定義までを行う。実際の `gcloud` コマンド実行はユーザー側で行う
- **iOS ビルドの Cloud Build 化**: 引き続き EAS Build を利用する想定とし、今回は対象外とする

## 参照ドキュメント

- `docs/design/architecture.md` - アーキテクチャ設計書(ビルド・デプロイ戦略、バックエンドのスコープ)
- `docs/design/repository-structure.md` - リポジトリ構造定義書
- 姉妹プロジェクト [mxl00474/VoiceTranscript](https://github.com/mxl00474/VoiceTranscript)
  - `.github/workflows/android-cloud-build.yml` / `android-dev-client-build.yml`
  - `cloudbuild/android/cloudbuild.yaml` / `cloudbuild-dev-client.yaml` / `Dockerfile`
  - `docs/operations/cloud-build-android-setup.md` / `cd-notifications.md`
