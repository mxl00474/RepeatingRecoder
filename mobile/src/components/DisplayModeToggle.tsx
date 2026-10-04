import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  SPECTROGRAM_WINDOW_OPTIONS,
  type DisplayMode,
  type SpectrogramWindowSeconds,
} from '../types/AnalysisState';

export interface DisplayModeToggleProps {
  mode: DisplayMode;
  onChangeMode: (mode: DisplayMode) => void;
  /** スペクトログラム表示時のみ使う表示窓の長さ。未指定なら切替ボタンを出さない。 */
  windowSeconds?: SpectrogramWindowSeconds;
  onChangeWindow?: (windowSeconds: SpectrogramWindowSeconds) => void;
  /** ボタンの識別子の接頭辞(練習音声/録音音声で区別する)。 */
  idPrefix: string;
}

const OPTIONS: { mode: DisplayMode; label: string }[] = [
  { mode: 'waveform', label: '波形' },
  { mode: 'spectrogram', label: 'スペクトログラム' },
];

/** 表示窓の長さの表記(例: 3秒、全体)。 */
export function formatWindowSeconds(value: SpectrogramWindowSeconds): string {
  return value === null ? '全体' : `${value}秒`;
}

/** タップするたびに 1秒→3秒→10秒→全体→1秒… と切り替える。 */
export function nextWindowSeconds(
  value: SpectrogramWindowSeconds
): SpectrogramWindowSeconds {
  const index = SPECTROGRAM_WINDOW_OPTIONS.indexOf(value);
  return SPECTROGRAM_WINDOW_OPTIONS[
    (index + 1) % SPECTROGRAM_WINDOW_OPTIONS.length
  ];
}

/**
 * 「波形 / スペクトログラム」の切替と、スペクトログラムの表示窓の長さの
 * 切替ボタン。表示エリアを狭めないよう、ペインのヘッダー行に置く小さな
 * ボタンとして描画する(`functional-design.md`「表示エリアを狭めないためのルール」)。
 */
export function DisplayModeToggle({
  mode,
  onChangeMode,
  windowSeconds,
  onChangeWindow,
  idPrefix,
}: DisplayModeToggleProps) {
  const showWindowButton =
    mode === 'spectrogram' &&
    windowSeconds !== undefined &&
    onChangeWindow !== undefined;
  return (
    <View style={styles.container}>
      {showWindowButton && (
        <TouchableOpacity
          testID={`${idPrefix}window-button`}
          accessibilityLabel="表示する時間の長さ"
          style={styles.windowButton}
          onPress={() => onChangeWindow(nextWindowSeconds(windowSeconds))}
        >
          <Text style={styles.windowText}>
            {formatWindowSeconds(windowSeconds)}
          </Text>
        </TouchableOpacity>
      )}
      <View style={styles.segments}>
        {OPTIONS.map((option) => {
          const selected = option.mode === mode;
          return (
            <TouchableOpacity
              key={option.mode}
              testID={`${idPrefix}display-mode-${option.mode}`}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={[styles.segment, selected && styles.segmentSelected]}
              onPress={() => {
                if (!selected) onChangeMode(option.mode);
              }}
            >
              <Text
                style={[
                  styles.segmentText,
                  selected && styles.segmentTextSelected,
                ]}
              >
                {option.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  segments: {
    flexDirection: 'row',
    backgroundColor: '#eceff1',
    borderRadius: 10,
    padding: 2,
  },
  segment: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  segmentSelected: {
    backgroundColor: '#ffffff',
  },
  segmentText: {
    fontSize: 11,
    color: '#757575',
  },
  segmentTextSelected: {
    color: '#1e88e5',
    fontWeight: '600',
  },
  windowButton: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: '#eceff1',
  },
  windowText: {
    fontSize: 11,
    color: '#424242',
  },
});
