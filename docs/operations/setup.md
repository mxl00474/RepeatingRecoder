# ローカル環境構築・デバッグ手順書

> 本書は、モバイルアプリ(`mobile/`)をローカル環境(自分のPC)でビルド・実行・デバッグするための手順をまとめたものです。
> Androidのネイティブビルドを**クラウド(Google Cloud Build)で構築するためのインフラ手順**は
> `docs/operations/deploy-android.md` を参照してください。本書はそちらとは役割が異なり、
> 「開発者が自分のマシンで今日から開発を始める」ためのドキュメントです。

## 概要

| 項目 | 内容 |
|------|------|
| 対象 | モバイルアプリ(`mobile/`、React Native + Expo管理下) |
| 対象外 | バックエンド(`backend/`)。`docs/design/architecture.md`の通りMVPスコープには含まれておらず、`backend/`にはDockerfileのみが存在しアプリケーションコード自体が未着手のため、本書には手順を記載していません |
| 前提知識 | `docs/design/architecture.md`(技術スタック・開発方式)、`docs/design/repository-structure.md`(ディレクトリ構造) |

---

## 前提条件

以下のツールをローカル環境にインストールしてください。

| ツール | バージョン | 確認コマンド | 用途 |
|--------|-----------|-------------|------|
| Node.js | v24系(LTS) | `node --version` | TypeScript/React Nativeのビルドツールチェーン(Metro等)の実行に必要。CIも`node-version: '24'`で実行している(`.github/workflows/mobile-ci.yml`) |
| npm | Node.js同梱のもの | `npm --version` | パッケージ管理 |
| Git | 任意の比較的新しいバージョン | `git --version` | リポジトリのクローン・ブランチ管理 |
| Watchman(推奨、macOS/Linux) | 任意 | `watchman --version` | Metroのファイル監視を高速化する(未インストールでも動作するが、大規模プロジェクトでは推奨) |

実機/エミュレータでの動作確認を行う場合は、加えて以下が必要です(いずれか、または両方):

| プラットフォーム | 追加で必要なツール | 備考 |
|-----------------|-------------------|------|
| Android | Android SDK / `adb`(Android Studioに同梱)。実機の場合はUSBデバッグを有効化した端末 | ローカルで`npx expo run:android`を行う場合はAndroid Studio経由のフルセットアップが必要。Cloud Buildの成果物(APK)を使う場合は`adb`のみで足りる(下記「実機/エミュレータでの動作確認」参照) |
| iOS | Xcode(macOS限定) | 本プロジェクトはiOS向けのCI/CDが未整備(Android用ワークフローのみ存在)。ローカルでの`npx expo run:ios`のみが現状の選択肢 |

> 📌 `CLAUDE.md`にはDev Container(Debian Bookwormベース)を使う開発環境が記載されていますが、本リポジトリには`.devcontainer/`が未整備です。Dev Containerを使わない場合は、上記ツールを直接ローカルにインストールしてください。

---

## 初回セットアップ

```bash
# 1. リポジトリをクローン
git clone <このリポジトリのURL>
cd RepeatingRecoder

# 2. ルートの依存関係をインストール (Husky Gitフックのセットアップに必要、初回のみ)
npm install

# 3. モバイルアプリの依存関係をインストール
cd mobile
npm ci
```

- ルートの`npm install`により、コミット前に自動でLint/型チェックを実行するGitフック(`.husky/pre-commit`)がセットアップされます
- `mobile/`配下では、`package-lock.json`を書き換えない`npm ci`を使用してください(新しいパッケージを追加するときのみ`npm install <pkg>`、React Native/Expoパッケージの場合は`npx expo install <pkg>`を使用。詳細は`docs/design/development-guidelines.md`参照)

---

## 開発サーバーの起動

`mobile/`ディレクトリで以下を実行すると、Metro(React Nativeのバンドラー)が起動します。

```bash
cd mobile
npm run dev   # 実体: expo start
```

起動するとターミナルにQRコードが表示されます。ただし本アプリは`expo-audio`等のカスタムネイティブモジュールを使用しているため、**汎用のExpo Goアプリではこのコードを読み取って動作確認することはできません**(録音などの主要機能が動きません)。実機/エミュレータで動作確認するには、次節の「development build(dev client)」を先にインストールしておく必要があります。

---

## 実機/エミュレータでの動作確認 (development build)

