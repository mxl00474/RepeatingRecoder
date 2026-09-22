# タスクリスト

## 🚨 タスク完全完了の原則

**このファイルの全タスクが完了するまで作業を継続すること**

### 必須ルール
- **全てのタスクを`[x]`にすること**
- 「時間の都合により別タスクとして実施予定」は禁止
- 「実装が複雑すぎるため後回し」は禁止
- 未完了タスク(`[ ]`)を残したまま作業を終了しない

### タスクスキップが許可される唯一のケース
以下の技術的理由に該当する場合のみスキップ可能:
- 実装方針の変更により、機能自体が不要になった
- アーキテクチャ変更により、別の実装方法に置き換わった
- 依存関係の変更により、タスクが実行不可能になった

---

## フェーズ1: 振幅抽出ロジック(純粋関数)の実装

- [x] `mobile/src/services/pcmAmplitudeExtractor.ts` を実装する
  - [x] `AudioBuffer`相当の最小構造(`numberOfChannels`, `getChannelData`)を受け取り`number[]`を返す関数を実装
  - [x] 空バッファ(チャンネル0/フレーム0)のガード処理を実装
- [x] `mobile/src/services/pcmAmplitudeExtractor.test.ts` を実装する
  - [x] モノラル・ステレオでのピーク抽出テスト
  - [x] 無音・最大振幅(-1.0/1.0)のテスト
  - [x] 空バッファのテスト
  - [x] チャンネル間で異なる振幅から最大値が採用されることのテスト

## フェーズ2: 依存関係とネイティブ設定の追加

- [x] `react-native-audio-api` を `mobile/package.json` に依存として追加する(`npx expo install` または `npm install`)
- [x] `mobile/app.json` の `plugins` に `react-native-audio-api` のConfig Pluginを、不要な権限・バックグラウンドモードを無効化した設定で追加する

## フェーズ3: ExpoAudioDecoderの拡張

- [x] `mobile/src/services/ExpoAudioDecoder.ts` を修正する
  - [x] 非WAV拡張子の分岐で`decodeAudioData`(react-native-audio-api)を呼び出す
  - [x] `extractAmplitudesFromAudioBuffer`で振幅配列に変換する
  - [x] WAV分岐(既存の`parseWavPcmAmplitudes`呼び出し)は変更しない
  - [x] ファイル先頭のコメント(制約の説明)を新しい実装内容に合わせて更新する

## フェーズ4: 品質チェックと修正

- [x] すべてのテストが通ることを確認
  - [x] `npm test`(13ファイル・90テストすべて成功)
- [x] リントエラーがないことを確認
  - [x] `npm run lint`
- [x] 型エラーがないことを確認
  - [x] `npm run typecheck`
- [x] ビルドが成功することを確認
  - [x] `npm run build`
- [x] カバレッジ閾値(80%)を満たすことを確認
  - [x] `npm run test:coverage`(全体99.83% stmts / 98.07% branch。新規`pcmAmplitudeExtractor.ts`は100%)

## フェーズ5: ドキュメント更新

- [x] `docs/design/architecture.md`「音声再生・録音ライブラリの選定調査」の「実装済みの波形デコーダーの制約」節を、MP3/M4A対応済みである旨に更新する
- [x] `.steering/20260921-product-requirement-mvp/requirements.md`「スコープ外」節のMP3/M4A波形表示に関する記述に、本対応で解消した旨の注記を追加する
- [x] 実装後の振り返り(このファイルの下部に記録)

## フェーズ6: 実機検証で判明した録音音声側の問題への対応(PR #10レビュー)

PR #10を実機(Android)でテストした結果、練習音声は正常に波形表示されたが、録音音声(.m4a)は`FFmpegDecoder::openCodec failed: decoder not found`で波形生成に失敗することが判明した。詳細調査の結果、`react-native-audio-api`のFFmpegビルド構成に起因するアップストリームの制約と判断し、録音音声のみメータリング方式に変更した(`design.md`「追記(実機検証後)」参照)。

- [x] エラーの原因調査
  - [x] `RecordingController`の波形生成失敗時にエラー内容を`console.warn`で出力するよう修正(原因切り分けのため)
  - [x] ユーザーに実機での再現・ログ提供を依頼し、実際のエラーメッセージを確認
  - [x] `react-native-audio-api`/`rn-audio-libs`のソース・実バイナリを取得し根本原因を特定(FFmpegビルドにaacデコーダーは含まれるが、Android録音のAAC-in-MP4ストリームが別のコーデックIDにマッピングされている可能性が高いと推定)
- [x] 録音音声の波形生成方式をメータリング方式に変更する
  - [x] `mobile/src/services/meteringAmplitude.ts`(dBFS→線形振幅変換の純粋関数)を実装
  - [x] `mobile/src/services/meteringAmplitude.test.ts`を実装
  - [x] `mobile/src/services/WaveformService.ts`に`generateFromAmplitudes()`を追加
  - [x] `mobile/src/controllers/AudioEngine.ts`の`RecordingSession.stop()`に`amplitudes`を追加
  - [x] `mobile/src/controllers/ExpoAudioEngine.ts`で`isMeteringEnabled: true`指定・`recorder.getStatus()`ポーリングによる振幅収集を実装
  - [x] `mobile/src/controllers/RecordingController.ts`を`generateFromAmplitudes()`使用に変更し、不要になったファイルデコード失敗時のフォールバック処理を削除
