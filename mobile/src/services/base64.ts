const ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const LOOKUP = (() => {
  const table = new Int16Array(128).fill(-1);
  for (let i = 0; i < ALPHABET.length; i++) {
    table[ALPHABET.charCodeAt(i)] = i;
  }
  return table;
})();

/**
 * base64 文字列をバイト列にデコードする。
 *
 * React Native(Hermes)の型定義には `atob` がなく、スペクトログラム
 * (60秒で約77万バイト)を文字列経由で変換すると遅いため、ルックアップ
 * テーブルで直接 `Uint8Array` に変換する。
 *
 * @throws {Error} base64 として不正な文字・長さの場合
 */
export function decodeBase64(input: string): Uint8Array {
  if (input.length % 4 !== 0) {
    throw new Error('Invalid base64 length');
  }
  const padding = input.endsWith('==') ? 2 : input.endsWith('=') ? 1 : 0;
  const output = new Uint8Array((input.length / 4) * 3 - padding);

  let outIndex = 0;
  for (let i = 0; i < input.length; i += 4) {
    const a = sextet(input, i);
    const b = sextet(input, i + 1);
    const c = input[i + 2] === '=' ? 0 : sextet(input, i + 2);
    const d = input[i + 3] === '=' ? 0 : sextet(input, i + 3);
    const chunk = (a << 18) | (b << 12) | (c << 6) | d;
    output[outIndex++] = (chunk >> 16) & 0xff;
    if (outIndex < output.length) output[outIndex++] = (chunk >> 8) & 0xff;
    if (outIndex < output.length) output[outIndex++] = chunk & 0xff;
  }
  return output;
}

function sextet(input: string, index: number): number {
  const code = input.charCodeAt(index);
  const value = code < 128 ? LOOKUP[code] : -1;
  if (value < 0) {
    throw new Error(`Invalid base64 character at ${index}`);
  }
  return value;
}
