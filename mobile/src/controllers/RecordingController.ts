import type {
  AudioEngine,
  PlaybackHandle,
  RecordingSession,
} from './AudioEngine';
import type { WaveformService } from '../services/WaveformService';
import type { Recording } from '../types/Recording';
import type { RecordingState } from '../types/RecordingState';
import type { WaveformData } from '../types/WaveformData';
import { EMPTY_WAVEFORM } from '../types/WaveformData';
import { AudioLoadError } from '../types/AudioLoadError';
import { PermissionDeniedError } from '../types/PermissionDeniedError';
import { TrackNotLoadedError } from '../types/TrackNotLoadedError';
import { generateId } from '../services/generateId';

/** 波形バーの表示本数(`PracticePlaybackController` と同一値)。 */
const TARGET_WAVEFORM_SAMPLE_COUNT = 150;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * ユーザー発話の録音・録音音声の再生を制御するコントローラー
 * (`functional-design.md` のインターフェース定義に準拠)。
 *
 * MVPでは1つの録音のみを保持する使い捨て仕様: 新規録音開始時に前回の
 * ファイルを破棄する。
 */
export class RecordingController {
  private recordingSession: RecordingSession | null = null;
  private unsubscribeDuration: (() => void) | null = null;
  private playbackHandle: PlaybackHandle | null = null;
  private unsubscribePlaybackPosition: (() => void) | null = null;
  private unsubscribeFinished: (() => void) | null = null;
  /** 最後まで再生し終えたか(次回のplay()でネイティブ側を先頭にシークし直す必要があるかの判定用)。 */
  private finishedAtEnd = false;
  private currentRecording: Recording | null = null;
  private state: RecordingState = {
    status: 'idle',
    positionMs: 0,
    durationMs: 0,
  };
  private readonly listeners = new Set<(state: RecordingState) => void>();

  constructor(
    private readonly audioEngine: AudioEngine,
    private readonly waveformService: WaveformService
  ) {}

  /**
   * 録音を開始する(呼び出し元が事前に練習音声を一時停止させる)。
   *
   * @throws {PermissionDeniedError} マイク権限が拒否されている場合。
   */
  async startRecording(): Promise<void> {
    const hasPermission = await this.audioEngine.hasMicrophonePermission();
    if (!hasPermission) {
      const granted = await this.audioEngine.requestMicrophonePermission();
      if (!granted) {
        throw new PermissionDeniedError('microphone');
      }
    }

    await this.discardCurrent();

    this.recordingSession = await this.audioEngine.startRecording();
    this.unsubscribeDuration = this.recordingSession.onDurationChange(
      (durationMs) => this.updateState({ durationMs })
    );
    this.state = { status: 'recording', positionMs: 0, durationMs: 0 };
    this.notify();
  }

  /**
   * 録音を停止し、録音済みファイルのメタデータを返す(呼び出し元が自動再生を開始する)。
   */
  async stopRecording(): Promise<Recording> {
    if (!this.recordingSession) {
      throw new Error('録音が開始されていません');
    }

    const { fileUri, durationMs } = await this.recordingSession.stop();
    this.unsubscribeDuration?.();
    this.unsubscribeDuration = null;
    this.recordingSession = null;

    let waveform: WaveformData;
    try {
      waveform = await this.waveformService.generate(
        fileUri,
        TARGET_WAVEFORM_SAMPLE_COUNT
      );
    } catch (error) {
      if (!(error instanceof AudioLoadError)) {
        throw error;
      }
      // 録音音声(常にexpo-audioの`RecordingPresets.HIGH_QUALITY`、拡張子.m4a)の
      // 波形生成が失敗した場合。原因の切り分け(実機でのデコード失敗の詳細)が
      // できるよう、Issue #3対応でエラー内容をログに残すようにした。録音の
      // 再生自体は可能なため、波形生成のみの失敗で自動再生フロー全体を止めない。
      console.warn(
        `録音音声の波形生成に失敗しました: ${fileUri}`,
        error.cause ?? error
      );
      waveform = EMPTY_WAVEFORM;
    }

    const recording: Recording = {
      id: generateId(),
      fileUri,
      durationMs,
      waveform,
      recordedAt: new Date(),
    };
    this.currentRecording = recording;

    const { handle } = await this.audioEngine.loadForPlayback(fileUri);
    this.playbackHandle = handle;
    this.unsubscribePlaybackPosition = handle.onPositionChange(
      (positionMs) => this.updateState({ positionMs })
    );
    // 最後まで再生し終えたら一時停止状態に戻し、位置バーも先頭に戻す
    // (`PracticePlaybackController`と同じ方式。`currentTime`のポーリング値は
    // 必ずしも`duration`と正確に一致しないため、位置の比較ではなくネイティブ側の
    // 完了イベント(`didJustFinish`)を根拠にする)。
    this.unsubscribeFinished = handle.onPlaybackFinished(() => {
      this.finishedAtEnd = true;
      this.updateState({ status: 'paused', positionMs: 0 });
    });

    this.state = { status: 'idle', positionMs: 0, durationMs };
    this.notify();

    return recording;
  }

  async play(): Promise<void> {
    const handle = this.requirePlaybackHandle();
    // 最後まで再生し終えた状態からの再生は、先頭にシークしてから開始する。
    if (this.finishedAtEnd) {
      await handle.seekTo(0);
      this.finishedAtEnd = false;
    }
    await handle.play();
    this.updateState({ status: 'playing' });
  }

  async pause(): Promise<void> {
    const handle = this.requirePlaybackHandle();
    await handle.pause();
    this.updateState({ status: 'paused' });
  }

  async seekTo(positionMs: number): Promise<void> {
    const handle = this.requirePlaybackHandle();
    const clamped = clamp(positionMs, 0, this.state.durationMs);
    await handle.seekTo(clamped);
    this.finishedAtEnd = false;
    this.updateState({ positionMs: clamped });
  }

  /** 早送り/巻き戻し(±10秒、練習音声と同一仕様)。 */
  async seekBy(deltaMs: number): Promise<void> {
    await this.seekTo(this.state.positionMs + deltaMs);
  }

  /** 次回録音開始時に内部的に呼ばれる、前回の録音ファイルの破棄。 */
  async discardCurrent(): Promise<void> {
    this.unsubscribePlaybackPosition?.();
    this.unsubscribePlaybackPosition = null;
    this.unsubscribeFinished?.();
    this.unsubscribeFinished = null;
    this.finishedAtEnd = false;
    if (this.playbackHandle) {
      await this.playbackHandle.unload();
      this.playbackHandle = null;
    }
    if (this.currentRecording) {
      await this.audioEngine.deleteFile(this.currentRecording.fileUri);
      this.currentRecording = null;
    }
    this.state = { status: 'idle', positionMs: 0, durationMs: 0 };
    this.notify();
  }

  getState(): RecordingState {
    return { ...this.state };
  }

  onStateChange(listener: (state: RecordingState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private requirePlaybackHandle(): PlaybackHandle {
    if (!this.playbackHandle) {
      throw new TrackNotLoadedError('recording');
    }
    return this.playbackHandle;
  }

  private updateState(patch: Partial<RecordingState>): void {
    this.state = { ...this.state, ...patch };
    this.notify();
  }

  private notify(): void {
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}
