# プロジェクトメモリ / Project Memory

> **このファイルについて**: Claude Codeが自動的に読み込むAIアシスタント向けのプロジェクト情報ファイルです。
> 実装前に必ずこのファイルを参照してください。
>
> **About this file**: This file is automatically loaded by Claude Code as project memory for AI assistants.
> Always reference this file before implementing anything.

---

## プロジェクト概要 / Project Overview

**リポジトリ名**: RepeatingRecoder
**用途**: 英語のリピーティング練習用に、練習音声とユーザー自身の発話録音を即座に比較できるモバイルアプリを開発する。このアプリの開発プロジェクトとなります。
**開発手法**: スペック駆動開発 (Spec-Driven Development)
**構築中のプロダクト**: **Repeating Recorder** — リピーティング練習用 音声比較レコーダー

### Repeating Recorder とは

練習用の英語音声(お手本)を画面上半分に、ユーザー自身の発話を録音した音声を画面下半分に波形付きで表示し、両者を即座に切り替えて聴き比べながら発音を練習できるアプリ。
録音ボタン1つで「練習音声の自動一時停止 → 録音 → 停止後に自動再生」まで完結し、リピーティング練習のハードルを下げることを狙う。
ターゲットユーザーは英会話力(特に発音)を向上させたいビジネスパーソン・学生。
詳細は `docs/design/product-requirements.md` を参照(壁打ちの初期アイデアメモは `docs/ideas/initial-requirements.md`)。

---

## 技術スタック / Tech Stack

### 開発環境 / Dev Environment
- **Container**: Dev Container (Debian Bookworm base)
- **IDE**: VS Code with Dev Container extension

### フロントエンド / Frontend (計画中 / Planned)
| Tool | Version |
|------|---------|
| Node.js | v24.11.0 (LTS via devcontainer) |
| TypeScript | ~5.3.0 |
| Module system | ESM (ES Modules) |
| Package manager | npm |
| Test framework | Vitest ^2.0.0 |
| Coverage | @vitest/coverage-v8 |
| Linter | ESLint ^9.0.0 + typescript-eslint ^8.0.0 |
| Formatter | Prettier ^3.2.0 |
| Git hooks | Husky ^9.0.0 + lint-staged ^15.2.0 |
| Build target | ES2022 |

### バックエンド / Backend (計画中 / Planned)
| Tool | Version |
|------|---------|
| Python | 3.12+ |
| Framework | FastAPI |
| AI | OpenAI Realtime API (英会話音声対話用) |
| Type checker | mypy / pyright |
| Linter / Formatter | ruff |
| Test framework | pytest + pytest-asyncio |
| Validation | Pydantic v2 |
| Settings | pydantic-settings |

### ターゲットプラットフォーム / Target Platforms (計画中 / Planned)
- iOS / Android (React Native or Flutter)

---

## ディレクトリ構造 / Directory Structure

