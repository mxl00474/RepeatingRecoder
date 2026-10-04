# ローカル環境構築・デバッグ手順書

> 本書は、モバイルアプリ(`mobile/`)と音響分析API(`backend/`)をローカル環境(自分のPC)でビルド・実行・デバッグするための手順をまとめたものです。
> Androidのネイティブビルドを**クラウド(Google Cloud Build)で構築するためのインフラ手順**は
> `docs/operations/deploy-android.md` を、音響分析APIの**Cloud Runへのデプロイ手順**は
> `docs/operations/deploy-cloud-run.md` を参照してください。本書はそちらとは役割が異なり、
> 「開発者が自分のマシンで今日から開発を始める」ためのドキュメントです。

## 概要

| 項目 | 内容 |
|------|------|
| 対象 | モバイルアプリ(`mobile/`、React Native + Expo管理下)、音響分析API(`backend/`、Python + FastAPI。音響分析機能のスペクトログラム表示で使用) |
| 対象外 | Cloud Run・GCPリソースの構築とデプロイ(`docs/operations/deploy-cloud-run.md`を参照) |
| 前提知識 | `docs/design/architecture.md`(技術スタック・開発方式)、`docs/design/repository-structure.md`(ディレクトリ構造) |

> 📌 コア機能(練習音声の再生・録音・比較再生・波形表示)はバックエンドを使いません。音響分析機能(スペクトログラム表示)を開発・確認しない場合は、「バックエンド(音響分析API)のセットアップ」の節は省略できます。解析APIの接続設定が未設定のアプリは、音響分析機能の切替ボタンを表示せずに動作します。

---

## 前提条件

以下のツールをローカル環境にインストールしてください。

| ツール | バージョン | 確認コマンド | 用途 |
|--------|-----------|-------------|------|
| Node.js | v24系(LTS) | `node --version` | TypeScript/React Nativeのビルドツールチェーン(Metro等)の実行に必要。CIも`node-version: '24'`で実行している(`.github/workflows/mobile-ci.yml`) |
| npm | Node.js同梱のもの | `npm --version` | パッケージ管理 |
| Git | 任意の比較的新しいバージョン | `git --version` | リポジトリのクローン・ブランチ管理 |
| Watchman(推奨、macOS/Linux) | 任意 | `watchman --version` | Metroのファイル監視を高速化する(未インストールでも動作するが、大規模プロジェクトでは推奨) |
| Python(バックエンドを扱う場合) | 3.12系 | `python3.12 --version` | 音響分析API(`backend/`)の実行・テスト。CIも`python-version: '3.12'`で実行している(`.github/workflows/backend-ci.yml`)。Dockerイメージも`python:3.12-slim` |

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
- `npm ci`の最後に`patch-package`が実行され、`Applying patches...`の後に各パッチの適用結果が表示されます(次項「サードパーティライブラリへのパッチ」)
- `git pull`等で`mobile/package.json` / `mobile/package-lock.json` / `mobile/patches/`に変更が入ったときは、`npm ci`を再実行してください。`node_modules`は自動では更新されません
- バックエンドのセットアップは次節「バックエンド(音響分析API)のセットアップ」を参照してください

### サードパーティライブラリへのパッチ

Expo SDK が指定するバージョンのライブラリに不具合があり、修正版に上げられないものは、`patch-package`で上流の修正を当てています。パッチは`mobile/patches/`にあり、`npm ci`の後(`postinstall`)に自動で適用されます。ローカル・CI(`mobile-ci.yml`)・Cloud Build(`npm ci`ステップ)のいずれでも同じように適用されます。

