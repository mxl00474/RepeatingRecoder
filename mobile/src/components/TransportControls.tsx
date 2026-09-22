import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';

export interface TransportControlsProps {
  isPlaying: boolean;
  onPlayPause: () => void;
  onSeekBack: () => void;
  onSeekForward: () => void;
  /** testIDの接頭辞(練習音声/録音音声で異なるtestIDにするため)。 */
  idPrefix?: string;
  playAccessibilityLabel?: string;
  pauseAccessibilityLabel?: string;
  seekBackAccessibilityLabel?: string;
  seekForwardAccessibilityLabel?: string;
}

/**
 * 戻る(-10秒)/再生・一時停止/進む(+10秒)の3ボタンを横幅いっぱい・3等分・
 * 大型で表示する再生系コントロール(練習音声・録音音声で共通利用)。
 */
export function TransportControls({
  isPlaying,
  onPlayPause,
  onSeekBack,
  onSeekForward,
  idPrefix = '',
  playAccessibilityLabel = '再生',
  pauseAccessibilityLabel = '一時停止',
  seekBackAccessibilityLabel = '10秒巻き戻し',
  seekForwardAccessibilityLabel = '10秒早送り',
}: TransportControlsProps) {
  return (
    <View style={styles.row}>
      <TouchableOpacity
        testID={`${idPrefix}seek-back-button`}
        accessibilityLabel={seekBackAccessibilityLabel}
        style={styles.button}
        onPress={onSeekBack}
      >
        <Text style={styles.icon}>◀◀</Text>
      </TouchableOpacity>
      <TouchableOpacity
        testID={`${idPrefix}play-pause-button`}
        accessibilityLabel={
          isPlaying ? pauseAccessibilityLabel : playAccessibilityLabel
        }
        style={styles.button}
        onPress={onPlayPause}
      >
        <Text style={styles.icon}>{isPlaying ? '||' : '▶'}</Text>
      </TouchableOpacity>
      <TouchableOpacity
        testID={`${idPrefix}seek-forward-button`}
        accessibilityLabel={seekForwardAccessibilityLabel}
        style={styles.button}
        onPress={onSeekForward}
      >
        <Text style={styles.icon}>▶▶</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    width: '100%',
    // 呼び出し元(PracticePane/RecordingPane)が明示的な高さを持つラッパーで
    // 囲むため、それを100%埋める(親のレイアウト計算だけに委ねると機種に
    // よって不安定になることがあるため、pxベースの割り当てと組み合わせる)。
    height: '100%',
    gap: 4,
  },
  button: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e0e0e0',
    borderRadius: 8,
  },
  icon: {
    fontSize: 28,
    color: '#212121',
    fontWeight: 'bold',
  },
});
