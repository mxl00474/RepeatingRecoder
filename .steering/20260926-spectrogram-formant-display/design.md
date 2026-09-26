# 設計書

> 対象Issue: #11 スペクトログラムとフォルマントの表示
> 元資料: `docs/ideas/english_pronunciation_spectrogram_formant_implementation.md`(5章・6章のリアルタイムFFTはスコープ外)

## 実現可能性調査

### 調査方針

Issueで最も懸念されていた「数十秒の音声で現実的な時間で表示できるか」を、見積もりではなく**実測**で確認した。

- 本セッションのサンドボックス(Intel Xeon 2.80GHz)で、**1コアに固定・BLAS/OpenMPを1スレッドに制限**して計測(Cloud Run の 1 vCPU を近似)
- 音声は、声帯パルス列(F0 90〜150Hz で変動)を時間変化するフォルマント共振器(母音6種を80msごとに切替)に通し、摩擦音相当のノイズ区間・無音区間を混ぜた**音声に近い合成信号**を使用
- 入力は **AAC/M4A(expo-audio の録音と同じコーデック、44.1kHz)** にエンコードしてから、サーバーと同じ手順(デコード → 16kHzモノラル化 → STFT → フォルマント → JSON化)で処理
- 各音声長で3回実行した最良値。ウォームアップ実行後の値(= ウォーム状態のインスタンス相当)
- 計測スクリプト: `benchmark/bench.py`(使用バージョン: `benchmark/requirements.txt`)

### 計測結果(サーバー内処理時間、1コア)

| 音声長 | M4Aサイズ | デコード(PyAV) | STFT(librosa) | フォルマント(Parselmouth Burg) | JSON化 | **合計** | JSON | gzip後 |
|------|------|------|------|------|------|------|------|------|
| 3秒 | 32KB | 0.011s | 0.003s | 0.029s | 0.002s | **0.044s** | 57KB | 40KB |
| 10秒 | 108KB | 0.031s | 0.013s | 0.103s | 0.005s | **0.152s** | 190KB | 71KB |
| 30秒 | 320KB | 0.082s | 0.025s | 0.288s | 0.012s | **0.407s** | 239KB | 117KB |
| 60秒 | 645KB | 0.164s | 0.046s | 0.614s | 0.025s | **0.850s** | 313KB | 152KB |
| 120秒 | 1281KB | 0.338s | 0.120s | 1.472s | 0.043s | **1.974s** | 462KB | 203KB |

補足計測(60秒):
- フォルマント0.614sの内訳: Burg法の計算 0.634s(別計測)、Python側の値の取り出し(約6,000フレーム×3)0.010s → **ボトルネックはPraatのBurg計算そのもの**。`max_number_of_formants=4, maximum_formant=5000` にすると 0.472s
- 無声区間マスク用のピッチ推定(`to_pitch`)0.333s、強度(`to_intensity`)0.013s → **フォルマント+有声判定込みで60秒あたり約1.2秒**
- コールドスタート時のライブラリ読み込み+初回STFT: **約2.5秒**(numba/llvmlite の初期化が大半)
- プロセスの最大メモリ使用量: **約440MB** → Cloud Run のメモリは 1GiB を推奨

### 端末から見た待ち時間の見積もり(60秒の音声)

| 項目 | ウォーム時 | コールド時 |
|------|-----------|-----------|
| アップロード(expo-audio HIGH_QUALITY 約128kbps → 約1MB。4G上り5〜10Mbps / Wi-Fi) | 0.3〜2秒 | 同左 |
| Cloud Run コンテナ起動 + ライブラリ読み込み | 0秒 | 約3〜5秒 |
| サーバー処理(Phase 1: 約0.3秒 / Phase 2: 約1.2秒) | 0.3〜1.2秒 | 同左 |
| レスポンス受信(約150KB)+ 端末側デコード・描画(12.8万ピクセルのカラーマップ変換) | 0.2〜0.4秒 | 同左 |
| **合計** | **約1〜4秒** | **約4〜8秒** |

### 結論

