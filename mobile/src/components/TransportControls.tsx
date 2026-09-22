import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';

export interface TransportControlsProps {
  isPlaying: boolean;
  onPlayPause: () => void;
  onSeekBack: () => void;
  onSeekForward: () => void;
  /** testIDの接頭辞(練習音声/録音音声で異なるtestIDにするため)。 */
  idPrefix?: string;
  /** 中央の再生/一時停止ボタンの強調色(練習音声/録音音声で色分け)。 */
  accentColor?: string;
  /** trueの場合、全ボタンを無効化しグレーアウト表示する(録音音声が未生成の場合等)。 */
  disabled?: boolean;
  playAccessibilityLabel?: string;
  pauseAccessibilityLabel?: string;
  seekBackAccessibilityLabel?: string;
  seekForwardAccessibilityLabel?: string;
}

const DEFAULT_ACCENT_COLOR = '#1e88e5';

/**
 * 戻る(-10秒)/再生・一時停止/進む(+10秒)の3ボタンを横幅いっぱい・3等分・
 * 大型で表示する再生系コントロール(練習音声・録音音声で共通利用)。
 * 中央の再生/一時停止ボタンのみ`accentColor`で強調し、視認性を高める。
 */
export function TransportControls({
  isPlaying,
  onPlayPause,
  onSeekBack,
  onSeekForward,
  idPrefix = '',
  accentColor = DEFAULT_ACCENT_COLOR,
  disabled = false,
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
        accessibilityState={{ disabled }}
        disabled={disabled}
        style={[styles.button, disabled && styles.buttonDisabled]}
        onPress={onSeekBack}
      >
        <Text style={styles.icon}>◀◀</Text>
      </TouchableOpacity>
      <TouchableOpacity
        testID={`${idPrefix}play-pause-button`}
        accessibilityLabel={
          isPlaying ? pauseAccessibilityLabel : playAccessibilityLabel
        }
        accessibilityState={{ disabled }}
        disabled={disabled}
        style={[
          styles.button,
          styles.playButton,
          { backgroundColor: accentColor },
          disabled && styles.buttonDisabled,
        ]}
        onPress={onPlayPause}
      >
        <Text style={[styles.icon, styles.playIcon]}>
          {isPlaying ? '||' : '▶'}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        testID={`${idPrefix}seek-forward-button`}
        accessibilityLabel={seekForwardAccessibilityLabel}
        accessibilityState={{ disabled }}
        disabled={disabled}
        style={[styles.button, disabled && styles.buttonDisabled]}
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
    // 呼び出し元(PracticePane/RecordingPane)がflexで割り当てた高さを
    // そのまま埋める。固定px指定はしない(画面サイズに関わらず比率で
    // 収まるようにするため)。
    flex: 1,
    gap: 8,
  },
  button: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#eef1f4',
    borderRadius: 14,
  },
  playButton: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  buttonDisabled: {
    opacity: 0.35,
    shadowOpacity: 0,
    elevation: 0,
  },
  icon: {
    fontSize: 26,
    color: '#37474f',
    fontWeight: 'bold',
  },
  playIcon: {
    color: '#ffffff',
  },
});
