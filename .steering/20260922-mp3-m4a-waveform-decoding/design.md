# 設計書

## アーキテクチャ概要

既存のレイヤードアーキテクチャ(`architecture.md`)・依存性注入パターンを変更しない。`AudioDecoder`インターフェース(`decode(fileUri): Promise<number[]>`)の実装である`ExpoAudioDecoder`の内部処理のみを拡張し、`WaveformService`・`PracticePlaybackController`・`RecordingController`・`App.tsx`(コンポジションルート)には一切変更を加えない。

```
WaveformService.generate(fileUri, targetSampleCount)
  └─ ExpoAudioDecoder.decode(fileUri)
       ├─ *.wav        → parseWavPcmAmplitudes(bytes)              [既存・変更なし]
       └─ *.mp3/*.m4a等 → decodeAudioData(fileUri)  [react-native-audio-api、新規]
                            → extractAmplitudesFromAudioBuffer(audioBuffer) [新規・純粋関数]
```

## 検討した代替案

### 案1: `expo-audio`の`useAudioSampleListener`/`isMeteringEnabled`(不採用)

- リアルタイム再生中の振幅取得APIであり、ファイル全体を事前デコードするAPIではない
- 練習音声は「再生開始前に全波形を表示する」という現行UX要件(`functional-design.md`)を満たせない(再生済み範囲しか振幅を取得できない)
- GitHub上に未解決issueが複数存在し信頼性に懸念:
  - `expo/expo#40946`: Androidで`useAudioSampleListener`が発火しない
  - `expo/expo#37241`: メータリング値がレンダリングされない
  - `expo/expo#41779`: 取得したPCMデータが不正
- 録音音声(録音中にリアルタイム取得)には理論上有効だが、練習音声側の問題が解決しないため見送り

### 案2: 専用デコードライブラリ `react-native-audio-api`(採用)

- `decodeAudioData(fileUri)`でファイル全体をPCM(`AudioBuffer`)にデコードできる、ファイル単位の事前デコードAPI。既存の`WaveformService`の設計方針(「ファイルデコード→間引き」)と完全に一致する
- New Architecture(Fabric/TurboModules)対応が明記されている
- Expo Config Pluginが公式提供されており、Expo managed workflowでの導入が容易
- MP3/AAC/M4Aのデコードは内部でFFmpegを使用(ライブラリの`README`記載)。デメリットとしてFFmpegバイナリ同梱によりアプリサイズが数MB増加するが、デコード機能を無効化すると目的の機能が使えなくなるため許容する
- リアルタイム音声処理(`AudioContext`によるオーディオグラフ)機能もあるが、今回はファイルデコード(`decodeAudioData`)のみを使用し、`react-native-worklets`(オプショナルpeer依存、リアルタイム処理でのみ必要)は追加しない

## コンポーネント設計

### 1. `pcmAmplitudeExtractor.ts`(新規・純粋関数)

**責務**:
- `react-native-audio-api`の`decodeAudioData()`が返す`AudioBuffer`(`numberOfChannels`・`getChannelData(channel): Float32Array`を持つオブジェクト)から、フレームごとの振幅(全チャンネルの絶対値の最大、既に-1.0〜1.0に正規化済み)を抽出し`number[]`として返す

**実装の要点**:
- `wavPcmParser.ts`の`extractAmplitudes16Bit`と同じ「各フレームで全チャンネルの絶対値ピークを取る」アルゴリズムを、Float32Array入力向けに実装する
- `react-native-audio-api`の型に直接依存させず、`{ numberOfChannels: number; getChannelData(channel: number): Float32Array }`という最小限の構造的インターフェースを引数の型とする(実機なしでも決定的にユニットテスト可能にするため)
- チャンネル数0・フレーム数0の空バッファはガードし空配列を返す

### 2. `ExpoAudioDecoder.ts`(既存・修正)

**責務**:
- 拡張子による分岐: `.wav`は既存の`parseWavPcmAmplitudes`、それ以外は`decodeAudioData` + `extractAmplitudesFromAudioBuffer`

**実装の要点**:
- 既存のWAV分岐・エラーメッセージ・`File`クラス利用はそのまま維持し、else節の`throw new Error(...)`を新しいデコード処理に置き換えるのみ
- このファイルは実機なしでは実際のネイティブ呼び出しを検証できないため、既存方針どおり`vitest.config.ts`のcoverage除外対象を維持する(変更なし)

## データフロー

