import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PracticePane } from '../components/PracticePane';
import { RecordingPane } from '../components/RecordingPane';
import type { PracticePlaybackController } from '../controllers/PracticePlaybackController';
import type { RecordingController } from '../controllers/RecordingController';
import type { PlaybackRate, PlaybackState } from '../types/PlaybackState';
import { SEEK_STEP_MS } from '../types/PlaybackState';
import type { RecordingState } from '../types/RecordingState';
import type { WaveformData } from '../types/WaveformData';
import { EMPTY_WAVEFORM } from '../types/WaveformData';
import { AudioLoadError } from '../types/AudioLoadError';
import { PermissionDeniedError } from '../types/PermissionDeniedError';
import { TrackNotLoadedError } from '../types/TrackNotLoadedError';

export interface MainScreenProps {
  practicePlaybackController: PracticePlaybackController;
  recordingController: RecordingController;
  /** 端末内の音声ファイルを選択する(キャンセル時はnullを返す)。 */
  pickAudioFile: () => Promise<string | null>;
  /** OSのマイク権限設定画面を開く。 */
  openAppSettings: () => Promise<void>;
}

/**
 * 画面を上下2ペインにレイアウトし、`PracticePane` と `RecordingPane` を配置する
 * ルート画面コンポーネント。コントローラー間の調停(録音開始時の練習音声自動
 * 一時停止など)を行う(`functional-design.md`「MainScreenの責務」参照)。
 */
