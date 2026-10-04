import type { SpectrogramData } from '../types/AudioAnalysis';

/** GPUテクスチャの上限(機種により4096px程度)を超えないためのタイル幅(列)。 */
export const TILE_COLUMNS = 1024;

/** 追従スクロール中、再生位置バーを表示窓の左からこの割合の位置に置く。 */
export const PLAYHEAD_ANCHOR_RATIO = 1 / 3;

export interface TileRange {
  startFrame: number;
  frameCount: number;
}

/** 列を TILE_COLUMNS ごとのタイルに分割する。 */
export function splitIntoTiles(
  timeFrames: number,
  tileColumns: number = TILE_COLUMNS
): TileRange[] {
  const tiles: TileRange[] = [];
  for (let start = 0; start < timeFrames; start += tileColumns) {
    tiles.push({
      startFrame: start,
      frameCount: Math.min(tileColumns, timeFrames - start),
    });
  }
  return tiles;
}

export interface Viewport {
  startMs: number;
  /** 表示窓の長さ(ミリ秒)。 */
  lengthMs: number;
}

/**
 * 表示窓を計算する。
 *
 * 再生位置バーを表示窓の左から1/3に固定して追従し、音声の先頭・末尾付近
 * では表示窓を端で止める(`functional-design.md`「端末側の描画」参照)。
 *
 * @param windowMs 表示窓の長さ。null は音声全体
 */
export function computeViewport(
  positionMs: number,
  durationMs: number,
  windowMs: number | null
): Viewport {
  if (durationMs <= 0) return { startMs: 0, lengthMs: 1 };
  if (windowMs === null || windowMs >= durationMs) {
    return { startMs: 0, lengthMs: durationMs };
  }
  const desiredStart = positionMs - windowMs * PLAYHEAD_ANCHOR_RATIO;
  const startMs = Math.min(Math.max(desiredStart, 0), durationMs - windowMs);
  return { startMs, lengthMs: windowMs };
}

/** 時刻を表示窓内のx座標に変換する(表示窓外は範囲外の値を返す)。 */
export function timeToX(timeMs: number, viewport: Viewport, width: number) {
  return ((timeMs - viewport.startMs) / viewport.lengthMs) * width;
}

/** 表示窓内のx座標を時刻に変換する(表示窓内に収める)。 */
export function xToTime(x: number, viewport: Viewport, width: number) {
  if (width <= 0) return viewport.startMs;
  const ratio = Math.min(Math.max(x / width, 0), 1);
  return viewport.startMs + ratio * viewport.lengthMs;
}

/** 周波数を縦位置に変換する(0 = 上端 = 最高周波数)。範囲外は範囲内に収める。 */
export function frequencyToY(
  frequencyHz: number,
  spectrogram: Pick<
    SpectrogramData,
    'frequencyScale' | 'minFrequencyHz' | 'maxFrequencyHz'
  >,
  height: number
): number {
  const { minFrequencyHz, maxFrequencyHz } = spectrogram;
  let fraction: number;
  if (spectrogram.frequencyScale === 'log') {
    fraction =
      Math.log(frequencyHz / minFrequencyHz) /
      Math.log(maxFrequencyHz / minFrequencyHz);
  } else {
    fraction =
      (frequencyHz - minFrequencyHz) / (maxFrequencyHz - minFrequencyHz);
  }
  return (1 - Math.min(Math.max(fraction, 0), 1)) * height;
}

/** 周波数目盛り(`functional-design.md`「表示エリアを狭めないためのルール」参照)。 */
export function frequencyTicks(
  spectrogram: Pick<SpectrogramData, 'frequencyScale' | 'maxFrequencyHz'>
): number[] {
  const candidates =
    spectrogram.frequencyScale === 'log'
      ? [250, 500, 1000, 2000, 4000, 8000]
      : [1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000];
  return candidates.filter((hz) => hz <= spectrogram.maxFrequencyHz);
}

/** 周波数目盛りの表記(例: 500, 1k, 2k)。 */
export function formatFrequencyTick(frequencyHz: number): string {
  return frequencyHz >= 1000 ? `${frequencyHz / 1000}k` : `${frequencyHz}`;
}
