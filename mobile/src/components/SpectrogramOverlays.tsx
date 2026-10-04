import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { AnalysisState } from '../types/AnalysisState';
import type { AnalysisErrorCode } from '../types/AnalysisError';
import type { SpectrogramData } from '../types/AudioAnalysis';
import {
  formatFrequencyTick,
  frequencyTicks,
  frequencyToY,
} from '../services/spectrogramGeometry';

// SpectrogramView の画像の上に重ねて表示する要素(周波数目盛り・解析状態)。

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

/** 周波数目盛り(画像の左端に重ねて表示し、専用の余白は取らない)。 */
export function FrequencyTicks({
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

export function StatusOverlay({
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
        {/* [調査用・一時的] 開発ビルドでのみ、原因の手がかりを表示する */}
        {typeof __DEV__ !== 'undefined' && __DEV__ && (
          <Text selectable style={styles.debugText}>
            {state.error.message}
          </Text>
        )}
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
  debugText: {
    color: '#ffff99',
    fontSize: 9,
    textAlign: 'left',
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
