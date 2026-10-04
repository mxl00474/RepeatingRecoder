import { describe, it, expect, vi, beforeEach } from 'vitest';
import TestRenderer, { act } from 'react-test-renderer';
import { Alert } from 'react-native';
import { MainScreen, type AnalysisFeature } from './MainScreen';
import { PracticePlaybackController } from '../controllers/PracticePlaybackController';
import { RecordingController } from '../controllers/RecordingController';
import { AnalysisController } from '../controllers/AnalysisController';
import { WaveformService } from '../services/WaveformService';
import {
  AppSettingsStore,
  type AppSettings,
  type SettingsFile,
} from '../services/AppSettingsStore';
import type { AnalysisApi } from '../services/AnalysisApiClient';
import type { AudioEngine } from '../controllers/AudioEngine';
import { SpectrogramView } from '../components/SpectrogramView';
import { DisplayModeToggle } from '../components/DisplayModeToggle';
import { WaveformView } from '../components/WaveformView';
import type { AudioAnalysis } from '../types/AudioAnalysis';
import { AnalysisError } from '../types/AnalysisError';
import {
  createFakeAudioEngine,
  createFakeDecoder,
  pressAsync,
} from '../test/mainScreenTestUtils';

const ANALYSIS: AudioAnalysis = {
  durationMs: 60_000,
  spectrogram: {
    timeFrames: 10,
    freqBins: 2,
    frequencyScale: 'log',
    minFrequencyHz: 100,
    maxFrequencyHz: 8000,
    frameDurationMs: 10,
    dbFloor: -80,
    values: new Uint8Array(20),
  },
  formants: null,
};

const CONSENTED: AppSettings = {
  analysisConsent: true,
  displayModes: { practice: 'spectrogram', recording: 'spectrogram' },
  spectrogramWindowSeconds: 3,
  showFormants: true,
  frequencyScale: 'log',
};

function memoryFile(initial: AppSettings | null) {
  let content = initial ? JSON.stringify(initial) : null;
  const file = {
    read: vi.fn(async () => content),
    write: vi.fn(async (text: string) => {
      content = text;
    }),
    saved: (): AppSettings | null => (content ? JSON.parse(content) : null),
  };
  return file satisfies SettingsFile & { saved: () => AppSettings | null };
}

/** 同意ダイアログのボタンを押す(Alert.alert の最後の呼び出しのボタン)。 */
function answerConsent(answer: '同意する' | '同意しない') {
  const call = vi.mocked(Alert.alert).mock.calls.at(-1);
  const buttons = call?.[2] as { text: string; onPress: () => void }[];
  buttons.find((button) => button.text === answer)!.onPress();
}

function paneOf(renderer: TestRenderer.ReactTestRenderer, prefix: string) {
  return renderer.root
    .findAllByType(DisplayModeToggle)
    .find((toggle) => toggle.props.idPrefix === prefix)!;
}

