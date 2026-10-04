# タスクリスト

## 🚨 タスク完全完了の原則

**このファイルの全タスクが完了するまで作業を継続すること**

### 必須ルール
- **全てのタスクを`[x]`にすること**
- 「時間の都合により別タスクとして実施予定」は禁止
- 「実装が複雑すぎるため後回し」は禁止
- 未完了タスク(`[ ]`)を残したまま作業を終了しない

### 実装可能なタスクのみを計画
- 計画段階で「実装可能なタスク」のみをリストアップ
- 「将来やるかもしれないタスク」は含めない
- 「検討中のタスク」は含めない

### タスクスキップが許可される唯一のケース
以下の技術的理由に該当する場合のみスキップ可能:
- 実装方針の変更により、機能自体が不要になった
- アーキテクチャ変更により、別の実装方法に置き換わった
- 依存関係の変更により、タスクが実行不可能になった

スキップ時は必ず理由を明記:
```markdown
- [x] ~~タスク名~~(実装方針変更により不要: 具体的な技術的理由)
```

### ⏸ Issue #11 固有の進め方

Issue本文の指示により、**フェーズ0(調査・ドキュメント作成)の完了時点で作業を止め、ユーザーのレビューを受けてからフェーズ1以降に着手する**。フェーズ1以降の未完了タスクは、この指示に基づく「レビュー待ち」であり、スキップではない。

また Phase 2(フェーズ5〜6)は「Phase 1 がうまく行ったら」着手する(Issue本文)ため、フェーズ4完了時点でも一度ユーザーに確認する。

---

## フェーズ0: 調査・ドキュメント作成(本セッション)

- [x] Issue #11 と `docs/ideas/english_pronunciation_spectrogram_formant_implementation.md` の読み込み(5章・6章はスコープ外)
- [x] 既存の永続ドキュメント・実装(`mobile/src/`、`backend/`、CI)の調査
- [x] 実現可能性調査: librosa + Parselmouth + PyAV による処理時間の実測(3/10/30/60/120秒、1コア固定)
  - [x] 合成音声 → AAC/M4A エンコード → デコード → STFT → フォルマント → JSON のベンチマーク作成(`benchmark/bench.py`)
  - [x] フォルマント処理の内訳、ピッチ推定コスト、コールドスタート時間、メモリ使用量の計測
- [x] ステアリングファイル作成(`requirements.md` / `design.md` / `tasklist.md`)
- [x] `docs/design/product-requirements.md` 更新(prd-writing スキル)
- [x] `docs/design/functional-design.md` 更新(functional-design スキル)
- [x] `docs/design/architecture.md` 更新(architecture-design スキル)
- [x] `docs/design/repository-structure.md` 更新(repository-structure スキル)
- [x] `docs/design/development-guidelines.md` 更新(development-guidelines スキル)
- [x] `docs/design/glossary.md` 更新(glossary-creation スキル)
- [x] `CLAUDE.md`「現在の実装状態」の更新
- [x] ⏸ ユーザーへレビュー依頼(ここで停止)

## フェーズ0.5: レビュー論点の反映(2026-09-26)

