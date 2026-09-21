# タスクリスト

## 🚨 タスク完全完了の原則

**このファイルの全タスクが完了するまで作業を継続すること**(詳細は `.claude/skills/steering/SKILL.md` 参照)

---

## フェーズ1: 姉妹プロジェクト調査

- [x] VoiceTranscript リポジトリを取得
  - [x] `.github/workflows/*.yml`(ci.yml, android-cloud-build.yml, android-dev-client-build.yml, backend-cloud-run-deploy.yml)を確認
  - [x] `cloudbuild/android/*.yaml` / `Dockerfile` を確認
  - [x] `docs/operations/cloud-build-android-setup.md` / `cd-notifications.md` / `gcp-project-setup.md` / `deploy-cloud-run.md` を確認
- [x] RepeatingRecoder の現状確認
  - [x] 既存の `.github/workflows/backend-ci.yml` / `mobile-ci.yml` を確認
  - [x] `docs/design/architecture.md`(ビルド・デプロイ戦略、バックエンドのスコープ)を確認
  - [x] `mobile/package.json` / `app.json`(Expo 構成)を確認

## フェーズ2(初版・訂正済み): main限定・署名付きリリースビルド一式

- [x] ~~`.github/workflows/android-cloud-build.yml`(main限定トリガー) / `android-dev-client-build.yml`(手動専用) / 署名付き`cloudbuild.yaml` / `cloudbuild-dev-client.yaml`を作成~~(ユーザーフィードバックにより方針を訂正: トリガーは`main`ではなく`feature/*`(手動)・`develop`(自動)、署名は不要。フェーズ3で作り直し)

## フェーズ3(2版・訂正済み): feature/develop共通のdebugビルド1本化

- [x] ~~`.github/workflows/android-cloud-build.yml`を1本化し、`develop`自動+任意ブランチ手動実行、`assembleDebug`のみの構成に統一~~(ユーザーフィードバックにより方針を訂正: `develop`のAPKは単体起動できる必要があるため`assembleRelease`が必要。`feature/*`は引き続き`assembleDebug`。フェーズ4で2ワークフロー構成に作り直し)

## フェーズ4: 3版(最終)・develop=release / feature=debug の2ワークフロー構成

- [x] ユーザーからのフィードバックを反映し `requirements.md` / `design.md` を改訂(改訂履歴を明記)
- [x] `mobile/plugins/withAndroidApplicationIdSuffix.js`(Expo Config Plugin)を新規作成
  - [x] `buildTypes.debug` に `.dev`、`buildTypes.release` に `.develop` の applicationIdSuffix を注入するロジックを実装
  - [x] `signingConfigs.debug` ブロックを誤って書き換えないよう、中括弧の深さで `buildTypes` ブロックをスコープする実装にする
  - [x] `mobile/app.json` の `plugins` に登録する
- [x] `mobile/`に依存関係をインストールし、`npx expo prebuild --platform android --clean`を実行して実際に動作検証する
  - [x] 生成された `android/app/build.gradle` の `buildTypes.debug`/`buildTypes.release` に意図通り挿入されることを確認
  - [x] `signingConfigs.debug` が書き換えられていないことを確認
  - [x] `release`ビルドタイプがデフォルトで`signingConfigs.debug`を使う(=Secret Manager不要)ことを実際の生成物で確認
  - [x] 検証用に一時設定した `android.package` を元に戻し、生成物(`android/`)・`node_modules`を削除してリポジトリをクリーンな状態に戻す
- [x] `cloudbuild/android/cloudbuild.yaml` を書き直す(release: `assembleRelease`のみ、debug鍵流用、署名鍵管理なし)
- [x] `cloudbuild/android/cloudbuild-dev-client.yaml` を新規作成(debug: `assembleDebug`)
- [x] `.github/workflows/android-cloud-build.yml` を書き直す(develop用・release、`develop`への自動push + 手動実行)
- [x] `.github/workflows/android-dev-client-build.yml` を新規作成(feature用・debug、`workflow_dispatch`のみ、ブランチ名入りアーティファクト名)
- [x] `cloudbuild/android/Dockerfile` は変更不要(署名有無・ビルドタイプに依存しないビルド用イメージ定義のため)

