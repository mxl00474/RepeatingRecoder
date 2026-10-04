/** 周波数軸の種類(`functional-design.md`「API設計」参照)。 */
export type FrequencyScale = 'log' | 'linear';

/** 解析APIが返す、表示用に量子化済みのスペクトログラム。 */
export interface SpectrogramData {
  /** 時間方向の列数(既定は10ms間隔)。 */
  timeFrames: number;
  /** 周波数方向の行数(128)。 */
  freqBins: number;
  frequencyScale: FrequencyScale;
  /** 最下行の中心周波数(log: 100Hz、linear: 0Hz)。 */
  minFrequencyHz: number;
  /** 最上行の中心周波数(log: 8000Hz、linear: 5000Hz)。 */
  maxFrequencyHz: number;
  /** 1列あたりの時間(ミリ秒)。 */
  frameDurationMs: number;
  /** 値0に対応するdB(-80)。 */
  dbFloor: number;
  /** freqBins行×timeFrames列(行優先)。行0が最高周波数。0〜255。 */
  values: Uint8Array;
}

/**
 * 音響分析結果(メモリ上のみに保持し、永続化しない)。
 *
 * Phase 2 でフォルマントの時系列(`formants`)を追加する。
 */
export interface AudioAnalysis {
  durationMs: number;
  spectrogram: SpectrogramData;
}
