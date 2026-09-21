import { TouchableOpacity, Text, View, StyleSheet } from 'react-native';
import type { RecordingStatus } from '../types/RecordingState';

export interface RecordButtonProps {
  status: RecordingStatus;
  onPress: () => void;
}

/**
 * 録音開始/停止ボタン。他の操作ボタン(`TransportControls`等)と統一した
 * 四角いボタンで、録音中は四角いボタン内に赤い丸のアイコンを表示する。
 */
export function RecordButton({ status, onPress }: RecordButtonProps) {
  const isRecording = status === 'recording';

  return (
    <TouchableOpacity
      testID="record-button"
      accessibilityLabel={isRecording ? '録音停止' : '録音開始'}
      accessibilityState={{ selected: isRecording }}
      style={styles.button}
      onPress={onPress}
    >
      {isRecording ? (
        <View testID="record-stop-icon" style={styles.stopIcon} />
      ) : (
        <Text style={styles.micIcon}>🎤</Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 72,
    height: 72,
    borderRadius: 8,
    backgroundColor: '#e0e0e0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  micIcon: {
    fontSize: 28,
  },
  stopIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#e53935',
  },
});
