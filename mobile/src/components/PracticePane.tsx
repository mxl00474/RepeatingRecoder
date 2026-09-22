import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { WaveformView } from './WaveformView';
import { TransportControls } from './TransportControls';
import { PlaybackRateControls } from './PlaybackRateControls';
import type { WaveformData } from '../types/WaveformData';
import type { PlaybackStatus, PlaybackRate } from '../types/PlaybackState';

export interface PracticePaneProps {
  /** ペイン全体の高さ(px)。画面の実測サイズから`MainScreen`が計算して渡す。 */
  paneHeight: number;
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

const PADDING = 12;
/** 波形表示エリア:操作パネル表示エリア = 3:1(機種によりflexの比率解決が
 * 不安定になることがあるため、`paneHeight` からpx単位で明示的に計算する)。 */
const WAVEFORM_RATIO = 0.75;
/**
 * 再生速度・ファイル選択ボタンはテキストを含むため、割合で高さを決めると
 * 領域が狭い機種で文字が`overflow:hidden`により上下に切れてしまう
 * (実機検証で確認された不具合)。そのため両者は内容が収まる最小限の
 * 固定px高さを確保し、残りをすべて再生系ボタン(TransportControls、
 * 文字を含まないため縮んでも視認性が保たれる)に割り当てる。
 */
const RATE_CONTROLS_HEIGHT = 56;
const SELECT_BUTTON_HEIGHT = 40;
const MIN_TRANSPORT_HEIGHT = 40;

/** 練習音声側の波形+操作ボタンをまとめたペイン(画面上半分)。 */
export function PracticePane(props: PracticePaneProps) {
  const contentHeight = Math.max(props.paneHeight - PADDING * 2, 0);
  const waveformHeight = contentHeight * WAVEFORM_RATIO;
  const controlsHeight = contentHeight * (1 - WAVEFORM_RATIO);
  const transportHeight = Math.max(
    controlsHeight - RATE_CONTROLS_HEIGHT - SELECT_BUTTON_HEIGHT,
    MIN_TRANSPORT_HEIGHT
  );

  return (
    <View
      testID="practice-pane"
      style={[styles.container, { height: props.paneHeight }]}
    >
      <View style={{ height: waveformHeight, overflow: 'hidden' }}>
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
      <View style={{ height: controlsHeight, overflow: 'hidden' }}>
        <View style={{ height: transportHeight }}>
          <TransportControls
            isPlaying={props.status === 'playing'}
            onPlayPause={props.onPlayPause}
            onSeekBack={props.onSeekBack}
            onSeekForward={props.onSeekForward}
          />
        </View>
        <View style={{ height: RATE_CONTROLS_HEIGHT, justifyContent: 'center' }}>
          <PlaybackRateControls
            playbackRate={props.playbackRate}
            onChangeRate={props.onChangeRate}
          />
        </View>
        <View style={{ height: SELECT_BUTTON_HEIGHT, justifyContent: 'center' }}>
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
    padding: PADDING,
    overflow: 'hidden',
  },
  selectButton: {
    alignItems: 'center',
    padding: 4,
  },
  selectButtonText: {
    color: '#212121',
  },
});