development build(`expo-dev-client`を組み込んだ、このアプリ専用のネイティブアプリ)を一度端末にインストールしておけば、以降はネイティブ依存(使用するネイティブモジュールの追加・変更)がない限り、Metroを起動するだけでJS側の変更を都度確認できます。

### 方法A: Cloud Buildの成果物を使う(推奨・Android)

ローカルにAndroid SDKのフルセットアップが不要です。詳細な運用は`docs/operations/deploy-android.md`を参照してください。概要:

1. GitHubの`Actions`タブ → `Android Dev Client Build (Cloud Build)`ワークフローを`workflow_dispatch`(手動実行)で、対象の`feature/*`ブランチを指定して実行する
2. 実行完了後、実行結果画面(Summary)に出力される表の`ダウンロード`リンクからAPKをダウンロードする(リンクを開くには`repeatingrecorder-build`プロジェクトの閲覧権限を持つGoogleアカウントでのログインが必要。成果物は作成から14日で自動削除される)
3. 実機を`adb`で接続し、インストールする
   ```bash
   adb install <ダウンロードしたAPKのファイル名>.apk
   ```
   (PCでダウンロードした場合。スマホのブラウザから直接ダウンロード→タップしてインストールする方法もあります)
4. 下記「Metroに接続してデバッグする」に進む

### 方法B: ローカルでネイティブビルドする

Android Studio(Android SDK)、またはmacOS + Xcode(iOS)のフルセットアップが前提です。

```bash
cd mobile

# Android (エミュレータ起動済み、または実機をUSB接続した状態で実行)
npx expo run:android

# iOS (macOS + Xcodeが必要)
npx expo run:ios
```

`expo run:android` / `expo run:ios`は、内部で`npx expo prebuild`(ネイティブプロジェクト生成、`mobile/android/` / `mobile/ios/`を生成。これらはコミットしないので`mobile/.gitignore`で除外済み)を実行したうえで、対象のエミュレータ/実機にビルド・インストールまで行います。初回はネイティブビルドが走るため数分〜十数分かかります。

> ⚠️ **本プロジェクトはCLIサンドボックス環境で開発されており、実機/エミュレータでの実際の起動確認はまだ実施できていません**(`docs/design/architecture.md`にも同様の記載があります)。上記コマンドはExpoの標準的な手順に基づいていますが、本プロジェクト固有の設定(Config Plugin等)との組み合わせで問題が起きないかは、実機を持つ開発者による最初の動作確認が必要です。問題を見つけた場合は本書を更新してください。

### Metroに接続してデバッグする

development buildをインストールしたら、Metroを起動して接続します。

```bash
cd mobile
npm run dev:client   # 実体: expo start --dev-client
```

- 実機/エミュレータでアプリを起動すると自動的にMetroへ接続され、JSバンドルが配信されます
- 接続前(Metro未起動)の状態でアプリを起動すると、赤い画面(`Unable to load script`等)が表示されます。これは既知の挙動で、故障ではありません
- ソースコードを保存すると、Fast Refreshにより実機/エミュレータの表示に即座に反映されます

---

## デバッグ手順

- **ログの確認**: `console.log`等の出力は、`npm run dev` / `npm run dev:client`を実行しているターミナルに表示されます
- **Dev Menuを開く**: 実機を振る(シェイクジェスチャー)か、エミュレータでは`Cmd+M`(Android/macOS)・`Cmd+D`(iOSシミュレータ)。実機でシェイクが使えない場合は`adb shell input keyevent 82`(Android)でも開けます。Dev MenuからReload、リモートJSデバッグ等を選択できます
- **エラー発生時**: Metroのターミナルとアプリ画面(赤い画面/LogBox)の両方にスタックトレースが表示されます。まずどちらも確認してください
- **キャッシュが原因と思われる不可解な挙動**: Metroのキャッシュをクリアして再起動します
  ```bash
  npx expo start --clear
  ```
- **development buildを入れ替えたい・アプリが起動しない**: 一度アンインストールしてから最新のAPK/ビルドを入れ直してください(古いビルドが端末に残っていることが原因の場合があります)

---

## テスト・Lint・型チェック

`mobile/`ディレクトリで実行します。

```bash
cd mobile

npm test              # テスト (Vitest、単発実行)
npm run test:watch    # テスト (watchモード)
npm run test:coverage # テスト + カバレッジレポート (branches/functions/lines/statements すべて80%以上が必須)
npm run test:ui       # テスト (UIビューア)

npm run lint          # ESLint
npm run format        # Prettier (自動整形)

npm run typecheck     # 型チェック (tsc --noEmit)

npm run build          # ビルド (tsc -p tsconfig.json)
```

