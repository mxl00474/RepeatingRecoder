export type RecordingStatus = 'idle' | 'recording' | 'playing' | 'paused';

/**
 * 録音・録音再生の状態(`RecordingController` 専用)。
 *
 * 録音中は再生とは異なる状態(`recording`)を持つため、`PlaybackState` とは
 * 別の型として定義する(`functional-design.md` 参照)。
 */
export interface RecordingState {
  status: RecordingStatus;
  /** 録音済み音声の再生位置(録音中は常に0)。 */
  positionMs: number;
  /** 録音時間(録音中は経過時間としてリアルタイム更新、録音後は確定値)。 */
  durationMs: number;
}
