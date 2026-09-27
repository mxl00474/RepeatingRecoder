# プロジェクト用語集 (Glossary)

## 概要

このドキュメントは、Repeating Recorder プロジェクト内で使用される用語の定義を管理します。
`docs/design/product-requirements.md`、`functional-design.md`、`architecture.md`、`repository-structure.md`、`development-guidelines.md` で使われる用語を統一的に定義するものです。

**更新日**: 2026-09-27(Issue #11: 音響分析機能・GCPプロジェクト構成の用語を追加)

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

### 音響分析機能 (Acoustic Analysis Features)

**定義**: スペクトログラム表示(Phase 1)とフォルマント重畳表示(Phase 2)の総称(PRD機能4・5、Issue #11)

**説明**: コア機能(再生・録音・比較再生・波形)が端末内で完結するのに対し、音響分析機能は音声解析をバックエンド(解析API)で行う付加機能である。ユーザーが表示モードを「スペクトログラム」に切り替え、送信に同意した場合のみ動作し、失敗してもコア機能には影響しない。

**関連用語**: [スペクトログラム](#スペクトログラム-spectrogram)、[フォルマント](#フォルマント-formant)、[解析API](#解析api-analysis-api)

### スペクトログラム (Spectrogram)

**定義**: 音声の時間変化を「横軸=時間、縦軸=周波数、色=その周波数成分の強さ」で表したヒートマップ

**説明**: 短時間フーリエ変換(STFT)で得られる。波形(振幅)では見えない、母音の音色(フォルマントの位置)や摩擦音(s/ʃ など)の周波数帯域の違いを観察できる。本プロダクトでは解析APIが表示用に間引き・uint8量子化したものを返し、端末が Skia で描画する。

**関連用語**: [STFT](#stft-short-time-fourier-transform)、[フォルマント](#フォルマント-formant)、[表示モード](#表示モード-display-mode)

**データモデル**: `SpectrogramData`(`mobile/src/types/AudioAnalysis.ts`)

**使用例**:
- 「録音ペインをスペクトログラム表示に切り替えて、お手本との 'ship' の母音の違いを見る」

**英語表記**: Spectrogram

### フォルマント (Formant)

**定義**: 声道(喉〜口・唇)の共鳴によって強調される周波数帯。低い方から第1フォルマント(F1)、第2フォルマント(F2)、第3フォルマント(F3)と呼ぶ

**説明**: 母音の聞こえ方を主に決める音響的特徴。おおまかに、**F1は口の開き(舌の高さ)**に対応し口を大きく開けるほど高く、**F2は舌の前後位置**に対応し舌が前にあるほど高い。F3は r の音(アメリカ英語の /ɹ/)などで大きく下がる。本プロダクトでは Parselmouth(Praat)の Burg 法で10ms間隔に推定し、スペクトログラム上に線で重ねる(Phase 2)。無声区間・無音区間では値を持たない(`null`)。

**注意**: フォルマント値には話者差(声道の長さ)があり、F1/F2だけから発音の正誤を断定することはできない(発音診断はPhase 3の検討事項)。

**関連用語**: [スペクトログラム](#スペクトログラム-spectrogram)、[Parselmouth](#parselmouth-praat)

**データモデル**: `FormantTrack`(`mobile/src/types/AudioAnalysis.ts`)

**英語表記**: Formant(F1 / F2 / F3)

### 表示モード (Display Mode)

**定義**: 各ペイン(練習音声/録音音声)の表示エリアに何を描画するかの設定。`'waveform'`(波形、既定)と `'spectrogram'`(スペクトログラム)の2種類

**説明**: 既存の波形表示を残したまま、ペインごとに独立して切り替えられる。`MainScreen` が保持し、[表示設定](#表示設定-display-settings)として端末に保存される。Phase 2 では、スペクトログラム表示時にフォルマント線の表示ON/OFFを別途切り替えられる。

**データモデル**: `DisplayMode`(`mobile/src/types/AnalysisState.ts`)

### 表示設定 (Display Settings)

**定義**: ペインごとの[表示モード](#表示モード-display-mode)と、スペクトログラムの[表示窓](#表示窓-viewport-window)の長さを、端末に保存したもの

**説明**: `AppSettingsStore` が送信同意と一緒に `settings.json` に保存し、アプリの再起動後も前回の表示を復元する。解析APIが未設定のビルドや同意がない場合は、保存された設定にかかわらず波形を表示する(`functional-design.md`「表示設定」)。

### 表示窓 (Viewport Window)

**定義**: スペクトログラム表示時に、表示エリアに描画する時間区間。既定3秒(1秒/3秒/10秒/全体を切替)

**説明**: 音声全体をペイン幅に収めると、60秒の音声では1単語が数ピクセル幅になりフォルマントを読み取れない。そのため表示窓で拡大し、再生中は再生位置に追従してスクロールする。波形表示は従来どおり音声全体を表示する。

**関連用語**: [スペクトログラム](#スペクトログラム-spectrogram)、[表示モード](#表示モード-display-mode)

### 送信同意 (Analysis Consent)

**定義**: 音響分析のために音声を解析サーバーへ送信することへの、ユーザーの同意

**説明**: 初めてスペクトログラム表示に切り替えたときにダイアログで確認し、同意を `AppSettingsStore` で端末に保存する。同意がない限り音声はサーバーに送信されない(PRDのプライバシー方針の例外条件)。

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

**本プロジェクトでの用途**: 音響分析機能の解析API(`backend/`)で採用する。コア機能(MVP)では使用しない。将来のP2(AI発音変換)も同じバックエンドに追加する

**関連ドキュメント**: [アーキテクチャ設計書](./architecture.md#テクノロジースタック)

**関連用語**: [解析API](#解析api-analysis-api)

### 解析API (Analysis API)

**定義**: 音響分析機能のために `backend/` に実装する、音声を受け取りスペクトログラム・フォルマントを返すHTTP API(`POST /api/v1/analysis`)

**説明**: FastAPI 製、Google Cloud Run 上で動作するステートレスなAPI。音声・解析結果を保存しない。静的APIキー(`X-API-Key`)で保護する。仕様は `functional-design.md`「API設計」を参照。

**関連用語**: [FastAPI](#fastapi)、[Cloud Run](#cloud-run)、[コールドスタート](#コールドスタート-cold-start)

### Cloud Run

**定義**: Google Cloud のサーバーレスなコンテナ実行サービス。リクエスト量に応じてコンテナ(インスタンス)を自動で増減し、0台まで縮退できる

**公式サイト**: https://cloud.google.com/run

**本プロジェクトでの用途**: 解析APIの実行環境(asia-northeast1、1 vCPU / 1GiB。推奨設定は `architecture.md` 参照)。姉妹プロジェクト(VoiceTranscript)と同じ構成。ビルド用とは別の実行用プロジェクトで動かす([ビルド用プロジェクト / 実行用プロジェクト](#ビルド用プロジェクト--実行用プロジェクト))

### ビルド用プロジェクト / 実行用プロジェクト

**定義**: Google Cloud のプロジェクトの役割分担。ビルド用プロジェクト(`repeatingrecorder-build`)はアプリ・APIのビルドとイメージの保管、実行用プロジェクト(`repeatingrecorder-dev`、公開時は `repeatingrecorder-prod`)は解析APIの実行とAPIキーの保管を担う

**説明**: ビルド用のサービスアカウントの権限で実行環境を操作できないようにするため分けている。無料枠は請求先アカウント単位のため、分けても料金は増えない(`architecture.md`「GCPプロジェクトの構成」)

### コールドスタート (Cold Start)

**定義**: Cloud Run のインスタンスが0台の状態でリクエストが来た時に、コンテナの起動とライブラリの読み込みが発生して応答が遅くなる現象

**説明**: 解析APIでは librosa 等の読み込みで約2.5秒 + コンテナ起動が加わる(Issue #11の実測)。アプリ起動時に `GET /healthz` を送る「ウォームアップ」で、ユーザーが表示を切り替える時点までにインスタンスを起動させておく

### STFT (Short-Time Fourier Transform)

**定義**: 短時間フーリエ変換。音声を短い時間窓(本プロダクトでは25ms、10msずつずらす)に区切り、窓ごとに周波数成分を計算する処理

**本プロジェクトでの用途**: スペクトログラムの生成(librosa の `stft`)

**関連用語**: [スペクトログラム](#スペクトログラム-spectrogram)

### librosa

**定義**: Pythonの音声・音楽信号処理ライブラリ

**公式サイト**: https://librosa.org/

**本プロジェクトでの用途**: 解析APIでの STFT・dB変換

### Parselmouth (Praat)

**定義**: 音声学の標準的な解析ソフトウェア Praat の機能を Python から利用するためのライブラリ(パッケージ名 `praat-parselmouth`)

**公式サイト**: https://parselmouth.readthedocs.io/

**本プロジェクトでの用途**: 解析APIでのフォルマント推定(Burg法)、有声判定のためのピッチ・強度の計算(Phase 2)

**関連用語**: [フォルマント](#フォルマント-formant)

### PyAV

**定義**: FFmpeg の Python バインディング(パッケージ名 `av`)。wheel に FFmpeg のライブラリを同梱している

**本プロジェクトでの用途**: 解析APIで、アップロードされた音声(MP3/WAV/M4A/AAC)をデコードし 16kHz モノラルに変換する

### React Native Skia

**定義**: Shopify が提供する、Skia(Google製2Dグラフィックスエンジン)を React Native から使うためのライブラリ(`@shopify/react-native-skia`)

**公式サイト**: https://shopify.github.io/react-native-skia/

**本プロジェクトでの用途**: スペクトログラム画像の描画とフォルマント線の重畳(`SpectrogramView`)。波形は従来どおり react-native-svg で描画する

**関連用語**: [react-native-svg](#react-native-svg)、[スペクトログラム](#スペクトログラム-spectrogram)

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

### AudioAnalysis

**定義**: 解析APIのレスポンスを端末側で変換した音響分析結果(メモリ上のみ、永続化しない)

**主要フィールド**:
- `durationMs`: 音声の長さ
- `spectrogram`: `SpectrogramData`(10ms間隔の `timeFrames` × 128行の `freqBins` の uint8 値、`frequencyScale` / `minFrequencyHz` / `maxFrequencyHz` 等)
- `formants`: `FormantTrack | null`(F1/F2/F3 の時系列。Phase 1 では `null`)

**関連エンティティ**: [PracticeTrack](#practicetrack)、[Recording](#recording)

### AnalysisState

**定義**: 練習音声・録音音声それぞれの音響分析の状態(`AnalysisController` が保持)

**主要フィールド**:
- `status`: `'idle' | 'loading' | 'ready' | 'error'`
- `analysis`: [AudioAnalysis](#audioanalysis)(`ready` の時のみ)
- `error`: [AnalysisError](#analysiserror)(`error` の時のみ)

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

### AnalysisError

**クラス名**: `AnalysisError`

**継承元**: `Error`

**発生条件**: 音響分析(解析APIの呼び出し)に失敗した場合。`code` で種類を区別する: `'network'`(オフライン等)、`'timeout'`、`'cancelled'`(対象の差し替えによる中断。画面には表示しない)、`'unauthorized'`、`'fileTooLarge'`、`'audioTooLong'`、`'audioTooShort'`、`'unsupportedAudio'`、`'server'`(レスポンスの形状不正を含む)

**対処方法**:
- ユーザー: 通信環境を確認して再試行する。120秒を超える音声は解析対象外
- 開発者: APIのURL・キーの設定、Cloud Run のログ(リクエストID・エラーコード)を確認する

**実装箇所**: `mobile/src/types/AnalysisError.ts`

**使用例**:
```typescript
throw new AnalysisError('audioTooLong', 'スペクトログラムは120秒以内の音声のみ表示できます');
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

### あ行
- [音響分析機能](#音響分析機能-acoustic-analysis-features) - ドメイン用語

### か行
- [解析API](#解析api-analysis-api) - 技術用語
- [コールドスタート](#コールドスタート-cold-start) - 技術用語
- [コントローラー/サービス](#コントローラーサービス-controllerservice) - アーキテクチャ用語

### さ行
- [スペクトログラム](#スペクトログラム-spectrogram) - ドメイン用語
- [送信同意](#送信同意-analysis-consent) - ドメイン用語

### は行
- [波形データ](#波形データ-waveform-data) - ドメイン用語
- [比較再生](#比較再生) - ドメイン用語
- [ビルド用プロジェクト / 実行用プロジェクト](#ビルド用プロジェクト--実行用プロジェクト) - 技術用語
- [表示設定](#表示設定-display-settings) - ドメイン用語
- [表示窓](#表示窓-viewport-window) - ドメイン用語
- [表示モード](#表示モード-display-mode) - ドメイン用語
- [フォルマント](#フォルマント-formant) - ドメイン用語

### ら行
- [リピーティング](#リピーティング-repeating) - ドメイン用語
- [レイヤードアーキテクチャ](#レイヤードアーキテクチャ-layered-architecture) - アーキテクチャ用語
- [練習用音声](#練習用音声-practice-track) - ドメイン用語
- [録音](#録音-recording) - ドメイン用語

### A-Z
- [AnalysisError](#analysiserror) - エラー・例外
- [AnalysisState](#analysisstate) - データモデル用語
- [AudioAnalysis](#audioanalysis) - データモデル用語
- [AudioEngine](#audioengine) - アーキテクチャ用語
- [AudioLoadError](#audioloaderror) - エラー・例外
- [Cloud Run](#cloud-run) - 技術用語
- [Config Plugin](#config-plugin) - 技術用語
- [Continuous Native Generation (CNG)](#continuous-native-generation-cng) - 技術用語
- [EAS Build](#eas-build) - 技術用語
- [Expo (managed workflow)](#expo-managed-workflow) - 技術用語
- [expo-audio](#expo-audio) - 技術用語
- [expo-dev-client](#expo-dev-client) - 技術用語
- [FastAPI](#fastapi) - 技術用語
- [KPI](#kpi) - 略語
- [librosa](#librosa) - 技術用語
- [MVP](#mvp) - 略語
- [New Architecture](#new-architecture) - 技術用語
- [P0 / P1 / P2](#p0--p1--p2) - 略語
- [Parselmouth (Praat)](#parselmouth-praat) - 技術用語
- [PermissionDeniedError](#permissiondeniederror) - エラー・例外
- [PlaybackState](#playbackstate) - データモデル用語
- [PlaybackStatus](#playbackstatus再生状態) - ステータス・状態
- [PracticeTrack](#practicetrack) - データモデル用語
- [PRD](#prd) - 略語
- [PyAV](#pyav) - 技術用語
- [React Native](#react-native) - 技術用語
- [React Native Skia](#react-native-skia) - 技術用語
- [React Native Testing Library](#react-native-testing-library) - 技術用語
- [react-native-svg](#react-native-svg) - 技術用語
- [Recording](#recording) - データモデル用語
- [RecordingState](#recordingstate) - データモデル用語
- [RecordingStatus](#recordingstatus録音状態) - ステータス・状態
- [STFT](#stft-short-time-fourier-transform) - 技術用語
- [TypeScript](#typescript) - 技術用語
- [Vitest](#vitest) - 技術用語
- [WaveformData](#waveformdata) - データモデル用語
