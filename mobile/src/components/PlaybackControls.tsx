import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import type { PlaybackStatus, PlaybackRate } from '../types/PlaybackState';
import { PLAYBACK_RATES } from '../types/PlaybackState';

export interface PlaybackControlsProps {
  status: PlaybackStatus;
  playbackRate: PlaybackRate;
  onPlayPause: () => void;
  onSeekBack: () => void;
  onSeekForward: () => void;
  onChangeRate: (rate: PlaybackRate) => void;
}

/** 再生/一時停止/早送り/巻き戻し/速度選択ボタン群(練習音声用)。 */
export function PlaybackControls({
  status,
  playbackRate,
  onPlayPause,
  onSeekBack,
  onSeekForward,
  onChangeRate,
}: PlaybackControlsProps) {
  const isPlaying = status === 'playing';

  return (
    <View style={styles.container}>
      <View style={styles.transportRow}>
        <TouchableOpacity
          testID="seek-back-button"
          accessibilityLabel="10秒巻き戻し"
          onPress={onSeekBack}
        >
          <Text>-10s</Text>
        </TouchableOpacity>
        <TouchableOpacity
          testID="play-pause-button"
          accessibilityLabel={isPlaying ? '一時停止' : '再生'}
          onPress={onPlayPause}
        >
          <Text>{isPlaying ? '一時停止' : '再生'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          testID="seek-forward-button"
          accessibilityLabel="10秒早送り"
          onPress={onSeekForward}
        >
          <Text>+10s</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.rateRow}>
        {PLAYBACK_RATES.map((rate) => (
          <TouchableOpacity
            key={rate}
            testID={`rate-button-${rate}`}
            accessibilityLabel={`再生速度${rate}倍`}
            accessibilityState={{ selected: rate === playbackRate }}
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
    gap: 8,
  },
  transportRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
  },
  rateRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  rateText: {
    opacity: 0.6,
  },
  rateTextActive: {
    opacity: 1,
    fontWeight: 'bold',
  },
});