```
/
├── .claude/                    # Claude Code automation
│   ├── agents/                 # Specialized sub-agents
│   │   ├── doc-reviewer.md     # Document quality reviewer
│   │   └── implementation-validator.md  # Code validation agent
│   ├── commands/               # Slash commands (/setup-project, /add-feature, /review-docs)
│   │   ├── setup-project.md    # Initial 6-document creation workflow
│   │   ├── add-feature.md      # Automated feature implementation
│   │   └── review-docs.md      # Document review and analysis
│   ├── settings.json           # Claude Code permissions config
│   └── skills/                 # Reusable knowledge modules
│       ├── steering/           # Task planning & progress tracking
│       ├── prd-writing/        # Product Requirements Document
│       ├── functional-design/  # Feature/functional design
│       ├── architecture-design/ # Technical architecture
│       ├── repository-structure/ # Repo structure definition
│       ├── development-guidelines/ # Coding standards
│       └── glossary-creation/  # Domain terminology
├── .devcontainer/              # Dev Container config
│   └── devcontainer.json       # Node.js LTS + Claude Code v1.0
├── .husky/                     # Git hooks
│   └── pre-commit              # Runs lint-staged + typecheck
├── .steering/                  # Per-task work plans (git-tracked for shared history)
│   └── [YYYYMMDD]-[task]/      # e.g. 20250115-add-user-profile/
│       ├── requirements.md     # Task requirements
│       ├── design.md           # Implementation approach
│       └── tasklist.md         # Task list with progress
├── docs/                       # Permanent project documentation
│   ├── design/                 # 設計書 (Design documents)
│   │   ├── product-requirements.md # PRD (created by /setup-project)
│   │   ├── functional-design.md    # Feature design
│   │   ├── architecture.md         # Technical architecture
│   │   ├── repository-structure.md # Repository structure definition
│   │   ├── development-guidelines.md # Development guidelines
│   │   └── glossary.md             # Ubiquitous language / domain terms
│   ├── operations/             # 手順書・運用ドキュメント (How-to / operational guides)
│   │   ├── setup.md                # Development environment setup
│   │   ├── deploy-cloud-run.md     # Cloud Run deployment guide
│   │   ├── deploy-android.md       # Android / Google Play deployment
│   │   ├── release-checklist.md    # Release process checklist
│   │   ├── sentry-setup.md         # Sentry error monitoring setup
│   │   ├── google-oauth-setup.md   # Google OAuth setup guide
│   │   ├── cloudflare-r2-icon-setup.md # Cloudflare R2 CDN icon setup
│   │   ├── admin-usage-sheets.md   # Admin usage tracking via Google Sheets
│   │   ├── subscription-testing.md # Subscription plan testing guide
│   │   ├── cd-notifications.md     # CD notification setup
│   │   └── openai-character-engine.md  # OpenAI character engine guide
│   ├── ideas/                  # Brainstorming drafts (auto-read by /setup-project)
│   │   └── initial-requirements.md  # Idea notes
├── mobile/                     # React Native モバイルアプリ
├── backend/                    # Python FastAPI バックエンド (計画中)
├── .gitignore
├── .prettierignore             # Ignores .claude/, .steering/, docs/, CLAUDE.md
├── .prettierrc                 # Prettier config (single quotes, 80 chars, 2 spaces)
├── CLAUDE.md                   # This file — AI assistant project memory
├── eslint.config.js            # ESLint 9+ flat config
├── README.md
└── tsconfig.json               # TypeScript config (strict mode, ES2022)
```

### 永続的ドキュメント (`docs/`)

アプリケーション全体の「何を作るか」「どう作るか」を定義 — プロジェクトの「北極星」:

#### 下書き・アイデア (`docs/ideas/`)
- 壁打ち・ブレインストーミングの成果物
- 技術調査メモ
- 自由形式（構造化は最小限）
- `/setup-project` 実行時に自動的に読み込まれる

#### 設計書 (`docs/design/`)
| ファイル | 内容 |
|--------|------|
| `product-requirements.md` | プロダクト要求定義書 (PRD) |
| `functional-design.md` | 機能設計書 |
| `architecture.md` | 技術仕様書 |
| `repository-structure.md` | リポジトリ構造定義書 |
| `development-guidelines.md` | 開発ガイドライン・コーディング規約 |
| `glossary.md` | ユビキタス言語定義 |

#### 手順書・運用ドキュメント (`docs/operations/`)
| ファイル | 内容 |
|--------|------|
| `setup.md` | 開発環境セットアップ手順 |
| `deploy-cloud-run.md` | バックエンド Cloud Run デプロイ手順 |
| `deploy-android.md` | Android / Google Play デプロイ手順 |
| `release-checklist.md` | 本番リリースチェックリスト |
| `sentry-setup.md` | Sentry エラー監視セットアップ |
| `google-oauth-setup.md` | Google OAuth 設定手順 |
| `cloudflare-r2-icon-setup.md` | Cloudflare R2 CDN アイコン配信設定 |
| `admin-usage-sheets.md` | 管理者向け利用状況 Google Sheets 連携 |
| `subscription-testing.md` | サブスクリプションプランのテスト手順 |
| `cd-notifications.md` | CD 通知設定 |
| `openai-character-engine.md` | OpenAI キャラクターエンジン解説 |

