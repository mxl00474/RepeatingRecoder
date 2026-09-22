import { describe, it, expect, vi, beforeEach } from 'vitest';
import { WaveformService } from './WaveformService';
import { AudioLoadError } from '../types/AudioLoadError';
import type { AudioDecoder } from './AudioDecoder';

function createMockDecoder(): AudioDecoder {
  return { decode: vi.fn() };
}

describe('WaveformService', () => {
  let mockDecoder: AudioDecoder;

  beforeEach(() => {
    mockDecoder = createMockDecoder();
  });

  describe('generate', () => {
    it('通常ケース: 音声ファイルから指定本数のピークデータを生成する', async () => {
      // Given: 準備
      const rawAmplitudes = Array.from({ length: 1500 }, (_, i) =>
        Math.abs(Math.sin(i))
      );
      vi.mocked(mockDecoder.decode).mockResolvedValue(rawAmplitudes);
      const service = new WaveformService(mockDecoder);

      // When: 実行
      const result = await service.generate('file://practice.mp3', 150);

      // Then: 検証
      expect(result.peaks).toHaveLength(150);
      expect(result.sampleCount).toBe(150);
      expect(Math.max(...result.peaks)).toBeLessThanOrEqual(1.0);
      expect(Math.max(...result.peaks)).toBeCloseTo(1.0, 5);
    });

    it('境界値: 空配列の場合はすべて0のピーク配列を返す', async () => {
      // Given: 準備
      vi.mocked(mockDecoder.decode).mockResolvedValue([]);
      const service = new WaveformService(mockDecoder);

      // When: 実行
      const result = await service.generate('file://empty.wav', 150);

      // Then: 検証
      expect(result.peaks).toHaveLength(150);
      expect(result.peaks.every((p) => p === 0)).toBe(true);
    });

    it('境界値: 1要素のみの場合でも指定本数のピーク配列を返す', async () => {
      // Given: 準備
      vi.mocked(mockDecoder.decode).mockResolvedValue([0.5]);
      const service = new WaveformService(mockDecoder);

      // When: 実行
      const result = await service.generate('file://one-sample.wav', 150);

      // Then: 検証
      expect(result.peaks).toHaveLength(150);
      expect(result.peaks[0]).toBeCloseTo(1.0, 5); // 唯一の値が最大値として正規化される
    });

    it('境界値: targetSampleCountより要素数が少ない場合でも指定本数を返す', async () => {
      // Given: 準備
      vi.mocked(mockDecoder.decode).mockResolvedValue([0.1, 0.5, 0.2]);
      const service = new WaveformService(mockDecoder);

      // When: 実行
      const result = await service.generate('file://short.wav', 150);

      // Then: 検証
      expect(result.peaks).toHaveLength(150);
      expect(Math.max(...result.peaks)).toBeCloseTo(1.0, 5);
    });

    it('境界値: 生データが疎(要素数がtargetSampleCountよりかなり少ない)場合、値が全体に均等に分配される(先頭に偏らない)', async () => {
      // Given: 準備(録音中のメータリング値のように取得間隔が粗く、
      // 150本のバーに対して要素数がかなり少ないケースを想定。
      // 全要素を同じ振幅にし、正規化後の値のみで分布を検証する)
      const rawAmplitudes = new Array(15).fill(0.5);
      vi.mocked(mockDecoder.decode).mockResolvedValue(rawAmplitudes);
      const service = new WaveformService(mockDecoder);

      // When: 実行
      const result = await service.generate('file://sparse.m4a', 150);

      // Then: 検証(先頭付近だけでなく、末尾付近にも値が存在する。
      // 修正前は先頭側のバケットにしか値が入らず末尾がすべて0になっていた)
      expect(result.peaks).toHaveLength(150);
      const lastQuarter = result.peaks.slice(-38);
      expect(lastQuarter.some((p) => p > 0)).toBe(true);
    });

    it('異常系: デコードに失敗した場合はAudioLoadErrorをスローする', async () => {
      // Given: 準備
      vi.mocked(mockDecoder.decode).mockRejectedValue(
        new Error('file not found')
      );
      const service = new WaveformService(mockDecoder);

      // When/Then: 実行と検証
      await expect(
        service.generate('file://missing.mp3', 150)
      ).rejects.toThrow(AudioLoadError);
      await expect(
        service.generate('file://missing.mp3', 150)
      ).rejects.toMatchObject({ fileUri: 'file://missing.mp3' });
    });
  });

  describe('generateFromAmplitudes', () => {
    it('通常ケース: 振幅データから指定本数のピークデータを同期的に生成する', () => {
      // Given: 準備
      const rawAmplitudes = Array.from({ length: 1500 }, (_, i) =>
        Math.abs(Math.sin(i))
      );
      const service = new WaveformService(mockDecoder);

      // When: 実行
      const result = service.generateFromAmplitudes(rawAmplitudes, 150);

      // Then: 検証
      expect(result.peaks).toHaveLength(150);
      expect(result.sampleCount).toBe(150);
      expect(Math.max(...result.peaks)).toBeCloseTo(1.0, 5);
      expect(mockDecoder.decode).not.toHaveBeenCalled();
    });

    it('境界値: 空配列の場合はすべて0のピーク配列を返す', () => {
      // Given: 準備(録音開始直後の停止等でメータリング値が1件も
      // 収集できなかったケースを想定)
      const service = new WaveformService(mockDecoder);

      // When: 実行
      const result = service.generateFromAmplitudes([], 150);

      // Then: 検証
      expect(result.peaks).toHaveLength(150);
      expect(result.peaks.every((p) => p === 0)).toBe(true);
    });

    it('境界値: 短い録音(メータリング値が少数)でも波形が全体に均等に分配される', () => {
      // Given: 準備(2秒程度の録音を100ms間隔でメータリングした想定、
      // 約20サンプル。PR #10のレビューで実機報告されたバグの再現テスト:
      // 波形が録音時間全体に対して先頭側に圧縮されて表示されていた)
      const amplitudes = new Array(20).fill(0.5);
      const service = new WaveformService(mockDecoder);

      // When: 実行
      const result = service.generateFromAmplitudes(amplitudes, 150);

      // Then: 検証(末尾付近にも値が存在し、先頭側だけに偏っていない)
      const lastQuarter = result.peaks.slice(-38);
      expect(lastQuarter.some((p) => p > 0)).toBe(true);
    });
  });
});
