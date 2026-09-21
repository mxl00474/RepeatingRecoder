import { useCallback, useState } from 'react';
import {
  View,
  StyleSheet,
  type LayoutChangeEvent,
  type GestureResponderEvent,
} from 'react-native';
import Svg, { Rect, Line } from 'react-native-svg';
import type { WaveformData } from '../types/WaveformData';

export interface WaveformViewProps {
  waveform: WaveformData;
  /** 現在の再生位置(ミリ秒)。 */
  positionMs: number;
  /** 対象音声の総時間(ミリ秒)。 */
  durationMs: number;
  /** 波形・位置バーの色(練習音声/録音音声で視覚的に区別する)。 */
  color: string;
  /** 波形のタップ/ドラッグによるシーク(未指定の場合はシーク不可)。 */
  onSeek?: (positionMs: number) => void;
  testID?: string;
}

const VIEW_BOX_HEIGHT = 80;

/**
 * 波形データと再生位置を受け取り描画するプレゼンテーショナルコンポーネント
 * (`repository-structure.md` 参照。controllers/servicesには依存しない)。
 */
export function WaveformView({
  waveform,
  positionMs,
  durationMs,
  color,
  onSeek,
  testID,
}: WaveformViewProps) {
  const [width, setWidth] = useState(0);

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    setWidth(event.nativeEvent.layout.width);
  }, []);

  const handleTouch = useCallback(
    (event: GestureResponderEvent) => {
      if (!onSeek || durationMs <= 0 || width <= 0) return;
      const { locationX } = event.nativeEvent;
      const ratio = Math.min(Math.max(locationX / width, 0), 1);
      onSeek(ratio * durationMs);
    },
    [onSeek, durationMs, width]
  );

  const barGap =
    waveform.sampleCount > 0 ? 100 / waveform.sampleCount : 100;
  const positionRatio =
    durationMs > 0 ? Math.min(Math.max(positionMs / durationMs, 0), 1) : 0;

  return (
    <View
      testID={testID}
      style={styles.container}
      onLayout={handleLayout}
      onStartShouldSetResponder={() => Boolean(onSeek)}
      onResponderGrant={handleTouch}
      onResponderMove={handleTouch}
    >
      <Svg
        width="100%"
        height={VIEW_BOX_HEIGHT}
        viewBox={`0 0 100 ${VIEW_BOX_HEIGHT}`}
        preserveAspectRatio="none"
      >
        {waveform.peaks.map((peak, index) => {
          const barHeight = Math.max(peak * VIEW_BOX_HEIGHT, 1);
          return (
            <Rect
              key={index}
              x={index * barGap}
              y={(VIEW_BOX_HEIGHT - barHeight) / 2}
              width={Math.max(barGap * 0.6, 0.5)}
              height={barHeight}
              fill={color}
            />
          );
        })}
        <Line
          x1={positionRatio * 100}
          x2={positionRatio * 100}
          y1={0}
          y2={VIEW_BOX_HEIGHT}
          stroke={color}
          strokeWidth={1}
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    height: VIEW_BOX_HEIGHT,
  },
});
