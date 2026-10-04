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

/** フォルマント1本分の時系列(Hz)。無声・無音区間は null。 */
export type FormantValues = (number | null)[];

/**
 * 解析APIが返す F1/F2/F3 の時系列。
 *
 * `i` 番目の値の時刻は `startMs + i * timeStepMs`。
 */
export interface FormantTrack {
  /** フレーム間隔(ミリ秒、10)。 */
  timeStepMs: number;
  /** 先頭フレームの時刻(ミリ秒)。 */
  startMs: number;
  f1: FormantValues;
  f2: FormantValues;
  f3: FormantValues;
}

/** 音響分析結果(メモリ上のみに保持し、永続化しない)。 */
export interface AudioAnalysis {
  durationMs: number;
  spectrogram: SpectrogramData;
  /** フォルマントを要求しなかった場合・古いAPIの場合は null。 */
  formants: FormantTrack | null;
}