- **ideasドキュメントの方針(librosa + Parselmouth + FastAPI/Cloud Run + Skia)で実現可能**。数十秒の音声でも、サーバー処理はPhase 2込みで60秒あたり約1.2秒に収まり、待ち時間の支配要因はネットワークとコールドスタートである
- 処理時間は音声長にほぼ線形で、120秒でも約2秒(フォルマント込み約2.5秒)。**短い単語音声専用の別アプリへの分離は、パフォーマンス上の理由では不要**と判断する
- コールドスタート(+3〜5秒)は、アプリ起動時に `/healthz` へウォームアップリクエストを送ることで、ユーザーが実際に表示を切り替える時点では大半を隠せる(下記「パフォーマンス考慮事項」)

### 計測の限界(実装時に再確認する事項)

- Cloud Run の vCPU はサンドボックスのコアより遅い可能性がある(1〜1.5倍程度を見込む)。Phase 1 のデプロイ後、実環境で同スクリプト相当の計測を行う
- 合成音声での計測。実音声でも計算量(フレーム数に比例)は変わらないが、フォルマント推定の**精度**は実音声で確認が必要
- **Android の expo-audio 録音(.m4a)のデコード**: 端末側の `react-native-audio-api` では `aac_latm` 系と思われるデコーダー不足で失敗した経緯がある(`docs/design/architecture.md`「録音音声のみ方式を変更した理由」)。PyAV のwheelは全デコーダーを含むFFmpegを同梱しているため問題ない見込みだが、**実機の録音ファイルでのデコード確認をPhase 1の最初のタスクにする**

### 検討した代替案

| 案 | 概要 | 判定 |
|----|------|------|
| **A. サーバーで解析、uint8行列を返し端末でSkia描画**(採用) | ideasドキュメントの推奨構成 | ✅ 表示範囲・配色・フォルマント重畳を端末側で柔軟に制御でき、将来のリアルタイム表示(スコープ外)にもSkiaを流用できる |
| B. サーバーでPNG画像を生成し、端末は `<Image>` + 既存 react-native-svg でフォルマント線を重畳 | ネイティブ依存を増やさない | 🟡 **代替案として保持**。Skiaで New Architecture 互換性等の問題が出た場合に切り替える(APIに `format=png` を追加するだけで済むよう、サーバー側の行列生成は共通化しておく) |
| C. 端末内でSTFT・フォルマントを計算(バックエンドなし) | オフライン動作・プライバシー方針維持 | ❌ STFTは `react-native-audio-api` 等で可能だが、Praat相当のフォルマント推定(Burg法 + トラッキング)をJS/ネイティブで自前実装するコストが大きい。また録音(.m4a)は端末側でデコードできない既知の問題がある |
| D. react-native-audio-api の AnalyserNode でリアルタイム表示 | ideas 5章 | ❌ Issueでスコープ外と明示 |

## アーキテクチャ概要

クライアント単体構成から、**モバイルアプリ + 音声解析API(ステートレス)** の2層構成に拡張する。音声解析以外(再生・録音・波形)は従来どおり端末内で完結し、ネットワークがなくても動作する。

```mermaid
graph LR
    subgraph Mobile["mobile/ (React Native + Expo)"]
        UI["MainScreen / PracticePane / RecordingPane<br/>SpectrogramView (Skia)"]
        AC["AnalysisController"]
        Client["AnalysisApiClient"]
        UI --> AC --> Client
    end
    subgraph Backend["backend/ (FastAPI on Cloud Run)"]
        Router["analysis_router<br/>POST /api/v1/analysis"]
        Svc["AnalysisService"]
        Dec["audio_decoder (PyAV)"]
        Spec["SpectrogramService (librosa)"]
        Form["FormantService (Parselmouth)"]
        Router --> Svc
        Svc --> Dec
        Svc --> Spec
        Svc --> Form
    end
    Client -- "HTTPS multipart<br/>X-API-Key" --> Router
```

## API設計

### `POST /api/v1/analysis`

**リクエスト** (`multipart/form-data`、ヘッダー `X-API-Key: <key>`):

| フィールド | 型 | 既定値 | 説明 |
|-----------|----|-------|------|
| `file` | ファイル | (必須) | 音声ファイル(MP3/WAV/M4A/AAC)。最大20MB |
| `features` | string | Phase 1: `spectrogram` / Phase 2: `spectrogram,formants` | 返す解析結果(カンマ区切り) |
| `maxTimeFrames` | int | 1000 | スペクトログラムの時間方向の列数上限(100〜2000)。端末の表示幅(物理ピクセル)を渡す |
| `maxFrequencyHz` | int | 5000 | スペクトログラムの上限周波数(1000〜8000) |

