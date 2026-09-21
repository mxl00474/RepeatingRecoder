# プロジェクト用語集 (Glossary)

## 概要

このドキュメントは、Repeating Recorder プロジェクト内で使用される用語の定義を管理します。
`docs/design/product-requirements.md`、`functional-design.md`、`architecture.md`、`repository-structure.md`、`development-guidelines.md` で使われる用語を統一的に定義するものです。

**更新日**: 2026-09-21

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

**関連用語**: [New Architecture](#new-architecture)

### New Architecture

**定義**: React Nativeの新しいネイティブ連携基盤(Fabric レンダラー + TurboModules)の総称。React Native 0.76以降デフォルト有効、0.82以降は無効化不可

**本プロジェクトでの用途**: 本プロジェクトはNew Architecture有効を前提に開発する。ライブラリ選定時の最重要基準としており、姉妹プロジェクト(VoiceTranscript)では非対応ライブラリ(`react-native-track-player`)が原因でクラッシュした実例がある

**関連ドキュメント**: [アーキテクチャ設計書「音声再生・録音ライブラリの選定調査」](./architecture.md#音声再生録音ライブラリの選定調査)

**関連用語**: [React Native](#react-native)

### TypeScript

**定義**: JavaScriptに静的型付けを追加したプログラミング言語

**公式サイト**: https://www.typescriptlang.org/

**本プロジェクトでの用途**: `mobile/` の全ソースコードを記述する言語。再生・録音の複雑な状態遷移を型で表現し、バグを防止する

**バージョン**: ~5.3.0

**関連ドキュメント**: [開発ガイドライン](./development-guidelines.md#コーディング規約--typescript)

**関連用語**: なし

### react-native-svg

**定義**: React Native上でSVG(ベクター画像)を描画するためのライブラリ

**公式サイト**: https://github.com/software-mansion/react-native-svg

**本プロジェクトでの用途**: 練習用音声・録音の波形描画に使用する

**関連ドキュメント**: [機能設計書](./functional-design.md#技術スタック)

**関連用語**: [波形データ](#波形データ-waveform-data)

### Vitest

**定義**: Viteベースの高速なJavaScript/TypeScriptテストフレームワーク

**公式サイト**: https://vitest.dev/

**本プロジェクトでの用途**: `mobile/` のユニットテスト・統合テストの実行、カバレッジ計測に使用する

**バージョン**: ^2.0.0

**関連ドキュメント**: [開発ガイドライン](./development-guidelines.md#テスト戦略)

**関連用語**: [React Native Testing Library](#react-native-testing-library)

### React Native Testing Library

**定義**: Reactコンポーネントをユーザー操作に近い形でテストするためのライブラリ

**公式サイト**: https://callstack.github.io/react-native-testing-library/

**本プロジェクトでの用途**: `PracticePane`/`RecordingPane`等のコンポーネントと、`controllers/`を結合した統合テスト(モックしたAudio Engineと組み合わせる)に使用する

**関連ドキュメント**: [アーキテクチャ設計書「テスト戦略」](./architecture.md#テスト戦略)、[開発ガイドライン](./development-guidelines.md#テスト戦略)

**関連用語**: [Vitest](#vitest)

### Expo (managed workflow)

**定義**: React Nativeアプリのネイティブプロジェクト(iOS/Android)の生成・管理・ビルドを代行するツール群、およびその開発方式

**公式サイト**: https://expo.dev/

**本プロジェクトでの用途**: `mobile/` は Expo管理下(managed workflow)で開発する。`ios/`・`android/` フォルダはリポジトリにコミットせず、`npx expo prebuild` で必要時に自動生成する(Continuous Native Generation)。ネイティブの挙動は `mobile/app.json` とConfig Pluginで設定する

**選定理由**: 姉妹プロジェクト(VoiceTranscript)が同方式で開発されており、知見を再利用できるため。詳細は `docs/design/architecture.md` の「開発方式: Expo管理下 (managed workflow) を採用」参照

**関連ドキュメント**: [アーキテクチャ設計書](./architecture.md#開発方式-expo管理下-managed-workflow-を採用)、[リポジトリ構造定義書](./repository-structure.md)

**関連用語**: [expo-dev-client](#expo-dev-client)、[expo-audio](#expo-audio)、[Continuous Native Generation (CNG)](#continuous-native-generation-cng)、[EAS Build](#eas-build)

### Continuous Native Generation (CNG)

**定義**: `ios/`・`android/`ネイティブプロジェクトをリポジトリにコミットせず、`app.json`の設定から`npx expo prebuild`でその都度生成する開発方式

**本プロジェクトでの用途**: `mobile/`はこの方式を採用する。ネイティブプロジェクトを直接編集する代わりに、`app.json`とConfig Pluginで設定する(`repository-structure.md`参照)

**関連ドキュメント**: [アーキテクチャ設計書](./architecture.md#開発方式-expo管理下-managed-workflow-を採用)、[リポジトリ構造定義書](./repository-structure.md)

**関連用語**: [Expo (managed workflow)](#expo-managed-workflow)、[Config Plugin](#config-plugin)

### Config Plugin

**定義**: Continuous Native Generationで生成されるネイティブプロジェクトに対し、ビルド設定・権限設定等をコード(TypeScript/JavaScript)で指定する仕組み

**本プロジェクトでの用途**: マイク権限の説明文など、標準のConfig Pluginでカバーできない設定が必要な場合、`mobile/plugins/`にカスタムConfig Pluginを追加する(`repository-structure.md`の`plugins/`節参照)

**関連用語**: [Continuous Native Generation (CNG)](#continuous-native-generation-cng)

### EAS Build

**定義**: Expo公式のクラウドビルドサービス。Macを保有していなくてもiOSアプリのビルドが可能

**本プロジェクトでの用途**: `mobile/eas.json`で`development`(開発ビルド)/`preview`(内部配布)/`production`(ストア提出用)の3プロファイルを使い分ける(`architecture.md`「ビルド・デプロイ戦略」参照)

**関連ドキュメント**: [アーキテクチャ設計書「ビルド・デプロイ戦略」](./architecture.md#ビルドデプロイ戦略)

**関連用語**: [expo-dev-client](#expo-dev-client)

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

**関連用語**: なし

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

**本プロジェクトでの使用**: `docs/design/product-requirements.md` の「成功指標」節で定義される、継続利用率やセッション時間などの指標。例: 週3回以上利用するユーザー比率30%以上、1セッション平均利用時間5分以上(詳細は`product-requirements.md`「成功指標(KPI)」参照)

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

### コントローラー/サービス (Controller/Service)

**定義**: 本プロジェクトにおいて、レイヤードアーキテクチャの「コントローラー/サービスレイヤー」を構成するクラスの呼称。状態を持つビジネスロジックを担うものを「コントローラー」、UIの状態を持たない純粋な処理を担うものを「サービス」と呼び分ける

**本プロジェクトでの適用**:
- コントローラー: `PracticePlaybackController`(練習音声の再生制御)、`RecordingController`(録音制御)。Reactコンポーネントに依存せず、UIから独立してテスト可能な設計とする
- サービス: `WaveformService`(音声ファイルから波形データを生成する。詳細は[波形データ](#波形データ-waveform-data)参照)

**関連コンポーネント**: [機能設計書「コンポーネント設計」](./functional-design.md#コンポーネント設計)

**関連用語**: [AudioEngine](#audioengine)

### AudioEngine

**定義**: レイヤードアーキテクチャ図で、ネイティブの音声再生・録音・デコード処理を抽象化して表す層の呼称(特定のクラス名ではなく概念上の呼び名)

**本プロジェクトでの適用**: 実体は`expo-audio`(暫定推奨)等のネイティブモジュール。`controllers/`・`services/`からこの層を呼び出す(`repository-structure.md`の依存関係ルール参照)

**関連コンポーネント**: [レイヤードアーキテクチャ](#レイヤードアーキテクチャ-layered-architecture)、[expo-audio](#expo-audio)

## ステータス・状態

### PlaybackStatus(再生状態)

`PracticePlaybackController` が扱う、練習音声の再生状態の型。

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

**関連用語**: [RecordingStatus](#recordingstatus録音状態)

### RecordingStatus(録音状態)

`RecordingController` が扱う、録音・録音再生の状態の型。`PlaybackStatus`とは別の型として定義される(録音中を表す`recording`を持つため)。

| ステータス | 意味 | 遷移条件 | 次の状態 |
|----------|------|---------|---------|
| `idle` | 録音・再生いずれも行っていない初期状態 | アプリ起動時、または前回録音の破棄直後 | `recording`(録音開始時) |
| `recording` | 録音中 | 録音ボタン押下 | `playing`(録音停止・自動再生開始時) |
| `playing` | 録音済み音声の再生中 | 録音停止による自動再生、または再生ボタン押下 | `paused`, `recording`(再録音時) |
| `paused` | 録音済み音声の再生一時停止中 | 一時停止ボタン押下 | `playing`, `recording`(再録音時) |

**実装**: `mobile/src/types/RecordingState.ts`(`docs/design/functional-design.md` 参照)。「画面遷移図」の状態名との対応: `Recording`=`recording`、`RecordingPlayback`=`playing`

**関連用語**: [PlaybackStatus](#playbackstatus再生状態)

## データモデル用語

### PracticeTrack

**定義**: 練習用音声のメタデータを表すエンティティ

**主要フィールド**:
- `id`: 一意識別子(UUID v4)
- `fileUri`: 端末内の音声ファイルURI
- `durationMs`: 音声の総再生時間
- `waveform`: 表示用の波形データ
- `loadedAt`: 読み込み日時

**関連エンティティ**: [WaveformData](#waveformdata)

**制約**: 対応フォーマットはMP3/WAV/M4A

### Recording

**定義**: ユーザーの録音のメタデータを表すエンティティ

**主要フィールド**:
- `id`: 一意識別子(録音のたびに再生成)
- `fileUri`: 一時保存された録音ファイルのURI
- `durationMs`: 録音時間
- `waveform`: 表示用の波形データ
- `recordedAt`: 録音日時

**関連エンティティ**: [WaveformData](#waveformdata)

**制約**: MVPでは1件のみ保持する使い捨て仕様(次回録音時に前回データを破棄)

### WaveformData

**定義**: 波形表示用に間引き・正規化された振幅データを表すエンティティ

**主要フィールド**:
- `peaks`: 0.0〜1.0に正規化された振幅値の配列
- `sampleCount`: `peaks` の要素数(画面上の波形バーの本数)

**関連エンティティ**: [PracticeTrack](#practicetrack)、[Recording](#recording)

### PlaybackState

**定義**: 練習音声の再生状態を表すエンティティ(`PracticePlaybackController`が保持)

**主要フィールド**:
- `status`: [PlaybackStatus](#playbackstatus再生状態)
- `positionMs`: 現在の再生位置
- `durationMs`: 対象音声の総時間
- `playbackRate`: 再生速度(0.5 / 0.75 / 1.0 / 1.25)

**関連エンティティ**: [PracticeTrack](#practicetrack)、[RecordingState](#recordingstate)

### RecordingState

**定義**: 録音・録音再生の状態を表すエンティティ(`RecordingController`が保持)

**主要フィールド**:
- `status`: [RecordingStatus](#recordingstatus録音状態)
- `positionMs`: 録音済み音声の再生位置(録音中は常に0)
- `durationMs`: 録音時間(録音中はリアルタイム更新)

**関連エンティティ**: [Recording](#recording)、[PlaybackState](#playbackstate)

## エラー・例外

### AudioLoadError

**クラス名**: `AudioLoadError`

**継承元**: `Error`

**発生条件**: 練習用音声または録音ファイルの読み込み・デコードに失敗した場合(非対応フォーマット、ファイル破損、ファイル不存在等)

**対処方法**:
- ユーザー: 対応フォーマット(MP3/WAV/M4A)のファイルを選択し直す
- 開発者: `fileUri` が有効か、デコード処理の例外内容をログで確認する

**実装箇所**: `mobile/src/types/AudioLoadError.ts`(`repository-structure.md`参照。機能設計書「エラーハンドリング」も参照)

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

**実装箇所**: `mobile/src/types/PermissionDeniedError.ts`(`repository-structure.md`参照。`RecordingController`からスローされる)

**使用例**:
```typescript
throw new PermissionDeniedError('microphone');
```

## 索引

### か行
- [コントローラー/サービス](#コントローラーサービス-controllerservice) - アーキテクチャ用語

### は行
- [波形データ](#波形データ-waveform-data) - ドメイン用語
- [比較再生](#比較再生) - ドメイン用語

### ら行
- [リピーティング](#リピーティング-repeating) - ドメイン用語
- [レイヤードアーキテクチャ](#レイヤードアーキテクチャ-layered-architecture) - アーキテクチャ用語
- [練習用音声](#練習用音声-practice-track) - ドメイン用語
- [録音](#録音-recording) - ドメイン用語

### A-Z
- [AudioEngine](#audioengine) - アーキテクチャ用語
- [AudioLoadError](#audioloaderror) - エラー・例外
- [Config Plugin](#config-plugin) - 技術用語
- [Continuous Native Generation (CNG)](#continuous-native-generation-cng) - 技術用語
- [EAS Build](#eas-build) - 技術用語
- [Expo (managed workflow)](#expo-managed-workflow) - 技術用語
- [expo-audio](#expo-audio) - 技術用語
- [expo-dev-client](#expo-dev-client) - 技術用語
- [FastAPI](#fastapi) - 技術用語
- [KPI](#kpi) - 略語
- [MVP](#mvp) - 略語
- [New Architecture](#new-architecture) - 技術用語
- [P0 / P1 / P2](#p0--p1--p2) - 略語
- [PermissionDeniedError](#permissiondeniederror) - エラー・例外
- [PlaybackState](#playbackstate) - データモデル用語
- [PlaybackStatus](#playbackstatus再生状態) - ステータス・状態
- [PracticeTrack](#practicetrack) - データモデル用語
- [PRD](#prd) - 略語
- [React Native](#react-native) - 技術用語
- [React Native Testing Library](#react-native-testing-library) - 技術用語
- [react-native-svg](#react-native-svg) - 技術用語
- [Recording](#recording) - データモデル用語
- [RecordingState](#recordingstate) - データモデル用語
- [RecordingStatus](#recordingstatus録音状態) - ステータス・状態
- [TypeScript](#typescript) - 技術用語
- [Vitest](#vitest) - 技術用語
- [WaveformData](#waveformdata) - データモデル用語
