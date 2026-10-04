import { describe, it, expect } from 'vitest';
import {
  formantToPath,
  formantsAt,
  formatFormantLabel,
  layoutReadoutLabels,
  type FrequencyAxis,
} from './formantPath';
import type { FormantTrack } from '../types/AudioAnalysis';

/** 0〜1000Hz の線形軸(高さ100なら 1Hz = 0.1px)。 */
const LINEAR: FrequencyAxis = {
  frequencyScale: 'linear',
  minFrequencyHz: 0,
  maxFrequencyHz: 1000,
};

function track(
  f1: (number | null)[],
  overrides: Partial<FormantTrack> = {}
): FormantTrack {
  return {
    timeStepMs: 10,
    startMs: 0,
    f1,
    f2: f1.map(() => null),
    f3: f1.map(() => null),
    ...overrides,
  };
}

/** 0〜100ms を幅100pxに表示する(1ms = 1px)。 */
const VIEWPORT = { startMs: 0, lengthMs: 100 };

describe('formantPath', () => {
  describe('formantToPath', () => {
    it('正常系: 連続した値を1本の折れ線にする', () => {
      // Given: 0/10/20ms に 500/600/700Hz
      const t = track([500, 600, 700]);

      // When: 実行
      const path = formantToPath(t, t.f1, LINEAR, VIEWPORT, 100, 100);

      // Then: x=時刻、y=上端からの位置(1000Hzが0)
      expect(path).toBe('M0 50 L10 40 L20 30');
    });

    it('正常系: null の区間で線を途切れさせる', () => {
      const t = track([500, 600, null, 700, 800]);

      const path = formantToPath(t, t.f1, LINEAR, VIEWPORT, 100, 100);

      expect(path).toBe('M0 50 L10 40 M30 30 L40 20');
    });

    it('境界値: 前後を null に挟まれた1点だけの区間は描画しない', () => {
      const t = track([500, null, 600, null, 700, 800]);

      const path = formantToPath(t, t.f1, LINEAR, VIEWPORT, 100, 100);

      expect(path).toBe('M40 30 L50 20');
    });

    it('正常系: 表示窓の外のフレームは、端をまたぐ1フレームを除いて描かない', () => {
      // Given: 0〜190ms の20フレーム、表示窓は 45〜75ms
      const t = track(Array.from({ length: 20 }, () => 500));

      // When: 実行
      const path = formantToPath(
        t,
        t.f1,
        LINEAR,
        { startMs: 45, lengthMs: 30 },
        30,
        100
      );

      // Then: 40ms(窓の左外)〜80ms(窓の右外)の5点
      expect(path).toBe('M-5 50 L5 50 L15 50 L25 50 L35 50');
    });

    it('正常系: 表示幅より点が多い場合は間引く', () => {
      // Given: 1000フレーム(10秒)を幅100pxに表示
      const t = track(Array.from({ length: 1000 }, () => 500));

      // When: 実行
      const path = formantToPath(
        t,
        t.f1,
        LINEAR,
        { startMs: 0, lengthMs: 10_000 },
        100,
        100
      );

      // Then: 100点程度に間引かれる
      const points = path.split(' ').filter((c) => /^[ML]/.test(c));
      expect(points.length).toBeLessThanOrEqual(101);
      expect(points.length).toBeGreaterThan(90);
    });

    it('正常系: startMs のずれを x 座標に反映する', () => {
      const t = track([500, 500], { startMs: 25 });

      expect(formantToPath(t, t.f1, LINEAR, VIEWPORT, 100, 100)).toBe(
        'M25 50 L35 50'
      );
    });

    it('境界値: 値がない・表示エリアの大きさが0・表示窓が範囲外なら空文字列', () => {
      const t = track([500, 600]);
      expect(formantToPath(t, [], LINEAR, VIEWPORT, 100, 100)).toBe('');
      expect(formantToPath(t, t.f1, LINEAR, VIEWPORT, 0, 100)).toBe('');
      expect(formantToPath(t, t.f1, LINEAR, VIEWPORT, 100, 0)).toBe('');
      expect(
        formantToPath(
          t,
          t.f1,
          LINEAR,
          { startMs: 5000, lengthMs: 100 },
          100,
          100
        )
      ).toBe('');
      expect(formantToPath(t, [null, 0], LINEAR, VIEWPORT, 100, 100)).toBe('');
    });

    it('正常系: 対数軸では frequencyToY と同じ縦位置に描く', () => {
      // Given: 100Hz〜8kHz の対数軸で、最下端(100Hz)と最上端(8kHz)
      const t = track([100, 8000]);
      const log: FrequencyAxis = {
        frequencyScale: 'log',
        minFrequencyHz: 100,
        maxFrequencyHz: 8000,
      };

      expect(formantToPath(t, t.f1, log, VIEWPORT, 100, 100)).toBe(
        'M0 100 L10 0'
      );
    });
  });

  describe('formantsAt', () => {
    const t: FormantTrack = {
      timeStepMs: 10,
      startMs: 5,
      f1: [500, 510, null],
      f2: [1500, 1510, null],
      f3: [2500, 2510, null],
    };

    it('正常系: 再生位置に最も近いフレームの値を返す', () => {
      expect(formantsAt(t, 16)).toEqual({ f1: 510, f2: 1510, f3: 2510 });
    });

    it('正常系: 無声区間は null', () => {
      expect(formantsAt(t, 25)).toEqual({ f1: null, f2: null, f3: null });
    });

    it('境界値: 時系列の範囲外は null', () => {
      expect(formantsAt(t, -100)).toEqual({ f1: null, f2: null, f3: null });
      expect(formantsAt(t, 1000)).toEqual({ f1: null, f2: null, f3: null });
    });
  });

  describe('layoutReadoutLabels', () => {
    it('正常系: 各ラベルを線の高さ(中心)に置く', () => {
      // Given: 高さ100、ラベルの高さ10
      const labels = layoutReadoutLabels(
        { f1: 200, f2: 500, f3: 800 },
        LINEAR,
        100,
        10
      );

      // Then: 上から F3(y=20)、F2(y=50)、F1(y=80)
      expect(labels.map((l) => [l.key, l.hz])).toEqual([
        ['f3', 800],
        ['f2', 500],
        ['f1', 200],
      ]);
      expect(labels[0].top).toBeCloseTo(15);
      expect(labels[1].top).toBeCloseTo(45);
      expect(labels[2].top).toBeCloseTo(75);
    });

    it('正常系: 近接して重なるラベルは押し広げる', () => {
      const labels = layoutReadoutLabels(
        { f1: 500, f2: 510, f3: null },
        LINEAR,
        100,
        10
      );

      expect(labels.map((l) => l.key)).toEqual(['f2', 'f1']);
      expect(labels[1].top - labels[0].top).toBeGreaterThanOrEqual(10);
    });

    it('境界値: 上下端からはみ出さない', () => {
      const labels = layoutReadoutLabels(
        { f1: 0, f2: 5, f3: 1000 },
        LINEAR,
        100,
        10
      );

      expect(labels[0]).toMatchObject({ key: 'f3', top: 0 });
      expect(labels[2].top).toBe(90);
      expect(labels[1].top).toBe(80);
    });

    it('正常系: null の値はラベルを作らない', () => {
      expect(
        layoutReadoutLabels({ f1: null, f2: null, f3: null }, LINEAR, 100, 10)
      ).toEqual([]);
    });
  });

  describe('formatFormantLabel', () => {
    it('正常系: 「F2 1850Hz」の形式', () => {
      expect(formatFormantLabel('f2', 1850.4)).toBe('F2 1850Hz');
    });
  });
});
