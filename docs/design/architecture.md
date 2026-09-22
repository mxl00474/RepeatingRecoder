# 技術仕様書 (Architecture Design Document)

> 対象PRD: `docs/design/product-requirements.md`
> 対象機能設計書: `docs/design/functional-design.md`
> 対象プロダクト: Repeating Recorder (MVP)

## テクノロジースタック

### 言語・ランタイム

| 技術 | バージョン | 選定理由 |
|------|-----------|----------|
| Node.js | v24.11.0 (LTS) | Dev Container標準。React Nativeのビルドツールチェーン(Metro等)の実行に必要 |
| TypeScript | ~5.3.0 | 静的型付けにより、音声再生状態・録音状態のような複雑な状態遷移のバグをコンパイル時に検出できる |
| npm | Node.js同梱版 | プロジェクト標準のパッケージマネージャー。追加ツール導入不要 |

### フレームワーク・ライブラリ (モバイルアプリ / `mobile/`)

| 技術 | バージョン | 用途 | 選定理由 |
|------|-----------|------|----------|
| React Native | 0.86.3(New Architecture=Fabric/TurboModulesがデフォルト有効) | アプリ本体のUIフレームワーク | PRDでiOS/Android両対応が必須。単一コードベースで両OSに配信でき、CLAUDE.mdでも採用方針が明記されている。Expo SDK 57のbundledNativeModulesに準拠 |
| Expo (managed workflow) | ^57.0.24(SDK 57) | ネイティブプロジェクト(iOS/Android)の生成・管理、ビルド基盤 | 姉妹プロジェクト(VoiceTranscript)と同じ開発方式を採用し知見を再利用するため。詳細は下記「開発方式: Expo管理下 (managed workflow) を採用」を参照 |
| expo-dev-client | ~57.0.19 | カスタムネイティブモジュール(expo-audio等)を含む開発用ビルドの実行 | Expo Goでは音声録音等のカスタムネイティブモジュールを含むアプリを実行できないため、開発ビルド(dev client)を使用する |
| **expo-audio** (採用) | ~57.0.5 | 音声の再生(速度変更・シーク含む)・録音 | 詳細は下記「音声再生・録音ライブラリの選定調査」を参照 |
| expo-document-picker | ~57.0.2 | 練習用音声ファイルの選択(PRD「端末内の音声ファイルを選択して読み込める」) | Expo公式のファイル選択API |
| expo-file-system | ~57.0.7 | 録音ファイルの削除(使い捨て仕様)、WAV波形デコード時のバイト列読み取り | `File` クラスの `bytes()`/`delete()` を利用 |
| **react-native-audio-api** (採用) | ^0.13.5 | MP3/M4A(圧縮コーデック)のPCMデコード(波形生成用) | Issue #3対応。詳細は下記「音声再生・録音ライブラリの選定調査」内「MP3/M4A波形デコード方式の選定」を参照 |
| react-native-svg | 15.15.4 | 波形の描画 | ネイティブSVGレンダリングにより、間引き済み波形データを軽量に描画できる |
| React Hooks (標準) + Context API | React Native同梱 | アプリ内状態管理(再生状態・録音状態) | MVPで管理する状態は限定的(再生系・録音系の2系統)であり、Redux等の外部状態管理ライブラリを導入するコストに見合わないため |
| Vitest | ^2.0.0 | ユニット/統合テスト | プロジェクト標準(CLAUDE.md記載)。`react-native`/`react-native-svg` はテスト実行時のみ軽量モックにエイリアス差し替え、コンポーネントの描画検証には(React Native Testing Libraryではなく)`react-test-renderer` を使用する。CLIサンドボックス環境でのMetro/Jestツールチェーン非依存の技術的制約による判断。詳細は `.steering/20260921-product-requirement-mvp/design.md`「技術的判断」参照 |

> バージョンは2026-09-21の実装時点でnpmレジストリから解決した値(Expo SDK 57のbundledNativeModulesに準拠)。今後のExpo SDKアップグレード時に本表も合わせて更新すること。

### 開発方式: Expo管理下 (managed workflow) を採用

**決定**: 本プロジェクトは bare React Native ではなく、**Expo管理下(managed workflow)** で開発する。`ios/` / `android/` ネイティブプロジェクトはリポジトリにコミットせず、`npx expo prebuild` によって必要な時に自動生成する(Continuous Native Generation)。ネイティブの挙動は `mobile/app.json` の設定と Config Plugin で指定する。

