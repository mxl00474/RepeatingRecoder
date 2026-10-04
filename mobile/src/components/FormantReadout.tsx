import { StyleSheet, Text, View } from 'react-native';
import type { FormantTrack } from '../types/AudioAnalysis';
import {
  formantsAt,
  formatFormantLabel,
  layoutReadoutLabels,
  type FrequencyAxis,
} from '../services/formantPath';

const LABEL_HEIGHT = 14;

/**
 * 現在の再生位置における F1/F2/F3 の値を、表示エリアの右端で各フォルマント線の
 * 高さに合わせたラベル(例: 「F2 1850Hz」)として表示する
 * (`functional-design.md`「DisplayModeToggle / FormantReadout」)。
 * 値が null(無声・無音区間)のラベルは表示しない。
 */
export function FormantReadout({
  track,
  axis,
  positionMs,
  height,
}: {
  track: FormantTrack;
  axis: FrequencyAxis;
  positionMs: number;
  height: number;
}) {
  const labels = layoutReadoutLabels(
    formantsAt(track, positionMs),
    axis,
    height,
    LABEL_HEIGHT
  );
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {labels.map((label) => (
        <Text
          key={label.key}
          testID={`formant-readout-${label.key}`}
          style={[styles.label, { top: label.top }]}
        >
          {formatFormantLabel(label.key, label.hz)}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    position: 'absolute',
    right: 2,
    height: LABEL_HEIGHT,
    lineHeight: LABEL_HEIGHT,
    fontSize: 10,
    fontWeight: '600',
    color: '#ffffff',
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    paddingHorizontal: 3,
    borderRadius: 3,
    overflow: 'hidden',
  },
});
