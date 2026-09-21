import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import type { RecordingStatus } from '../types/RecordingState';

export interface RecordButtonProps {
  status: RecordingStatus;
  onPress: () => void;
}

/** 録音開始/停止ボタン。録音中は赤色で表示する(`functional-design.md`「カラーコーディング」参照)。 */
export function RecordButton({ status, onPress }: RecordButtonProps) {
  const isRecording = status === 'recording';

  return (
    <TouchableOpacity
      testID="record-button"
      accessibilityLabel={isRecording ? '録音停止' : '録音開始'}
      accessibilityState={{ selected: isRecording }}
      style={[styles.button, isRecording && styles.recording]}
      onPress={onPress}
    >
      <Text style={styles.label}>{isRecording ? '停止' : '録音'}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#757575',
    alignItems: 'center',
    justifyContent: 'center',
  },
  recording: {
    backgroundColor: '#e53935',
  },
  label: {
    color: '#ffffff',
    fontWeight: 'bold',
  },
});
