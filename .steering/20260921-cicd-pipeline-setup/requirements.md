# 要求内容

> ⚠️ **改訂履歴**:
> 1. 初版ではトリガー条件を「`main`ブランチへのマージ時のみ」としていたが、ユーザーからのフィードバックにより「`feature/*`(手動)・`develop`(自動)」に訂正した。`main`(本番リリース)のビルド方式はEAS Buildを想定しているが、混乱を避けるため本タスクのスコープからは除外し、別途整備することとした。
> 2. 2回目の訂正: `feature/*`・`develop`ともに署名不要のdebugビルドとしていたが、「`develop`のAPKは日常的に単体で動かして稼働確認したい(Metro接続なしで起動したい)」という要求により、`develop`はJSバンドルを埋め込む`release`ビルドタイプ(debug鍵で署名、Secret Manager不要)、`feature/*`は引き続きMetro接続前提の`debug`ビルドタイプ(「OTAインストールの箱」)、と2種類に分けて構成し直した。あわせて、developとfeatureのAPKを同一端末に共存インストールできるよう、`applicationIdSuffix`(`.develop` / `.dev`)による区別を追加した。
> 3. 3回目の追加: applicationIdSuffixだけではホーム画面のアイコン下の表示名が同じ(ベースアプリ名のまま)になり、「どちらのアイコンを起動すればよいか分からなくならないよう、アプリ名でも区別できるようにしてほしい」というフィードバックを受け、buildTypeごとに異なるアプリ表示名(`[Feature] <app名>` / `[Develop] <app名>`)を付与する機能を追加した。

## 概要

RepeatingRecoder に CI/CD の仕組みを整備する。特に、姉妹プロジェクト(VoiceTranscript)で実績のある Google Cloud Build を用いた Android ネイティブビルドの仕組みを、`feature/*` / `develop` ブランチの動作確認用に移植する。

## 背景

姉妹プロジェクト(VoiceTranscript)では、EAS Build(Expo のクラウドビルドサービス)のビルドキュー待ち時間が長いという課題があり、Google Cloud Build 上で Android ネイティブビルド(dev client / debug APK 生成)を実行する仕組みに移行した実績がある(`android-dev-client-build.yml` / `cloudbuild-dev-client.yaml` 参照)。姉妹プロジェクトはこの「一度ネイティブビルドしておけば、以降は Metro 接続のみでJS変更を確認できる(Native Build)」という仕組みを、日常の開発ビルド用に使っている。

本プロジェクトでも、日常の開発サイクル(`feature/*` ブランチでの実装・`develop` へのマージ)で同じ課題が見込まれるため、Cloud Build ベースの仕組みを整備する。

## ブランチ運用方針(確定・2回目改訂版)

| ブランチ | ビルド方式 | ビルドタイプ | トリガー | 用途 | 成果物 |
|---|---|---|---|---|---|
| `feature/*` | Google Cloud Build | `assembleDebug`(Metro接続前提) | 手動(`workflow_dispatch`でブランチを指定) | 「OTAインストールの箱」。一度入れればMetro経由でJS変更を都度確認できる | debug APK。applicationIdは`.dev`サフィックス付き |
| `develop` | Google Cloud Build | `assembleRelease`(JS埋め込み、単体起動) | マージ時に自動(`mobile/**`変更時) | 日常的な稼働確認。APKを入れてそのまま使う | release APK。applicationIdは`.develop`サフィックス付き |
| `main`(未作成) | EAS Build(想定) | — | 未確定(本タスクの対象外) | 本番リリース | 将来的にGoogle Play / Play Storeへ自動デプロイ(想定) |

いずれも署名は Android Gradle Plugin が自動生成する debug 鍵を流用し(Secret Manager等の鍵管理インフラは不要)、Play Storeへの提出はできない(内部テスト専用)。`develop`用・`feature/*`用は`applicationIdSuffix`(`mobile/plugins/withAndroidApplicationIdSuffix.js`)により別アプリとして同一端末に共存インストールできる。

## 実装対象の機能

### 1. Android Native Build (Cloud Build) ワークフロー(`develop`用・release)

- `develop` ブランチへの push(マージ、`mobile/**`変更時)、または `workflow_dispatch`(手動実行)をトリガーに、Cloud Build 上で `mobile/` の Android ネイティブビルド(`assembleRelease`、JS埋め込み・単体起動可能)を実行する
- ビルド成果物(APK)を GitHub Actions のアーティファクトとしてダウンロード可能にする

### 2. Android Dev Client Build (Cloud Build) ワークフロー(`feature/*`用・debug)