## フェーズ5: 手順書の作り直し

- [x] `docs/operations/deploy-android.md` を書き直す
  - [x] 「ビルドの使い分け」表でdevelop用(release)・feature用(debug)の違いを一覧化
  - [x] 「署名について」節で、debug鍵流用の仕組みと実際に検証した内容を明記
  - [x] 「applicationIdSuffixによる共存」節を追加
  - [x] GCPプロジェクト作成〜API有効化(secretmanagerは不要である旨を明記)
  - [x] ビルド用コンテナイメージ(Artifact Registry)登録手順(両ビルド共用である旨を明記)
  - [x] キャッシュ/成果物/ソース転送用GCSバケット作成手順(共用)
  - [x] サービスアカウント権限設定(署名鍵アクセス権限を除く、共用)
  - [x] WIF設定
  - [x] GitHub Secrets/Variables設定一覧(共通利用である旨を明記)
  - [x] 両ワークフローの動作確認手順・使い分け(日常運用)を追加
  - [x] トラブルシューティングを更新(applicationIdSuffix関連の項目を追加)
  - [x] 「将来の拡張性」節に `main`/EAS Build の言及を最小限にとどめて記載
- [x] `docs/operations/cd-notifications.md` を更新
  - [x] 対象Workflowの表を2ワークフローに更新
  - [x] トラブルシューティング内のトリガー説明を実態に合わせて修正

## フェーズ6: 品質チェックと修正

- [x] 追加・変更した YAML ファイルの構文検証(`python3 -c "import yaml; ..."`)
  - [x] `.github/workflows/android-cloud-build.yml`
  - [x] `.github/workflows/android-dev-client-build.yml`
  - [x] `cloudbuild/android/cloudbuild.yaml`
  - [x] `cloudbuild/android/cloudbuild-dev-client.yaml`
- [x] 既存の `backend-ci.yml` / `mobile-ci.yml` に差分がないことを `git diff` で確認
- [x] `mobile/app.json` の差分が「plugins追加」のみであることを `git diff` で確認(意図しないフォーマット崩れがないか)
- [x] Markdown ドキュメントに `main`/EAS Build 関連の記述が(将来の拡張性節を除き)残っていないことを目視確認

## フェーズ7: ドキュメント更新・コミット

- [x] `CLAUDE.md` のディレクトリ構造表が新規ファイルと矛盾しないことを確認(`deploy-android.md` / `cd-notifications.md` は既に記載済みのため変更不要)
- [x] 変更を追加コミットとしてpush(過去のコミットを打ち消すのではなく、訂正の経緯が分かる形で積む)

## フェーズ8: PR作成・CI failure対応

- [x] PR #4 を作成(base: `develop`、curl + GH_TOKEN、CLAUDE.mdのPR作成ルールに従う)
- [x] `subscribe_pr_activity` でPR活動の監視を開始
- [x] Mobile CI(`mobile-ci.yml`)が失敗(このPRで初めて`mobile/**`に変更を含むコミットをpushしたため発火)
  - [x] ログを確認し、原因を特定: `mobile/plugins/withAndroidApplicationIdSuffix.js`(CommonJS形式)に対し、`mobile/eslint.config.js`がCommonJS用の例外設定を持っていなかったため`@typescript-eslint/no-require-imports` / `no-undef`でlintエラー
  - [x] 姉妹プロジェクトの`eslint.config.mjs`を確認し、`plugins/**/*.js`向けの例外設定(`sourceType: 'commonjs'`、`module`/`require`グローバル、`no-require-imports`オフ)が既にあることを確認
  - [x] `mobile/eslint.config.js`に同様の例外を追加
  - [x] ローカルで`npm run lint` / `npm run typecheck` / `npm run test:coverage`を実行し、すべて成功することを確認してからpush
  - [x] pushしたコミット(`6f2fc7f`)でMobile CIが成功することを確認
- [x] PRのタイトル・本文を最終構成に合わせて更新(curl + GH_TOKENでPATCH)
- [x] `.steering/`にCI修正の経緯を追記(このタスクリスト自身の更新。ユーザーからの「Steeringファイルは更新されてますか?」という指摘を受けて追記)

