import * as React from 'react';
import { vi } from 'vitest';

type AnyProps = Record<string, unknown> & { children?: React.ReactNode };

// Vitestのテスト実行環境(esbuild)は react-native 本体が出荷するFlow構文を
// パースできないため、テスト時だけ react-native をこの軽量モックに差し替える
// (vitest.config.ts の resolve.alias 参照)。ホスト要素として文字列タグを
// 返すのみで、react-test-renderer での描画・props検証には十分なため。
function makeHostComponent(name: string) {
  const Component = React.forwardRef<unknown, AnyProps>((props, ref) =>
    React.createElement(
      name,
      { ...props, ref },
      props.children as React.ReactNode
    )
  );
  Component.displayName = name;
  return Component;
}

export const View = makeHostComponent('View');
export const Text = makeHostComponent('Text');
export const TouchableOpacity = makeHostComponent('TouchableOpacity');
export const Pressable = makeHostComponent('Pressable');
export const ScrollView = makeHostComponent('ScrollView');
export const ActivityIndicator = makeHostComponent('ActivityIndicator');

export const StyleSheet = {
  create: <T extends Record<string, unknown>>(styles: T): T => styles,
  flatten: (style: unknown) => style,
  absoluteFill: {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
};

export const PixelRatio = {
  get: () => 1,
};

export const Dimensions = {
  get: (_dim: 'window' | 'screen') => ({
    width: 400,
    height: 800,
    scale: 1,
    fontScale: 1,
  }),
};

export const Alert = {
  alert: vi.fn(),
};

export const Linking = {
  openSettings: vi.fn(async () => {}),
  openURL: vi.fn(async (_url: string) => {}),
};

export const Platform = {
  OS: 'ios' as const,
  select: <T>(spec: { ios?: T; android?: T; default?: T }): T | undefined =>
    spec.ios ?? spec.default,
};

export const StatusBar = {
  currentHeight: 0,
};

export function useWindowDimensions() {
  return { width: 400, height: 800, scale: 1, fontScale: 1 };
}

export type GestureResponderEvent = {
  nativeEvent: { locationX: number; locationY: number };
};
