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

スキップ時は必ず理由を明記:
```markdown
- [x] ~~タスク名~~（実装方針変更により不要: 具体的な技術的理由）
```

---

## フェーズ1: 不具合1 - 画面の薄暗さ解消

- [x] `app.json` の `userInterfaceStyle` を `"light"` に変更
- [x] `MainScreen` のルートコンテナに明示的な `backgroundColor` を追加
- [x] `RecordingPane` のテキストボタン(再生/一時停止)に明示的な文字色・背景色を追加
- [x] `PracticePane` 周辺(選択ボタン等)に明示的な文字色・背景色を追加

## フェーズ2: 不具合2 - 未ロード時のエラーメッセージ改善

- [x] `types/TrackNotLoadedError.ts` を新規作成
- [x] `PracticePlaybackController.requireHandle()` で `TrackNotLoadedError` をスローするよう変更
- [x] `RecordingController.requirePlaybackHandle()` で `TrackNotLoadedError` をスローするよう変更
- [x] `MainScreen.runAction()` に `TrackNotLoadedError` のcatch分岐を追加(分かりやすいAlert表示)
- [x] `PracticePlaybackController.test.ts` の関連テストを更新
- [x] `RecordingController.test.ts` の関連テストを更新
- [x] `MainScreen.integration.test.tsx` に未ロード時再生のテストケースを追加

## フェーズ3: 不具合3・4・5 - WaveformViewの表示改善

- [x] `WaveformView` に `hasContent` propを追加し、波形空時の代替メッセージ表示を実装
- [x] `WaveformView` の位置バー(`Line`)に `vectorEffect="non-scaling-stroke"` を適用し細線化
- [x] `WaveformView` の位置バー色を波形バー色から独立させる(`positionColor` prop追加)
- [x] `PracticePane`/`RecordingPane` から `positionColor="#e53935"`(赤)・`hasContent` を渡すよう変更
- [x] `WaveformView.test.tsx` に代替メッセージ・vectorEffect・positionColorのテストを追加
- [x] `PracticePane.test.tsx` / `RecordingPane.test.tsx` の関連props受け渡しテストを更新

## フェーズ4: 不具合4根本対応 - 位置更新のポーリング化

- [x] `ExpoAudioEngine.toPlaybackHandle()` の `onPositionChange` を `setInterval` ポーリング方式に変更

## フェーズ5: 不具合6・8 - TransportControls / PlaybackRateControls 新規作成

- [x] `components/TransportControls.tsx` を新規作成(3等分・大型ボタン・記号ラベル)
- [x] `components/TransportControls.test.tsx` を新規作成
- [x] `components/PlaybackRateControls.tsx` を新規作成(ラベル付き・拡大ボタン)
- [x] `components/PlaybackRateControls.test.tsx` を新規作成
- [x] `components/PlaybackControls.tsx` / `PlaybackControls.test.tsx` を削除
- [x] `PracticePane.tsx` を `TransportControls` + `PlaybackRateControls` を使う形に更新
- [x] `PracticePane.test.tsx` を更新

## フェーズ6: 不具合9 - 余白の除去

- [x] `PracticePane` コンテナのスタイルから `flex: 1` を除去しレイアウト崩れを解消
- [x] 目視確認用に `MainScreen.tsx` のスタイル定義を確認・必要なら微調整

## フェーズ7: 不具合7 - 練習音声再生完了時の挙動修正

- [x] `PracticePlaybackController` の位置イベントリスナーに終端検知(自動一時停止)を実装
- [x] `PracticePlaybackController.play()` に終端からの先頭シーク処理を実装
- [x] `PracticePlaybackController.test.ts` に再生完了→自動一時停止→再頭出しのテストを追加

## フェーズ8: 不具合10 - 録音音声の再生コントロール追加

