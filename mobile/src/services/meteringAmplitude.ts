/**
 * expo-audioの録音メータリング値(dBFS、`isMeteringEnabled`使用時に
 * `recordingStatusUpdate`イベントで得られる。通常-160(無音)〜0(最大)の範囲)を、
 * 波形表示用の線形振幅値(0.0〜1.0)に変換する純粋関数。
 *
 * 録音音声(常に圧縮コーデックの.m4a)の波形生成に`react-native-audio-api`の
 * ファイルデコード方式を使うと、Android上でAAC系コーデックの一部が
 * `FFmpegDecoder::openCodec failed: decoder not found` で失敗する既知の制約が
 * あるため(Issue #3対応、実機検証で判明)、録音音声のみ録音中のリアルタイム
 * メータリング値から波形を生成する方式に変更した。
 */
export function meteringToAmplitude(decibels: number): number {
  if (!Number.isFinite(decibels)) {
    return 0;
  }
  const amplitude = Math.pow(10, decibels / 20);
  return Math.min(Math.max(amplitude, 0), 1);
}
