import { TouchableOpacity, View, StyleSheet } from 'react-native';
import Svg, { Rect, Path, Line } from 'react-native-svg';
import type { RecordingStatus } from '../types/RecordingState';

export interface RecordButtonProps {
  status: RecordingStatus;
  onPress: () => void;
}

const ICON_COLOR = '#424242';

/** シンプルな線画のマイクアイコン(OS標準の録音アプリ等でよく使われる形状)。 */
function MicIcon() {
  return (
    <Svg width={28} height={28} viewBox="0 0 24 24">
      <Rect x={9} y={2} width={6} height={12} rx={3} fill={ICON_COLOR} />
      <Path
        d="M6 11a6 6 0 0 0 12 0"
        stroke={ICON_COLOR}
        strokeWidth={2}
        strokeLinecap="round"
        fill="none"
      />
      <Line
        x1={12}
        y1={17}
        x2={12}
        y2={20}
        stroke={ICON_COLOR}
        strokeWidth={2}
        strokeLinecap="round"
      />
      <Line
        x1={8}
        y1={21}
        x2={16}
        y2={21}
        stroke={ICON_COLOR}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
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
        <MicIcon />
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 72,
    height: 72,
    borderRadius: 18,
    backgroundColor: '#eef1f4',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  stopIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#e53935',
  },
});
