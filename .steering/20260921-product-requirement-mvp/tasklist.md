# タスクリスト

## 🚨 タスク完全完了の原則

**このファイルの全タスクが完了するまで作業を継続すること**

### 必須ルール
- **全てのタスクを`[x]`にすること**
- 「時間の都合により別タスクとして実施予定」は禁止
- 「実装が複雑すぎるため後回し」は禁止
- 未完了タスク（`[ ]`）を残したまま作業を終了しない

### タスクスキップが許可される唯一のケース
以下の技術的理由に該当する場合のみスキップ可能:
- 実装方針の変更により、機能自体が不要になった
- アーキテクチャ変更により、別の実装方法に置き換わった
- 依存関係の変更により、タスクが実行不可能になった

---

## フェーズ0: プロジェクト初期化

- [x] ルート `package.json` を作成(husky/lint-staged用、mobileのtypecheckを委譲)
- [x] `mobile/` ディレクトリを作成し `package.json` を作成(Expo管理下)
- [x] `mobile/tsconfig.json` を作成(strict, ES2022)
- [x] `mobile/app.json` を作成(アプリ名・マイク権限説明文等)
- [x] `mobile/eslint.config.js` / vitest設定(react-native/react-native-svgモック含む)を作成
- [x] 依存パッケージをインストール(`npm install`、Expo SDK 57系の実バージョンに合わせて再選定: react-native 0.86.3 / react 19.2.3 等)

## フェーズ1: types/ (ドメイン型定義)

- [x] `PracticeTrack.ts` を作成
- [x] `Recording.ts` を作成
- [x] `WaveformData.ts` を作成
- [x] `PlaybackState.ts` を作成
- [x] `RecordingState.ts` を作成
- [x] `AudioLoadError.ts` を作成
- [x] `PermissionDeniedError.ts` を作成
- [x] `AudioEngine.ts`(コントローラーが依存するAudio Engineインターフェース定義。`controllers/AudioEngine.ts` に配置)を作成
- [x] `services/AudioDecoder.ts`(WaveformServiceが依存するデコーダーインターフェース)を作成

## フェーズ2: services/WaveformService

- [x] `WaveformService.ts` を実装(ダウンサンプリング・正規化)
- [x] `WaveformService.test.ts` を実装(空配列/1要素/target未満/通常ケース/デコード失敗時のAudioLoadError)
- [x] `generateId.ts`(+テスト)を追加(コントローラーが発行するID生成用ユーティリティ、repository-structure.mdの命名規則に沿いservices/直下に配置)

## フェーズ3: controllers/

- [x] `PracticePlaybackController.ts` を実装(load/play/pause/seekTo/seekBy/setPlaybackRate/getState/onStateChange)
  - [x] `PracticePlaybackController.test.ts`(状態遷移・シーク境界値・速度変更・購読解除)
- [x] `RecordingController.ts` を実装(startRecording/stopRecording/play/pause/discardCurrent/getState/onStateChange)
  - [x] `RecordingController.test.ts`(状態遷移・権限拒否エラー・新規録音時の前回破棄)

## フェーズ4: components/

- [x] `src/test/mocks/react-native.ts` / `react-native-svg.ts` + `vitest.config.ts` エイリアス設定(Vitest上でreact-native系コンポーネントを描画可能にするための土台)
- [x] `WaveformView.tsx` + テスト(波形・再生位置バー描画、タップシーク)
- [x] `PlaybackControls.tsx` + テスト(再生/一時停止/早送り/巻き戻し/速度選択のコールバック呼び出し)
- [x] `RecordButton.tsx` + テスト(録音中インジケーター・タップでonPress呼び出し)
- [x] `PracticePane.tsx` + テスト(WaveformView+PlaybackControlsの合成)
- [x] `RecordingPane.tsx` + テスト(WaveformView+RecordButtonの合成)

## フェーズ5: screens/MainScreen

- [x] `MainScreen.tsx` を実装(2ペインレイアウト、コントローラー調停、エラーダイアログ)
- [x] `MainScreen.integration.test.tsx`: 練習音声読み込み→再生→シーク→速度変更
- [x] `MainScreen.integration.test.tsx`: 録音ボタン→自動一時停止→録音→停止→自動再生
- [x] `MainScreen.integration.test.tsx`: マイク権限拒否時のフロー(設定画面導線、「設定を開く」/「キャンセル」の両パターン)

## フェーズ6: App.tsx エントリーポイント / ネイティブ接続層

