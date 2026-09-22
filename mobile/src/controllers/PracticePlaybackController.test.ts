import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PracticePlaybackController } from './PracticePlaybackController';
import type { AudioEngine, PlaybackHandle } from './AudioEngine';
import type { WaveformService } from '../services/WaveformService';
import type { WaveformData } from '../types/WaveformData';
import { AudioLoadError } from '../types/AudioLoadError';
import { TrackNotLoadedError } from '../types/TrackNotLoadedError';

const DUMMY_WAVEFORM: WaveformData = { peaks: [0.1, 0.2], sampleCount: 2 };

function createFakeHandle(): PlaybackHandle & {
  emitPosition: (positionMs: number) => void;
  emitFinished: () => void;
} {
  let positionListener: ((positionMs: number) => void) | null = null;
  let finishedListener: (() => void) | null = null;
  return {
    play: vi.fn().mockResolvedValue(undefined),
    pause: vi.fn().mockResolvedValue(undefined),
    seekTo: vi.fn().mockResolvedValue(undefined),
    setPlaybackRate: vi.fn().mockResolvedValue(undefined),
    unload: vi.fn().mockResolvedValue(undefined),
    onPositionChange: vi.fn((listener: (positionMs: number) => void) => {
      positionListener = listener;
      return () => {
        positionListener = null;
      };
    }),
    onPlaybackFinished: vi.fn((listener: () => void) => {
      finishedListener = listener;
      return () => {
        finishedListener = null;
      };
    }),
    emitPosition: (positionMs: number) => positionListener?.(positionMs),
    emitFinished: () => finishedListener?.(),
  };
}

function createFakeAudioEngine(handle: PlaybackHandle, durationMs: number) {
  return {
    loadForPlayback: vi.fn().mockResolvedValue({ handle, durationMs }),
    hasMicrophonePermission: vi.fn(),
    requestMicrophonePermission: vi.fn(),
    startRecording: vi.fn(),
    deleteFile: vi.fn(),
  } satisfies AudioEngine;
}

function createFakeWaveformService(): WaveformService {
  return {
    generate: vi.fn().mockResolvedValue(DUMMY_WAVEFORM),
  } as unknown as WaveformService;
}

