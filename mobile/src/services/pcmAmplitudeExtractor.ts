/**
 * デコード済みPCMバッファ(`react-native-audio-api`の`AudioBuffer`)から、
 * フレームごとの振幅値(0.0〜1.0、各チャンネルの絶対値の最大)を抽出する純粋関数。
 *
 * `ExpoAudioDecoder`のMP3/M4A(圧縮コーデック)デコード経路から利用される。
 * ライブラリの型に直接依存せず、必要最小限の構造(`numberOfChannels`/
 * `getChannelData`)のみを引数の型として定義しているため、実機なしでも
 * 決定的にユニットテストできる。
 */
export interface DecodedAudioBuffer {
  numberOfChannels: number;
  getChannelData(channel: number): Float32Array;
}

export function extractAmplitudesFromAudioBuffer(
  audioBuffer: DecodedAudioBuffer
): number[] {
  const { numberOfChannels } = audioBuffer;
  if (numberOfChannels <= 0) {
    return [];
  }

  const channelData: Float32Array[] = [];
  for (let channel = 0; channel < numberOfChannels; channel++) {
    channelData.push(audioBuffer.getChannelData(channel));
  }

  // AudioBufferの仕様上、全チャンネルは同じ長さを持つため先頭チャンネルの
  // 長さを基準にする。
  const frameCount = channelData[0].length;
  const amplitudes: number[] = [];

  for (let frame = 0; frame < frameCount; frame++) {
    let peak = 0;
    for (const data of channelData) {
      const amplitude = Math.abs(data[frame]);
      if (amplitude > peak) peak = amplitude;
    }
    amplitudes.push(peak);
  }

  return amplitudes;
}
