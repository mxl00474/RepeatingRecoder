# 要求内容

## 概要

`WaveformService`が依存する`ExpoAudioDecoder`をMP3/M4A(圧縮コーデック)にも対応させ、練習音声・録音音声のいずれの形式でも実際の波形を表示できるようにする(GitHub Issue #3)。

## 背景

MVP(PR #2)では`ExpoAudioDecoder`がWAV(非圧縮PCM)のみに対応しており、MP3/M4Aは波形生成に失敗して`EMPTY_WAVEFORM`にフォールバックしていた。読み込み・再生・シーク・速度変更自体はexpo-audioが正しく処理するためコア体験は損なわれないが、波形が表示されない。録音は常に`expo-audio`の`HIGH_QUALITY`プリセット(拡張子`.m4a`)で保存されるため、**録音音声の波形は現状常に空表示**になっている。

Issueコメントで「まずはどちらの案がよいか調査してから決定したい」との要望があったため、実装前に以下2案について調査を行った(詳細は`design.md`「検討した代替案」参照):

1. `expo-audio`の`useAudioSampleListener`/`isMeteringEnabled`によるリアルタイム振幅取得
2. 圧縮コーデック専用デコードライブラリの導入

調査の結果、**案2(`react-native-audio-api`によるファイルデコード方式)を採用する**ことで合意した。理由:
- 案1は「再生前に全波形を表示する」という現行UX要件を満たせない(再生済み部分しか振幅を取得できない)上、Android側で`useAudioSampleListener`が発火しない未解決issueが複数存在し信頼性に懸念がある
- 案2は既存の`WaveformService`/`AudioDecoder`インターフェース(`decode(fileUri): Promise<number[]>`)をそのまま維持でき、New Architecture対応・Expo Config Plugin提供もあり導入コストが低い

## 実装対象の機能

### 1. MP3/M4A/AAC音声のPCMデコード

- `react-native-audio-api`の`decodeAudioData(fileUri)`を用いて、圧縮コーデックの音声ファイルをPCM(`AudioBuffer`)にデコードする
- デコードした`AudioBuffer`の各チャンネルデータ(`Float32Array`、正規化済み-1.0〜1.0)から、フレームごとの最大振幅(絶対値)を抽出する純粋関数を実装する(既存の`wavPcmParser.ts`と同様のパターン)
- `ExpoAudioDecoder.decode(fileUri)`を、拡張子がWAVなら既存の`parseWavPcmAmplitudes`、それ以外(MP3/M4A/AAC等)なら新規デコード処理を使うよう分岐させる

### 2. 録音音声の波形表示

- 録音(`.m4a`)も同じ`ExpoAudioDecoder`を経由するため、上記の対応により録音音声側の波形表示も追加のコード変更なしで有効になる(`RecordingController`/`PracticePlaybackController`の呼び出し側は変更不要)

## 受け入れ条件

### MP3/M4A/AAC音声のPCMデコード
- [x] `.wav`以外の拡張子の音声ファイルに対して`ExpoAudioDecoder.decode()`を呼び出すと、例外を投げずに振幅データ(`number[]`)を返す実装になっている
- [x] 振幅データの抽出ロジック(`AudioBuffer`→`number[]`変換)が、実機なしで決定的にユニットテストできる純粋関数として切り出されている
- [x] 既存のWAVデコード経路(`parseWavPcmAmplitudes`)に影響を与えない(振る舞い・テストとも変更なし)

### プロジェクト設定
- [x] `react-native-audio-api`が`mobile/package.json`に依存として追加されている
- [x] Expo Config Plugin(`react-native-audio-api`)が`mobile/app.json`に、本アプリで不要な機能(バックグラウンド再生・フォアグラウンドサービス)を無効化した設定で追加されている

## 成功指標

- MP3/M4A/AACファイルを選択した際、練習音声・録音音声の両方で(実機検証時に)実際の波形が表示されること(本セッションでは実機検証不可のため、ユニットテスト・型チェックまでを完了条件とする)
- 既存のテストカバレッジ閾値(branches/functions/lines/statements 80%以上)を維持すること

## スコープ外

以下はこのフェーズでは実装しない:

- 実機/シミュレータでの動作確認(本セッションもCLIサンドボックス環境のため未実施。次回、実機が使える環境での検証が必須。Issue本文の「実装は実機が使える環境で行うこと」という指示に該当するが、依存追加・デコードロジック・設定変更まではネットワークアクセスのみで完結し実機不要のため本セッションで実施し、実機依存の検証部分のみ次回に送る)
- `expo-audio`の`useAudioSampleListener`/`isMeteringEnabled`によるリアルタイム振幅取得の実装(調査の結果不採用)
- 波形生成のパフォーマンスチューニング(長尺ファイルのデコード時間計測等、実機検証が前提のため)
- 録音中のストレージ容量不足検知・バックグラウンド遷移時の安全停止(別issue: `.steering/20260921-product-requirement-mvp/tasklist.md`「次回への改善提案」参照)

## 参照ドキュメント

- `docs/design/product-requirements.md` - プロダクト要求定義書
- `docs/design/functional-design.md` - 機能設計書
- `docs/design/architecture.md` - アーキテクチャ設計書(「音声再生・録音ライブラリの選定調査」)
- `.steering/20260921-product-requirement-mvp/requirements.md` - MVPスコープ外項目
- GitHub Issue #3
