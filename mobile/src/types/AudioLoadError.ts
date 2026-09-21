/** 音声ファイルの読み込み・デコードに失敗した場合にスローするエラー。 */
export class AudioLoadError extends Error {
  constructor(
    message: string,
    public fileUri: string,
    public cause?: Error
  ) {
    super(message);
    this.name = 'AudioLoadError';
  }
}
