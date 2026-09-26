/** 音響分析の失敗の種類(`functional-design.md`「エラーハンドリング」参照)。 */
export type AnalysisErrorCode =
  | 'network'
  | 'timeout'
  | 'cancelled'
  | 'unauthorized'
  | 'fileTooLarge'
  | 'audioTooLong'
  | 'audioTooShort'
  | 'unsupportedAudio'
  | 'server';

/** 音響分析(解析APIの呼び出し)に失敗した場合のエラー。 */
export class AnalysisError extends Error {
  constructor(
    readonly code: AnalysisErrorCode,
    message: string
  ) {
    super(message);
    this.name = 'AnalysisError';
  }
}
