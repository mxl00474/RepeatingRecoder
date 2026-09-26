import { useCallback } from 'react';
import type { GestureResponderEvent } from 'react-native';

export interface SeekResponderHandlers {
  onStartShouldSetResponder: () => boolean;
  onResponderGrant: (event: GestureResponderEvent) => void;
  onResponderMove: (event: GestureResponderEvent) => void;
}

/**
 * タップ/ドラッグ位置を再生位置に変換してシークするレスポンダー
 * (`WaveformView` と `SpectrogramView` で共通。`repository-structure.md` 参照)。
 *
 * @param onSeek シーク先(ミリ秒)を受け取るコールバック。未指定ならシーク不可
 * @param width 表示エリアの幅(0以下ならシークしない)
 * @param xToPositionMs 表示エリア内のx座標を再生位置(ミリ秒)に変換する。
 *   null を返した場合はシークしない
 */
export function useSeekResponder(
  onSeek: ((positionMs: number) => void) | undefined,
  width: number,
  xToPositionMs: (x: number) => number | null
): SeekResponderHandlers {
  const handleTouch = useCallback(
    (event: GestureResponderEvent) => {
      if (!onSeek || width <= 0) return;
      const positionMs = xToPositionMs(event.nativeEvent.locationX);
      if (positionMs !== null) onSeek(positionMs);
    },
    [onSeek, width, xToPositionMs]
  );

  const onStartShouldSetResponder = useCallback(
    () => Boolean(onSeek),
    [onSeek]
  );

  return {
    onStartShouldSetResponder,
    onResponderGrant: handleTouch,
    onResponderMove: handleTouch,
  };
}
