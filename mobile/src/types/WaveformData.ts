/** 波形表示用に間引き・正規化済みの振幅データ。 */
export interface WaveformData {
  /** 0.0〜1.0に正規化した振幅値の配列(表示解像度に応じて間引き済み)。 */
  peaks: number[];
  /** peaksの要素数(=画面上の波形バーの本数)。 */
  sampleCount: number;
}