**理由**:
1. 姉妹プロジェクト(VoiceTranscript)を実際に確認したところ、`mobile/package.json` に `expo` (^57.0.4)、`expo-audio`、`expo-dev-client` が依存として存在し、`mobile/` 配下に `ios/`・`android/` フォルダは存在しない(Expo管理下・Continuous Native Generation方式)ことを確認した。同じ開発方式を採用することで、ビルド設定やトラブルシューティングの知見を再利用できる
2. `expo-audio` はExpo公式パッケージであり、Expo管理下で最もスムーズに導入できる(Config Pluginでの権限設定等が用意されている)
3. EAS Build(クラウドビルドサービス)を使うことで、Macを保有していなくてもiOSの開発ビルドを作成できる(CLAUDE.mdの `docs/operations/deploy-cloud-run.md` 等、クラウドでの実行を前提とした運用方針とも整合する)
4. Expo Go(汎用アプリでのプレビュー)は録音のようなカスタムネイティブ機能を含むアプリの動作確認には使えないため、`expo-dev-client` による開発ビルドを用いる(この点は姉妹プロジェクトの構成と同じ)

**bare React Nativeを採用しない理由**: `ios/`・`android/` ネイティブプロジェクトを自前管理するコストがかかる一方、MVPで必要なネイティブ機能(音声再生・録音)はExpo公式パッケージでカバーできる見込みが高く、bare運用のメリットが小さいため。

### 音声再生・録音ライブラリの選定調査