- `workflow_dispatch`(手動実行、任意のブランチを指定可能)のみをトリガーに、Cloud Build 上で `mobile/` の Android ネイティブビルド(`assembleDebug`、Metro接続前提)を実行する
- ビルド成果物(APK)を GitHub Actions のアーティファクトとしてダウンロード可能にする(複数ブランチからの実行を区別できるよう、アーティファクト名にブランチ名を含める)

### 3. Cloud Build 設定ファイル一式

- `cloudbuild/android/cloudbuild.yaml`(releaseビルド: `assembleRelease`、debug鍵を流用・Secret Manager不要)
- `cloudbuild/android/cloudbuild-dev-client.yaml`(debugビルド: `assembleDebug`、同じくdebug鍵)
- `cloudbuild/android/Dockerfile`(JDK17 + Android SDK + Node.js を含むビルド用コンテナイメージ、両ビルドで共用)

### 4. applicationIdSuffix・アプリ表示名によるアプリの分離

- `mobile/plugins/withAndroidApplicationIdSuffix.js`(Expo Config Plugin)を追加し、`buildTypes.debug`に`.dev`、`buildTypes.release`に`.develop`のapplicationIdSuffixを自動付与する
- これにより`develop`用・`feature/*`用のAPKを同一端末に別アプリとして共存インストールできる(APKの入れ替えが不要になる)
- あわせて、buildTypeごとに異なるアプリ表示名(`debug`→`[Feature] <app名>`、`release`→`[Develop] <app名>`)を`resValue "string", "app_name"`で付与し、ホーム画面のアイコンだけでは区別が付かない問題を解消する(タグは先頭に付与し、ランチャーによる表示名の省略でも区別できるようにする)
- 実際に `npx expo prebuild --platform android --clean` を実行し、生成された `android/app/build.gradle` に意図通り反映されることを確認済み

### 5. CD Slack 通知の仕組み

- 両ワークフロー完了時(成功/失敗いずれも)に Slack へ通知する(姉妹プロジェクトの仕組みを流用)

### 6. セットアップ手順書

- `docs/operations/deploy-android.md`: GCP プロジェクト作成から両ワークフローの動作確認までの構築手順。署名鍵管理(Secret Manager)は不要なため、姉妹プロジェクトの `cloud-build-android-setup.md` より簡素化した構成
- `docs/operations/cd-notifications.md`: Slack 通知のセットアップ手順

## 受け入れ条件

### Android Native Build (Cloud Build)(develop用)
- [ ] `develop` ブランチへの `mobile/**` を含む push で自動起動する設定になっている
- [ ] ビルドタイプは `assembleRelease`(JS埋め込み)で、APK単体で起動できる
- [ ] `main` ブランチへの push では本ワークフローは起動しない(EAS Build 等、別方式を別途検討するため)

### Android Dev Client Build (Cloud Build)(feature用)
- [ ] `workflow_dispatch` のみで起動し、push では起動しない
- [ ] 任意のブランチ(`feature/*` 含む)を指定して手動実行できる
- [ ] ビルドタイプは `assembleDebug` で、インストール後 `npm run dev:client` でMetro接続して初めて起動する

### applicationIdSuffix・アプリ表示名
- [ ] `develop`用ビルドと`feature/*`用ビルドのapplicationIdが異なり、同一端末に共存インストールできる
- [ ] `develop`用ビルドと`feature/*`用ビルドのホーム画面表示名(アプリ名)が異なり、ランチャーの表示省略があっても区別できる
- [ ] 実際に`expo prebuild`を実行し、生成された`build.gradle`で動作を確認している

### ドキュメント
- [ ] `docs/operations/deploy-android.md` に、GCP プロジェクト作成〜GitHub Secrets/Variables 設定〜両ワークフローの動作確認までの手順が過不足なく記載されている(署名鍵管理は含まない)
- [ ] `docs/operations/cd-notifications.md` に、Slack Incoming Webhook の作成〜GitHub Secrets 登録〜動作確認までの手順が記載されている
- [ ] EAS Build に関する記述は、`main` ブランチが対象外である旨を示す最小限の言及にとどめ、`feature/*` / `develop` の文脈には登場させない(混乱防止)

### 既存 CI への影響
- [ ] 既存の `.github/workflows/backend-ci.yml` / `mobile-ci.yml`(PR ごとの Lint/Type Check/Test)に変更を加えない

## 成功指標

- 手順書(`deploy-android.md` / `cd-notifications.md`)のみを参照すれば、GCP アカウントを持つ担当者が実際に GCP リソースを構築し、`feature/*` の手動実行(debugビルド)・`develop` マージ時の自動実行(releaseビルド)の両方が動作し、かつ両APKを同一端末に共存インストールできる状態を再現できる(定性的な目標)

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