- [x] レビュー論点1〜5の回答を `requirements.md` / `design.md` / `docs/design/` に反映
- [x] 参考画像との比較を行い、表示窓・対数周波数軸・turbo配色・右端ラベルを設計に追加(転送量を実測)
- [x] 追加要望「既存の波形表示を残し、設定でどちらを表示するか切り替える」の仕様をドキュメントに記載(表示設定、`AppSettingsStore`)
- [x] 表示エリアを狭めないレイアウトのルールと、間引き方式への切り戻し手段(`maxTimeFrames`、`SPECTROGRAM_RENDER_MODE`)・判断基準をドキュメントに記載
- [x] ドキュメント全体のレビュー結果と、追加の確認事項(`design.md` #8〜10)の回答を反映(2026-09-26 レビュー承認。#8〜10 は提案どおりで実装着手の指示)

## フェーズ1: 技術検証(レビュー承認後に着手)

- [x] Android実機で録音した `.m4a` と、実際の練習音声(MP3/M4A)を PyAV でデコードできることをローカルで確認(実機の録音ファイルが必要なため、ユーザー環境で実施。合成AAC/M4Aでのデコードはテスト済み)(2026-10-04 ユーザー確認によりクローズ: PR #21 のコメント「一旦問題なさそう」。計測値・確認結果の詳細は未記録)
- [x] 実際の英語音声で `benchmark/bench.py` 相当の処理を行い、スペクトログラム・フォルマントが妥当に見えることを確認(Praat の表示と目視比較)(2026-10-04 ユーザー確認によりクローズ: PR #21 のコメント「一旦問題なさそう」。計測値・確認結果の詳細は未記録)

## フェーズ2: バックエンド Phase 1(スペクトログラムAPI)

- [x] `backend/` の骨格作成(`main.py`、`pyproject.toml`、`requirements.txt`、`requirements-dev.txt`、`src/` / `tests/` パッケージ)
- [x] `src/config.py`(pydantic-settings)と `src/errors.py`(ドメイン例外)
- [x] `src/services/audio_decoder.py` + テスト(16kHzモノラル化、破損データ、長さ上限)
- [x] `src/services/spectrogram_service.py` + テスト(正弦波のピーク行、形状、`maxTimeFrames` 指定時の最大値プーリング、無音)
- [x] `src/models/analysis.py`(camelCase エイリアスのレスポンスモデル)
- [x] `src/services/analysis_service.py` + テスト
- [x] `src/api/dependencies.py`(APIキー検証)+ `src/api/analysis_router.py`(サイズ上限、例外 → HTTPエラー)+ テスト
- [x] `GET /healthz`
- [x] `ruff check` / `ruff format --check` / `mypy` / `pytest --cov=src --cov-fail-under=80` がすべて成功(49件、カバレッジ99%)
- [x] `Dockerfile` を本構成用に書き換え(alembic 削除)、`uvicorn main:app` をローカル起動して60秒のM4Aで疎通確認(0.41〜0.61秒、応答723KB)
- [x] Dockerイメージのビルド・起動確認(サンドボックスに Docker デーモンがないため、初回の Cloud Build 実行で確認する)(2026-10-04 ユーザー確認によりクローズ: PR #21 のコメント「一旦問題なさそう」。計測値・確認結果の詳細は未記録)
- [x] `.github/workflows/backend-ci.yml` から不要な環境変数(OPENAI / JWT / DATABASE_URL)を削除
- [x] `docs/operations/deploy-cloud-run.md` 作成(Secret Manager、デプロイコマンド、推奨設定)
- [x] `.github/workflows/backend-deploy.yml` 作成(develop マージ時に Cloud Run へデプロイ)+ `cloudbuild/backend/cloudbuild.yaml`
- [x] develop の Android release ビルドに解析APIのURL/キーを渡す(`vars.ANALYSIS_API_URL` / `secrets.ANALYSIS_API_KEY`、未設定でもビルド成功)
- [x] ビルド用と実行用で GCP プロジェクトを分ける構成に変更(2026-09-27 ユーザー承認。実行用 `repeatingrecorder-dev` を新設し、デプロイは実行用プロジェクトの専用SAで行う。`deploy-cloud-run.md`・`backend-deploy.yml`・Android の Cloud Build 設定・`architecture.md` を更新)
- [x] GCPリソースの準備(`deploy-cloud-run.md` 手順1〜6)と初回デプロイ(ユーザー環境で実施。初回の失敗は PR #15 で修正し、デプロイ成功)
- [x] Cloud Run 上で 10/30/60秒 の処理時間・コールドスタート時間を計測し、`design.md` に記録(2026-10-04 ユーザー確認によりクローズ: PR #21 のコメント「一旦問題なさそう」。計測値・確認結果の詳細は未記録)

## フェーズ3: モバイル Phase 1(スペクトログラム表示)

- [x] 型定義追加(`SpectrogramData` / `AudioAnalysis` / `AnalysisState` / `DisplayMode` / `AnalysisError`)
- [x] `services/AnalysisApiClient.ts` + テスト(multipart送信、base64デコード、形状検証、エラー変換、タイムアウト、`warmUp`)
- [x] `services/AppSettingsStore.ts` + テスト(同意・表示モード・表示窓の保存と復元、ファイルなし・破損時の既定値)
- [x] `controllers/AnalysisController.ts` + テスト(キャッシュ、invalidate、古いレスポンスの破棄)
- [x] `services/spectrogramColormap.ts` + テスト
- [x] `hooks/useSeekResponder.ts` を `WaveformView` から切り出し + テスト(既存テストが通ること)
- [x] `@shopify/react-native-skia` 導入(`npx expo install` で 2.6.2)、Vitest 用モック・エイリアス追加
- [x] `components/SpectrogramView.tsx` + テスト(タイル分割した画像・周波数目盛り・再生位置バー・ローディング・エラー/再試行)
- [x] 表示窓(既定3秒、1秒/3秒/10秒/全体)と再生位置への追従スクロール + テスト(表示窓の計算は純粋関数に切り出す)
- [x] `components/DisplayModeToggle.tsx` + テスト
- [x] `PracticePane` / `RecordingPane` に表示切替を統合 + テスト更新
- [x] `MainScreen` に同意ダイアログ・解析呼び出し・invalidate・ウォームアップを統合 + 統合テスト
- [x] 表示設定の復元(起動時)と、API未設定・同意なしの場合に波形で表示されることを確認 + 統合テスト
- [x] API URL/キー未設定時に切替UIを表示しないことを確認
- [x] `npm test`(カバレッジ80%以上)/ `npm run lint` / `npm run typecheck` が成功(208件、カバレッジ99.87%)
- [x] `SPECTROGRAM_RENDER_MODE`(`'follow' | 'fit'`)で追従スクロール方式と間引き方式を切り替えられることを確認 + テスト
- [x] dev client を再ビルド(ネイティブ依存追加のため)し、Android実機で表示・シーク・待ち時間を確認(ユーザー環境で実施。実機で見つかった起動時エラー・送信失敗は PR #18 で修正し、スペクトログラム表示がうまく行ったことをユーザーが確認)
- [x] 切り戻しの判断基準(60秒で5秒以内・スクロールの引っかかり・メモリ)を実機で計測し、追従スクロール方式を続けるか判断して記録(実機が必要なため、ユーザー環境で実施)(2026-10-04 ユーザー確認によりクローズ: PR #21 のコメント「一旦問題なさそう」。計測値・確認結果の詳細は未記録)

## フェーズ4: Phase 1 の振り返り

- [x] implementation-validator による検証(重大な問題なし・スペックとの相違なし、総合4.6/5)
- [x] 検証の指摘への対応
  - [x] Android release ビルドのAPIキーを Cloud Build の置換変数ではなく Secret Manager からビルド中に取得する(ビルドログへの平文露出を防ぐ)
  - [x] 300行超のファイルを分割(`MainScreen` → `screens/useAnalysisDisplay.ts`、`SpectrogramView` → `SpectrogramTiles.tsx` / `SpectrogramOverlays.tsx`)
  - [x] fit 方式の画面幅固定を切り戻し時のTODOとして記録、サイズ上限の二段階チェックの意図をコメントで明記
- [x] `docs/design/` の記載と実装の差分を反映(バージョン・エラーコード・追加ファイル・依存ルールの例外)
- [x] Phase 1(実装分)の振り返りを記載
- [x] 実機での待ち時間・使用感を記録し、Phase 2 に進むかをユーザーに確認(2026-10-04: 「スペクトログラムの表示が上手く行ったので次にフォルマントの表示対応を」との指示を受け、Phase 2 に着手)

## フェーズ5: バックエンド Phase 2(フォルマント)

- [x] `src/services/formant_service.py` + テスト(既知フォルマントの合成母音3種 × 声の高さ2種で ±10%、無音・無声ノイズ区間が `None`)
- [x] `analysis_service` / レスポンスモデルに `formants` を追加 + テスト(`features` の既定値を `spectrogram,formants` に変更、`spectrogram` を含まない指定は400、起動時ウォームアップにフォルマントを追加、`praat-parselmouth==0.4.7` を `requirements.txt` に追加)
- [x] 60秒の音声で処理時間3秒以内(Cloud Run)を確認(サンドボックスの1コア固定では、60秒のM4Aでスペクトログラム込み0.64秒。Cloud Run 上での計測は develop へのマージ・デプロイ後にユーザー環境で実施)(2026-10-04 ユーザー確認によりクローズ: PR #21 のコメント「一旦問題なさそう」。計測値・確認結果の詳細は未記録)

## フェーズ6: モバイル Phase 2(フォルマント重畳)

- [x] 型定義 `FormantTrack` 追加、`AnalysisApiClient` のレスポンス検証に追加(`features=spectrogram,formants` を送信。`formants` がない古いAPIのレスポンスは `null` として扱う)
- [x] `services/formantPath.ts` + テスト(`null` での分割、間引き、表示窓外の除外、現在値の取得、ラベルの重なり回避)
- [x] `SpectrogramView` に F1/F2/F3 の線を重畳 + テスト(`components/FormantLines.tsx`。設計どおり白・黒縁の線とし、F1/F2/F3 の区別は右端のラベルで行う)
- [x] フォルマント ON/OFF の切替を追加 + テスト(実装方法を変更: ヘッダー行に余裕がないため `DisplayModeToggle` ではなく、画像の左下に重ねる `components/SpectrogramOptions.tsx` に配置。設定は `AppSettings.showFormants` に保存、両ペイン共通)
- [x] `components/FormantReadout.tsx`(右端の各線の高さに F1/F2/F3 の現在値ラベル)+ テスト
- [x] 周波数軸の対数/線形切替(API `frequencyScale`)+ テスト(`SpectrogramOptions` に配置、`AppSettings.frequencyScale` に保存・両ペイン共通。`AnalysisController` は周波数軸ごとにキャッシュし、戻したときは再送信しない)
- [x] `npm test` / `npm run lint` / `npm run typecheck` が成功(258件、カバレッジ 99.85%)
- [x] Android実機で確認(実機が必要なため、ユーザー環境で実施。ネイティブ依存の追加はないため dev client の再ビルドは不要)(2026-10-04 ユーザー確認によりクローズ: PR #21 のコメント「一旦問題なさそう」。計測値・確認結果の詳細は未記録)

## フェーズ7: 品質チェックとドキュメント

- [x] 実装の検証(差分を自己レビュー: 周波数軸の切替中・解析中の中断、古いAPIのレスポンス、Phase 1 で保存された設定ファイル、fit 方式との組み合わせ、ログに音声・解析結果を出さないこと。サブエージェントの起動はユーザーの指示がある場合のみとしているため、implementation-validator は使わず自己レビューで代替)
- [x] `docs/design/` の記載と実装の差分を反映(functional-design / product-requirements / repository-structure / architecture、`CLAUDE.md`)
- [x] 振り返りの記載

---

## 実装後の振り返り

### フェーズ0(調査・ドキュメント作成)完了時点の記録

**完了日**: 2026-09-26

**計画と実績の差分**:
- Issueの指示どおり、実装には着手せず調査とドキュメント作成で停止した
- 当初はパフォーマンスを文献ベースで見積もる予定だったが、サンドボックスで librosa / Parselmouth / PyAV を導入でき、1コア固定での**実測**に切り替えた。M4A(AAC)のエンコード・デコードまで含めて計測できた
- 姉妹プロジェクト(VoiceTranscript)のバックエンド構成は、本セッションでは参照権限がなく直接確認できなかった。本リポジトリに既に存在する `backend/Dockerfile`・`backend-ci.yml`(姉妹プロジェクト由来と思われる構成)と既存ドキュメントの記述をもとに設計した

**学んだこと**:
- 処理時間のボトルネックはSTFTではなく Praat の Burg 法によるフォルマント推定(60秒で約0.6秒)と、有声判定用のピッチ推定(約0.3秒)。STFT自体は0.05秒程度
- 60秒の音声でもサーバー処理は約1.2秒(Phase 2込み)で、待ち時間の支配要因はアップロードとコールドスタート(ライブラリ読み込み約2.5秒)
- 表示幅に合わせて間引き・uint8量子化すれば、レスポンスは60秒でも約150KB(gzip)に収まる(その後、参考画像を踏まえ10ms解像度のまま返す方式に変更。60秒で約650〜720KB)
- ユーザーの参考画像は約0.5秒の区間の拡大表示だった。音声全体をペイン幅に収める当初設計では、60秒の音声で1単語が数ピクセル幅になりフォルマントを読み取れない。完成イメージの画像は設計の早い段階で確認すべきだった

**次回への改善提案**:
- フェーズ1の最初に、Android実機の録音ファイルでのデコード確認を行う(端末側で過去に失敗した経緯があるため)
- Cloud Run 実環境での計測値で `design.md` の見積もりを更新する

### Phase 1(実装)完了時点の記録

**実装完了日**: 2026-09-26
**対応Issue**: #11 スペクトログラムとフォルマントの表示(Phase 1: スペクトログラム表示)

**実装内容**:
- バックエンド: FastAPI の解析API(`POST /api/v1/analysis`、`GET /healthz`)。PyAV で16kHzモノラルにデコードし、librosa の STFT から128行(既定は対数軸 100Hz〜8kHz)× 10ms間隔の uint8 スペクトログラムを返す。`maxTimeFrames` 指定時は当初設計の間引き方式。APIキー認証・サイズ/長さ上限・エラーコード。pytest 49件、カバレッジ99%
- デプロイ: Dockerfile(DBなし構成)、Cloud Build 設定、`backend-deploy.yml`、手順書 `docs/operations/deploy-cloud-run.md`。develop の Android release ビルドは Secret Manager から API キーを取得
- モバイル: 既存の波形表示を残し、ペインごとに「波形/スペクトログラム」を切替。turbo 配色・1024列タイルの Skia 描画、表示窓(既定3秒)の追従スクロールとシーク、送信同意、表示設定の保存・復元、解析失敗時の再試行。`SPECTROGRAM_RENDER_MODE` で間引き方式に切り戻し可能。Vitest 208件、カバレッジ99.87%

**計画と実績の差分**:
- ライブラリは Python 3.12 で解決した結果、調査時(3.11)より新しい版(librosa 1.0.0、numpy 2.5.3 等)になった。使用APIに変更はなかった
- サンドボックスに Docker デーモンがなく、イメージのビルド確認は初回の Cloud Build に持ち越した(代わりに `uvicorn main:app` をローカル起動し、60秒のM4Aで0.41〜0.61秒・応答723KBを確認)
- 実機・GCP実環境が必要なタスク(Android録音ファイルのデコード確認、Cloud Run での計測、dev client の再ビルドと実機確認、切り戻し判断)は未実施。ユーザー環境で実施する
- 当初、Android ビルドへのAPIキーを置換変数で渡していたが、検証でビルドログへの平文露出を指摘され、Secret Manager からの取得に変更した(Secret 未作成でもビルドは失敗しない)
- 同じ練習音声を読み込み直すと解析されないバグを実装中に見つけ、読み込みごとに version を進める方式で修正した

**学んだこと**:
- React Native の型定義には `atob` がなく、大きな base64 はルックアップテーブルで直接 `Uint8Array` にデコードするのが確実
- Cloud Build の置換変数はビルド設定・ログに平文で残るため、秘密情報は Secret Manager から取得する
- 表示設定の保存値と「実際に表示するモード」(同意なし・API未設定なら波形)を分けて扱うと、起動時のルールをテストしやすい

**次回への改善提案**:
- Phase 2(フォルマント)着手前に、実機で追従スクロールの滑らかさとメモリを確認し、切り戻しの要否を判断する
- `react-test-renderer` は React で非推奨になっており、テスト実行時に大量の警告が出る。別Issueで React Native Testing Library 等への移行を検討する

### Phase 2(フォルマント)完了時点の記録

**実装完了日**: 2026-10-04
**対応Issue**: #11 スペクトログラムとフォルマントの表示(Phase 2: フォルマント重畳表示)

**実装内容**:
- バックエンド: `formant_service.py`(Parselmouth の Burg 法で F1/F2/F3 を10ms間隔で抽出。ピッチなし・強度が最大−30dB未満のフレームは `None`)。`features` の既定値を `spectrogram,formants` にし、レスポンスに `formants` を追加。pytest 64件、カバレッジ 98%
- モバイル: `FormantTrack` 型とレスポンス検証、`formantPath.ts`(折れ線・現在値・ラベル配置の純粋関数)、`FormantLines`(Skia の `Path` で白・黒縁の線)、`FormantReadout`(右端の現在値ラベル)、`SpectrogramOptions`(フォルマント ON/OFF・周波数軸の切替)、`AppSettings` に `showFormants` / `frequencyScale` を追加、`AnalysisController` を周波数軸ごとのキャッシュに変更。Vitest 258件、カバレッジ 99.85%

**計画と実績の差分**:
- フォルマント ON/OFF を `DisplayModeToggle`(ヘッダー行)に追加する計画だったが、ヘッダー行の幅に余裕がなく、周波数軸の切替も並べると狭い端末ではみ出すため、画像の左下に重ねる `SpectrogramOptions` に変更した
- フォルマント ON/OFF と周波数軸は、ペインごとではなく両ペイン共通の設定とした(練習音声と録音音声を同じ条件で比較するため)
- フォルマント線は requirements の「色分けした線」ではなく、design.md どおり白・黒縁の線とし、右端のラベルで区別した(turbo は全色相を使い、色分けすると背景の同系色で線が見えなくなるため)。requirements.md の記載を合わせて修正
- 60秒の処理時間は1コア固定で0.64秒(スペクトログラム込み)。調査時の見積もり(有声判定込み約1.2秒)より短い。有声判定のピッチ・強度を、フレームごとの呼び出しではなく配列で一括取得したため
- Cloud Run 上での計測と Android 実機での確認は、マージ・デプロイ後にユーザー環境で行う(ネイティブ依存の追加はないため dev client の再ビルドは不要)

**学んだこと**:
- 声帯パルス列を共振器に通しただけの合成母音(平坦な音源スペクトル)では、Praat の Burg 法の内部のプリエンファシスにより F1 が10〜30%高く推定される。実際の音声と同じ −6dB/oct のスペクトル傾斜を付けると ±5%以内に収まった。テスト用の合成音声は、実際の音声の性質(スペクトル傾斜・高次フォルマント)を再現する必要がある
- Burg 法は `max_number_of_formants=5` を前提に極を割り当てるため、合成音声に F4/F5 がないと F3 が低く推定される

**次回への改善提案**:
- 実機で、F1/F2/F3 の線とラベルの見やすさ(特に表示窓「全体」での線の密度)と、左下の切替ボタンの押しやすさを確認する
- 話者による `maximum_formant`(男性5000Hz/女性5500Hz)の違いで推定が不安定な場合は、設定項目化を検討する(design.md 論点6)