- [x] `RecordingController` に `seekTo(positionMs)` を追加
- [x] `RecordingController` に `seekBy(deltaMs)` を追加
- [x] `RecordingController.test.ts` に `seekTo`/`seekBy` のテストを追加
- [x] `RecordingPane.tsx` に `TransportControls` を組み込み、再生/早送り/巻き戻しを追加
- [x] `RecordingPane.test.tsx` を更新
- [x] `MainScreen.tsx` に録音音声の早送り/巻き戻しハンドラを追加し `RecordingPane` に配線
- [x] `MainScreen.integration.test.tsx` に録音音声の早送り/巻き戻しのテストケースを追加

## フェーズ9: 品質チェックと修正

- [x] すべてのテストが通ることを確認
  - [x] `npm test`(81件全てパス、カバレッジ99.79%)
- [x] リントエラーがないことを確認
  - [x] `npm run lint`
- [x] 型エラーがないことを確認
  - [x] `npm run typecheck`

## フェーズ10: ドキュメント更新

- [x] `docs/design/functional-design.md` の「カラーコーディング」節を、位置バーが
      両パネルとも赤色である旨に更新
- [x] 実装後の振り返り（このファイルの下部に記録）

## フェーズ11: 実機検証によるフォローアップ(PR #6レビューコメント対応)

PRオーナーによる実機テストで、フェーズ1〜10完了後も以下が未解消と判明したため追加対応する。

- [x] 練習音声が最後まで再生後に再度再生できない問題を再修正
  - [x] 原因調査: `onPositionChange`のポーリング値だけでは終端を確実に検知できず
        (`currentTime`が`duration`と正確に一致するとは限らない)、以前の修正が
        不安定だったと判明
  - [x] `AudioEngine.PlaybackHandle`に`onPlaybackFinished`を追加
  - [x] `ExpoAudioEngine`で`playbackStatusUpdate`の`didJustFinish`を購読するよう実装
  - [x] `PracticePlaybackController`を`onPlaybackFinished`ベースの終端検知に変更
  - [x] 関連テスト(`PracticePlaybackController.test.ts`他のフェイクハンドル)を更新
- [x] 録音音声の再生ボタンが見えない問題への対応(レイアウト修正に伴い解消)
- [x] 練習音声・録音音声ペイン間の無駄な空白を再調査・解消
  - [x] 原因調査: `PracticePane`から`flex:1`を外した際、空白の発生箇所が
        移動しただけで解消していなかったと判明。また`WaveformView`の高さが
        80px固定だったため、画面の縦幅を活かせていなかった
  - [x] `WaveformView`を固定高さからflexで親を埋める方式に変更
  - [x] `PracticePane`/`RecordingPane`を「波形エリア:操作パネルエリア=3:1」の
        flex比率で再構成
  - [x] `MainScreen`の`topPane`/`bottomPane`ラッパーを廃止し、
        `PracticePane`/`RecordingPane`を直接1:1のflexで配置
  - [x] 「練習音声を選択」ボタンを`MainScreen`から`PracticePane`内に移動
- [x] `RecordButton`を丸型から四角形に変更し、アイドル時はマイクアイコン、
      録音中は四角いボタン内に赤い丸のアイコンを表示するよう変更
- [x] Android端末でステータスバーに画面上部が被る問題を修正
  (`Platform.OS==='android'`時に`StatusBar.currentHeight`分のpaddingTopを追加。
  新規ライブラリ追加は行わずReact Native標準APIのみで対応)
- [x] 上記変更に伴うテスト更新(`RecordButton.test.tsx`, `PracticePane.test.tsx`,
      `MainScreen.integration.test.tsx`のフェイクハンドル等)
- [x] `npm test`(82件全パス)・`npm run lint`・`npm run typecheck`の再確認

---

## 実装後の振り返り

### 実装完了日
2026-09-21

### 計画と実績の差分

**計画と異なった点**:
- `RecordingPane` のコンテナは `PracticePane` と異なり `flex: 1` を残した(設計時は
  一律で除去する想定だったが、`RecordingPane` の下には他の兄弟要素がなく、
  除去しても不具合9のような「不自然な空白」を生まないため、既存の見た目への
  影響を最小化する目的で当初案から変更した)。
