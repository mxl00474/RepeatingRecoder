# 設計書

> ⚠️ **改訂履歴**:
> 1. 初版では「`main`マージ時のみCloud Build実行、署名付きリリースビルド」を設計していたが、
>    ユーザーからのフィードバックにより「`feature/*`(手動)・`develop`(自動)でCloud Buildによる署名不要のdebugビルド、
>    `main`はEAS Build(本タスク対象外)」に訂正した。
> 2. 2回目の改訂: 「`develop`のAPKは日常的に単体で動かして稼働確認したい」という要求により、
>    `develop`(自動)は`assembleRelease`(JS埋め込み・単体起動)、`feature/*`(手動)は引き続き`assembleDebug`
>    (Metro接続前提・「OTAインストールの箱」)、と2つのワークフロー・2つのCloud Build設定に分割した。
>    両者を同一端末に共存インストールできるよう、`applicationIdSuffix`を付与するExpo Config Pluginを追加した。
>    `requirements.md`の改訂履歴も参照。

## アーキテクチャ概要

姉妹プロジェクト(VoiceTranscript)の2つのワークフローを、それぞれ本プロジェクトのブランチ運用に合わせて移植する:

- `android-dev-client-build.yml` / `cloudbuild-dev-client.yaml`(署名不要のdebugビルド、常に手動実行)→ `feature/*` 用としてそのまま踏襲(トリガーのみ、対象を明示的に「任意ブランチ」とするコメントを追加)
- `android-cloud-build.yml` / `cloudbuild.yaml`(署名付きreleaseビルド、develop自動push)→ 本プロジェクト用に、署名をdebug鍵の流用に簡素化した上で踏襲

```mermaid
sequenceDiagram
    participant Dev as 開発者
    participant GHA as GitHub Actions<br/>(ubuntu-latest)
    participant CB as Cloud Build<br/>(ビルド専用コンテナ、実行時のみ起動)
    participant GCS as GCS<br/>(キャッシュ/成果物)
    participant Artifact as Actions Artifact
    participant Slack as Slack
    participant Dev2 as 開発者の端末

    Dev->>GHA: developへマージ(自動) / feature/*をworkflow_dispatchで手動指定
    GHA->>CB: gcloud builds submit --config=cloudbuild/android/{cloudbuild.yaml|cloudbuild-dev-client.yaml}
    CB->>GCS: Gradle/npmキャッシュを復元
    CB->>CB: expo prebuild(applicationIdSuffix付与) + ./gradlew {assembleRelease|assembleDebug}
    CB->>GCS: 更新後キャッシュとAPKを保存
    CB-->>GHA: ビルド完了(成功/失敗)
    GHA->>GCS: 成果物(APK)をダウンロード
    GHA->>Artifact: APKをアップロード
    GHA->>Slack: 成功/失敗を通知(if: always())
    Dev->>Artifact: Actions実行結果画面からダウンロード
    Dev->>Dev2: APKをインストール(develop用・feature用は別アプリとして共存)
```

## コンポーネント設計

### 1. `.github/workflows/android-cloud-build.yml`(develop用・release)

**責務**:
- `develop` ブランチへの `mobile/**` 変更 push、または `workflow_dispatch` をトリガーに Cloud Build(`cloudbuild.yaml`)を非同期起動し、ログをストリーミングしつつ完了を待つ
- ビルド成功可否を `gcloud builds describe` で判定し、失敗時は GitHub Actions ジョブ自体も失敗として扱う
- 成果物(APK)を GCS からダウンロードして Actions アーティファクトとして保存
- 完了時に Slack へ通知(`if: always()`)

**実装の要点**:
- `concurrency` グループを `android-native-build`(dev-clientビルドと共有)にし、両ワークフローの同時実行を防止
- 認証は Workload Identity Federation(鍵ファイルレス)。`permissions: id-token: write` が必須
- `main` へのトリガーは持たない(EAS Buildを想定した別方式のため、本ワークフローの対象外)

