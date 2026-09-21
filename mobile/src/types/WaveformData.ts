/** 波形表示用に間引き・正規化済みの振幅データ。 */
export interface WaveformData {
  /** 0.0〜1.0に正規化した振幅値の配列(表示解像度に応じて間引き済み)。 */
  peaks: number[];
  /** peaksの要素数(=画面上の波形バーの本数)。 */
  sampleCount: number;
}

/**
 * 波形が生成できない場合のプレースホルダー。
 *
 * 音声自体の読み込み・再生には成功したが波形生成のみが失敗した場合
 * (例: `ExpoAudioDecoder` が非対応の圧縮コーデックだった場合)に、
 * 再生機能を止めずに処理を継続するためのフォールバック値として使う。
 */
export const EMPTY_WAVEFORM: WaveformData = { peaks: [], sampleCount: 0 };
