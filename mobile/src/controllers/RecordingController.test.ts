import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RecordingController } from './RecordingController';
import type {
  AudioEngine,
  PlaybackHandle,
  RecordingSession,
} from './AudioEngine';
import type { WaveformService } from '../services/WaveformService';
import type { WaveformData } from '../types/WaveformData';
import { AudioLoadError } from '../types/AudioLoadError';
import { PermissionDeniedError } from '../types/PermissionDeniedError';
import { TrackNotLoadedError } from '../types/TrackNotLoadedError';

const DUMMY_WAVEFORM: WaveformData = { peaks: [0.3], sampleCount: 1 };

function createFakeRecordingSession(
  fileUri: string,
  durationMs: number
): RecordingSession {
  return {
    stop: vi.fn().mockResolvedValue({ fileUri, durationMs }),
    onDurationChange: vi.fn(() => () => {}),
  };
}

function createFakePlaybackHandle(): PlaybackHandle & {
  unsubscribePosition: ReturnType<typeof vi.fn>;
  emitFinished: () => void;
} {
  const unsubscribePosition = vi.fn();
  let finishedListener: (() => void) | null = null;
  return {
    play: vi.fn().mockResolvedValue(undefined),
    pause: vi.fn().mockResolvedValue(undefined),
    seekTo: vi.fn().mockResolvedValue(undefined),
    setPlaybackRate: vi.fn().mockResolvedValue(undefined),
    unload: vi.fn().mockResolvedValue(undefined),
    onPositionChange: vi.fn(() => unsubscribePosition),
    onPlaybackFinished: vi.fn((listener: () => void) => {
      finishedListener = listener;
      return () => {
        finishedListener = null;
      };
    }),
    unsubscribePosition,
    emitFinished: () => finishedListener?.(),
  };
}

function createFakeAudioEngine(options: {
  hasPermission?: boolean;
  requestPermissionResult?: boolean;
  recordingSession?: RecordingSession;
  playbackHandle?: PlaybackHandle;
}) {
  return {
    loadForPlayback: vi.fn().mockResolvedValue({
      handle: options.playbackHandle ?? createFakePlaybackHandle(),
      durationMs: 5_000,
    }),
    hasMicrophonePermission: vi
      .fn()
      .mockResolvedValue(options.hasPermission ?? true),
    requestMicrophonePermission: vi
      .fn()
      .mockResolvedValue(options.requestPermissionResult ?? false),
    startRecording: vi
      .fn()
      .mockResolvedValue(
        options.recordingSession ??
          createFakeRecordingSession('file://recordings/current.m4a', 5_000)
      ),
    deleteFile: vi.fn().mockResolvedValue(undefined),
  } satisfies AudioEngine;
}

function createFakeWaveformService(): WaveformService {
  return {
    generate: vi.fn().mockResolvedValue(DUMMY_WAVEFORM),
  } as unknown as WaveformService;
}

