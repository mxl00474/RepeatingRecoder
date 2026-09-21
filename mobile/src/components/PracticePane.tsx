import { View, StyleSheet } from 'react-native';
import { WaveformView } from './WaveformView';
import { PlaybackControls } from './PlaybackControls';
import type { WaveformData } from '../types/WaveformData';
import type { PlaybackStatus, PlaybackRate } from '../types/PlaybackState';

export interface PracticePaneProps {
  waveform: WaveformData;
  positionMs: number;
  durationMs: number;
  status: PlaybackStatus;
  playbackRate: PlaybackRate;
  onSeek: (positionMs: number) => void;
  onPlayPause: () => void;
  onSeekBack: () => void;
  onSeekForward: () => void;
  onChangeRate: (rate: PlaybackRate) => void;
}

/** プライマリカラー(青系、練習用音声の波形・操作系。`functional-design.md`「カラーコーディング」参照)。 */
const PRACTICE_COLOR = '#1e88e5';

/** 練習音声側の波形+操作ボタンをまとめたペイン(画面上半分)。 */
export function PracticePane(props: PracticePaneProps) {
  return (
    <View testID="practice-pane" style={styles.container}>
      <WaveformView
        testID="practice-waveform"
        waveform={props.waveform}
        positionMs={props.positionMs}
        durationMs={props.durationMs}
        color={PRACTICE_COLOR}
        onSeek={props.onSeek}
      />
      <PlaybackControls
        status={props.status}
        playbackRate={props.playbackRate}
        onPlayPause={props.onPlayPause}
        onSeekBack={props.onSeekBack}
        onSeekForward={props.onSeekForward}
        onChangeRate={props.onChangeRate}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 12,
  },
});
