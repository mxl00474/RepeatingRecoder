# 設計書

## アーキテクチャ概要

既存の `repository-structure.md` に定義されたレイヤー構成
(`screens` → `components`(presentational) / `controllers` / `services`)を変更せず、
各不具合の原因箇所を特定してピンポイントに修正する。新規レイヤーの追加は行わない。

```
screens/MainScreen.tsx        (状態管理・エラーハンドリング・調停)
  ├─ components/PracticePane.tsx
  │    ├─ components/WaveformView.tsx     (波形 + 位置バー + 代替メッセージ)
  │    └─ components/TransportControls.tsx (新規: 再生/戻る/進むの共通UI)
  │         + components/PlaybackRateControls.tsx (新規: 再生速度行、ラベル付き)
  └─ components/RecordingPane.tsx
       ├─ components/WaveformView.tsx
       ├─ components/RecordButton.tsx
       └─ components/TransportControls.tsx (練習音声と共通化して再利用)

controllers/PracticePlaybackController.ts  (再生完了時の自動一時停止、再頭出し)
controllers/RecordingController.ts         (録音再生のseekTo/seekBy追加)
controllers/ExpoAudioEngine.ts             (位置イベントをポーリングに変更)
types/TrackNotLoadedError.ts               (新規: 未ロード時の専用エラー)
```

## コンポーネント設計

### 1. app.json / グローバルスタイル(不具合1: 画面の薄暗さ)

**原因**:
`app.json` の `userInterfaceStyle: "automatic"` により、OSダークモード時に
背景色が暗転する。`MainScreen` 以下のコンテナ・`Text`・`TouchableOpacity` には
明示的な `backgroundColor` / `color` が指定されておらず、OSデフォルトの
(暗い背景に対して黒に近い)文字色のままレンダリングされるため、
`RecordButton`(明示的な `backgroundColor` あり)以外がほぼ視認不能になる。

**実装の要点**:
- `app.json` の `userInterfaceStyle` を `"light"` に固定し、ダークモードの
  影響を受けないようにする(MVPではライトテーマのみをサポート)。
- `MainScreen` のルート `View` に明示的な `backgroundColor: '#ffffff'` を追加。
- `PlaybackControls`(→`TransportControls`/`PlaybackRateControls`)・
  `RecordingPane` 内のテキストボタンに明示的な文字色(`#212121`系)・
  背景色を指定し、テーマ依存を排除する。

### 2. `TrackNotLoadedError`(新規、不具合2: エラーメッセージ改善)

**責務**:
- 音声(練習/録音)が未ロードの状態で再生系操作が呼ばれたことを表す専用エラー。

**実装の要点**:
- `types/TrackNotLoadedError.ts` に `AudioLoadError` 等と同様の形式で定義。
- `PracticePlaybackController.requireHandle()` / `RecordingController.requirePlaybackHandle()`
  から汎用 `Error` の代わりにスローする。
- `MainScreen.runAction()` の catch 節に `TrackNotLoadedError` の分岐を追加し、
  「音声ファイルが選択されていません」相当のメッセージを `Alert.alert` で表示する
  (既存の `AudioLoadError` / `PermissionDeniedError` と同じパターン)。

### 3. `WaveformView`(不具合3・4・5)

**責務**:
- 波形バー・位置バーの描画に加え、波形データが空の場合の代替メッセージ表示。

**実装の要点**:
- props に `hasContent: boolean` (音声がロード済みかどうか。`durationMs > 0` を
  MainScreen/Pane側で判定して渡す)を追加。
- `hasContent && waveform.sampleCount === 0` の場合のみ、SVG領域の上に
  「波形を表示することができません」の `Text` をオーバーレイ表示する
  (バー自体は0本になるだけで、SVG自体は描画を継続する)。
- 位置バー(`Line`)は波形の有無に関わらず常に描画する(既存踏襲)。
  ただし不具合4はSVGの`preserveAspectRatio="none"`起因ではなく、実機での
  イベント発火頻度に依存するため、根本対応は「4. AudioEngine」を参照。
- 位置バーの太さ問題(不具合5)は `viewBox` が `0 0 100 80` の非等方スケール
  (`preserveAspectRatio="none"`)により、横方向のstrokeWidthが実際のコンテナ幅に
  応じて拡大されることが原因。`Line` に `vectorEffect="non-scaling-stroke"` を
  指定し、画面幅に関わらず一定の細さ(`strokeWidth={2}`)で描画されるようにする。
- 位置バーの色を `color`(波形バー色。青/オレンジのまま維持)とは独立した
  `positionColor` propに分離し、呼び出し元(`PracticePane`/`RecordingPane`)から
  共通の赤(`#e53935`。`RecordButton`の録音中カラーと統一)を渡す。

### 4. `ExpoAudioEngine`(不具合4根本対応)

