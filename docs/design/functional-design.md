# 機能設計書 (Functional Design Document)

> 対象PRD: `docs/design/product-requirements.md`
> 対象プロダクト: Repeating Recorder (MVP)

## システム構成図

MVPのコア機能(練習音声の再生・録音・比較再生・波形表示)はネットワーク通信を行わず、React Nativeアプリ単体(端末内処理)で完結する。

音響分析機能(スペクトログラム・フォルマント表示、PRD機能4・5、Issue #11)のみ、音声解析をバックエンド(FastAPI on Cloud Run)で行う。構成は後述の「音響分析機能のシステム構成」を参照。

```mermaid
graph TB
    User[ユーザー]
    UI[UIレイヤー<br/>MainScreen]
    PlaybackCtrl[PracticePlaybackController]
    RecordCtrl[RecordingController]
    WaveformSvc[WaveformService]
    AudioEngine[Audio Engine<br/>react-native-audio系ライブラリ]
    FS[端末ファイルシステム]

    User --> UI
    UI --> PlaybackCtrl
    UI --> RecordCtrl
    PlaybackCtrl --> AudioEngine
    RecordCtrl --> AudioEngine
    PlaybackCtrl --> WaveformSvc
    RecordCtrl --> WaveformSvc
    AudioEngine --> FS
    WaveformSvc --> FS
```

## 技術スタック

| 分類 | 技術 | 選定理由 |
|------|------|----------|
| 言語 | TypeScript (~5.3) | プロジェクト標準。型安全性により音声状態管理のバグを防止 |
| フレームワーク | React Native | PRDでiOS/Android両対応が必須のため。単一コードベースで両OS展開 |
| 状態管理 | React Hooks (useState/useReducer) + Context | MVPの状態は「再生系」「録音系」の2系統のみで、外部ライブラリ導入は過剰と判断 |
| 音声再生・録音 | expo-audio(暫定推奨。代替候補: react-native-nitro-sound) | 再生速度変更・シーク・録音・波形用メータリングを単一のExpo公式パッケージで扱える。詳細な選定理由・調査結果は `docs/design/architecture.md` の「音声再生・録音ライブラリの選定調査」を参照 |
| 波形描画 | react-native-svg + 独自WaveformService | 音声データから振幅を間引いて描画することで、長尺音声でも軽量に表示可能 |
| データ永続化 | 端末ローカルファイルシステムのみ(MVP) | バックエンド不要方針(PRD)。録音は使い捨てのため一時ファイルとして扱う |
| テスト | Vitest + React Native Testing Library | プロジェクト標準のテストスタック |
| スペクトログラム描画 | @shopify/react-native-skia | 解析結果(uint8行列)をRGBA画像として一括描画し、フォルマント線を重畳できる。詳細は `architecture.md` 参照 |
| 音声解析(バックエンド) | Python + FastAPI + librosa(STFT) + Parselmouth(フォルマント) + PyAV(デコード) | 音響分析機能のみで使用。Google Cloud Run 上で動作 |

> コア機能はバックエンド不要(PRD参照)。音響分析機能のみ Python(FastAPI) + Google Cloud Run のバックエンドを使う。

## データモデル定義

### エンティティ: PracticeTrack(練習用音声)

```typescript
interface PracticeTrack {
  id: string;               // UUID v4
  fileUri: string;          // 端末内の音声ファイルURI
  durationMs: number;       // 音声の総再生時間(ミリ秒)
  waveform: WaveformData;   // 表示用に間引き済みの波形データ
  loadedAt: Date;           // 読み込み日時
}
```

**制約**:
- `fileUri` は端末内に実在するファイルを指す(存在しない場合はロードエラー)
- 対応フォーマットはMP3 / WAV / M4A(PRD要件)

### エンティティ: Recording(録音)

```typescript
interface Recording {
  id: string;                // UUID v4(録音のたびに再生成)
  fileUri: string;           // 一時保存された録音ファイルのURI
  durationMs: number;        // 録音時間(ミリ秒)
  waveform: WaveformData;    // 表示用に間引き済みの波形データ
  recordedAt: Date;          // 録音日時
}
```

**制約**:
- MVPでは1つの `Recording` のみを保持する(次の録音開始時に前の `fileUri` を破棄・削除する使い捨て仕様)
- アプリ終了時に一時ファイルは削除してよい(永続化しない)

### エンティティ: WaveformData(波形表示用データ)

```typescript
interface WaveformData {
  peaks: number[];   // 0.0〜1.0に正規化した振幅値の配列(表示解像度に応じて間引き済み)
  sampleCount: number; // peaksの要素数(=画面上の波形バーの本数)
}
```

### エンティティ: PlaybackState(練習音声の再生状態、`PracticePlaybackController` 専用)

```typescript
type PlaybackStatus = 'idle' | 'playing' | 'paused' | 'stopped';

interface PlaybackState {
  status: PlaybackStatus;
  positionMs: number;     // 現在の再生位置
  durationMs: number;     // 対象音声の総時間
  playbackRate: 0.5 | 0.75 | 1.0 | 1.25;
}
```

### エンティティ: RecordingState(録音・録音再生の状態、`RecordingController` 専用)

録音中は再生とは異なる状態(`recording`)を持つため、`PlaybackState` とは別の型として定義する。

```typescript
type RecordingStatus = 'idle' | 'recording' | 'playing' | 'paused';

interface RecordingState {
  status: RecordingStatus;
  positionMs: number;     // 録音済み音声の再生位置(録音中は常に0)
  durationMs: number;     // 録音時間(録音中は経過時間としてリアルタイム更新、録音後は確定値)
}
```

「画面遷移図」節の状態名との対応: `Recording` = `status: 'recording'`、`RecordingPlayback` = `status: 'playing'`。

### エンティティ: AudioAnalysis(音響分析結果、音響分析機能)

解析APIのレスポンスを端末側で変換したもの。メモリ上のみに保持し、永続化しない。

```typescript
interface AudioAnalysis {
  durationMs: number;
  spectrogram: SpectrogramData;
  formants: FormantTrack | null; // Phase 1 では null
}

/** 表示用に間引き・量子化済みのスペクトログラム。 */
interface SpectrogramData {
  timeFrames: number;      // 時間方向の列数(10ms間隔。60秒で約6,000)
  freqBins: number;        // 周波数方向の行数(128)
  frequencyScale: 'log' | 'linear'; // 周波数軸(既定 log)
  minFrequencyHz: number;  // 下端の周波数(log: 100Hz、linear: 0Hz)
  maxFrequencyHz: number;  // 上端の周波数(log: 8000Hz、linear: 5000Hz)
  frameDurationMs: number; // 1列あたりの時間(10ms)
  dbFloor: number;         // 値0に対応するdB(-80)
  values: Uint8Array;      // freqBins行×timeFrames列、行0=最高周波数。0〜255
}

/** F1/F2/F3 の時系列(Phase 2)。`i` 番目の時刻は startMs + i * timeStepMs。 */
interface FormantTrack {
  timeStepMs: number;        // 10
  startMs: number;           // 先頭フレームの時刻
  f1: (number | null)[];     // Hz。無声・無音区間は null
  f2: (number | null)[];
  f3: (number | null)[];
}
```

**制約**:
- `values.length === freqBins * timeFrames`(APIクライアントで検証し、不一致はエラー)
- `FormantTrack` の `f1`/`f2`/`f3` は同じ長さ(APIクライアントで検証し、不一致・数値と null 以外の値はエラー)
- `AudioAnalysis.formants` は、フォルマントを含まないレスポンス(古いAPI)では `null`。その場合もスペクトログラムは表示する

### エンティティ: AnalysisState(音響分析の状態、`AnalysisController` 専用)

```typescript
type AnalysisTarget = 'practice' | 'recording';
type AnalysisStatus = 'idle' | 'loading' | 'ready' | 'error';
type DisplayMode = 'waveform' | 'spectrogram'; // ペインごとの表示モード(MainScreenが保持し、AppSettingsStoreで永続化)

interface AnalysisState {
  status: AnalysisStatus;
  analysis: AudioAnalysis | null; // status === 'ready' のときのみ非null
  error: AnalysisError | null;    // status === 'error' のときのみ非null
}
```

### ER図

MVPはリレーショナルなデータストアを持たないが、画面上で扱うエンティティの関係は以下の通り。

```mermaid
erDiagram
    MAIN_SCREEN ||--o| PRACTICE_TRACK : displays
    MAIN_SCREEN ||--o| RECORDING : displays
    PRACTICE_TRACK ||--|| WAVEFORM_DATA : has
    RECORDING ||--|| WAVEFORM_DATA : has
    PRACTICE_TRACK ||--o| AUDIO_ANALYSIS : "analyzed as (on demand)"
    RECORDING ||--o| AUDIO_ANALYSIS : "analyzed as (on demand)"
    AUDIO_ANALYSIS ||--|| SPECTROGRAM_DATA : has
    AUDIO_ANALYSIS ||--o| FORMANT_TRACK : has
```

## コンポーネント設計

### MainScreen(画面コンポーネント)

**責務**:
- 画面を上下2ペインにレイアウトし、`PracticePane` と `RecordingPane` を配置する
- 録音開始時に練習音声側へ一時停止を指示する(コンポーネント間の調停)

**インターフェース**:
```typescript
function MainScreen(): JSX.Element;
```

**依存関係**:
- `PracticePlaybackController`
- `RecordingController`

### PracticePlaybackController(サービス)

**責務**:
- 練習用音声ファイルの読み込み、再生/一時停止/シーク/速度変更/早送り・巻き戻しの制御
- 再生位置の変化をUIへ通知する(ポーリングまたはイベント購読)

**インターフェース**:
```typescript
class PracticePlaybackController {
  load(fileUri: string): Promise<PracticeTrack>;
  play(): Promise<void>;
  pause(): Promise<void>;
  seekTo(positionMs: number): Promise<void>;
  seekBy(deltaMs: number): Promise<void>; // 早送り/巻き戻し(±10秒)
  setPlaybackRate(rate: 0.5 | 0.75 | 1.0 | 1.25): Promise<void>;
  getState(): PlaybackState;
  onStateChange(listener: (state: PlaybackState) => void): () => void; // unsubscribe関数を返す
}
```

**依存関係**:
- Audio Engine(expo-audio 等。`docs/design/architecture.md` 参照)
- `WaveformService`

### RecordingController(サービス)

**責務**:
- 録音の開始/停止、録音済み音声の再生/再生停止
- 新規録音開始時に前回の録音ファイルを破棄する

**インターフェース**:
```typescript
class RecordingController {
  startRecording(): Promise<void>;   // 呼び出し元(MainScreen)が事前に練習音声を一時停止させる
  stopRecording(): Promise<Recording>; // 停止後、呼び出し元が自動再生を開始する
  play(): Promise<void>;
  pause(): Promise<void>;
  discardCurrent(): Promise<void>; // 次回録音開始時に内部的に呼ばれる
  getState(): RecordingState;
  onStateChange(listener: (state: RecordingState) => void): () => void;
}
```

**依存関係**:
- Audio Engine
- `WaveformService`

### WaveformService(サービス)

**責務**:
- 音声ファイルから振幅データを抽出し、画面幅に応じたバー本数に間引いた `WaveformData` を生成する

**インターフェース**:
```typescript
class WaveformService {
  generate(fileUri: string, targetSampleCount: number): Promise<WaveformData>;
}
```

**依存関係**:
- なし(音声デコード処理はライブラリのネイティブモジュールに委譲)

### AnalysisController(コントローラー、音響分析機能)

**責務**:
- 練習音声・録音音声それぞれの解析状態(`AnalysisState`)の管理
- 解析結果のメモリキャッシュ(同じ音声を再送信しない)と、対象差し替え時の破棄・進行中リクエストの中断

**インターフェース**:
```typescript
class AnalysisController {
  analyze(target: AnalysisTarget, fileUri: string): Promise<void>;
  invalidate(target: AnalysisTarget): void; // 練習音声の差し替え・新規録音開始時
  getState(target: AnalysisTarget): AnalysisState;
  onStateChange(
    listener: (target: AnalysisTarget, state: AnalysisState) => void
  ): () => void;
}
```

**依存関係**:
- `AnalysisApiClient`
- 他のコントローラーには依存しない(連携は `MainScreen` が調停する)

### AnalysisApiClient(サービス、音響分析機能)

**責務**:
- 解析API(`POST /api/v1/analysis`)の呼び出し、レスポンスの検証と `AudioAnalysis` への変換(base64 → `Uint8Array`)
- HTTPエラー・通信エラー・タイムアウト(30秒)を `AnalysisError` に変換
- アプリ起動時のウォームアップ(`GET /health`、失敗は無視)

**インターフェース**:
```typescript
class AnalysisApiClient {
  analyze(fileUri: string, options: AnalyzeOptions, signal?: AbortSignal): Promise<AudioAnalysis>;
  warmUp(): void;
}

interface AnalyzeOptions {
  frequencyScale: 'log' | 'linear';
  /** 指定した場合、サーバーが時間方向を間引く(表示方式 `fit`)。 */
  maxTimeFrames?: number;
}
```

- `AnalysisController` はこのクライアントを `AnalysisApi` インターフェース経由で使う(テストで差し替えるため)
- React Native(Hermes)の型定義に `atob` がないため、base64 のデコードは専用の純粋関数(`services/base64.ts`)で行う
- 表示方式(`follow` / `fit`)に応じた `AnalyzeOptions` と、環境変数からの接続設定の生成は `services/analysisConfig.ts` に集約する(`SPECTROGRAM_RENDER_MODE` 定数もここに置く)

**依存関係**: `XMLHttpRequest`(React Native のネイティブ通信。`fetch` 互換の `xhrFetch` 経由)。Expo SDK 57 はグローバルの `fetch` を `expo/fetch` に置き換えるが、`expo/fetch` は React Native 形式のファイル(`FormData` の `{ uri, name, type }`)を送れず、送信前に `Unsupported FormDataPart implementation` で失敗するため使わない。`XMLHttpRequest` はファイルをJSのメモリに読み込まずにネイティブ側で読み出して送る。APIのURL・キーはビルド時の環境変数(`EXPO_PUBLIC_ANALYSIS_API_URL` / `EXPO_PUBLIC_ANALYSIS_API_KEY`)。未設定の場合、音響分析機能のUIは表示しない

### AppSettingsStore(サービス、音響分析機能)

**責務**: アプリの設定(音声送信への同意、ペインごとの表示モード、スペクトログラムの表示窓の長さ)を、`expo-file-system` でアプリの document ディレクトリの `settings.json` に保存・取得する(下記「表示設定」参照)

```typescript
interface AppSettings {
  analysisConsent: boolean;
  displayModes: Record<AnalysisTarget, DisplayMode>;
  spectrogramWindowSeconds: 1 | 3 | 10 | null; // null = 全体
  showFormants: boolean;              // フォルマントの重畳表示(既定 true、両ペイン共通)
  frequencyScale: 'log' | 'linear';   // 周波数軸(既定 log、両ペイン共通)
}

class AppSettingsStore {
  load(): Promise<AppSettings>; // ファイルなし・破損時は既定値
  save(settings: AppSettings): Promise<void>;
}
```

### SpectrogramView(UIコンポーネント、音響分析機能)

**責務**:
- `AudioAnalysis` のスペクトログラム画像・周波数目盛り・F1/F2/F3の線(`FormantLines`)と現在値ラベル(`FormantReadout`)・再生位置の縦棒を描画する
- 表示オプション(フォルマント ON/OFF・周波数軸)の切替ボタン(`SpectrogramOptions`)を画像の左下に重ねて表示する
- タップ/ドラッグによるシーク(`WaveformView` と共通の `useSeekResponder` フック)
- `AnalysisStatus` に応じたローディング表示、エラー表示(再試行ボタン)

**インターフェース**:
```typescript
interface SpectrogramViewProps {
  state: AnalysisState;
  positionMs: number;
  durationMs: number;
  windowSeconds: SpectrogramWindowSeconds;
  renderMode: SpectrogramRenderMode;
  positionColor: string;
  hasContent: boolean;
  onSeek?: (positionMs: number) => void;
  onRetry: () => void;
  showFormants?: boolean;            // フォルマントの線と現在値ラベルを重ねるか
  options?: SpectrogramOptionsProps; // 表示オプションの切替ボタン(未指定なら出さない)
}

interface SpectrogramOptionsProps {
  showFormants: boolean;
  onToggleFormants: () => void;
  frequencyScale: 'log' | 'linear';
  onToggleFrequencyScale: () => void;
  idPrefix: string;
}
```

### DisplayModeToggle / SpectrogramOptions / FormantLines / FormantReadout(UIコンポーネント、音響分析機能)

- `DisplayModeToggle`: 「波形 / スペクトログラム」の切替と表示窓の長さ。各ペインのヘッダー行に配置。解析APIが未設定のビルドでは表示しない(下記「表示設定」)
- `SpectrogramOptions`(Phase 2): 「フォルマント」(ON/OFF)と「対数 / 線形」(周波数軸)の小さな切替ボタン。ヘッダー行には余裕がない(幅約300dpに「練習音声」ラベル・表示窓・「波形 / スペクトログラム」が並ぶ)ため、当初の「DisplayModeToggle に追加」をやめ、スペクトログラム画像の**左下**に重ねて表示する(左端の周波数目盛りは最下でも250Hz/1kHzの位置で重ならず、右端のフォルマント値ラベルとも重ならない)。解析中・解析失敗時も表示し、軸を切り替えられる
- `FormantLines`(Phase 2): F1/F2/F3 を Skia の `Path`(白・黒縁の線)で画像の上に描く。表示窓内の点のみを描き、`null` の区間で線を途切れさせる(折れ線の計算は `services/formantPath.ts`)
- `FormantReadout`(Phase 2): 現在の再生位置の F1/F2/F3 を、表示窓の右端で各フォルマント線の高さに合わせたラベル(例: 「F2 1850Hz」)として表示(値が `null` のラベルは非表示。近接するラベルは重ならないよう上下に押し広げる)

### 音響分析機能のシステム構成

```mermaid
graph TB
    UI[MainScreen / PracticePane / RecordingPane<br/>SpectrogramView]
    AnalysisCtrl[AnalysisController]
    ApiClient[AnalysisApiClient]
    Consent[AppSettingsStore]
    subgraph Backend[Backend: FastAPI on Cloud Run]
        Router[analysis_router]
        AnalysisSvc[AnalysisService]
        Decoder[audio_decoder<br/>PyAV]
        SpecSvc[SpectrogramService<br/>librosa]
        FormantSvc[FormantService<br/>Parselmouth]
    end

    UI --> AnalysisCtrl
    UI --> Consent
    AnalysisCtrl --> ApiClient
    ApiClient -- HTTPS --> Router
    Router --> AnalysisSvc
    AnalysisSvc --> Decoder
    AnalysisSvc --> SpecSvc
    AnalysisSvc --> FormantSvc
```

## ユースケース図

### ユースケース1: 練習音声の読み込みと再生

```mermaid
sequenceDiagram
    participant User
    participant MainScreen
    participant PracticePlaybackController
    participant WaveformService
    participant AudioEngine

    User->>MainScreen: 練習音声ファイルを選択
    MainScreen->>PracticePlaybackController: load(fileUri)
    PracticePlaybackController->>AudioEngine: ファイルを開く・デコード
    AudioEngine-->>PracticePlaybackController: durationMs
    PracticePlaybackController->>WaveformService: generate(fileUri, barCount)
    WaveformService-->>PracticePlaybackController: WaveformData
    PracticePlaybackController-->>MainScreen: PracticeTrack
    MainScreen-->>User: 波形と再生ボタンを表示

    User->>MainScreen: 再生ボタンをタップ
    MainScreen->>PracticePlaybackController: play()
    PracticePlaybackController->>AudioEngine: 再生開始
    loop 再生中
        AudioEngine-->>PracticePlaybackController: 再生位置イベント
        PracticePlaybackController-->>MainScreen: onStateChange(state)
        MainScreen-->>User: 波形上の位置バーを更新
    end
```

**フロー説明**:
1. ユーザーが練習用音声ファイルを選択する
2. `PracticePlaybackController.load()` が音声を読み込み、`WaveformService` で波形データを生成する
3. 波形と再生コントロールがUIに表示される
4. 再生中は位置イベントを購読し、波形上の縦棒を更新し続ける

### ユースケース2: 録音してすぐ比較する(比較再生、コア体験。`glossary.md` 参照)

```mermaid
sequenceDiagram
    participant User
    participant MainScreen
    participant PracticePlaybackController
    participant RecordingController
    participant AudioEngine

    User->>MainScreen: 録音ボタンをタップ
    MainScreen->>PracticePlaybackController: pause()
    PracticePlaybackController->>AudioEngine: 練習音声を一時停止
    MainScreen->>RecordingController: startRecording()
    RecordingController->>AudioEngine: マイク録音開始

    User->>MainScreen: 録音ボタンを再度タップ(停止)
    MainScreen->>RecordingController: stopRecording()
    RecordingController->>AudioEngine: 録音停止・ファイル書き出し
    AudioEngine-->>RecordingController: Recording(fileUri, durationMs)
    RecordingController-->>MainScreen: Recording
    MainScreen->>RecordingController: play()
    RecordingController->>AudioEngine: 録音音声を自動再生
    AudioEngine-->>User: 録音した発話が流れる
```

**フロー説明**:
1. 録音ボタンのタップで、練習音声の一時停止 → 録音開始が自動的に連続実行される(ユーザー操作は1タップ)
2. 停止操作で録音を終了し、即座に自動再生する(ユーザーの追加操作なし)
3. 次回録音開始時、`RecordingController.discardCurrent()` が呼ばれ前回のファイルは破棄される

### ユースケース3: スペクトログラム表示に切り替える(音響分析機能)

```mermaid
sequenceDiagram
    participant User
    participant MainScreen
    participant ConsentStore as AppSettingsStore
    participant AnalysisController
    participant ApiClient as AnalysisApiClient
    participant Backend as 解析API(Cloud Run)

    User->>MainScreen: ペインの「スペクトログラム」をタップ
    alt 未同意(settings.analysisConsent = false)
        MainScreen-->>User: 同意ダイアログ「音声を解析サーバーへ送信します」
        User->>MainScreen: 同意する
    end
    MainScreen->>ConsentStore: save(同意 + 表示モード)
    MainScreen->>AnalysisController: analyze(target, fileUri)
    alt キャッシュあり
        AnalysisController-->>MainScreen: state: ready
    else キャッシュなし
        AnalysisController-->>MainScreen: state: loading
        AnalysisController->>ApiClient: analyze(fileUri, options)
        ApiClient->>Backend: POST /api/v1/analysis
        Backend-->>ApiClient: スペクトログラム(+フォルマント)
        ApiClient-->>AnalysisController: AudioAnalysis
        AnalysisController-->>MainScreen: state: ready
    end
    MainScreen-->>User: スペクトログラムを表示(再生位置バー・シーク可)
```

**フロー説明**:
1. 同意ダイアログで「同意しない」を選んだ場合、送信せず表示モードを「波形」のままにする(設定も保存しない)。起動時の設定の復元などは「表示設定」節を参照
2. 練習音声を差し替えた時・新規録音を開始した時は `invalidate()` で該当ターゲットのキャッシュを破棄し、進行中のリクエストを中断する
3. 録音停止時は、**録音音声の自動再生を先に開始**し、録音ペインがスペクトログラム表示の場合のみその後に解析を開始する(録音停止から自動再生300ms以内の要件を守る)
4. 解析に失敗してもコア機能(再生・録音・波形)は影響を受けない

## 表示設定: 波形表示とスペクトログラム表示の切替

音響分析機能の追加後も、**既存の波形表示(音声全体の振幅を表示する現行仕様)はそのまま残し**、ユーザーが表示設定で波形とスペクトログラムのどちらを表示するかを選べるようにする。

### 仕様

| 項目 | 内容 |
|------|------|
| 選択肢 | 「波形」(既存の振幅表示。音声全体をペイン幅に表示)/「スペクトログラム」(音響分析機能。表示窓で拡大表示) |
| 設定の単位 | **ペインごと**(練習音声・録音音声を別々に設定できる。例: お手本は波形のまま、自分の録音だけスペクトログラム) |
| 既定値 | 両ペインとも「波形」(アプリの初回起動時・設定がない場合) |
| 切替操作 | 各ペインのヘッダー行(「練習音声」「録音音声」ラベルの右側)の切替ボタンを1タップ。再生・録音中でも切り替えられ、再生は止まらない |
| 保存 | 切り替えるたびに端末へ保存し、**アプリを再起動しても前回の表示を復元**する。スペクトログラムの表示窓の長さ(1秒/3秒/10秒/全体)も同様に保存する |
| 波形の生成 | 表示設定にかかわらず、従来どおり練習音声の読み込み時・録音停止時に端末内で生成する(オフラインでも動作し、スペクトログラムから波形に戻したとき即座に表示できる) |
| スペクトログラムの解析 | そのペインの表示が「スペクトログラム」のときだけ実行する。波形表示のままなら音声はサーバーへ送信されない |

### スペクトログラム表示時のレイアウト(表示エリアを狭めないためのルール)

現行レイアウトでは、波形表示エリアは各ペインの約半分(一般的なスマートフォンで**高さ約130dp × 幅約300dp**)である。スペクトログラム表示でこの面積を減らさないよう、以下のルールで配置する。

| 要素 | 配置 | 表示エリアへの影響 |
|------|------|-----------------|
| 「波形 / スペクトログラム」切替 | 既存のヘッダー行(「練習音声」「録音音声」ラベル)の右側。高さ24dp以下のコンパクトな切替ボタン | ヘッダー行が数dp高くなる程度(表示エリアの高さへの影響は約3dp以下) |
| 表示窓の長さ(1秒/3秒/10秒/全体) | 同じくヘッダー行に、スペクトログラム表示時のみ小さなボタン(例:「3秒」をタップするたびに 1秒→3秒→10秒→全体 と切替)で表示 | なし |
| 周波数目盛り | 画像の左端に**重ねて**表示(半透明の背景付きの小さな文字)。目盛り用の余白は確保しない | なし |
| フォルマントの現在値ラベル(Phase 2) | 画像の右端に重ねて表示 | なし |
| フォルマント ON/OFF・周波数軸の切替(Phase 2) | 画像の左下に小さなボタンとして重ねて表示(ヘッダー行には置かない) | なし |
| 表示エリアの内側の余白 | スペクトログラム表示時は余白(現行8dp)をなくし、画像を端まで描画する | 高さ・幅とも約16dp**広がる** |

- 周波数方向は128行のため、高さ約130〜150dpでも1行あたり約1dp(高密度画面で約3ピクセル)となり、解像度は十分
- 実機で狭く感じる場合の追加策(今回のスコープ外): ペインのタップでスペクトログラムを拡大表示する、横向き表示に対応する

### 切り替え時・起動時のルール

1. 「スペクトログラム」を選んだとき、送信同意がなければ同意ダイアログを表示する。同意しなかった場合は「波形」のままとし、設定も「波形」のまま保存しない
2. 起動時に保存された設定が「スペクトログラム」でも、**解析APIが未設定のビルド、または同意がない場合は「波形」で表示する**(保存された設定は書き換えない)
3. 「スペクトログラム」が保存されている状態で練習音声を読み込んだ場合、読み込み完了後に自動で解析を開始する。録音ペインは録音停止後、**自動再生を開始してから**解析を開始する(300ms要件)
4. 解析に失敗・オフラインの場合、スペクトログラム領域にエラーと再試行ボタンを表示する。自動で「波形」に戻すことはしない(ユーザーが切替ボタンで戻せる)

### 保存形式

アプリの document ディレクトリの `settings.json`(`expo-file-system`、新しい依存は追加しない)に、送信同意と一緒に保存する。

```json
{
  "version": 1,
  "analysisConsent": true,
  "displayModes": { "practice": "waveform", "recording": "spectrogram" },
  "spectrogramWindowSeconds": 3
}
```

- `spectrogramWindowSeconds`: `1` / `3` / `10` / `null`(`null` = 全体)
- ファイルがない・壊れている・未知の値の場合は既定値で読み込む(アプリは起動を継続する)

### 同意の取り消し

送信同意を取り消すUIは今回のスコープ外とする(個人利用フェーズのため)。一般公開を検討する段階で、設定画面とあわせて追加する。

## 画面遷移図

MVPは基本的に単一画面(`MainScreen`)で完結する。画面遷移というより、練習音声・録音それぞれの再生状態遷移が中心となる。

```mermaid
stateDiagram-v2
    [*] --> NoTrackLoaded
    NoTrackLoaded --> TrackLoaded: 練習音声を選択
    TrackLoaded --> Playing: 再生
    Playing --> Paused: 一時停止 / 録音開始
    Paused --> Playing: 再生
    Playing --> Recording: 録音ボタン(自動で一時停止も実行)
    Paused --> Recording: 録音ボタン
    Recording --> RecordingPlayback: 録音停止(自動再生)
    RecordingPlayback --> Recording: 録音ボタン(再録音、前回破棄)
    RecordingPlayback --> Playing: 練習音声の再生ボタン
```

## API設計

コア機能はAPIを使用しない。音響分析機能のみ、以下の解析APIを使用する(バックエンド `backend/`、Google Cloud Run)。

### `POST /api/v1/analysis`

**リクエスト** (`multipart/form-data`、ヘッダー `X-API-Key`):

| フィールド | 型 | 既定値 | 説明 |
|-----------|----|-------|------|
| `file` | ファイル | (必須) | 音声ファイル(MP3/WAV/M4A/AAC)。最大20MB・120秒 |
| `features` | string | `spectrogram,formants` | 返す解析結果(カンマ区切り)。`spectrogram` は必須(`formants` のみの指定は400)。アプリは `spectrogram,formants` を送る |
| `frequencyScale` | string | `log` | 周波数軸。`log`(100Hz〜上限、対数間隔)/ `linear`(0Hz〜上限) |
| `maxFrequencyHz` | int | `log`: 8000 / `linear`: 5000 | スペクトログラムの上限周波数(1000〜8000) |
| `maxTimeFrames` | int | (省略) | 省略時は時間方向を間引かず10ms間隔で返す(既定。端末側で拡大・追従スクロール表示するため)。指定した場合(100〜2000)は、列数がこの値以下になるよう最大値で間引いて返す(当初設計の「音声全体を表示幅に収める」方式。下記「表示方式の切り戻し」) |

**レスポンス 200**:
```json
{
  "durationMs": 61234,
  "spectrogram": {
    "timeFrames": 6124,
    "freqBins": 128,
    "frequencyScale": "log",
    "minFrequencyHz": 100,
    "maxFrequencyHz": 8000,
    "frameDurationMs": 10,
    "dbFloor": -80,
    "encoding": "uint8-base64",
    "data": "AAECAw..."
  },
  "formants": {
    "timeStepMs": 10,
    "startMs": 12.5,
    "f1": [520, 530, null],
    "f2": [1850, 1840, null],
    "f3": [2600, 2610, null]
  }
}
```

- `spectrogram.data`: `freqBins` 行 × `timeFrames` 列の uint8(行優先、**行0が最高周波数**)。`0 = dbFloor`、`255 = 0dB(音声内の最大値基準)`。gzip後の転送量は60秒で約650〜720KB
- 行 `r` の中心周波数: `log` は `minFrequencyHz × (maxFrequencyHz / minFrequencyHz)^((freqBins-1-r)/(freqBins-1))`、`linear` は `maxFrequencyHz × (freqBins-1-r)/(freqBins-1)`
- `formants`: `features` に `formants` を含まない場合は `null`。`i` 番目の時刻は `startMs + i * timeStepMs`
- JSONキーは camelCase

**エラーレスポンス**: `{"error": {"code": "...", "message": "..."}}`

| HTTP | code | 条件 |
|------|------|------|
| 400 | `INVALID_PARAMETER` | パラメーターが範囲外 |
| 401 | `UNAUTHORIZED` | APIキーなし・不一致 |
| 413 | `FILE_TOO_LARGE` | 20MB超 |
| 415 | `UNSUPPORTED_AUDIO` | デコードできない |
| 422 | `AUDIO_TOO_LONG` / `AUDIO_TOO_SHORT` | 120秒超 / 0.1秒未満 |
| 500 | `INTERNAL_ERROR` | 想定外のエラー |

### `GET /health`

200 `{"status": "ok"}`。認証不要。アプリ起動時のウォームアップ用。

> 一般的な `/healthz` は使わない。Cloud Run では末尾が `z` の1階層パスが予約されている場合があり、リクエストがアプリに届かず Google 側の 404 が返るため(公式ドキュメントの既知の問題でも、このようなパスは避けるよう推奨されている)。

## アルゴリズム設計: スペクトログラム生成(バックエンド)

**目的**: 数十秒〜120秒の音声から、1単語程度まで拡大表示できる解像度(10ms間隔)のスペクトログラムを、実用的な転送量(60秒で約650〜720KB)で返す

1. **デコード**: PyAV で 16kHz・モノラル・float32 に変換(16kHz: フォルマント上限5.5kHzを扱えるナイキスト8kHzを確保しつつ計算量を削減)
2. **プリエンファシス**: 係数0.97(高域のフォルマント・摩擦音を見やすくする)
3. **STFT**: `n_fft=512`、窓長400サンプル(25ms)、ホップ160サンプル(10ms)、ハン窓
4. **周波数方向の集約**: 128行に再サンプル。`log` は100Hz〜`maxFrequencyHz` を対数間隔(低域のF1付近を広く、摩擦音の高域まで表示できる)、`linear` は0Hz〜`maxFrequencyHz` を等間隔。1行が複数のFFTビンにまたがる場合は**最大値**を採用(細い帯域のエネルギーが平均化で消えないようにする)
5. **dB変換**: 最大値基準、ダイナミックレンジ80dB
6. **時間方向**: 既定は間引かない(10ms間隔)。`maxTimeFrames` 指定時は、列をバケットに分けて**最大値**で間引く(短い子音のエネルギーが平均化で消えないようにする。波形の間引きと同じ考え方)
7. **量子化**: `[-80, 0]dB → [0, 255]`、上下反転(行0 = 高周波)

## アルゴリズム設計: フォルマント抽出(バックエンド、Phase 2)

1. Parselmouth(Praat)の Burg 法: `to_formant_burg(time_step=0.01, max_number_of_formants=5, maximum_formant=5500, window_length=0.025)`
2. 有声判定: `to_pitch(time_step=0.01, pitch_floor=75)` で、各フォルマントフレームに最も近いピッチフレームにピッチがない場合、または `to_intensity(time_step=0.01)` の強度(線形補間)が(最大強度 − 30dB)未満のフレームは `null`
3. F1〜F3 を Hz の整数に丸めて返す(Praat が推定できなかったフレームも `null`)
4. 入力は16kHzモノラルの波形をそのまま渡す(Praat が Burg 法の内部で50Hz以上のプリエンファシスを行うため、スペクトログラム用のプリエンファシスはかけない)

`maximum_formant` は話者に依存する(Praatの推奨: 成人男性5000Hz / 成人女性5500Hz)。Phase 2では5500Hz固定とし、精度を見て設定項目化を検討する。

処理時間(1コア固定、合成音声のM4A、スペクトログラム込み): 10秒 0.11秒 / 30秒 0.33秒 / 60秒 0.64秒。60秒でのレスポンスはフォルマントにより約26KB(gzip後)増える。

### 周波数軸の切替(端末)

- 周波数軸(対数/線形)は**両ペイン共通**の設定(`AppSettings.frequencyScale`)とし、練習音声と録音音声を同じ軸で比較できるようにする。フォルマント表示の ON/OFF(`AppSettings.showFormants`、既定 ON)も両ペイン共通
- 軸を切り替えると、スペクトログラム表示中のペインの音声を新しい軸で解析し直す(スペクトログラムの行の並びが軸ごとに異なるため)。`AnalysisController` は解析結果を**周波数軸ごとにキャッシュ**し、切り替えて戻したときは再送信しない(音声が変わる・`invalidate` されるとキャッシュを破棄する)

## 端末側の描画: スペクトログラム

1. `values`(uint8)を256エントリのカラーマップ(**turbo**。青→水色→黄→赤の虹色系で、jetより明るさの変化が滑らかで偽の境界が出にくい)でRGBAに変換する(純粋関数 `spectrogramColormap`)
2. GPUのテクスチャ上限(機種により4096px程度)を超えないよう**1024列ごとのタイル**に分割し、Skia の `Image` として一度だけ生成する(解析結果が変わった時のみ)。1セルごとに矩形要素を作らない(60秒で約77万要素になるため)
3. **表示窓**: 音声全体ではなく、既定3秒(1秒/3秒/10秒/全体を切替)の区間を表示幅いっぱいに描画する。1単語(約0.5秒)が表示幅の約1/6になり、フォルマントの動きを読み取れる。表示窓に入るタイルのみ描画する
4. **追従スクロール**: 再生中は再生位置バーを表示窓の左から1/3に固定し、スペクトログラムを右から左へ流す(音声の先頭・末尾付近では表示窓を端で止め、バーが動く)。100ms間隔の位置更新では画像を再生成せず、描画位置(座標変換)のみ変える
5. タップ/ドラッグは、表示窓内の対応する時刻へのシークとして扱う

### 表示方式の切り戻し(追従スクロール方式 → 間引き方式)

既定は「10ms解像度で受け取り、表示窓で拡大して再生位置に追従する」方式(追従スクロール方式)とする。実機でパフォーマンス等に問題があった場合は、当初設計の「サーバーで表示幅に間引き、音声全体を表示する」方式(間引き方式)に戻せるよう、両方式を切り替え可能な構造にしておく。

| 観点 | 追従スクロール方式(既定) | 間引き方式(切り戻し先) |
|------|------------------------|---------------------|
| APIリクエスト | `maxTimeFrames` を省略 | `maxTimeFrames` = 表示幅の物理ピクセル数 |
| 転送量(60秒、gzip後) | 約650〜720KB | 約150KB |
| 表示 | 表示窓(既定3秒)を追従スクロール | 音声全体(表示窓「全体」固定、スクロールなし) |
| 1単語の見え方(60秒の音声) | 表示幅の約1/6 | 数ピクセル幅(フォルマントの動きは読み取りにくい) |

- 切り替えはアプリ内部の定数(`SPECTROGRAM_RENDER_MODE`)1箇所で行い、画面・コンポーネントの作り直しは不要にする。描画処理(カラーマップ変換・Skiaでの描画・再生位置バー・シーク)は両方式で共通。間引き方式は「表示窓=全体」と同じ描画になる
- **切り戻しの判断基準**(Phase 1 の実機確認で計測): 60秒の音声で (1) 表示切替から描画完了まで5秒を超える、(2) 再生中の追従スクロールで引っかかりが目立つ、(3) 解析結果の保持でメモリ不足・クラッシュが起きる、のいずれかに該当し、タイル分割の調整等で解消できない場合
- 中間案: 完全な間引き方式に戻す前に、時間方向を20〜30ms間隔に粗くする(`maxTimeFrames` = 音声長 ÷ 20〜30ms)ことで、転送量を1/2〜1/3にしつつ追従スクロールを維持することも試せる(3秒の表示窓で100〜150列となり、表示幅約300dpに対して見た目の劣化は小さい)
6. (Phase 2) F1/F2/F3 を描画座標の折れ線(SVGパス文字列)に変換し(`null` で線を分割、1点だけの区間は描かない、周波数軸の対数/線形に合わせて縦位置を計算)、Skia の `Path` で画像の上に重ねる。表示窓内(両端をまたぐ1点を含む)の点のみを使い、表示幅1pxあたり1点を超える場合は等間隔に間引く(表示窓「全体」の長い音声でも描画コストを表示幅に比例させる)。表示窓の右端に、再生位置に最も近いフレームの各フォルマントの値を線の高さに合わせたラベル(例: 「F2 1850Hz」)で表示する

## アルゴリズム設計: 波形データの間引き(ダウンサンプリング)

> **採用方式**: 波形生成は本アルゴリズム(音声ファイルをデコードして振幅データを取得する「ファイルデコード方式」)を正式採用する(`docs/design/architecture.md`「音声再生・録音ライブラリの選定調査」参照)。expo-audioの `useAudioSampleListener` によるリアルタイム振幅取得方式は、実装後にパフォーマンス上の問題が出た場合にのみ代替として検討する。

**目的**: 数分〜数十分の音声ファイルでも、画面上に軽量かつ滑らかに波形を表示できるようにする

**計算ロジック**:

#### ステップ1: 生の振幅データ取得
- 音声デコードライブラリから、一定間隔でサンプリングされた振幅値の配列を取得する

#### ステップ2: 目標本数への間引き
- 画面幅から表示可能なバー本数(`targetSampleCount`、例: 150本)を決定する
- 生データを `targetSampleCount` 個のバケットに分割し、各バケット内の最大振幅値を代表値として採用する(ピーク抽出方式。波形の視認性を優先し平均値ではなく最大値を使う)

**計算式**:
```typescript
function downsample(rawAmplitudes: number[], targetSampleCount: number): number[] {
  const bucketSize = Math.ceil(rawAmplitudes.length / targetSampleCount);
  const peaks: number[] = [];

  for (let i = 0; i < targetSampleCount; i++) {
    const start = i * bucketSize;
    const end = Math.min(start + bucketSize, rawAmplitudes.length);

    // ループで最大値を求める(長尺音声だとbucketの要素数が
    // 数万を超えうるため、Math.max(...bucket)のスプレッド構文は
    // 引数上限に抵触する可能性があり使用しない)
    let peak = 0;
    for (let j = start; j < end; j++) {
      if (rawAmplitudes[j] > peak) peak = rawAmplitudes[j];
    }
    peaks.push(peak);
  }

  return peaks;
}
```

#### ステップ3: 正規化
- 全バケットの最大値を1.0として、各ピーク値を0.0〜1.0の範囲にスケーリングする

```typescript
function normalize(peaks: number[]): number[] {
  const max = Math.max(...peaks, 0.0001); // 0除算防止
  return peaks.map((p) => p / max);
}
```

**パフォーマンス要件との対応**: PRDの「波形描画: 5分程度の音声ファイルでも表示までに2秒以内」を満たすため、間引き処理は音声読み込み時に一度だけ実行し、結果を `WaveformData` としてメモリに保持する(再生中の再計算は行わない)。

## UI設計

### 画面の向き・UI言語(PRD「設計フェーズで最終決定」事項への回答)

- **画面の向き**: MVPは**ポートレート(縦向き)固定**とする。上下2ペインのレイアウト(練習音声/録音)は縦向きを前提に設計されており、横向き対応は追加のレイアウト設計・実装コストがかかる一方、リピーティング練習という利用シーン(手に持って見る)ではポートレート固定で十分と判断した。将来的にニーズが確認できれば横向き対応を検討する。
- **UI言語**: MVPは**日本語固定**とする。PRDのターゲットユーザー(日本語話者の英語学習者)を踏まえ、多言語対応(PRDのスコープ外事項)はMVPでは行わない。

### 画面レイアウト

**表示要素**:
| 領域 | 内容 |
|------|------|
| 画面上半分 | 練習用音声の波形 + 再生位置バー |
| 上半分直下 | 練習音声の操作ボタン(再生/一時停止、早送り、巻き戻し、速度選択) |
| 画面下半分 | 録音音声の波形 + 再生位置バー |
| 下半分直下 | 録音音声の操作ボタン(録音/停止、再生、早送り、巻き戻し) |
| 各ペインのヘッダー行(右側) | 表示切替「波形 / スペクトログラム」(音響分析機能。解析APIが未設定のビルドでは非表示) |

**スペクトログラム表示時**: 波形表示エリアと同じ領域をスペクトログラムに置き換える(レイアウトの比率は変えない)。左端に周波数目盛り(対数軸: 250/500/1k/2k/4k/8k、線形軸: 1k〜5k)、表示窓の長さの切替(1秒/3秒/10秒/全体)はヘッダー行に置く。右端に各フォルマントの現在値ラベルを線の高さに合わせて表示し、左下にフォルマント ON/OFF と周波数軸(対数/線形)の切替ボタンを重ねる。

### カラーコーディング

- 練習用音声の波形: プライマリカラー(例: 青系)
- 録音音声の波形: アクセントカラー(例: オレンジ系)。練習用と視覚的に区別できることを優先
- 再生位置バー(縦線): 練習用音声・録音音声とも赤色に統一する(波形バーの色とは独立させ、
  どちらのペインでも同じ色で「現在位置」であることが直感的に分かるようにする)
- 録音中インジケーター: 赤色の点滅または録音ボタンの赤色反転
- スペクトログラム: turbo カラーマップ(弱=濃紺 → 水色 → 黄 → 強=赤)。練習用/録音の区別はペインの位置・ヘッダーの色で行う
- 再生位置バー: スペクトログラム表示時は白(turboの赤い領域と区別するため。波形表示時は従来どおり赤)
- フォルマント線(Phase 2): 白・黒縁の線に F1/F2/F3 のラベルを付ける(turboは全色相を使うため、色ではなく明度差と右端のラベルで区別する。線ごとに色を変えると、背景の turbo の同系色の領域で線が見えなくなる)

### インタラクティブモード

**操作フロー(コア体験)**:
1. 練習音声を再生し、フレーズを聞く
2. 録音ボタンをタップ(練習音声は自動一時停止)
3. 発話を録音し、再度録音ボタンをタップして停止
4. 録音音声が自動再生される
5. 必要に応じて録音音声の再生ボタンで聴き直す、または練習音声側に戻って再生を続ける

## ファイル構造(音声データ)

**練習用音声**: アプリはファイルを物理コピーしない。ユーザーが選択した音声ファイルのURI(`PracticeTrack.fileUri`)を保持し、そのまま参照するのみ。したがって、以下のディレクトリ構造には登場しない。

**録音**(アプリの一時ディレクトリ配下に実体を持つ):

```
<アプリの一時ディレクトリ>/
└── recordings/
    └── current.<ext>             # 直近の録音(使い捨て。次の録音開始時に上書き/削除)
```

MVPでは録音を永続保存しないため、`recordings/current.<ext>` の1ファイルのみを管理する。P1で「録音の保存」機能を追加する際に、`recordings/<uuid>.<ext>` 形式へ拡張する。

## パフォーマンス最適化

- 波形データはロード時に一度だけ計算し、`WaveformData` としてメモリキャッシュする(PRDの「波形描画2秒以内」要件に対応)
- 再生位置の更新はネイティブ側のイベント通知を利用し、JS側での高頻度ポーリングを避ける
- 録音停止から自動再生までの処理(ファイルクローズ→再オープン)を最小限にするため、録音停止時点で `Recording` メタデータ(duration等)を先に確定し、UI表示を即座に更新してから再生を開始する(PRDの「録音停止から自動再生300ms以内」要件に対応)
- 再生開始遅延をPRDの「200ms以内」要件に収めるため、`PracticeTrack`/`Recording` の読み込み完了時点でAudio Engineに音声を事前ロードしておき、再生ボタン押下時は「再生開始」コマンドの発行のみを行う(ファイルオープン等の重い処理を再生ボタン押下のタイミングで行わない)

## セキュリティ考慮事項

- MVPは音声データを端末内のみで扱い、ネットワーク送信を行わない(PRDのプライバシー方針に対応)
- マイク・ファイルアクセス権限は、実際に録音操作/ファイル選択操作を行う直前にOSの許可ダイアログを表示する(必要最小限のタイミングでの権限要求)
- 録音の一時ファイルはアプリ専用の一時ディレクトリに保存し、他アプリからアクセスできない領域を使用する
- **音響分析機能の例外**: スペクトログラム表示を選んだ場合のみ、初回同意のうえで音声を解析APIへHTTPS送信する。サーバーは音声・解析結果を保存せず、ログに音声内容を出力しない。APIは静的APIキーで保護する(個人利用フェーズ。詳細は `architecture.md`「セキュリティアーキテクチャ」)

## エラーハンドリング

### エラーの分類

| エラー種別 | 処理 | ユーザーへの表示 |
|-----------|------|-----------------|
| 練習音声の読み込み失敗(非対応形式・破損) | ロード処理を中断し、既存状態を維持 | 「音声ファイルを読み込めませんでした。対応形式(MP3/WAV/M4A)を確認してください」 |
| マイク権限が拒否されている | 録音を開始せず、確認ダイアログを表示する(下記「マイク権限拒否時のフロー」参照) | 「マイクへのアクセスが許可されていません」+ ボタン「設定を開く」「キャンセル」 |
| 録音中にストレージ容量不足 | 録音を安全に停止し、これまでの録音データを破棄 | 「端末の空き容量が不足しているため録音を停止しました」 |
| 録音中にアプリがバックグラウンドに遷移 | 録音を安全に停止する(継続はサポートしない。理由は下記) | 「録音がバックグラウンド遷移により停止しました」 |
| 再生エンジンの内部エラー | 再生を停止し、状態を `idle` にリセット | 「再生中にエラーが発生しました。もう一度お試しください」 |
| 解析APIに接続できない(オフライン・タイムアウト) | 解析状態を `error` にする。再生・録音・波形表示は継続 | スペクトログラム領域に「解析サーバーに接続できませんでした」+ 再試行ボタン |
| 解析対象が120秒超 / 20MB超 | 送信前に判定できる場合は送信しない | 「スペクトログラムは120秒以内の音声のみ表示できます」 |
| 解析APIが音声をデコードできない | 解析状態を `error` にする | 「この音声は解析できませんでした」 |
| 解析APIの認証エラー・内部エラー | 解析状態を `error` にする | 「解析中にエラーが発生しました」+ 再試行ボタン |
| 送信への同意を拒否 | 送信せず表示モードを「波形」のままにする | (表示なし) |
| 設定ファイル(`settings.json`)の読み込み失敗・破損 | 既定値(両ペイン「波形」・同意なし)で起動を継続 | (表示なし) |

**バックグラウンド遷移時の判断根拠**: PRDの非機能要件は「録音データが失われず継続または安全に停止される」と2つの選択肢を許容しているが、iOS/AndroidともバックグラウンドでのマイクI/O継続には追加のOS権限設定・バックグラウンド実行時間制限への対応が必要であり、MVPの開発コストに見合わないと判断した。そのため本書では「安全停止」のみを採用する。バックグラウンド録音継続がユーザーから強く求められた場合は、P1以降で追加検討する。

### マイク権限拒否時のフロー

メッセージを表示するだけでは、ユーザーが権限を有効にするために自分でOS設定アプリを探して辿り着く必要があり、リピーティング練習を始めるまでの手間になる。そのため、録音ボタン押下時に権限が拒否されていた場合は、**確認ダイアログから直接OSのマイク権限設定画面へ遷移できるようにする**。

```mermaid
sequenceDiagram
    participant User
    participant MainScreen
    participant RecordingController
    participant OS

    User->>MainScreen: 録音ボタンをタップ
    MainScreen->>RecordingController: startRecording()
    RecordingController->>OS: マイク権限を確認
    OS-->>RecordingController: 拒否(denied)
    RecordingController-->>MainScreen: throw PermissionDeniedError('microphone')
    MainScreen-->>User: 確認ダイアログ表示「設定を開く」「キャンセル」
    User->>MainScreen: 「設定を開く」をタップ
    MainScreen->>OS: Linking.openSettings() でOSのアプリ設定画面(マイク権限)へ遷移
```

**フロー説明**:
1. 録音開始時に権限が拒否されていた場合、`RecordingController` は `PermissionDeniedError('microphone')` をスローする(録音は開始しない)
2. `MainScreen` はこれを捕捉し、確認ダイアログ(「マイクへのアクセスが許可されていません」+「設定を開く」/「キャンセル」)を表示する
3. 「設定を開く」タップ時、React Native標準の `Linking.openSettings()`(Expo管理下では `expo-linking` の同APIでも可)を呼び出し、OSのアプリ設定画面(iOS: 設定 > 本アプリ > マイク、Android: アプリ情報 > 権限)へ直接遷移する
4. 「キャンセル」タップ時はダイアログを閉じ、録音操作前の状態(練習音声が再生中だった場合は再生中のまま)に戻す

**実装上の注意**:
- iOSは一度拒否すると再度OS標準の許可ダイアログを表示できない仕様のため、この「設定アプリへの遷移」導線は特にiOSで重要になる
- Androidは「今後表示しない」を選択された場合のみ設定画面への遷移が必須になる(それ以外は再度OS標準ダイアログを表示できる)。実装時にAndroidの権限確認APIで両ケースを区別し、再度リクエスト可能な場合はOS標準ダイアログを再表示、不可能な場合はこのフローで設定画面へ誘導する

## テスト戦略

### ユニットテスト
- `WaveformService.generate()` のダウンサンプリング・正規化ロジック(境界値: 空配列、1要素、targetSampleCountより少ない要素数)
- `PracticePlaybackController` の状態遷移(play/pause/seek/速度変更)
- `RecordingController` の状態遷移、および新規録音開始時の前回ファイル破棄ロジック
- `AnalysisApiClient` のレスポンス検証・エラー変換、`AnalysisController` のキャッシュ・invalidate・古いレスポンス破棄
- `spectrogramColormap` / `formantPath` の純粋関数
- バックエンド: デコード、スペクトログラム(正弦波で既知の周波数行が最大)、フォルマント(既知フォルマントの合成母音で±10%)、APIのエラーコード

### 統合テスト
- 「練習音声読み込み→再生→録音ボタンで自動一時停止→録音→自動再生」の一連のコアフロー
- 表示切替 → 同意ダイアログ(同意/拒否)→ 解析 → 描画のフロー、および録音停止時に自動再生が解析より先に開始されること
- マイク権限拒否時のフロー(確認ダイアログ表示 → 「設定を開く」タップで `Linking.openSettings()` が呼ばれることをモックで検証、「キャンセル」タップで録音操作前の状態に戻ることを検証)

### E2Eテスト
- 実機/シミュレータ上で、練習音声選択から録音・比較再生までの一連の操作(コア体験のユーザーストーリーに対応)
