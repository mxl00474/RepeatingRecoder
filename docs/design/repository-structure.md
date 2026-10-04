# リポジトリ構造定義書 (Repository Structure Document)

> 対象PRD: `docs/design/product-requirements.md`
> 対象機能設計書: `docs/design/functional-design.md`
> 対象アーキテクチャ設計書: `docs/design/architecture.md`
> 対象開発ガイドライン: `docs/design/development-guidelines.md`
> 対象用語集: `docs/design/glossary.md`

## プロジェクト構造(リポジトリ全体)

リポジトリ全体の構造(`.claude/`、`docs/`、`.steering/` 等)は `CLAUDE.md` の「ディレクトリ構造」節で定義済み。本書はその中の `mobile/`(React Nativeアプリ)の内部構造を定義する。

```
RepeatingRecoder/
├── mobile/                     # React Native モバイルアプリ(MVPの実装本体)
│   ├── src/
│   │   ├── screens/            # 画面コンポーネント
│   │   ├── components/         # 再利用可能なUI部品
│   │   ├── controllers/        # 再生・録音の状態管理ロジック(サービスレイヤー)
│   │   ├── services/           # 波形生成など、UIに依存しない処理
│   │   ├── types/              # ドメイン型定義
│   │   └── App.tsx             # アプリのエントリーポイント
│   ├── app.json                 # Expo設定ファイル(アプリ名、権限、Config Plugin等)
│   ├── eas.json                 # EAS Build(クラウドビルド)のプロファイル設定
│   ├── plugins/                 # カスタムConfig Plugin(標準のConfig Pluginで足りない場合)
│   ├── patches/                 # サードパーティライブラリへのパッチ(patch-package。npm ci 後に自動適用。docs/operations/setup.md 参照)
│   ├── package.json
│   └── tsconfig.json
│   # ios/ / android/ はコミットしない(Expo管理下・Continuous Native Generation。
│   # 必要時に `npx expo prebuild` で自動生成。docs/design/architecture.md 参照)
├── backend/                    # Python FastAPI バックエンド(音響分析機能の解析API。Cloud Run で動作)
│   ├── main.py                 # uvicorn のエントリーポイント(`src/app.py` の create_app() を呼ぶ)
│   ├── src/                    # アプリケーションコード(詳細は「ディレクトリ詳細(`backend/`)」)
│   ├── tests/                  # pytest(src/ と同じ構成でミラー配置)
│   ├── pyproject.toml          # ruff / mypy / pytest の設定
│   ├── requirements.txt        # 本番用依存(`==` で固定)
│   ├── requirements-dev.txt    # 開発・テスト用依存
│   ├── Dockerfile
│   └── .dockerignore
├── docs/                       # 永続的ドキュメント(CLAUDE.md参照)
├── .steering/                  # 作業単位のドキュメント(CLAUDE.md参照)
└── .claude/                    # Claude Code設定(CLAUDE.md参照)
```