**責務**:
- 再生位置の変化を確実に呼び出し元へ通知する。

**実装の要点**:
- 現状は `player.addListener('playbackStatusUpdate', ...)` に依存しているが、
  ネイティブイベントの発火頻度・信頼性は音声ソースによって差が出うる
  (実機検証不可のため確証は得られないが、報告された「録音音声再生時のみ位置が
  動かない」という現象と整合する)。
- `toPlaybackHandle()` の `onPositionChange` を、`setInterval` による
  `player.currentTime` の定期ポーリング(100ms間隔)に置き換え、練習/録音
  再生の両方で同じ確実な方式に統一する。
- `ExpoAudioEngine` はネイティブSDK配線のみで既存方針通りvitestカバレッジ対象外
  (`vitest.config.ts` 参照)のため、ユニットテストは追加しない。

### 5. `TransportControls`(新規、不具合6・10)

**責務**:
- 戻る(-10秒)/再生・一時停止/進む(+10秒)の3ボタンを横幅いっぱい・3等分・
  大型(高さ約3倍)で表示する、練習音声・録音音声で共通の再生系コントロール。

**実装の要点**:
- 既存 `PlaybackControls` の再生行部分を切り出して `TransportControls.tsx` として
  新規作成し、`PracticePane` と `RecordingPane` の双方から利用する。
- ラベルは文字(-10s/再生/+10s)から記号(◀◀/▶ or ‖/▶▶)に変更。
- `flexDirection: 'row'`, 各ボタン `flex: 1` で3等分、`height` を現状比約3倍
  (現状ボタンは概ね40px相当の暗黙サイズのため、120px程度を目安にする)。
- `RecordButton` は既存の丸型ボタンのまま維持し、`TransportControls` とは
  別行に配置する(録音開始/停止という別操作のため)。

### 6. `PlaybackRateControls`(新規、不具合8)

**責務**:
- 再生速度ボタン行 + 「再生速度」ラベルの表示。

**実装の要点**:
- 既存 `PlaybackControls` の速度行部分を切り出し、ラベル `Text`(「再生速度」)を
  追加。ボタンの `padding` を増やし、タップ領域・視認性を拡大する。

### 7. `PracticePane` / `RecordingPane`(レイアウト再構成、不具合5・6・8・9・10)

**実装の要点**:
- `PracticePane` は `WaveformView` + `TransportControls` + `PlaybackRateControls`
  を保持する形に再構成。
- `PracticePane` のコンテナから `flex: 1` を除去し、コンテンツの実サイズに
  応じてレイアウトする(不具合9: `flex:1` が原因で `PlaybackRateControls` と
  `MainScreen` 側の「練習音声を選択」ボタンの間に空白が生じていたため)。
  余った可変スペースは `topPane` の末尾(選択ボタンの下)に自然に配置される。
- `RecordingPane` に `TransportControls` を追加し、`RecordingController` に
  追加する `seekBy` を呼び出す(不具合10)。

### 8. `PracticePlaybackController`(不具合7: 再生完了後の挙動)

**責務**:
- 再生位置が総再生時間に達した場合、自動的に一時停止状態へ遷移させ、
  次回 `play()` 時に先頭から再生を開始できるようにする。

**実装の要点**:
- 位置イベントリスナー内で `positionMs >= durationMs`(`durationMs > 0`)を検知したら、
  `status: 'paused'`, `positionMs: durationMs` に更新する(ネイティブ側の
  自動一時停止有無に関わらず、状態としては一時停止として扱う)。
- `play()` 内で、現在位置が終端(`positionMs >= durationMs`)にある場合は
  再生前に `handle.seekTo(0)` を実行し、`positionMs` を0にリセットしてから
  `handle.play()` を呼ぶ。

### 9. `RecordingController`(不具合10: 早送り・巻き戻し追加)

**責務**:
- 録音再生に対しても `seekTo` / `seekBy` を提供する。

**実装の要点**:
- `PracticePlaybackController` と同様の `seekTo(positionMs)` / `seekBy(deltaMs)`
  を追加し、`playbackHandle.seekTo` に委譲、`positionMs` をクランプ付きで更新する。

## データフロー

### 練習音声: 最後まで再生 → 自動一時停止 → 再度先頭から再生
```
1. PracticePlaybackController が位置イベントで positionMs >= durationMs を検知
2. status を 'paused'、positionMs を durationMs に更新し、購読者(MainScreen)へ通知
3. UI上、再生/一時停止ボタンが「▶」(再生アイコン)に戻る
4. ユーザーが再生ボタンを押す → play() が呼ばれる
5. play() は positionMs が終端にあることを検知し、seekTo(0) → play() の順で実行
6. 先頭から再生が再開される
```