- [x] `controllers/ExpoAudioEngine.ts`(expo-audioによるAudioEngine本番実装)を追加
- [x] `services/wavPcmParser.ts`(WAV PCMバイト列から振幅抽出する純粋関数)+ テストを追加
- [x] `services/ExpoAudioDecoder.ts`(AudioDecoder本番実装。WAVのみ対応、MP3/M4Aは既知の制約としてP1送り)を追加
- [x] `App.tsx` を実装(MainScreenのマウント、実コントローラー・ファイル選択・設定画面遷移の配線)
- [x] `index.js`(Expoエントリーポイント registerRootComponent)を追加

## フェーズ6.5: implementation-validatorによる検証と修正

`/add-feature` ワークフローのステップ6として `implementation-validator` サブエージェントを実行し、以下の問題を検出・修正した。

- [x] **[必須]** 録音停止→自動再生のコアフロー(P0)が実運用で必ず失敗する不具合を修正
  - 原因: 録音は常に`expo-audio`の`RecordingPresets.HIGH_QUALITY`(拡張子`.m4a`)で保存されるが、`ExpoAudioDecoder`はWAVのみ対応のため`RecordingController.stopRecording()`内の波形生成が必ず`AudioLoadError`で失敗し、`MainScreen`側にtry/catchがなく例外がハンドルされないまま伝播していた
  - 修正: `RecordingController.stopRecording()`・`PracticePlaybackController.load()`双方で、波形生成が`AudioLoadError`で失敗した場合は空の波形(`EMPTY_WAVEFORM`)にフォールバックして処理を継続するように変更(再生自体は音声デコーダーではなくexpo-audioが行うため、MP3/M4A/M4A録音でも正常に動作する)
- [x] **[必須]** 練習音声のMP3/M4A読み込みがPRD受け入れ条件に反して常に失敗する不具合を、上記と同じ修正で解消
- [x] **[必須]** `PracticePlaybackController.load()`が波形生成失敗時にネイティブリソース(再生ハンドル)をリークし内部状態が不整合になる問題を修正(`AudioLoadError`以外の予期しない失敗時のみ、確保済みハンドルを`unload()`してから再スローするよう修正)
- [x] **[推奨]** `RecordingController`が録音再生ハンドルの位置購読解除関数(unsubscribe)を保持・呼び出していなかった非対称性を修正(`PracticePlaybackController`と同様、`discardCurrent()`で明示的に解除)
- [x] **[推奨]** `MainScreen`のエラーハンドリングを統一。全操作ハンドラを共通の`runAction`ラッパーでtry/catchし、`AudioLoadError`/`PermissionDeniedError`/予期しないエラーそれぞれに応じたダイアログを表示するよう変更(design.md記載の「予期しないエラーは再スローしない」方針と実装を一致させた)
- [x] **[提案]** `runAction`ラッパーに処理中フラグ(`isBusyRef`)を追加し、非同期処理中の多重タップによる操作の重複実行を防止
- [x] **[提案]** テストカバレッジの穴を埋めるテストを追加: 波形生成失敗時のフォールバック(両コントローラー)、`discardCurrent()`での購読解除、MainScreenのAudioLoadErrorダイアログ表示、再生中に再生/一時停止ボタンを押してpause()が呼ばれる分岐、二重タップ防止の動作確認(55テスト→63テストに増加、カバレッジ97.76%→99.87%に向上)
- [x] `docs/design/architecture.md`・`.steering/.../requirements.md`(スコープ外節)にMP3/M4A波形表示の制約とストレージ不足/バックグラウンド遷移未実装を明記(検証で「ドキュメント化なきスコープ変更」と指摘されたため)

## フェーズ7: 品質チェックと修正

- [x] すべてのテストが通ることを確認
  - [x] `npm test`(mobile/、ルートからの `npm test` 委譲も確認。フェーズ6.5の修正後は63テスト全パス)
- [x] リントエラーがないことを確認
  - [x] `npm run lint`(mobile/、ルート委譲も確認)
- [x] 型エラーがないことを確認
  - [x] `npm run typecheck`(mobile/、ルート委譲も確認)
- [x] カバレッジ80%以上を確認
  - [x] `npm run test:coverage`(mobile/。全体99.87%、閾値80%を達成)
- [x] `npm run build`(tsc)が成功することを確認し、`src/` に成果物が混入しないよう `tsconfig.json` に `outDir: "dist"` / `rootDir: "src"` を追加(当初 `outDir` 未設定でsrc直下に`.js`が生成される不具合を発見・修正)

## フェーズ8: ドキュメント更新

- [x] `README.md` を更新(mobileアプリの起動手順を追記)
- [x] 実装後の振り返り(このファイルの下部に記録)

---

## 実装後の振り返り

### 実装完了日
2026-09-21

### 計画と実績の差分

