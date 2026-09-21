# 設計書

## アーキテクチャ概要

`docs/design/architecture.md` のレイヤードアーキテクチャ(UI → コントローラー/サービス → Audio Engine/ファイル)をそのまま採用する。`docs/design/functional-design.md` のコンポーネント設計・状態遷移・API(該当なし)をそのまま実装対象とする。

```
screens/ (MainScreen)
   ↓
components/ (PracticePane, RecordingPane, WaveformView, PlaybackControls, RecordButton)
   ↓ (screens/componentsはcontrollersのみ呼び出す)
controllers/ (PracticePlaybackController, RecordingController)
   ↓
services/ (WaveformService) + AudioEngine(ネイティブモジュールのラッパー)
   ↓
types/ (全レイヤーから参照可能)
```

`PracticePlaybackController` と `RecordingController` は互いを直接参照しない。両者の連携(録音開始時の自動一時停止)は `MainScreen` が調停する。

## コンポーネント設計

### 1. AudioEngine(新規・設計書に明記なきアダプタ層)

**責務**:
- `expo-audio` の薄いラッパーとして、再生/録音/シーク/速度変更のプリミティブ操作を提供する
- コントローラーからテスト時に差し替え可能にする(インターフェースを介して注入)

**実装の要点**:
- `controllers/` が直接 `expo-audio` の型に依存すると単体テストでのモックが困難なため、`AudioEngine` インターフェースをコントローラーのコンストラクタ引数として注入する(DI)
- 本番実装(`ExpoAudioEngine`)は `expo-audio` を呼び出す。テストでは `FakeAudioEngine`/モックを注入する
- アーキテクチャ設計書の「コントローラー/サービスレイヤーはAudio Engineを呼び出してよい」という依存ルールを満たしつつ、テスト容易性(development-guidelines.md「テスト戦略」)を両立するための設計判断

### 2. WaveformService

**責務**:
- 音声ファイルをデコードし、`targetSampleCount` 個にダウンサンプリング・正規化した `WaveformData` を生成する(functional-design.md「アルゴリズム設計」のロジックをそのまま実装)

**実装の要点**:
- デコード処理自体は `AudioDecoder` インターフェース経由で注入し、単体テストではモックする
- ダウンサンプリング(ピーク抽出)・正規化はピュア関数として実装し、境界値(空配列/1要素/target未満)をユニットテストで検証する

### 3. PracticePlaybackController

**責務**: functional-design.mdのインターフェース通り(load/play/pause/seekTo/seekBy/setPlaybackRate/getState/onStateChange)を実装する

**実装の要点**:
- 状態は内部で保持し、`onStateChange` はリスナーパターン(購読者配列)で実装、戻り値はunsubscribe関数
- `seekBy` は現在位置 ± delta を `durationMs` でクランプしてから `seekTo` を呼ぶ

### 4. RecordingController

**責務**: functional-design.mdのインターフェース通り(startRecording/stopRecording/play/pause/discardCurrent/getState/onStateChange)を実装する

**実装の要点**:
- `startRecording()` はマイク権限を確認し、拒否時は `PermissionDeniedError('microphone')` をスローする(録音は開始しない)
- 新規録音開始時、既存ファイルがあれば `discardCurrent()` を内部的に呼んでから録音を開始する

### 5. UIコンポーネント(screens/, components/)

**責務**: repository-structure.mdの配置・依存ルールに従う。コンポーネントはpropsとコールバックのみで動作し、controllers/servicesに直接依存しない

**実装の要点**:
- `MainScreen` が `PracticePlaybackController` / `RecordingController` のインスタンスを生成・保持し、状態をReact State化してコンポーネントへpropsで渡す
- 録音ボタン押下時、`MainScreen` が `practicePlaybackController.pause()` → `recordingController.startRecording()` の順で呼び出す(functional-design.mdユースケース2)

## データフロー

### 録音してすぐ比較する(コア体験)
```
1. ユーザーが録音ボタンをタップ
2. MainScreen が PracticePlaybackController.pause() を呼ぶ
3. MainScreen が RecordingController.startRecording() を呼ぶ(権限拒否時は例外→ダイアログ表示)
4. ユーザーが録音ボタンを再度タップ
5. MainScreen が RecordingController.stopRecording() を呼ぶ(Recordingを受け取る)
6. MainScreen が RecordingController.play() を呼び自動再生する
```

## エラーハンドリング戦略

### カスタムエラークラス

`development-guidelines.md` の定義をそのまま採用:
- `AudioLoadError extends Error`(message, fileUri, cause?)
- `PermissionDeniedError extends Error`(permission: 'microphone' | 'mediaLibrary')

