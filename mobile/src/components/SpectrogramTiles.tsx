import { memo } from 'react';
import {
  AlphaType,
  ColorType,
  Image,
  Skia,
  type SkImage,
} from '@shopify/react-native-skia';
import type { SpectrogramData } from '../types/AudioAnalysis';
import { spectrogramTileToRgba } from '../services/spectrogramColormap';
import {
  splitIntoTiles,
  timeToX,
  type Viewport,
} from '../services/spectrogramGeometry';

export interface Tile {
  startFrame: number;
  frameCount: number;
  image: SkImage;
}

/**
 * スペクトログラムをタイル(1024列ごと)の Skia 画像に変換する。
 * GPUのテクスチャ上限を超えないよう分割する(`functional-design.md`参照)。
 */
export function buildTiles(spectrogram: SpectrogramData): Tile[] {
  const { values, freqBins, timeFrames } = spectrogram;
  return splitIntoTiles(timeFrames).flatMap(({ startFrame, frameCount }) => {
    const rgba = spectrogramTileToRgba(
      values,
      freqBins,
      timeFrames,
      startFrame,
      frameCount
    );
    const image = Skia.Image.MakeImage(
      {
        width: frameCount,
        height: freqBins,
        colorType: ColorType.RGBA_8888,
        alphaType: AlphaType.Opaque,
      },
      Skia.Data.fromBytes(rgba),
      frameCount * 4
    );
    return image ? [{ startFrame, frameCount, image }] : [];
  });
}

/**
 * 表示窓に入るタイルのみを描画する。再生位置の更新(100ms間隔)では
 * 画像を作り直さず、描画位置だけを変える。
 */
export const SpectrogramTiles = memo(function SpectrogramTiles({
  tiles,
  frameDurationMs,
  viewport,
  width,
  height,
}: {
  tiles: Tile[];
  frameDurationMs: number;
  viewport: Viewport;
  width: number;
  height: number;
}) {
  return (
    <>
      {tiles.map((tile) => {
        const x = timeToX(tile.startFrame * frameDurationMs, viewport, width);
        const tileWidth =
          (tile.frameCount * frameDurationMs * width) / viewport.lengthMs;
        if (x + tileWidth < 0 || x > width) return null;
        return (
          <Image
            key={tile.startFrame}
            image={tile.image}
            x={x}
            y={0}
            width={tileWidth}
            height={height}
            fit="fill"
          />
        );
      })}
    </>
  );
});
