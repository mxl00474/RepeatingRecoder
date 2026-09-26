import { memo, useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import {
  AlphaType,
  Canvas,
  ColorType,
  Image,
  Line,
  Skia,
  type SkImage,
} from '@shopify/react-native-skia';
import type {
  AnalysisState,
  DisplayMode,
  SpectrogramRenderMode,
  SpectrogramWindowSeconds,
} from '../types/AnalysisState';
import type { AnalysisErrorCode } from '../types/AnalysisError';
import type { SpectrogramData } from '../types/AudioAnalysis';
import {
  spectrogramTileToRgba,
  TURBO_LUT,
} from '../services/spectrogramColormap';
import {
  computeViewport,
  formatFrequencyTick,
  frequencyTicks,
  frequencyToY,
  splitIntoTiles,
  timeToX,
  xToTime,
  type Viewport,
} from '../services/spectrogramGeometry';
import { useSeekResponder } from '../hooks/useSeekResponder';

/** 各ペインに渡す音響分析関連の props(未指定のペインは従来どおり波形のみ)。 */
export interface PaneSpectrogramProps {
  displayMode: DisplayMode;
  onChangeDisplayMode: (mode: DisplayMode) => void;
  state: AnalysisState;
  windowSeconds: SpectrogramWindowSeconds;
  onChangeWindow: (windowSeconds: SpectrogramWindowSeconds) => void;
  renderMode: SpectrogramRenderMode;
  onRetry: () => void;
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
  testID?: string;
}

/** 解析失敗時の表示文言(`functional-design.md`「エラーハンドリング」参照)。 */
export const ANALYSIS_ERROR_MESSAGES: Record<AnalysisErrorCode, string> = {
  network: '解析サーバーに接続できませんでした',
  timeout: '解析サーバーに接続できませんでした',
  cancelled: '解析が中断されました',
  unauthorized: '解析中にエラーが発生しました',
  fileTooLarge: 'スペクトログラムは120秒以内の音声のみ表示できます',
  audioTooLong: 'スペクトログラムは120秒以内の音声のみ表示できます',
  audioTooShort: '音声が短すぎるため解析できませんでした',
  unsupportedAudio: 'この音声は解析できませんでした',
  server: '解析中にエラーが発生しました',
};

/** 再試行しても結果が変わらない失敗(再試行ボタンを出さない)。 */
const NON_RETRYABLE: ReadonlySet<AnalysisErrorCode> = new Set([
  'fileTooLarge',
  'audioTooLong',
  'audioTooShort',
  'unsupportedAudio',
]);

/** turbo の最小値の色。画像の外側(余白)をスペクトログラムの背景色に揃える。 */
const BACKGROUND_COLOR = `rgb(${TURBO_LUT[0]}, ${TURBO_LUT[1]}, ${TURBO_LUT[2]})`;

interface Tile {
  startFrame: number;
  frameCount: number;
  image: SkImage;
}

/**
 * スペクトログラムをタイル(1024列ごと)の Skia 画像に変換する。
 * GPUのテクスチャ上限を超えないよう分割する(`functional-design.md`参照)。
 */
function buildTiles(spectrogram: SpectrogramData): Tile[] {
  const { values, freqBins, timeFrames } = spectrogram;
  return splitIntoTiles(timeFrames).flatMap(({ startFrame, frameCount }) => {
    const rgba = spectrogramTileToRgba(
      values,
      freqBins,
      timeFrames,
      startFrame,
      frameCount
    );
    const image = Skia.Image.MakeImage(
      {
        width: frameCount,
        height: freqBins,
        colorType: ColorType.RGBA_8888,
        alphaType: AlphaType.Opaque,
      },
      Skia.Data.fromBytes(rgba),
      frameCount * 4
    );
    return image ? [{ startFrame, frameCount, image }] : [];
  });
}

/**
 * 表示窓に入るタイルのみを描画する。再生位置の更新(100ms間隔)では
 * 画像を作り直さず、描画位置だけを変える。
 */
const SpectrogramTiles = memo(function SpectrogramTiles({
  tiles,
  frameDurationMs,
  viewport,
  width,
  height,
}: {
  tiles: Tile[];
  frameDurationMs: number;
  viewport: Viewport;
  width: number;
  height: number;
}) {
  return (
    <>
      {tiles.map((tile) => {
        const x = timeToX(tile.startFrame * frameDurationMs, viewport, width);
        const tileWidth =
          (tile.frameCount * frameDurationMs * width) / viewport.lengthMs;
        if (x + tileWidth < 0 || x > width) return null;
        return (
          <Image
            key={tile.startFrame}
            image={tile.image}
            x={x}
            y={0}
            width={tileWidth}
            height={height}
            fit="fill"
          />
        );
      })}
    </>
  );
});

/**
 * スペクトログラム・周波数目盛り・再生位置バーを描画するプレゼンテーショナル
 * コンポーネント(`functional-design.md`「SpectrogramView」参照。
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
  testID,
}: SpectrogramViewProps) {
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    setWidth(event.nativeEvent.layout.width);
    setHeight(event.nativeEvent.layout.height);
  }, []);

  const spectrogram = state.analysis?.spectrogram ?? null;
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
            <Line
              p1={{ x: timeToX(positionMs, viewport, width), y: 0 }}
              p2={{ x: timeToX(positionMs, viewport, width), y: height }}
              color={positionColor}
              strokeWidth={2}
            />
          </Canvas>
          <FrequencyTicks spectrogram={spectrogram} height={height} />
        </>
      )}
      {hasContent && state.status !== 'ready' && (
        <StatusOverlay
          state={state}
          idleMessage={idleMessage}
          onRetry={onRetry}
        />
      )}
    </View>
  );
}

/** 周波数目盛り(画像の左端に重ねて表示し、専用の余白は取らない)。 */
function FrequencyTicks({
  spectrogram,
  height,
}: {
  spectrogram: SpectrogramData;
  height: number;
}) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {frequencyTicks(spectrogram).map((hz) => {
        const y = frequencyToY(hz, spectrogram, height);
        return (
          <Text
            key={hz}
            testID={`frequency-tick-${hz}`}
            style={[
              styles.tick,
              {
                top: Math.min(
                  Math.max(y - TICK_HALF_HEIGHT, 0),
                  height - 2 * TICK_HALF_HEIGHT
                ),
              },
            ]}
          >
            {formatFrequencyTick(hz)}
          </Text>
        );
      })}
    </View>
  );
}