### 2. `.github/workflows/android-dev-client-build.yml`(feature用・debug)

**責務**:
- `workflow_dispatch`(任意ブランチ指定可)のみをトリガーに Cloud Build(`cloudbuild-dev-client.yaml`)を非同期起動する。ステップ構成は develop用ワークフローとほぼ同一
- アーティファクト名にブランチ名を含める(複数の`feature/*`ブランチからの実行を区別するため)

**実装の要点**:
- `push` トリガーは持たない(常に開発者が明示的に選んだブランチのみビルドする)
- `concurrency` グループはdevelop用ワークフローと共有

### 3. `cloudbuild/android/cloudbuild.yaml`(release)

**責務**:
- Gradle/npm キャッシュの復元 → `npm ci` → `npx expo prebuild --platform android --clean` → `assembleRelease` → キャッシュ保存 → 成果物アップロード、の一連のステップを定義

**実装の要点**:
- JSバンドルを埋め込む(`assembleDebug`と異なりMetro接続不要で単体起動する)
- 署名はExpoが生成する`android/app/build.gradle`の`buildTypes.release`のデフォルト設定(`signingConfig signingConfigs.debug`)をそのまま利用する。Secret Manager連携・keystore管理は行わない(この既定動作は、実際に`npx expo prebuild`を実行し生成物を確認して検証済み)
- `options.logging: CLOUD_LOGGING_ONLY`(カスタムサービスアカウント指定時の必須設定)
- マシンタイプ・ディスクサイズは姉妹プロジェクトの実績値(`E2_HIGHCPU_8` / 200GB)を踏襲する

### 4. `cloudbuild/android/cloudbuild-dev-client.yaml`(debug)

**責務**:
- `cloudbuild.yaml`とほぼ同一だが、最終ステップが`assembleDebug`(JS非埋め込み、Metro接続前提)になる

**実装の要点**:
- キャッシュバケットはrelease用と共有

### 5. `cloudbuild/android/Dockerfile`

**責務**:
- JDK17 + Android SDK(cmdline-tools, platform-tools, platforms;android-34, build-tools;34.0.0)+ Node.js 24 を含むビルド用コンテナイメージを定義

**実装の要点**:
- 姉妹プロジェクトと同一のベースイメージ・SDKバージョンを踏襲。release/debug両方のビルドで共用する

### 6. `mobile/plugins/withAndroidApplicationIdSuffix.js`(Expo Config Plugin・新規)

**責務**:
- `npx expo prebuild`で生成される`android/app/build.gradle`の`buildTypes`ブロックに、buildTypeごとに異なる`applicationIdSuffix`(`debug`→`.dev`、`release`→`.develop`)を注入する
- あわせて、buildTypeごとに異なるアプリ表示名(`resValue "string", "app_name", ...`)を注入し、ホーム画面のアイコンだけでは見分けが付かない問題を解消する(`debug`→`[Feature] <app名>`、`release`→`[Develop] <app名>`)。ユーザーからの「.dev/.developのアプリでアプリ名が違うか、区別できるようにしてほしい」というフィードバックを受けて追加