## フェーズ9: アプリ表示名によるビルド区別の追加

- [x] ユーザーから「`.dev`/`.develop`のアプリで名前が違うか、アイコンで迷わないよう区別してほしい」とのフィードバックを受領
- [x] `mobile/plugins/withAndroidApplicationIdSuffix.js`を拡張し、`applicationIdSuffix`に加えて`resValue "string", "app_name", ...`をbuildTypeごとに注入するよう変更
  - [x] タグ(`[Feature]` / `[Develop]`)をアプリ名の先頭に配置(ランチャーの表示省略で末尾のタグが見えなくなる問題を回避するため)
  - [x] Groovy文字列として安全な値になるようエスケープ処理を追加
  - [x] 既存の`findBlock`(中括弧スコープ検出)ロジックを再利用し、`buildTypes.debug`/`buildTypes.release`の範囲内にのみ挿入されるようにする
- [x] `mobile/`に依存関係を再インストールし、`npx expo prebuild --platform android --clean`を実行して実際に動作検証
  - [x] 生成された`build.gradle`の`buildTypes.debug`/`buildTypes.release`に`applicationIdSuffix`と`resValue "string", "app_name", ...`の両方が意図通り挿入されることを確認
  - [x] `AndroidManifest.xml`の`android:label="@string/app_name"`が参照するリソースであることを確認(`resValue`によるbuildType単位の上書きが有効な設計であることの裏付け)
  - [x] `./gradlew help`によるGroovy構文検証を試みたが、サンドボックス環境の制約(Android SDK未導入・一部Gradleプラグインリポジトリへのネットワーク到達不可)により`settings.gradle.kts`のプラグイン解決で失敗。`app/build.gradle`自体の評価前だったため、この検証は達成できず(実ビルドでの確認はCloud Build環境に委ねる)
  - [x] 検証用に一時設定した`android.package`を元に戻し、生成物(`android/`)・`node_modules`・`~/.gradle`を削除してリポジトリをクリーンな状態に戻す
- [x] ローカルで`npm run lint` / `npm run typecheck` / `npm run test:coverage`を実行し、すべて成功することを確認してからpush(フェーズ8の教訓を踏まえ、pushの前に必ず実行する)
- [x] `docs/operations/deploy-android.md`を更新
  - [x] 「ビルドの使い分け」表にアプリ表示名の行を追加
  - [x] 「applicationIdSuffixによる共存」節にアプリ表示名の説明・タグを先頭に置く理由を追加
  - [x] 動作確認手順・セキュリティ考慮事項・トラブルシューティングにアプリ表示名関連の項目を追加
- [x] `.steering/`(requirements.md・design.md・tasklist.md)を更新

## フェーズ10: ユーザーの実機セットアップで発覚した手順書の不備を修正

ユーザーが`deploy-android.md`に沿って実際にGCPリソースを構築する過程で、2件の実際のエラーに遭遇し、その都度修正した(このセッションにはGCPアクセス権が無く実行検証はできないため、ユーザーからの実際のエラーメッセージを一次情報として対応した)。

- [x] `gcloud builds submit cloudbuild/android`が`ERROR: (gcloud.builds.submit) could not find source [cloudbuild/android]`になる件
  - [x] 原因特定: リポジトリのルートディレクトリ以外(ホームディレクトリ)でコマンドを実行していた
  - [x] 前提条件・トラブルシューティングに「リポジトリのルートで実行すること」を明記
- [x] 手順2の`gcloud builds submit`(`--service-account`未指定)が`PERMISSION_DENIED: ... iam.serviceAccounts.get ...`になる件
  - [x] 原因を推定: 作成直後のプロジェクトでCloud Buildのデフォルトサービスアカウントが存在しない/未伝播
  - [x] ユーザーに`cloud-build-android`を先に作成し`--service-account`で明示指定する対処を提案
