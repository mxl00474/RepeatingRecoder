# 開発ガイドライン (Development Guidelines)

> **対象プロジェクト**: VoiceTranscript
> **技術スタック**: React Native (TypeScript) + FastAPI (Python)
> **最終更新**: 2026-02-26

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
const aiCharacterEngine = new ApiCharacterEngine();
const conversationStore = useConversationStore();

// ❌ 悪い例: 曖昧
const engine = new Engine();
const store = useStore();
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
const userAccessToken = await authStore.getAccessToken();
function sendVoiceMessage(audioBlob: Blob): Promise<CharacterResponse> {}
const isRecording = true;
const hasPermission = false;

// ❌ 悪い例
const token = await auth.get();
function send(blob: Blob): Promise<any> {}
```

**原則**:
- 変数: `camelCase`、名詞または名詞句
- 関数: `camelCase`、動詞で始める
- 定数: `UPPER_SNAKE_CASE`
- Boolean: `is`, `has`, `should`, `can` で始める

#### クラス・インターフェース・型

```typescript
// クラス: PascalCase、名詞
class ApiCharacterEngine implements AICharacterEngine {}
class ConversationStore {}

// インターフェース: PascalCase (I 接頭辞なし)
interface AICharacterEngine {
  startSession(): Promise<void>;
  sendVoice(audioBlob: Blob): Promise<CharacterResponse>;
  sendText(text: string): Promise<CharacterResponse>;
}

// 型エイリアス: PascalCase
type InputMode = 'voice' | 'text';
type TaskStatus = 'todo' | 'in_progress' | 'completed';
```

#### ファイル名

| 種別 | 規則 | 例 |
|------|------|----|
| クラス・コンポーネント | `PascalCase` | `ChatHistory.tsx` |
| ストア・ユーティリティ | `camelCase` | `authStore.ts` |
| 型定義 | `camelCase` | `conversation.ts` |

### 型定義

```typescript
// ✅ 良い例: インターフェースで拡張可能なオブジェクト型
interface ConversationSession {
  id: string;
  userId: string;
  startedAt: Date;
  entries: ChatEntry[];
}

// 型エイリアス: ユニオン型・プリミティブ型
type InputMode = 'voice' | 'text';
type UserId = string;
type Nullable<T> = T | null;

// ❌ 悪い例: any を多用
function handleResponse(data: any): any {}
```

### コードフォーマット

- **インデント**: 2 スペース
- **行の長さ**: 最大 80 文字
- **セミコロン**: あり
- **クォート**: シングルクォート
- **末尾カンマ**: ES5 スタイル (配列・オブジェクト)

設定ファイル: `mobile/.prettierrc`（`mobile/` ディレクトリ作成後に配置。`repository-structure.md` 参照）

### 関数設計

**単一責務の原則**:

```typescript
// ✅ 良い例: 単一の責務
function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

// ❌ 悪い例: 複数の責務
function processAndDisplayConversation(session: ConversationSession): void {
  // 計算 + フォーマット + 表示 が混在
}
```

**パラメータの数**: 3 つ以上はオブジェクトでまとめる:

```typescript
// ✅ 良い例
interface SendMessageOptions {
  sessionId: string;
  text: string;
  mode: InputMode;
}
async function sendMessage(options: SendMessageOptions): Promise<AIMessage> {}

// ❌ 悪い例
async function sendMessage(
  sessionId: string,
  text: string,
  mode: InputMode,
  retryCount: number
): Promise<AIMessage> {}
```

### エラーハンドリング

**カスタムエラークラス** (プロジェクト共通):

```typescript
class NetworkError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public cause?: Error
  ) {
    super(message);
    this.name = 'NetworkError';
  }
}

class ValidationError extends Error {
  constructor(
    message: string,
    public field: string,
    public value: unknown
  ) {
    super(message);
    this.name = 'ValidationError';
  }
}
```

**エラーハンドリングパターン**:

```typescript
// ✅ 良い例: 適切なエラーハンドリング
async function startConversation(sessionId: string): Promise<void> {
  try {
    await aiEngine.startSession();
  } catch (error) {
    if (error instanceof NetworkError) {
      // オフライン時はテキストモードへフォールバック
      conversationStore.setFallbackMode(true);
      return;
    }
    // 予期しないエラーは上位に伝播
    throw error;
  }
}

