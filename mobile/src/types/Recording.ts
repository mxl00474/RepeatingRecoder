import type { WaveformData } from './WaveformData';

/**
 * 録音(使い捨て仕様)。
 *
 * MVPでは1つの Recording のみを保持し、次の録音開始時に前回の fileUri を
 * 破棄・削除する(`functional-design.md` の制約参照)。
 */
export interface Recording {
  /** UUID v4(録音のたびに再生成)。 */
  id: string;
  /** 一時保存された録音ファイルのURI。 */
  fileUri: string;
  /** 録音時間(ミリ秒)。 */
  durationMs: number;
  /** 表示用に間引き済みの波形データ。 */
  waveform: WaveformData;
  /** 録音日時。 */
  recordedAt: Date;
}
