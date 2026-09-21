const { withGradleProperties } = require('@expo/config-plugins');

// New Architecture(Fabric)有効時、複数モジュール(app / expo-modules-core 等)の
// CMakeネイティブビルドがGradleのデフォルト並列実行(org.gradle.parallel=true)によって
// 同時実行されるタイミングでハングする事象が姉妹プロジェクトで報告されている。
// Cloud Build上のdevelop/featureビルドでこれに起因すると見られるINTERNAL_ERRORが
// 発生したため、org.gradle.parallelを明示的に無効化する。
// `npx expo prebuild --clean` のたびに android/gradle.properties が再生成されるため、
// 手動編集ではなくconfig plugin経由で設定する。
// 詳細: docs/operations/deploy-android.md
module.exports = function withGradleParallelDisabled(config) {
  return withGradleProperties(config, (config) => {
    config.modResults = config.modResults.filter(
      (item) => !(item.type === 'property' && item.key === 'org.gradle.parallel')
    );
    config.modResults.push({
      type: 'property',
      key: 'org.gradle.parallel',
      value: 'false',
    });
    return config;
  });
};
