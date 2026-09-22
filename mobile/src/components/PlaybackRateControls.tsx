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
    flex: 1,
    gap: 4,
  },
  label: {
    color: '#9e9e9e',
    fontSize: 11,
    fontWeight: '600',
  },
  rateRow: {
    // 固定paddingではなく残り縦幅いっぱいに広がる形でボタンの高さを
    // 決める(親の確保領域が小さい機種でもラベル文字が隠れないように)。
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  rateButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#eef1f4',
  },
  rateButtonActive: {
    backgroundColor: '#1e88e5',
  },
  rateText: {
    color: '#37474f',
    fontWeight: '500',
  },
  rateTextActive: {
    color: '#ffffff',
    fontWeight: 'bold',
  },
});