// ❌ 悪い例: エラーを無視
async function startConversation(sessionId: string): Promise<void> {
  try {
    await aiEngine.startSession();
  } catch {
    // エラーを無視 → 問題の原因究明が困難になる
  }
}
```

### 非同期処理

```typescript
// ✅ 良い例: async/await
async function fetchConversationHistory(
  sessionId: string
): Promise<ChatEntry[]> {
  const [userMessages, aiMessages] = await Promise.all([
    sessionApi.getUserMessages(sessionId),
    sessionApi.getAIMessages(sessionId),
  ]);
  return mergeAndSort(userMessages, aiMessages);
}

// ❌ 悪い例: Promise チェーン + 逐次実行
function fetchHistory(sessionId: string): Promise<ChatEntry[]> {
  return sessionApi
    .getUserMessages(sessionId)
    .then((msgs) => sessionApi.getAIMessages(sessionId)); // 逐次実行で遅い
}
```

### コメント規約

**TSDoc 形式** (公開 API・複雑なロジック):

```typescript
/**
 * Push-to-Talk で録音した音声を AI に送信し、返答を取得する。
 *
 * @param audioBlob - 録音済み音声データ
 * @returns AI キャラクターの返答（英語テキスト + 日本語翻訳 + 音声）
 * @throws {NetworkError} ネットワークエラーの場合
 * @throws {ValidationError} 音声データが不正な場合
 */
async function sendVoice(audioBlob: Blob): Promise<CharacterResponse> {}
```

**インラインコメント** (理由を説明):

```typescript
// ✅ 良い例: なぜそうするかを説明
// OpenAI Realtime API はセッションあたりの接続を 1 つに制限するため、
// 既存セッションを終了してから新規接続する
await engine.endSession();
await engine.startSession();

// ❌ 悪い例: コードの内容を繰り返すだけ
// セッションを終了する
await engine.endSession();
```

---

## コーディング規約 — Python

### 命名規則

```python
# 変数・関数: snake_case
user_id = "abc123"
session_duration = 180

def fetch_conversation_history(session_id: str) -> list[ChatEntry]: ...
def validate_audio_data(audio: bytes) -> bool: ...

# Boolean: is_, has_, should_, can_ で始める
is_session_active = True
has_permission = False

# クラス・例外: PascalCase
class OpenAICharacterEngine(CharacterEngine): ...
class SessionService: ...
class ValidationError(Exception): ...

# 定数: UPPER_SNAKE_CASE
MAX_SESSION_DURATION_SECONDS = 1800  # 30 分
DEFAULT_INPUT_MODE = "voice"

# ファイル名: snake_case
# auth_service.py / session_repository.py
```

### 型ヒント

全関数・メソッドに必須。`mypy --strict` 準拠:

```python
# ✅ 良い例: 明示的な型ヒント
async def get_user(user_id: str) -> User | None:
    return await user_repository.find_by_id(user_id)

async def create_session(user: User, config: SessionConfig) -> ConversationSession:
    ...

# ❌ 悪い例: 型ヒントなし
async def get_user(user_id):
    return await user_repository.find_by_id(user_id)
```

**データモデルの使い分け**:

```python
from dataclasses import dataclass
from pydantic import BaseModel

# Pydantic: API リクエスト/レスポンス・バリデーション付き
class SessionCreateRequest(BaseModel):
    user_id: str
    input_mode: str = "voice"

class SessionResponse(BaseModel):
    id: str
    started_at: datetime
    message_count: int

# dataclass: 内部データ転送オブジェクト
@dataclass
class CharacterConfig:
    provider: str
    model: str
    language: str = "en-US"
```

### 関数設計

```python
# ✅ 良い例: 単一の責務
async def calculate_session_duration(
    started_at: datetime,
    ended_at: datetime,
) -> int:
    return int((ended_at - started_at).total_seconds())

# ❌ 悪い例: 複数の責務
async def end_session_and_calculate_and_save(session_id: str) -> dict:
    # 終了・計算・保存が混在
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

class AIEngineError(Exception):
    def __init__(self, message: str, cause: Exception | None = None) -> None:
        super().__init__(message)
        self.__cause__ = cause
```

**エラーハンドリングパターン**:

```python
# ✅ 良い例
async def handle_voice_message(
    session_id: str, audio: bytes
) -> AIMessage:
    try:
        response = await character_engine.process_voice(audio)
        return await session_service.save_ai_message(session_id, response)
    except NotFoundError:
        logger.warning("セッションが見つかりません: %s", session_id)
        raise
    except Exception as e:
        raise AIEngineError("音声処理に失敗しました", cause=e) from e

# ❌ 悪い例: エラーを無視
async def handle_voice_message(session_id: str, audio: bytes) -> AIMessage | None:
    try:
        response = await character_engine.process_voice(audio)
        return await session_service.save_ai_message(session_id, response)
    except Exception:
        return None  # エラー情報が失われる
