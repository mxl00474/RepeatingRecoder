# 設計書

## アーキテクチャ概要

本タスクはコードのアーキテクチャ変更を伴わない、ドキュメント整備タスクである。成果物は以下の2点:

1. `docs/operations/setup.md`(新規ドキュメントファイル)
2. `mobile/package.json`の`scripts`に`dev:client`を1エントリ追加(既存ドキュメント・CIワークフローとの整合性を取るための最小限のコード変更)

```
docs/operations/setup.md (新規)
  ├─ 前提条件
  ├─ 初回セットアップ
  ├─ 開発サーバーの起動
  ├─ 実機/エミュレータでの動作確認 (development build)
  ├─ デバッグ手順
  ├─ テスト・Lint・型チェック
  ├─ トラブルシューティング
  └─ 関連ドキュメントへのリンク

mobile/package.json (既存ファイルを1行追加)
  └─ scripts.dev:client = "expo start --dev-client"
```

## コンポーネント設計

### 1. `docs/operations/setup.md`

**責務**:
- ローカルでの環境構築・ビルド・デバッグの「今すぐ実行できる」手順を提供する(`docs/operations/`配下の他ドキュメントと同じ「手順書」の位置づけ)
- 既存の`docs/design/development-guidelines.md`(コーディング規約集)の断片的なセットアップ記述と重複を避け、そちらは規約側として残しつつ本書からリンクする
- 既存の`docs/operations/deploy-android.md`(Cloud BuildによるCI/インフラ構築)と役割分担し、本書は「開発者が自分のマシンで今日から開発を始める」ためのドキュメントとする

**実装の要点**:
- 実際に確認できたリポジトリの状態(`mobile/package.json`のスクリプト、`.github/workflows/mobile-ci.yml`のNode.jsバージョン、`docs/design/architecture.md`記載のツールチェーン)にのみ基づいて記述する。未検証の手順(実機/シミュレータでの起動確認等)は「未検証」であることを明記し、確定した事実であるかのように書かない
- Android development buildの入手方法は2通りを案内する:
  1. **推奨**: `docs/operations/deploy-android.md`のCloud Buildで作成済みのAPKをダウンロードして実機にインストールする方法(ローカルにAndroid SDK/NDKのフルセットアップが不要で、既存のCI資産を再利用できる)
  2. **代替**: ローカルで`npx expo prebuild`→`npx expo run:android`を実行する方法(Android Studio/SDKのローカルセットアップが前提)
- iOSについては、既存のCI/CDが未整備(Android用ワークフローのみ存在)であることを正直に記載し、`npx expo run:ios`(Xcode必須、Mac限定)による方法のみを案内する。将来の拡張として`将来の拡張性`節に記載する
- `npm run dev:client`は本書の新設にあわせて`mobile/package.json`に実装する(既存ドキュメントとの不整合の解消)

### 2. `mobile/package.json`の`dev:client`スクリプト

**責務**:
- development build(dev client)をインストール済みの実機/エミュレータに対して、Metro経由でJSバンドルを配信する開発サーバーを起動する

**実装の要点**:
- `expo start --dev-client`を実行する。既存の`dev`スクリプト(`expo start`)と役割は近いが、`--dev-client`フラグにより起動時のQRコード/接続先案内がExpo Goではなくdevelopment buildを前提としたものになる(Expo Goでは`expo-audio`等のカスタムネイティブモジュールを含むこのアプリを起動できないため、`--dev-client`を明示することで開発者の誤操作を防ぐ)
- 既存の`dev`スクリプトは変更しない(後方互換性を保つ。CIやドキュメント上の他の参照箇所に影響を与えないため)

## データフロー

### ローカル開発者がアプリを初めて実機で動かすまで

```
1. 前提ツール(Node.js v24, npm, Git, adb)をインストール
2. `git clone` → `cd mobile && npm ci`
3. developer build(APK)をCloud Build成果物からダウンロード、またはローカルビルド
4. `adb install <apk>` で実機にインストール
5. `npm run dev:client` でMetroを起動
6. 実機でアプリを起動 → Metroに自動接続 → JSバンドルが配信され画面が表示される
7. ソースコードを変更 → Fast Refreshで実機に即反映される
```

### デバッグ時のログ確認

```
1. Metro起動中のターミナルにconsole.log等の出力が表示される
2. 実機を振ってDev Menuを開く(または`adb shell input keyevent 82`)、Reloadやリモートデバッグを選択
3. エラー発生時はMetroターミナルとアプリ画面(赤い画面/LogBox)の両方にスタックトレースが表示される
```

## エラーハンドリング戦略

ドキュメント整備タスクのため、コード上のエラーハンドリングは対象外。ドキュメント内の「トラブルシューティング」節で、既知の失敗パターン(Metro未接続時の赤い画面、Expo Goでのクラッシュ、ポート競合等)とその対処法を表形式で整理する。

## テスト戦略

### ユニットテスト
- 対象外(ドキュメント変更のみ)。ただし`mobile/package.json`変更後に既存テストスイート(`npm test`)が壊れていないことを確認する

### 統合テスト
- `docs/operations/setup.md`に記載する各コマンド(`npm ci`, `npm run dev`, `npm test`, `npm run lint`, `npm run typecheck`, `npm run dev:client`の起動確認)を実際にこのセッション内(CLIサンドボックス環境)で実行し、コマンドとして成立することを確認する。ただし実機/エミュレータでのアプリ起動確認はCLIサンドボックス環境の制約上実施できないため、その旨を明記する

## 依存ライブラリ

新規追加なし。

## ディレクトリ構造

```
docs/
└── operations/
    └── setup.md          # 新規追加

mobile/
└── package.json          # scripts.dev:client を追加
```

## 実装の順序

1. `mobile/package.json`に`dev:client`スクリプトを追加
2. `docs/operations/setup.md`を新規作成(前提条件〜トラブルシューティングまで)
3. `docs/design/development-guidelines.md`の「開発環境セットアップ」節、および`README.md`から新設した`setup.md`への相互参照リンクを追加(重複記述を避け、読者が迷わないようにする)
4. ローカルでコマンド群(`npm ci`, `npm test`, `npm run lint`, `npm run typecheck`, `npm run dev:client`の起動)を実行して動作確認

## セキュリティ考慮事項

- 本書に秘匿情報(APIキー、署名鍵等)は含めない。GCP認証等の秘匿手順は既存の`docs/operations/deploy-android.md`を参照する形に留める

## パフォーマンス考慮事項

該当なし(ドキュメントタスク)。

## 将来の拡張性

- iOS向けのローカル開発・CI/CDパイプラインが整備された際は、本書の「実機/エミュレータでの動作確認」節にiOS版の手順を追記する
- バックエンド(FastAPI)の実装に着手した際は、`docs/operations/setup.md`にバックエンド向けのローカル環境構築節を追加する(現状は`docs/design/architecture.md`の方針通りMVPスコープ外のため未記載)