| パッチ | 対象 | 内容 | 削除できる条件 |
|-------|------|------|--------------|
| `@shopify+react-native-skia+2.6.2.patch` | `@shopify/react-native-skia` 2.6.2(Expo SDK 57 の指定バージョン) | 動画読み込み用のモジュール(`useVideoLoading`)が、読み込まれた時点で`react-native-reanimated`を呼び出していた。本アプリは Reanimated を使わない(Skia では任意の依存)ため、`import ... from '@shopify/react-native-skia'`だけで起動時に`react-native-reanimated is not installed!`で落ちていた。呼び出しを動画を実際に読み込むときまで遅らせる(上流の 2.10 系と同じ修正) | Expo SDK の更新で Skia が 2.10 以降になったとき |

- パッチはJSのみの変更なので、適用・削除にdevelopment buildの作り直しは不要です(Metroを`--clear`付きで再起動するだけで反映されます)
- ライブラリのバージョンを上げたら、パッチを必ず見直してください。パッチファイル名のバージョンと合わないと`npm ci`の最後に警告(`patch file version mismatch`)が出ます。修正箇所のコードが変わっている場合は適用自体が失敗し、`npm ci`がエラーになります。上げた先で修正済みならパッチファイルを削除し、未修正ならパッチを作り直します:

```bash
cd mobile
# node_modules/<パッケージ>/ 配下のファイルを直接修正した後に実行する
npx patch-package @shopify/react-native-skia
```

パッチを当てるときのルールは`docs/design/development-guidelines.md`「サードパーティライブラリへのパッチ」を参照してください。

---

## バックエンド(音響分析API)のセットアップ

`backend/`は、録音音声を受け取ってスペクトログラムを返すステートレスなAPI(FastAPI、データベースなし)です。本番はCloud Run上で動作しますが、ローカルでも同じコードをuvicornで起動できます。API仕様は`docs/design/functional-design.md`「API設計」を参照してください。

### 1. 仮想環境の作成と依存関係のインストール

```bash
cd backend

# 仮想環境を作成して有効化 (.venv/ は backend/.gitignore で除外済み)
python3.12 -m venv .venv
source .venv/bin/activate        # Windows (PowerShell) の場合: .venv\Scripts\Activate.ps1

# 本番用 + 開発・テスト用の依存関係をインストール
pip install --upgrade pip
pip install -r requirements.txt -r requirements-dev.txt
```

- `requirements.txt`は本番用(FastAPI・librosa・PyAV等)、`requirements-dev.txt`は開発・テスト用(pytest・ruff・mypy等)です。どちらも`==`でバージョンを固定しています
- 音声のデコードに使うPyAV(`av`)のwheelにはFFmpegが同梱されているため、**FFmpegを別途インストールする必要はありません**
- 以降の`backend/`での作業は、仮想環境を有効化した状態(`source .venv/bin/activate`)で行ってください

### 2. APIキーの設定

解析APIは`X-API-Key`ヘッダーによるAPIキー認証を行います。キーは環境変数`ANALYSIS_API_KEY`から読み込まれ、**未設定の場合は起動時にエラーになります**(`backend/src/config.py`)。ローカルでは任意の文字列でかまいません。

起動のたびにコマンドで指定するか、`backend/.env`に記載します(`backend/.gitignore`で除外済み。コミットしない)。

```bash
# backend/.env (uvicorn を backend/ で起動したときに読み込まれる)
ANALYSIS_API_KEY=local-key
```

その他の設定(すべて省略可、接頭辞`ANALYSIS_`):

| 環境変数 | 既定値 | 内容 |
|---------|-------|------|
| `ANALYSIS_API_KEY` | (必須) | APIキー |
| `ANALYSIS_MAX_UPLOAD_BYTES` | `20971520`(20MB) | アップロードできる音声ファイルの最大サイズ |
| `ANALYSIS_MAX_DURATION_SECONDS` | `120.0` | 解析できる音声の最大長(秒) |
| `ANALYSIS_MIN_DURATION_SECONDS` | `0.1` | 解析できる音声の最小長(秒) |

> ⚠️ ローカル用のキーに、Cloud Run(Secret Manager)の本番・dev環境のAPIキーを流用しないでください。

### 3. APIの起動

