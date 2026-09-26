import { describe, it, expect } from 'vitest';
import {
  computeViewport,
  formatFrequencyTick,
  frequencyTicks,
  frequencyToY,
  splitIntoTiles,
  timeToX,
  xToTime,
} from './spectrogramGeometry';

const LOG = {
  frequencyScale: 'log' as const,
  minFrequencyHz: 100,
  maxFrequencyHz: 8000,
};
const LINEAR = {
  frequencyScale: 'linear' as const,
  minFrequencyHz: 0,
  maxFrequencyHz: 5000,
};

describe('splitIntoTiles', () => {
  it('正常系: 1024列ごとに分割し、最後のタイルは残りの列数になる', () => {
    expect(splitIntoTiles(2500)).toEqual([
      { startFrame: 0, frameCount: 1024 },
      { startFrame: 1024, frameCount: 1024 },
      { startFrame: 2048, frameCount: 452 },
    ]);
  });

  it('境界値: 列数0なら空、タイル幅ちょうどなら1枚', () => {
    expect(splitIntoTiles(0)).toEqual([]);
    expect(splitIntoTiles(10, 10)).toEqual([{ startFrame: 0, frameCount: 10 }]);
  });
});

describe('computeViewport', () => {
  it('正常系: 再生位置を表示窓の左から1/3に置いて追従する', () => {
    // Given: 60秒の音声の30秒地点、表示窓3秒
    const viewport = computeViewport(30_000, 60_000, 3_000);

    // Then: 29秒〜32秒
    expect(viewport).toEqual({ startMs: 29_000, lengthMs: 3_000 });
  });

  it('境界値: 先頭・末尾付近では表示窓を端で止める', () => {
    expect(computeViewport(500, 60_000, 3_000).startMs).toBe(0);
    expect(computeViewport(59_900, 60_000, 3_000).startMs).toBe(57_000);
  });

  it('正常系: 表示窓が null(全体)または音声より長い場合は音声全体を表示', () => {
    expect(computeViewport(10_000, 60_000, null)).toEqual({
      startMs: 0,
      lengthMs: 60_000,
    });
    expect(computeViewport(1_000, 2_000, 3_000)).toEqual({
      startMs: 0,
      lengthMs: 2_000,
    });
  });

  it('境界値: 音声の長さが0の場合もゼロ除算しない', () => {
    expect(computeViewport(0, 0, 3_000).lengthMs).toBeGreaterThan(0);
  });
});

describe('timeToX / xToTime', () => {
  const viewport = { startMs: 1_000, lengthMs: 2_000 };

  it('正常系: 時刻とx座標を相互に変換する', () => {
    expect(timeToX(2_000, viewport, 300)).toBe(150);
    expect(xToTime(150, viewport, 300)).toBe(2_000);
  });

  it('境界値: 表示窓の外のx座標は表示窓内に収め、幅0なら開始時刻', () => {
    expect(xToTime(-10, viewport, 300)).toBe(1_000);
    expect(xToTime(999, viewport, 300)).toBe(3_000);
    expect(xToTime(10, viewport, 0)).toBe(1_000);
  });
});

describe('frequencyToY', () => {
  it('正常系(対数軸): 上限は上端、下限は下端、幾何平均は中央', () => {
    expect(frequencyToY(8000, LOG, 128)).toBeCloseTo(0);
    expect(frequencyToY(100, LOG, 128)).toBeCloseTo(128);
    expect(frequencyToY(Math.sqrt(100 * 8000), LOG, 128)).toBeCloseTo(64);
  });

  it('正常系(線形軸): 2500Hz は中央', () => {
    expect(frequencyToY(2500, LINEAR, 100)).toBeCloseTo(50);
  });

  it('境界値: 範囲外の周波数は上端・下端に収める', () => {
    expect(frequencyToY(20_000, LOG, 128)).toBe(0);
    expect(frequencyToY(10, LOG, 128)).toBe(128);
  });
});

describe('frequencyTicks / formatFrequencyTick', () => {
  it('正常系: 対数軸は 250〜8k、線形軸は上限までの 1k 刻み', () => {
    expect(frequencyTicks(LOG)).toEqual([250, 500, 1000, 2000, 4000, 8000]);
    expect(frequencyTicks(LINEAR)).toEqual([1000, 2000, 3000, 4000, 5000]);
  });

  it('正常系: 1000Hz 以上は k 表記', () => {
    expect(formatFrequencyTick(500)).toBe('500');
    expect(formatFrequencyTick(2000)).toBe('2k');
  });
});
