import { describe, it, expect, vi } from 'vitest';
import {
  AppSettingsStore,
  DEFAULT_APP_SETTINGS,
  parseAppSettings,
  type SettingsFile,
} from './AppSettingsStore';

function memoryFile(initial: string | null = null) {
  let content = initial;
  const file: SettingsFile = {
    read: vi.fn(async () => content),
    write: vi.fn(async (text: string) => {
      content = text;
    }),
  };
  return file;
}

describe('parseAppSettings', () => {
  it('正常系: ファイルがない場合は既定値(両ペイン波形・同意なし・3秒・フォルマント表示・対数軸)', () => {
    expect(parseAppSettings(null)).toEqual(DEFAULT_APP_SETTINGS);
    expect(DEFAULT_APP_SETTINGS).toEqual({
      analysisConsent: false,
      displayModes: { practice: 'waveform', recording: 'waveform' },
      spectrogramWindowSeconds: 3,
      showFormants: true,
      frequencyScale: 'log',
    });
  });

  it('正常系: 保存された値を復元する(全体表示 = null を含む)', () => {
    const text = JSON.stringify({
      version: 1,
      analysisConsent: true,
      displayModes: { practice: 'waveform', recording: 'spectrogram' },
      spectrogramWindowSeconds: null,
      showFormants: false,
      frequencyScale: 'linear',
    });
    expect(parseAppSettings(text)).toEqual({
      analysisConsent: true,
      displayModes: { practice: 'waveform', recording: 'spectrogram' },
      spectrogramWindowSeconds: null,
      showFormants: false,
      frequencyScale: 'linear',
    });
  });

  it('正常系: フォルマント関連の項目がない設定(Phase 1 で保存)は、その項目を既定値で補う', () => {
    const text = JSON.stringify({
      version: 1,
      analysisConsent: true,
      displayModes: { practice: 'spectrogram', recording: 'waveform' },
      spectrogramWindowSeconds: 10,
    });
    expect(parseAppSettings(text)).toMatchObject({
      analysisConsent: true,
      spectrogramWindowSeconds: 10,
      showFormants: true,
      frequencyScale: 'log',
    });
  });

  it.each(['{broken', '"text"', 'null', '[]'])(
    '異常系: 壊れた内容(%s)は既定値で読み込む',
    (text) => {
      expect(parseAppSettings(text)).toEqual(DEFAULT_APP_SETTINGS);
    }
  );

  it('異常系: 未知の値はその項目だけ既定値にする', () => {
    const text = JSON.stringify({
      analysisConsent: 'yes',
      displayModes: { practice: 'spectrogram', recording: 'heatmap' },
      spectrogramWindowSeconds: 5,
      showFormants: 'no',
      frequencyScale: 'mel',
    });
    expect(parseAppSettings(text)).toEqual({
      analysisConsent: false,
      displayModes: { practice: 'spectrogram', recording: 'waveform' },
      spectrogramWindowSeconds: 3,
      showFormants: true,
      frequencyScale: 'log',
    });
  });
});

describe('AppSettingsStore', () => {
  it('正常系: 保存した設定を読み込める', async () => {
    // Given: 準備
    const store = new AppSettingsStore(memoryFile());
    const settings = {
      analysisConsent: true,
      displayModes: {
        practice: 'spectrogram' as const,
        recording: 'waveform' as const,
      },
      spectrogramWindowSeconds: 10 as const,
      showFormants: false,
      frequencyScale: 'linear' as const,
    };

    // When: 実行
    await store.save(settings);

    // Then: 検証
    expect(await store.load()).toEqual(settings);
  });

  it('異常系: 読み込みに失敗した場合は既定値を返す(アプリの起動を妨げない)', async () => {
    const file = memoryFile();
    file.read = vi.fn().mockRejectedValue(new Error('io error'));

    expect(await new AppSettingsStore(file).load()).toEqual(
      DEFAULT_APP_SETTINGS
    );
  });
});
