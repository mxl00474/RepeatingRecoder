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
│   ├── package.json
│   └── tsconfig.json
│   # ios/ / android/ はコミットしない(Expo管理下・Continuous Native Generation。
│   # 必要時に `npx expo prebuild` で自動生成。docs/design/architecture.md 参照)
├── backend/                    # Python FastAPI バックエンド(MVPスコープ外、将来用に予約)
│   ├── Dockerfile
│   └── .dockerignore
├── docs/                       # 永続的ドキュメント(CLAUDE.md参照)
├── .steering/                  # 作業単位のドキュメント(CLAUDE.md参照)
└── .claude/                    # Claude Code設定(CLAUDE.md参照)
```

> `backend/` はMVPでは使用しない(PRDの通りバックエンド不要方針)。PRDのP2(AI発音変換)着手時に、`docs/design/architecture.md` の「機能拡張性」節に沿って実装を開始する。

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
│   └── RecordButton.test.tsx
├── controllers/
│   ├── PracticePlaybackController.ts
│   ├── PracticePlaybackController.test.ts
│   ├── RecordingController.ts
│   └── RecordingController.test.ts
├── services/
│   ├── WaveformService.ts
│   └── WaveformService.test.ts
├── hooks/                    # 将来追加する場合
├── types/
│   ├── PracticeTrack.ts
│   ├── Recording.ts
│   ├── WaveformData.ts
│   ├── PlaybackState.ts
│   ├── RecordingState.ts
│   ├── AudioLoadError.ts
│   ├── PermissionDeniedError.ts
│   └── TrackNotLoadedError.ts
└── App.tsx
```

### screens/

**役割**: 画面単位のコンポーネントを配置する。MVPでは `MainScreen` のみ

**配置ファイル**:
- `MainScreen.tsx`: `components/PracticePane` と `components/RecordingPane` を上下に配置し、`controllers/` の呼び出しと両ペイン間の調停(録音開始時の練習音声自動一時停止など)を行うルートコンポーネント

**命名規則**:
- PascalCase + `Screen` 接尾辞(例: `MainScreen.tsx`)

**依存関係**:
- 依存可能: `components/`, `controllers/`, `types/`
- 依存禁止: `services/` を直接呼び出さない(`services/` は `controllers/` 経由でのみ利用する)

**例**:
```
screens/
├── MainScreen.tsx
└── MainScreen.test.tsx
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

**命名規則**:
- PascalCase(例: `WaveformView.tsx`)

**依存関係**:
- 依存可能: `types/`。`PracticePane`/`RecordingPane`は同じ`components/`内の`WaveformView`/`TransportControls`/`PlaybackRateControls`/`RecordButton`に依存してよい(コンポーネントの合成)
- 依存禁止: `controllers/`, `services/`(コンポーネントはpropsで受け取ったデータ・コールバックのみを扱い、ロジックを持たない)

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

**命名規則**:
- PascalCase + `Service` 接尾辞

**依存関係**:
- 依存可能: `types/`。`WaveformService`は音声ファイルのデコード(Audio Engine相当のネイティブモジュール)とファイルシステムへの読み取りアクセスを行ってよい(機能設計書のシステム構成図で`WaveformService --> FS`と定義されている通り)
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
- `components/` → `controllers/` または `services/`(❌、propsとコールバックのみで動作する)

### 循環依存の禁止

`PracticePlaybackController` と `RecordingController` は互いを直接参照せず、両者の連携(録音開始時に練習音声を一時停止する等)は `screens/MainScreen.tsx` が調停する(機能設計書のユースケース2参照)。これにより2つのコントローラー間の循環依存を構造的に回避する。

## スケーリング戦略

### 機能追加時の配置方針

1. **P1(録音保存機能)**: `controllers/RecordingController.ts` に保存オプションを追加する形で拡張し、保存された録音の一覧管理が必要になった時点で `controllers/recording/` のようなサブディレクトリ化を検討する
2. **P2(AI発音変換)**: サーバーサイド処理が必要になった場合、`backend/` 配下に変換ロジック本体(`PronunciationConversionService`)を新設し、`mobile/src/services/` にはそれを呼び出すAPIクライアント層として `PronunciationConversionClient.ts` を追加する(モバイル側とバックエンド側で同名クラスにならないよう命名を分ける。development-guidelines.mdのPythonコード例`PronunciationConversionService`はバックエンド側を指す)

### ファイルサイズの管理

CLAUDE.md基準(関数50行以内推奨/ファイル300行以下推奨)に従う。`controllers/` のファイルが300行を超えそうな場合、状態管理ロジックとAudio Engine呼び出しラッパーを分離することを検討する(例: `RecordingController.ts` + `AudioRecorderGateway.ts`)。

## 除外設定

`.gitignore` / `.prettierignore` はリポジトリ直下のものに加え、`mobile/` 配下では以下も除外する:

- `mobile/node_modules/`
- `mobile/ios/`, `mobile/android/`(Expo管理下のためコミットしない。`npx expo prebuild` で自動生成される)
- `mobile/.expo/`(Expo CLIのローカルキャッシュ)
- `mobile/coverage/`(Vitestカバレッジレポート)
