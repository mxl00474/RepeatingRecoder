/**
 * WAV(RIFF/PCM)ファイルのバイト列から、フレームごとの振幅値(0.0〜1.0、
 * 各チャンネルの絶対値の最大)を抽出する純粋関数。
 *
 * `AudioDecoder` の実装(`ExpoAudioDecoder`)から利用される。バイト列の解析
 * のみを行う純粋なロジックのため、実機なしでも決定的にユニットテストできる。
 *
 * 対応形式: 非圧縮PCM(8bit符号なし整数 / 16bit符号付き整数)のみ。
 * MP3/AAC等の圧縮フォーマットは非対応(呼び出し元でエラーとして扱う)。
 */
export function parseWavPcmAmplitudes(bytes: Uint8Array): number[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (bytes.length < 12 || readAscii(view, 0, 4) !== 'RIFF' || readAscii(view, 8, 4) !== 'WAVE') {
    throw new Error('有効なWAVファイルではありません');
  }

  let numChannels = 1;
  let bitsPerSample = 16;
  let dataOffset = -1;
  let dataSize = 0;

  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const chunkId = readAscii(view, offset, 4);
    const chunkSize = view.getUint32(offset + 4, true);
    const chunkBodyOffset = offset + 8;

    if (chunkId === 'fmt ') {
      numChannels = view.getUint16(chunkBodyOffset + 2, true);
      bitsPerSample = view.getUint16(chunkBodyOffset + 14, true);
    } else if (chunkId === 'data') {
      dataOffset = chunkBodyOffset;
      dataSize = Math.min(chunkSize, bytes.length - chunkBodyOffset);
    }

    // チャンクサイズは偶数バイトにパディングされる(RIFF仕様)
    offset = chunkBodyOffset + chunkSize + (chunkSize % 2);
  }

  if (dataOffset < 0) {
    throw new Error('WAVファイルにdataチャンクが見つかりません');
  }

  if (bitsPerSample === 16) {
    return extractAmplitudes16Bit(view, dataOffset, dataSize, numChannels);
  }
  if (bitsPerSample === 8) {
    return extractAmplitudes8Bit(view, dataOffset, dataSize, numChannels);
  }
  throw new Error(`非対応のビット深度です: ${bitsPerSample}bit`);
}

function readAscii(view: DataView, offset: number, length: number): string {
  let result = '';
  for (let i = 0; i < length; i++) {
    result += String.fromCharCode(view.getUint8(offset + i));
  }
  return result;
}

function extractAmplitudes16Bit(
  view: DataView,
  dataOffset: number,
  dataSize: number,
  numChannels: number
): number[] {
  const bytesPerSample = 2;
  const frameSize = bytesPerSample * numChannels;
  const frameCount = Math.floor(dataSize / frameSize);
  const amplitudes: number[] = [];

  for (let frame = 0; frame < frameCount; frame++) {
    let peak = 0;
    for (let channel = 0; channel < numChannels; channel++) {
      const sampleOffset =
        dataOffset + frame * frameSize + channel * bytesPerSample;
      const sample = view.getInt16(sampleOffset, true);
      const amplitude = Math.abs(sample) / 32768;
      if (amplitude > peak) peak = amplitude;
    }
    amplitudes.push(peak);
  }

  return amplitudes;
}

function extractAmplitudes8Bit(
  view: DataView,
  dataOffset: number,
  dataSize: number,
  numChannels: number
): number[] {
  const frameSize = numChannels;
  const frameCount = Math.floor(dataSize / frameSize);
  const amplitudes: number[] = [];

  for (let frame = 0; frame < frameCount; frame++) {
    let peak = 0;
    for (let channel = 0; channel < numChannels; channel++) {
      const sampleOffset = dataOffset + frame * frameSize + channel;
      const sample = view.getUint8(sampleOffset); // 0〜255、128が無音
      const amplitude = Math.abs(sample - 128) / 128;
      if (amplitude > peak) peak = amplitude;
    }
    amplitudes.push(peak);
  }

  return amplitudes;
}
