import type { PlaybackRate } from '../types/PlaybackState';

/** 再生中の1音声を操作するためのハンドル。 */
export interface PlaybackHandle {
  play(): Promise<void>;
  pause(): Promise<void>;
  seekTo(positionMs: number): Promise<void>;
  setPlaybackRate(rate: PlaybackRate): Promise<void>;
  /** 再生位置の変化を購読する。戻り値は購読解除関数。 */
  onPositionChange(listener: (positionMs: number) => void): () => void;
  /** 最後まで再生し終えたことを購読する。戻り値は購読解除関数。 */
  onPlaybackFinished(listener: () => void): () => void;
  unload(): Promise<void>;
}

/** 録音中のセッションを操作するためのハンドル。 */
export interface RecordingSession {
  /**
   * 録音を停止し、ファイルURI・経過時間に加えて録音中に収集した振幅データ
   * (0.0〜1.0、リアルタイムメータリング由来)を返す。録音音声(.m4a)は
   * ファイルデコード方式だとAndroidでデコード失敗する既知の制約があるため
   * (Issue #3参照)、波形はこの振幅データから生成する。
   */
  stop(): Promise<{ fileUri: string; durationMs: number; amplitudes: number[] }>;
  /** 録音経過時間の変化を購読する。戻り値は購読解除関数。 */
  onDurationChange(listener: (durationMs: number) => void): () => void;
}

/**
 * 音声再生・録音のネイティブ操作を抽象化するインターフェース。
 *
 * コントローラー層(`PracticePlaybackController` / `RecordingController`)は
 * このインターフェースにのみ依存し、具体的なネイティブSDK(expo-audio等)には
 * 依存しない。本番実装は `ExpoAudioEngine`、テストではフェイク実装を注入する
 * (`architecture.md` のレイヤー依存ルールとテスト容易性を両立するための設計)。
 */
export interface AudioEngine {
  /** 音声ファイルを読み込み、再生用ハンドルとdurationMsを返す。 */
  loadForPlayback(
    fileUri: string
  ): Promise<{ handle: PlaybackHandle; durationMs: number }>;

  /** マイク権限の状態を確認する。 */
  hasMicrophonePermission(): Promise<boolean>;

  /**
   * マイク権限をリクエストする。
   *
   * @returns 許可された場合true。iOSは一度拒否すると再度OS標準ダイアログを
   *   表示できないため、falseの場合は呼び出し元が設定画面への導線を表示する
   *   (`functional-design.md`「マイク権限拒否時のフロー」参照)。
   */
  requestMicrophonePermission(): Promise<boolean>;

  /** 録音を開始し、録音セッションのハンドルを返す。 */
  startRecording(): Promise<RecordingSession>;

  /** 録音済みファイルを端末から削除する(使い捨て仕様のクリーンアップ)。 */
  deleteFile(fileUri: string): Promise<void>;
}