リポジトリのルートからも、`mobile/`向けのラッパースクリプトが実行できます(CIはこちらを使用):

```bash
npm run lint       # → npm run lint --prefix mobile
npm run typecheck  # → npm run typecheck --prefix mobile
npm test           # → npm test --prefix mobile
```

コミット前には、Husky(`.husky/pre-commit`)により変更されたTypeScriptファイルへの`eslint --fix` + `prettier --write`、および型チェックが自動実行されます。

---

## トラブルシューティング

| 事象 | 確認・対処 |
|------|-----------|
| development buildを起動すると赤い画面(`Unable to load script`等)になる | Metroに未接続の状態。`npm run dev:client`でMetroを起動し、実機/エミュレータと同じネットワークに接続されているか確認する。これは既知の挙動であり不具合ではない(`docs/operations/deploy-android.md`のトラブルシューティングにも同様の記載あり) |
| Expo Goでアプリを開くとクラッシュする、または録音機能が動かない | 本アプリは`expo-audio`等のカスタムネイティブモジュールを使用しており、Expo Goでは動作しない。development build(dev client)を実機/エミュレータにインストールして動作確認すること(上記「実機/エミュレータでの動作確認」参照) |
| `npx expo run:android`が`android.package`未設定でエラーになる | `mobile/app.json`の`expo.android.package`に逆ドメイン形式のパッケージ名が設定されているか確認する |
| Metroの起動後、ファイル変更を保存しても実機に反映されない(Fast Refreshが効かない) | Metroを一度停止し、`npx expo start --clear`でキャッシュをクリアして再起動する。それでも解決しない場合はdevelopment buildの再インストールを試す |
| `npm ci`が`package-lock.json`とpackage.jsonの不一致でエラーになる | 新しいパッケージを追加した際に`npm install`ではなく`npm ci`を使ってしまった等、`package-lock.json`が意図せず古い/不整合な状態になっている可能性がある。`docs/design/development-guidelines.md`の「`npm ci` vs `npm install`の使い分け」を参照し、React Native/Expo関連パッケージは`npx expo install`を使う |
| Git commit時にHuskyのpre-commitフックがエラーで止まる | エラーメッセージに従い、Lintエラー・型エラーを修正してから再度コミットする。フックをスキップする(`--no-verify`)運用は行わない |
| Android実機がMetroに接続できない(development build自体は起動する) | `adb devices`で端末が認識されているか確認する。USB接続の場合は`adb reverse tcp:8081 tcp:8081`でポートフォワーディングを試す。Wi-Fi接続の場合はPCと端末が同一ネットワーク上にあるか確認する |
| iOSでの動作確認方法がわからない | 本プロジェクトはiOS向けのCI/CDビルドが未整備。ローカルで`npx expo run:ios`(macOS + Xcode必須)を実行する以外の方法は現状ない(将来的な拡張は`docs/operations/deploy-android.md`のようなクラウドビルドの整備を検討) |
| `expo start`系のコマンド(`npm run dev` / `npm run dev:client`)を実行した後、`npm run typecheck`が`node_modules/expo/tsconfig.base.json`に関するエラーで急に失敗するようになった | Expo CLIは初回起動時などに`mobile/tsconfig.json`へ`"extends": "expo/tsconfig.base"`を自動追加することがあり、これが既存の`compilerOptions`(`module`等)と競合してエラーになる場合がある。`git diff mobile/tsconfig.json`で意図しない変更が入っていないか確認し、入っていれば`git checkout -- mobile/tsconfig.json`で元に戻す(本プロジェクトは`tsconfig.json`を手動管理しており、Expo CLIによる自動書き換えは想定していない) |

---

## 関連ドキュメント

- `docs/design/architecture.md` - 技術スタック・開発方式(Expo管理下、New Architecture等)の詳細
- `docs/design/development-guidelines.md` - コーディング規約、`npm ci`/`npm install`の使い分け等の詳細な開発ルール
- `docs/design/repository-structure.md` - ディレクトリ構造の定義(`mobile/android/` `mobile/ios/`がコミット対象外である理由等)
- `docs/operations/deploy-android.md` - Android development build / release buildをGoogle Cloud Build上で構築・運用する手順(本書の「実機/エミュレータでの動作確認 (方法A)」で参照)
