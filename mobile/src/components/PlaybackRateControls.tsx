import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import type { PlaybackRate } from '../types/PlaybackState';
import { PLAYBACK_RATES } from '../types/PlaybackState';

export interface PlaybackRateControlsProps {
  playbackRate: PlaybackRate;
  onChangeRate: (rate: PlaybackRate) => void;
}

/** 「再生速度」ラベル付きの再生速度選択ボタン群(練習音声用)。 */
export function PlaybackRateControls({
  playbackRate,
  onChangeRate,
}: PlaybackRateControlsProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>再生速度</Text>
      <View style={styles.rateRow}>
        {PLAYBACK_RATES.map((rate) => (
          <TouchableOpacity
            key={rate}
            testID={`rate-button-${rate}`}
            accessibilityLabel={`再生速度${rate}倍`}
            accessibilityState={{ selected: rate === playbackRate }}
            style={[
              styles.rateButton,
              rate === playbackRate && styles.rateButtonActive,
            ]}
            onPress={() => onChangeRate(rate)}
          >
            <Text
              style={
                rate === playbackRate ? styles.rateTextActive : styles.rateText
              }
            >
              {rate}x
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 4,
  },
  label: {
    color: '#616161',
    fontSize: 13,
  },
  rateRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
  },
  rateButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#eeeeee',
  },
  rateButtonActive: {
    backgroundColor: '#1e88e5',
  },
  rateText: {
    color: '#424242',
  },
  rateTextActive: {
    color: '#ffffff',
    fontWeight: 'bold',
  },
});
