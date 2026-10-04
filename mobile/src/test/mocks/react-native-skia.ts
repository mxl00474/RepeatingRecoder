import * as React from 'react';
import { vi } from 'vitest';

type AnyProps = Record<string, unknown> & { children?: React.ReactNode };

// @shopify/react-native-skia はネイティブ(JSI)実装を必要とし、Vitest の
// 実行環境では読み込めないため、テスト時だけこの軽量モックに差し替える
// (vitest.config.ts の resolve.alias 参照。react-native-svg のモックと同じ方式)。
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

export const Canvas = makeHostComponent('Canvas');
export const Image = makeHostComponent('SkiaImage');
export const Line = makeHostComponent('SkiaLine');
export const Rect = makeHostComponent('SkiaRect');
export const Group = makeHostComponent('Group');
export const Path = makeHostComponent('SkiaPath');

export enum AlphaType {
  Unknown = 0,
  Opaque = 1,
  Premul = 2,
  Unpremul = 3,
}

export enum ColorType {
  Unknown = 0,
  Alpha_8 = 1,
  RGB_565 = 2,
  ARGB_4444 = 3,
  RGBA_8888 = 4,
}

export const vec = (x: number, y: number) => ({ x, y });

export const Skia = {
  Data: {
    fromBytes: vi.fn((bytes: Uint8Array) => ({ bytes })),
  },
  Image: {
    MakeImage: vi.fn(
      (
        info: { width: number; height: number },
        data: unknown,
        rowBytes: number
      ) => ({
        info,
        data,
        rowBytes,
        width: () => info.width,
        height: () => info.height,
      })
    ),
  },
};