### MP3/M4Aファイルの波形生成
```
1. PracticePlaybackController/RecordingController が WaveformService.generate(fileUri, barCount) を呼ぶ
2. WaveformService が ExpoAudioDecoder.decode(fileUri) を呼ぶ
3. 拡張子が.wav以外のため、decodeAudioData(fileUri) で AudioBuffer を取得(react-native-audio-api、内部でFFmpegデコード)
4. extractAmplitudesFromAudioBuffer(audioBuffer) で number[] の振幅配列を取得
5. WaveformService が downsample/normalize してWaveformDataを生成
6. 呼び出し元は成功時そのまま表示、失敗時は既存どおりEMPTY_WAVEFORMにフォールバック(変更なし)
```

## エラーハンドリング戦略

新規のカスタムエラークラスは追加しない。既存どおり`ExpoAudioDecoder.decode()`が投げた例外は`WaveformService.generate()`内で捕捉され`AudioLoadError`にラップされる。`decodeAudioData`が失敗した場合(非対応コーデック、破損ファイル等)も同じ経路でハンドリングされ、呼び出し側(`PracticePlaybackController`/`RecordingController`)の既存のフォールバック処理(`EMPTY_WAVEFORM`)がそのまま機能する。

## テスト戦略

### ユニットテスト
- `pcmAmplitudeExtractor.ts`: `wavPcmParser.test.ts`と同様の観点でテストする
  - モノラル/ステレオでの各フレームのピーク抽出
  - 無音(全サンプル0)・最大振幅(-1.0/1.0)のケース
  - 空バッファ(`numberOfChannels: 0`または`length: 0`)
  - チャンネル間で振幅が異なる場合に最大値が採用されること

### 統合テスト
- `ExpoAudioDecoder.ts`自体は既存方針どおりネイティブ呼び出しを含むためvitestのカバレッジ対象外とする(変更なし)。実機検証は次回セッションで実施する

## 依存ライブラリ

```json
{
  "dependencies": {
    "react-native-audio-api": "^0.13.5"
  }
}
```

> `npx expo install react-native-audio-api` で追加(バージョン範囲は同コマンドの既定挙動に従う)。Config Pluginは`iosBackgroundMode: false` / `androidForegroundService: false` / `androidPermissions: []` を指定し、本アプリで不要なバックグラウンド音声・フォアグラウンドサービス関連の権限追加を無効化する。

## ディレクトリ構造

```
mobile/src/services/
├── AudioDecoder.ts                    (変更なし)
├── ExpoAudioDecoder.ts                (修正)
├── wavPcmParser.ts                    (変更なし)
├── wavPcmParser.test.ts               (変更なし)
├── pcmAmplitudeExtractor.ts           (新規)
└── pcmAmplitudeExtractor.test.ts      (新規)

mobile/
├── package.json                       (修正: react-native-audio-api追加)
└── app.json                           (修正: Config Plugin追加)
```

## 実装の順序

1. `pcmAmplitudeExtractor.ts`とそのテストを実装する(純粋関数、依存追加前でも実装・テスト可能)
2. `react-native-audio-api`を`mobile/package.json`に追加し`npm install`する
3. `mobile/app.json`にConfig Pluginを追加する
4. `ExpoAudioDecoder.ts`を修正し、MP3/M4A分岐を実装する
5. `npm test` / `npm run lint` / `npm run typecheck` / `npm run build`で品質を確認する
6. `docs/design/architecture.md`・`.steering/20260921-product-requirement-mvp/requirements.md`の関連記述(スコープ外・残課題)を更新する

## セキュリティ考慮事項

- Config Pluginのデフォルト設定はバックグラウンド音声再生用の権限・フォアグラウンドサービス(Android `FOREGROUND_SERVICE`等)を自動追加するが、本アプリはこの機能を使わないため`iosBackgroundMode: false`・`androidForegroundService: false`・`androidPermissions: []`を明示し、不要な権限をアプリに追加しない(最小権限の原則)

## パフォーマンス考慮事項

- FFmpegによるデコードは非圧縮PCMパースより処理コストが高い可能性があるが、`WaveformService`の設計どおりロード時に一度だけ実行しメモリキャッシュするため、再生中の再計算は発生しない
- PRDの「波形描画2秒以内」要件の実測は実機検証が前提のため次回セッションで確認する(`requirements.md`「スコープ外」参照)

## 将来の拡張性

- 案1(`useAudioSampleListener`)は、`WaveformService`のパフォーマンスが実機で問題になった場合の代替・追加手段として`architecture.md`に記載済みの方針を維持する

---

## 追記(実機検証後): 録音音声の波形生成方式をメータリング方式に変更

