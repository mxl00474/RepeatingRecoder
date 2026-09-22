import { describe, it, expect } from 'vitest';
import { meteringToAmplitude } from './meteringAmplitude';

describe('meteringToAmplitude', () => {
  it('正常系: 0dBは最大振幅1.0になる', () => {
    // Given/When: 実行
    const amplitude = meteringToAmplitude(0);

    // Then: 検証
    expect(amplitude).toBeCloseTo(1.0, 5);
  });

  it('正常系: -20dBは振幅0.1になる', () => {
    // Given/When: 実行
    const amplitude = meteringToAmplitude(-20);

    // Then: 検証
    expect(amplitude).toBeCloseTo(0.1, 5);
  });

  it('境界値: 非常に小さい(無音に近い)dB値は振幅0に近くなる', () => {
    // Given/When: 実行
    const amplitude = meteringToAmplitude(-160);

    // Then: 検証
    expect(amplitude).toBeGreaterThanOrEqual(0);
    expect(amplitude).toBeCloseTo(0, 5);
  });

  it('境界値: -Infinityは振幅0になる', () => {
    // Given/When: 実行
    const amplitude = meteringToAmplitude(-Infinity);

    // Then: 検証
    expect(amplitude).toBe(0);
  });

  it('境界値: NaNは振幅0になる', () => {
    // Given/When: 実行
    const amplitude = meteringToAmplitude(NaN);

    // Then: 検証
    expect(amplitude).toBe(0);
  });

  it('境界値: 0dBを超える正の値は1.0にクランプされる', () => {
    // Given/When: 実行
    const amplitude = meteringToAmplitude(6);

    // Then: 検証
    expect(amplitude).toBe(1.0);
  });
});