- [x] 既存テストの更新
  - [x] `RecordingController.test.ts`: ファイルデコード失敗系のテストを削除し、`generateFromAmplitudes`呼び出しの検証に置き換え
  - [x] `MainScreen.integration.test.tsx`: フェイクの`RecordingSession.stop()`に`amplitudes`を追加
  - [x] `WaveformService.test.ts`: `generateFromAmplitudes`のテストを追加
- [x] 品質チェック
  - [x] `npm test`(14ファイル・97テスト全成功)
  - [x] `npm run lint`
  - [x] `npm run typecheck`
  - [x] `npm run build`
  - [x] `npm run test:coverage`(全体99.83% stmts / 98.08% branch。閾値80%達成)
- [x] ドキュメント更新
  - [x] `docs/design/architecture.md`の波形生成方式の説明を練習音声/録音音声で分けて更新し、根本原因調査の詳細を追記
  - [x] `design.md`に「追記(実機検証後)」セクションを追加
- [x] ~~アップストリームへのissue報告(`software-mansion/react-native-audio-api`)をClaude Codeが直接実行~~(技術的理由により実施不可: このセッションのGitHub認証情報は`mxl00474/RepeatingRecoder`にのみスコープされており、無関係な外部リポジトリへのissue作成権限がない(`software-mansion/react-native-audio-api`へのAPIアクセスは403)。代わりに、ユーザーが手動で投稿できるissue本文案を作成してユーザーに提供した)

## フェーズ7: 波形の左圧縮バグ修正・サンプリング数見直し(PR #10レビュー続き)

フェーズ6の修正後、実機で「波形が録音時間全体に対して先頭側に圧縮されて見える」との報告があり、さらに「サンプリング数(150)を増やせないか」との要望があった。

- [x] 波形の左圧縮バグの調査・修正
  - [x] `WaveformService.downsample()`が固定バケットサイズ方式のため、生データの要素数が`targetSampleCount`より少ない場合に先頭側のバケットにしか値が入らない潜在バグを特定(ファイルデコード方式では顕在化しないが、メータリング方式のような疎なデータで顕在化)
  - [x] 各バケットの範囲を生データ全体に対する比率で決定する方式に変更(要素数の多寡によらず全バケットに均等分配)
  - [x] 再現テストを追加(`WaveformService.test.ts`: 疎なデータでも末尾付近に値が存在することを検証)
- [x] サンプリング数の見直し(150→1000)とパフォーマンストレードオフの説明
  - [x] `WaveformView.tsx`がサンプル数分のSVG `<Rect>`を描画し、かつ再生位置更新(100ms間隔)のたびに全バーを再生成している点を調査し、ユーザーに影響を説明
  - [x] ユーザーの承認を得て1000に決定、あわせて波形バーのメモ化对応も承認を得た
  - [x] `TARGET_WAVEFORM_SAMPLE_COUNT`を`WaveformService.ts`にエクスポートする共有定数として一本化(`PracticePlaybackController.ts`/`RecordingController.ts`の重複定義を解消)し、値を1000に変更
  - [x] `WaveformView.tsx`: 波形バー(`<Rect>`群)を`WaveformBars`として切り出し`React.memo`化。`positionMs`変化時は位置バー(`<Line>`)のみ再レンダリングされ、波形バーは`peaks`/`barGap`/`color`が変わらない限り再生成されない
- [x] 品質チェック
  - [x] `npm test`(14ファイル・99テスト全成功)
  - [x] `npm run lint`
  - [x] `npm run typecheck`
  - [x] `npm run build`
  - [x] `npm run test:coverage`(全体99.83% stmts / 98.09% branch。閾値80%達成)

## フェーズ8: 短い録音で波形が粗く見える問題への対応(PR #10レビュー続き)

サンプリング数1000化後、ユーザーから「5秒程度の録音だと1000本でも粗く見える」との報告があった。調査の結果、バー本数ではなく録音音声側の元データ点数(メータリングのポーリング間隔100ms、5秒で約50点)がボトルネックと判明。

- [x] 原因調査: バー本数を増やしても元の振幅データ点数(ポーリング間隔依存)が少なければ同じ値の繰り返しになるだけで解像度は上がらないことを説明
- [x] `mobile/src/controllers/ExpoAudioEngine.ts`の`METERING_POLL_INTERVAL_MS`を100ms→30msに短縮(ユーザー承認済み)
- [x] 品質チェック(`npm test`/`lint`/`typecheck`/`build`すべて成功。このファイルは実機なしでは検証できないネイティブ配線コードのため既存方針どおりvitestのカバレッジ対象外)

---

## 実装後の振り返り

### 実装完了日
2026-09-22