- [x] 上記の再実行が`INVALID_ARGUMENT: ... build.service_account ... must ... (c) use either CLOUD_LOGGING_ONLY / NONE logging options`になる件(`--suppress-logs`では要件を満たさないことを実際のエラーで確認)
  - [x] `gcloud builds submit --tag=...`のショートハンドでは`options.logging`を指定できないと判断し、`cloudbuild/android/cloudbuild-builder-image.yaml`(`options.logging: CLOUD_LOGGING_ONLY`を明示した専用Cloud Build設定)を新規作成
  - [x] `docs/operations/deploy-android.md`の手順2を全面的に書き直し: `cloud-build-android`サービスアカウントの作成・Artifact Registryへの`artifactregistry.writer`付与・ログ書き込み権限付与を手順2側に前倒しし、`--config`ベースのビルドコマンドに変更
  - [x] 手順4から重複した`cloud-build-android`の作成・`artifactregistry.reader`付与を削除し、残りのGCSバケット権限付与のみを残す(`writer`は`reader`を包含するため付与し直し不要である旨を注記)
  - [x] 「実行前チェックリスト」表の`CLOUDBUILD_SERVICE_ACCOUNT`の設定元を「手順4」→「手順2」に修正
  - [x] トラブルシューティングに上記2つのエラーメッセージと対処を追加
- [x] YAML構文検証(`python3 -c "import yaml; ..."`)
- [x] ユーザーが実際に再実行し、3件目のエラーが発生(下記フェーズ11)

## フェーズ11: 3件目のエラー(ソース転送用バケットへのアクセス権限)の修正

`--service-account`指定・`cloudbuild-builder-image.yaml`利用後、ソースのアップロード自体は成功したが、Cloud Build本体(`cloud-build-android`として実行)がアップロード済みソースを読み取れず`could not resolve source: ... storage.objects.get ... denied`で失敗した。

- [x] 原因を特定: `--gcs-source-staging-dir`未指定のため、`gcloud`が自動生成する`<プロジェクトID>_cloudbuild`バケットにソースがアップロードされたが、`cloud-build-android`にはこの自動生成バケットへの読み取り権限が無い
- [x] 手順3で作成する予定だった専用のソース転送用バケット(`repeatingrecorder-build-cloudbuild-source`)を手順2に前倒しし、`cloud-build-android`への読み取り権限(`roles/storage.objectViewer`)も手順2側で付与するよう変更
- [x] 手順2のビルドコマンドに`--gcs-source-staging-dir`を追加し、自動生成バケットへのフォールバックを避ける
- [x] 手順3から重複したバケット作成を削除(見出しも「キャッシュ・成果物・ソース転送用GCSバケットの作成」→「キャッシュ・成果物用GCSバケットの作成」に変更)
- [x] 手順4から重複した`cloud-build-android`へのソース転送用バケット読み取り権限付与を削除
- [x] 「実行前チェックリスト」表の`CLOUDBUILD_STAGING_BUCKET`の設定元を「手順3」→「手順2」に修正
- [x] 手順番号(手順1〜7)自体は変更せず、各手順の中身の順序のみ入れ替えたことを確認(`## 手順`見出しの一覧を`grep`して1〜7が揃っていることを確認)
- [x] YAML構文検証
- [x] ユーザーが再実行し、ビルド用イメージ(android-builder)のビルド・pushに成功したことを確認(手順2完了)

---

## 実装後の振り返り

### 実装完了日
2026-09-21

### 計画と実績の差分

**計画と異なった点**:
- 本タスクは2度、要求の読み違いによる大きな手戻りが発生した
  1. 「Expoのcloud buildをmainマージ時のみ利用する」という要求を「Google Cloud Buildをmainマージ時のみ使う」と読み違え、`main`限定・署名付きリリースビルドとして実装(フェーズ2で削除・作り直し)
  2. その後「feature/developはCloud Buildで署名不要のdebugビルド」という要求を、develop・feature両方に一律適用してしまい、developのAPKが単体起動できない構成にしてしまった。実際には「developのAPKは日常的に単体で動かしたい」という要求があり、releaseビルドタイプ(debug鍵流用)が必要だった(フェーズ3で削除・作り直し)
