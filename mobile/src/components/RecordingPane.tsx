import { View, StyleSheet } from 'react-native';
import { WaveformView } from './WaveformView';
import { RecordButton } from './RecordButton';
import { TransportControls } from './TransportControls';
import type { WaveformData } from '../types/WaveformData';
import type { RecordingStatus } from '../types/RecordingState';

export interface RecordingPaneProps {
  /** ペイン全体の高さ(px)。画面の実測サイズから`MainScreen`が計算して渡す。 */
  paneHeight: number;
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

const PADDING = 12;
/** 波形表示エリア:操作パネル表示エリア = 3:1(`PracticePane` と統一。
 * `functional-design.md`「画面レイアウト」参照。機種によりflexの比率解決が
 * 不安定になることがあるため、`paneHeight` からpx単位で明示的に計算する)。 */
const WAVEFORM_RATIO = 0.75;
/**
 * 録音ボタン(72px四方の正方形ボタン)の行は、割合で高さを決めると領域が
 * 狭い機種でボタン自体が`overflow:hidden`により欠けてしまう(実機検証で
 * 判明した不具合)。そのため録音済み音声があり再生系ボタンも表示する場合は
 * 録音ボタンの行に最小限の固定px高さを確保し、残りをすべて再生系ボタン
 * (TransportControls、文字を含まないため縮んでも視認性が保たれる)に
 * 割り当てる。録音済み音声がない場合は録音ボタンの行だけで全体を使う。
 */
const RECORD_ROW_HEIGHT_WITH_TRANSPORT = 88;
const MIN_TRANSPORT_HEIGHT = 40;

/** 録音側の波形+操作ボタンをまとめたペイン(画面下半分)。 */
export function RecordingPane({
  paneHeight,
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
  const contentHeight = Math.max(paneHeight - PADDING * 2, 0);
  const waveformHeight = contentHeight * WAVEFORM_RATIO;
  const controlsHeight = contentHeight * (1 - WAVEFORM_RATIO);
  const recordRowHeight = hasRecording
    ? Math.min(RECORD_ROW_HEIGHT_WITH_TRANSPORT, controlsHeight)
    : controlsHeight;
  const transportHeight = Math.max(
    controlsHeight - recordRowHeight,
    MIN_TRANSPORT_HEIGHT
  );

  return (
    <View
      testID="recording-pane"
      style={[styles.container, { height: paneHeight }]}
    >
      <View style={{ height: waveformHeight, overflow: 'hidden' }}>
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
      <View style={{ height: controlsHeight, overflow: 'hidden' }}>
        <View style={[styles.recordRow, { height: recordRowHeight }]}>
          <RecordButton status={status} onPress={onRecordButtonPress} />
        </View>
        {hasRecording && (
          <View style={{ height: transportHeight }}>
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
    padding: PADDING,
    overflow: 'hidden',
  },
  recordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