### エラーハンドリングパターン

`functional-design.md`「エラーハンドリング」節の分類表に従う。`MainScreen` がコントローラーの例外を捕捉し、ユーザー向けメッセージ(Alert)を表示する。予期しないエラーは再スローしない(UIレイヤーが最上位のため、状態を `idle` にリセットしログに記録する)。

## テスト戦略

### ユニットテスト
- `WaveformService.generate()` のダウンサンプリング・正規化(空配列/1要素/target未満/通常ケース)
- `PracticePlaybackController` の状態遷移(load/play/pause/seekTo/seekBy境界値/setPlaybackRate)
- `RecordingController` の状態遷移、権限拒否時のエラー、新規録音時の前回破棄ロジック
- UIコンポーネント(`WaveformView`/`PlaybackControls`/`RecordButton`/`PracticePane`/`RecordingPane`)のレンダリング・コールバック呼び出し

### 統合テスト
- `MainScreen.integration.test.tsx`: 「練習音声読み込み→再生→シーク→速度変更」「録音ボタン→自動一時停止→録音→停止→自動再生」「マイク権限拒否時のフロー」の3シナリオ(development-guidelines.md記載の通り)

## 依存ライブラリ

`mobile/package.json` に以下を追加する(architecture.md「フレームワーク・ライブラリ」節に準拠):

```json
{
  "dependencies": {
    "expo": "^57.0.4",
    "expo-audio": "^1.0.13",
    "expo-dev-client": "^6.0.13",
    "expo-document-picker": "^15.0.7",
    "expo-linking": "^8.0.8",
    "react": "19.1.1",
    "react-native": "0.82.0",
    "react-native-svg": "^15.15.0"
  },
  "devDependencies": {
    "react-test-renderer": "19.1.1",
    "typescript": "~5.3.0",
    "vitest": "^2.0.0",
    "@vitest/coverage-v8": "^2.0.0"
  }
}
```

### 技術的判断: テストツールを `react-test-renderer` に変更(architecture.md からの逸脱)

`architecture.md`/`development-guidelines.md` は統合テストツールとして React Native Testing Library を指定しているが、本セッションの実装環境(CLIサンドボックス、Metro/Jestツールチェーン・実機/シミュレータなし)では以下の技術的制約がある:

- Vitest(esbuild/Vite基盤)は `react-native` パッケージ本体が出荷するFlow構文のソースを直接パースできない(Metro+Babelの変換が前提のため)
- `@testing-library/react-native` は内部で `react-native` の深いサブパスに依存しており、`react-native` を単純にモック差し替えしても解決しない箇所がある

そのため、`react-native`/`react-native-svg` をVitestのエイリアスで軽量モック(`src/test/mocks/`)に差し替えた上で、依存が薄く純粋な `react-test-renderer` を使ってコンポーネントツリーの描画・コールバック呼び出しを検証する方式に変更する。テストの意図(状態に応じた表示、コールバック発火の検証)はReact Native Testing Libraryを使う場合と同等に達成できる。

## ディレクトリ構造

`docs/design/repository-structure.md` の `mobile/src/` 構造をそのまま採用する(screens/, components/, controllers/, services/, types/, App.tsx)。

## 実装の順序

1. `mobile/` プロジェクト初期化(package.json, tsconfig.json, app.json, Expo依存関係インストール)
2. `types/` (ドメイン型・エラークラス)
3. `services/WaveformService`(テスト含む)
4. `controllers/`(AudioEngineインターフェース定義含む、テスト含む)
5. `components/`(WaveformView, PlaybackControls, RecordButton, PracticePane, RecordingPane、テスト含む)
6. `screens/MainScreen` + 統合テスト
7. `App.tsx` エントリーポイント
8. lint/typecheck/testの全体確認とカバレッジ確認

## セキュリティ考慮事項

- 録音・練習音声とも端末内処理のみ(ネットワーク送信コードを一切含めない)
- マイク権限は録音ボタン押下時にのみ要求する(事前リクエストしない)

## パフォーマンス考慮事項

- `WaveformData` はロード時に一度だけ計算しメモリ保持する(再生中の再計算をしない)
- 再生開始遅延を抑えるため、ロード完了時点でAudio Engineに音声を事前ロードしておく

## 将来の拡張性

- `RecordingController` の「使い捨て」ルールはP1で保存オプション化しやすいよう、`discardCurrent()` を独立メソッドとして切り出す
- 再生速度の選択肢は配列定数として切り出し、将来の設定画面追加に備える