describe('RecordingController', () => {
  let waveformService: WaveformService;

  beforeEach(() => {
    waveformService = createFakeWaveformService();
  });

  describe('startRecording', () => {
    it('正常系: マイク権限がある場合、録音を開始しstatusがrecordingになる', async () => {
      // Given: 準備
      const audioEngine = createFakeAudioEngine({ hasPermission: true });
      const controller = new RecordingController(audioEngine, waveformService);

      // When: 実行
      await controller.startRecording();

      // Then: 検証
      expect(audioEngine.startRecording).toHaveBeenCalledTimes(1);
      expect(controller.getState().status).toBe('recording');
    });

    it('正常系: マイク権限が未確定でもリクエストが許可されれば録音を開始する', async () => {
      // Given: 準備
      const audioEngine = createFakeAudioEngine({
        hasPermission: false,
        requestPermissionResult: true,
      });
      const controller = new RecordingController(audioEngine, waveformService);

      // When: 実行
      await controller.startRecording();

      // Then: 検証
      expect(audioEngine.requestMicrophonePermission).toHaveBeenCalledTimes(
        1
      );
      expect(controller.getState().status).toBe('recording');
    });

    it('異常系: マイク権限が拒否されている場合PermissionDeniedErrorをスローする', async () => {
      // Given: 準備
      const audioEngine = createFakeAudioEngine({
        hasPermission: false,
        requestPermissionResult: false,
      });
      const controller = new RecordingController(audioEngine, waveformService);

      // When/Then: 実行と検証
      await expect(controller.startRecording()).rejects.toThrow(
        PermissionDeniedError
      );
      expect(audioEngine.startRecording).not.toHaveBeenCalled();
    });

    it('正常系: 新規録音開始時に前回の録音ファイルを破棄する', async () => {
      // Given: 準備
      const audioEngine = createFakeAudioEngine({ hasPermission: true });
      const controller = new RecordingController(audioEngine, waveformService);
      await controller.startRecording();
      await controller.stopRecording();

      // When: 実行(再度録音開始)
      await controller.startRecording();

      // Then: 検証
      expect(audioEngine.deleteFile).toHaveBeenCalledWith(
        'file://recordings/current.m4a'
      );
    });

    it('正常系: discardCurrent()で前回録音の再生位置購読も解除する', async () => {
      // Given: 準備
      const playbackHandle = createFakePlaybackHandle();
      const audioEngine = createFakeAudioEngine({
        hasPermission: true,
        playbackHandle,
      });
      const controller = new RecordingController(audioEngine, waveformService);
      await controller.startRecording();
      await controller.stopRecording();

      // When: 実行(再度録音開始 → 内部でdiscardCurrent()が呼ばれる)
      await controller.startRecording();

      // Then: 検証
      expect(playbackHandle.unsubscribePosition).toHaveBeenCalledTimes(1);
    });
  });

  describe('stopRecording', () => {
    it('正常系: 録音を停止しRecordingを返し、再生可能な状態にする', async () => {
      // Given: 準備
      const audioEngine = createFakeAudioEngine({ hasPermission: true });
      const controller = new RecordingController(audioEngine, waveformService);
      await controller.startRecording();

      // When: 実行
      const recording = await controller.stopRecording();

      // Then: 検証
      expect(recording.fileUri).toBe('file://recordings/current.m4a');
      expect(recording.durationMs).toBe(5_000);
      expect(recording.waveform).toEqual(DUMMY_WAVEFORM);
      expect(controller.getState()).toMatchObject({
        status: 'idle',
        durationMs: 5_000,
      });
    });

    it('異常系: 録音していない状態でstopRecording()を呼ぶとエラーになる', async () => {
      // Given: 準備
      const audioEngine = createFakeAudioEngine({ hasPermission: true });
      const controller = new RecordingController(audioEngine, waveformService);

      // When/Then: 実行と検証
      await expect(controller.stopRecording()).rejects.toThrow(
        '録音が開始されていません'
      );
    });

    it('正常系: 波形生成がAudioLoadErrorで失敗しても、空の波形でRecordingを返す(自動再生は継続可能)', async () => {
      // Given: 準備(録音は常に.m4aで保存され、WAV専用デコーダーでは
      // 波形生成が失敗する既知の制約を想定。architecture.md参照)
      const audioEngine = createFakeAudioEngine({ hasPermission: true });
      const controller = new RecordingController(audioEngine, waveformService);
      vi.mocked(waveformService.generate).mockRejectedValue(
        new AudioLoadError('波形生成に非対応です', 'file://recordings/current.m4a')
      );
      await controller.startRecording();

      // When: 実行
      const recording = await controller.stopRecording();

      // Then: 検証(録音メタデータ自体は確定し、自動再生できる状態になる)
      expect(recording.waveform).toEqual({ peaks: [], sampleCount: 0 });
      expect(recording.durationMs).toBe(5_000);
      expect(controller.getState()).toMatchObject({
        status: 'idle',
        durationMs: 5_000,
      });
      await expect(controller.play()).resolves.toBeUndefined();
    });

    it('異常系: 波形生成がAudioLoadError以外で失敗した場合は再スローする', async () => {
      // Given: 準備
      const audioEngine = createFakeAudioEngine({ hasPermission: true });
      const controller = new RecordingController(audioEngine, waveformService);
      vi.mocked(waveformService.generate).mockRejectedValue(
        new Error('予期しない内部エラー')
      );
      await controller.startRecording();

      // When/Then: 実行と検証
      await expect(controller.stopRecording()).rejects.toThrow(
        '予期しない内部エラー'
      );
    });
  });

  describe('play/pause', () => {
    it('正常系: 停止後の録音を再生・一時停止できる', async () => {
      // Given: 準備
      const playbackHandle = createFakePlaybackHandle();
      const audioEngine = createFakeAudioEngine({
        hasPermission: true,
        playbackHandle,
      });
      const controller = new RecordingController(audioEngine, waveformService);
      await controller.startRecording();
      await controller.stopRecording();

      // When: 実行
      await controller.play();

      // Then: 検証
      expect(playbackHandle.play).toHaveBeenCalledTimes(1);
      expect(controller.getState().status).toBe('playing');

      // When: 実行
      await controller.pause();

      // Then: 検証
      expect(playbackHandle.pause).toHaveBeenCalledTimes(1);
      expect(controller.getState().status).toBe('paused');
    });

    it('異常系: 録音がない状態でplay()を呼ぶとTrackNotLoadedErrorになる', async () => {
      // Given: 準備
      const audioEngine = createFakeAudioEngine({ hasPermission: true });
      const controller = new RecordingController(audioEngine, waveformService);

      // When/Then: 実行と検証
      await expect(controller.play()).rejects.toThrow(TrackNotLoadedError);
      await expect(controller.play()).rejects.toThrow(
        '再生できる録音がありません'
      );
    });
  });

  describe('最後まで再生後の挙動', () => {
    it('正常系: ネイティブ側の完了イベント(didJustFinish相当)で自動的に一時停止状態になり位置バーも先頭に戻る', async () => {
      // Given: 準備(録音を再生中)
      const playbackHandle = createFakePlaybackHandle();
      const audioEngine = createFakeAudioEngine({
        hasPermission: true,
        playbackHandle,
      });
      const controller = new RecordingController(audioEngine, waveformService);
      await controller.startRecording();
      await controller.stopRecording();
      await controller.play();

      // When: 実行(終端に到達)
      playbackHandle.emitFinished();

      // Then: 検証(再度再生する前でも位置バーは先頭に戻る)
      expect(controller.getState()).toMatchObject({
        status: 'paused',
        positionMs: 0,
      });
    });

    it('正常系: 終端到達後に再生を押すと先頭にシークしてから再生する', async () => {
      // Given: 準備(終端到達で一時停止済み)
      const playbackHandle = createFakePlaybackHandle();
      const audioEngine = createFakeAudioEngine({
        hasPermission: true,
        playbackHandle,
      });
      const controller = new RecordingController(audioEngine, waveformService);
      await controller.startRecording();
      await controller.stopRecording();
      await controller.play();
      playbackHandle.emitFinished();
      vi.mocked(playbackHandle.seekTo).mockClear();
      vi.mocked(playbackHandle.play).mockClear();

      // When: 実行
      await controller.play();

      // Then: 検証(先頭シーク→再生の順で呼ばれ、状態も更新される)
      expect(playbackHandle.seekTo).toHaveBeenCalledWith(0);
      expect(playbackHandle.play).toHaveBeenCalledTimes(1);
      expect(controller.getState()).toMatchObject({
        status: 'playing',
        positionMs: 0,
      });
    });
  });

  describe('seekTo / seekBy', () => {
    it('正常系: seekTo()で指定位置に移動する', async () => {
      // Given: 準備
      const audioEngine = createFakeAudioEngine({ hasPermission: true });
      const controller = new RecordingController(audioEngine, waveformService);
      await controller.startRecording();
      await controller.stopRecording();

      // When: 実行(durationMsは5,000)
      await controller.seekTo(3_000);

      // Then: 検証
      expect(controller.getState().positionMs).toBe(3_000);
    });

    it('境界値: seekTo()でdurationMsを超える値を指定するとdurationMsにクランプされる', async () => {
      // Given: 準備
      const audioEngine = createFakeAudioEngine({ hasPermission: true });
      const controller = new RecordingController(audioEngine, waveformService);
      await controller.startRecording();
      await controller.stopRecording();

      // When: 実行
      await controller.seekTo(999_999);

      // Then: 検証
      expect(controller.getState().positionMs).toBe(5_000);
    });

    it('正常系: seekBy()で現在位置から±10秒移動する', async () => {
      // Given: 準備
      const audioEngine = createFakeAudioEngine({ hasPermission: true });
      const controller = new RecordingController(audioEngine, waveformService);
      await controller.startRecording();
      await controller.stopRecording();
      await controller.seekTo(4_000);

      // When: 実行(巻き戻し。5,000msの録音のため下限0にクランプされる)
      await controller.seekBy(-10_000);

      // Then: 検証
      expect(controller.getState().positionMs).toBe(0);
    });

    it('異常系: 再生可能な録音がない状態でseekTo()を呼ぶとTrackNotLoadedErrorになる', async () => {
      // Given: 準備
      const audioEngine = createFakeAudioEngine({ hasPermission: true });
      const controller = new RecordingController(audioEngine, waveformService);

      // When/Then: 実行と検証
      await expect(controller.seekTo(1_000)).rejects.toThrow(
        TrackNotLoadedError
      );
    });
  });

  describe('onStateChange', () => {
    it('正常系: 状態変化を購読でき、unsubscribeで解除できる', async () => {
      // Given: 準備
      const audioEngine = createFakeAudioEngine({ hasPermission: true });
      const controller = new RecordingController(audioEngine, waveformService);
      const listener = vi.fn();
      const unsubscribe = controller.onStateChange(listener);

      // When: 実行
      await controller.startRecording();
      expect(listener).toHaveBeenCalled();
      listener.mockClear();
      unsubscribe();
      await controller.stopRecording();

      // Then: 検証(unsubscribe後は呼ばれない)
      expect(listener).not.toHaveBeenCalled();
    });
  });
});
