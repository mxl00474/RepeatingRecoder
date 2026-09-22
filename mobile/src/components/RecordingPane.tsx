import { View, Text, StyleSheet } from 'react-native';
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

/** ボタンの強調色(練習音声・録音音声でボタンの色を統一するため青に固定)。 */
const BUTTON_ACCENT_COLOR = '#1e88e5';

/** 再生位置バーの色(練習音声・録音音声で共通の赤に統一)。 */
const POSITION_COLOR = '#e53935';

/**
 * 録音側の波形+操作ボタンをまとめたペイン(画面下半分)。
 *
 * 高さはすべて`flex`比率で指定し、固定pxには頼らない(`PracticePane`と
 * 統一。画面サイズに関わらず必ず1画面に収まるようにするため)。
 * 波形表示エリア:操作パネル表示エリア = 1:1、操作パネル内は録音ボタン
 * (メイン操作のため大きめ):再生系ボタン = 8:3で固定(`PracticePane`の
 * 再生系ボタンと同じ高さ比率になるよう揃えている。録音の有無でボタン
 * 位置が動かないよう、再生系ボタンは録音がない間も常時表示し無効化/
 * グレーアウトするのみとする)。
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
      <View style={styles.header}>
        <View style={styles.headerDot} />
        <Text style={styles.headerText}>録音音声</Text>
      </View>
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
        <View style={styles.recordRow}>
          <RecordButton status={status} onPress={onRecordButtonPress} />
        </View>
        <View style={styles.transportWrapper}>
          <TransportControls
            idPrefix="recording-"
            isPlaying={status === 'playing'}
            accentColor={BUTTON_ACCENT_COLOR}
            disabled={!hasRecording}
            onPlayPause={onPlayPause}
            onSeekBack={onSeekBack}
            onSeekForward={onSeekForward}
            playAccessibilityLabel="録音の再生"
            pauseAccessibilityLabel="一時停止"
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    margin: 8,
    marginTop: 4,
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
    backgroundColor: RECORDING_COLOR,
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
  recordRow: {
    flex: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  transportWrapper: {
    flex: 3,
  },
});
