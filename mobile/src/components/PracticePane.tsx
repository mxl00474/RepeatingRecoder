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
 *
 * 高さはすべて`flex`比率で指定し、固定pxには頼らない(画面サイズに関わらず
 * 必ず1画面に収まるようにするため)。波形表示エリア:操作パネル表示エリア
 * = 2:1、操作パネル内は 再生系ボタン:再生速度:ファイル選択 = 5:3:2。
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
        <View style={styles.rateWrapper}>
          <PlaybackRateControls
            playbackRate={props.playbackRate}
            onChangeRate={props.onChangeRate}
          />
        </View>
        <View style={styles.selectWrapper}>
          <TouchableOpacity
            testID="select-practice-file-button"
            style={styles.selectButton}
            onPress={props.onSelectFile}
          >
            <Text style={styles.selectButtonText}>練習音声を選択</Text>
          </TouchableOpacity>
        </View>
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
    flex: 2,
  },
  controlsArea: {
    flex: 1,
    flexDirection: 'column',
  },
  transportWrapper: {
    flex: 5,
  },
  rateWrapper: {
    flex: 3,
    justifyContent: 'center',
  },
  selectWrapper: {
    flex: 2,
    justifyContent: 'center',
  },
  selectButton: {
    alignItems: 'center',
    padding: 4,
  },
  selectButtonText: {
    color: '#212121',
  },
});