> 2026-09-20時点の調査結果。関連プロジェクト([mxl00474/VoiceTranscript Issue #28](https://github.com/mxl00474/VoiceTranscript/issues/28) / [PR #29](https://github.com/mxl00474/VoiceTranscript/pull/29))で、音声再生ライブラリのNew Architecture(Fabric/TurboModules)非互換によるクラッシュが実際に発生し、対応済みであったため、本プロジェクトの候補ライブラリについても同様の問題がないか確認した。

#### 前提: New Architectureとの互換性が最重要の選定基準

React Native 0.76以降はNew Architectureがデフォルト有効(0.82以降は無効化不可)であり、本プロジェクトも新規開発であるためNew Architecture有効を前提とする。姉妹プロジェクト(VoiceTranscript)では、`react-native-track-player`(^4.1.2)がNew Architecture非互換のためモジュール読み込み時に`Cannot read property 'CAPABILITY_PLAY' of null`でクラッシュし、`newArchEnabled: false`への切り戻しでも別の問題(`onBind()`削除が必要 → 削除すると再生自体が動作しない)が報告されており、単純な設定変更では解決しなかった。最終的にExpo公式の`expo-audio`へ置き換えて解決している。

#### 候補ライブラリの調査結果

| ライブラリ | New Architecture対応 | 録音 | 再生速度変更 | 波形/メータリング | 現状 | 判定 |
|-----------|---------------------|------|------------|-----------------|------|------|
| **react-native-audio-recorder-player**(旧・当初候補) | 不明瞭。RN 0.86.3でAndroidが動作しないという報告あり | ○ | ○ | ×(振幅取得APIなし) | **公式に非推奨(DEPRECATED)。後継の`react-native-nitro-sound`への移行が公式に案内されている** | ❌ 不採用 |
| **expo-audio** | 明記はないが、Expo公式が2026年時点で新規開発しているNew Architecture前提のSDKであり、姉妹プロジェクトで実際にNew Architecture非互換クラッシュの解決策として採用・動作確認済み | ○ (`useAudioRecorder`) | ○ (`playbackRate`: iOS 0.0-2.0 / Android 0.1-2.0) | ○ (`isMeteringEnabled`、`useAudioSampleListener`でリアルタイム振幅取得可能) | 活発にメンテナンスされている公式Expoパッケージ。Expo Moduleとして`npx install-expo-modules`経由でbare React Nativeプロジェクトでも導入可能(ただしバックグラウンド再生等はConfig Pluginなしでは手動ネイティブ設定が必要) | ✅ 暫定推奨(候補1) |
| **react-native-nitro-sound** | 明記あり。「Nitro works on both old and new arch」(RN 0.82以降はNew Architecture専用) | ○ (start/pause/resume/stop) | ○ (`setPlaybackSpeed()`、0.5-2.0x) | 記載なし(波形/振幅取得APIが見当たらない) | `react-native-audio-recorder-player`の公式後継(同一作者hyochanによる開発)。NitroModules基盤で高速。ただしバージョンがまだ若く(0.x系〜1.0系)、"AI-native maintained"(Claude AIが日常メンテナンスを担当)という新しい運用形態のため、長期の実績はこれから積み上がる段階 | 🟡 代替候補(候補2) |

#### 推奨: expo-audio を第一候補とする

**理由**:
1. 姉妹プロジェクトで発生したNew Architecture非互換クラッシュを、実際にexpo-audioへの置き換えで解決した実績がある(同種のリスクを既に踏んでいるため、再現性の高い知見)
2. PRD/機能設計書で必要な機能(再生・一時停止・シーク・速度変更・録音・録音の即時再生)をすべて標準APIでカバーできる
3. Expo公式パッケージであり、`react-native-audio-recorder-player`のような非推奨化のリスクが相対的に低い

**波形生成方式の決定**: 機能設計書で設計した「ファイルデコード→間引き」方式(`WaveformService`)を正式採用する。`expo-audio`の`isMeteringEnabled`/`useAudioSampleListener`によるリアルタイム振幅取得は、実装後に`WaveformService`のパフォーマンスやUXが問題になった場合にのみ、代替・追加手段として検討する(実装をブロックする事前調査は行わない。まず動くものを作ることを優先する)。

**実装済みの波形生成方式(練習音声)**: WAV(非圧縮PCM)は`expo-file-system`でファイルバイト列を読み取り自前でパースする(`services/wavPcmParser.ts`)。MP3/M4A(圧縮コーデック)は専用ライブラリ**`react-native-audio-api`**(Software Mansion製)の`decodeAudioData`でPCM(`AudioBuffer`、内部でFFmpegデコード)にデコードし、`services/pcmAmplitudeExtractor.ts`で振幅データに変換する(Issue #3対応、`.steering/20260922-mp3-m4a-waveform-decoding/`参照)。実機検証(ユーザーが端末内から選択したMP3ファイル)で正常に波形表示されることを確認済み。

**実装済みの波形生成方式(録音音声)**: 録音(常に`expo-audio`の`RecordingPresets.HIGH_QUALITY`、拡張子`.m4a`)は上記のファイルデコード方式ではなく、**録音中のリアルタイムメータリング値**から波形を生成する方式を採用している。理由は下記「録音音声のみ方式を変更した理由」参照。`expo-audio`の`AudioRecorder`に`isMeteringEnabled: true`を指定し、録音中`recorder.getStatus().metering`(dBFS)を100ms間隔でポーリングして`services/meteringAmplitude.ts`で線形振幅値(0.0〜1.0)に変換、`WaveformService.generateFromAmplitudes()`(ファイルデコードを伴わない同期メソッド)で`WaveformData`を生成する。

**MP3/M4A波形デコード方式の選定(Issue #3)**: `expo-audio`の`useAudioSampleListener`/`isMeteringEnabled`によるリアルタイム振幅取得も候補だったが、(1) 再生前に全波形を表示するという要件を満たせず(再生済み範囲しか振幅を取得できない)、(2) Android側で`useAudioSampleListener`が発火しない等の未解決issueが複数存在し信頼性に懸念があったため、練習音声側は不採用とした。`react-native-audio-api`はファイル単位の事前デコードAPIであり、既存の`WaveformService`の「ファイルデコード→間引き」設計をそのまま維持できること、New Architecture対応・Expo Config Plugin提供があることから採用した。Config Pluginは本アプリで不要なバックグラウンド音声再生・フォアグラウンドサービスを`iosBackgroundMode: false`/`androidForegroundService: false`/`androidPermissions: []`で無効化している。

**録音音声のみ方式を変更した理由**: 当初は練習音声と同じくファイルデコード方式(`react-native-audio-api`)を録音音声(.m4a)にも適用する設計だったが、実機(Android)検証で`FFmpegDecoder::openCodec failed: decoder not found`エラーが発生することが判明した。`react-native-audio-api`が使用するFFmpegビルド(`software-mansion-labs/rn-audio-libs` v3.1.0)の設定ファイルは`--enable-decoder=aac,mp3,flac,alac`でAACデコーダーを有効化しており、実際にダウンロードされるバイナリ内にも`ff_aac_decoder`シンボルが存在することをバイナリ解析で確認済みだが、それでも実機ではデコーダーが見つからないエラーになる。原因は、Androidの`expo-audio`(`outputFormat: 'mpeg4', audioEncoder: 'aac'`)が出力するAAC-in-MP4ストリームが、ffmpegの`mov`デマルチプレクサ上で「aac」とは別の内部コーデックID(LATM/LOASフレーミング等、`aac_latm`)にマッピングされ、このライブラリのFFmpegビルドには含まれていない可能性が高いと考えられる(アップストリームライブラリのFFmpegビルド構成の制約であり、`software-mansion/react-native-audio-api`にissueとして報告済み)。ユーザーが選択する練習音声(MP3/M4A)は同じ経路で問題なく動作しているため、これは録音音声固有の問題である。この制約はアプリ側のコードで直接修正できないため、録音音声のみ上記のメータリング方式に変更することで回避した。

**残課題**: 依存追加・デコードロジック・設定変更・メータリング方式への変更はいずれもネットワークアクセスとユニットテストのみで完結するため実装・検証まで完了しているが、New Architecture非互換の有無や、PRDの「波形描画2秒以内」要件の実測、メータリングのポーリング間隔(100ms)が実際の録音時間に対して十分な解像度かの評価は、実機での追加検証が望ましい。

**残課題(実装着手時に確認)**:
- New Architecture対応について公式ドキュメントに明記がないため、実装着手時に最新READMEで再確認する → 実装時点(2026-09-21、expo-audio ~57.0.5)では明記した非互換情報は見つからなかったが、実機/シミュレータでの動作確認は本セッション(CLIサンドボックス環境)では実施できていない。次回実機検証時に優先的に確認すること

**バックアッププラン**: expo-audioで致命的な問題(録音品質、バックグラウンド動作等)が見つかった場合は、`react-native-nitro-sound`(候補2)へ切り替える。ただし波形/メータリングAPIがない可能性が高いため、その場合は別途、波形生成をファイルデコード方式(WaveformService)のみに一本化する設計変更が必要になる。

**不採用の確定**: `react-native-audio-recorder-player`は公式に非推奨(DEPRECATED)であり、New Architecture対応も不透明なため、本プロジェクトでは新規採用しない。

### 開発ツール

| 技術 | バージョン | 用途 | 選定理由 |
|------|-----------|------|----------|
| Vitest | ^2.0.0 | ユニット/統合テスト | プロジェクト標準のテストフレームワーク(CLAUDE.md記載) |
| ESLint | ^9.0.0 + typescript-eslint ^8.0.0 | 静的解析 | プロジェクト標準。flat config採用 |
| Prettier | ^3.2.0 | コードフォーマット | プロジェクト標準。シングルクォート・80文字幅で統一 |
| Husky + lint-staged | ^9.0.0 / ^15.2.0 | pre-commitフック | コミット前にlint/formatと型チェックを強制し、品質を担保する |

> バックエンド(Python/FastAPI)はMVPスコープには含まれない。将来的に必要になった場合の技術選定(バージョン等)は、その時点で本ドキュメントに追記する。

## アーキテクチャパターン

### レイヤードアーキテクチャ(クライアント単体構成)

MVPはバックエンドを持たないため、モバイルアプリ内部のレイヤー分離のみを定義する。

```mermaid
graph TB
    UI["UIレイヤー<br/>(Screens/Components)<br/>ユーザー入力の受付と画面表示"]
    Ctrl["コントローラー/サービスレイヤー<br/>再生・録音・波形生成のロジック"]
    Engine["Audio Engine / ファイルレイヤー<br/>ネイティブ音声I/O、端末ファイルシステム"]

    UI --> Ctrl --> Engine
```

#### UIレイヤー(`MainScreen` 等)
- **責務**: ユーザー操作の受付、状態に応じた表示の更新
- **許可される操作**: コントローラー層(`PracticePlaybackController` / `RecordingController`)の呼び出し
- **禁止される操作**: Audio Engine・ファイルシステムへの直接アクセス

#### コントローラー/サービスレイヤー(`PracticePlaybackController` / `RecordingController` / `WaveformService`)
- **責務**: 再生・録音のビジネスロジック(状態管理、速度変更、破棄ルールなど)の実装
- **許可される操作**: Audio Engineの呼び出し、ファイルシステムへのアクセス
- **禁止される操作**: UIコンポーネントへの直接依存(Reactコンポーネントをimportしない)

#### Audio Engine / ファイルレイヤー
- **責務**: 実際の音声デコード・再生・録音、ファイルI/O(ネイティブモジュールに委譲)
- **許可される操作**: OSのメディアAPI呼び出し
- **禁止される操作**: ビジネスロジックの実装(再生速度の選択肢制限などはコントローラー層の責務)

依存の方向は常に `UI → コントローラー/サービス → Audio Engine/ファイル` の一方向とし、逆方向の依存(下位レイヤーが上位レイヤーのReactコンポーネントを参照する等)は禁止する。

## データ永続化戦略

### ストレージ方式

| データ種別 | ストレージ | フォーマット | 理由 |
|-----------|----------|-------------|------|
| 練習用音声ファイル | 端末内(ユーザーが選択した既存ファイルを参照) | MP3 / WAV / M4A | アプリ側でコピー・変換せず参照のみとし、ストレージ消費と処理コストを最小化する |
| 録音ファイル | アプリ専用の一時ディレクトリ | M4A(またはOS標準の録音フォーマット) | MVPは使い捨て仕様(PRD)のため永続化不要。一時ディレクトリはOSのキャッシュクリア対象にでき管理コストが低い |
| 波形データ(`WaveformData`) | メモリ内のみ(永続化しない) | JS配列(number[]) | 画面表示中のみ必要なデータであり、ディスク永続化のコストに見合わないため |

MVPではデータベース(SQLite等)を導入しない。P1で録音保存機能を追加する際に、録音メタデータの永続化方式(ファイル+JSONインデックス、または端末内DB)を改めて設計する。

### バックアップ戦略

- MVPは対象外(録音データは使い捨てであり、バックアップの必要性がないため)
- P1で録音保存機能を追加する際に、端末ローカルでのバックアップ方針を別途検討する

## パフォーマンス要件

### レスポンスタイム

| 操作 | 目標時間 | 測定環境 |
|------|---------|---------|
| 練習音声・録音音声の再生開始(ボタン押下から発音まで) | 200ms以内 | 実機(iOS/Android中位機種相当) |
| 録音停止から自動再生開始まで | 300ms以内 | 同上 |
| 波形描画(5分程度の音声) | 2秒以内 | 同上 |

測定方法: 各操作の開始・完了タイムスタンプを計測用ログとして記録し、実機での手動計測を行う(自動計測基盤の導入はMVPスコープ外)。

### リソース使用量

| リソース | 上限(目安) | 理由 |
|---------|------|------|
| メモリ | 200MB以内(音声データ含む) | 中位スペックのスマートフォンでも快適に動作させるため |
| ディスク | 一時録音ファイル1件分(数十MB程度) | MVPは録音を1件のみ保持する使い捨て仕様のため |

## セキュリティアーキテクチャ

### データ保護

- **暗号化**: MVPでは音声データの暗号化は行わない(端末内保存かつネットワーク送信を行わないため、PRDのプライバシー方針と整合)。P1以降でクラウド保存機能を追加する場合は保存時暗号化を必須とする
- **アクセス制御**: 録音の一時ファイルはアプリ専用のサンドボックス領域(iOS: `Documents`/`tmp`配下、Androidアプリ内部ストレージ)に保存し、他アプリからアクセスできないようにする
- **機密情報管理**: MVPはAPIキー等の機密情報を扱わない(バックエンド不要のため)

### 入力検証

- **バリデーション**: 練習音声の選択時、拡張子・MIMEタイプがMP3/WAV/M4Aであることを確認する。対象外の場合はロードを行わずエラーメッセージを表示する(機能設計書のエラーハンドリング参照)
- **サニタイゼーション**: ユーザー入力によるファイルパス直接指定は行わず、OS標準のファイル選択・録音APIのみを経由する(パストラバーサル等のリスクを構造的に排除)
- **エラーハンドリング**: 機能設計書「エラーハンドリング」節の分類に従い、内部エラー詳細をユーザーに露出せず簡潔なメッセージのみ表示する

## スケーラビリティ設計

### データ増加への対応

- **想定データ量**: MVPは練習音声1件・録音1件のみを同時に扱う(データ量増加は想定しない)
- **パフォーマンス劣化対策**: P1で複数録音の保存に対応する際、一覧表示のページネーションや古いデータのアーカイブを検討する
- **アーカイブ戦略**: MVP時点では不要。P1設計時に別途定義する

### 機能拡張性

- **P1(録音保存)への拡張**: `RecordingController` の「使い捨て」ルールを、保存有無をオプションで選べる形に拡張する想定(コントローラーのインターフェースは大きく変えずに済む設計としている)
- **P2(AI発音変換)への拡張**: 発音変換はサーバーサイド処理(または端末上のML推論)が必要になる可能性が高く、その場合はバックエンド(Python/FastAPI on Cloud Run)を新設し、本ドキュメントに新しいレイヤーとして追記する
- **設定のカスタマイズ**: 再生速度の選択肢(0.5x/0.75x/1.0x/1.25x)は設定値として切り出し可能な構造にしておく
- **監視基盤**: MVPでは導入しない。将来的にクラッシュレポート等の監視基盤(Sentry等、`docs/operations/sentry-setup.md`)を導入する場合は、本ドキュメントに追記する

## ビルド・デプロイ戦略

EAS Build(Expoのクラウドビルドサービス)のプロファイルを用途別に使い分ける(`mobile/eas.json`、`repository-structure.md`参照):

| プロファイル | 用途 |
|------------|------|
| `development` | `expo-dev-client` を含む開発用ビルド。実機/シミュレータでの動作確認に使用 |
| `preview` | 内部配布用ビルド(TestFlight内部テスト等)。MVP検証時のレビュー用途 |
| `production` | ストア提出用ビルド。MVPでは個人利用が主目的のため当面未使用 |

## テスト戦略

**テストピラミッド比率とカバレッジ目標は `development-guidelines.md`「テスト戦略」節を正とする**(ユニット70% / 統合20% / E2E10%の比率、主要フローの統合テストカバレッジ100%)。以下は本プロジェクトでの対象・方法の具体化。

### ユニットテスト
- **フレームワーク**: Vitest
- **対象**: `WaveformService`(ダウンサンプリング・正規化)、`PracticePlaybackController` / `RecordingController` の状態遷移ロジック
- **カバレッジ目標**: 80%以上(branches/functions/lines/statementsすべて、development-guidelines.md基準に準拠)

### 統合テスト
- **方法**: React Native Testing Libraryを用いたコンポーネント+コントローラーの結合テスト(Audio Engineはモック化)
- **対象**: 「練習音声読み込み→再生→シーク→速度変更」「録音ボタン押下→練習音声の自動一時停止→録音→停止→自動再生」「マイク権限拒否時のフロー」の3つの主要フローで100%カバーする(`functional-design.md`のユースケース・エラーハンドリング節に対応)

### E2Eテスト
- **ツール**: 実機/シミュレータでの手動確認(MVP段階では自動E2Eツールの導入は行わない。将来Detox等の導入を検討)
- **シナリオ**: PRDの受け入れ条件に沿った一連の操作(練習音声読み込み→再生→録音→比較再生)

## 技術的制約

### 環境要件
- **OS**: iOS / Android。最小サポートバージョンは、実装着手時に固定するExpo SDKの最新版が要求する最小OSバージョンにそのまま従う(New Architecture前提のExpo SDKと不整合な独自の最小バージョンは設定しない)。Expo SDKのバージョンが確定次第、本節に具体的なバージョン番号を追記する
- **必要な外部依存**: マイクへのアクセス権限、(練習音声読み込みのための)ファイル/メディアライブラリへのアクセス権限

### パフォーマンス制約
- ネットワーク接続を前提としない(オフラインで全機能が動作する)
- 音声デコード・波形生成はネイティブモジュールの処理速度に依存するため、極端に長い音声ファイル(例: 1時間超)はMVPの想定利用時間(数分程度のフレーズ練習)から外れるため未対応でよい

### セキュリティ制約
- 録音データを外部(サーバー・クラウド・他アプリ)へ一切送信しない(PRDのプライバシー方針)
- OSのプライバシー許可(マイク使用理由の説明文など)を、ストア審査要件に沿って `Info.plist` / `AndroidManifest.xml` に適切に記載する

## 依存関係管理

| ライブラリ | 用途 | バージョン管理方針 |
|-----------|------|-------------------|
| react-native | アプリ基盤 | マイナーバージョンアップは検証の上で追従(`^`)。React Nativeはメジャーアップグレード時の破壊的変更が大きいため、メジャーバージョンは固定 |
| expo | Expo管理下でのネイティブビルド基盤 | Expo SDKのメジャーバージョンに追従。マイナーバージョンは`^`で自動追従 |
| expo-audio(暫定推奨) | 音声再生・録音 | Expo SDKに合わせてバージョン固定。New Architecture対応状況を実装着手時に再確認してから固定する |
| expo-dev-client | 開発ビルド(dev client)生成 | Expo SDKに合わせてバージョン固定 |
| react-native-svg | 波形描画 | マイナーバージョンアップは自動追従(`^`) |
| typescript | 型チェック | プロジェクト標準に合わせてパッチバージョンのみ自動(`~5.3.0`) |
| eslint / typescript-eslint | 静的解析 | マイナーバージョンアップは自動追従(`^9.0.0` / `^8.0.0`) |
