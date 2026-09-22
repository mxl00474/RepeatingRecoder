import { describe, it, expect } from 'vitest';
import {
  extractAmplitudesFromAudioBuffer,
  type DecodedAudioBuffer,
} from './pcmAmplitudeExtractor';

function buildAudioBuffer(channels: number[][]): DecodedAudioBuffer {
  return {
    numberOfChannels: channels.length,
    getChannelData: (channel: number) => Float32Array.from(channels[channel]),
  };
}

describe('extractAmplitudesFromAudioBuffer', () => {
  it('正常系: モノラルの各フレームから振幅の絶対値を抽出する', () => {
    // Given: 準備(最大振幅・無音・半分の振幅・負の最大振幅)
    const audioBuffer = buildAudioBuffer([[1.0, 0, -0.5, -1.0]]);

    // When: 実行
    const amplitudes = extractAmplitudesFromAudioBuffer(audioBuffer);

    // Then: 検証
    expect(amplitudes).toEqual([1.0, 0, 0.5, 1.0]);
  });

  it('正常系: ステレオの場合、チャンネル間の最大振幅を採用する', () => {
    // Given: 準備(フレーム1: L=最大/R=無音、フレーム2: L=無音/R=最大)
    const audioBuffer = buildAudioBuffer([
      [1.0, 0],
      [0, -0.8],
    ]);

    // When: 実行
    const amplitudes = extractAmplitudesFromAudioBuffer(audioBuffer);

    // Then: 検証(Float32Arrayの精度誤差を考慮しtoBeCloseToで比較)
    expect(amplitudes).toHaveLength(2);
    expect(amplitudes[0]).toBeCloseTo(1.0, 5);
    expect(amplitudes[1]).toBeCloseTo(0.8, 5);
  });

  it('正常系: 全サンプルが無音(0)の場合は全フレームで振幅0を返す', () => {
    // Given: 準備
    const audioBuffer = buildAudioBuffer([[0, 0, 0]]);

    // When: 実行
    const amplitudes = extractAmplitudesFromAudioBuffer(audioBuffer);

    // Then: 検証
    expect(amplitudes).toEqual([0, 0, 0]);
  });

  it('異常系: チャンネル数が0の場合は空配列を返す', () => {
    // Given: 準備
    const audioBuffer = buildAudioBuffer([]);

    // When: 実行
    const amplitudes = extractAmplitudesFromAudioBuffer(audioBuffer);

    // Then: 検証
    expect(amplitudes).toEqual([]);
  });

  it('異常系: フレーム数が0(空バッファ)の場合は空配列を返す', () => {
    // Given: 準備
    const audioBuffer = buildAudioBuffer([[]]);

    // When: 実行
    const amplitudes = extractAmplitudesFromAudioBuffer(audioBuffer);

    // Then: 検証
    expect(amplitudes).toEqual([]);
  });
});
