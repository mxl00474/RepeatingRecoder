import { View, StyleSheet } from 'react-native';
import { WaveformView } from './WaveformView';
import { RecordButton } from './RecordButton';
import { TransportControls } from './TransportControls';
import type { WaveformData } from '../types/WaveformData';
import type { RecordingStatus } from '../types/RecordingState';

export interface RecordingPaneProps {
  waveform: WaveformData;
  positionMs: number;
  durationMs: number;
  status: RecordingStatus;
  /** 再生可能な録音が存在するか(再生系コントロールの表示制御用)。 */
  hasRecording: boolean;
  onRecordButtonPress: () => void;
  onPlayPause: () => void;
  onSeekBack: () => void;
  onSeekForward: () => void;
}

/** アクセントカラー(オレンジ系、録音音声の波形。`functional-design.md`「カラーコーディング」参照)。 */
const RECORDING_COLOR = '#fb8c00';

/** 再生位置バーの色(練習音声・録音音声で共通の赤に統一)。 */
const POSITION_COLOR = '#e53935';

/**
 * 録音側の波形+操作ボタンをまとめたペイン(画面下半分)。
 *
 * 高さはすべて`flex`比率で指定し、固定pxには頼らない(`PracticePane`と
 * 統一。画面サイズに関わらず必ず1画面に収まるようにするため)。
 * 波形表示エリア:操作パネル表示エリア = 2:1、操作パネル内は録音済み音声が
 * ある場合 録音ボタン:再生系ボタン = 2:3、ない場合は録音ボタンのみで全体を使う。
 */
export function RecordingPane({
  waveform,
  positionMs,
  durationMs,
  status,
  hasRecording,
  onRecordButtonPress,
  onPlayPause,
  onSeekBack,
  onSeekForward,
}: RecordingPaneProps) {
  return (
    <View testID="recording-pane" style={styles.container}>
      <View style={styles.waveformArea}>
        <WaveformView
          testID="recording-waveform"
          waveform={waveform}
          positionMs={positionMs}
          durationMs={durationMs}
          color={RECORDING_COLOR}
          positionColor={POSITION_COLOR}
          hasContent={durationMs > 0}
        />
      </View>
      <View style={styles.controlsArea}>
        <View
          style={[
            styles.recordRow,
            { flex: hasRecording ? 2 : 5 },
          ]}
        >
          <RecordButton status={status} onPress={onRecordButtonPress} />
        </View>
        {hasRecording && (
          <View style={styles.transportWrapper}>
            <TransportControls
              idPrefix="recording-"
              isPlaying={status === 'playing'}
              onPlayPause={onPlayPause}
              onSeekBack={onSeekBack}
              onSeekForward={onSeekForward}
              playAccessibilityLabel="録音の再生"
              pauseAccessibilityLabel="一時停止"
            />
          </View>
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
  waveformArea: {
    flex: 2,
  },
  controlsArea: {
    flex: 1,
    flexDirection: 'column',
  },
  recordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  transportWrapper: {
    flex: 3,
  },
});