- 位置バー太さの根本原因は当初「実機でのイベント発火頻度」を疑っていたが、
  コードを詳細に確認した結果、`WaveformView` の `viewBox="0 0 100 80"` +
  `preserveAspectRatio="none"` による非等方スケーリングで `strokeWidth` が
  横方向に引き伸ばされていたことが直接の原因だと判明し、
  `vectorEffect="non-scaling-stroke"` で確実に解決できた。

**新たに必要になったタスク**:
- `findAllByProps` のデフォルト(`deep: true`)がforwardRefラッパー/ホスト要素の
  二重登録により想定より多くマッチすることが実装中に判明し、新規テストでは
  `{ deep: false }` を明示的に指定する対応が必要だった(既存の `WaveformView`
  のテストヘルパーで同種の問題への対処例があったため、パターンを踏襲した)。

**技術的理由でスキップしたタスク**（該当する場合のみ）:
- なし(全タスクを計画通り実装完了)。

### フェーズ11追記(実機検証フォローアップ、2026-09-22)

PRオーナーによる実機での動作確認で、当初「解消済み」と判断していた3件
(練習音声の再終端問題・録音再生ボタンの非表示・無駄な空白)が実際には
再現することが分かった。原因は以下の通りで、いずれもユニットテストの
モック(`react-native`のフェイク実装)では検知できない、レイアウト計算や
ネイティブAPIの実挙動に起因するものだった:

- `onPositionChange`のポーリング値だけに依存した終端検知は、`currentTime`が
  `duration`と正確に一致する保証がないため不安定だった。expo-audioが提供する
  `didJustFinish`シグナルを使うべきだった(当初のポーリング化対応で、この
  シグナルを提供していたイベントリスナーを丸ごと置き換えてしまったことが
  遠因)。
- `WaveformView`の高さが80px固定だったため、`flex`でコンテナのサイズを
  調整しても波形エリア自体は伸長せず、結果的に「空白」を移動させただけに
  なっていた。UIレイアウトの不具合はユニットテスト(react-test-renderer)
  だけでは検出しにくく、実機/実ブラウザでの目視確認が重要だと再認識した。

### 学んだこと

**技術的な学び**:
- react-native-svg の `Line`/`Rect` に `preserveAspectRatio="none"` な `Svg` を
  組み合わせる場合、`strokeWidth` は非等方にスケールされるため、線の太さを
  画面幅に依存させたくない場合は `vectorEffect="non-scaling-stroke"` が必要。
- `react-test-renderer` の `findAllByProps`/`findAllByType` はデフォルトで
  `deep: true` (祖先要素にマッチした後もその子孫を探索し続ける)のに対し、
  `find`/`findByProps` などの単数形メソッドは内部で `deep: false` を使うため
  挙動が異なる。forwardRefでホストコンポーネントをラップするテストモックでは、
  複数形メソッドを使う際に明示的に `{ deep: false }` を指定する必要がある。
- ネイティブイベント(`playbackStatusUpdate`)への依存は環境によって信頼性が
  変わりうるため、位置更新のような重要なUIフィードバックは `setInterval` に
  よる確実なポーリング方式の方が予測可能な挙動になる。

**プロセス上の改善点**:
- 10件という多数の不具合を、依存関係(WaveformView改修→Pane改修→
  MainScreen配線)を意識したフェーズ順に分解してtasklist.mdへ落とし込んだことで、
  後戻りなく一直線に実装を進められた。
- 各不具合について「コードのどこが原因か」を実装前に特定してからdesign.mdに
  記録したことで、実装時の手戻りがほぼ発生しなかった。

### 次回への改善提案
- UIの見た目に関する不具合報告は、可能であれば実機のスクリーンショットや
  動画があると根本原因の特定(今回のダークモード起因の薄暗さ、SVGスケーリング
  起因の太い位置バー等)がより早く行える。
- `TransportControls` / `PlaybackRateControls` のような再利用可能な
  プレゼンテーショナルコンポーネントへの分割は、今後録音音声側に再生速度変更を
  追加する際にも活用できる。
