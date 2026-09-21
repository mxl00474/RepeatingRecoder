import { describe, it, expect } from 'vitest';
import { parseWavPcmAmplitudes } from './wavPcmParser';

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

/** テスト用に最小構成のWAV(RIFF/PCM)バイト列を組み立てる。 */
function buildWavBytes(options: {
  bitsPerSample: 8 | 16;
  numChannels: number;
  samples: number[]; // インターリーブ済み(bitsPerSample=16は-32768〜32767、8は0〜255)
}): Uint8Array {
  const { bitsPerSample, numChannels, samples } = options;
  const bytesPerSample = bitsPerSample / 8;
  const dataSize = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');

  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // fmtチャンクサイズ
  view.setUint16(20, 1, true); // audioFormat = PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, 44100, true); // sampleRate
  view.setUint32(28, 44100 * numChannels * bytesPerSample, true); // byteRate
  view.setUint16(32, numChannels * bytesPerSample, true); // blockAlign
  view.setUint16(34, bitsPerSample, true);

  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  samples.forEach((sample, i) => {
    const offset = 44 + i * bytesPerSample;
    if (bitsPerSample === 16) {
      view.setInt16(offset, sample, true);
    } else {
      view.setUint8(offset, sample);
    }
  });

  return new Uint8Array(buffer);
}

describe('parseWavPcmAmplitudes', () => {
  it('正常系: 16bitモノラルのPCMから振幅値を抽出する', () => {
    // Given: 準備(最大振幅・無音・半分の振幅)
    const bytes = buildWavBytes({
      bitsPerSample: 16,
      numChannels: 1,
      samples: [32767, 0, -16384],
    });

    // When: 実行
    const amplitudes = parseWavPcmAmplitudes(bytes);

    // Then: 検証
    expect(amplitudes).toHaveLength(3);
    expect(amplitudes[0]).toBeCloseTo(1.0, 3);
    expect(amplitudes[1]).toBe(0);
    expect(amplitudes[2]).toBeCloseTo(0.5, 3);
  });

  it('正常系: 16bitステレオの場合、チャンネル間の最大振幅を採用する', () => {
    // Given: 準備(フレーム1: L=最大/R=無音、フレーム2: L=無音/R=最大)
    const bytes = buildWavBytes({
      bitsPerSample: 16,
      numChannels: 2,
      samples: [32767, 0, 0, -32768],
    });

    // When: 実行
    const amplitudes = parseWavPcmAmplitudes(bytes);

    // Then: 検証
    expect(amplitudes).toHaveLength(2);
    expect(amplitudes[0]).toBeCloseTo(1.0, 3);
    expect(amplitudes[1]).toBeCloseTo(1.0, 3);
  });

  it('正常系: 8bit PCMから振幅値を抽出する(128が無音基準)', () => {
    // Given: 準備
    const bytes = buildWavBytes({
      bitsPerSample: 8,
      numChannels: 1,
      samples: [128, 255, 0],
    });

    // When: 実行
    const amplitudes = parseWavPcmAmplitudes(bytes);

    // Then: 検証(8bit符号なしは0〜255・128が無音基準のため、最大偏差は127)
    expect(amplitudes[0]).toBe(0);
    expect(amplitudes[1]).toBeCloseTo(127 / 128, 3);
    expect(amplitudes[2]).toBeCloseTo(1.0, 3);
  });

  it('異常系: RIFF/WAVEヘッダでない場合はエラーをスローする', () => {
    // Given: 準備
    const bytes = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);

    // When/Then: 実行と検証
    expect(() => parseWavPcmAmplitudes(bytes)).toThrow(
      '有効なWAVファイルではありません'
    );
  });

  it('異常系: dataチャンクが存在しない場合はエラーをスローする', () => {
    // Given: 準備(fmtチャンクのみでdataチャンクを含まないWAV)
    const buffer = new ArrayBuffer(36);
    const view = new DataView(buffer);
    writeAscii(view, 0, 'RIFF');
    view.setUint32(4, 28, true);
    writeAscii(view, 8, 'WAVE');
    writeAscii(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, 44100, true);
    view.setUint32(28, 88200, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    const bytes = new Uint8Array(buffer);

    // When/Then: 実行と検証
    expect(() => parseWavPcmAmplitudes(bytes)).toThrow(
      'WAVファイルにdataチャンクが見つかりません'
    );
  });

  it('異常系: 非対応のビット深度の場合はエラーをスローする', () => {
    // Given: 準備(24bit相当をfmtチャンクに設定)
    const buffer = new ArrayBuffer(44);
    const view = new DataView(buffer);
    writeAscii(view, 0, 'RIFF');
    view.setUint32(4, 36, true);
    writeAscii(view, 8, 'WAVE');
    writeAscii(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, 44100, true);
    view.setUint32(28, 132300, true);
    view.setUint16(32, 3, true);
    view.setUint16(34, 24, true); // 24bit
    writeAscii(view, 36, 'data');
    view.setUint32(40, 0, true);
    const bytes = new Uint8Array(buffer);

    // When/Then: 実行と検証
    expect(() => parseWavPcmAmplitudes(bytes)).toThrow(
      '非対応のビット深度です: 24bit'
    );
  });
});
