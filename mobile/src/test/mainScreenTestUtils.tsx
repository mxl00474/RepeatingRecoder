import { vi } from 'vitest';
import TestRenderer, { act } from 'react-test-renderer';
import type {
  AudioEngine,
  PlaybackHandle,
  RecordingSession,
} from '../controllers/AudioEngine';
import type { AudioDecoder } from '../services/AudioDecoder';

// MainScreen の統合テスト(`screens/*.integration.test.tsx`)で共通に使う
// 偽の Audio Engine・デコーダーと操作ヘルパー。

export function createFakePlaybackHandle(): PlaybackHandle {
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

export function createFakeRecordingSession(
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

export function createFakeAudioEngine(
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

export function createFakeDecoder(): AudioDecoder {
  return {
    decode: vi.fn().mockResolvedValue(Array.from({ length: 300 }, () => 0.5)),
  };
}

export async function pressAsync(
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
export function findWaveformContainer(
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
