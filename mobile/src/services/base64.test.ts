import { describe, it, expect } from 'vitest';
import { decodeBase64 } from './base64';

function encode(bytes: number[]): string {
  return Buffer.from(bytes).toString('base64');
}

describe('decodeBase64', () => {
  it.each([
    [[]],
    [[0]],
    [[255, 1]],
    [[0, 128, 255]],
    [Array.from({ length: 1000 }, (_, i) => (i * 37) % 256)],
  ])('正常系: パディングの有無にかかわらず元のバイト列に戻る(%#)', (bytes) => {
    // Given: 準備
    const input = encode(bytes);

    // When: 実行
    const result = decodeBase64(input);

    // Then: 検証
    expect(Array.from(result)).toEqual(bytes);
  });

  it('異常系: 長さが4の倍数でない場合はエラー', () => {
    expect(() => decodeBase64('abc')).toThrow('Invalid base64 length');
  });

  it('異常系: base64 以外の文字を含む場合はエラー', () => {
    expect(() => decodeBase64('ab!d')).toThrow('Invalid base64 character');
    expect(() => decodeBase64('abあd')).toThrow('Invalid base64 character');
  });
});