- 最終的には、ユーザーから提示された「develop=release / feature=debug、applicationIdSuffixで共存」という設計が姉妹プロジェクトの実際の構成(`android-cloud-build.yml`=release自動、`android-dev-client-build.yml`=debug手動)とほぼ一致することが分かり、姉妹プロジェクトの2ワークフロー構成にほぼそのまま戻る形で決着した

**新たに必要になったタスク**:
- `applicationIdSuffix`によるアプリ共存の仕組み(`mobile/plugins/withAndroidApplicationIdSuffix.js`)は、初版のスコープには無かったが、ユーザーの「APK入れ替えが面倒」という実運用上の悩みに対する提案として追加した
- Config Pluginの実装を検証するため、`mobile/`への依存関係インストールと`expo prebuild`の実行(当初のCI/CDインフラ整備というタスクの範囲を超えて、実際にモバイルアプリのビルド設定ファイルを生成・確認する作業)が必要になった

**技術的理由でスキップしたタスク**:
- なし。2回の誤りはいずれも要求の読み違いによるものであり、削除・作り直しという形で全タスクを完了させた

**PR作成後に発生した問題**:
- PR #4 作成後、`mobile/**`に変更を含む初めてのpush(develop=release/feature=debug構成への訂正コミット)で、初めて既存の`mobile-ci.yml`(Lint/Type Check/Test)が発火し、lintエラーで失敗した。原因は新規追加した`mobile/plugins/withAndroidApplicationIdSuffix.js`(CommonJS形式)に対し、`mobile/eslint.config.js`がCommonJS用の例外を持っていなかったこと。姉妹プロジェクトの`eslint.config.mjs`を確認し、同様の`plugins/**/*.js`向け例外を追加して修正・pushし、CI成功を確認した(コミット`6f2fc7f`)

**PRレビュー中に追加された要求**:
- applicationIdSuffixによる共存を実装した後、ユーザーから「アプリ名が同じだとどちらのアイコンか分からなくなる」という指摘を受けた。初版の設計ではapplicationId(内部識別子)の分離のみに着目しており、ホーム画面上でユーザーが実際に目にする表示名の分離が漏れていた。`resValue "string", "app_name", ...`によるbuildType別アプリ名の付与を追加で実装した(フェーズ9)

### 学んだこと

**技術的な学び**:
- Expo(Continuous Native Generation)で生成される`android/app/build.gradle`は、標準テンプレートの時点で`buildTypes.release`が`signingConfigs.debug`(自動生成されるdebug鍵)を使う設定になっている。そのため「JSを埋め込んだ単体起動可能なビルド」を得るために必ずしも専用の署名鍵管理(Secret Manager等)が必要なわけではなく、まず`assembleRelease`(debug鍵のまま)から始め、ストア提出が必要になった段階で実署名鍵に切り替える、という段階的な構成が取れる
- Config Pluginで`build.gradle`のテキストを書き換える際、`signingConfigs { debug {...} }`のように同名のサブブロックが複数箇所に存在しうるため、単純な文字列検索/置換ではなく、対象ブロック(`buildTypes`)の範囲を中括弧の深さで特定してからその内部のみを操作する必要がある。これは実際に生成された`build.gradle`を確認して初めて気づけた
- 「コードを読まずに姉妹プロジェクトの意図を要約して適用する」よりも、「実際に依存関係をインストールして手を動かし、生成物を目で確認する」方が、このような自然文の要求の解釈ミスを実装段階で検出できる(今回はビルド実行はできないが、`expo prebuild`だけは実際に動かして検証できた)
- Config Plugin(CommonJS形式の`.js`ファイル)をTypeScript/ESMプロジェクトに追加する際は、ESLintのモジュール形式(`sourceType`)例外を同時に用意しないとlintが壊れる。今回は既存の`mobile-ci.yml`のpathsフィルタ(`mobile/**`)によりPR作成直後ではなく`mobile/**`を含むpush時に初めて検出された。姉妹プロジェクトに同種のファイル(`plugins/withAndroidGradleTuning.js`)と対応するESLint例外が既にあったため、それを移植する形で解決できた
- Android Gradle Pluginの`resValue`は、buildType/productFlavor単位でリソース値(文字列等)を上書きできる標準機能で、`AndroidManifest.xml`の`android:label="@string/app_name"`のようなmainソースセットの静的リソースより優先される。`applicationIdSuffix`と同様、追加のリソースディレクトリ作成やSecret Manager等のインフラなしに、ビルド設定(`build.gradle`)だけでbuildTypeごとのアプリ表示名を実現できた
- アイコンの区別に使うタグ文字列は、末尾ではなく先頭に付けるべきという判断は、Androidランチャーが表示名を一定文字数で省略する挙動を踏まえたもの。共通の接頭辞(ベースアプリ名)が長いと、末尾のタグが省略されて全く同じ表示に見えてしまうリスクがあるため、区別したい部分は常に先頭に置くのが安全

