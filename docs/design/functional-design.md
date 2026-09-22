# 機能設計書 (Functional Design Document)

> 対象PRD: `docs/design/product-requirements.md`
> 対象プロダクト: Repeating Recorder (MVP)

## システム構成図

MVPはネットワーク通信を行わず、React Nativeアプリ単体(端末内処理)で完結する。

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

> バックエンドはMVPでは不要(PRD参照)。将来バックエンドが必要になった場合はPython(FastAPI) + Google Cloud Runを想定。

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

### ER図

MVPはリレーショナルなデータストアを持たないが、画面上で扱うエンティティの関係は以下の通り。

```mermaid
erDiagram
    MAIN_SCREEN ||--o| PRACTICE_TRACK : displays
    MAIN_SCREEN ||--o| RECORDING : displays
    PRACTICE_TRACK ||--|| WAVEFORM_DATA : has
    RECORDING ||--|| WAVEFORM_DATA : has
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

該当なし。MVPはバックエンドを持たず、端末内処理のみで完結する(PRD参照)。将来バックエンドを追加する場合は本セクションを別途設計する。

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

### カラーコーディング

- 練習用音声の波形: プライマリカラー(例: 青系)
- 録音音声の波形: アクセントカラー(例: オレンジ系)。練習用と視覚的に区別できることを優先
- 再生位置バー(縦線): 練習用音声・録音音声とも赤色に統一する(波形バーの色とは独立させ、
  どちらのペインでも同じ色で「現在位置」であることが直感的に分かるようにする)
- 録音中インジケーター: 赤色の点滅または録音ボタンの赤色反転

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

## エラーハンドリング

### エラーの分類

| エラー種別 | 処理 | ユーザーへの表示 |
|-----------|------|-----------------|
| 練習音声の読み込み失敗(非対応形式・破損) | ロード処理を中断し、既存状態を維持 | 「音声ファイルを読み込めませんでした。対応形式(MP3/WAV/M4A)を確認してください」 |
| マイク権限が拒否されている | 録音を開始せず、確認ダイアログを表示する(下記「マイク権限拒否時のフロー」参照) | 「マイクへのアクセスが許可されていません」+ ボタン「設定を開く」「キャンセル」 |
| 録音中にストレージ容量不足 | 録音を安全に停止し、これまでの録音データを破棄 | 「端末の空き容量が不足しているため録音を停止しました」 |
| 録音中にアプリがバックグラウンドに遷移 | 録音を安全に停止する(継続はサポートしない。理由は下記) | 「録音がバックグラウンド遷移により停止しました」 |
| 再生エンジンの内部エラー | 再生を停止し、状態を `idle` にリセット | 「再生中にエラーが発生しました。もう一度お試しください」 |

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

### 統合テスト
- 「練習音声読み込み→再生→録音ボタンで自動一時停止→録音→自動再生」の一連のコアフロー
- マイク権限拒否時のフロー(確認ダイアログ表示 → 「設定を開く」タップで `Linking.openSettings()` が呼ばれることをモックで検証、「キャンセル」タップで録音操作前の状態に戻ることを検証)

### E2Eテスト
- 実機/シミュレータ上で、練習音声選択から録音・比較再生までの一連の操作(コア体験のユーザーストーリーに対応)
