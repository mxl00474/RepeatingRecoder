import { describe, it, expect } from 'vitest';
import { spectrogramTileToRgba, TURBO_LUT } from './spectrogramColormap';

describe('TURBO_LUT', () => {
  it('正常系: 弱い値は濃紺、強い値は赤系(参考画像の虹色系と同じ向き)', () => {
    // Given/When: 最小値・最大値の色
    const low = Array.from(TURBO_LUT.slice(0, 3));
    const high = Array.from(TURBO_LUT.slice(255 * 3, 255 * 3 + 3));

    // Then: 最小値は暗い青紫、最大値は赤が支配的
    expect(low[2]).toBeGreaterThan(low[1]);
    expect(low[0] + low[1] + low[2]).toBeLessThan(200);
    expect(high[0]).toBeGreaterThan(high[1]);
    expect(high[0]).toBeGreaterThan(high[2]);
  });

  it('正常系: 256段階×RGBで、各値が0〜255に収まる', () => {
    expect(TURBO_LUT).toHaveLength(768);
    expect(Math.min(...TURBO_LUT)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...TURBO_LUT)).toBeLessThanOrEqual(255);
  });
});

describe('spectrogramTileToRgba', () => {
  it('正常系: 指定した列範囲を行優先の不透明RGBAに変換する', () => {
    // Given: 2行×4列(行優先)の値
    const values = new Uint8Array([0, 10, 20, 30, 255, 245, 235, 225]);

    // When: 列1〜2(2列分)をタイルとして変換
    const rgba = spectrogramTileToRgba(values, 2, 4, 1, 2);

    // Then: 2列×2行×4チャンネル、各画素が LUT の色・不透明
    expect(rgba).toHaveLength(16);
    const pixel = (row: number, col: number) =>
      Array.from(rgba.slice((row * 2 + col) * 4, (row * 2 + col) * 4 + 4));
    const lut = (value: number) => [
      ...Array.from(TURBO_LUT.slice(value * 3, value * 3 + 3)),
      255,
    ];
    expect(pixel(0, 0)).toEqual(lut(10));
    expect(pixel(0, 1)).toEqual(lut(20));
    expect(pixel(1, 0)).toEqual(lut(245));
    expect(pixel(1, 1)).toEqual(lut(235));
  });
});