```

### 非同期処理

```python
import asyncio

# ✅ 良い例: asyncio.gather で並列実行
async def fetch_session_details(
    session_id: str,
) -> tuple[ConversationSession, list[UserMessage], list[AIMessage]]:
    session, user_msgs, ai_msgs = await asyncio.gather(
        session_repository.find_by_id(session_id),
        message_repository.find_user_messages(session_id),
        message_repository.find_ai_messages(session_id),
    )
    return session, user_msgs, ai_msgs

# ❌ 悪い例: 逐次実行
async def fetch_session_details(session_id: str):
    session = await session_repository.find_by_id(session_id)  # 待つ
    user_msgs = await message_repository.find_user_messages(session_id)  # 待つ
    ai_msgs = await message_repository.find_ai_messages(session_id)  # 待つ
```

### docstring (Google style)

```python
async def translate_to_japanese(self, english_text: str) -> str:
    """英語テキストを日本語に翻訳する。

    Args:
        english_text: 翻訳元の英語テキスト。

    Returns:
        日本語に翻訳されたテキスト。

    Raises:
        AIEngineError: OpenAI API の呼び出しに失敗した場合。

    Example:
        >>> translated = await engine.translate_to_japanese("Hello!")
        >>> print(translated)  # "こんにちは！"
    """
```

### セキュリティ

**入力検証 (Pydantic)**:

```python
from pydantic import BaseModel, field_validator

class SessionCreateRequest(BaseModel):
    user_id: str
    input_mode: str = "voice"

    @field_validator("input_mode")
    @classmethod
    def validate_input_mode(cls, v: str) -> str:
        if v not in ("voice", "text"):
            raise ValueError("input_mode は 'voice' または 'text' である必要があります")
        return v
```

**機密情報の管理**:

```python
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    openai_api_key: str
    jwt_secret_key: str
    database_url: str

    model_config = SettingsConfigDict(env_file=".env")

# ❌ 絶対にしない
OPENAI_API_KEY = "sk-1234567890abcdef"  # ハードコード禁止
```

---

## Git 運用ルール

### ブランチ戦略 (Git Flow)

```mermaid
gitGraph
    commit id: "init"
    branch develop
    checkout develop
    commit id: "setup"
    branch feature/voice-input
    checkout feature/voice-input
    commit id: "add-ptt-button"
    commit id: "add-audio-recording"
    checkout develop
    merge feature/voice-input id: "merge-voice-input"
    branch feature/text-chat
    checkout feature/text-chat
    commit id: "add-text-input"
    checkout develop
    merge feature/text-chat id: "merge-text-chat"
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
feat(voice): Push-to-Talk 音声送信機能を追加

ユーザーが録音ボタンを押している間、音声を録音して
AI キャラクターに送信できるようになりました。

実装内容:
- InputBar に Push-to-Talk ボタンを追加
- Expo Audio で音声録音を実装
- ApiCharacterEngine.sendVoice() を呼び出してレスポンスを取得

Closes #42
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
- [ ] 手動テスト実施
- [ ] 全テストがパス (`npm test` / `pytest`)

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
    E2E["E2E テスト (10%)\n遅い・高コスト\n主要ユーザーフロー"]
    Integration["統合テスト (20%)\n複数コンポーネントの連携\nAPI フロー"]
    Unit["ユニットテスト (70%)\n速い・低コスト\n個別関数・クラス"]

    E2E --> Integration --> Unit
```

**カバレッジ目標**:

| 対象 | フレームワーク | 目標 |
|------|-------------|------|
| TypeScript (Engine / Store) | Vitest | branches/functions/lines/statements 80% 以上 |
| Python (Service / Repository / Engine) | pytest + pytest-asyncio | 80% 以上 |
| React Native コンポーネント | React Native Testing Library | 80% 以上 |

### TypeScript テスト (Vitest)

**Given-When-Then パターン**:

```typescript
describe('ApiCharacterEngine', () => {
  describe('sendText', () => {
    it('正常なテキストを送信するとAIメッセージを返す', async () => {
      // Given: 準備
      const engine = new ApiCharacterEngine(mockApiClient);
      const inputText = 'Hello! How are you?';

      // When: 実行
      const result = await engine.sendText(inputText);

      // Then: 検証
      expect(result.textEn).toBeDefined();
      expect(result.textJa).toBeDefined();
      expect(mockApiClient.post).toHaveBeenCalledWith(
        expect.objectContaining({ text: inputText })
      );
    });

    it('ネットワークエラー時にNetworkErrorをスローする', async () => {
      // Given: 準備
      const engine = new ApiCharacterEngine(mockApiClient);
      mockApiClient.post.mockRejectedValue(new Error('Network failed'));

      // When/Then: 実行と検証
      await expect(engine.sendText('Hello')).rejects.toThrow(NetworkError);
    });
  });
});
```

**モックの作成**:

```typescript
const mockApiClient: APIClient = {
  post: vi.fn(),
  get: vi.fn(),
  delete: vi.fn(),
};

