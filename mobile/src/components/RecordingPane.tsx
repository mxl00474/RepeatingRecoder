import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { WaveformView } from './WaveformView';
import { RecordButton } from './RecordButton';
import type { WaveformData } from '../types/WaveformData';
import type { RecordingStatus } from '../types/RecordingState';

export interface RecordingPaneProps {
  waveform: WaveformData;
  positionMs: number;
  durationMs: number;
  status: RecordingStatus;
  /** 再生可能な録音が存在するか(再生ボタンの表示制御用)。 */
  hasRecording: boolean;
  onRecordButtonPress: () => void;
  onPlayPause: () => void;
}

/** アクセントカラー(オレンジ系、録音音声の波形・操作系。`functional-design.md`「カラーコーディング」参照)。 */
const RECORDING_COLOR = '#fb8c00';

/** 録音側の波形+操作ボタンをまとめたペイン(画面下半分)。 */
export function RecordingPane({
  waveform,
  positionMs,
  durationMs,
  status,
  hasRecording,
  onRecordButtonPress,
  onPlayPause,
}: RecordingPaneProps) {
  const isPlaying = status === 'playing';

  return (
    <View testID="recording-pane" style={styles.container}>
      <WaveformView
        testID="recording-waveform"
        waveform={waveform}
        positionMs={positionMs}
        durationMs={durationMs}
        color={RECORDING_COLOR}
      />
      <View style={styles.controlsRow}>
        <RecordButton status={status} onPress={onRecordButtonPress} />
        {hasRecording && (
          <TouchableOpacity
            testID="recording-play-pause-button"
            accessibilityLabel={isPlaying ? '一時停止' : '録音の再生'}
            onPress={onPlayPause}
          >
            <Text>{isPlaying ? '一時停止' : '再生'}</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 12,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    marginTop: 8,
  },
});
