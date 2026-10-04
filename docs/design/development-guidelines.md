# 開発ガイドライン (Development Guidelines)

> **対象プロジェクト**: Repeating Recorder
> **技術スタック**: React Native (TypeScript, Expo管理下) + (将来) FastAPI (Python)
> **最終更新**: 2026-09-20

---

## 目次

1. [基本原則](#基本原則)
2. [コーディング規約 — TypeScript](#コーディング規約--typescript)
3. [コーディング規約 — Python](#コーディング規約--python)
4. [Git 運用ルール](#git-運用ルール)
5. [テスト戦略](#テスト戦略)
6. [コードレビュープロセス](#コードレビュープロセス)
7. [品質自動化](#品質自動化)
8. [開発環境セットアップ](#開発環境セットアップ)

---

## 基本原則

### 1. 具体例を豊富に含める

抽象的なルールだけでなく、具体的なコード例を提示します。

```typescript
// ✅ 良い例: 役割が明確
const practicePlaybackController = new PracticePlaybackController();
const recordingController = new RecordingController();

// ❌ 悪い例: 曖昧
const controller = new Controller();
const manager = new Manager();
```

### 2. 理由を説明する

「なぜそうするのか」を明確にします。
例: エラーを無視しない → 問題の原因究明が困難になるため。予期されるエラーは適切に処理し、予期しないエラーは上位に伝播させてログに記録する。

### 3. 測定可能な基準を設定

| 指標 | 目標値 |
|------|--------|
| ユニットテスト カバレッジ | 80% 以上 (全指標) |
| 統合テスト カバレッジ | 主要フロー 100% |
| 関数の行数 | 50 行以内推奨、100 行以上はリファクタリング検討 |
| ファイルの行数 | 300 行以下推奨 |
| PR の変更行数 | 300 行以内推奨 |

---

## コーディング規約 — TypeScript

### 命名規則

#### 変数・関数

```typescript
// ✅ 良い例
const currentPositionMs = practicePlaybackController.getState().positionMs;
function startRecording(): Promise<void> {}
const isRecording = true;
const hasMicrophonePermission = false;

// ❌ 悪い例
const pos = controller.getState().positionMs;
function start(): Promise<void> {}
```

**原則**:
- 変数: `camelCase`、名詞または名詞句
- 関数: `camelCase`、動詞で始める
- 定数: `UPPER_SNAKE_CASE`
- Boolean: `is`, `has`, `should`, `can` で始める

#### クラス・インターフェース・型

```typescript
// クラス: PascalCase、名詞 + 役割接尾辞
class PracticePlaybackController {}
class RecordingController {}
class WaveformService {}

// インターフェース: PascalCase (I 接頭辞なし)
interface PracticeTrack {
  id: string;
  fileUri: string;
  durationMs: number;
  waveform: WaveformData;
}

// 型エイリアス: PascalCase
type PlaybackStatus = 'idle' | 'playing' | 'paused' | 'stopped';
type PlaybackRate = 0.5 | 0.75 | 1.0 | 1.25;
```

#### ファイル名

`repository-structure.md` の「ファイル配置規則」に準拠する。

| 種別 | 規則 | 例 |
|------|------|----|
| 画面コンポーネント | `PascalCase` + `Screen` 接尾辞 | `MainScreen.tsx` |
| UI 部品 | `PascalCase` | `WaveformView.tsx` |
| コントローラー | `PascalCase` + `Controller` 接尾辞 | `RecordingController.ts` |
| サービス | `PascalCase` + `Service` 接尾辞 | `WaveformService.ts` |
| 型定義 | `PascalCase` | `Recording.ts` |

### 型定義

```typescript
// ✅ 良い例: インターフェースで拡張可能なオブジェクト型
interface Recording {
  id: string;
  fileUri: string;
  durationMs: number;
  waveform: WaveformData;
  recordedAt: Date;
}

// 型エイリアス: ユニオン型・プリミティブ型
type PlaybackStatus = 'idle' | 'playing' | 'paused' | 'stopped';
type TrackId = string;
type Nullable<T> = T | null;

// ❌ 悪い例: any を多用
function handlePlaybackEvent(event: any): any {}
```

### コードフォーマット

- **インデント**: 2 スペース
- **行の長さ**: 最大 80 文字
- **セミコロン**: あり
- **クォート**: シングルクォート
- **末尾カンマ**: ES5 スタイル (配列・オブジェクト)

設定ファイル: `mobile/.prettierrc`(`repository-structure.md` 参照)

### 関数設計

**単一責務の原則**:

```typescript
// ✅ 良い例: 単一の責務
function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

// ❌ 悪い例: 複数の責務
function stopRecordingAndPlayAndUpdateUi(): void {
  // 録音停止 + 再生開始 + UI更新 が混在
}
```

**パラメータの数**: 3 つ以上はオブジェクトでまとめる:

```typescript
// ✅ 良い例
interface LoadTrackOptions {
  fileUri: string;
  targetWaveformSampleCount: number;
}
async function loadPracticeTrack(
  options: LoadTrackOptions
): Promise<PracticeTrack> {}

// ❌ 悪い例
async function loadPracticeTrack(
  fileUri: string,
  targetWaveformSampleCount: number,
  autoPlay: boolean,
  playbackRate: number
): Promise<PracticeTrack> {}
```

### エラーハンドリング

**カスタムエラークラス** (プロジェクト共通):

```typescript
class AudioLoadError extends Error {
  constructor(
    message: string,
    public fileUri: string,
    public cause?: Error
  ) {
    super(message);
    this.name = 'AudioLoadError';
  }
}

class PermissionDeniedError extends Error {
  constructor(public permission: 'microphone' | 'mediaLibrary') {
    super(`権限が許可されていません: ${permission}`);
    this.name = 'PermissionDeniedError';
  }
}
```

**エラーハンドリングパターン**:

```typescript
// ✅ 良い例: 適切なエラーハンドリング
async function handleRecordButtonPress(): Promise<void> {
  try {
    await recordingController.startRecording();
  } catch (error) {
    if (error instanceof PermissionDeniedError) {
      // マイク権限がない場合、ダイアログの「設定を開く」から
      // Linking.openSettings() でOSの権限設定画面へ直接遷移させる
      showPermissionDeniedDialog(error.permission);
      return;
    }
    // 予期しないエラーは上位に伝播してログに記録
    throw error;
  }
}

// ❌ 悪い例: エラーを無視
async function handleRecordButtonPress(): Promise<void> {
  try {
    await recordingController.startRecording();
  } catch {
    // エラーを無視 → 問題の原因究明が困難になる
  }
}
```

### 非同期処理

```typescript
// ✅ 良い例: async/await + 並列実行が可能な処理はPromise.all
async function loadPracticeTrackWithWaveform(
  fileUri: string
): Promise<PracticeTrack> {
  const [durationMs, waveform] = await Promise.all([
    audioEngine.getDuration(fileUri),
    waveformService.generate(fileUri, TARGET_WAVEFORM_SAMPLE_COUNT),
  ]);
  return { id: generateId(), fileUri, durationMs, waveform, loadedAt: new Date() };
}

// ❌ 悪い例: Promise チェーン + 不要な逐次実行
function loadPracticeTrackWithWaveform(fileUri: string): Promise<PracticeTrack> {
  return audioEngine
    .getDuration(fileUri)
    .then((durationMs) =>
      waveformService.generate(fileUri, TARGET_WAVEFORM_SAMPLE_COUNT)
    ); // durationMsを待つ必要がないのに逐次実行している
}
```

### コメント規約

**TSDoc 形式** (公開 API・複雑なロジック):

```typescript
/**
 * 録音を停止し、録音済みファイルのメタデータを返す。
 *
 * @returns 停止した録音のメタデータ(再生には別途 play() を呼び出す)
 * @throws {AudioLoadError} 録音ファイルの書き出しに失敗した場合
 */
async function stopRecording(): Promise<Recording> {}
```

**インラインコメント** (理由を説明):

```typescript
// ✅ 良い例: なぜそうするかを説明
// 録音ボタン押下時は練習音声を必ず一時停止する。
// 両方が同時に再生されるとリピーティング練習の妨げになるため。
await practicePlaybackController.pause();
await recordingController.startRecording();

// ❌ 悪い例: コードの内容を繰り返すだけ
// 練習音声を一時停止する
await practicePlaybackController.pause();
```

### Reactコンポーネント設計

**Props型は明示的なインターフェースで定義する**:

```typescript
// ✅ 良い例
interface WaveformViewProps {
  waveform: WaveformData;
  positionMs: number;
  durationMs: number;
  color: string;
}

function WaveformView({ waveform, positionMs, durationMs, color }: WaveformViewProps) {}

// ❌ 悪い例: インラインで肥大化・any混入
function WaveformView(props: any) {}
```

**コンポーネントは表示・入力の受け渡しに専念し、ロジックを持たない**(`repository-structure.md` の依存ルール参照):

```typescript
// ✅ 良い例: controllers/servicesに依存せず、propsとコールバックのみで動作
function RecordButton({ isRecording, onPress }: { isRecording: boolean; onPress: () => void }) {}

// ❌ 悪い例: コンポーネントが直接コントローラーを呼び出す
function RecordButton() {
  const controller = new RecordingController(); // コンポーネントがロジック層に直接依存している
}
```

**スタイル**: `StyleSheet.create()` でコンポーネントファイル内にコロケーションし、共有スタイルのみ `components/` 内の共通ファイルに切り出す。

**フック**: `eslint-plugin-react-hooks` の `rules-of-hooks` / `exhaustive-deps` を有効にし、`useEffect` の依存配列漏れを静的解析で検出する。

---

## コーディング規約 — Python

> Python/FastAPIバックエンドは、音響分析機能(Issue #11)の解析APIとして `backend/` に実装する(`docs/design/architecture.md`「音響分析機能」参照)。以下の規約を `backend/` の実装に適用する。音声解析固有のルールは本章末尾の「音声解析(バックエンド)固有のルール」を参照。

### 命名規則

```python
# 変数・関数: snake_case
recording_id = "abc123"
duration_seconds = 180

def fetch_recording_metadata(recording_id: str) -> RecordingMetadata: ...
def validate_audio_format(file_path: str) -> bool: ...

# Boolean: is_, has_, should_, can_ で始める
is_recording_saved = True
has_permission = False

# クラス・例外: PascalCase
class PronunciationConversionService: ...
class RecordingRepository: ...
class ValidationError(Exception): ...

# 定数: UPPER_SNAKE_CASE
MAX_RECORDING_DURATION_SECONDS = 300  # 5 分
SUPPORTED_AUDIO_FORMATS = ("mp3", "wav", "m4a")

# ファイル名: snake_case
# recording_service.py / recording_repository.py
```

### 型ヒント

全関数・メソッドに必須。`mypy --strict` 準拠:

```python
# ✅ 良い例: 明示的な型ヒント
async def get_recording(recording_id: str) -> Recording | None:
    return await recording_repository.find_by_id(recording_id)

# ❌ 悪い例: 型ヒントなし
async def get_recording(recording_id):
    return await recording_repository.find_by_id(recording_id)
```

**データモデルの使い分け**:

```python
from dataclasses import dataclass
from pydantic import BaseModel

# Pydantic: API リクエスト/レスポンス・バリデーション付き
class RecordingUploadRequest(BaseModel):
    user_id: str
    duration_seconds: int

class RecordingResponse(BaseModel):
    id: str
    created_at: datetime
    duration_seconds: int

# dataclass: 内部データ転送オブジェクト
@dataclass
class AudioConversionConfig:
    provider: str
    model: str
    target_voice: str
```

### 関数設計

```python
# ✅ 良い例: 単一の責務
async def calculate_recording_duration(
    started_at: datetime,
    ended_at: datetime,
) -> int:
    return int((ended_at - started_at).total_seconds())

# ❌ 悪い例: 複数の責務
async def stop_and_convert_and_save_recording(recording_id: str) -> dict:
    # 停止・変換・保存が混在
    ...
```

### エラーハンドリング

**カスタム例外クラス**:

```python
class ValidationError(Exception):
    def __init__(self, message: str, field: str, value: object) -> None:
        super().__init__(message)
        self.field = field
        self.value = value

class NotFoundError(Exception):
    def __init__(self, resource: str, resource_id: str) -> None:
        super().__init__(f"{resource} not found: {resource_id}")
        self.resource = resource
        self.resource_id = resource_id

class AudioProcessingError(Exception):
    def __init__(self, message: str, cause: Exception | None = None) -> None:
        super().__init__(message)
        self.__cause__ = cause
```

**エラーハンドリングパターン**:

```python
# ✅ 良い例
async def handle_recording_upload(
    user_id: str, audio: bytes
) -> Recording:
    try:
        recording = await recording_service.save(user_id, audio)
        return recording
    except NotFoundError:
        logger.warning("ユーザーが見つかりません: %s", user_id)
        raise
    except Exception as e:
        raise AudioProcessingError("録音の保存に失敗しました", cause=e) from e

# ❌ 悪い例: エラーを無視
async def handle_recording_upload(user_id: str, audio: bytes) -> Recording | None:
    try:
        return await recording_service.save(user_id, audio)
    except Exception:
        return None  # エラー情報が失われる
```

### 非同期処理

```python
import asyncio

# ✅ 良い例: asyncio.gather で並列実行
async def fetch_recording_details(
    recording_id: str,
) -> tuple[Recording, WaveformData]:
    recording, waveform = await asyncio.gather(
        recording_repository.find_by_id(recording_id),
        waveform_repository.find_by_recording_id(recording_id),
    )
    return recording, waveform

# ❌ 悪い例: 逐次実行
async def fetch_recording_details(recording_id: str):
    recording = await recording_repository.find_by_id(recording_id)  # 待つ
    waveform = await waveform_repository.find_by_recording_id(recording_id)  # 待つ
```

### docstring (Google style)

```python
async def convert_pronunciation(self, recording: Recording) -> Recording:
    """録音音声の発音をネイティブに近い形に変換する(P2機能)。

    Args:
        recording: 変換対象の録音データ。

    Returns:
        発音変換後の録音データ。

    Raises:
        AudioProcessingError: 変換処理に失敗した場合。
    """
```

### セキュリティ

**入力検証 (Pydantic)**:

```python
from pydantic import BaseModel, field_validator

class RecordingUploadRequest(BaseModel):
    user_id: str
    audio_format: str

    @field_validator("audio_format")
    @classmethod
    def validate_audio_format(cls, v: str) -> str:
        if v not in ("mp3", "wav", "m4a"):
            raise ValueError("audio_format は mp3/wav/m4a のいずれかである必要があります")
        return v
```

**機密情報の管理**:

```python
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    storage_bucket_url: str
    jwt_secret_key: str

    model_config = SettingsConfigDict(env_file=".env")

# ❌ 絶対にしない
JWT_SECRET_KEY = "super-secret-key"  # ハードコード禁止
```

### 音声解析(バックエンド)固有のルール

**1. CPUバウンドな解析処理はイベントループの外で実行する**

STFT・フォルマント推定は数百ms〜数秒かかる同期処理のため、`async def` のエンドポイント内で直接呼ぶと、その間ほかのリクエスト(`/health` を含む)が処理できなくなる。

```python
# ✅ 良い例: スレッドプールで実行
from starlette.concurrency import run_in_threadpool

@router.post("/api/v1/analysis")
async def analyze(file: UploadFile, ...) -> AnalysisResponse:
    audio_bytes = await read_limited(file, settings.max_upload_bytes)
    return await run_in_threadpool(analysis_service.analyze, audio_bytes, options)

# ❌ 悪い例: イベントループをブロックする
@router.post("/api/v1/analysis")
async def analyze(file: UploadFile, ...) -> AnalysisResponse:
    return analysis_service.analyze(await file.read(), options)
```

**2. サービスレイヤーは `numpy.ndarray` を入出力とし、FastAPI・HTTPに依存しない**

```python
# ✅ 良い例: 純粋な計算関数(単体テストで正弦波を渡して検証できる)
def compute_spectrogram(
    samples: npt.NDArray[np.float32],
    sample_rate: int,
    max_frequency_hz: int,
    max_time_frames: int,
) -> npt.NDArray[np.uint8]: ...

# ❌ 悪い例: サービスが UploadFile や HTTPException を扱う
def compute_spectrogram(file: UploadFile) -> JSONResponse: ...
```

**3. 音声データ・解析結果をディスクやログに残さない**(プライバシー方針。`architecture.md`「音響分析機能のデータ送信」)

```python
# ✅ 良い例: メタデータのみログに出す
logger.info("analysis done", extra={"duration_ms": duration_ms, "elapsed_ms": elapsed_ms})

# ❌ 悪い例
logger.debug(f"received audio: {audio_bytes[:100]!r}")
with open(f"/tmp/{uuid4()}.m4a", "wb") as f:  # 一時ファイルへの書き出しも禁止(PyAVはBytesIOで読める)
    f.write(audio_bytes)
```

**4. 信号処理のパラメーターは名前付き定数にし、単位を名前に含める**

```python
# ✅ 良い例
TARGET_SAMPLE_RATE_HZ = 16_000
STFT_WINDOW_LENGTH_SAMPLES = 400  # 25ms @16kHz
STFT_HOP_LENGTH_SAMPLES = 160     # 10ms @16kHz
DB_FLOOR = -80.0

# ❌ 悪い例: マジックナンバー
D = librosa.stft(y, n_fft=512, hop_length=160, win_length=400)
```

**5. APIキーの比較は `secrets.compare_digest` を使う**(`==` はタイミング攻撃の余地がある)

**6. JSONのキーは camelCase で返す**(モバイル側 TypeScript の命名に合わせる)

```python
from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel

class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

class SpectrogramResponse(CamelModel):
    time_frames: int        # JSONでは "timeFrames"
    max_frequency_hz: int   # JSONでは "maxFrequencyHz"
```

エンドポイントでは `response_model_by_alias=True`(FastAPIの既定)のまま使う。

---

## Git 運用ルール

> **PR作成時の注意**: 本リポジトリでは `gh pr create` が使えないため、`curl` + `GH_TOKEN` でPRを作成する。ベースブランチは常に `develop`。詳細は `CLAUDE.md` の「PR作成ルール」を参照。

### ブランチ戦略 (Git Flow)

```mermaid
gitGraph
    commit id: "init"
    branch develop
    checkout develop
    commit id: "setup"
    branch feature/practice-playback
    checkout feature/practice-playback
    commit id: "add-waveform-view"
    commit id: "add-playback-controller"
    checkout develop
    merge feature/practice-playback id: "merge-practice-playback"
    branch feature/recording
    checkout feature/recording
    commit id: "add-record-button"
    checkout develop
    merge feature/recording id: "merge-recording"
    checkout main
    merge develop id: "release-v1.0"
    commit id: "tag-v1.0" tag: "v1.0"
```

**ブランチ種別**:

| ブランチ | 役割 | マージ先 | マージ方法 |
|---------|------|---------|-----------|
| `main` | 本番リリース済みの安定版 | — | merge commit |
| `develop` | 次期リリースの開発統合 | `main` | merge commit |
| `feature/*` | 新機能開発 | `develop` | squash merge |
| `fix/*` | バグ修正 | `develop` | squash merge |
| `hotfix/*` | 本番緊急修正 | `main` + `develop` | merge commit |

**運用ルール**:
- `main` / `develop` への直接コミット禁止 → PR 必須
- `feature/*` / `fix/*` は `develop` から分岐し、完了後 PR で `develop` へマージ
- `claude/*` ブランチ(Claude Codeによる作業)も `develop` へマージする(CLAUDE.md「PR作成ルール」参照)

### コミットメッセージ規約 (Conventional Commits)

```
<type>(<scope>): <subject>

<body>

<footer>
```

**Type 一覧**:

| Type | 用途 | バージョン影響 |
|------|------|-------------|
| `feat` | 新機能 | minor up |
| `fix` | バグ修正 | patch up |
| `docs` | ドキュメント | なし |
| `style` | フォーマット (動作変更なし) | なし |
| `refactor` | リファクタリング | なし |
| `perf` | パフォーマンス改善 | patch up |
| `test` | テスト追加・修正 | なし |
| `chore` | ビルド・依存関係更新 | なし |

**良いコミットメッセージの例**:

```
feat(recording): 録音ボタン押下で練習音声を自動一時停止する機能を追加

録音開始時に練習用音声と自分の発話が同時に再生されないよう、
録音ボタン押下時に練習音声を自動的に一時停止するようにしました。

実装内容:
- MainScreen で録音開始前に practicePlaybackController.pause() を呼び出す
- RecordingController.startRecording() を呼び出して録音開始
- 録音停止後は自動的に再生を開始する

Closes #12
```

### プルリクエストテンプレート

```markdown
## 変更の種類
- [ ] 新機能 (feat)
- [ ] バグ修正 (fix)
- [ ] リファクタリング (refactor)
- [ ] ドキュメント (docs)
- [ ] その他 (chore)

## 変更内容
### 何を変更したか
<!-- 簡潔な説明 -->

### なぜ変更したか
<!-- 背景・理由 -->

### どのように変更したか
- 変更点 1
- 変更点 2

## テスト
- [ ] ユニットテスト追加
- [ ] 手動テスト実施(実機/シミュレータ)
- [ ] 全テストがパス (`npm test`)

## 関連 Issue
Closes #[番号]
```

**PR 作成前のチェックリスト**:
- [ ] 全テストがパス
- [ ] Lint エラーがない
- [ ] 型チェックがパス
- [ ] セルフレビュー実施済み
- [ ] PR の変更行数が 300 行以内

---

## テスト戦略

### テストピラミッド

```mermaid
graph TD
    E2E["E2E テスト (10%)\n遅い・高コスト\n実機での手動確認中心"]
    Integration["統合テスト (20%)\n画面 + コントローラーの連携"]
    Unit["ユニットテスト (70%)\n速い・低コスト\nコントローラー・サービス単体"]

    E2E --> Integration --> Unit
```

**カバレッジ目標**:

| 対象 | フレームワーク | 目標 |
|------|-------------|------|
| TypeScript (Controller / Service) | Vitest | branches/functions/lines/statements 80% 以上 |
| React Native コンポーネント | React Native Testing Library | 80% 以上 |
| Python (将来のバックエンド) | pytest + pytest-asyncio | 80% 以上 |

### TypeScript テスト (Vitest)

**Given-When-Then パターン**:

```typescript
describe('WaveformService', () => {
  describe('generate', () => {
    it('音声ファイルから指定本数のピークデータを生成する', async () => {
      // Given: 準備
      const service = new WaveformService(mockAudioDecoder);
      mockAudioDecoder.decode.mockResolvedValue(rawAmplitudesFixture);

      // When: 実行
      const result = await service.generate('file://practice.mp3', 150);

      // Then: 検証
      expect(result.peaks).toHaveLength(150);
      expect(Math.max(...result.peaks)).toBeLessThanOrEqual(1.0);
    });

    it('録音ファイルが存在しない場合はAudioLoadErrorをスローする', async () => {
      // Given: 準備
      const service = new WaveformService(mockAudioDecoder);
      mockAudioDecoder.decode.mockRejectedValue(new Error('file not found'));

      // When/Then: 実行と検証
      await expect(
        service.generate('file://missing.mp3', 150)
      ).rejects.toThrow(AudioLoadError);
    });
  });
});
```

**モックの作成**:

```typescript
const mockAudioDecoder: AudioDecoder = {
  decode: vi.fn(),
};

beforeEach(() => {
  vi.clearAllMocks();
});
```

### Python テスト (pytest、バックエンド)

**クラスベース + Given-When-Then パターン**:

> `pyproject.toml` (または `pytest.ini`) で `asyncio_mode = "auto"` を設定し、非同期テストに `@pytest.mark.asyncio` を個別に付与しなくても済むようにする(下記コード例はこの前提)。

```python
import pytest
from unittest.mock import AsyncMock

class TestRecordingService:
    async def test_save_returns_recording_with_valid_data(
        self, recording_service: RecordingService
    ) -> None:
        # Given: 準備
        user_id = "user-123"
        audio = b"dummy-audio-bytes"

        # When: 実行
        result = await recording_service.save(user_id, audio)

        # Then: 検証
        assert result.id is not None
        assert result.user_id == "user-123"

    async def test_save_raises_validation_error_for_unsupported_format(
        self, recording_service: RecordingService
    ) -> None:
        # Given: 準備
        invalid_audio = b""  # 空データ

        # When / Then: 実行と検証
        with pytest.raises(ValidationError):
            await recording_service.save("user-123", invalid_audio)
```

**フィクスチャ**:

```python
@pytest.fixture
def mock_recording_repository() -> AsyncMock:
    repo = AsyncMock(spec=RecordingRepository)
    return repo

@pytest.fixture
async def recording_service(
    mock_recording_repository: AsyncMock,
) -> RecordingService:
    return RecordingService(repository=mock_recording_repository)
```

**音声のテストデータは合成して作る**(バイナリファイルをリポジトリにコミットしない):

```python
@pytest.fixture
def sine_1khz() -> npt.NDArray[np.float32]:
    t = np.arange(16_000) / 16_000  # 1秒
    return (0.5 * np.sin(2 * np.pi * 1_000 * t)).astype(np.float32)

class TestComputeSpectrogram:
    def test_peak_row_matches_input_frequency(
        self, sine_1khz: npt.NDArray[np.float32]
    ) -> None:
        # Given: 1kHzの正弦波、上限5kHz・128行
        # When: 実行
        result = compute_spectrogram(sine_1khz, 16_000, 5_000, 100)
        # Then: 1kHz に対応する行(行0=5kHz)のエネルギーが最大
        peak_row = int(result.mean(axis=1).argmax())
        expected_row = round((1 - 1_000 / 5_000) * 127)
        assert abs(peak_row - expected_row) <= 2
```

M4A/MP3 のデコードテストは、テスト内で PyAV を使って合成音声をエンコードしてから入力する。

### 統合テスト (主要フロー)

以下のフローは統合テストで 100% カバーする(`docs/design/functional-design.md` のユースケース参照):

| テストシナリオ | ファイル |
|-------------|---------|
| 練習音声の読み込み → 再生 → シーク → 速度変更 | `MainScreen.integration.test.tsx` |
| 録音ボタン押下 → 練習音声自動一時停止 → 録音 → 停止 → 自動再生 | `MainScreen.integration.test.tsx` |
| マイク権限拒否時のエラーハンドリング | `MainScreen.integration.test.tsx` |
| 表示切替 → 送信同意(同意/拒否)→ 解析 → スペクトログラム描画、解析失敗時にコア機能が継続すること(音響分析機能) | `MainScreen.integration.test.tsx` |
| 録音停止時に自動再生が解析より先に開始されること(音響分析機能) | `MainScreen.integration.test.tsx` |
| 解析APIの正常系・エラーコード(401/413/415/422/400) | `backend/tests/api/test_analysis_router.py` |

---

## コードレビュープロセス

### レビューの目的

1. **品質保証**: バグの早期発見
2. **知識共有**: チーム全体でコードベースを理解
3. **学習機会**: ベストプラクティスの共有

### レビュアー向けガイド

**優先度を明示**:

```markdown
[必須] 信頼性: 録音停止時にファイルのcloseを待たずに再生を開始しています
[推奨] パフォーマンス: 波形の間引き処理を再生中に毎フレーム実行しています。ロード時の一度きりの計算に変更してください
[提案] 可読性: `ctrl` → `practicePlaybackController` のほうが意図が明確です
[質問] この処理の実行タイミングについて教えてください
```

**建設的なフィードバック**:

```markdown
# ✅ 良い例
この実装だと、録音停止直後に自動再生を開始した際、ファイル書き込みが
完了する前に再生が始まりエラーになる可能性があります。
stopRecording() の完了(Promise解決)を待ってから play() を呼ぶ形にしてはどうでしょうか？

# ❌ 悪い例
このコードは良くないです。
```

**ポジティブなフィードバックも**:

```markdown
✨ 権限拒否時のエラーハンドリングが丁寧で、設定画面への導線まで考慮されていますね！
👍 テストケースがエッジケース(空の波形データ等)までカバーされています
```

### レビュイー向けガイド

1. **セルフレビューを実施** — PR 作成前に自分でコードを見直す
2. **小さな PR を心がける** — 1 PR = 1 機能、変更行数 300 行以内
3. **説明を丁寧に** — なぜこの実装にしたか、検討した代替案を記載

### レビュー時間の目安

| PR の規模 | 変更行数 | 目安時間 |
|---------|---------|---------|
| 小規模 | 100 行以下 | 15 分 |
| 中規模 | 100–300 行 | 30 分 |
| 大規模 | 300 行以上 | 1 時間以上 → 分割を検討 |

### レビューポイント チェックリスト

**機能性**:
- [ ] 要件を満たしているか(PRDの受け入れ条件を確認)
- [ ] エッジケースが考慮されているか(空の音声、極端に短い/長い録音等)
- [ ] エラーハンドリングが適切か

**可読性**:
- [ ] 命名が明確か
- [ ] コメントが理由を説明しているか

**保守性**:
- [ ] 重複コードがないか
- [ ] 責務が明確に分離されているか (`architecture.md` / `repository-structure.md` の依存ルール準拠)

**セキュリティ・プライバシー**:
- [ ] 録音データが端末外(ネットワーク等)へ送信されていないか(MVP方針)
- [ ] マイク・ファイルアクセス権限の要求タイミングが適切か
- [ ] 機密情報がハードコードされていないか

---

## 品質自動化

### 採用ツール

| ツール | バージョン | 役割 |
|--------|-----------|------|
| ESLint + @typescript-eslint | ^9.0 + ^8.0 | TypeScript 静的解析 |
| Prettier | ^3.2 | TypeScript コードフォーマット |
| TypeScript Compiler (tsc) | ~5.3 | 型チェック |
| Vitest | ^2.0 | TypeScript テスト・カバレッジ |
| Husky | ^9.0 | Git フック |
| lint-staged | ^15.2 | ステージングファイルのみに Lint 適用 |
| ruff (将来のバックエンド) | TBD(実装着手時に決定) | Python Lint + フォーマット |
| mypy (将来のバックエンド) | TBD(実装着手時に決定) | Python 静的型チェック |
| pytest + pytest-asyncio (将来のバックエンド) | TBD(実装着手時に決定) | Python テスト |

### Pre-commit フック (Husky)

コミット前に自動実行:

```bash
# .husky/pre-commit
npx lint-staged       # TypeScript: ESLint --fix + Prettier --write
npm run typecheck     # TypeScript: tsc --noEmit
```

```json
// mobile/package.json (lint-staged 設定)
{
  "lint-staged": {
    "*.{ts,tsx}": ["eslint --fix", "prettier --write"]
  }
}
```

> **重要 (Python)**: HuskyはTypeScriptのみ自動チェックする。将来 `backend/` にPythonコードを追加した場合、コミット前に手動で `ruff format` / `ruff check` を実行すること(CLAUDE.md参照)。

### CI/CD (GitHub Actions)

`mobile/` と `backend/` はそれぞれ独立したワークフローファイルに分け、`paths` フィルタで**該当ディレクトリに変更があるPRのみ**実行する。これにより、ドキュメントのみの変更や、まだ実装が存在しないディレクトリに対してCIが不必要に(あるいは実装前提のコマンドが失敗して)赤くなることを防ぐ。

```yaml
# .github/workflows/mobile-ci.yml
name: Mobile CI
on:
  pull_request:
    branches: [develop, main]
    paths:
      - 'mobile/**'

jobs:
  mobile-ci:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: mobile
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '24'
          cache: npm
          cache-dependency-path: mobile/package-lock.json
      - run: npm ci
      - run: npm run lint
      - run: npm run typecheck
      - run: npm run test:coverage
```

```yaml
# .github/workflows/backend-ci.yml
name: Backend CI
on:
  pull_request:
    branches: [develop, main]
    paths:
      - 'backend/**'

jobs:
  backend-ci:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: backend
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: '3.12'
      - run: pip install -r requirements.txt -r requirements-dev.txt
      - run: ruff check src main.py
      - run: ruff format --check src main.py
      - run: mypy src main.py
      - run: pytest --cov=src --cov-fail-under=80
```

> **重要**: `paths` フィルタにより、変更のあるディレクトリのCIのみがPRごとに実行される。`backend/` は音響分析機能の Phase 1 でコードを追加した時点で Backend CI が有効になる。現在の `backend-ci.yml` には本バックエンドで使わない環境変数(`OPENAI_API_KEY` / `JWT_SECRET_KEY` / `DATABASE_URL`)が定義されているため、Phase 1 で `ANALYSIS_API_KEY` 等に整理する。
>
> **Skia を使うコンポーネントのテスト**: `react-native-svg` と同様に、`src/test/mocks/react-native-skia.ts` の軽量モックを `vitest.config.ts` でエイリアスし、`react-test-renderer` で描画内容(props)を検証する。

---

## 開発環境セットアップ

> 📌 実機/エミュレータでの起動・デバッグ手順まで含めたローカル環境構築の詳細な手順書は `docs/operations/setup.md` を参照。本節は規約としての要点のみを記載する。

### 必要なツール

| ツール | バージョン | 用途 |
|--------|-----------|------|
| Node.js | v24.11.0 (LTS) | TypeScript 実行環境 |
| Python | 3.12+ | (将来の) バックエンド実行環境 |
| VS Code | 最新版 | IDE (Dev Container 推奨) |
| Dev Container extension | 最新版 | コンテナ開発環境 |

### セットアップ手順

#### Dev Container を使う場合 (推奨)

```bash
# 1. リポジトリのクローン
git clone <repo-url>
cd RepeatingRecoder

# 2. VS Code で開き、Dev Container を起動
code .
# コマンドパレット → "Dev Containers: Reopen in Container"

# Dev Container 内で自動実行:
# - Node.js v24.11.0 インストール
# - Python 3.12 インストール
# - Claude Code インストール
```

#### ローカル環境

```bash
# Git フック セットアップ (ルート)
npm install  # ルートの Husky をインストール (初回のみ)

# Node.js 依存関係 (mobile/)
cd mobile
npm ci  # package-lock.json から厳密にインストール

# Python 依存関係 (backend/ — 音響分析機能 Phase 1 以降)
cd backend
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
ANALYSIS_API_KEY=local-key uvicorn main:app --reload --host 0.0.0.0 --port 8080   # ローカル起動(APIキーは必須)

# モバイルからローカルの解析APIに接続する場合(mobile/.env.local。コミットしない)
# EXPO_PUBLIC_ANALYSIS_API_URL=http://<PCのLAN IP>:8080
# EXPO_PUBLIC_ANALYSIS_API_KEY=local-key(上の ANALYSIS_API_KEY と同じ値)
# 詳細: docs/operations/deploy-cloud-run.md「ローカルでの起動」「モバイルアプリへの設定」
```

> **`npm ci` vs `npm install` の使い分け**:
>
> | コマンド | 用途 |
> |---------|------|
> | `npm ci` | **推奨**: CI/CD・クリーンインストール時。`package-lock.json` を書き換えない |
> | `npm install` | 新しいパッケージを追加するとき (`npm install <pkg>`) |
> | `npm install` (引数なし) | **通常は非推奨**: `package-lock.json` が意図せず書き換えられる可能性がある。ただし root の Husky 初期セットアップのみ例外 |
>
> **⚠️ React Native / Expo パッケージを追加するときは `npx expo install` を使うこと**(本プロジェクトはExpo管理下で開発する。`docs/design/architecture.md` の「開発方式: Expo管理下 (managed workflow) を採用」参照):
>
> `npm install <pkg>` は npm の最新バージョンを取得するが、Expo SDK との互換バージョンとは異なる場合がある。
> `npx expo install` は `bundledNativeModules.json` を参照して Expo SDK と互換性のあるバージョンを自動選択するため、
> Metro Bundler や Native モジュールの依存解決エラーを防げる。
>
> ```bash
> # ✅ 良い例: Expo 互換バージョンが自動選択される
> cd mobile
> npx expo install react-native-svg
>
> # ❌ 悪い例: npm 最新版が入り Expo と非互換になる可能性がある
> npm install react-native-svg
> ```
>
> `package-lock.json` の意図しない変更を防ぐため、依存関係のインストールには **`npm ci`** を使用すること。

> **サードパーティライブラリへのパッチ(`patch-package`)**:
>
> Expo SDK が指定するバージョンのライブラリに不具合があり、修正済みのバージョンに上げられない場合に限り、`patch-package` で修正を当てる。
>
> - パッチは `mobile/patches/<パッケージ名>+<バージョン>.patch` に置き、`postinstall`(`npm ci` の後に自動実行)で適用する。ローカル・CI・Cloud Build のいずれでも同じように当たる
> - 当てるのは、上流(ライブラリ本体)で修正済みの内容のバックポートに限る。独自の機能追加はしない
> - パッチを当てたファイルには、上流の修正版がどれかをコメントで残す
> - ライブラリのバージョンを上げたら、パッチを必ず見直す(パッチファイル名のバージョンと合わないと `npm ci` で警告が出る。修正箇所のコードが変わっていればパッチの適用自体が失敗し、`npm ci` がエラーになる)。上げた先で修正済みならパッチを削除し、未修正なら新しいバージョンに合わせて作り直す
> - 現在のパッチ一覧と作り直し方は `docs/operations/setup.md`「サードパーティライブラリへのパッチ」を参照

### 開発コマンド

#### TypeScript (モバイル、`mobile/` 配下で実行)

```bash
npm run dev          # 開発 (watch モード / Metro起動)
npm run typecheck    # 型チェック
npm run lint         # Lint
npm run format       # フォーマット
npm test             # テスト (single run)
npm run test:watch   # テスト (watch モード)
npm run test:coverage # テスト + カバレッジレポート
```

#### Python (将来のバックエンド、`backend/` 配下で実行)

```bash
ruff check src/              # Lint
ruff check --fix src/        # Lint 自動修正
ruff format src/             # フォーマット
mypy src/                    # 型チェック
pytest                       # テスト
pytest --cov=src --cov-fail-under=80  # テスト + カバレッジ (80% 以上必須)
```

### 推奨 VS Code 拡張機能

- **ESLint** — TypeScript Lint リアルタイム表示
- **Prettier** — 保存時自動フォーマット
- **React Native Tools** — デバッグ・IntelliSense
- **Pylance / Pyright** — Python 型チェック(将来のバックエンド用)
- **Ruff** — Python Lint / フォーマット(将来のバックエンド用)
- **GitLens** — Git 履歴・blame 表示

---

## 実装完了前チェックリスト

### TypeScript

- [ ] 命名が明確で一貫している (camelCase / PascalCase)
- [ ] 関数が単一の責務を持っている
- [ ] 型注釈が適切に記載されている (不要な `any` を使っていない。ESLintの `no-explicit-any` は警告レベルのため、使う場合は理由をコメントで明記する)
- [ ] エラーハンドリングが実装されている
- [ ] 機密情報がハードコードされていない
- [ ] `npm run typecheck` がパスする
- [ ] `npm run lint` がパスする
- [ ] `npm test` がパスする (カバレッジ 80% 以上)

### Python (バックエンド)

- [ ] 全関数・メソッドに型ヒントが付与されている
- [ ] `mypy src/` がパスする
- [ ] `ruff check src/` がパスする
- [ ] `pytest --cov=src --cov-fail-under=80` がパスする
- [ ] `pyproject.toml`/`pytest.ini` で `asyncio_mode = "auto"` が設定されている(個別テストへの `@pytest.mark.asyncio` 付与は不要)
- [ ] `ruff format --check src main.py` がパスする
- [ ] CPUバウンドな解析処理を `run_in_threadpool` / `asyncio.to_thread` で実行している
- [ ] 音声データ・解析結果をディスク・ログに出力していない
- [ ] 音声のテストデータをコミットせず、テスト内で合成している

### 共通

- [ ] `architecture.md` / `repository-structure.md` の依存関係ルールに準拠している
- [ ] PR の変更行数が 300 行以内 (超える場合は分割を検討)
- [ ] コミットメッセージが Conventional Commits に従っている
