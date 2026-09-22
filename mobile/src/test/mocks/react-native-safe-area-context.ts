import * as React from 'react';

// Vitestのテスト実行環境ではネイティブのセーフエリア計測ができないため、
// 常に0の余白を返す軽量モックに差し替える(vitest.config.ts の
// resolve.alias 参照。react-native/react-native-svgのモックと同様の方針)。
export function SafeAreaProvider({
  children,
}: {
  children?: React.ReactNode;
}) {
  return children as React.ReactElement;
}

export function useSafeAreaInsets() {
  return { top: 0, right: 0, bottom: 0, left: 0 };
}
