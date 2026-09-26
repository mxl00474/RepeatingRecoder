import { describe, it, expect } from 'vitest';
import {
  SPECTROGRAM_RENDER_MODE,
  analyzeOptionsFor,
  readAnalysisApiConfig,
} from './analysisConfig';

describe('readAnalysisApiConfig', () => {
  it('正常系: URL末尾の / を除き、前後の空白を取り除く', () => {
    expect(
      readAnalysisApiConfig({
        url: ' https://api.example.com/ ',
        apiKey: ' k ',
      })
    ).toEqual({ baseUrl: 'https://api.example.com', apiKey: 'k' });
  });

  it.each([
    [{ url: undefined, apiKey: 'k' }],
    [{ url: 'https://api.example.com', apiKey: undefined }],
    [{ url: '', apiKey: '' }],
  ])('正常系: URL・キーのどちらかが未設定なら null(機能を無効化)', (env) => {
    expect(readAnalysisApiConfig(env)).toBeNull();
  });
});

describe('analyzeOptionsFor', () => {
  it('正常系: follow 方式は時間方向を間引かない(maxTimeFrames なし)', () => {
    expect(analyzeOptionsFor('follow', 1080)).toEqual({
      frequencyScale: 'log',
    });
  });

  it('正常系: fit 方式は表示幅を APIの範囲(100〜2000)に収めて指定する', () => {
    expect(analyzeOptionsFor('fit', 1080.4).maxTimeFrames).toBe(1080);
    expect(analyzeOptionsFor('fit', 40).maxTimeFrames).toBe(100);
    expect(analyzeOptionsFor('fit', 5000).maxTimeFrames).toBe(2000);
  });

  it('既定の表示方式は追従スクロール(follow)', () => {
    expect(SPECTROGRAM_RENDER_MODE).toBe('follow');
  });
});