### 作業単位のドキュメント (`.steering/`)

特定の開発作業における「今回何をするか」を定義 (git管理・チームで共有):

- `requirements.md`: 今回の作業の要求内容
- `design.md`: 変更内容の設計
- `tasklist.md`: タスクリスト (進捗を随時更新)

命名規則: `20250115-add-user-profile` 形式

---

## 開発コマンド / Development Commands

```bash
# Install dependencies
npm install

# Development (watch mode)
npm run dev

# Build (TypeScript → dist/)
npm run build

# Type checking (no emit)
npm run typecheck

# Linting
npm run lint

# Auto-format
npm run format

# Tests (single run)
npm test

# Tests (watch mode)
npm run test:watch

# Tests with coverage report
npm run test:coverage

# Tests with UI viewer
npm run test:ui
```

### Python (Backend)

```bash
# Install dependencies
pip install -r requirements.txt

# Type checking
mypy src/

# Linting
ruff check src/

# Auto-fix lint errors
ruff check --fix src/

# Format
ruff format src/

# Format check (no write)
ruff format --check src/

# Tests (single run)
pytest

# Tests with coverage report
pytest --cov=src --cov-report=term-missing

# Tests with coverage (fail under 80%)
pytest --cov=src --cov-fail-under=80
```

---

## コード規約 / Code Conventions

### Python (バックエンド)

- **バージョン**: Python 3.12+
- **型ヒント**: 全関数・メソッドに必須 (`mypy --strict` または `pyright` 準拠)
- **命名規則**:
  - 変数・関数: `snake_case`
  - クラス・例外: `PascalCase`
  - 定数: `UPPER_SNAKE_CASE`
  - ファイル名: `snake_case.py`
- **フォーマッター**: `ruff format` (Black互換、行長88文字)
- **リンター**: `ruff check` (flake8/isort/pyupgrade互換)
- **モデル定義**: Pydantic `BaseModel` でリクエスト/レスポンス、`dataclass` で内部データ
- **非同期**: `async/await` + `asyncio.gather` で並列処理
- **docstring**: Google styleを使用
- **テスト**: `pytest` + `pytest-asyncio`、カバレッジ **80%以上** (必須)

```python
# テストファイルの例
class TestTaskService:
    async def test_create_returns_task_with_valid_data(
        self, task_service: TaskService
    ) -> None:
        # Given: 準備
        data = CreateTaskData(title="タスク")
        # When: 実行
        result = await task_service.create(data)
        # Then: 検証
        assert result.id is not None
        assert result.title == "タスク"
```

### TypeScript (フロントエンド)

