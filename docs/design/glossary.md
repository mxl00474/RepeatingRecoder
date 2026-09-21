# プロジェクト用語集 (Glossary)

## 概要

このドキュメントは、Repeating Recorder プロジェクト内で使用される用語の定義を管理します。
`docs/design/product-requirements.md`、`functional-design.md`、`architecture.md`、`repository-structure.md`、`development-guidelines.md` で使われる用語を統一的に定義するものです。

**更新日**: 2026-09-20

## ドメイン用語

### リピーティング (Repeating)

**定義**: 英語のフレーズを聞いた直後に、その発音・イントネーションを真似して発話する英語学習の練習方法

**説明**: 本プロダクトの中心的なユースケース。練習用音声(お手本)を聞き、直後に自分の声で同じフレーズを発話・録音し、両者を比較することで発音の違いに気づき、修正していく。プロダクト名・アプリの目的そのものを表す用語。

**関連用語**: [練習用音声](#練習用音声-practice-track)、[録音](#録音-recording)、[比較再生](#比較再生)

**使用例**:
- 「今日は10分リピーティングの練習をした」
- 「このアプリはリピーティング練習を効率化するために作られた」

**英語表記**: Repeating (Shadowing とは異なり、原則として音声を止めてから発話する練習方法を指す)

### 練習用音声 (Practice Track)

**定義**: ユーザーが読み込む、お手本となる英語音声ファイル

**説明**: 画面上半分に波形が表示され、再生・一時停止・シーク・速度変更などの操作対象となる。データモデルとしては `PracticeTrack` 型で表現される。

**関連用語**: [録音](#録音-recording)、[波形データ](#波形データ-waveform-data)

**使用例**:
- 「練習用音声を選択して、聞きたい箇所までシークする」

**データモデル**: `mobile/src/types/PracticeTrack.ts`(`docs/design/functional-design.md` 参照)

**英語表記**: Practice Track

### 録音 (Recording)

**定義**: ユーザーが録音ボタンを押して録音した、自分自身の発話音声

**説明**: MVPでは使い捨て仕様であり、次の録音を開始すると前回の録音データは破棄される(`docs/design/product-requirements.md` P0機能「2. ユーザー発話の録音」参照)。録音停止後は自動的に再生される。

**関連用語**: [練習用音声](#練習用音声-practice-track)、[比較再生](#比較再生)

**使用例**:
- 「録音ボタンを押して発話を録音する」
- 「録音を聞き直して発音を確認する」

**データモデル**: `mobile/src/types/Recording.ts`

**英語表記**: Recording

### 比較再生

**定義**: 練習用音声とユーザーの録音を、画面の上下2ペインで視覚的・聴覚的に比較しながら再生する操作

**説明**: 本プロダクトの差別化ポイント(PRD参照)。波形の視覚的比較と、練習音声・録音の即座な切り替え再生により、耳だけでは気づきにくい発音の違いへの気づきを促す。

**関連用語**: [波形データ](#波形データ-waveform-data)、[リピーティング](#リピーティング-repeating)

**使用例**:
- 「練習音声を再生した後、自分の録音と比較再生する」

### 波形データ (Waveform Data)

**定義**: 音声ファイルの振幅情報を、画面表示用に間引き(ダウンサンプリング)・正規化したデータ

**説明**: `WaveformService` が音声ファイルから生成する。生の音声サンプルをそのまま描画すると処理負荷が高くなるため、画面幅に応じたバー本数まで間引いてから描画する(`docs/design/functional-design.md` の「アルゴリズム設計」参照)。

**関連用語**: [練習用音声](#練習用音声-practice-track)、[録音](#録音-recording)

**データモデル**: `mobile/src/types/WaveformData.ts`

**英語表記**: Waveform Data

## 技術用語

### React Native

**定義**: JavaScript/TypeScriptで記述したコードから、iOS/Androidのネイティブアプリをビルドできるクロスプラットフォームフレームワーク

**公式サイト**: https://reactnative.dev/

**本プロジェクトでの用途**: `mobile/` 配下のアプリ本体のUI・ロジックを実装するために使用する

**バージョン**: 最新安定版(`docs/design/architecture.md` で実装着手時に確定)

**関連ドキュメント**: [アーキテクチャ設計書](./architecture.md#テクノロジースタック)

### TypeScript

**定義**: JavaScriptに静的型付けを追加したプログラミング言語

**公式サイト**: https://www.typescriptlang.org/

**本プロジェクトでの用途**: `mobile/` の全ソースコードを記述する言語。再生・録音の複雑な状態遷移を型で表現し、バグを防止する

**バージョン**: ~5.3.0

**関連ドキュメント**: [開発ガイドライン](./development-guidelines.md#コーディング規約--typescript)

### react-native-svg

**定義**: React Native上でSVG(ベクター画像)を描画するためのライブラリ

**公式サイト**: https://github.com/software-mansion/react-native-svg

**本プロジェクトでの用途**: 練習用音声・録音の波形描画に使用する

**関連ドキュメント**: [機能設計書](./functional-design.md#技術スタック)

### Vitest

**定義**: Viteベースの高速なJavaScript/TypeScriptテストフレームワーク

**公式サイト**: https://vitest.dev/

**本プロジェクトでの用途**: `mobile/` のユニットテスト・統合テストの実行、カバレッジ計測に使用する

**バージョン**: ^2.0.0

**関連ドキュメント**: [開発ガイドライン](./development-guidelines.md#テスト戦略)

### Expo (managed workflow)

**定義**: React Nativeアプリのネイティブプロジェクト(iOS/Android)の生成・管理・ビルドを代行するツール群、およびその開発方式

**公式サイト**: https://expo.dev/

**本プロジェクトでの用途**: `mobile/` は Expo管理下(managed workflow)で開発する。`ios/`・`android/` フォルダはリポジトリにコミットせず、`npx expo prebuild` で必要時に自動生成する(Continuous Native Generation)。ネイティブの挙動は `mobile/app.json` とConfig Pluginで設定する

**選定理由**: 姉妹プロジェクト(VoiceTranscript)が同方式で開発されており、知見を再利用できるため。詳細は `docs/design/architecture.md` の「開発方式: Expo管理下 (managed workflow) を採用」参照

**関連ドキュメント**: [アーキテクチャ設計書](./architecture.md#開発方式-expo管理下-managed-workflow-を採用)、[リポジトリ構造定義書](./repository-structure.md)

**関連用語**: [expo-dev-client](#expo-dev-client)、[expo-audio](#expo-audio)

### expo-dev-client

**定義**: Expo Go(汎用プレビューアプリ)では動かせない、カスタムネイティブモジュールを含んだアプリを実機/シミュレータで実行するための「開発ビルド」を作るExpoの仕組み

**本プロジェクトでの用途**: `expo-audio` による録音機能はExpo Goでは動作しないため、開発中は `expo-dev-client` によるビルドを実機/シミュレータにインストールして動作確認する

**関連用語**: [Expo (managed workflow)](#expo-managed-workflow)

### expo-audio

**定義**: Expo公式の音声再生・録音ライブラリ(非推奨となった`expo-av`の後継)

**公式サイト**: https://docs.expo.dev/versions/latest/sdk/audio/

**本プロジェクトでの用途**: 練習用音声の再生(速度変更・シーク含む)とユーザー発話の録音を実装するために使用する暫定推奨ライブラリ

**選定理由**: 詳細な調査結果・比較は `docs/design/architecture.md` の「音声再生・録音ライブラリの選定調査」を参照

**関連用語**: [PracticePlaybackController](../design/functional-design.md)、[RecordingController](../design/functional-design.md)

### FastAPI

**定義**: Python製の高速なWebフレームワーク

**公式サイト**: https://fastapi.tiangolo.com/

**本プロジェクトでの用途**: MVPでは未使用。P2(AI発音変換)でバックエンドが必要になった場合に、`backend/` 配下で採用予定

**関連ドキュメント**: [アーキテクチャ設計書](./architecture.md#テクノロジースタック)

## 略語・頭字語

### MVP

**正式名称**: Minimum Viable Product

**意味**: 実用最小限の製品。コア価値を検証できる最小限の機能を備えたプロダクト

**本プロジェクトでの使用**: `docs/design/product-requirements.md` で定義されたP0機能(練習音声の再生、録音、2ペイン比較表示)を指す

### PRD

**正式名称**: Product Requirements Document

**意味**: プロダクト要求定義書

**本プロジェクトでの使用**: `docs/design/product-requirements.md` を指す

### KPI

**正式名称**: Key Performance Indicator

**意味**: 重要業績評価指標

**本プロジェクトでの使用**: `docs/design/product-requirements.md` の「成功指標」節で定義される、継続利用率やセッション時間などの指標

### P0 / P1 / P2

**正式名称**: Priority 0 / Priority 1 / Priority 2

**意味**: 機能の優先度区分。P0はMVPに必須、P1はMVP直後に追加すべき機能、P2は将来的にあれば良い機能

**本プロジェクトでの使用**: `docs/design/product-requirements.md` の機能要件の優先度付けに使用

## アーキテクチャ用語

### レイヤードアーキテクチャ (Layered Architecture)

**定義**: システムを役割ごとに複数の層に分割し、上位層から下位層への一方向の依存関係を持たせる設計パターン

**本プロジェクトでの適用**:

```
UIレイヤー (screens/, components/)
    ↓
コントローラー/サービスレイヤー (controllers/, services/)
    ↓
Audio Engine / ファイルレイヤー (ネイティブモジュール、端末ファイルシステム)
```

**メリット**:
- UIロジックと再生/録音ロジックの分離により、コントローラー単体でのユニットテストが容易
- 将来バックエンドを追加する際も、UI・コントローラー層への影響を最小化できる

**関連コンポーネント**: `PracticePlaybackController`、`RecordingController`、`WaveformService`

**参考資料**: [アーキテクチャ設計書](./architecture.md#アーキテクチャパターン)、[リポジトリ構造定義書](./repository-structure.md)

### コントローラー (Controller)

**定義**: 本プロジェクトにおいて、再生・録音といった状態を持つビジネスロジックを担うクラスの呼称

**本プロジェクトでの適用**: `PracticePlaybackController`(練習音声の再生制御)と `RecordingController`(録音制御)の2つが該当する。Reactコンポーネントに依存せず、UIから独立してテスト可能な設計とする

**関連コンポーネント**: [機能設計書「コンポーネント設計」](./functional-design.md#コンポーネント設計)

## ステータス・状態

### PlaybackStatus(再生状態)

`PracticePlaybackController` と `RecordingController` が共通で扱う再生状態の型。

| ステータス | 意味 | 遷移条件 | 次の状態 |
|----------|------|---------|---------|
| `idle` | 音声が読み込まれていない/操作されていない初期状態 | アプリ起動時、または音声未読み込み時 | `paused`(読み込み完了時) |
| `playing` | 再生中 | 再生ボタン押下 | `paused`, `stopped` |
| `paused` | 一時停止中 | 一時停止ボタン押下、または録音開始による自動一時停止 | `playing` |
| `stopped` | 再生終了(音声の末尾に到達等) | 再生完了 | `playing`(先頭から再生) |

**状態遷移図**:
```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> paused: 音声読み込み完了
    paused --> playing: 再生
    playing --> paused: 一時停止 / 録音開始による自動一時停止
    playing --> stopped: 再生完了
    stopped --> playing: 再生(先頭から)
```

**実装**: `mobile/src/types/PlaybackState.ts`(`docs/design/functional-design.md` 参照)

## データモデル用語

### PracticeTrack

**定義**: 練習用音声のメタデータを表すエンティティ

**主要フィールド**:
- `id`: 一意識別子(UUID v4)
- `fileUri`: 端末内の音声ファイルURI
- `durationMs`: 音声の総再生時間
- `waveform`: 表示用の波形データ

**関連エンティティ**: [WaveformData](#waveformdata)

**制約**: 対応フォーマットはMP3/WAV/M4A

### Recording

**定義**: ユーザーの録音のメタデータを表すエンティティ

**主要フィールド**:
- `id`: 一意識別子(録音のたびに再生成)
- `fileUri`: 一時保存された録音ファイルのURI
- `durationMs`: 録音時間
- `waveform`: 表示用の波形データ

**関連エンティティ**: [WaveformData](#waveformdata)

**制約**: MVPでは1件のみ保持する使い捨て仕様(次回録音時に前回データを破棄)

### WaveformData

**定義**: 波形表示用に間引き・正規化された振幅データを表すエンティティ

**主要フィールド**:
- `peaks`: 0.0〜1.0に正規化された振幅値の配列
- `sampleCount`: `peaks` の要素数(画面上の波形バーの本数)

**関連エンティティ**: [PracticeTrack](#practicetrack)、[Recording](#recording)

## エラー・例外

### AudioLoadError

**クラス名**: `AudioLoadError`

**継承元**: `Error`

**発生条件**: 練習用音声または録音ファイルの読み込み・デコードに失敗した場合(非対応フォーマット、ファイル破損、ファイル不存在等)

**対処方法**:
- ユーザー: 対応フォーマット(MP3/WAV/M4A)のファイルを選択し直す
- 開発者: `fileUri` が有効か、デコード処理の例外内容をログで確認する

**実装箇所**: `mobile/src/controllers/`(機能設計書「エラーハンドリング」参照)

**使用例**:
```typescript
throw new AudioLoadError('音声ファイルを読み込めませんでした', fileUri);
```

### PermissionDeniedError

**クラス名**: `PermissionDeniedError`

**継承元**: `Error`

**発生条件**: マイクまたはファイル/メディアライブラリへのアクセス権限が拒否されている状態で、録音や音声選択を試みた場合

**対処方法**:
- ユーザー: 表示される確認ダイアログの「設定を開く」ボタンから、OSのアプリ設定画面(マイク権限)へ直接遷移して権限を有効にする(`docs/design/functional-design.md` の「マイク権限拒否時のフロー」参照)
- 開発者: 権限リクエストのタイミング・OS別の権限APIの挙動(iOSは再リクエスト不可、Androidは「今後表示しない」選択時のみ設定画面遷移が必須)を確認する

**実装箇所**: `mobile/src/controllers/RecordingController.ts`

**使用例**:
```typescript
throw new PermissionDeniedError('microphone');
```

## 索引

### あ行
- [波形データ](#波形データ-waveform-data) - ドメイン用語
- [リピーティング](#リピーティング-repeating) - ドメイン用語(か行だが便宜上こちらに記載)

### か行
- [KPI](#kpi) - 略語
- [コントローラー](#コントローラー-controller) - アーキテクチャ用語

### さ行
- [録音](#録音-recording) - ドメイン用語
- [PlaybackStatus](#playbackstatus再生状態) - ステータス・状態

### た行
- [練習用音声](#練習用音声-practice-track) - ドメイン用語

### は行
- [比較再生](#比較再生) - ドメイン用語
- [PRD](#prd) - 略語

### ら行
- [レイヤードアーキテクチャ](#レイヤードアーキテクチャ-layered-architecture) - アーキテクチャ用語

### A-Z
- [AudioLoadError](#audioloaderror) - エラー・例外
- [Expo (managed workflow)](#expo-managed-workflow) - 技術用語
- [expo-audio](#expo-audio) - 技術用語
- [expo-dev-client](#expo-dev-client) - 技術用語
- [FastAPI](#fastapi) - 技術用語
- [MVP](#mvp) - 略語
- [P0 / P1 / P2](#p0--p1--p2) - 略語
- [PermissionDeniedError](#permissiondeniederror) - エラー・例外
- [PracticeTrack](#practicetrack) - データモデル用語
- [React Native](#react-native) - 技術用語
- [Recording](#recording) - データモデル用語
- [TypeScript](#typescript) - 技術用語
- [Vitest](#vitest) - 技術用語
- [WaveformData](#waveformdata) - データモデル用語
- [react-native-svg](#react-native-svg) - 技術用語