const TICK_HALF_HEIGHT = 6;

function StatusOverlay({
  state,
  idleMessage,
  onRetry,
}: {
  state: AnalysisState;
  idleMessage?: string;
  onRetry: () => void;
}) {
  if (state.status === 'loading') {
    return (
      <View style={styles.overlay} pointerEvents="none">
        <ActivityIndicator color="#ffffff" />
        <Text style={styles.overlayText}>
          解析中…(初回は起動に数秒かかります)
        </Text>
      </View>
    );
  }
  if (state.status === 'error' && state.error) {
    const code = state.error.code;
    return (
      <View style={styles.overlay}>
        <Text testID="spectrogram-error" style={styles.overlayText}>
          {ANALYSIS_ERROR_MESSAGES[code]}
        </Text>
        {!NON_RETRYABLE.has(code) && (
          <TouchableOpacity
            testID="spectrogram-retry-button"
            style={styles.retryButton}
            onPress={onRetry}
          >
            <Text style={styles.retryText}>再試行</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }
  if (state.status === 'idle' && idleMessage) {
    return (
      <View style={styles.overlay} pointerEvents="none">
        <Text style={styles.overlayText}>{idleMessage}</Text>
      </View>
    );
  }
  return null;
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    flex: 1,
    backgroundColor: BACKGROUND_COLOR,
    overflow: 'hidden',
  },
  tick: {
    position: 'absolute',
    left: 2,
    height: 2 * TICK_HALF_HEIGHT,
    fontSize: 9,
    lineHeight: 2 * TICK_HALF_HEIGHT,
    color: '#ffffff',
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    paddingHorizontal: 2,
    borderRadius: 2,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  overlayText: {
    color: '#ffffff',
    fontSize: 12,
    textAlign: 'center',
  },
  retryButton: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  retryText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
  },
});