describe('MainScreen 統合テスト(音響分析機能)', () => {
  let audioEngine: AudioEngine;
  let practicePlaybackController: PracticePlaybackController;
  let recordingController: RecordingController;
  let api: AnalysisApi;
  let file: ReturnType<typeof memoryFile>;
  let feature: AnalysisFeature;

  function setUp(initial: AppSettings | null) {
    audioEngine = createFakeAudioEngine();
    const waveformService = new WaveformService(createFakeDecoder());
    practicePlaybackController = new PracticePlaybackController(
      audioEngine,
      waveformService
    );
    recordingController = new RecordingController(audioEngine, waveformService);
    api = { analyze: vi.fn().mockResolvedValue(ANALYSIS) };
    file = memoryFile(initial);
    feature = {
      controller: new AnalysisController(api, { frequencyScale: 'log' }),
      settingsStore: new AppSettingsStore(file),
      warmUp: vi.fn(),
      renderMode: 'follow',
    };
  }

  async function render({
    withAnalysis = true,
  }: { withAnalysis?: boolean } = {}) {
    const analysis = withAnalysis ? feature : undefined;
    let renderer: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <MainScreen
          practicePlaybackController={practicePlaybackController}
          recordingController={recordingController}
          pickAudioFile={vi.fn().mockResolvedValue('file://practice.mp3')}
          openAppSettings={vi.fn()}
          analysis={analysis}
        />
      );
    });
    return renderer!;
  }

  beforeEach(() => {
    vi.mocked(Alert.alert).mockClear();
  });

  it('正常系: 解析APIが未設定(analysis なし)なら切替ボタンを出さず、波形のみ表示する', async () => {
    setUp(null);
    const renderer = await render({ withAnalysis: false });

    expect(renderer.root.findAllByType(DisplayModeToggle)).toHaveLength(0);
    expect(renderer.root.findAllByType(WaveformView)).toHaveLength(2);
  });

  it('正常系: 初回は波形表示。スペクトログラムを選ぶと同意を確認し、同意後に解析・表示・保存する', async () => {
    // Given: 設定なし(初回起動)で練習音声を読み込み済み
    setUp(null);
    const renderer = await render();
    await pressAsync(renderer, 'select-practice-file-button');
    expect(paneOf(renderer, 'practice-').props.mode).toBe('waveform');
    expect(api.analyze).not.toHaveBeenCalled();

    // When: スペクトログラムを選び、同意する
    await act(async () => {
      paneOf(renderer, 'practice-').props.onChangeMode('spectrogram');
    });
    expect(Alert.alert).toHaveBeenCalledWith(
      '音声を解析サーバーへ送信します',
      expect.any(String),
      expect.any(Array),
      expect.any(Object)
    );
    await act(async () => {
      answerConsent('同意する');
    });

    // Then: 解析されスペクトログラムが表示され、同意と表示モードが保存される
    expect(api.analyze).toHaveBeenCalledWith(
      'file://practice.mp3',
      { frequencyScale: 'log' },
      expect.anything()
    );
    const view = renderer.root.findByType(SpectrogramView);
    expect(view.props.state.status).toBe('ready');
    expect(feature.warmUp).toHaveBeenCalled();
    expect(file.saved()).toMatchObject({
      analysisConsent: true,
      displayModes: { practice: 'spectrogram', recording: 'waveform' },
    });
  });

  it('正常系: 同意しない場合は送信せず、波形のまま・設定も保存しない', async () => {
    setUp(null);
    const renderer = await render();
    await pressAsync(renderer, 'select-practice-file-button');

    await act(async () => {
      paneOf(renderer, 'practice-').props.onChangeMode('spectrogram');
    });
    await act(async () => {
      answerConsent('同意しない');
    });

    expect(api.analyze).not.toHaveBeenCalled();
    expect(paneOf(renderer, 'practice-').props.mode).toBe('waveform');
    expect(file.write).not.toHaveBeenCalled();
  });

  it('正常系: 保存された設定(同意済み・スペクトログラム)を起動時に復元し、読み込み時に自動で解析する', async () => {
    setUp(CONSENTED);
    const renderer = await render();

    expect(feature.warmUp).toHaveBeenCalledTimes(1);
    expect(paneOf(renderer, 'practice-').props.mode).toBe('spectrogram');

    await pressAsync(renderer, 'select-practice-file-button');

    expect(api.analyze).toHaveBeenCalledTimes(1);
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('正常系: 同意がない場合は、保存値がスペクトログラムでも波形で表示する', async () => {
    setUp({ ...CONSENTED, analysisConsent: false });
    const renderer = await render();

    expect(paneOf(renderer, 'practice-').props.mode).toBe('waveform');
    expect(paneOf(renderer, 'recording-').props.mode).toBe('waveform');
    expect(feature.warmUp).not.toHaveBeenCalled();
  });

  it('正常系: 同じ練習音声を読み込み直した場合も解析をやり直す', async () => {
    setUp(CONSENTED);
    const renderer = await render();

    await pressAsync(renderer, 'select-practice-file-button');
    await pressAsync(renderer, 'select-practice-file-button');

    expect(api.analyze).toHaveBeenCalledTimes(2);
  });

  it('正常系: 録音停止時は自動再生を開始してから録音音声を解析し、新しい録音の開始で結果を破棄する', async () => {
    // Given: 録音ペインがスペクトログラム表示
    setUp(CONSENTED);
    const renderer = await render();
    const playSpy = vi.spyOn(recordingController, 'play');

    // When: 録音 → 停止
    await pressAsync(renderer, 'record-button');
    await pressAsync(renderer, 'record-button');

    // Then: 自動再生が解析より先に呼ばれる(録音停止から自動再生300ms要件)
    expect(api.analyze).toHaveBeenCalledWith(
      'file://recordings/current.m4a',
      expect.anything(),
      expect.anything()
    );
    expect(playSpy.mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(api.analyze).mock.invocationCallOrder[0]
    );
    const recordingView = renderer.root
      .findAllByType(SpectrogramView)
      .find((view) => view.props.testID === 'recording-spectrogram')!;
    expect(recordingView.props.state.status).toBe('ready');

    // When: 新しい録音を開始する
    await pressAsync(renderer, 'record-button');

    // Then: 前回の解析結果は破棄され、録音中は解析しない
    expect(feature.controller.getState('recording').status).toBe('idle');
    expect(api.analyze).toHaveBeenCalledTimes(1);
  });

  it('正常系: 表示窓の長さ・波形への切替を保存する', async () => {
    setUp(CONSENTED);
    const renderer = await render();

    await act(async () => {
      paneOf(renderer, 'practice-').props.onChangeWindow(10);
    });
    await act(async () => {
      paneOf(renderer, 'recording-').props.onChangeMode('waveform');
    });

    expect(file.saved()).toMatchObject({
      spectrogramWindowSeconds: 10,
      displayModes: { practice: 'spectrogram', recording: 'waveform' },
    });
    expect(paneOf(renderer, 'recording-').props.mode).toBe('waveform');
  });

  it('異常系: 解析に失敗してもコア機能は動作し、再試行で解析し直せる', async () => {
    // Given: 1回目は通信エラー
    setUp(CONSENTED);
    vi.mocked(api.analyze)
      .mockRejectedValueOnce(new AnalysisError('network', 'offline'))
      .mockResolvedValueOnce(ANALYSIS);
    const renderer = await render();
    await pressAsync(renderer, 'select-practice-file-button');
    const practiceView = () =>
      renderer.root
        .findAllByType(SpectrogramView)
        .find((view) => view.props.testID === 'practice-spectrogram')!;
    expect(practiceView().props.state.status).toBe('error');

    // Then: 再生は通常どおりできる
    await pressAsync(renderer, 'play-pause-button');
    expect(practicePlaybackController.getState().status).toBe('playing');

    // When: 再試行
    await act(async () => {
      practiceView().props.onRetry();
    });

    // Then: 解析し直して表示される
    expect(api.analyze).toHaveBeenCalledTimes(2);
    expect(practiceView().props.state.status).toBe('ready');
  });

  it('異常系: 設定の保存に失敗しても表示は切り替わる', async () => {
    setUp(CONSENTED);
    file.write.mockRejectedValue(new Error('disk full'));
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    const renderer = await render();

    await act(async () => {
      paneOf(renderer, 'practice-').props.onChangeMode('waveform');
    });

    expect(paneOf(renderer, 'practice-').props.mode).toBe('waveform');
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('正常系: 音声がない状態で再試行しても何も送信しない', async () => {
    setUp(CONSENTED);
    const renderer = await render();

    await act(async () => {
      renderer.root
        .findAllByType(SpectrogramView)
        .find((view) => view.props.testID === 'practice-spectrogram')!
        .props.onRetry();
    });

    expect(api.analyze).not.toHaveBeenCalled();
  });

  describe('フォルマント・周波数軸', () => {
    it('正常系: フォルマント表示の ON/OFF を切り替えて保存し、両ペインに反映する', async () => {
      // Given: 同意済み・スペクトログラム表示(フォルマントは既定で表示)
      setUp(CONSENTED);
      const renderer = await render();
      await pressAsync(renderer, 'select-practice-file-button');
      const views = () => renderer.root.findAllByType(SpectrogramView);
      expect(views()[0].props.showFormants).toBe(true);

      // When: フォルマントを OFF にする
      await pressAsync(renderer, 'practice-formant-toggle');

      // Then: 両ペインで非表示になり、保存される
      expect(views().map((view) => view.props.showFormants)).toEqual([
        false,
        false,
      ]);
      expect(file.saved()).toMatchObject({ showFormants: false });
    });

    it('正常系: 周波数軸を線形に切り替えると、線形軸で解析し直して保存する', async () => {
      setUp(CONSENTED);
      const renderer = await render();
      await pressAsync(renderer, 'select-practice-file-button');
      expect(api.analyze).toHaveBeenCalledTimes(1);

      await pressAsync(renderer, 'practice-frequency-scale-toggle');

      expect(api.analyze).toHaveBeenCalledTimes(2);
      expect(api.analyze).toHaveBeenLastCalledWith(
        'file://practice.mp3',
        { frequencyScale: 'linear' },
        expect.anything()
      );
      expect(file.saved()).toMatchObject({ frequencyScale: 'linear' });
      expect(
        renderer.root.findAllByType(SpectrogramView)[0].props.options
          .frequencyScale
      ).toBe('linear');

      // When: 対数軸に戻す → キャッシュ済みのため再送信しない
      await pressAsync(renderer, 'practice-frequency-scale-toggle');
      expect(api.analyze).toHaveBeenCalledTimes(2);
    });

    it('正常系: 保存された周波数軸(線形)で起動時から解析する', async () => {
      setUp({ ...CONSENTED, frequencyScale: 'linear', showFormants: false });
      const renderer = await render();

      await pressAsync(renderer, 'select-practice-file-button');

      expect(api.analyze).toHaveBeenCalledWith(
        'file://practice.mp3',
        { frequencyScale: 'linear' },
        expect.anything()
      );
      expect(
        renderer.root.findAllByType(SpectrogramView)[0].props.showFormants
      ).toBe(false);
    });
  });
});
