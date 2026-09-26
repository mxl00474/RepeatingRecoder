import { describe, it, expect, vi } from 'vitest';
import TestRenderer, { act } from 'react-test-renderer';
import type { GestureResponderEvent } from 'react-native';
import {
  useSeekResponder,
  type SeekResponderHandlers,
} from './useSeekResponder';

function renderHook(
  onSeek: ((ms: number) => void) | undefined,
  width: number,
  xToPositionMs: (x: number) => number | null
): SeekResponderHandlers {
  let handlers: SeekResponderHandlers | undefined;
  function Probe() {
    handlers = useSeekResponder(onSeek, width, xToPositionMs);
    return null;
  }
  act(() => {
    TestRenderer.create(<Probe />);
  });
  return handlers!;
}

const touch = (x: number) =>
  ({
    nativeEvent: { locationX: x, locationY: 0 },
  }) as unknown as GestureResponderEvent;

describe('useSeekResponder', () => {
  it('正常系: タッチ位置を変換してシークする(タップ・ドラッグとも)', () => {
    const onSeek = vi.fn();
    const handlers = renderHook(onSeek, 100, (x) => x * 10);

    handlers.onResponderGrant(touch(20));
    handlers.onResponderMove(touch(30));

    expect(handlers.onStartShouldSetResponder()).toBe(true);
    expect(onSeek).toHaveBeenNthCalledWith(1, 200);
    expect(onSeek).toHaveBeenNthCalledWith(2, 300);
  });

  it('正常系: onSeek 未指定ならレスポンダーにならない', () => {
    const handlers = renderHook(undefined, 100, (x) => x);

    expect(handlers.onStartShouldSetResponder()).toBe(false);
    expect(() => handlers.onResponderGrant(touch(10))).not.toThrow();
  });

  it('境界値: 幅0、または変換結果が null の場合はシークしない', () => {
    const onSeek = vi.fn();
    renderHook(onSeek, 0, (x) => x).onResponderGrant(touch(10));
    renderHook(onSeek, 100, () => null).onResponderGrant(touch(10));

    expect(onSeek).not.toHaveBeenCalled();
  });
});
