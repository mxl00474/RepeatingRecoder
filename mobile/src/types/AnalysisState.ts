import type { AudioAnalysis } from './AudioAnalysis';
import type { AnalysisError } from './AnalysisError';

/** 音響分析の対象(練習音声/録音音声)。 */
export type AnalysisTarget = 'practice' | 'recording';

export type AnalysisStatus = 'idle' | 'loading' | 'ready' | 'error';

/** ペインの表示モード(`functional-design.md`「表示設定」参照)。 */
export type DisplayMode = 'waveform' | 'spectrogram';

/** スペクトログラムの表示窓の長さ(秒)。null は音声全体。 */
export type SpectrogramWindowSeconds = 1 | 3 | 10 | null;

export const SPECTROGRAM_WINDOW_OPTIONS: readonly SpectrogramWindowSeconds[] = [
  1,
  3,
  10,
  null,
];

/**
 * スペクトログラムの表示方式(`functional-design.md`「表示方式の切り戻し」参照)。
 * - `follow`: 10ms解像度で受け取り、表示窓で拡大して再生位置に追従する(既定)
 * - `fit`: サーバーで表示幅に間引き、音声全体を表示する(当初設計)
 */
export type SpectrogramRenderMode = 'follow' | 'fit';

/** 練習音声・録音音声それぞれの音響分析の状態(`AnalysisController` が保持)。 */
export interface AnalysisState {
  status: AnalysisStatus;
  /** status === 'ready' のときのみ非null。 */
  analysis: AudioAnalysis | null;
  /** status === 'error' のときのみ非null。 */
  error: AnalysisError | null;
}

export const IDLE_ANALYSIS_STATE: AnalysisState = {
  status: 'idle',
  analysis: null,
  error: null,
};