```bash
cd backend
source .venv/bin/activate

# backend/.env を作成していない場合は先頭に ANALYSIS_API_KEY=local-key を付ける
ANALYSIS_API_KEY=local-key uvicorn main:app --reload --host 0.0.0.0 --port 8080
```

- `--reload`: ソースコードを保存すると自動で再起動します
- `--host 0.0.0.0`: 同じネットワーク上の実機から接続するために必要です(PC上でのみ確認する場合は省略可)
- 起動時に解析処理のウォームアップを1回実行するため、`Application startup complete.`が表示されるまで数秒かかります
- 自動生成のAPIドキュメント(Swagger UI)を`http://localhost:8080/docs`で確認できます

### 4. 動作確認

```bash
# ヘルスチェック → {"status":"ok"}
curl http://localhost:8080/health

# 解析 → スペクトログラムを含むJSON (HTTP 200)
curl -sS --compressed -o /tmp/result.json -w "HTTP %{http_code}\n" \
  -H "X-API-Key: local-key" \
  -F "file=@voice.m4a;type=audio/mp4" \
  http://localhost:8080/api/v1/analysis
```

- `voice.m4a`は手元の音声ファイル(アプリで録音したもの等)に置き換えてください。`-F`の値は必ず`@`で始めます
- `X-API-Key`を付けない、または値が誤っている場合は`401 UNAUTHORIZED`が返ります
- レスポンスのスペクトログラムを画像で確認したい場合は、`backend/scripts/view_spectrogram.py`を使います(使い方は`backend/scripts/README.md`)

### 5. モバイルアプリからローカルのAPIに接続する

モバイルアプリは、ビルド時の環境変数で解析APIの接続先を決めます。`mobile/.env.local`を作成して以下を記載してください(`.gitignore`で除外済み。コミットしない)。

```bash
# mobile/.env.local
EXPO_PUBLIC_ANALYSIS_API_URL=http://<PCのLAN IP>:8080   # 末尾の / なし
EXPO_PUBLIC_ANALYSIS_API_KEY=local-key                   # backend の ANALYSIS_API_KEY と同じ値
```

- URL・キーの**どちらかが未設定の場合、音響分析機能は無効になり、切替ボタンが表示されません**(`mobile/src/services/analysisConfig.ts`)
- `.env.local`を作成・変更したら、Metro(`npm run dev:client`)を再起動してください。`EXPO_PUBLIC_*`はバンドル時に埋め込まれるため、再起動しないと反映されません。反映されない場合は`npx expo start --dev-client --clear`でキャッシュもクリアします
- 実機から接続する場合、`localhost`は端末自身を指すため使えません。PCのLAN IP(macOS: `ipconfig getifaddr en0`、Linux: `hostname -I`、Windows: `ipconfig`)を指定し、PCと端末を同じネットワークに接続してください
- Androidエミュレータからは`http://10.0.2.2:8080`でPCの`localhost`に接続できます。USB接続の実機では`adb reverse tcp:8080 tcp:8080`を実行すると`http://localhost:8080`で接続できます
- Cloud Run上のdev環境のAPIに接続する場合は、URL・キーを`docs/operations/deploy-cloud-run.md`「モバイルアプリへの設定」の値にしてください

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

### モバイルアプリ(`mobile/`)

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

### バックエンド(`backend/`)

`backend/`ディレクトリで、仮想環境を有効化した状態で実行します。CI(`.github/workflows/backend-ci.yml`)と同じコマンドです。

```bash
cd backend
source .venv/bin/activate

python -m ruff check src main.py           # Lint
python -m ruff check --fix src main.py     # Lint (自動修正)
python -m ruff format src main.py          # フォーマット
python -m ruff format --check src main.py  # フォーマットチェック (書き換えなし)

mypy src main.py                           # 型チェック (strict)

pytest                                     # テスト
pytest --cov=src --cov-report=term-missing # テスト + カバレッジレポート
pytest --cov=src --cov-fail-under=80       # カバレッジ80%未満で失敗 (CIと同じ)
```