describe('PracticePlaybackController', () => {
  let handle: ReturnType<typeof createFakeHandle>;
  let audioEngine: AudioEngine;
  let waveformService: WaveformService;
  let controller: PracticePlaybackController;

  beforeEach(() => {
    handle = createFakeHandle();
    audioEngine = createFakeAudioEngine(handle, 60_000);
    waveformService = createFakeWaveformService();
    controller = new PracticePlaybackController(audioEngine, waveformService);
  });

  describe('load', () => {
    it('正常系: 音声を読み込みPracticeTrackを返し、状態をidleにリセットする', async () => {
      // When: 実行
      const track = await controller.load('file://practice.mp3');

      // Then: 検証
      expect(track.fileUri).toBe('file://practice.mp3');
      expect(track.durationMs).toBe(60_000);
      expect(track.waveform).toEqual(DUMMY_WAVEFORM);
      expect(controller.getState()).toMatchObject({
        status: 'idle',
        positionMs: 0,
        durationMs: 60_000,
        playbackRate: 1.0,
      });
    });

    it('正常系: 再読み込み時は前回のハンドルをunloadする', async () => {
      // Given: 準備
      await controller.load('file://first.mp3');
      const firstHandleUnload = handle.unload;

      // When: 実行
      await controller.load('file://second.mp3');

      // Then: 検証
      expect(firstHandleUnload).toHaveBeenCalledTimes(1);
    });

    it('正常系: 波形生成がAudioLoadErrorで失敗しても、空の波形でPracticeTrackを返す(再生は継続可能)', async () => {
      // Given: 準備(MP3/M4A等、波形デコード未対応のケースを想定)
      vi.mocked(waveformService.generate).mockRejectedValue(
        new AudioLoadError('波形生成に非対応です', 'file://practice.mp3')
      );

      // When: 実行
      const track = await controller.load('file://practice.mp3');

      // Then: 検証(音声自体は読み込み完了しstatusはidle、waveformのみ空)
      expect(track.waveform).toEqual({ peaks: [], sampleCount: 0 });
      expect(track.durationMs).toBe(60_000);
      expect(controller.getState()).toMatchObject({
        status: 'idle',
        durationMs: 60_000,
      });
      expect(handle.unload).not.toHaveBeenCalled();
    });

    it('異常系: 波形生成がAudioLoadError以外で失敗した場合、確保済みハンドルを解放してから再スローする', async () => {
      // Given: 準備
      const unexpectedError = new Error('予期しない内部エラー');
      vi.mocked(waveformService.generate).mockRejectedValue(unexpectedError);

      // When/Then: 実行と検証
      await expect(controller.load('file://practice.mp3')).rejects.toThrow(
        '予期しない内部エラー'
      );
      expect(handle.unload).toHaveBeenCalledTimes(1);
    });
  });

  describe('play/pause', () => {
    it('正常系: play()でstatusがplayingになる', async () => {
      // Given: 準備
      await controller.load('file://practice.mp3');

      // When: 実行
      await controller.play();

      // Then: 検証
      expect(handle.play).toHaveBeenCalledTimes(1);
      expect(controller.getState().status).toBe('playing');
    });

    it('正常系: pause()でstatusがpausedになる', async () => {
      // Given: 準備
      await controller.load('file://practice.mp3');
      await controller.play();

      // When: 実行
      await controller.pause();

      // Then: 検証
      expect(handle.pause).toHaveBeenCalledTimes(1);
      expect(controller.getState().status).toBe('paused');
    });

    it('異常系: 未読み込みでplay()を呼ぶとTrackNotLoadedErrorになる', async () => {
      // When/Then: 実行と検証
      await expect(controller.play()).rejects.toThrow(TrackNotLoadedError);
      await expect(controller.play()).rejects.toThrow(
        '練習音声が選択されていません'
      );
    });
  });

  describe('seekTo / seekBy', () => {
    it('正常系: seekTo()で指定位置に移動する', async () => {
      // Given: 準備
      await controller.load('file://practice.mp3');

      // When: 実行
      await controller.seekTo(30_000);

      // Then: 検証
      expect(handle.seekTo).toHaveBeenCalledWith(30_000);
      expect(controller.getState().positionMs).toBe(30_000);
    });

    it('境界値: seekTo()で0未満を指定すると0にクランプされる', async () => {
      // Given: 準備
      await controller.load('file://practice.mp3');

      // When: 実行
      await controller.seekTo(-5_000);

      // Then: 検証
      expect(handle.seekTo).toHaveBeenCalledWith(0);
      expect(controller.getState().positionMs).toBe(0);
    });

    it('境界値: seekTo()でdurationMsを超える値を指定するとdurationMsにクランプされる', async () => {
      // Given: 準備
      await controller.load('file://practice.mp3');

      // When: 実行
      await controller.seekTo(999_999);

      // Then: 検証
      expect(handle.seekTo).toHaveBeenCalledWith(60_000);
      expect(controller.getState().positionMs).toBe(60_000);
    });

    it('正常系: seekBy()で現在位置から±10秒移動する', async () => {
      // Given: 準備
      await controller.load('file://practice.mp3');
      await controller.seekTo(20_000);

      // When: 実行(早送り)
      await controller.seekBy(10_000);

      // Then: 検証
      expect(controller.getState().positionMs).toBe(30_000);

      // When: 実行(巻き戻し)
      await controller.seekBy(-10_000);

      // Then: 検証
      expect(controller.getState().positionMs).toBe(20_000);
    });
  });

  describe('setPlaybackRate', () => {
    it('正常系: 再生速度を変更する', async () => {
      // Given: 準備
      await controller.load('file://practice.mp3');

      // When: 実行
      await controller.setPlaybackRate(1.25);

      // Then: 検証
      expect(handle.setPlaybackRate).toHaveBeenCalledWith(1.25);
      expect(controller.getState().playbackRate).toBe(1.25);
    });
  });

  describe('onStateChange', () => {
    it('正常系: 状態変化を購読でき、unsubscribeで解除できる', async () => {
      // Given: 準備
      const listener = vi.fn();
      const unsubscribe = controller.onStateChange(listener);

      // When: 実行
      await controller.load('file://practice.mp3');
      expect(listener).toHaveBeenCalled();
      listener.mockClear();
      unsubscribe();
      await controller.play();

      // Then: 検証(unsubscribe後は呼ばれない)
      expect(listener).not.toHaveBeenCalled();
    });

    it('正常系: Audio Engineからの再生位置イベントで状態が更新される', async () => {
      // Given: 準備
      const listener = vi.fn();
      await controller.load('file://practice.mp3');
      controller.onStateChange(listener);

      // When: 実行
      handle.emitPosition(15_000);

      // Then: 検証
      expect(controller.getState().positionMs).toBe(15_000);
      expect(listener).toHaveBeenCalledWith(
        expect.objectContaining({ positionMs: 15_000 })
      );
    });
  });

  describe('最後まで再生後の挙動', () => {
    it('正常系: ネイティブ側の完了イベント(didJustFinish相当)で自動的に一時停止状態になり位置バーも先頭に戻る', async () => {
      // Given: 準備(60秒の音声を再生中)
      await controller.load('file://practice.mp3');
      await controller.play();

      // When: 実行(終端に到達。位置の比較ではなく完了イベントで検知する)
      handle.emitFinished();

      // Then: 検証(再度再生する前でも位置バーは先頭に戻る)
      expect(controller.getState()).toMatchObject({
        status: 'paused',
        positionMs: 0,
      });
    });

    it('正常系: 終端到達後に再生を押すと先頭にシークしてから再生する', async () => {
      // Given: 準備(終端到達で一時停止済み)
      await controller.load('file://practice.mp3');
      await controller.play();
      handle.emitFinished();
      vi.mocked(handle.seekTo).mockClear();
      vi.mocked(handle.play).mockClear();

      // When: 実行
      await controller.play();

      // Then: 検証(先頭シーク→再生の順で呼ばれ、状態も更新される)
      expect(handle.seekTo).toHaveBeenCalledWith(0);
      expect(handle.play).toHaveBeenCalledTimes(1);
      expect(controller.getState()).toMatchObject({
        status: 'playing',
        positionMs: 0,
      });
    });
  });
});
