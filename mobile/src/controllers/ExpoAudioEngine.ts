import {
  AudioModule,
  createAudioPlayer,
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
  RecordingPresets,
  setAudioModeAsync,
  type AudioPlayer,
} from 'expo-audio';
import { File } from 'expo-file-system';
import type {
  AudioEngine,
  PlaybackHandle,
  RecordingSession,
} from './AudioEngine';
import type { PlaybackRate } from '../types/PlaybackState';

/** 音声のロード完了(durationが確定するまで)を待つ最大時間。 */
const LOAD_TIMEOUT_MS = 5_000;
const POLL_INTERVAL_MS = 50;

async function waitUntilLoaded(player: AudioPlayer): Promise<void> {
  const startedAt = Date.now();
  while (!player.isLoaded) {
    if (Date.now() - startedAt > LOAD_TIMEOUT_MS) {
      throw new Error('音声の読み込みがタイムアウトしました');
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

function toPlaybackHandle(player: AudioPlayer): PlaybackHandle {
  return {
    play: async () => {
      player.play();
    },
    pause: async () => {
      player.pause();
    },
    seekTo: async (positionMs: number) => {
      await player.seekTo(positionMs / 1000);
    },
    setPlaybackRate: async (rate: PlaybackRate) => {
      player.setPlaybackRate(rate);
    },
    onPositionChange: (listener) => {
      const subscription = player.addListener(
        'playbackStatusUpdate',
        (status) => listener(Math.round(status.currentTime * 1000))
      );
      return () => subscription.remove();
    },
    unload: async () => {
      player.remove();
    },
  };
}

/**
 * `AudioEngine` のexpo-audio/expo-file-systemによる本番実装。
 *
 * 実機/シミュレータでの動作確認ができないCLIサンドボックス環境では
 * ネイティブ呼び出しを検証できないため、vitestのカバレッジ対象から除外して
 * いる(`vitest.config.ts` 参照)。ロジックを持たない配線コードに留め、
 * 状態管理・分岐は `PracticePlaybackController` / `RecordingController` 側に
 * 集約している。
 */
export class ExpoAudioEngine implements AudioEngine {
  async loadForPlayback(
    fileUri: string
  ): Promise<{ handle: PlaybackHandle; durationMs: number }> {
    await setAudioModeAsync({
      allowsRecording: false,
      playsInSilentMode: true,
    });
    const player = createAudioPlayer({ uri: fileUri });
    await waitUntilLoaded(player);

    return {
      handle: toPlaybackHandle(player),
      durationMs: Math.round(player.duration * 1000),
    };
  }

  async hasMicrophonePermission(): Promise<boolean> {
    const { granted } = await getRecordingPermissionsAsync();
    return granted;
  }

  async requestMicrophonePermission(): Promise<boolean> {
    const { granted } = await requestRecordingPermissionsAsync();
    return granted;
  }

  async startRecording(): Promise<RecordingSession> {
    await setAudioModeAsync({
      allowsRecording: true,
      playsInSilentMode: true,
    });
    const recorder = new AudioModule.AudioRecorder(
      RecordingPresets.HIGH_QUALITY
    );
    await recorder.prepareToRecordAsync();
    recorder.record();

    return {
      stop: async () => {
        await recorder.stop();
        return {
          fileUri: recorder.uri ?? '',
          durationMs: Math.round(recorder.currentTime * 1000),
        };
      },
      onDurationChange: (listener) => {
        const subscription = recorder.addListener(
          'recordingStatusUpdate',
          () => listener(Math.round(recorder.currentTime * 1000))
        );
        return () => subscription.remove();
      },
    };
  }

  async deleteFile(fileUri: string): Promise<void> {
    const file = new File(fileUri);
    if (file.exists) {
      file.delete();
    }
  }
}
