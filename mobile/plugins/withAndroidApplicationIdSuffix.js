const { withAppBuildGradle } = require('@expo/config-plugins');

// Cloud Build由来のテスト用ビルド(develop=releaseビルドタイプ、feature=debugビルドタイプ)を
// 同一端末に別アプリとして共存インストールできるよう、buildTypeごとに異なる
// applicationIdSuffixを付与する。あわせて、ホーム画面のアイコンだけでは見分けが付かないため、
// buildTypeごとに異なるアプリ表示名(resValue "app_name")も付与する。
// `npx expo prebuild --clean` のたびに android/app/build.gradle が再生成されるため、
// 手動編集ではなくconfig plugin経由で設定する。
// 詳細: docs/operations/deploy-android.md
const BUILD_TYPE_OVERRIDES = {
  debug: {
    applicationIdSuffix: '.dev',
    appNamePrefix: '[Feature]',
  },
  release: {
    applicationIdSuffix: '.develop',
    appNamePrefix: '[Develop]',
  },
};

// Groovyのダブルクォート文字列として安全に埋め込めるようエスケープする。
function escapeGroovyString(value) {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\$/g, '\\$');
}

// contents内で `${blockName} {` を探し、対応する閉じ括弧までの範囲を返す。
// ネストした中括弧を数えることで、buildTypes直下の debug/release ブロックのみを対象にし、
// signingConfigs.debug のような同名ブロックを誤って書き換えないようにする。
function findBlock(contents, blockName, fromIndex = 0) {
  const headerPattern = new RegExp(`\\b${blockName}\\s*\\{`);
  const headerMatch = contents.slice(fromIndex).match(headerPattern);
  if (!headerMatch) {
    return null;
  }
  const headerStart = fromIndex + headerMatch.index;
  const bodyStart = headerStart + headerMatch[0].length;
  let depth = 1;
  let i = bodyStart;
  for (; i < contents.length && depth > 0; i++) {
    if (contents[i] === '{') depth++;
    else if (contents[i] === '}') depth--;
  }
  if (depth !== 0) {
    return null;
  }
  return { bodyStart, bodyEnd: i - 1 };
}

function insertOverrides(buildTypesBody, buildType, { applicationIdSuffix, appNamePrefix }, appName) {
  const block = findBlock(buildTypesBody, buildType);
  if (!block) {
    throw new Error(
      `withAndroidApplicationIdSuffix: could not find "${buildType} { ... }" inside the buildTypes block of android/app/build.gradle`
    );
  }
  const existingBody = buildTypesBody.slice(block.bodyStart, block.bodyEnd);
  if (existingBody.includes('applicationIdSuffix') || existingBody.includes('resValue "string", "app_name"')) {
    return buildTypesBody; // 既に設定済み(再実行時の重複挿入を防ぐ)
  }
  const variantAppName = escapeGroovyString(`${appNamePrefix} ${appName}`);
  const linesToInsert =
    `\n            applicationIdSuffix "${applicationIdSuffix}"` +
    `\n            resValue "string", "app_name", "${variantAppName}"`;
  return (
    buildTypesBody.slice(0, block.bodyStart) +
    linesToInsert +
    buildTypesBody.slice(block.bodyStart)
  );
}

module.exports = function withAndroidApplicationIdSuffix(config) {
  return withAppBuildGradle(config, (config) => {
    const contents = config.modResults.contents;
    const buildTypesBlock = findBlock(contents, 'buildTypes');
    if (!buildTypesBlock) {
      throw new Error(
        'withAndroidApplicationIdSuffix: could not find "buildTypes { ... }" block in android/app/build.gradle'
      );
    }

    const appName = config.name || 'App';
    let body = contents.slice(buildTypesBlock.bodyStart, buildTypesBlock.bodyEnd);
    for (const [buildType, overrides] of Object.entries(BUILD_TYPE_OVERRIDES)) {
      body = insertOverrides(body, buildType, overrides, appName);
    }

    config.modResults.contents =
      contents.slice(0, buildTypesBlock.bodyStart) +
      body +
      contents.slice(buildTypesBlock.bodyEnd);
    return config;
  });
};
