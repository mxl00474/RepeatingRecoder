export type PlaybackStatus = 'idle' | 'playing' | 'paused' | 'stopped';

/** PRDで定義された4段階の再生速度。 */
export type PlaybackRate = 0.5 | 0.75 | 1.0 | 1.25;

/** 選択可能な再生速度の一覧(UIの速度選択肢・設定値として利用)。 */
export const PLAYBACK_RATES: readonly PlaybackRate[] = [0.5, 0.75, 1.0, 1.25];

/** 早送り/巻き戻しの単位(±10秒、PRD要件)。 */
export const SEEK_STEP_MS = 10_000;

/** 練習音声の再生状態(`PracticePlaybackController` 専用)。 */
export interface PlaybackState {
  status: PlaybackStatus;
  /** 現在の再生位置(ミリ秒)。 */
  positionMs: number;
  /** 対象音声の総時間(ミリ秒)。 */
  durationMs: number;
  playbackRate: PlaybackRate;
}
