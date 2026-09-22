import type { AudioEngine, PlaybackHandle } from './AudioEngine';
import type { WaveformService } from '../services/WaveformService';
import type { PracticeTrack } from '../types/PracticeTrack';
import type { PlaybackRate, PlaybackState } from '../types/PlaybackState';
import { SEEK_STEP_MS } from '../types/PlaybackState';
import type { WaveformData } from '../types/WaveformData';
import { EMPTY_WAVEFORM } from '../types/WaveformData';
import { AudioLoadError } from '../types/AudioLoadError';
import { TrackNotLoadedError } from '../types/TrackNotLoadedError';
import { generateId } from '../services/generateId';

/** 波形バーの表示本数(`functional-design.md`「アルゴリズム設計」の例に準拠)。 */
const TARGET_WAVEFORM_SAMPLE_COUNT = 150;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * 練習用音声の読み込み・再生/一時停止/シーク/速度変更を制御するコントローラー
 * (`functional-design.md` のインターフェース定義に準拠)。
 */
export class PracticePlaybackController {
  private handle: PlaybackHandle | null = null;
  private unsubscribePosition: (() => void) | null = null;
  private unsubscribeFinished: (() => void) | null = null;
  /** 最後まで再生し終えたか(次回のplay()でネイティブ側を先頭にシークし直す必要があるかの判定用)。 */
  private finishedAtEnd = false;
  private state: PlaybackState = {
    status: 'idle',
    positionMs: 0,
    durationMs: 0,
    playbackRate: 1.0,
  };
  private readonly listeners = new Set<(state: PlaybackState) => void>();

  constructor(
    private readonly audioEngine: AudioEngine,
    private readonly waveformService: WaveformService
  ) {}

  async load(fileUri: string): Promise<PracticeTrack> {
    await this.unloadCurrentHandle();

    const { handle, durationMs } =
      await this.audioEngine.loadForPlayback(fileUri);
    this.handle = handle;
    this.unsubscribePosition = handle.onPositionChange((positionMs) => {
      this.updateState({ positionMs });
    });
    // 最後まで再生し終えたら一時停止状態に戻し、位置バーも先頭に戻す(PRD
    // 「最後まで再生完了後は一旦停止し、再度再生ボタンで先頭から再生できる」
    // 要件に対応)。`currentTime`のポーリング値が必ずしも`duration`と正確に
    // 一致するとは限らないため、位置の比較ではなくネイティブ側の完了イベント
    // (`didJustFinish`)を根拠にする。
    this.unsubscribeFinished = handle.onPlaybackFinished(() => {
      this.finishedAtEnd = true;
      this.updateState({ status: 'paused', positionMs: 0 });
    });

    let waveform: WaveformData;
    try {
      waveform = await this.waveformService.generate(
        fileUri,
        TARGET_WAVEFORM_SAMPLE_COUNT
      );
    } catch (error) {
      if (!(error instanceof AudioLoadError)) {
        // 波形生成以外の予期しない失敗では、確保済みのネイティブリソースを
        // リークさせないよう明示的に解放してから呼び出し元に伝播する。
        await this.unloadCurrentHandle();
        throw error;
      }
      // 音声自体の読み込み・再生には成功しているため、波形生成のみの失敗
      // (例: MP3/M4Aなど`ExpoAudioDecoder`が未対応のコーデック)で
      // 再生機能全体を止めない。空の波形で処理を継続する。
      waveform = EMPTY_WAVEFORM;
    }

    this.state = {
      status: 'idle',
      positionMs: 0,
      durationMs,
      playbackRate: 1.0,
    };
    this.notify();

    return {
      id: generateId(),
      fileUri,
      durationMs,
      waveform,
      loadedAt: new Date(),
    };
  }

  async play(): Promise<void> {
    const handle = this.requireHandle();
    // 最後まで再生し終えた状態からの再生は、先頭にシークしてから開始する。
    if (this.finishedAtEnd) {
      await handle.seekTo(0);
      this.finishedAtEnd = false;
    }
    await handle.play();
    this.updateState({ status: 'playing' });
  }

  async pause(): Promise<void> {
    const handle = this.requireHandle();
    await handle.pause();
    this.updateState({ status: 'paused' });
  }

  async seekTo(positionMs: number): Promise<void> {
    const handle = this.requireHandle();
    const clamped = clamp(positionMs, 0, this.state.durationMs);
    await handle.seekTo(clamped);
    this.finishedAtEnd = false;
    this.updateState({ positionMs: clamped });
  }

  /** 早送り/巻き戻し(±10秒、PRD要件)。 */
  async seekBy(deltaMs: number): Promise<void> {
    await this.seekTo(this.state.positionMs + deltaMs);
  }

  async setPlaybackRate(rate: PlaybackRate): Promise<void> {
    const handle = this.requireHandle();
    await handle.setPlaybackRate(rate);
    this.updateState({ playbackRate: rate });
  }

  getState(): PlaybackState {
    return { ...this.state };
  }

  onStateChange(listener: (state: PlaybackState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private requireHandle(): PlaybackHandle {
    if (!this.handle) {
      throw new TrackNotLoadedError('practice');
    }
    return this.handle;
  }

  private async unloadCurrentHandle(): Promise<void> {
    this.unsubscribePosition?.();
    this.unsubscribePosition = null;
    this.unsubscribeFinished?.();
    this.unsubscribeFinished = null;
    this.finishedAtEnd = false;
    if (this.handle) {
      await this.handle.unload();
      this.handle = null;
    }
  }

  private updateState(patch: Partial<PlaybackState>): void {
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

export { SEEK_STEP_MS };