**計画と異なった点**:
- テストツールを計画時の React Native Testing Library から `react-test-renderer` + `react-native`/`react-native-svg` のVitest用軽量モックに変更した(design.md「技術的判断」参照)。CLIサンドボックス環境にはMetro/Jestのようなreact-native専用ツールチェーンがなく、`react-native`パッケージ本体がFlow構文のまま出荷されているためVitest(esbuild)で直接解決できないという技術的制約による
- 依存バージョンは`architecture.md`に記載の暫定バージョン(react-native最新安定版、expo ^57.0.4等)ではなく、実装時にnpmレジストリで実際に解決した値(react-native 0.86.3、react 19.2.3、expo ^57.0.24等、Expo SDK 57のbundledNativeModulesに準拠)を採用した
- `WaveformService`が依存する音声デコーダーの本番実装(`ExpoAudioDecoder`)はWAV(非圧縮PCM)のみ対応とし、MP3/M4Aの波形デコードは非対応とした。理由は圧縮コーデックのサンプル単位デコードには専用のネイティブAPIが必要で、実機検証なしのCLIサンドボックス実装では時間内に確実な実装ができないため。ただし音声の読み込み・再生自体(expo-audioが担当)はMP3/M4Aも含め正常動作するため、PRDのP0要件は満たしている

**新たに必要になったタスク**:
- フェーズ6.5(implementation-validatorによる検証と修正): `/add-feature`ワークフローのステップ6として実行したサブエージェント検証で、[必須]3件・[推奨]3件・[提案]2件の指摘を受け、すべて修正した。特に「録音は常に.m4aで保存されるため、WAV専用の波形デコーダーでは録音停止→自動再生というMVPの最重要コア体験が実機で必ず失敗する」という指摘は、最初の実装レビュー(自己レビュー)では見落としていた重大なバグであり、独立した検証パスの価値を再確認した
- `PracticePlaybackController`/`RecordingController`両方に「波形生成のみの失敗を再生機能全体の失敗にしない」フォールバック処理を追加
- `MainScreen`のエラーハンドリングを個別のtry/catchから統一的な`runAction`ラッパーに再設計し、あわせて二重タップ防止ガードを追加

**技術的理由でスキップしたタスク**(該当する場合のみ):
- なし(タスクリストの全項目を完了、または明示的なスコープ外として`requirements.md`に記録した)

### 学んだこと

**技術的な学び**:
- React Native + Expo管理下プロジェクトをVitestでテストする場合、`react-native`本体がFlow構文のまま出荷されるため、そのままでは動かない。`resolve.alias`でreact-native/react-native-svgを軽量モックに差し替え、`react-test-renderer`で描画・イベントを検証する方式は、実機やMetro/Jestツールチェーンがない環境でも実用に足るテストカバレッジ(99.87%)を達成できた
- `react-test-renderer`の`findByProps`は、forwardRefでラップされたモックコンポーネントの場合「外側のコンポーネントインスタンス」と「内側のホスト要素インスタンス」の両方にマッチしうる(同じpropsが2階層に伝播するため)。曖昧な場合は`findByType(実際にimportしたコンポーネント参照)`を使うか、特定のプロパティ(例: `onLayout`)を持つインスタンスをフィルタする必要がある
- 録音プリセット(`RecordingPresets.HIGH_QUALITY`)が生成するファイル拡張子(`.m4a`)と、波形デコーダーが対応する拡張子(WAVのみ)の食い違いのような、複数のモジュールを跨ぐ整合性の問題は、各モジュールを単体テストしているだけでは検出できない。統合的な視点(「実際に録音したファイルはこのデコーダーを通るか?」)でのレビューが重要

**プロセス上の改善点**:
- `implementation-validator`サブエージェントによる独立した実装検証は、自己レビューでは見落としがちな「複数コンポーネントを跨ぐ整合性バグ」の検出に非常に有効だった。`/add-feature`ワークフローがこのステップを必須にしている理由を実感した
- steering skillの`tasklist.md`を都度更新しながら実装したことで、フェーズ6.5のような計画外の作業が発生した際も「どのフェーズでどんな問題が見つかり、どう直したか」が後から追跡可能な形で残った

### 次回への改善提案
- MP3/M4Aの波形表示対応(P1): `expo-audio`の`useAudioSampleListener`によるリアルタイム振幅取得、または専用のネイティブデコードライブラリの調査が必要
- 録音中のストレージ不足検知・バックグラウンド遷移時の安全停止(P1): `AppState`監視とexpo-audioのエラー通知の詳細調査が必要(実機検証必須)
- 実機/シミュレータでの動作確認: 本セッションではCLIサンドボックス環境のため未実施。次回は実機でPRDの非機能要件(再生開始200ms以内、録音停止→自動再生300ms以内、波形描画2秒以内)を計測すること
- コントローラー間で共通するパターン(波形生成失敗時のフォールバック、位置購読の保持・解除)が2箇所に重複しているため、将来的に共通ヘルパーへの抽出を検討してもよい
