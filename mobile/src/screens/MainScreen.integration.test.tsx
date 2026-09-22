import { describe, it, expect, vi, beforeEach } from 'vitest';
import TestRenderer, { act } from 'react-test-renderer';
import { MainScreen } from './MainScreen';
import { PracticePlaybackController } from '../controllers/PracticePlaybackController';
import { RecordingController } from '../controllers/RecordingController';
import { WaveformService } from '../services/WaveformService';
import type {
  AudioEngine,
  PlaybackHandle,
  RecordingSession,
} from '../controllers/AudioEngine';
import type { AudioDecoder } from '../services/AudioDecoder';
import { AudioLoadError } from '../types/AudioLoadError';

function createFakePlaybackHandle(): PlaybackHandle {
  return {
    play: vi.fn().mockResolvedValue(undefined),
    pause: vi.fn().mockResolvedValue(undefined),
    seekTo: vi.fn().mockResolvedValue(undefined),
    setPlaybackRate: vi.fn().mockResolvedValue(undefined),
    unload: vi.fn().mockResolvedValue(undefined),
    onPositionChange: vi.fn(() => () => {}),
    onPlaybackFinished: vi.fn(() => () => {}),
  };
}

function createFakeRecordingSession(
  fileUri: string,
  durationMs: number
): RecordingSession {
  return {
    stop: vi
      .fn()
      .mockResolvedValue({ fileUri, durationMs, amplitudes: [0.2, 0.6, 0.3] }),
    onDurationChange: vi.fn(() => () => {}),
  };
}