> `backend/` はコア機能(MVP)では使用しない。音響分析機能(PRD機能4・5、Issue #11)の解析APIとして Phase 1 で実装を開始する。現時点では `Dockerfile` / `.dockerignore` のみ存在する(Dockerfileは Phase 1 で本構成用に書き換える)。将来のP2(AI発音変換)も同じ `backend/` に追加する。

## ディレクトリ詳細(`mobile/src/`)

以降の各節で1ディレクトリずつ役割を説明する。全体像は以下の通り(各ファイルの詳細は各節を参照):

```
mobile/src/
├── screens/
│   ├── MainScreen.tsx
│   └── MainScreen.test.tsx
├── components/
│   ├── PracticePane.tsx
│   ├── PracticePane.test.tsx
│   ├── RecordingPane.tsx
│   ├── RecordingPane.test.tsx
│   ├── WaveformView.tsx
│   ├── WaveformView.test.tsx
│   ├── TransportControls.tsx
│   ├── TransportControls.test.tsx
│   ├── PlaybackRateControls.tsx
│   ├── PlaybackRateControls.test.tsx
│   ├── RecordButton.tsx
│   ├── RecordButton.test.tsx
│   ├── SpectrogramView.tsx             # 音響分析機能
│   ├── SpectrogramTiles.tsx            # 音響分析機能(タイル画像の生成・描画)
│   ├── SpectrogramOverlays.tsx         # 音響分析機能(周波数目盛り・解析状態の表示)
│   ├── DisplayModeToggle.tsx           # 音響分析機能
│   ├── SpectrogramOptions.tsx          # 音響分析機能 Phase 2(フォルマント ON/OFF・周波数軸の切替)
│   ├── FormantLines.tsx                # 音響分析機能 Phase 2(フォルマント線の Skia 描画)
│   └── FormantReadout.tsx              # 音響分析機能 Phase 2(現在値ラベル)
├── controllers/
│   ├── PracticePlaybackController.ts
│   ├── PracticePlaybackController.test.ts
│   ├── RecordingController.ts
│   ├── RecordingController.test.ts
│   └── AnalysisController.ts           # 音響分析機能
├── services/
│   ├── WaveformService.ts
│   ├── WaveformService.test.ts
│   ├── AnalysisApiClient.ts            # 音響分析機能
│   ├── AppSettingsStore.ts             # 音響分析機能(送信同意・表示設定の保存と解釈)
│   ├── ExpoSettingsFile.ts             # 音響分析機能(settings.json の読み書き。ネイティブへの薄いアダプタ)
│   ├── analysisConfig.ts               # 音響分析機能(SPECTROGRAM_RENDER_MODE、接続設定・リクエスト指定の生成)
│   ├── base64.ts                       # 音響分析機能(スペクトログラムのデコード。純粋関数)
│   ├── spectrogramColormap.ts          # 音響分析機能(turbo 配色への変換。純粋関数)
│   ├── spectrogramGeometry.ts          # 音響分析機能(タイル分割・表示窓・座標変換。純粋関数)
│   └── formantPath.ts                  # 音響分析機能 Phase 2(折れ線・現在値・ラベル配置。純粋関数)
├── hooks/
│   └── useSeekResponder.ts             # 音響分析機能で新設(WaveformView/SpectrogramView共通のシーク処理)
├── types/
│   ├── PracticeTrack.ts
│   ├── Recording.ts
│   ├── WaveformData.ts
│   ├── PlaybackState.ts
│   ├── RecordingState.ts
│   ├── AudioLoadError.ts
│   ├── PermissionDeniedError.ts
│   ├── TrackNotLoadedError.ts
│   ├── AudioAnalysis.ts                # 音響分析機能(SpectrogramData / FormantTrack を含む)
│   ├── AnalysisState.ts                # 音響分析機能(AnalysisTarget / AnalysisStatus / DisplayMode を含む)
│   └── AnalysisError.ts                # 音響分析機能
└── App.tsx
```

> 音響分析機能で追加するファイルにも、既存ファイルと同様にテストファイル(`*.test.ts(x)`)をコロケーションする(上の図では省略)。Vitest で Skia を扱うため、`src/test/mocks/react-native-skia.ts` を追加し `vitest.config.ts` でエイリアスする(`react-native-svg` のモックと同じ方式)。
>
> テスト専用のヘルパーは `src/test/` に置く(例: `src/test/mainScreenTestUtils.tsx` = MainScreen の統合テストで共通に使う偽の Audio Engine・デコーダー)。音響分析機能の統合テストは `screens/MainScreen.analysis.integration.test.tsx` に分けている。

### screens/

**役割**: 画面単位のコンポーネントを配置する。MVPでは `MainScreen` のみ

**配置ファイル**:
- `MainScreen.tsx`: `components/PracticePane` と `components/RecordingPane` を上下に配置し、`controllers/` の呼び出しと両ペイン間の調停(録音開始時の練習音声自動一時停止など)を行うルートコンポーネント
- `useAnalysisDisplay.ts`(音響分析機能): `MainScreen` 専用のフック。表示設定の復元・保存、送信同意の確認、スペクトログラム表示中のペインの解析を担う。`controllers/`(`AnalysisController`)を扱うため、汎用フックの `hooks/` ではなく画面と同じ `screens/` に置く

**命名規則**:
- PascalCase + `Screen` 接尾辞(例: `MainScreen.tsx`)

**依存関係**:
- 依存可能: `components/`, `controllers/`, `types/`
- 依存禁止: `services/` を直接呼び出さない(`services/` は `controllers/` 経由でのみ利用する)
- 例外: 表示設定の保存(`AppSettingsStore`)は、`App.tsx` から注入されたインスタンスを `useAnalysisDisplay` から呼ぶ(設定ファイルの読み書きのみで、状態遷移を持つコントローラーにする利点が小さいため)

**例**:
```
screens/
├── MainScreen.tsx
├── MainScreen.integration.test.tsx
├── MainScreen.analysis.integration.test.tsx
└── useAnalysisDisplay.ts
```

### components/

**役割**: 複数画面から再利用されうる、状態を持たない/薄いUI部品を配置する

**配置ファイル**:
- `PracticePane.tsx`: 練習音声側の波形+操作ボタンをまとめたペイン(機能設計書「MainScreenの責務」参照)。`WaveformView`と`TransportControls`/`PlaybackRateControls`を内包する
- `RecordingPane.tsx`: 録音側の波形+操作ボタンをまとめたペイン。`WaveformView`と`RecordButton`/`TransportControls`を内包する
- `WaveformView.tsx`: 波形データ(`WaveformData`)と再生位置を受け取り描画するプレゼンテーショナルコンポーネント。波形が空の場合の代替メッセージ表示にも対応
- `TransportControls.tsx`: 戻る/再生・一時停止/進むボタン群(練習音声・録音音声で共通利用)
- `PlaybackRateControls.tsx`: 「再生速度」ラベル付きの再生速度選択ボタン群(練習音声用)
- `RecordButton.tsx`: 録音開始/停止ボタン
- `SpectrogramView.tsx`(音響分析機能): スペクトログラム画像・周波数目盛り・フォルマント線・再生位置バーを Skia で描画するプレゼンテーショナルコンポーネント。ローディング・エラー(再試行)表示を含む。ファイルが大きくなりすぎないよう、タイル画像の生成・描画を `SpectrogramTiles.tsx`、画像に重ねる周波数目盛り・解析状態の表示を `SpectrogramOverlays.tsx` に分けている
- `DisplayModeToggle.tsx`(音響分析機能): 「波形 / スペクトログラム」と表示窓の長さの切替(ヘッダー行)
- `SpectrogramOptions.tsx`(音響分析機能 Phase 2): フォルマント ON/OFF・周波数軸(対数/線形)の切替。ヘッダー行に余裕がないため画像の左下に重ねる
- `FormantLines.tsx`(音響分析機能 Phase 2): F1/F2/F3 の線(白・黒縁)を Skia の `Path` で描く
- `FormantReadout.tsx`(音響分析機能 Phase 2): 現在位置の F1/F2/F3 の数値ラベル(右端、各線の高さ)

**命名規則**:
- PascalCase(例: `WaveformView.tsx`)

**依存関係**:
- 依存可能: `types/`。`PracticePane`/`RecordingPane`は同じ`components/`内の`WaveformView`/`TransportControls`/`PlaybackRateControls`/`RecordButton`に依存してよい(コンポーネントの合成)
- 依存禁止: `controllers/`, `services/`(コンポーネントはpropsで受け取ったデータ・コールバックのみを扱い、ロジックを持たない)
- 例外: 状態・I/Oを持たない描画用の純粋関数(`services/spectrogramColormap.ts`・`services/spectrogramGeometry.ts` 等、camelCase のユーティリティ)には依存してよい。ネットワーク・ファイル・ネイティブモジュールを扱う `services/`(`AnalysisApiClient`・`AppSettingsStore`・`WaveformService` 等)には依存しない

**例**:
```
components/
├── PracticePane.tsx
├── PracticePane.test.tsx
├── RecordingPane.tsx
├── RecordingPane.test.tsx
├── WaveformView.tsx
├── WaveformView.test.tsx
├── TransportControls.tsx
├── TransportControls.test.tsx
├── PlaybackRateControls.tsx
├── PlaybackRateControls.test.tsx
├── RecordButton.tsx
└── RecordButton.test.tsx
```

### controllers/

**役割**: 機能設計書で定義した `PracticePlaybackController` / `RecordingController` を配置する、アプリのコアロジック層(アーキテクチャ設計書の「コントローラー/サービスレイヤー」に対応)

**配置ファイル**:
- `PracticePlaybackController.ts`: 練習音声の読み込み・再生・シーク・速度変更
- `RecordingController.ts`: 録音の開始/停止・再生・破棄ルール
- `AnalysisController.ts`(音響分析機能): 練習音声・録音音声それぞれの解析状態・キャッシュ・キャンセル。他のコントローラーには依存しない

**命名規則**:
- PascalCase + `Controller` 接尾辞

**依存関係**:
- 依存可能: `services/`, `types/`, Audio Engine(ネイティブモジュールのラッパー)
- 依存禁止: `screens/`, `components/`(Reactコンポーネントを一切importしない。UIから独立してユニットテスト可能な状態を保つ)

**例**:
```
controllers/
├── PracticePlaybackController.ts
├── PracticePlaybackController.test.ts
├── RecordingController.ts
└── RecordingController.test.ts
```

### services/

**役割**: UIにもコントローラーの状態管理にも依存しない、純粋なロジック処理を配置する

**配置ファイル**:
- `WaveformService.ts`: 音声ファイルから波形データ(ダウンサンプリング・正規化)を生成する
- `AnalysisApiClient.ts`(音響分析機能): 解析APIの呼び出し・レスポンス検証・エラー変換
- `AppSettingsStore.ts`(音響分析機能): アプリ設定(音声送信への同意、ペインごとの表示モード、スペクトログラムの表示窓の長さ)の保存・取得(`expo-file-system`)
- `ExpoSettingsFile.ts`(音響分析機能): `settings.json` の読み書き(`ExpoAudioDecoder` と同様のネイティブへの薄いアダプタ。カバレッジ対象外)
- `analysisConfig.ts`(音響分析機能): 表示方式の定数 `SPECTROGRAM_RENDER_MODE` と、環境変数からの接続設定・表示方式に応じたリクエスト指定の生成
- `base64.ts` / `spectrogramColormap.ts` / `spectrogramGeometry.ts` / `formantPath.ts`(音響分析機能): 描画用データへの変換を行う純粋関数(camelCase。下記「命名規則」のユーティリティに該当)

**命名規則**:
- PascalCase + `Service` 接尾辞

**依存関係**:
- 依存可能: `types/`。`AnalysisApiClient` はネットワーク(`fetch`)へのアクセスを行ってよい。`WaveformService`は音声ファイルのデコード(Audio Engine相当のネイティブモジュール)とファイルシステムへの読み取りアクセスを行ってよい(機能設計書のシステム構成図で`WaveformService --> FS`と定義されている通り)
- 依存禁止: `controllers/`, `screens/`, `components/`

**例**:
```
services/
├── WaveformService.ts
└── WaveformService.test.ts
```

### types/

**役割**: 機能設計書で定義したドメイン型を配置する

**配置ファイル**:
- `PracticeTrack.ts`, `Recording.ts`, `WaveformData.ts`, `PlaybackState.ts`, `RecordingState.ts`
- カスタムエラークラス(`AudioLoadError.ts`, `PermissionDeniedError.ts`, `TrackNotLoadedError.ts`)もここに配置する(専用の`errors/`ディレクトリは設けず、エラー型もドメイン型の一種として扱う)

**命名規則**:
- PascalCase(型名とファイル名を一致させる)

**依存関係**:
- 依存可能: なし(他レイヤーへの依存を持たない、最下層のモジュール)
- 依存禁止: `controllers/`, `services/`, `components/`, `screens/`

**例**:
```
types/
├── PracticeTrack.ts
├── Recording.ts
├── WaveformData.ts
├── PlaybackState.ts
├── RecordingState.ts
├── AudioLoadError.ts
├── PermissionDeniedError.ts
└── TrackNotLoadedError.ts
```

### hooks/

**役割**: 複数のコンポーネントで共有するカスタムReact Hooks。音響分析機能で `WaveformView` と `SpectrogramView` のシーク処理(タッチ座標 → 再生位置の変換)を共通化するために新設する

**配置ファイル**:
- `useSeekResponder.ts`: 表示幅と `durationMs` から、タップ/ドラッグ位置を `positionMs` に変換して `onSeek` を呼ぶ

**命名規則**: `use`接頭辞のcamelCase

**依存関係**:
- 依存可能: `types/`、React
- 依存禁止: `controllers/`, `services/`, `screens/`(`components/` と同じくpropsとコールバックのみで動作する)

### plugins/(`mobile/` 直下、該当する場合)

**役割**: Expoの標準Config Plugin(`expo-audio`等が提供するもの)だけではネイティブ設定が不足する場合に追加する、カスタムConfig Pluginを配置する

**配置ファイル**: `withXxx.ts` 形式(Expo Config Pluginの慣習である`with`接頭辞 + 対象機能名)

**命名規則**: camelCase(`with`接頭辞)

**例**:
```
plugins/
└── withMicrophonePermissionMessage.ts   # マイク権限の説明文をネイティブ設定に注入する等
```

MVP開始時点でカスタムConfig Pluginが不要であれば、このディレクトリは作成しない(標準のConfig Pluginで十分な場合が多い)。

## ディレクトリ詳細(`backend/`)

音響分析機能の解析API。データベースを持たないステートレスなAPIで、`architecture.md`「バックエンドのレイヤー構成」の3層に対応する。

```
backend/
├── main.py
├── src/
│   ├── __init__.py
│   ├── config.py                 # pydantic-settings の Settings(APIキー・上限値)
│   ├── errors.py                 # アプリケーション例外(AppError と派生クラス。code のみを持ちHTTPに依存しない)
│   ├── app.py                    # create_app(): ルーター・例外ハンドラー・ミドルウェア・/health の登録
│   ├── api/
│   │   ├── __init__.py
│   │   ├── analysis_router.py    # POST /api/v1/analysis
│   │   ├── dependencies.py       # APIキー検証などの FastAPI 依存関係
│   │   └── error_handlers.py     # 例外 → HTTPエラーレスポンス(エラーコードとステータスの対応)
│   ├── models/
│   │   ├── __init__.py
│   │   └── analysis.py           # Pydantic レスポンスモデル(camelCase エイリアス)
│   └── services/
│       ├── __init__.py
│       ├── audio_decoder.py      # PyAV: デコード・16kHzモノラル化
│       ├── spectrogram_service.py
│       ├── formant_service.py    # Phase 2
│       └── analysis_service.py   # 処理の調停
├── scripts/                      # 開発・動作確認用ツール(本番イメージに含めない。変更しても自動デプロイは実行されない)
│   ├── README.md                 # 各スクリプトの使い方
│   └── view_spectrogram.py       # 解析APIのレスポンスJSON → スペクトログラムのPNG画像
└── tests/
    ├── conftest.py               # 合成音声フィクスチャ(音声バイナリはコミットしない)
    ├── api/
    │   └── test_analysis_router.py
    └── services/
        ├── test_audio_decoder.py
        ├── test_spectrogram_service.py
        ├── test_formant_service.py
        └── test_analysis_service.py
```

### src/api/

**役割**: HTTP入出力(multipart受信、サイズ上限、パラメーター検証)、APIキー検証、ドメイン例外 → HTTPエラーの変換
**命名規則**: `[リソース名]_router.py`
**依存関係**: 依存可能: `services/`, `models/`, `config.py`, `errors.py` / 依存禁止: なし(最上位)

### src/services/

**役割**: 音声のデコードと解析(`numpy.ndarray` を入出力とする計算処理)
**命名規則**: `[名前]_service.py`(処理の調停・解析)、デコーダーのような単機能モジュールは `[名前].py`
**依存関係**: 依存可能: `models/`, `config.py`, `errors.py`、PyAV / librosa / Parselmouth / 依存禁止: `api/`、FastAPI(HTTPに依存せず単体テスト可能に保つ)

### src/models/

**役割**: APIのレスポンスモデル(Pydantic)
**依存関係**: 依存可能: なし(Pydanticのみ) / 依存禁止: `api/`, `services/`

### tests/

`src/` と同じディレクトリ構成でミラー配置し、ファイル名は `test_[対象モジュール名].py` とする(Pythonの慣習に従い、TypeScriptのようなコロケーションは行わない)。

## テストファイルの配置

CLAUDE.mdの規約(TypeScriptテストはソースと同ディレクトリにコロケーション)に従い、`mobile/` でも `tests/` ディレクトリは設けず、各ソースファイルと同じディレクトリにテストファイルを配置する。

| テスト種別 | 配置先 | 命名規則 | 例 |
|-----------|--------|---------|-----|
| ユニットテスト | ソースファイルと同ディレクトリ | `[対象].test.ts(x)` | `WaveformService.test.ts` |
| 統合テスト(コンポーネント+コントローラー) | `screens/` 配下、対象画面と同ディレクトリ | `[画面名].integration.test.tsx` | `MainScreen.integration.test.tsx` |

E2Eテストは自動化ツールを導入しない方針(アーキテクチャ設計書「テスト戦略」参照)のため、専用ディレクトリは設けない。

## ファイル配置規則

| ファイル種別 | 配置先 | 命名規則 | 例 |
|------------|--------|---------|-----|
| 画面コンポーネント | `mobile/src/screens/` | `[画面名]Screen.tsx` | `MainScreen.tsx` |
| UI部品 | `mobile/src/components/` | `[部品名].tsx` | `WaveformView.tsx` |
| コントローラー | `mobile/src/controllers/` | `[名前]Controller.ts` | `RecordingController.ts` |
| サービス | `mobile/src/services/` | `[名前]Service.ts` | `WaveformService.ts` |
| ドメイン型定義 | `mobile/src/types/` | `[エンティティ名].ts` | `Recording.ts` |
| ユニット/統合テスト | 対象ファイルと同ディレクトリ | `[対象].test.ts(x)` | `MainScreen.test.tsx` |
| カスタムHooks | `mobile/src/hooks/` | `use[名前].ts` | `useSeekResponder.ts` |
| バックエンドAPIルーター | `backend/src/api/` | `[リソース名]_router.py` | `analysis_router.py` |
| バックエンドサービス | `backend/src/services/` | `[名前]_service.py` | `spectrogram_service.py` |
| バックエンドのテスト | `backend/tests/`(`src/` をミラー) | `test_[対象].py` | `tests/services/test_spectrogram_service.py` |

## 命名規則

### ディレクトリ名
- レイヤーディレクトリは複数形・小文字(例: `screens/`, `components/`, `controllers/`, `services/`, `types/`)

### ファイル名
- コンポーネント・コントローラー・サービス・型定義ファイル: PascalCase(React Native/TypeScriptの一般的な慣習に合わせる)
- 純粋関数のユーティリティ(将来追加する場合): camelCase(例: `formatDuration.ts`)。配置先は `mobile/src/services/` 直下とする(独立した`utils/`ディレクトリは、ファイル数が増えて分離が必要になった時点で切り出す)
- カスタムReact Hooks・Context(将来追加する場合): `use`接頭辞のcamelCase(例: `usePlaybackState.ts`)。配置先は `mobile/src/hooks/` を新設する

### テストファイル名
- パターン: `[テスト対象ファイル名].test.ts(x)`
- 例: `WaveformService.ts` → `WaveformService.test.ts`

## 依存関係のルール

### レイヤー間の依存

```
screens/
    ↓ (OK)
components/ , controllers/
    ↓ (OK, controllers/servicesのみ)
services/
    ↓ (OK)
Audio Engine(ネイティブモジュール) / ファイルシステム
    ↓
types/ (全レイヤーから参照可能。他レイヤーへは依存しない)
```

`controllers/`・`services/`はいずれもAudio Engine(ネイティブの音声再生・録音・デコードモジュール)およびファイルシステムへ依存してよい(`architecture.md`の「コントローラー/サービスレイヤー」定義、機能設計書のシステム構成図に対応)。

**禁止される依存**:
- `types/` → 他のいずれのレイヤーへの依存(❌)
- `services/` → `controllers/` または `screens/`/`components/`(❌)
- `controllers/` → `screens/` または `components/`(❌、Reactコンポーネントに依存しない)
- `components/` → `controllers/` または `services/`(❌、propsとコールバックのみで動作する。描画用の純粋関数のみ例外。「components/」節参照)

### 循環依存の禁止

`PracticePlaybackController` と `RecordingController` は互いを直接参照せず、両者の連携(録音開始時に練習音声を一時停止する等)は `screens/MainScreen.tsx` が調停する(機能設計書のユースケース2参照)。これにより2つのコントローラー間の循環依存を構造的に回避する。

## スケーリング戦略

### 機能追加時の配置方針

1. **P1(録音保存機能)**: `controllers/RecordingController.ts` に保存オプションを追加する形で拡張し、保存された録音の一覧管理が必要になった時点で `controllers/recording/` のようなサブディレクトリ化を検討する
2. **音響分析 Phase 3(発音診断)**: `backend/src/services/` に診断ロジック(例: `pronunciation_diagnosis_service.py`)を追加し、`analysis_router.py` のレスポンスに診断結果を追加するか、新しいルーターを追加する
3. **P2(AI発音変換)**: サーバーサイド処理が必要になった場合、`backend/` 配下に変換ロジック本体(`PronunciationConversionService`)を新設し、`mobile/src/services/` にはそれを呼び出すAPIクライアント層として `PronunciationConversionClient.ts` を追加する(モバイル側とバックエンド側で同名クラスにならないよう命名を分ける。development-guidelines.mdのPythonコード例`PronunciationConversionService`はバックエンド側を指す)

### ファイルサイズの管理

CLAUDE.md基準(関数50行以内推奨/ファイル300行以下推奨)に従う。`controllers/` のファイルが300行を超えそうな場合、状態管理ロジックとAudio Engine呼び出しラッパーを分離することを検討する(例: `RecordingController.ts` + `AudioRecorderGateway.ts`)。

## 除外設定

`.gitignore` / `.prettierignore` はリポジトリ直下のものに加え、`mobile/` 配下では以下も除外する:

- `mobile/node_modules/`
- `mobile/ios/`, `mobile/android/`(Expo管理下のためコミットしない。`npx expo prebuild` で自動生成される)
- `mobile/.expo/`(Expo CLIのローカルキャッシュ)
- `mobile/coverage/`(Vitestカバレッジレポート)

`backend/` 配下では以下を除外する:

- `backend/.venv/`、`__pycache__/`、`.pytest_cache/`、`.mypy_cache/`、`.ruff_cache/`、`.coverage`、`htmlcov/`
- 音声ファイル(`*.wav`, `*.m4a`, `*.mp3`)はテストデータとしてもコミットしない(テスト時に合成する)