beforeEach(() => {
  vi.clearAllMocks();
});
```

### Python テスト (pytest)

**クラスベース + Given-When-Then パターン**:

```python
import pytest
from unittest.mock import AsyncMock

class TestSessionService:
    async def test_start_session_returns_session_with_valid_data(
        self, session_service: SessionService
    ) -> None:
        # Given: 準備
        user = User(id="user-123", email="test@example.com")

        # When: 実行
        result = await session_service.start_session(user)

        # Then: 検証
        assert result.id is not None
        assert result.user_id == "user-123"
        assert result.started_at is not None

    async def test_start_session_raises_validation_error_for_invalid_user(
        self, session_service: SessionService
    ) -> None:
        # Given: 準備
        invalid_user = User(id="", email="")  # 不正なユーザー

        # When / Then: 実行と検証
        with pytest.raises(ValidationError):
            await session_service.start_session(invalid_user)
```

**フィクスチャ**:

```python
@pytest.fixture
def mock_session_repository() -> AsyncMock:
    repo = AsyncMock(spec=SessionRepository)
    return repo

@pytest.fixture
async def session_service(
    mock_session_repository: AsyncMock,
) -> SessionService:
    return SessionService(repository=mock_session_repository)
```

### 統合テスト (主要フロー)

以下のフローは統合テストで 100% カバー:

| テストシナリオ | ファイル |
|-------------|---------|
| OAuth ログイン → JWT 発行 → リフレッシュ | `test_auth_flow.py` |
| テキスト送信 → SSE ストリーミング返答 | `test_text_chat_flow.py` |
| WebSocket 音声会話フロー | `test_voice_flow.py` |

---

## コードレビュープロセス

### レビューの目的

1. **品質保証**: バグの早期発見
2. **知識共有**: チーム全体でコードベースを理解
3. **学習機会**: ベストプラクティスの共有

### レビュアー向けガイド

**優先度を明示**:

```markdown
[必須] セキュリティ: JWT トークンが平文でログ出力されています
[推奨] パフォーマンス: ループ内での API 呼び出しを asyncio.gather に変更してください
[提案] 可読性: `handleMsg` → `handleAIMessage` のほうが意図が明確です
[質問] この処理の実行タイミングについて教えてください
```

**建設的なフィードバック**:

```markdown
# ✅ 良い例
この実装だと、会話セッションが長くなるにつれてメモリが増加します。
代わりに、古いメッセージをページネーションで取得する方式を検討してはどうでしょうか？

# ❌ 悪い例
このコードは良くないです。
```

**ポジティブなフィードバックも**:

```markdown
✨ エラーハンドリングが丁寧で、フォールバック処理まで考慮されていますね！
👍 テストケースがエッジケースまでカバーされています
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
- [ ] 要件を満たしているか
- [ ] エッジケースが考慮されているか
- [ ] エラーハンドリングが適切か

**可読性**:
- [ ] 命名が明確か
- [ ] コメントが理由を説明しているか

**保守性**:
- [ ] 重複コードがないか
- [ ] 責務が明確に分離されているか (`architecture.md` の依存ルール準拠)

**セキュリティ**:
- [ ] 入力検証が実装されているか
- [ ] 機密情報がハードコードされていないか
- [ ] 認証・認可チェックが実装されているか

---

## 品質自動化

### 採用ツール

| ツール | バージョン | 役割 |
|--------|-----------|------|
| ESLint + @typescript-eslint | ^9.0 + ^8.0 | TypeScript 静的解析 |
| Prettier | ^3.2 | TypeScript コードフォーマット |
| TypeScript Compiler (tsc) | ~5.3 | 型チェック |
| Vitest | ^2.0 | TypeScript テスト・カバレッジ |
| ruff | ^0.7 | Python Lint + フォーマット |
| mypy | ^1.11 | Python 静的型チェック |
| pytest + pytest-asyncio | ^8.0 + ^0.24 | Python テスト |
| Husky | ^9.0 | Git フック |
| lint-staged | ^15.2 | ステージングファイルのみに Lint 適用 |

