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
import { meteringToAmplitude } from '../services/meteringAmplitude';

/** 音声のロード完了(durationが確定するまで)を待つ最大時間。 */
const LOAD_TIMEOUT_MS = 5_000;
const POLL_INTERVAL_MS = 50;

/**
 * 再生位置の通知間隔。`playbackStatusUpdate` イベントの発火頻度・信頼性は
 * 音声ソースによって差が出うるため、`player.currentTime` を定期的にポーリング
 * して位置を通知する方式に統一する(練習音声・録音再生の両方で同じ確実な
 * 方式を使うことで、位置バーが更新されない事象を避ける)。
 */
const POSITION_UPDATE_INTERVAL_MS = 100;

/**
 * 録音中の振幅値(メータリング)のポーリング間隔。`recordingStatusUpdate`
 * イベントのペイロード(`RecordingStatus`)にはメータリング値が含まれないため、
 * `recorder.getStatus()`(`RecorderState.metering`)を定期的にポーリングする。
 *
 * 波形バーの本数(`TARGET_WAVEFORM_SAMPLE_COUNT`)をいくら増やしても、
 * 元となる振幅データの点数がこの間隔で決まる(例: 100msだと5秒の録音で
 * 約50点しか取得できない)ため、短い録音の波形が粗く見える原因になっていた
 * (PR #10レビュー)。間隔を短縮し、実データの解像度自体を上げる。
 */
const METERING_POLL_INTERVAL_MS = 30;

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
      const intervalId = setInterval(() => {
        if (player.isLoaded) {
          listener(Math.round(player.currentTime * 1000));
        }
      }, POSITION_UPDATE_INTERVAL_MS);
      return () => clearInterval(intervalId);
    },
    onPlaybackFinished: (listener) => {
      const subscription = player.addListener(
        'playbackStatusUpdate',
        (status) => {
          if (status.didJustFinish) listener();
        }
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
    const recorder = new AudioModule.AudioRecorder({
      ...RecordingPresets.HIGH_QUALITY,
      isMeteringEnabled: true,
    });
    await recorder.prepareToRecordAsync();
    recorder.record();

    // 録音音声(.m4a)はファイルデコード方式だとAndroidでAAC系コーデックの
    // 一部がデコードに失敗する既知の制約があるため(Issue #3、実機検証で
    // 判明)、録音中のメータリング値(`recorder.getStatus().metering`)を
    // ポーリングして波形用の振幅データを収集しておく。
    const amplitudes: number[] = [];
    const meteringIntervalId = setInterval(() => {
      const { metering } = recorder.getStatus();
      if (typeof metering === 'number') {
        amplitudes.push(meteringToAmplitude(metering));
      }
    }, METERING_POLL_INTERVAL_MS);

    return {
      stop: async () => {
        // `recorder.stop()` を呼んだ後は `currentTime` がリセットされうるため、
        // 停止前(録音がまだアクティブな間)に経過時間を読み取っておく。
        // 停止後に読むと常に0になり、`durationMs > 0` を条件とする再生系
        // コントロールの表示判定(`hasRecording`)が成立しなくなる。
        const durationMs = Math.round(recorder.currentTime * 1000);
        await recorder.stop();
        clearInterval(meteringIntervalId);
        return {
          fileUri: recorder.uri ?? '',
          durationMs,
          amplitudes,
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
