import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Canvas, Line } from '@shopify/react-native-skia';
import type { FrequencyScale } from '../types/AudioAnalysis';
import type {
  AnalysisState,
  DisplayMode,
  SpectrogramRenderMode,
  SpectrogramWindowSeconds,
} from '../types/AnalysisState';
import { TURBO_LUT } from '../services/spectrogramColormap';
import {
  computeViewport,
  timeToX,
  xToTime,
} from '../services/spectrogramGeometry';
import { useSeekResponder } from '../hooks/useSeekResponder';
import { SpectrogramTiles, buildTiles } from './SpectrogramTiles';
import { FrequencyTicks, StatusOverlay } from './SpectrogramOverlays';
import { FormantLines } from './FormantLines';
import { FormantReadout } from './FormantReadout';
import {
  SpectrogramOptions,
  type SpectrogramOptionsProps,
} from './SpectrogramOptions';

export { ANALYSIS_ERROR_MESSAGES } from './SpectrogramOverlays';

/** 各ペインに渡す音響分析関連の props(未指定のペインは従来どおり波形のみ)。 */
export interface PaneSpectrogramProps {
  displayMode: DisplayMode;
  onChangeDisplayMode: (mode: DisplayMode) => void;
  state: AnalysisState;
  windowSeconds: SpectrogramWindowSeconds;
  onChangeWindow: (windowSeconds: SpectrogramWindowSeconds) => void;
  renderMode: SpectrogramRenderMode;
  onRetry: () => void;
  /** フォルマント(F1/F2/F3)を重ねて表示するか。 */
  showFormants: boolean;
  onToggleFormants: () => void;
  /** 周波数軸の設定(解析結果が届くまでは表示中の画像と異なる場合がある)。 */
  frequencyScale: FrequencyScale;
  onToggleFrequencyScale: () => void;
}

/** スペクトログラム上の再生位置バーの色(turbo の赤と区別するため白)。 */
export const SPECTROGRAM_POSITION_COLOR = '#ffffff';

export interface SpectrogramViewProps {
  state: AnalysisState;
  /** 現在の再生位置(ミリ秒)。 */
  positionMs: number;
  /** 対象音声の総時間(ミリ秒)。 */
  durationMs: number;
  /** 表示窓の長さ(秒)。null は音声全体。 */
  windowSeconds: SpectrogramWindowSeconds;
  /** `fit` の場合は表示窓の設定にかかわらず音声全体を表示する。 */
  renderMode: SpectrogramRenderMode;
  /** 再生位置バーの色。 */
  positionColor: string;
  /** 音声がロード済みかどうか。 */
  hasContent: boolean;
  /** 解析前(idle)に表示するメッセージ。 */
  idleMessage?: string;
  /** タップ/ドラッグによるシーク(未指定の場合はシーク不可)。 */
  onSeek?: (positionMs: number) => void;
  /** 解析失敗時の再試行。 */
  onRetry: () => void;
  /** フォルマント(F1/F2/F3)の線と現在値ラベルを重ねて表示するか。 */
  showFormants?: boolean;
  /** 表示オプション(フォルマント・周波数軸)の切替ボタン。未指定なら出さない。 */
  options?: SpectrogramOptionsProps;
  testID?: string;
}

/** turbo の最小値の色。画像の外側(余白)をスペクトログラムの背景色に揃える。 */
const BACKGROUND_COLOR = `rgb(${TURBO_LUT[0]}, ${TURBO_LUT[1]}, ${TURBO_LUT[2]})`;

/**
 * スペクトログラム・周波数目盛り・フォルマントの線と現在値・再生位置バーを
 * 描画するプレゼンテーショナルコンポーネント(`functional-design.md`
 * 「SpectrogramView」参照。
 * controllers/services の状態には依存せず、props のみで描画する)。
 */
export function SpectrogramView({
  state,
  positionMs,
  durationMs,
  windowSeconds,
  renderMode,
  positionColor,
  hasContent,
  idleMessage,
  onSeek,
  onRetry,
  showFormants = false,
  options,
  testID,
}: SpectrogramViewProps) {
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    setWidth(event.nativeEvent.layout.width);
    setHeight(event.nativeEvent.layout.height);
  }, []);

  const spectrogram = state.analysis?.spectrogram ?? null;
  const formants = showFormants ? (state.analysis?.formants ?? null) : null;
  const tiles = useMemo(
    () => (spectrogram ? buildTiles(spectrogram) : []),
    [spectrogram]
  );

  const totalMs =
    durationMs > 0 ? durationMs : (state.analysis?.durationMs ?? 0);
  const windowMs =
    renderMode === 'fit' || windowSeconds === null
      ? null
      : windowSeconds * 1000;
  const viewport = computeViewport(positionMs, totalMs, windowMs);

  const xToPositionMs = useCallback(
    (x: number) => (totalMs > 0 ? xToTime(x, viewport, width) : null),
    [totalMs, viewport, width]
  );
  const seekResponder = useSeekResponder(
    spectrogram ? onSeek : undefined,
    width,
    xToPositionMs
  );

  return (
    <View
      testID={testID}
      style={styles.container}
      onLayout={handleLayout}
      {...seekResponder}
    >
      {spectrogram && width > 0 && height > 0 && (
        <>
          <Canvas style={StyleSheet.absoluteFill}>
            <SpectrogramTiles
              tiles={tiles}
              frameDurationMs={spectrogram.frameDurationMs}
              viewport={viewport}
              width={width}
              height={height}
            />
            {formants && (
              <FormantLines
                track={formants}
                axis={spectrogram}
                viewport={viewport}
                width={width}
                height={height}
              />
            )}
            <Line
              p1={{ x: timeToX(positionMs, viewport, width), y: 0 }}
              p2={{ x: timeToX(positionMs, viewport, width), y: height }}
              color={positionColor}
              strokeWidth={2}
            />
          </Canvas>
          <FrequencyTicks spectrogram={spectrogram} height={height} />
          {formants && (
            <FormantReadout
              track={formants}
              axis={spectrogram}
              positionMs={positionMs}
              height={height}
            />
          )}
        </>
      )}
      {hasContent && state.status !== 'ready' && (
        <StatusOverlay
          state={state}
          idleMessage={idleMessage}
          onRetry={onRetry}
        />
      )}
      {hasContent && options && <SpectrogramOptions {...options} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    flex: 1,
    backgroundColor: BACKGROUND_COLOR,
    overflow: 'hidden',
  },
});
