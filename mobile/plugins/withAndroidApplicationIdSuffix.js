const { withAppBuildGradle } = require('@expo/config-plugins');

// Cloud Build由来のテスト用ビルド(develop=releaseビルドタイプ、feature=debugビルドタイプ)を
// 同一端末に別アプリとして共存インストールできるよう、buildTypeごとに異なる
// applicationIdSuffixを付与する。`npx expo prebuild --clean` のたびに
// android/app/build.gradle が再生成されるため、手動編集ではなくconfig plugin経由で設定する。
// 詳細: docs/operations/deploy-android.md
const APPLICATION_ID_SUFFIXES = {
  debug: '.dev',
  release: '.develop',
};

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

function insertSuffix(buildTypesBody, buildType, suffix) {
  const block = findBlock(buildTypesBody, buildType);
  if (!block) {
    throw new Error(
      `withAndroidApplicationIdSuffix: could not find "${buildType} { ... }" inside the buildTypes block of android/app/build.gradle`
    );
  }
  const existingBody = buildTypesBody.slice(block.bodyStart, block.bodyEnd);
  if (existingBody.includes('applicationIdSuffix')) {
    return buildTypesBody; // 既に設定済み(再実行時の重複挿入を防ぐ)
  }
  return (
    buildTypesBody.slice(0, block.bodyStart) +
    `\n            applicationIdSuffix "${suffix}"` +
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

    let body = contents.slice(buildTypesBlock.bodyStart, buildTypesBlock.bodyEnd);
    for (const [buildType, suffix] of Object.entries(APPLICATION_ID_SUFFIXES)) {
      body = insertSuffix(body, buildType, suffix);
    }

    config.modResults.contents =
      contents.slice(0, buildTypesBlock.bodyStart) +
      body +
      contents.slice(buildTypesBlock.bodyEnd);
    return config;
  });
};
