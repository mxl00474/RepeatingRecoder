import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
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
  /** 練習音声ファイルの選択ボタン押下時のハンドラ。 */
  onSelectFile: () => void;
}

/** プライマリカラー(青系、練習用音声の波形。`functional-design.md`「カラーコーディング」参照)。 */
const PRACTICE_COLOR = '#1e88e5';

/** 再生位置バーの色(練習音声・録音音声で共通の赤に統一)。 */
const POSITION_COLOR = '#e53935';

/**
 * 練習音声側の波形+操作ボタンをまとめたペイン(画面上半分)。
 * ペイン内は波形表示エリア:操作パネル表示エリア = 3:1 の比率で分割する。
 */
export function PracticePane(props: PracticePaneProps) {
  return (
    <View testID="practice-pane" style={styles.container}>
      <View style={styles.waveformArea}>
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
      </View>
      <View style={styles.controlsArea}>
        <View style={styles.transportWrapper}>
          <TransportControls
            isPlaying={props.status === 'playing'}
            onPlayPause={props.onPlayPause}
            onSeekBack={props.onSeekBack}
            onSeekForward={props.onSeekForward}
          />
        </View>
        <PlaybackRateControls
          playbackRate={props.playbackRate}
          onChangeRate={props.onChangeRate}
        />
        <TouchableOpacity
          testID="select-practice-file-button"
          style={styles.selectButton}
          onPress={props.onSelectFile}
        >
          <Text style={styles.selectButtonText}>練習音声を選択</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 12,
  },
  waveformArea: {
    flex: 3,
  },
  controlsArea: {
    flex: 1,
    flexDirection: 'column',
  },
  transportWrapper: {
    flex: 1,
  },
  selectButton: {
    alignItems: 'center',
    padding: 8,
  },
  selectButtonText: {
    color: '#212121',
  },
});