**実装の要点**:
- `@expo/config-plugins`の`withAppBuildGradle`を使い、生成後の`build.gradle`のテキストを書き換える
- `signingConfigs { debug { ... } }`ブロックにも同名の`debug`キーが存在するため、単純な文字列検索では誤爆する。中括弧の深さを数えて`buildTypes { ... }`ブロックの範囲を特定し、その中でのみ`debug`/`release`サブブロックを探す実装にすることで、意図しない箇所への誤挿入を防いでいる
- 既に`applicationIdSuffix`/`resValue "string", "app_name"`が挿入済みの場合は何もしない(冪等性)
- アプリ表示名のタグ(`[Feature]` / `[Develop]`)は**先頭**に付与する。Androidのホームランチャーは表示名を一定文字数で省略することが多く、末尾にタグを付けると共通の接頭辞(アプリ名)しか見えず区別できなくなるため
- `android:label="@string/app_name"`(`AndroidManifest.xml`)が参照する`app_name`リソースを、buildType単位の`resValue`で上書きする。これはAndroid Gradle Pluginの標準機能で、variant固有の生成リソースがmainソースセットの同名リソースより優先されるという公式の仕組みを利用している(Secret Manager同様、追加のインフラは不要)
- **検証**: `mobile/`に実際に依存関係をインストールし、`npx expo prebuild --platform android --clean`を実行して生成された`android/app/build.gradle`を確認し、`signingConfigs.debug`を書き換えず`buildTypes.debug`/`buildTypes.release`にのみ意図通り`applicationIdSuffix`と`resValue "string", "app_name", ...`が挿入されることを確認済み(検証後、生成物である`android/`ディレクトリは`.gitignore`対象のため削除済み)。`./gradlew help`による構文検証も試みたが、サンドボックス環境の制約(Android SDK未導入・一部Gradleプラグインリポジトリへのネットワークアクセス不可)により`app/build.gradle`の評価前段階(`settings.gradle.kts`のプラグイン解決)で失敗したため、実際のビルド実行による検証はCloud Build環境で行う
- **ESLint対応**: このファイルは`require()`/`module.exports`を使うCommonJS形式(他のExpo Config Pluginの慣例、姉妹プロジェクトの`plugins/withAndroidGradleTuning.js`も同様)だが、`mobile/eslint.config.js`は元々TypeScript/ESM前提の設定のみで、CommonJS用の例外(`sourceType: 'commonjs'`、`module`/`require`グローバル、`@typescript-eslint/no-require-imports`オフ)を持っていなかった。そのため本ファイル追加後、初めて`mobile/**`を含むコミットをpushした際に`mobile-ci.yml`のlintが失敗した(PR #4、コミット`179e967`)。姉妹プロジェクトの`eslint.config.mjs`にある同種の`plugins/**/*.js`向け例外を`mobile/eslint.config.js`に移植して解決した(コミット`6f2fc7f`)。この対応により`mobile/eslint.config.js`も本タスクの変更対象に追加された

### 7. `docs/operations/deploy-android.md`

**責務**:
- GCP プロジェクト作成〜API有効化〜ビルド用コンテナイメージ登録〜GCSバケット作成〜サービスアカウント権限設定〜GitHub Secrets/Variables設定〜両ワークフローの動作確認、までの一連の構築手順を提供する

**実装の要点**:
- 署名鍵管理(Secret Manager)を行わないため、姉妹プロジェクトの手順書より簡素な構成にする
- 「ビルドの使い分け」表で develop用(release)・feature用(debug)の違い(トリガー・ビルドタイプ・起動方法・applicationId)を一覧化する
- 冒頭で「対象範囲は`develop`・`feature/*`のみ、`main`は対象外」と明記し、`main`のビルド方式(EAS Build想定)は「将来の拡張性」節に最小限の言及のみ残す(混乱防止のため、本文中の手順には一切登場させない)

### 8. `docs/operations/cd-notifications.md`

**責務**:
- Slack Incoming Webhook 作成 → GitHub Secrets(`SLACK_WEBHOOK_URL`)登録 → 動作確認、の手順を提供する

**実装の要点**:
- 対象ワークフローは `android-cloud-build.yml`(develop・release)/ `android-dev-client-build.yml`(feature・debug)の2つ

## データフロー

### developマージ時の自動ビルド

```
1. 開発者が feature/* → develop へのマージ(PR)を実行し、mobile/** に変更がある
2. GitHub Actions が android-cloud-build.yml を起動
3. Workload Identity Federation で GCP へ認証
4. gcloud builds submit --config=cloudbuild/android/cloudbuild.yaml で Cloud Build を非同期起動、BUILD_ID を取得
5. gcloud builds log --stream でログを表示しつつ完了を待機
6. gcloud builds describe で最終ステータスを確認、失敗なら exit 1
7. 成功時: GCS から成果物(APK、applicationId は .develop サフィックス付き)を gsutil cp でダウンロードし、
   Actions アーティファクトへアップロード
8. Slack へ成功/失敗を通知
9. 開発者はAPKをダウンロードしてインストールし、Metro不要でそのまま日常的に稼働確認する
```

### featureブランチでの手動ビルド

```
1. 開発者が Actions タブから android-dev-client-build.yml を workflow_dispatch で実行し、
   「Use workflow from」で対象の feature/* ブランチを指定する
2. gcloud builds submit --config=cloudbuild/android/cloudbuild-dev-client.yaml で Cloud Build を起動
   (以降のステップ4〜8はdevelopマージ時と同一。成果物のapplicationIdは .dev サフィックス付き)
3. 開発者はAPKをダウンロードしてインストール(「OTAインストールの箱」)、
   npm run dev:client でMetroに接続してJS側の変更を都度確認する
```

## エラーハンドリング戦略

- Cloud Build 自体が失敗(`FAILURE`/`TIMEOUT`等)した場合、`gcloud builds describe` の結果を見て明示的に `exit 1` し、GitHub Actions のジョブも失敗として扱う
- Slack 通知ステップは `continue-on-error: true` とし、Webhook 未設定・通信エラーでもジョブ全体の成否には影響させない
- Config Plugin(`withAndroidApplicationIdSuffix.js`)は、想定するブロック構造が見つからない場合(将来のExpo/RNテンプレート更新で`build.gradle`の構造が変わった場合等)に明示的な`Error`をthrowし、`expo prebuild`自体を失敗させる(誤った位置への無言の挿入や、サフィックス未適用のまま静かに成功することを防ぐ)

## テスト戦略

このタスクはインフラ定義(YAML)・Config Plugin・ドキュメントが成果物であり、アプリケーションコードのユニット/統合テストは対象外。代わりに以下で妥当性を検証する:

- **静的検証**: 追加した YAML ファイル(`cloudbuild.yaml` / `cloudbuild-dev-client.yaml` / `.github/workflows/android-*.yml`)が構文的に妥当であることを `python3 -c "import yaml; yaml.safe_load(...)"` 等で確認する
- **Config Pluginの実動作検証**: `mobile/`に依存関係をインストールした上で実際に`npx expo prebuild --platform android --clean`を実行し、生成された`android/app/build.gradle`の`buildTypes.debug`/`buildTypes.release`に意図通り`applicationIdSuffix`が挿入され、`signingConfigs.debug`が誤って書き換えられていないことを目視確認する
- **既存 CI への非干渉確認**: `backend-ci.yml` / `mobile-ci.yml` に差分がないことを `git diff` で確認する
- **手動レビュー**: ドキュメント内に`main`向けの手順やEAS Build関連の手順が誤って混入していないか目視確認する

## 依存ライブラリ

新規のnpm依存追加はなし(`@expo/config-plugins`は`expo`パッケージの依存として既に`mobile/`に存在する)。GitHub Actions側もマーケットプレイスアクションのみ利用(`google-github-actions/auth@v2`, `google-github-actions/setup-gcloud@v2`, `actions/upload-artifact@v4`)。

## ディレクトリ構造

```
RepeatingRecoder/
├── .github/workflows/
│   ├── backend-ci.yml                  # 既存・変更なし
│   ├── mobile-ci.yml                   # 既存・変更なし
│   ├── android-cloud-build.yml         # 新規: develop用(自動)・release ビルド
│   └── android-dev-client-build.yml    # 新規: feature用(手動)・debug ビルド
├── cloudbuild/android/
│   ├── Dockerfile                      # 新規: ビルド用コンテナイメージ定義(共用)
│   ├── cloudbuild.yaml                 # 新規: releaseビルド定義(debug鍵流用)
│   └── cloudbuild-dev-client.yaml      # 新規: debugビルド定義
├── mobile/
│   ├── app.json                        # 変更: plugins に withAndroidApplicationIdSuffix を追加
│   ├── eslint.config.js                # 変更: plugins/**/*.js 向けCommonJS例外を追加
│   └── plugins/
│       └── withAndroidApplicationIdSuffix.js  # 新規: Config Plugin
└── docs/operations/
    ├── deploy-android.md               # 新規: Cloud Build セットアップ手順書
    └── cd-notifications.md             # 新規: Slack通知セットアップ手順書
```

## 実装の順序

1. `mobile/plugins/withAndroidApplicationIdSuffix.js` 作成、`mobile/app.json`に登録
2. `mobile/`に依存関係をインストールし、`npx expo prebuild --platform android --clean`で実動作を検証(検証後、生成物は削除)
3. `cloudbuild/android/Dockerfile` 作成(変更なし、既存ファイルを踏襲)
4. `cloudbuild/android/cloudbuild.yaml`(release)・`cloudbuild-dev-client.yaml`(debug)を作成
5. `.github/workflows/android-cloud-build.yml`(develop自動)・`android-dev-client-build.yml`(feature手動)を作成
6. `docs/operations/deploy-android.md` 作成(2ビルドの使い分け・applicationIdSuffixの説明を含む)
7. `docs/operations/cd-notifications.md` 作成
8. YAML構文検証・既存CIへの非干渉確認
9. (PR作成後)`mobile-ci.yml`のlint失敗を受け、`mobile/eslint.config.js`に`plugins/**/*.js`向けCommonJS例外を追加。ローカルで`npm run lint` / `typecheck` / `test:coverage`を実行して確認後push

## セキュリティ考慮事項

- **鍵ファイルレス認証**: Workload Identity Federation を使用し、長期有効な JSON 鍵ファイルを GitHub Secrets に保存しない
- **debug鍵での署名は内部テスト専用**: develop用(release)・feature用(debug)いずれもdebug鍵で署名され、Play Storeには提出できない。この非互換性により、内部テスト用ビルドを誤ってストアに提出してしまうリスクが構造的に防がれる
- **サービスアカウントの最小権限**: ビルド実行用(`cloud-build-android`)と GitHub Actions 呼び出し用(`gha-android-builder`)を分離し、それぞれ必要最小限のロールのみ付与する
- **applicationIdSuffixによるアプリの分離**: develop用・feature用は異なるapplicationIdを持つため、互いを誤って上書きインストールすることがない
- **Slack Webhook URL の秘匿**: GitHub Secrets(`SLACK_WEBHOOK_URL`)にのみ保存し、コードやドキュメントにハードコードしない

## パフォーマンス考慮事項

- Gradle/npm キャッシュを GCS 経由で永続化し、develop用・feature用ビルド間で共有して2回目以降のビルド時間を短縮する

## 将来の拡張性

- **`main`ブランチ(本番リリース)のビルド・デプロイ方式**: EAS Build を用いた本番ビルド、および将来の Google Play / Play Store への自動デプロイは、`main` ブランチ作成・ビルド方式確定のタイミングで別途設計・実装する(本タスクのスコープ外)。その際、applicationIdはサフィックス無しの本番用IDを想定する
- **実署名鍵が必要になった場合**: ストア提出等で実署名鍵によるビルドが必要になった際は、姉妹プロジェクトの `cloudbuild.yaml`(Secret Manager経由の署名)を参考に、本プロジェクト向けの署名付きビルド設定を別途追加する
- **バックエンド Cloud Run デプロイ**: P2(AI発音変換)でバックエンドを新設する際、姉妹プロジェクトの `deploy-cloud-run.md` を参考に別ワークフローを追加する
