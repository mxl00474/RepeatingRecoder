import type { WaveformData } from './WaveformData';

/** 練習用音声(お手本)。 */
export interface PracticeTrack {
  /** UUID v4。 */
  id: string;
  /** 端末内の音声ファイルURI。 */
  fileUri: string;
  /** 音声の総再生時間(ミリ秒)。 */
  durationMs: number;
  /** 表示用に間引き済みの波形データ。 */
  waveform: WaveformData;
  /** 読み込み日時。 */
  loadedAt: Date;
}