### 対応したissue
Issue #3「MP3/M4Aファイルの波形表示に対応する(P1最優先)」

### 計画と実績の差分

**計画と異なった点**:
- Issueコメントで「まず調査、決定は調査結果を見てから」という明示的な要望があったため、当初のワークフロー(調査なしで即実装)を変更し、実装着手前にリポジトリオーナーへ2案(expo-audioのリアルタイム振幅取得 vs 専用デコードライブラリ)の調査結果を提示し、方向性の承認を得てから設計・実装フェーズに進んだ
- 調査の過程で、当初issue本文に挙がっていなかった具体的なライブラリ候補(`react-native-audio-api` by Software Mansion)をWeb検索・npm/GitHubソース調査により特定し、これを専用デコードライブラリ案の実体として採用した
- `react-native-audio-api`のConfig Pluginはデフォルトでバックグラウンド音声再生・Androidフォアグラウンドサービス関連の権限を追加する仕様だったため、本アプリの用途(ファイルデコードのみ、再生自体はexpo-audioが担当)には不要と判断し、`iosBackgroundMode: false`/`androidForegroundService: false`/`androidPermissions: []`を明示して最小権限に抑えた(設計時に想定していた以上に踏み込んだ設定調査が必要だった)

**新たに必要になったタスク**:
- なし(計画したタスクをそのまま実行できた)

**技術的理由でスキップしたタスク**:
- なし(全タスク完了)

### 学んだこと

**技術的な学び**:
- `react-native-audio-api`の`decodeAudioData(fileUri)`はファイルパス文字列を直接受け取りPCM(`AudioBuffer`)を返すファイル単位の事前デコードAPIであり、既存の`WaveformService`が採用する「ファイルデコード→間引き」設計とインターフェースレベルで完全に一致した。これにより`AudioDecoder`インターフェース自体は無変更のまま、`ExpoAudioDecoder`内部の分岐追加のみで対応でき、`WaveformService`/`PracticePlaybackController`/`RecordingController`/`App.tsx`への変更が一切不要だった(依存性逆転の設計が効果を発揮した例)
- `expo-audio`の`useAudioSampleListener`はGitHub上でAndroid非動作(#40946)・不正なPCMデータ(#41779)等の未解決issueが複数あり、2026年9月時点では本番採用のリスクが高いことが分かった。加えて「リアルタイム振幅取得」という方式自体が「再生前に全波形表示」という本アプリのUX要件と根本的に相性が悪い(再生済み範囲しか取得できない)ことも、実装前の調査で判明した重要な制約だった
- `react-native-audio-api`はnpmのpeerDependenciesMetaで`react-native-worklets`をoptionalと明記しており、リアルタイムのオーディオグラフ/ワークレット機能を使わない(`decodeAudioData`のみ利用する)本用途では追加不要と判断できた。npmレジストリのメタデータやパッケージのソースコードを直接確認することで、ドキュメントの要約だけでは分からない正確な依存関係を把握できた
- ライブラリが公式に提供するJestモック(`react-native-audio-api/jest`相当、`decodeAudioData`が常に無音のAudioBufferを返す実装)の存在を確認したが、実際に使う`decodeAudioData`呼び出し自体は`ExpoAudioDecoder.ts`という「配線コード」に閉じ込め、振幅抽出という実質的なロジックは`pcmAmplitudeExtractor.ts`という純粋関数に分離してテストする方針を貫いた(既存の`wavPcmParser.ts`と同じパターン)。これにより、ネイティブ依存を持ち込みつつも実機なしで決定的にテスト可能な範囲を最大化できた

**プロセス上の改善点**:
- Issueコメントに「調査してから決めたい」という明確な意思決定要求があった場合に、自動実行ワークフローの「決して停止しない」原則よりもユーザー(issue起票者)の意思決定権を優先したのは適切な判断だった。調査結果を先に提示したことで、手戻りのリスクを避けつつユーザーの合意形成ができた
- 実装順序を「純粋関数(ロジック)を先に実装・テスト→依存追加→配線コード修正」とすることで、依存関係の追加(ネットワークアクセスを伴う操作)より前にロジックの正しさを検証でき、後工程のリスクを下げられた

### 次回への改善提案
- 次回、実機/シミュレータが使える環境でMP3/M4Aファイルの波形表示を実際に検証すること。具体的には: (1) 実際のMP3/M4Aファイルで`decodeAudioData`が正しくPCMを返すか、(2) New Architecture(Fabric/TurboModules)環境で`react-native-audio-api`がクラッシュしないか(姉妹プロジェクトで`react-native-track-player`のNew Architecture非互換クラッシュが実際に発生した前例があるため特に注意)、(3) PRDの「波形描画2秒以内」の非機能要件を数分程度の音声ファイルで実測できるか、を確認すること
- Config Pluginのオプション(`iosBackgroundMode`/`androidForegroundService`等)は`npx expo prebuild`でネイティブプロジェクトを生成して初めて実際の設定内容(Info.plist/AndroidManifestの差分)を確認できる。次回実機検証時にprebuild結果を確認し、意図しない権限・設定が追加されていないか確かめること
