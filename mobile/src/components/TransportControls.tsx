import { View, TouchableOpacity, StyleSheet } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

const ICON_SIZE = 26;
const ICON_COLOR = '#ffffff';

/** 再生アイコン(▶)。Unicode文字は端末のフォントによって字形内で上下中央に
 * 描画されないことがある(Galaxy Fold7の展開画面で顕著に確認された)ため、
 * SVGで自前描画し全端末で確実に中央揃えにする(マイクアイコンと同じ方針)。 */
function PlayIcon({ color }: { color: string }) {
  return (
    <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24">
      <Path d="M7 5L7 19L19 12Z" fill={color} />
    </Svg>
  );
}

/** 一時停止アイコン(||)。 */
function PauseIcon({ color }: { color: string }) {
  return (
    <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24">
      <Rect x={6} y={5} width={4} height={14} rx={1} fill={color} />
      <Rect x={14} y={5} width={4} height={14} rx={1} fill={color} />
    </Svg>
  );
}

/** 早戻しアイコン(◀◀)。 */
function RewindIcon({ color }: { color: string }) {
  return (
    <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24">
      <Path d="M20 5L20 19L12 12ZM12 5L12 19L4 12Z" fill={color} />
    </Svg>
  );
}

/** 早送りアイコン(▶▶)。 */
function FastForwardIcon({ color }: { color: string }) {
  return (
    <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24">
      <Path d="M4 5L4 19L12 12ZM12 5L12 19L20 12Z" fill={color} />
    </Svg>
  );
}

export interface TransportControlsProps {
  isPlaying: boolean;
  onPlayPause: () => void;
  onSeekBack: () => void;
  onSeekForward: () => void;
  /** testIDの接頭辞(練習音声/録音音声で異なるtestIDにするため)。 */
  idPrefix?: string;
  /** 3ボタンの背景色。 */
  accentColor?: string;
  /** trueの場合、全ボタンを無効化しグレーアウト表示する(録音音声が未生成の場合等)。 */
  disabled?: boolean;
  playAccessibilityLabel?: string;
  pauseAccessibilityLabel?: string;
  seekBackAccessibilityLabel?: string;
  seekForwardAccessibilityLabel?: string;
}

const DEFAULT_ACCENT_COLOR = '#1e88e5';

/**
 * 戻る(-10秒)/再生・一時停止/進む(+10秒)の3ボタンを横幅いっぱい・3等分・
 * 大型で表示する再生系コントロール(練習音声・録音音声で共通利用)。
 * 3ボタンとも`accentColor`背景に統一する(アプリ全体でボタンの色を揃える
 * ため)。中央の再生/一時停止ボタンのみ影を付けて主操作であることを示す。
 */
export function TransportControls({
  isPlaying,
  onPlayPause,
  onSeekBack,
  onSeekForward,
  idPrefix = '',
  accentColor = DEFAULT_ACCENT_COLOR,
  disabled = false,
  playAccessibilityLabel = '再生',
  pauseAccessibilityLabel = '一時停止',
  seekBackAccessibilityLabel = '10秒巻き戻し',
  seekForwardAccessibilityLabel = '10秒早送り',
}: TransportControlsProps) {
  return (
    <View style={styles.row}>
      <TouchableOpacity
        testID={`${idPrefix}seek-back-button`}
        accessibilityLabel={seekBackAccessibilityLabel}
        accessibilityState={{ disabled }}
        disabled={disabled}
        style={[
          styles.button,
          { backgroundColor: accentColor },
          disabled && styles.buttonDisabled,
        ]}
        onPress={onSeekBack}
      >
        <RewindIcon color={ICON_COLOR} />
      </TouchableOpacity>
      <TouchableOpacity
        testID={`${idPrefix}play-pause-button`}
        accessibilityLabel={
          isPlaying ? pauseAccessibilityLabel : playAccessibilityLabel
        }
        accessibilityState={{ disabled }}
        disabled={disabled}
        style={[
          styles.button,
          styles.playButton,
          { backgroundColor: accentColor },
          disabled && styles.buttonDisabled,
        ]}
        onPress={onPlayPause}
      >
        {isPlaying ? (
          <PauseIcon color="#ffffff" />
        ) : (
          <PlayIcon color="#ffffff" />
        )}
      </TouchableOpacity>
      <TouchableOpacity
        testID={`${idPrefix}seek-forward-button`}
        accessibilityLabel={seekForwardAccessibilityLabel}
        accessibilityState={{ disabled }}
        disabled={disabled}
        style={[
          styles.button,
          { backgroundColor: accentColor },
          disabled && styles.buttonDisabled,
        ]}
        onPress={onSeekForward}
      >
        <FastForwardIcon color={ICON_COLOR} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    width: '100%',
    // 呼び出し元(PracticePane/RecordingPane)がflexで割り当てた高さを
    // そのまま埋める。固定px指定はしない(画面サイズに関わらず比率で
    // 収まるようにするため)。
    flex: 1,
    gap: 8,
  },
  button: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  playButton: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  buttonDisabled: {
    opacity: 0.35,
    shadowOpacity: 0,
    elevation: 0,
  },
});