**レスポンス 200** (`application/json`、gzip):

```json
{
  "durationMs": 61234,
  "spectrogram": {
    "timeFrames": 1000,
    "freqBins": 128,
    "maxFrequencyHz": 5000,
    "frameDurationMs": 61.234,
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

- `spectrogram.data`: `freqBins` 行 × `timeFrames` 列の uint8 配列(行優先)。**行0が最高周波数**(画像の上端)、列0が先頭時刻。値は `0 = dbFloor(-80dB)`、`255 = 0dB(最大値基準)` の線形量子化
- `formants`: `features` に `formants` を含まない場合は `null`。`i` 番目の値の時刻は `startMs + i * timeStepMs`。無声・無音区間は `null`
- JSONのキーは TypeScript 側の命名に合わせて camelCase(Pydantic の `alias_generator=to_camel`)

**エラーレスポンス**:

```json
{ "error": { "code": "AUDIO_TOO_LONG", "message": "Audio must be 120 seconds or shorter." } }
```

| HTTP | `code` | 条件 |
|------|--------|------|
| 400 | `INVALID_PARAMETER` | `features` / `maxTimeFrames` / `maxFrequencyHz` が範囲外 |
| 401 | `UNAUTHORIZED` | APIキーなし・不一致 |
| 413 | `FILE_TOO_LARGE` | 20MB超 |
| 415 | `UNSUPPORTED_AUDIO` | デコードできない・音声ストリームがない |
| 422 | `AUDIO_TOO_LONG` / `AUDIO_TOO_SHORT` | 120秒超 / 0.1秒未満 |
| 500 | `INTERNAL_ERROR` | 想定外のエラー(詳細は返さない) |

### `GET /healthz`

200 `{"status": "ok"}`。認証不要。アプリ起動時のウォームアップと Cloud Run のヘルスチェックに使う。

## コンポーネント設計(バックエンド `backend/`)

### 1. `src/services/audio_decoder.py`

**責務**:
- バイト列の音声を PyAV でデコードし、**16kHz・モノラル・float32** の `numpy.ndarray` に変換する
- 音声長の上限チェック(コンテナのメタデータで事前判定し、全デコード前に弾く。メタデータがない場合はデコード後に判定)

**実装の要点**:
- `librosa.load` は M4A の読み込みに外部 ffmpeg(audioread)が必要になるため使わない。PyAV の wheel は FFmpeg を同梱しており、Dockerイメージに apt の ffmpeg を入れる必要がない
- 16kHz を選ぶ理由: フォルマント推定の上限 5500Hz にはナイキスト周波数 ≥ 5.5kHz が必要で、16kHz(ナイキスト8kHz)で十分。サンプル数が 44.1kHz の約1/3 になり全処理が速くなる
- デコード失敗は `UnsupportedAudioError` に変換(元例外は `raise ... from e` で保持)

### 2. `src/services/spectrogram_service.py`(Phase 1)

**責務**: 波形から表示用スペクトログラム(uint8行列)を生成する

**処理**:
1. プリエンファシス(係数0.97。高域のフォルマント・子音を見やすくする)
2. `librosa.stft(n_fft=512, win_length=400(25ms), hop_length=160(10ms), window='hann')` → 振幅
3. `maxFrequencyHz` 以下の周波数ビンに切り出し、`freqBins=128` 行に再サンプル
4. `librosa.amplitude_to_db(ref=np.max, top_db=80)`
5. 時間方向: フレーム数が `maxTimeFrames` を超える場合、列をバケットに分けて**最大値プーリング**(波形の `downsample` と同じ考え方。短い子音のエネルギーが平均で消えないようにする)
6. `[-80, 0]dB → [0, 255]` に量子化し、上下反転(行0 = 高周波)

**実装の要点**: 純粋関数(`np.ndarray` → `np.ndarray`)として実装し、合成正弦波(例: 1kHz)でピーク行を検証するユニットテストを書く

### 3. `src/services/formant_service.py`(Phase 2)

**責務**: F1/F2/F3 の時系列を抽出する

**処理**:
1. `parselmouth.Sound(y, 16000).to_formant_burg(time_step=0.01, max_number_of_formants=5, maximum_formant=5500, window_length=0.025)`
2. `to_pitch(time_step=0.01)` で有声判定、`to_intensity()` で強度を取得
3. ピッチなし、または強度が(最大強度 − 30dB)未満のフレームは `None`
4. 値は Hz の整数に丸める

**実装の要点**:
- `maximum_formant` は話者に依存する(Praatの推奨: 成人男性 5000Hz / 成人女性 5500Hz)。Phase 2 では 5500Hz 固定とし、精度に問題があれば設定項目化を検討する
- 1.2秒/60秒(ピッチ込み)の計算はCPUバウンドのため、ルーター側で `asyncio.to_thread` / `run_in_threadpool` を使い、イベントループをブロックしない

### 4. `src/services/analysis_service.py`

**責務**: デコード → スペクトログラム → (フォルマント) の実行順序を調停し、レスポンスモデルを組み立てる(`features` による分岐)

### 5. `src/api/analysis_router.py` / `src/api/dependencies.py`

**責務**: HTTP入出力(multipartの受け取り、サイズ上限、パラメーター検証)、APIキー検証、ドメイン例外 → HTTPエラーの変換

**実装の要点**:
- APIキーは `secrets.compare_digest` で比較(タイミング攻撃対策)
- ファイルサイズ上限は読み込みながら判定し、上限超過時は即座に 413
- **音声データ・解析結果をログ出力しない**(ログはリクエストID・音声長・処理時間・エラーコードのみ)

### 6. `src/config.py`

`pydantic-settings` の `Settings`: `api_key`(Secret Manager から環境変数で注入)、`max_upload_bytes=20MB`、`max_duration_s=120`、`allowed_origins` 等。

## コンポーネント設計(モバイル `mobile/src/`)

### 型(`types/`)

```typescript
/** 解析APIが返すスペクトログラム(表示用に量子化済み)。 */
interface SpectrogramData {
  timeFrames: number;
  freqBins: number;
  maxFrequencyHz: number;
  frameDurationMs: number;
  dbFloor: number;
  /** freqBins行×timeFrames列、行0=最高周波数。0〜255。 */
  values: Uint8Array;
}

