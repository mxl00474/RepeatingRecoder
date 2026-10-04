import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { FrequencyScale } from '../types/AudioAnalysis';

export interface SpectrogramOptionsProps {
  showFormants: boolean;
  onToggleFormants: () => void;
  frequencyScale: FrequencyScale;
  onToggleFrequencyScale: () => void;
  /** ボタンの識別子の接頭辞(練習音声/録音音声で区別する)。 */
  idPrefix: string;
}

const FREQUENCY_SCALE_LABELS: Record<FrequencyScale, string> = {
  log: '対数',
  linear: '線形',
};

/**
 * スペクトログラムの表示オプション(フォルマントの ON/OFF、周波数軸の
 * 対数/線形)の切替ボタン。ヘッダー行には余裕がないため、表示エリアを
 * 狭めないよう画像の左下(周波数目盛り・フォルマント値ラベルと重ならない
 * 位置)に重ねて表示する(`functional-design.md`「スペクトログラム表示時のレイアウト」)。
 */
export function SpectrogramOptions({
  showFormants,
  onToggleFormants,
  frequencyScale,
  onToggleFrequencyScale,
  idPrefix,
}: SpectrogramOptionsProps) {
  return (
    <View style={styles.container} pointerEvents="box-none">
      <TouchableOpacity
        testID={`${idPrefix}formant-toggle`}
        accessibilityRole="switch"
        accessibilityLabel="フォルマントを表示"
        accessibilityState={{ checked: showFormants }}
        style={[styles.chip, showFormants && styles.chipSelected]}
        onPress={onToggleFormants}
      >
        <Text style={[styles.text, showFormants && styles.textSelected]}>
          フォルマント
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        testID={`${idPrefix}frequency-scale-toggle`}
        accessibilityRole="button"
        accessibilityLabel="周波数軸の切替"
        style={styles.chip}
        onPress={onToggleFrequencyScale}
      >
        <Text style={styles.text}>
          {FREQUENCY_SCALE_LABELS[frequencyScale]}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 4,
    bottom: 4,
    flexDirection: 'row',
    gap: 4,
  },
  chip: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.6)',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  chipSelected: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderColor: '#ffffff',
  },
  text: {
    fontSize: 10,
    color: '#ffffff',
  },
  textSelected: {
    color: '#212121',
    fontWeight: '600',
  },
});