### Pre-commit フック (Husky)

コミット前に自動実行:

```bash
# .husky/pre-commit
npx lint-staged       # TypeScript: ESLint --fix + Prettier --write
npm run typecheck     # TypeScript: tsc --noEmit
```

```json
// package.json (lint-staged 設定)
{
  "lint-staged": {
    "*.{ts,tsx}": ["eslint --fix", "prettier --write"]
  }
}
```

### CI/CD (GitHub Actions)

```yaml
# .github/workflows/ci.yml
name: CI
on: [push, pull_request]

jobs:
  frontend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '24'
      - run: npm ci
      - run: npm run lint
      - run: npm run typecheck
      - run: npm run test:coverage
      - run: npm run build

  backend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: '3.12'
      - run: pip install -r requirements.txt
      - run: ruff check src/
      - run: ruff format --check src/
      - run: mypy src/
      - run: pytest --cov=src --cov-fail-under=80
```

---

## 開発環境セットアップ

### 必要なツール

| ツール | バージョン | 用途 |
|--------|-----------|------|
| Node.js | v24.11.0 (LTS) | TypeScript 実行環境 |
| Python | 3.12+ | バックエンド実行環境 |
| VS Code | 最新版 | IDE (Dev Container 推奨) |
| Dev Container extension | 最新版 | コンテナ開発環境 |

### セットアップ手順

#### Dev Container を使う場合 (推奨)

```bash
# 1. リポジトリのクローン
git clone <repo-url>
cd VoiceTranscript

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

# Python 依存関係 (backend/ — 実装開始後)
cd backend
pip install -r requirements.txt
```

> **`npm ci` vs `npm install` の使い分け**:
>
> | コマンド | 用途 |
> |---------|------|
> | `npm ci` | **推奨**: CI/CD・クリーンインストール時。`package-lock.json` を書き換えない |
> | `npm install` | 新しいパッケージを追加するとき (`npm install <pkg>`) |
> | `npm install` (引数なし) | **通常は非推奨**: `package-lock.json` が意図せず書き換えられる可能性がある。ただし root の Husky 初期セットアップのみ例外 |
>
> **⚠️ React Native / Expo パッケージを追加するときは `npx expo install` を使うこと**:
>
> `npm install <pkg>` は npm の最新バージョンを取得するが、Expo SDK との互換バージョンとは異なる場合がある。
> `npx expo install` は `bundledNativeModules.json` を参照して Expo SDK と互換性のあるバージョンを自動選択するため、
> Metro Bundler や Native モジュールの依存解決エラーを防げる。
>
> ```bash
> # ✅ 良い例: Expo 互換バージョンが自動選択される
> cd mobile
> npx expo install @sentry/react-native
>
> # ❌ 悪い例: npm 最新版が入り Expo と非互換になる可能性がある
> npm install @sentry/react-native
> ```
>
> `package-lock.json` の意図しない変更を防ぐため、依存関係のインストールには **`npm ci`** を使用すること。

### 開発コマンド

#### TypeScript (モバイル)

```bash
npm run dev          # 開発 (watch モード)
npm run build        # ビルド
npm run typecheck    # 型チェック
npm run lint         # Lint
npm run format       # フォーマット
npm test             # テスト (single run)
npm run test:watch   # テスト (watch モード)
npm run test:coverage # テスト + カバレッジレポート
```

#### Python (バックエンド)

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
- **Pylance / Pyright** — Python 型チェック
- **Ruff** — Python Lint / フォーマット
- **GitLens** — Git 履歴・ blame 表示

---

## 実装完了前チェックリスト

### TypeScript

- [ ] 命名が明確で一貫している (camelCase / PascalCase)
- [ ] 関数が単一の責務を持っている
- [ ] 型注釈が適切に記載されている (`any` を使っていない)
- [ ] エラーハンドリングが実装されている
- [ ] 機密情報がハードコードされていない
- [ ] `npm run typecheck` がパスする
- [ ] `npm run lint` がパスする
- [ ] `npm test` がパスする (カバレッジ 80% 以上)

### Python

- [ ] 全関数・メソッドに型ヒントが付与されている
- [ ] `mypy src/` がパスする
- [ ] `ruff check src/` がパスする
- [ ] `pytest --cov=src --cov-fail-under=80` がパスする
- [ ] 非同期テストに `@pytest.mark.asyncio` が付与されている

### 共通

- [ ] `architecture.md` の依存関係ルールに準拠している
- [ ] PR の変更行数が 300 行以内 (超える場合は分割を検討)
- [ ] コミットメッセージが Conventional Commits に従っている