/** F1/F2/F3 の時系列(Phase 2)。無声区間は null。 */
interface FormantTrack {
  timeStepMs: number;
  startMs: number;
  f1: (number | null)[];
  f2: (number | null)[];
  f3: (number | null)[];
}

interface AudioAnalysis {
  durationMs: number;
  spectrogram: SpectrogramData;
  formants: FormantTrack | null;
}

type AnalysisStatus = 'idle' | 'loading' | 'ready' | 'error';
type DisplayMode = 'waveform' | 'spectrogram';
```

エラー: `AnalysisError`(`code: 'network' | 'timeout' | 'unauthorized' | 'fileTooLarge' | 'audioTooLong' | 'unsupportedAudio' | 'server'`)

### 1. `services/AnalysisApiClient.ts`

**責務**: 解析APIの呼び出し(multipart送信、タイムアウト、レスポンス検証・base64 → `Uint8Array` 変換、HTTPエラー → `AnalysisError` 変換)

**実装の要点**:
- `fetch` + `FormData`(`{ uri, name, type }` 形式でファイルURIを渡す。ファイル全体をJSに読み込まない)、`AbortController` でタイムアウト(30秒)とキャンセル
- APIのURL・キーは `EXPO_PUBLIC_ANALYSIS_API_URL` / `EXPO_PUBLIC_ANALYSIS_API_KEY`(ビルド時に埋め込み)。**未設定の場合はスペクトログラム切替UIを表示しない**(バックエンドなしの開発・テストでも既存機能が壊れない)
- レスポンスの形状検証(`data` の長さ = `freqBins × timeFrames` 等)を純粋関数に切り出してユニットテストする
- `warmUp()`: `/healthz` を投げっぱなしで呼ぶ(失敗は無視)

### 2. `controllers/AnalysisController.ts`

**責務**: 練習音声・録音音声それぞれ(`AnalysisTarget = 'practice' | 'recording'`)の解析状態の管理、キャッシュ、キャンセル

**インターフェース**:
```typescript
class AnalysisController {
  analyze(target: AnalysisTarget, fileUri: string): Promise<void>; // キャッシュがあれば送信しない
  invalidate(target: AnalysisTarget): void; // 練習音声の差し替え・新規録音開始時。進行中のリクエストも中断
  getState(target: AnalysisTarget): AnalysisState; // { status, analysis, error }
  onStateChange(listener: (target: AnalysisTarget, state: AnalysisState) => void): () => void;
}
```

**実装の要点**:
- キャッシュキーは `fileUri`(録音は録音ごとにURIが変わる前提。変わらない場合は `Recording.id` を使う)
- 解析中に対象が差し替えられた場合、古いレスポンスは破棄する(リクエストキーの一致確認)
- 既存の2コントローラーと同様、他コントローラーを参照せず、`MainScreen` が調停する

### 3. `services/AnalysisConsentStore.ts`

**責務**: 「音声をサーバーへ送信することへの同意」の保存・取得。`expo-file-system`(既存依存)でアプリの document ディレクトリに小さなJSONを保存する(新しい依存は追加しない)

### 4. `services/spectrogramColormap.ts`(純粋関数)

`values(Uint8Array) → RGBA(Uint8Array)`。256エントリのルックアップテーブル(知覚的に均一な viridis 系、色覚多様性に配慮)で変換する。12.8万ピクセルで数ms程度の処理。

### 5. `services/formantPath.ts`(純粋関数、Phase 2)

`FormantTrack` + 表示サイズ → 描画座標の線分リスト(`null` で分割)。表示幅より点が多い場合は間引く。

### 6. `components/SpectrogramView.tsx`

**責務**: スペクトログラム(+フォルマント線)+ 周波数目盛り + 再生位置バーの描画、タップ/ドラッグによるシーク。`status` に応じてローディング・エラー(再試行ボタン)表示

**実装の要点**:
- `@shopify/react-native-skia` の `Canvas` + `Image`(`Skia.Image.MakeImage` で RGBA から画像を生成、`useMemo` で解析結果が変わった時のみ再生成)。**1セル = 1 Rect の描画はしない**(12.8万個の要素になるため)
- 再生位置バーは100ms間隔で更新されるため、画像部分とは分けて再描画コストを最小化する(`WaveformView` の `memo` と同じ考え方)
- シーク処理は `WaveformView` と共通化する(座標 → `positionMs` 変換を `hooks/useSeekResponder.ts` に切り出す)

### 7. `components/DisplayModeToggle.tsx`

「波形 / スペクトログラム」のセグメント切替(Phase 2 で「フォルマント」ON/OFF を追加)。各ペインのヘッダー行(「練習音声」「録音音声」ラベルの右側)に配置し、既存の flex 比率のレイアウトを崩さない。

### 8. `components/FormantReadout.tsx`(Phase 2)

現在の再生位置の F1/F2/F3 を「F1 520Hz / F2 1850Hz / F3 2600Hz」形式で表示(スペクトログラムエリア内の右上に半透明で重ねる)。`null` の場合は「—」。

### 9. `screens/MainScreen.tsx`(変更)

- ペインごとの `DisplayMode` を保持
- スペクトログラムへの切替時: 同意未取得なら確認ダイアログ → 同意後 `AnalysisController.analyze()`
- 練習音声のロード成功時・録音開始時に `invalidate()`。録音停止時は**自動再生を先に開始**し、解析は表示モードがスペクトログラムの場合のみその後に非同期で開始する(300ms要件を守る)
- アプリ起動時に `AnalysisApiClient.warmUp()`(同意済みの場合のみ)

## データフロー

### スペクトログラム表示(練習音声)
```
1. ユーザーが練習音声ペインで「スペクトログラム」をタップ
2. MainScreen: 同意済みか確認(未同意なら確認ダイアログ。拒否なら「波形」に戻す)
3. AnalysisController.analyze('practice', fileUri) → status: loading(SpectrogramViewにスピナー)
4. AnalysisApiClient: POST /api/v1/analysis(multipart、maxTimeFrames=表示幅の物理ピクセル数)
5. Backend: デコード → STFT → (フォルマント) → JSON
6. AnalysisApiClient: base64 → Uint8Array、形状検証 → AudioAnalysis
7. AnalysisController: キャッシュに保存 → status: ready
8. SpectrogramView: カラーマップ → Skia Image を描画。再生位置バー・シークは波形表示と同様に動作
```

### 録音してすぐ比較する(スペクトログラム表示中)
```
1. 録音ボタン → 練習音声を一時停止、AnalysisController.invalidate('recording')、録音開始
2. 録音停止 → Recording 確定 → 自動再生開始(従来どおり)
3. 録音ペインがスペクトログラム表示なら analyze('recording', recording.fileUri) を開始(再生と並行)
4. 解析完了次第スペクトログラムを表示(再生位置バーは再生中の位置に追従)
```

## エラーハンドリング戦略

### カスタムエラークラス

- モバイル: `AnalysisError`(`types/AnalysisError.ts`、上記 `code` を持つ)
- バックエンド: `AnalysisDomainError` 基底 + `UnsupportedAudioError` / `AudioTooLongError` / `AudioTooShortError` / `FileTooLargeError`(`src/errors.py`)。ルーターの例外ハンドラーでHTTPエラーに変換

### エラーハンドリングパターン

| 状況 | 表示(SpectrogramView内) | 他機能への影響 |
|------|-----------------------|---------------|
| オフライン・通信失敗・タイムアウト | 「解析サーバーに接続できませんでした」+ 再試行 | なし(波形・再生・録音は通常どおり) |
| 120秒超 | 「スペクトログラムは120秒以内の音声のみ表示できます」 | なし |
| 非対応音声 | 「この音声は解析できませんでした」 | なし |
| 401 / 500 | 「解析中にエラーが発生しました」+ 再試行 | なし |

解析は**付加機能**であり、失敗してもコア体験(再生・録音・比較再生)を止めない。これは波形生成失敗時に `EMPTY_WAVEFORM` で継続する既存方針と同じ。

## テスト戦略

### バックエンド(pytest、カバレッジ80%以上)
- `audio_decoder`: テスト時に合成したWAV/M4A(PyAVでエンコード)をデコードし、16kHzモノラルになること、破損バイト列で `UnsupportedAudioError`、長さ上限
- `spectrogram_service`: 1kHz正弦波で 1kHz付近の行が最大になること、形状(`freqBins × timeFrames`)、`maxTimeFrames` による最大値プーリング、無音で全0
- `formant_service`: 既知のフォルマント(例: F1=700Hz, F2=1200Hz)で合成した母音で、推定値が ±10% 以内。無音区間が `None`
- `analysis_router`: `httpx.AsyncClient` + `ASGITransport` で、正常系・401・413・415・422・400
- 音声のテストフィクスチャはバイナリをコミットせず、`conftest.py` で合成する

### モバイル(Vitest、カバレッジ80%以上)
- `AnalysisApiClient`: `fetch` をモックし、正常系のデコード・形状検証、各HTTPエラー → `AnalysisError.code`、タイムアウト
- `AnalysisController`: キャッシュヒット時に再送信しない、`invalidate` で進行中の結果を破棄、状態遷移
- `spectrogramColormap` / `formantPath`: 純粋関数の境界値
- `SpectrogramView` / `DisplayModeToggle` / `FormantReadout`: `react-test-renderer` + Skiaの軽量モック(`src/test/mocks/react-native-skia.ts`、`vitest.config.ts` でエイリアス)
- `MainScreen.integration.test.tsx`: 同意ダイアログ(同意/拒否)、表示切替 → 解析 → 描画、録音停止時に自動再生が解析より先に呼ばれること

### 実機・実環境
- Android 実機の録音(.m4a)をAPIに送ってデコードできること(**最優先**)
- Cloud Run 上での 10/30/60秒 の処理時間とコールドスタート時間の計測
- 実際の英語音声でスペクトログラム・フォルマントが妥当に見えること(Praat の表示と目視比較)

## 依存ライブラリ

### モバイル(`mobile/package.json`)

```json
{
  "dependencies": {
    "@shopify/react-native-skia": "(Expo SDK 57 の bundledNativeModules に準拠。npx expo install で導入)"
  }
}
```

ネイティブ依存の追加となるため、dev client の再ビルド(`android-dev-client-build.yml`)が必要。

### バックエンド(`backend/requirements.txt`、2026-09-26調査時点のバージョン。実装時に最新安定版で固定)

| パッケージ | 調査時バージョン | 用途 |
|-----------|----------------|------|
| fastapi / uvicorn[standard] | 最新安定版 | APIサーバー |
| python-multipart | 最新安定版 | multipart受信 |
| pydantic-settings | 最新安定版 | 設定 |
| librosa | 0.11.0 | STFT・dB変換 |
| praat-parselmouth | 0.4.7 | フォルマント・ピッチ・強度(Phase 2) |
| av (PyAV) | 18.1.0 | 音声デコード(FFmpeg同梱) |
| numpy / scipy | 2.4.6 / 1.17.1 | 数値計算(librosaの依存) |

開発用(`requirements-dev.txt`): pytest, pytest-asyncio, pytest-cov, httpx, ruff, mypy

## ディレクトリ構造

```
backend/
├── main.py                       # create_app()、ルーター登録、例外ハンドラー
├── pyproject.toml                # ruff / mypy / pytest 設定
├── requirements.txt
├── requirements-dev.txt
├── Dockerfile                    # 既存を置き換え(alembic実行を削除)
├── .dockerignore
├── src/
│   ├── __init__.py
│   ├── config.py
│   ├── errors.py
│   ├── api/
│   │   ├── __init__.py
│   │   ├── analysis_router.py
│   │   └── dependencies.py
│   ├── models/
│   │   ├── __init__.py
│   │   └── analysis.py           # Pydanticレスポンスモデル
│   └── services/
│       ├── __init__.py
│       ├── audio_decoder.py
│       ├── spectrogram_service.py
│       ├── formant_service.py    # Phase 2
│       └── analysis_service.py
└── tests/
    ├── conftest.py               # 合成音声フィクスチャ
    ├── api/test_analysis_router.py
    └── services/
        ├── test_audio_decoder.py
        ├── test_spectrogram_service.py
        ├── test_formant_service.py
        └── test_analysis_service.py

