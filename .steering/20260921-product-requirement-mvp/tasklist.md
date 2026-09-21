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

## フェーズ7: 品質チェックと修正

- [x] すべてのテストが通ることを確認
  - [x] `npm test`(mobile/、ルートからの `npm test` 委譲も確認。55テスト全パス)
- [x] リントエラーがないことを確認
  - [x] `npm run lint`(mobile/、ルート委譲も確認)
- [x] 型エラーがないことを確認
  - [x] `npm run typecheck`(mobile/、ルート委譲も確認)
- [x] カバレッジ80%以上を確認
  - [x] `npm run test:coverage`(mobile/。全体97〜99%、閾値80%を達成)
- [x] `npm run build`(tsc)が成功することを確認し、`src/` に成果物が混入しないよう `tsconfig.json` に `outDir: "dist"` / `rootDir: "src"` を追加(当初 `outDir` 未設定でsrc直下に`.js`が生成される不具合を発見・修正)

## フェーズ8: ドキュメント更新

- [ ] `README.md` を更新(mobileアプリの起動手順を追記、必要に応じて)
- [ ] 実装後の振り返り(このファイルの下部に記録)

---

## 実装後の振り返り

### 実装完了日
(実装完了後に記載)

### 計画と実績の差分

(実装完了後に記載)

### 学んだこと

(実装完了後に記載)

### 次回への改善提案

(実装完了後に記載)