- **Strict mode** 有効: `strict: true`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`
- **Module system**: ESM (`"type": "module"`)
- **Target**: ES2022, `moduleResolution: "bundler"`
- ソースは `src/` に配置、コンパイル出力は `dist/`

### ESLint ルール

- `@typescript-eslint/recommended` をベース
- 未使用変数: アンダースコア始まり (`_var`) は許可
- `explicit-function-return-type`: 無効 (推論を活用)
- `no-explicit-any`: 警告レベル

### Prettier 設定

```json
{
  "semi": true,
  "trailingComma": "es5",
  "singleQuote": true,
  "printWidth": 80,
  "tabWidth": 2,
  "useTabs": false,
  "arrowParens": "always"
}
```

### テスト規約 / Test Conventions

#### TypeScript (Vitest)
- **Framework**: Vitest 2.0.0
- **Style**: BDD (`describe` / `it` / `expect`)
- **コロケーション**: テストファイルはソースと同ディレクトリに配置 (`example.ts` → `example.test.ts`)
- **コメント**: Given-When-Then パターン
- **カバレッジ閾値**: branches / functions / lines / statements すべて **80%以上** (必須)

```typescript
// テストファイルの例
describe('機能名', () => {
  describe('メソッド名', () => {
    it('正常系: ～のとき～を返す', () => {
      // Given: 準備
      const input = 42;
      // When: 実行
      const result = someFunction(input);
      // Then: 検証
      expect(result).toBe(expectedValue);
    });
  });
});
```

#### Python (pytest)
- **Framework**: pytest + pytest-asyncio
- **Style**: クラスベース (`class TestXxx:`)
- **コメント**: Given-When-Then パターン
- **カバレッジ閾値**: **80%以上** (必須)

### Git フック / Git Hooks (Husky)

**pre-commit** で自動実行:
1. `lint-staged` — TypeScript ファイルに `eslint --fix` + `prettier --write`
2. `npm run typecheck` — 型チェック

コミット前に型エラーやリントエラーがないことを確認すること。

> **重要 (Python)**: Husky は TypeScript のみ自動チェックする。Python ファイルを変更した場合は、
> コミット前に必ず手動で以下を実行すること:
>
> ```bash
> cd backend
> python -m ruff format src main.py   # フォーマット
> python -m ruff check src main.py    # リント
> ```
>
> フォーマット違反のままコミットしないこと。

### PR 作成ルール / Pull Request Rules

**PRのベースブランチは常に `develop` を指定すること。**

> **重要**: このリポジトリは Git Flow を採用しており、`feature/*` / `fix/*` / `claude/*` ブランチはすべて `develop` にマージする。
> `main` への直接PRは禁止。

#### `gh pr create` は使用不可 — `curl + GH_TOKEN` を使うこと

このリポジトリの `origin` はローカルプロキシ (`127.0.0.1`) を指しているため、`gh` CLI がGitHubホストを特定できず以下のエラーが発生する:

```
none of the git remotes configured for this repository point to a known GitHub host
```

- `git push origin` → プロキシ経由でGitHubに届く ✅
- `gh pr create` → `127.0.0.1` を既知のGitHubホストと認識できない ❌
- `curl https://api.github.com/...` → `GH_TOKEN` で直接GitHub APIを叩く ✅

**PR作成は必ず `curl` + `GH_TOKEN` で行うこと:**

```bash
curl -s -X POST \
  -H "Authorization: token ${GH_TOKEN}" \
  -H "Accept: application/vnd.github+json" \
  https://api.github.com/repos/mxl00474/RepeatingRecoder/pulls \
  -d "$(cat <<'EOF'
{
  "title": "PRタイトル",
  "body": "PR本文",
  "head": "claude/branch-name",
  "base": "develop"
}
EOF
)"
```

---

## スペック駆動開発の基本原則 / Spec-Driven Development Principles

### 基本フロー

1. **ドキュメント作成**: 永続ドキュメント (`docs/`) で「何を作るか」を定義
2. **作業計画**: ステアリングファイル (`.steering/`) で「今回何をするか」を計画
3. **実装**: `tasklist.md` に従って実装し、進捗を随時更新
4. **検証**: テストと動作確認 (カバレッジ 80% 以上)
5. **更新**: 必要に応じてドキュメント更新

### 重要なルール

#### ドキュメント作成時

**1ファイルずつ作成し、必ずユーザーの承認を得てから次に進む**

承認待ちの際は、明確に伝える:
```
「[ドキュメント名]の作成が完了しました。内容を確認してください。
承認いただけたら次のドキュメントに進みます。」
```

#### 実装前の確認 (必須)

新しい実装を始める前に、必ず以下を確認:

1. この `CLAUDE.md` を読む
2. 関連する永続ドキュメント (`docs/`) を読む
3. Grep で既存の類似実装を検索
4. 既存パターンを理解してから実装開始

**読まずに実装を始めてはいけない。**

#### ステアリングファイルの管理

**作業計画・実装・検証時は `steering` スキルを使用してください。**

- **作業計画時**: `Skill('steering')` でモード1 (ステアリングファイル作成)
- **実装時**: `Skill('steering')` でモード2 (実装と tasklist.md 更新管理)
- **検証時**: `Skill('steering')` でモード3 (振り返り)

詳細な手順と更新管理のルールは steering スキル内に定義されています。

---

## Claude Code スキル & コマンド / Claude Code Skills & Commands

### スラッシュコマンド (ユーザー向け)

| コマンド | 用途 |
|--------|------|
| `/setup-project` | 初回セットアップ: 6つの永続ドキュメントを対話的に作成 |
| `/add-feature [機能名]` | 機能追加: ステアリング→実装→検証の完全自動フロー |
| `/add-feature-from-issue [issue番号]` | issue番号から機能追加: ステアリング→実装→検証の完全自動フロー |
| `/design-feature [機能名]` | 設計フェーズのみ: 要件定義・調査・ステアリングファイル生成（ステップ1〜4） |
| `/implement-feature [ステアリングフォルダパス]` | 実装フェーズのみ: 実装・検証・テスト・振り返り（ステップ5〜8） |
| `/design-feature-from-issue [issue番号]` | issue番号から設計フェーズのみ実行（ステップ0〜4） |
| `/implement-feature-from-issue [ステアリングフォルダパス]` | issue対応の実装フェーズのみ実行（ステップ5〜8） |
| `/review-docs [ファイルパス]` | ドキュメントの詳細レビューと改善提案 |

### スキル (AI内部使用)

| スキル | 用途 |
|-------|------|
| `steering` | タスク計画・進捗管理 (モード1/2/3) |
| `prd-writing` | PRD作成ガイド |
| `functional-design` | 機能設計書作成 |
| `architecture-design` | アーキテクチャ設計 |
| `repository-structure` | リポジトリ構造定義 |
| `development-guidelines` | 開発ガイドライン作成 |
| `glossary-creation` | 用語集作成 |

### エージェント (内部サブエージェント)

| エージェント | 用途 |
|-----------|------|
| `doc-reviewer` | ドキュメントの品質レビュー |
| `implementation-validator` | 実装コードの品質検証 |

---

## 開発プロセス / Development Process

### 初回セットアップ

1. このテンプレートを clone
2. `/setup-project` で永続的ドキュメント作成 (対話的に6つ作成)
3. `/add-feature [機能]` で機能実装

### 日常的な使い方

**基本は普通に会話で依頼してください:**

```bash
# ドキュメントの編集
> PRDに新機能を追加してください
> architecture.mdのパフォーマンス要件を見直して
> glossary.mdに新しいドメイン用語を追加

# 機能追加 (定型フローはコマンド)
> /add-feature ユーザープロフィール編集

# 詳細レビュー (詳細なレポートが必要なとき)
> /review-docs docs/product-requirements.md
```

**ポイント**: スペック駆動開発の詳細を意識する必要はありません。Claude Code が適切なスキルを判断してロードします。

---

## ドキュメント管理の原則 / Document Management Principles

### 永続的ドキュメント (`docs/`)
- 基本設計を記述
- 頻繁に更新されない
- プロジェクト全体の「北極星」

### 作業単位のドキュメント (`.steering/`)
- 特定の作業に特化
- 作業ごとに新規作成 (`[YYYYMMDD]-[タスク名]` 形式のディレクトリを作成、例: `20250115-add-user-profile`)
- git管理・チームで共有（過去の作業記録として参照可能）

---

## 現在の実装状態 / Current Implementation State

`/setup-project` により永続的ドキュメント6点(`docs/design/`配下)が作成済み。MVPのコア機能(`mobile/`: 練習音声の再生・録音・比較再生・波形表示)は実装済み。
音響分析機能(スペクトログラム・フォルマント表示、Issue #11)は Phase 1(スペクトログラム表示、Cloud Run へのデプロイ・実機確認済み)と Phase 2(フォルマント重畳表示・フォルマント ON/OFF・周波数軸の対数/線形切替)を実装済み: 解析API(`backend/`、FastAPI)とモバイル側の表示・表示設定の切替。実機・Cloud Run での確認もユーザー環境で実施済み(`.steering/20260926-spectrogram-formant-display/tasklist.md`)。
壁打ちの初期アイデアメモは `docs/ideas/initial-requirements.md` を参照。