### 録音音声: 早送り/巻き戻し(新規)
```
1. RecordingPane の TransportControls で「進む」ボタンをタップ
2. MainScreen の handleRecordingSeekForward が RecordingController.seekBy(+10_000) を呼ぶ
3. RecordingController が playbackHandle.seekTo() に委譲し、positionMs を更新・通知
4. WaveformView の位置バーが新しい位置に移動する
```

## エラーハンドリング戦略

### カスタムエラークラス

- `TrackNotLoadedError`(新規): 練習音声/録音音声が未ロードの状態で再生系操作が
  呼ばれた場合にスローする。`AudioLoadError` / `PermissionDeniedError` と同様に
  `Error` を継承し、`name` プロパティを設定する。

### エラーハンドリングパターン

- 既存の `MainScreen.runAction()` の catch 節に `TrackNotLoadedError` の分岐を
  1つ追加するのみで、他のエラー種別(`AudioLoadError`/`PermissionDeniedError`/
  予期しないエラー)の扱いは変更しない。

## テスト戦略

### ユニットテスト
- `PracticePlaybackController`: 未ロード時に `TrackNotLoadedError` がスローされる
  ことへの既存テストの更新。再生完了時の自動一時停止、`play()` による先頭からの
  再開の新規テスト。
- `RecordingController`: 未ロード時に `TrackNotLoadedError` がスローされることへの
  既存テストの更新。`seekTo`/`seekBy` の新規テスト。
- `WaveformView`: `hasContent` と `sampleCount === 0` の組み合わせによる代替
  メッセージ表示/非表示の新規テスト。位置バーの `vectorEffect`/`positionColor`
  propsの新規テスト。
- `TransportControls`(新規コンポーネント): ボタン押下・ラベル切り替えのテスト。
- `PlaybackRateControls`(新規コンポーネント): ラベル表示・選択状態のテスト。

### 統合テスト
- `MainScreen.integration.test.tsx`: 練習音声未ロード時に再生ボタンを押すと
  分かりやすいエラーダイアログが出るケースの追加。録音音声の早送り/巻き戻し
  操作のケースの追加。

## 依存ライブラリ

新規ライブラリの追加は行わない(既存の `react-native-svg` の
`vectorEffect` propを利用)。

## ディレクトリ構造

```
mobile/src/
  components/
    TransportControls.tsx        (新規)
    TransportControls.test.tsx   (新規)
    PlaybackRateControls.tsx     (新規)
    PlaybackRateControls.test.tsx(新規)
    PlaybackControls.tsx         (削除。TransportControls/PlaybackRateControlsに分割)
    PlaybackControls.test.tsx    (削除)
    WaveformView.tsx             (変更)
    WaveformView.test.tsx        (変更)
    PracticePane.tsx             (変更)
    PracticePane.test.tsx        (変更)
    RecordingPane.tsx            (変更)
    RecordingPane.test.tsx       (変更)
  controllers/
    PracticePlaybackController.ts      (変更)
    PracticePlaybackController.test.ts (変更)
    RecordingController.ts             (変更)
    RecordingController.test.ts        (変更)
    ExpoAudioEngine.ts                 (変更、カバレッジ対象外のまま)
  types/
    TrackNotLoadedError.ts       (新規)
  screens/
    MainScreen.tsx                    (変更)
    MainScreen.integration.test.tsx   (変更)
mobile/app.json                (変更: userInterfaceStyle)
```

## 実装の順序

1. `app.json` のテーマ固定 + グローバルな配色修正(不具合1)
2. `TrackNotLoadedError` 新規作成 + 両コントローラーでの利用 + MainScreenでの
   ハンドリング(不具合2)
3. `WaveformView` の代替メッセージ・位置バー(太さ・色)修正(不具合3・4・5)
4. `ExpoAudioEngine` の位置ポーリング化(不具合4根本対応)
5. `TransportControls` / `PlaybackRateControls` 新規作成、`PracticePane` へ組込み
   (不具合6・8)
6. `PracticePane` のレイアウト修正による空白除去(不具合9)
7. `PracticePlaybackController` の再生完了時挙動修正(不具合7)
8. `RecordingController` へ `seekTo`/`seekBy` 追加、`RecordingPane` へ
   `TransportControls` 組込み(不具合10)
9. 全体テスト・lint・typecheckの実行と修正
10. `docs/design/functional-design.md` の「カラーコーディング」節を実態に
    合わせて更新(位置バーは赤で統一)

## セキュリティ考慮事項

該当なし(UI/UXの表示・操作性修正のみ)。

## パフォーマンス考慮事項

- 位置ポーリングの間隔(100ms)はPRDの表示要件に対して十分な滑らかさを保ちつつ、
  過剰な再レンダリングを避ける値として選定。

## 将来の拡張性

- `TransportControls`/`PlaybackRateControls`への分割により、将来的に録音音声側にも
  再生速度変更を追加する際の再利用が容易になる。
