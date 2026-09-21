# 要求内容

## 概要

ローカル環境でのRepeatingRecoder(`mobile/`)の環境構築・ビルド・デバッグ手順が、これまでどこにもまとまった形で文書化されていなかった。`docs/operations/setup.md`として手順書を新規作成する(GitHub issue #8)。

## 背景

issue #8にて、以下の指摘があった:

> よく考えるとローカルでの環境構築・ビルド・デバッグ手順がどこにも書いてない気がするので手順書の作成をお願いします。もしすでにどこかに記載があるのならば記載されている場所を教えてください。

調査の結果、以下が判明した:

- `CLAUDE.md`のディレクトリ構造一覧には`docs/operations/setup.md`(開発環境セットアップ手順)が記載されているが、**実際には未作成**だった
- `docs/design/development-guidelines.md`の「開発環境セットアップ」節(956行目〜)に、依存関係インストール等の断片的な手順は存在するが、これは*コーディング規約集の一部*であり、実機/エミュレータでの起動・デバッグ手順までは含まれていない
- `docs/operations/deploy-android.md`はCloud Build(CI)上でのAndroidネイティブビルド構築手順書であり、ローカル開発者向けの手順書ではない
- ローカルでのデバッグ手順として各所(`deploy-android.md`, `android-dev-client-build.yml`, `.steering/20260921-cicd-pipeline-setup/`)で`npm run dev:client`というコマンドが繰り返し案内されているが、**`mobile/package.json`にそのnpm scriptが実装されておらず、案内通りに実行すると失敗する**という不整合が見つかった

以上より、「どこにも書いていない」という指摘は正確であり、本タスクでは新規に手順書を作成する。あわせて、手順書作成の過程で発覚した`npm run dev:client`スクリプト欠落の不整合も合わせて解消する(手順書に記載するコマンドは実際に動作するものでなければならないため)。

## 実装対象の機能

### 1. `docs/operations/setup.md`(ローカル環境構築・デバッグ手順書)の新規作成

- 前提ツール(Node.js, npm, Git, Android Studio/adb, Xcode)のインストール確認手順
- リポジトリのクローンから依存関係インストールまでの手順
- 開発サーバー(Metro)の起動手順
- 実機/エミュレータへのdevelopment build(dev client)のインストール方法(2通り: Cloud Buildで作成済みのAPKを使う方法 / ローカルで`npx expo run:android`する方法)とMetro接続によるデバッグ手順
- テスト・Lint・型チェックの実行手順
- よくあるトラブルとその対処(トラブルシューティング)
- 関連ドキュメント(`architecture.md`, `deploy-android.md`, `development-guidelines.md`)への参照

### 2. `mobile/package.json`への`dev:client`スクリプト追加

- 既存ドキュメント・CIワークフローが案内している`npm run dev:client`を実際に動作するnpm scriptとして実装する(`expo start --dev-client`)
- 新設する`docs/operations/setup.md`からもこのスクリプトを案内する

## 受け入れ条件

### `docs/operations/setup.md`の新規作成

- [ ] `docs/operations/setup.md`が新規作成されている
- [ ] 前提ツールのインストール・バージョン確認手順が記載されている
- [ ] クローン後、初回セットアップ(依存関係インストール、Git hooks)の手順が記載されている
- [ ] `npm run dev`でMetroを起動する手順が記載されている
- [ ] 実機/エミュレータでdevelopment buildを動かす手順(Cloud Build成果物のインストール、およびローカルビルド)が記載されている
- [ ] デバッグ手順(ログ確認、赤い画面/Metro未接続時の挙動、キャッシュクリア等)が記載されている
- [ ] テスト(`npm test`等)・Lint・型チェックのローカル実行手順が記載されている
- [ ] トラブルシューティング表が記載されている
- [ ] `CLAUDE.md`記載のパス(`docs/operations/setup.md`)と一致するファイルパスで作成されている

### `mobile/package.json`への`dev:client`スクリプト追加

- [ ] `mobile/package.json`の`scripts`に`dev:client`が追加され、`expo start --dev-client`を実行する
- [ ] 既存の`npm run typecheck`/`npm run lint`/`npm test`がすべて引き続き成功する

## 成功指標

- issue #8の「環境構築・ビルド・デバッグ手順がどこにも書いていない」という状態が解消され、`docs/operations/setup.md`を読めば新規参加者がローカルで開発を開始できる
- 既存ドキュメント群が案内している`npm run dev:client`が実際に動作する状態になる

## スコープ外

以下はこのフェーズでは実装しません:

- iOS実機/シミュレータでの検証(このプロジェクトはCLIサンドボックス環境で開発されており、実機/シミュレータでの動作確認自体がまだ実施できていない。`docs/design/architecture.md`にもその旨が明記されている。本タスクでは案内可能な手順の記述に留め、実機での動作確認そのものは行わない)
- バックエンド(Python/FastAPI)のローカル環境構築手順(`docs/design/architecture.md`に「バックエンドはMVPスコープには含まれない」と明記されており、`backend/`には`Dockerfile`のみが存在しアプリケーションコード自体が未着手のため)
- Android Cloud Buildのインフラ構築手順そのものの変更(`docs/operations/deploy-android.md`に既存)

## 参照ドキュメント

- `docs/design/product-requirements.md` - プロダクト要求定義書
- `docs/design/architecture.md` - アーキテクチャ設計書(開発環境・ツールチェーンの前提)
- `docs/design/development-guidelines.md` - 開発ガイドライン(既存の断片的なセットアップ手順)
- `docs/operations/deploy-android.md` - Android Cloud Buildによるネイティブビルド構築手順書(参照・リンク先)
- `docs/design/repository-structure.md` - リポジトリ構造定義書
