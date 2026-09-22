import { memo, useCallback, useState } from 'react';
import {
  View,
  Text,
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
  /** 波形バーの色(練習音声/録音音声で視覚的に区別する)。 */
  color: string;
  /** 再生位置バー(縦線)の色。指定がなければ `color` を使う。 */
  positionColor?: string;
  /** 音声がロード済みかどうか(波形が空の場合の代替メッセージ表示制御用)。 */
  hasContent?: boolean;
  /** 波形のタップ/ドラッグによるシーク(未指定の場合はシーク不可)。 */
  onSeek?: (positionMs: number) => void;
  testID?: string;
}

const VIEW_BOX_HEIGHT = 80;

/**
 * 波形バー本体(`<Rect>`群)。再生位置(`positionMs`)は波形バーの見た目に
 * 影響しないため、`memo`で`peaks`/`barGap`/`color`が変わらない限り
 * 再レンダリングをスキップする。位置バーが100ms間隔で更新される
 * (`ExpoAudioEngine`の`POSITION_UPDATE_INTERVAL_MS`)たびに、サンプル数分の
 * `<Rect>`をすべて作り直すコストを避けるための最適化(サンプル数を
 * 増やした際の描画負荷抑制、PR #10レビュー参照)。
 */
const WaveformBars = memo(function WaveformBars({
  peaks,
  barGap,
  color,
}: {
  peaks: number[];
  barGap: number;
  color: string;
}) {
  return (
    <>
      {peaks.map((peak, index) => {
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
    </>
  );
});

/**
 * 波形データと再生位置を受け取り描画するプレゼンテーショナルコンポーネント
 * (`repository-structure.md` 参照。controllers/servicesには依存しない)。
 */
export function WaveformView({
  waveform,
  positionMs,
  durationMs,
  color,
  positionColor,
  hasContent = false,
  onSeek,
  testID,
}: WaveformViewProps) {
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    setWidth(event.nativeEvent.layout.width);
    setHeight(event.nativeEvent.layout.height);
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
  const showUnavailableMessage = hasContent && waveform.sampleCount === 0;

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
        height={height}
        viewBox={`0 0 100 ${VIEW_BOX_HEIGHT}`}
        preserveAspectRatio="none"
      >
        <WaveformBars peaks={waveform.peaks} barGap={barGap} color={color} />
        <Line
          x1={positionRatio * 100}
          x2={positionRatio * 100}
          y1={0}
          y2={VIEW_BOX_HEIGHT}
          stroke={positionColor ?? color}
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
        />
      </Svg>
      {showUnavailableMessage && (
        <View style={styles.messageOverlay} pointerEvents="none">
          <Text style={styles.messageText}>波形を表示することができません</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    flex: 1,
  },
  messageOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messageText: {
    color: '#757575',
    fontSize: 12,
  },
});