- テストで使う音声はテスト内で合成するため、音声ファイルの準備は不要です(音声ファイルは`backend/.gitignore`でコミット対象外)
- テストは設定を明示的に渡すため、`ANALYSIS_API_KEY`が未設定でも実行できます

> ⚠️ **HuskyはPythonファイルをチェックしません。** `backend/`のPythonファイルを変更した場合は、コミット前に必ず手動で`ruff format`と`ruff check`を実行してください(`CLAUDE.md`参照)。フォーマット違反のままコミットするとBackend CIが失敗します。

---

## トラブルシューティング

| 事象 | 確認・対処 |
|------|-----------|
| development buildを起動すると赤い画面(`Unable to load script`等)になる | Metroに未接続の状態。`npm run dev:client`でMetroを起動し、実機/エミュレータと同じネットワークに接続されているか確認する。これは既知の挙動であり不具合ではない(`docs/operations/deploy-android.md`のトラブルシューティングにも同様の記載あり) |
| Expo Goでアプリを開くとクラッシュする、または録音機能が動かない | 本アプリは`expo-audio`等のカスタムネイティブモジュールを使用しており、Expo Goでは動作しない。development build(dev client)を実機/エミュレータにインストールして動作確認すること(上記「実機/エミュレータでの動作確認」参照) |
| `npx expo run:android`が`android.package`未設定でエラーになる | `mobile/app.json`の`expo.android.package`に逆ドメイン形式のパッケージ名が設定されているか確認する |
| Metroの起動後、ファイル変更を保存しても実機に反映されない(Fast Refreshが効かない) | Metroを一度停止し、`npx expo start --clear`でキャッシュをクリアして再起動する。それでも解決しない場合はdevelopment buildの再インストールを試す |
| Metroのバンドルが`Unable to resolve "<パッケージ名>" from "src/..."`で失敗する | `mobile/node_modules`が古く、`package.json`に追加されたパッケージが入っていない。`git pull`後に`npm ci`を実行していない場合に起きる。`cd mobile && npm ci`の後、`npx expo start --dev-client --clear`で再起動する(development buildの作り直しでは解決しない) |
| アプリ起動時に赤い画面で`react-native-reanimated is not installed!`と表示される | Skia へのパッチ(「サードパーティライブラリへのパッチ」)が当たっていない。`cd mobile && npm ci`を実行し、出力の`Applying patches...`の後に`@shopify/react-native-skia@2.6.2 ✔`が出ることを確認してから、`npx expo start --dev-client --clear`で再起動する |
| `npm ci`の最後に`patch-package`がエラー(`Failed to apply patch`)や警告(`patch file version mismatch`)を出す | パッチ対象のライブラリのバージョンが変わった。「サードパーティライブラリへのパッチ」の手順で、パッチを削除するか作り直す |
| `npm ci`が`package-lock.json`とpackage.jsonの不一致でエラーになる | 新しいパッケージを追加した際に`npm install`ではなく`npm ci`を使ってしまった等、`package-lock.json`が意図せず古い/不整合な状態になっている可能性がある。`docs/design/development-guidelines.md`の「`npm ci` vs `npm install`の使い分け」を参照し、React Native/Expo関連パッケージは`npx expo install`を使う |
| Git commit時にHuskyのpre-commitフックがエラーで止まる | エラーメッセージに従い、Lintエラー・型エラーを修正してから再度コミットする。フックをスキップする(`--no-verify`)運用は行わない |
| Android実機がMetroに接続できない(development build自体は起動する) | `adb devices`で端末が認識されているか確認する。USB接続の場合は`adb reverse tcp:8081 tcp:8081`でポートフォワーディングを試す。Wi-Fi接続の場合はPCと端末が同一ネットワーク上にあるか確認する |
| `uvicorn`起動時に`ValidationError`(`api_key` / `Field required`)で終了する | `ANALYSIS_API_KEY`が未設定。起動コマンドの先頭に`ANALYSIS_API_KEY=local-key`を付けるか、`backend/.env`に記載する。`.env`は**カレントディレクトリ**から読み込まれるため、`backend/`で起動しているかも確認する |
| `uvicorn: command not found` / `ModuleNotFoundError: No module named 'fastapi'`等 | 仮想環境が有効化されていない。`cd backend && source .venv/bin/activate`を実行する。`ModuleNotFoundError: No module named 'src'`の場合は`backend/`以外のディレクトリで起動している |
| `pip install`がPythonのバージョンに関するエラーで失敗する | Python 3.12以外で仮想環境を作成している可能性がある。`python --version`を確認し、`.venv`を削除して`python3.12 -m venv .venv`で作り直す |
| `[Errno 48/98] address already in use`で起動できない | ポート8080が使用中。前回起動したuvicornを停止するか、`--port 8081`等の別ポートで起動する(`mobile/.env.local`のURLも合わせる) |
| アプリに音響分析機能の切替ボタンが表示されない | `mobile/.env.local`の`EXPO_PUBLIC_ANALYSIS_API_URL` / `EXPO_PUBLIC_ANALYSIS_API_KEY`のどちらかが未設定、またはMetroを再起動していない。設定後に`npx expo start --dev-client --clear`で再起動する |
| アプリで「解析サーバーに接続できませんでした」と表示される | URLに`localhost`を指定していないか(実機では端末自身を指す)、PCと端末が同じネットワークにあるか、`--host 0.0.0.0`で起動しているか、PCのファイアウォールがポート8080を遮断していないかを確認する。まず端末のブラウザで`http://<PCのLAN IP>:8080/health`を開けるか試すと切り分けやすい |
| 解析が`401 UNAUTHORIZED`になる | `mobile/.env.local`の`EXPO_PUBLIC_ANALYSIS_API_KEY`と、backendの`ANALYSIS_API_KEY`が一致していない |
| iOSでの動作確認方法がわからない | 本プロジェクトはiOS向けのCI/CDビルドが未整備。ローカルで`npx expo run:ios`(macOS + Xcode必須)を実行する以外の方法は現状ない(将来的な拡張は`docs/operations/deploy-android.md`のようなクラウドビルドの整備を検討) |
| `expo start`系のコマンド(`npm run dev` / `npm run dev:client`)を実行した後、`npm run typecheck`が`node_modules/expo/tsconfig.base.json`に関するエラーで急に失敗するようになった | Expo CLIは初回起動時などに`mobile/tsconfig.json`へ`"extends": "expo/tsconfig.base"`を自動追加することがあり、これが既存の`compilerOptions`(`module`等)と競合してエラーになる場合がある。`git diff mobile/tsconfig.json`で意図しない変更が入っていないか確認し、入っていれば`git checkout -- mobile/tsconfig.json`で元に戻す(本プロジェクトは`tsconfig.json`を手動管理しており、Expo CLIによる自動書き換えは想定していない) |

---

## 関連ドキュメント

- `docs/design/architecture.md` - 技術スタック・開発方式(Expo管理下、New Architecture等)の詳細
- `docs/design/development-guidelines.md` - コーディング規約、`npm ci`/`npm install`の使い分け等の詳細な開発ルール
- `docs/design/repository-structure.md` - ディレクトリ構造の定義(`mobile/android/` `mobile/ios/`がコミット対象外である理由等)
- `docs/operations/deploy-android.md` - Android development build / release buildをGoogle Cloud Build上で構築・運用する手順(本書の「実機/エミュレータでの動作確認 (方法A)」で参照)
- `docs/operations/deploy-cloud-run.md` - 音響分析API(`backend/`)をCloud Runにデプロイ・運用する手順、モバイルアプリへの接続設定
- `docs/design/functional-design.md` - 解析APIの仕様(「API設計」)
- `backend/scripts/README.md` - 解析APIのレスポンスからスペクトログラム画像を作る動作確認ツール
