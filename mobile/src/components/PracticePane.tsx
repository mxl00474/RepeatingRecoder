import { View, StyleSheet } from 'react-native';
import { WaveformView } from './WaveformView';
import { TransportControls } from './TransportControls';
import { PlaybackRateControls } from './PlaybackRateControls';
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

/** プライマリカラー(青系、練習用音声の波形。`functional-design.md`「カラーコーディング」参照)。 */
const PRACTICE_COLOR = '#1e88e5';

/** 再生位置バーの色(練習音声・録音音声で共通の赤に統一)。 */
const POSITION_COLOR = '#e53935';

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
        positionColor={POSITION_COLOR}
        hasContent={props.durationMs > 0}
        onSeek={props.onSeek}
      />
      <View style={styles.controls}>
        <TransportControls
          isPlaying={props.status === 'playing'}
          onPlayPause={props.onPlayPause}
          onSeekBack={props.onSeekBack}
          onSeekForward={props.onSeekForward}
        />
        <PlaybackRateControls
          playbackRate={props.playbackRate}
          onChangeRate={props.onChangeRate}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 12,
  },
  controls: {
    gap: 12,
    marginTop: 8,
  },
});
