import { describe, it, expect } from 'vitest';
import { generateId } from './generateId';

const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('generateId', () => {
  it('正常系: UUID v4形式の文字列を返す', () => {
    // When: 実行
    const id = generateId();

    // Then: 検証
    expect(id).toMatch(UUID_V4_PATTERN);
  });

  it('正常系: 呼び出しごとに異なる値を返す', () => {
    // When: 実行
    const ids = Array.from({ length: 20 }, () => generateId());

    // Then: 検証
    expect(new Set(ids).size).toBe(ids.length);
  });
});