上記の設計(案2: `react-native-audio-api`によるファイルデコード)をAndroid実機(PR #10)で検証した結果、**練習音声(ユーザーが端末内から選択したMP3ファイル)は正常に波形表示されたが、録音音声(.m4a)は`FFmpegDecoder::openCodec failed: decoder not found`で波形生成に失敗する**ことが判明した。

### 根本原因の調査

- `RecordingController`から取得したエラーログ: `Failed to open file with FFmpeg decoder: FFmpegDecoder::openCodec failed: decoder not found`
- `react-native-audio-api`(v0.13.5)が依存する`software-mansion-labs/rn-audio-libs`(v3.1.0)のソースを取得し、Android用`libavcodec.so`の実バイナリを直接ダウンロード・調査した
  - ビルド設定(`scripts/ffmpeg_setup.sh`)は`--enable-decoder=aac,mp3,flac,alac`でAACデコーダーを明示的に有効化している
  - 実際のバイナリにも`ff_aac_decoder`シンボルが存在することを`strings`コマンドで確認した(=AACデコーダー自体はライブラリに組み込まれている)
- にもかかわらず実機でエラーになることから、Androidの`expo-audio`(`RecordingPresets.HIGH_QUALITY`、`outputFormat: 'mpeg4', audioEncoder: 'aac'`)が出力するAAC-in-MP4ストリームが、ffmpegの`mov`デマルチプレクサ上で「aac」とは別の内部コーデックID(LATM/LOASフレーミング等)にマッピングされている可能性が高いと推定した。このコーデックID用のデコーダー(`aac_latm`等)は有効化リストに含まれていない
- これは`RepeatingRecoder`側のコードでは修正できない、アップストリームライブラリのFFmpegビルド構成の制約と判断し、`software-mansion/react-native-audio-api`にissueとして報告した

### 変更後の設計(録音音声のみ)

```
RecordingController.stopRecording()
  └─ recordingSession.stop() → { fileUri, durationMs, amplitudes }
       └─ ExpoAudioEngine: 録音中 100ms間隔で recorder.getStatus().metering (dBFS) をポーリング
            └─ meteringToAmplitude(db) で線形振幅値(0.0〜1.0)に変換 [新規・純粋関数]
  └─ WaveformService.generateFromAmplitudes(amplitudes, targetSampleCount) [新規・同期メソッド]
       (ファイルデコードを伴わないため失敗しない。既存のdownsample/normalizeロジックを再利用)
```

練習音声側は当初設計(`react-native-audio-api`によるファイルデコード)のまま変更していない。`AudioEngine.RecordingSession.stop()`の戻り値に`amplitudes: number[]`を追加し、`RecordingController`は`WaveformService.generate()`(ファイルデコード)ではなく`generateFromAmplitudes()`(振幅データから直接生成)を呼ぶように変更した。

### 追加・変更したファイル

- `mobile/src/services/meteringAmplitude.ts`(新規・純粋関数): dBFS → 線形振幅(0.0〜1.0)変換
- `mobile/src/services/meteringAmplitude.test.ts`(新規)
- `mobile/src/services/WaveformService.ts`(修正): `generateFromAmplitudes()`を追加
- `mobile/src/controllers/AudioEngine.ts`(修正): `RecordingSession.stop()`の戻り値に`amplitudes`を追加
- `mobile/src/controllers/ExpoAudioEngine.ts`(修正): `isMeteringEnabled: true`指定、`recorder.getStatus()`のポーリングによる振幅収集
- `mobile/src/controllers/RecordingController.ts`(修正): `generateFromAmplitudes()`を使うよう変更、ファイルデコード失敗時のフォールバック処理(`AudioLoadError`捕捉・`console.warn`)を削除(発生しなくなったため)

### テスト戦略の追加

- `meteringAmplitude.ts`: 0dB→1.0、-20dB→0.1、-160dB/-Infinity/NaN→0付近、正のdB値は1.0にクランプ、という境界値を単体テストで検証
- `WaveformService.generateFromAmplitudes()`: 既存の`generate()`と同様の観点(通常ケース・空配列)を同期メソッドとして検証
- `RecordingController.test.ts`: `waveformService.generateFromAmplitudes`が録音セッションの`amplitudes`で呼ばれ、`generate`(ファイルデコード)が呼ばれないことを検証。ファイルデコード失敗を想定した`AudioLoadError`関連のテストは、その失敗経路自体が存在しなくなったため削除した
- `ExpoAudioEngine.ts`は既存方針どおり実機なしでは検証できないネイティブ配線コードとしてvitestのカバレッジ対象外を維持(変更なし)