**プロセス上の改善点**:
- 「AをBの場合のみ使う」「develop/feature/mainでそれぞれ何をする」のような複数の条件・分岐を含む要求は、実装前に表形式で復唱し、ユーザーに一度確認を取ってから着手すべきだった。今回は2度とも「妥当に見える解釈で先に実装してしまい、後から違いを指摘される」という順序になり、手戻りが発生した
- 一方で、今回のように手戻りが発生した場合でも、削除→作り直しを明確に行い、`.steering/`の改訂履歴・振り返りに経緯を残すことで、後から見返した時に「なぜ今の構成になっているか」が追跡可能な状態を保てた
- 新規にCommonJS形式のファイル(Config Plugin等)をTypeScript/ESMベースのプロジェクトに追加する際は、追加と同時にESLint設定の例外要否を確認すべきだった。姉妹プロジェクトに同種のファイルがあり、その`eslint.config.mjs`も参照可能だったため、事前に気づけた可能性がある
- 「複数ビルドを同一端末に共存させる」という要求を実装する際、内部識別子(applicationId)の分離だけで満足せず、エンドユーザーが実際に触れるUI(ホーム画面のアプリ名・アイコン)まで一貫して区別できているかを最初から検討すべきだった。今回はユーザーからの指摘で気づいたが、「共存インストールできる」という要求の目的(どちらが今どれか迷わないこと)まで遡って考えれば、表示名の分離が必要なことは設計時点で導出できたはず

### 次回への改善提案
- ブランチ運用のような分岐の多い要求は、実装前に「ブランチ × ビルド方式 × トリガー × 成果物」の対応表を作ってユーザーに提示し、一度合意を得てから実装に着手する
- `main`ブランチのビルド・デプロイ方式(EAS Build、将来のGoogle Play / Play Store自動デプロイ、実署名鍵の管理)を正式に整備する際は、`docs/operations/deploy-android.md`とは別のドキュメントとして新規に作成すること。本書の「対象範囲」を書き換えて混在させないこと
- Config Plugin等、実際に生成物を確認しないと正しさを検証できない変更を行う場合は、可能な限り実際に依存関係をインストールしてビルド設定を生成し、目視確認してからコミットすること(今回のように、思い込みでの実装は事故のもとになる)
- 新しいファイル形式(CommonJS等、既存コードベースの標準と異なる形式)を追加する際は、pushする前にローカルで対象プロジェクトのlint/typecheck/testを一通り実行し、CI依存で発見するのではなく手元で検出する習慣を徹底すること
- 手順書(`deploy-android.md`)の実際のGCPセットアップ検証(フェーズ10・11)は、このセッションにGCPアクセス権が無いため「ユーザーに実行してもらい、実際のエラーメッセージを見て直す」という反復にならざるを得なかった。カスタムサービスアカウントでのCloud Build実行(`iam.serviceAccounts.get`の権限、`options.logging`の明示、ソース転送用バケットへのアクセス権)は、いずれも「新規プロジェクトでは暗黙のデフォルトリソース/権限に頼れない」という共通の根本原因から来ており、次に同種の手順書を書く際は、最初から「カスタムSA前提で全てのCloud Build呼び出しを設計し、暗黙のデフォルト(デフォルトSA・自動生成バケット)に一切依存しない」という方針を最初から徹底すれば、今回のような3段階の手戻りを避けられた可能性が高い