function createFakeAudioEngine(
  overrides: Partial<AudioEngine> = {}
): AudioEngine {
  return {
    loadForPlayback: vi.fn().mockResolvedValue({
      handle: createFakePlaybackHandle(),
      durationMs: 60_000,
    }),
    hasMicrophonePermission: vi.fn().mockResolvedValue(true),
    requestMicrophonePermission: vi.fn().mockResolvedValue(true),
    startRecording: vi
      .fn()
      .mockResolvedValue(
        createFakeRecordingSession('file://recordings/current.m4a', 3_000)
      ),
    deleteFile: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function createFakeDecoder(): AudioDecoder {
  return {
    decode: vi.fn().mockResolvedValue(Array.from({ length: 300 }, () => 0.5)),
  };
}

async function pressAsync(
  renderer: TestRenderer.ReactTestRenderer,
  testID: string
): Promise<void> {
  await act(async () => {
    await renderer.root.findByProps({ testID }).props.onPress();
  });
}

/**
 * `testID` に一致する要素は(forwardRefラッパー/ホスト要素の二重登録により)
 * 複数マッチしうるため、実際にonLayout等のハンドラを持つ要素を選び出す。
 */
function findWaveformContainer(
  renderer: TestRenderer.ReactTestRenderer,
  testID: string
): TestRenderer.ReactTestInstance {
  const matches = renderer.root.findAllByProps({ testID });
  const container = matches.find(
    (instance) => typeof instance.props.onLayout === 'function'
  );
  if (!container) {
    throw new Error(`onLayoutを持つ要素が見つかりません: ${testID}`);
  }
  return container;
}

describe('MainScreen 統合テスト', () => {
  let audioEngine: AudioEngine;
  let waveformService: WaveformService;
  let practicePlaybackController: PracticePlaybackController;
  let recordingController: RecordingController;
  let pickAudioFile: ReturnType<typeof vi.fn>;
  let openAppSettings: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    audioEngine = createFakeAudioEngine();
    waveformService = new WaveformService(createFakeDecoder());
    practicePlaybackController = new PracticePlaybackController(
      audioEngine,
      waveformService
    );
    recordingController = new RecordingController(audioEngine, waveformService);
    pickAudioFile = vi.fn().mockResolvedValue('file://practice.mp3');
    openAppSettings = vi.fn().mockResolvedValue(undefined);
  });

  function renderMainScreen() {
    let renderer: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        <MainScreen
          practicePlaybackController={practicePlaybackController}
          recordingController={recordingController}
          pickAudioFile={pickAudioFile}
          openAppSettings={openAppSettings}
        />
      );
    });
    return renderer!;
  }

  describe('練習音声読み込み→再生→シーク→速度変更', () => {
    it('一連の操作でコントローラーの状態が正しく更新される', async () => {
      // Given: 準備
      const renderer = renderMainScreen();

      // When: 実行(練習音声を選択)
      await pressAsync(renderer, 'select-practice-file-button');

      // Then: 検証(波形が反映される)
      expect(pickAudioFile).toHaveBeenCalledTimes(1);
      expect(
        renderer.root.findByProps({ testID: 'practice-waveform' }).props
          .durationMs
      ).toBe(60_000);

      // When: 実行(再生)
      await pressAsync(renderer, 'play-pause-button');

      // Then: 検証
      expect(practicePlaybackController.getState().status).toBe('playing');

      // When: 実行(シーク: 波形直接タップ。onLayoutで幅確定後、改めて要素を
      // 取得し直してからタップイベントを発火する。同一act内でも
      // onLayout由来の再レンダー後の最新propsを参照する必要があるため)
      act(() => {
        findWaveformContainer(renderer, 'practice-waveform').props.onLayout({
          nativeEvent: { layout: { width: 100 } },
        });
      });
      await act(async () => {
        await findWaveformContainer(
          renderer,
          'practice-waveform'
        ).props.onResponderGrant({ nativeEvent: { locationX: 50 } });
      });

      // Then: 検証(60秒の50% = 30秒)
      expect(practicePlaybackController.getState().positionMs).toBe(30_000);

      // When: 実行(速度変更)
      await pressAsync(renderer, 'rate-button-1.25');

      // Then: 検証
      expect(practicePlaybackController.getState().playbackRate).toBe(1.25);
    });
  });

  describe('録音ボタン→自動一時停止→録音→停止→自動再生', () => {
    it('録音ボタン押下で練習音声が自動一時停止し、録音停止後に自動再生される', async () => {
      // Given: 準備(練習音声を読み込み再生中にする)
      const renderer = renderMainScreen();
      await pressAsync(renderer, 'select-practice-file-button');
      await pressAsync(renderer, 'play-pause-button');
      expect(practicePlaybackController.getState().status).toBe('playing');

      // When: 実行(録音ボタンで録音開始)
      await pressAsync(renderer, 'record-button');

      // Then: 検証(練習音声が自動一時停止し、録音中になる)
      expect(practicePlaybackController.getState().status).toBe('paused');
      expect(recordingController.getState().status).toBe('recording');

      // When: 実行(録音ボタン再度押下で停止)
      await pressAsync(renderer, 'record-button');

      // Then: 検証(自動再生され、波形も反映される)
      expect(recordingController.getState().status).toBe('playing');
      expect(
        renderer.root.findByProps({ testID: 'recording-waveform' }).props
          .durationMs
      ).toBe(3_000);

      // When: 実行(録音再生ボタンで一時停止、再度タップで再生)
      await pressAsync(renderer, 'recording-play-pause-button');

      // Then: 検証
      expect(recordingController.getState().status).toBe('paused');

      // When: 実行
      await pressAsync(renderer, 'recording-play-pause-button');

      // Then: 検証
      expect(recordingController.getState().status).toBe('playing');

      // When: 実行(早送り/巻き戻し)
      await pressAsync(renderer, 'recording-seek-forward-button');

      // Then: 検証(3秒の録音に対して+10秒 → durationMsにクランプ)
      expect(recordingController.getState().positionMs).toBe(3_000);

      await pressAsync(renderer, 'recording-seek-back-button');

      // Then: 検証(0にクランプ)
      expect(recordingController.getState().positionMs).toBe(0);
    });
  });

  describe('マイク権限拒否時のフロー', () => {
    it('権限拒否時、設定画面への導線ダイアログを表示し、「設定を開く」でopenAppSettingsが呼ばれる', async () => {
      // Given: 準備(マイク権限が拒否される状態)
      audioEngine = createFakeAudioEngine({
        hasMicrophonePermission: vi.fn().mockResolvedValue(false),
        requestMicrophonePermission: vi.fn().mockResolvedValue(false),
      });
      recordingController = new RecordingController(audioEngine, waveformService);
      const renderer = renderMainScreen();

      const { Alert } = await import('react-native');
      const alertSpy = vi.mocked(Alert.alert);
      alertSpy.mockClear();

      // When: 実行(録音ボタン押下)
      await pressAsync(renderer, 'record-button');

      // Then: 検証(録音は開始されず、ダイアログが表示される)
      expect(recordingController.getState().status).toBe('idle');
      expect(alertSpy).toHaveBeenCalledTimes(1);
      const [, , buttons] = alertSpy.mock.calls[0];

      // When: 実行(「設定を開く」ボタンをタップ)
      const openSettingsButton = buttons?.find(
        (button) => button.text === '設定を開く'
      );
      openSettingsButton?.onPress?.();

      // Then: 検証
      expect(openAppSettings).toHaveBeenCalledTimes(1);
    });

    it('「キャンセル」時は録音操作前の状態(idle)のままになる', async () => {
      // Given: 準備
      audioEngine = createFakeAudioEngine({
        hasMicrophonePermission: vi.fn().mockResolvedValue(false),
        requestMicrophonePermission: vi.fn().mockResolvedValue(false),
      });
      recordingController = new RecordingController(audioEngine, waveformService);
      const renderer = renderMainScreen();

      // When: 実行(録音ボタン押下、ダイアログは表示されるがキャンセル操作は何もしない)
      await pressAsync(renderer, 'record-button');

      // Then: 検証
      expect(recordingController.getState().status).toBe('idle');
      expect(practicePlaybackController.getState().status).toBe('idle');
    });

    it('マイク権限以外の予期しないエラーは再スローされず、汎用エラーメッセージを表示する', async () => {
      // Given: 準備(マイク権限確認自体が予期しないエラーで失敗する)
      audioEngine = createFakeAudioEngine({
        hasMicrophonePermission: vi
          .fn()
          .mockRejectedValue(new Error('予期しないネイティブエラー')),
      });
      recordingController = new RecordingController(audioEngine, waveformService);
      const renderer = renderMainScreen();

      const { Alert } = await import('react-native');
      const alertSpy = vi.mocked(Alert.alert);
      alertSpy.mockClear();

      // When: 実行(例外がスローされずに処理が完了することを確認)
      await pressAsync(renderer, 'record-button');

      // Then: 検証(汎用エラーダイアログが表示され、状態はidleのまま)
      expect(alertSpy).toHaveBeenCalledWith(
        'エラーが発生しました',
        '再生中にエラーが発生しました。もう一度お試しください'
      );
      expect(recordingController.getState().status).toBe('idle');
    });
  });

  describe('練習音声の読み込みエラー', () => {
    it('対応形式でないファイルの選択時、AudioLoadErrorを捕捉してエラーダイアログを表示する', async () => {
      // Given: 準備
      pickAudioFile = vi
        .fn()
        .mockRejectedValue(
          new AudioLoadError(
            '音声ファイルを読み込めませんでした。対応形式(MP3/WAV/M4A)を確認してください',
            'file://unsupported.aac'
          )
        );
      const renderer = renderMainScreen();

      const { Alert } = await import('react-native');
      const alertSpy = vi.mocked(Alert.alert);
      alertSpy.mockClear();

      // When: 実行
      await pressAsync(renderer, 'select-practice-file-button');

      // Then: 検証
      expect(alertSpy).toHaveBeenCalledWith(
        '読み込みエラー',
        '音声ファイルを読み込めませんでした。対応形式(MP3/WAV/M4A)を確認してください'
      );
      expect(practicePlaybackController.getState().status).toBe('idle');
    });
  });

  describe('練習音声未ロード時の再生操作', () => {
    it('ロード前に再生ボタンを押すと分かりやすいエラーダイアログを表示する', async () => {
      // Given: 準備(練習音声を一切ロードしていない状態)
      const renderer = renderMainScreen();

      const { Alert } = await import('react-native');
      const alertSpy = vi.mocked(Alert.alert);
      alertSpy.mockClear();

      // When: 実行(再生ボタンを押す)
      await pressAsync(renderer, 'play-pause-button');

      // Then: 検証
      expect(alertSpy).toHaveBeenCalledWith(
        '練習音声が選択されていません',
        '先に「練習音声を選択」ボタンでファイルを選択してください'
      );
    });
  });

  describe('練習音声の再生/一時停止トグル', () => {
    it('再生中に再生/一時停止ボタンを押すとpause()が呼ばれる', async () => {
      // Given: 準備(読み込み→再生中の状態にする)
      const renderer = renderMainScreen();
      await pressAsync(renderer, 'select-practice-file-button');
      await pressAsync(renderer, 'play-pause-button');
      expect(practicePlaybackController.getState().status).toBe('playing');

      // When: 実行(再度タップ)
      await pressAsync(renderer, 'play-pause-button');

      // Then: 検証
      expect(practicePlaybackController.getState().status).toBe('paused');
    });
  });

  describe('二重タップ防止', () => {
    it('処理中に同じボタンを連打しても、操作は1回しか実行されない', async () => {
      // Given: 準備(pickAudioFileの解決を遅延させ、処理中の状態を作る)
      let resolvePick: (value: string) => void = () => {};
      pickAudioFile = vi.fn(
        () =>
          new Promise<string>((resolve) => {
            resolvePick = resolve;
          })
      );
      const renderer = renderMainScreen();

      // When: 実行(処理完了前に連打)
      const button = renderer.root.findByProps({
        testID: 'select-practice-file-button',
      });
      act(() => {
        void button.props.onPress();
        void button.props.onPress();
      });
      await act(async () => {
        resolvePick('file://practice.mp3');
        await Promise.resolve();
      });

      // Then: 検証(pickAudioFile自体は1回しか呼ばれない)
      expect(pickAudioFile).toHaveBeenCalledTimes(1);
    });
  });
});