export function MainScreen({
  practicePlaybackController,
  recordingController,
  pickAudioFile,
  openAppSettings,
}: MainScreenProps) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  // 画面全体の実測サイズから安全領域を除いた残りを、練習音声・録音音声の
  // 2ペインで1:1に分割する。flexの比率指定だけに頼ると、機種によっては
  // 意図した比率で解決されないことがあるため、pxで明示的に計算する。
  const paneHeight = Math.max((windowHeight - insets.top - insets.bottom) / 2, 0);
  const [playbackState, setPlaybackState] = useState<PlaybackState>(() =>
    practicePlaybackController.getState()
  );
  const [practiceWaveform, setPracticeWaveform] =
    useState<WaveformData>(EMPTY_WAVEFORM);
  const [recordingState, setRecordingState] = useState<RecordingState>(() =>
    recordingController.getState()
  );
  const [recordingWaveform, setRecordingWaveform] =
    useState<WaveformData>(EMPTY_WAVEFORM);

  useEffect(
    () => practicePlaybackController.onStateChange(setPlaybackState),
    [practicePlaybackController]
  );

  useEffect(
    () => recordingController.onStateChange(setRecordingState),
    [recordingController]
  );

  // 二重タップによる操作の重複実行(例: 録音開始中の連打)を防ぐためのガード。
  const isBusyRef = useRef(false);

  /**
   * 各操作ハンドラの共通ラッパー。予期しないエラーでアプリがクラッシュしたり
   * 無反応になったりしないよう、`functional-design.md`「エラーハンドリング」
   * の分類に沿って一元的にエラーメッセージを表示する
   * (エラーは再スローせず、UIレイヤーで最終的に握りつぶす)。
   */
  const runAction = useCallback(
    async (action: () => Promise<void>) => {
      if (isBusyRef.current) return;
      isBusyRef.current = true;
      try {
        await action();
      } catch (error) {
        if (error instanceof AudioLoadError) {
          Alert.alert(
            '読み込みエラー',
            '音声ファイルを読み込めませんでした。対応形式(MP3/WAV/M4A)を確認してください'
          );
          return;
        }
        if (error instanceof PermissionDeniedError) {
          Alert.alert('マイクへのアクセスが許可されていません', undefined, [
            { text: 'キャンセル', style: 'cancel' },
            { text: '設定を開く', onPress: () => void openAppSettings() },
          ]);
          return;
        }
        if (error instanceof TrackNotLoadedError) {
          Alert.alert(
            error.message,
            error.target === 'practice'
              ? '先に「練習音声を選択」ボタンでファイルを選択してください'
              : '録音ボタンで発話を録音してください'
          );
          return;
        }
        // 予期しないエラーは状態をリセットせずログにのみ記録し、
        // 「再生中にエラーが発生しました」の汎用メッセージを表示する
        // (PRD非機能要件「アプリがクラッシュしない」に対応)。
        console.error(error);
        Alert.alert(
          'エラーが発生しました',
          '再生中にエラーが発生しました。もう一度お試しください'
        );
      } finally {
        isBusyRef.current = false;
      }
    },
    [openAppSettings]
  );

  const handleSelectPracticeFile = useCallback(
    () =>
      runAction(async () => {
        const fileUri = await pickAudioFile();
        if (!fileUri) return;

        const track = await practicePlaybackController.load(fileUri);
        setPracticeWaveform(track.waveform);
      }),
    [runAction, pickAudioFile, practicePlaybackController]
  );

  const handlePracticePlayPause = useCallback(
    () =>
      runAction(async () => {
        if (playbackState.status === 'playing') {
          await practicePlaybackController.pause();
        } else {
          await practicePlaybackController.play();
        }
      }),
    [runAction, playbackState.status, practicePlaybackController]
  );

  const handleSeekBack = useCallback(
    () =>
      runAction(() => practicePlaybackController.seekBy(-SEEK_STEP_MS)),
    [runAction, practicePlaybackController]
  );

  const handleSeekForward = useCallback(
    () => runAction(() => practicePlaybackController.seekBy(SEEK_STEP_MS)),
    [runAction, practicePlaybackController]
  );

  const handleSeek = useCallback(
    (positionMs: number) =>
      runAction(() => practicePlaybackController.seekTo(positionMs)),
    [runAction, practicePlaybackController]
  );

  const handleChangeRate = useCallback(
    (rate: PlaybackRate) =>
      runAction(() => practicePlaybackController.setPlaybackRate(rate)),
    [runAction, practicePlaybackController]
  );

  const handleRecordButtonPress = useCallback(
    () =>
      runAction(async () => {
        if (recordingState.status === 'recording') {
          const recording = await recordingController.stopRecording();
          setRecordingWaveform(recording.waveform);
          await recordingController.play();
          return;
        }

        // 録音ボタン押下時は練習音声を必ず一時停止する。
        // 両方が同時に再生されるとリピーティング練習の妨げになるため。
        if (playbackState.status === 'playing') {
          await practicePlaybackController.pause();
        }

        await recordingController.startRecording();
      }),
    [
      runAction,
      recordingState.status,
      playbackState.status,
      recordingController,
      practicePlaybackController,
    ]
  );

  const handleRecordingPlayPause = useCallback(
    () =>
      runAction(async () => {
        if (recordingState.status === 'playing') {
          await recordingController.pause();
        } else {
          await recordingController.play();
        }
      }),
    [runAction, recordingState.status, recordingController]
  );

  const handleRecordingSeekBack = useCallback(
    () => runAction(() => recordingController.seekBy(-SEEK_STEP_MS)),
    [runAction, recordingController]
  );

  const handleRecordingSeekForward = useCallback(
    () => runAction(() => recordingController.seekBy(SEEK_STEP_MS)),
    [runAction, recordingController]
  );

  return (
    <View
      testID="main-screen"
      style={[
        styles.container,
        { paddingTop: insets.top, paddingBottom: insets.bottom },
      ]}
    >
      {/*
        1:1・3:1の比率はpx単位で計算して各ペインに割り当てているが、
        機種差や実測値のズレで想定より内容が大きくなる可能性がある。
        通常のViewだとその場合に要素が画面外に見えなくなってしまうため、
        ScrollViewにして「はみ出しても必ずスクロールして辿り着ける」
        ようにする(要素が完全に不可視になることを防ぐ安全策)。
      */}
      <ScrollView
        testID="main-scroll-view"
        showsVerticalScrollIndicator={false}
      >
        <PracticePane
          paneHeight={paneHeight}
          waveform={practiceWaveform}
          positionMs={playbackState.positionMs}
          durationMs={playbackState.durationMs}
          status={playbackState.status}
          playbackRate={playbackState.playbackRate}
          onSeek={handleSeek}
          onPlayPause={handlePracticePlayPause}
          onSeekBack={handleSeekBack}
          onSeekForward={handleSeekForward}
          onChangeRate={handleChangeRate}
          onSelectFile={handleSelectPracticeFile}
        />
        <RecordingPane
          paneHeight={paneHeight}
          waveform={recordingWaveform}
          positionMs={recordingState.positionMs}
          durationMs={recordingState.durationMs}
          status={recordingState.status}
          hasRecording={
            recordingState.status !== 'recording' &&
            recordingState.durationMs > 0
          }
          onRecordButtonPress={handleRecordButtonPress}
          onPlayPause={handleRecordingPlayPause}
          onSeekBack={handleRecordingSeekBack}
          onSeekForward={handleRecordingSeekForward}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
});
