export type PlaybackTarget = 'practice' | 'recording';

/** 練習音声/録音音声が未ロードの状態で再生系操作が呼ばれた場合にスローするエラー。 */
export class TrackNotLoadedError extends Error {
  constructor(public target: PlaybackTarget) {
    super(
      target === 'practice'
        ? '練習音声が選択されていません'
        : '再生できる録音がありません'
    );
    this.name = 'TrackNotLoadedError';
  }
}
