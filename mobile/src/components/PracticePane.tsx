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
 * = 1:1、操作パネル内は 再生系ボタン:再生速度:ファイル選択 = 3:4:4。
 */
export function PracticePane(props: PracticePaneProps) {
  return (
    <View testID="practice-pane" style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerDot} />
        <Text style={styles.headerText}>練習音声</Text>
      </View>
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
            accentColor={PRACTICE_COLOR}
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
    margin: 8,
    marginBottom: 4,
    padding: 14,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  headerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: PRACTICE_COLOR,
  },
  headerText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#616161',
    letterSpacing: 0.5,
  },
  waveformArea: {
    flex: 1,
    backgroundColor: '#f7f8fa',
    borderRadius: 14,
    padding: 8,
    marginBottom: 10,
  },
  controlsArea: {
    flex: 1,
    flexDirection: 'column',
    gap: 12,
  },
  transportWrapper: {
    flex: 3,
  },
  rateWrapper: {
    flex: 4,
    justifyContent: 'center',
  },
  selectWrapper: {
    flex: 4,
    justifyContent: 'center',
    // 再生速度ボタンとの間はラベルによる自然な余白がない分、
    // gapに加えてもう少し広めに空ける。
    marginTop: 8,
  },
  selectButton: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    backgroundColor: PRACTICE_COLOR,
    borderRadius: 12,
  },
  selectButtonText: {
    color: '#ffffff',
    fontWeight: '600',
    fontSize: 14,
  },
});