mobile/src/
├── components/
│   ├── SpectrogramView.tsx (+ .test.tsx)          # 新規
│   ├── DisplayModeToggle.tsx (+ .test.tsx)        # 新規
│   ├── FormantReadout.tsx (+ .test.tsx)           # 新規(Phase 2)
│   ├── WaveformView.tsx                           # シーク処理を hooks/ へ切り出し
│   ├── PracticePane.tsx / RecordingPane.tsx       # 表示切替を追加
├── controllers/
│   └── AnalysisController.ts (+ .test.ts)         # 新規
├── hooks/
│   └── useSeekResponder.ts (+ .test.ts)           # 新規(WaveformView/SpectrogramView共通)
├── services/
│   ├── AnalysisApiClient.ts (+ .test.ts)          # 新規
│   ├── AnalysisConsentStore.ts (+ .test.ts)       # 新規
│   ├── spectrogramColormap.ts (+ .test.ts)        # 新規
│   └── formantPath.ts (+ .test.ts)                # 新規(Phase 2)
├── types/
│   ├── SpectrogramData.ts / FormantTrack.ts / AudioAnalysis.ts
│   ├── AnalysisState.ts / DisplayMode.ts
│   └── AnalysisError.ts
└── test/mocks/react-native-skia.ts                # 新規

