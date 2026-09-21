/**
 * 音声ファイルをデコードし、生の振幅サンプル列(間引き前)を取得する
 * インターフェース。`WaveformService` が依存する。
 */
export interface AudioDecoder {
  decode(fileUri: string): Promise<number[]>;
}