docs/operations/deploy-cloud-run.md                # 新規(Cloud Run デプロイ手順)
.github/workflows/backend-ci.yml                   # 不要な環境変数(OPENAI/JWT/DB)を整理
.github/workflows/backend-deploy.yml               # 新規(develop マージ時に Cloud Run へデプロイ)
```

## 実装の順序

1. **技術検証(最優先)**: Android実機の録音 .m4a と実際の練習音声MP3を PyAV でデコードできることをローカルで確認
2. バックエンド Phase 1(デコード → スペクトログラム → API → テスト → Docker)
3. Cloud Run へデプロイし、実環境で処理時間・コールドスタートを計測
4. モバイル Phase 1(型 → APIクライアント → コントローラー → 同意 → Skia描画 → ペイン統合)
5. 実機確認・Phase 1 の振り返り → **ユーザー確認後** Phase 2 へ
6. バックエンド Phase 2(フォルマント)→ モバイル Phase 2(重畳・数値表示)

## セキュリティ考慮事項

- **プライバシー方針の変更**: 音声をサーバーへ送るのはスペクトログラム表示を選んだ場合のみ、初回同意のうえで行う。サーバーは音声・解析結果を保存せず(メモリ上のみ)、ログにも出力しない。この方針を PRD・アーキテクチャ設計書に明記する
- **通信**: HTTPS のみ(Cloud Run の標準)
- **APIの保護(Phase 1)**: 静的APIキー(`X-API-Key`)+ Cloud Run の `max-instances`(例: 2)でコストの上限を固定。APIキーはアプリに埋め込まれるため抽出可能であり、**不正利用の完全な防止にはならない**(個人利用フェーズの割り切り)。一般公開を検討する段階で、Firebase App Check または OAuth(姉妹プロジェクト方式)へ移行する
- **入力検証**: ファイルサイズ20MB・音声長120秒の上限、パラメーター範囲チェック、デコードは PyAV(FFmpeg)に任せ、失敗は415で返す
- **APIキーの管理**: サーバー側は Secret Manager → 環境変数。モバイル側は EAS / Cloud Build の環境変数(リポジトリにコミットしない)

## パフォーマンス考慮事項

- サーバー: 解析はCPUバウンドのためスレッドプールで実行。Cloud Run は `cpu=1, memory=1Gi, concurrency=2, timeout=60s, max-instances=2, region=asia-northeast1`(個人利用の想定。コールドスタート対策は下記)
- **コールドスタート対策**: 既定は `min-instances=0`(アイドル時無課金)とし、アプリ起動時・同意済みなら `/healthz` でウォームアップする。それでも待ちが気になる場合は `min-instances=1` を検討する(レビュー論点4)
- 転送量: スペクトログラムは表示幅(最大2000列)× 128行の uint8 に間引いてから返す(60秒でも約150KB)。生のSTFT(60秒で約6000×257 float)は返さない
- 端末: 解析はスペクトログラム表示が選ばれた時のみ実行(遅延実行)し、結果はメモリにキャッシュ。Skia Image は解析結果が変わった時のみ生成し、再生位置バーの更新では再生成しない
- 録音停止 → 自動再生の300ms要件に影響させないため、解析開始は自動再生開始の後

## 将来の拡張性

- **Phase 3(発音診断)**: `formants` の時系列から区間ごとの代表値を計算し、ターゲット値と比較する処理を `backend/src/services/` に追加できる。音素アライメント(例: Montreal Forced Aligner や Whisper のタイムスタンプ)と組み合わせる必要がある
- **長尺音声**: 120秒超の練習音声は、再生位置周辺の区間のみを切り出して解析する方式(API に `startMs` / `endMs` を追加)で対応できる
- **リアルタイム表示**(スコープ外): Skia を採用しておくことで、将来 AnalyserNode のFFT結果を同じ `SpectrogramView` で描画できる
- **描画方式の切替**: Skia に問題が出た場合、API に `format=png` を追加し、`SpectrogramView` の中身を `<Image>` + react-native-svg に差し替える(代替案B)

## レビュー論点(ユーザー判断が必要な事項)

| # | 論点 | 推奨 | 他の選択肢 |
|---|------|------|-----------|
| 1 | プライバシー方針: 音声をサーバーへ送信してよいか | スペクトログラム表示時のみ・初回同意・サーバー保存なし | (送信不可なら本機能は実現困難。代替案C参照) |
| 2 | API保護方式 | Phase 1 は静的APIキー + max-instances 制限 | 最初から Firebase App Check / OAuth(実装コスト増) |
| 3 | 音声長の上限 | 120秒(サーバー処理約2〜2.5秒) | 60秒(安全側)/ 300秒(練習音声の長尺ファイル向け。処理約6秒) |
| 4 | コールドスタート対策 | min-instances=0 + アプリ起動時ウォームアップ | min-instances=1(常時課金、初回から約1〜4秒) |
| 5 | 描画ライブラリ | Skia(代替案A) | サーバーPNG + react-native-svg(代替案B、ネイティブ依存を増やさない) |
| 6 | フォルマント推定の上限周波数 | 5500Hz 固定(Phase 2 で精度を見て判断) | 男性/女性の設定を追加(5000/5500Hz) |
| 7 | 単語練習アプリへの分離 | **不要**(パフォーマンス上の制約なし) | — |
