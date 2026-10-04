import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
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
import {
  nextSource,
  useAnalysisDisplay,
  type AnalysisFeature,
  type AudioSource,
} from './useAnalysisDisplay';

export type { AnalysisFeature } from './useAnalysisDisplay';

export interface MainScreenProps {
  practicePlaybackController: PracticePlaybackController;
  recordingController: RecordingController;
  /** 端末内の音声ファイルを選択する(キャンセル時はnullを返す)。 */
  pickAudioFile: () => Promise<string | null>;
  /** OSのマイク権限設定画面を開く。 */
  openAppSettings: () => Promise<void>;
  /** 音響分析機能(未指定の場合は波形のみ)。 */
  analysis?: AnalysisFeature;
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
  analysis,
}: MainScreenProps) {
  const insets = useSafeAreaInsets();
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
  // 解析対象の音声。同じファイルを読み込み直した場合も解析をやり直すよう、
  // 読み込みのたびに version を進める
  const [practiceSource, setPracticeSource] = useState<AudioSource | null>(
    null
  );
  const [recordingSource, setRecordingSource] = useState<AudioSource | null>(
    null
  );
  useEffect(
    () => practicePlaybackController.onStateChange(setPlaybackState),
    [practicePlaybackController]
  );

  useEffect(
    () => recordingController.onStateChange(setRecordingState),
    [recordingController]
  );

  const paneSpectrogramProps = useAnalysisDisplay(
    analysis,
    practiceSource,
    recordingSource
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
        analysis?.controller.invalidate('practice');
        setPracticeSource((previous) => nextSource(previous, track.fileUri));
      }),
    [runAction, pickAudioFile, practicePlaybackController, analysis]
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
    () => runAction(() => practicePlaybackController.seekBy(-SEEK_STEP_MS)),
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
          // 解析は自動再生を開始した後に始める(録音停止から自動再生までの
          // 300ms要件に影響させないため。解析自体は上の useEffect が行う)
          setRecordingSource((previous) =>
            nextSource(previous, recording.fileUri)
          );
          return;
        }

        // 録音ボタン押下時は練習音声を必ず一時停止する。
        // 両方が同時に再生されるとリピーティング練習の妨げになるため。
        if (playbackState.status === 'playing') {
          await practicePlaybackController.pause();
        }

        await recordingController.startRecording();
        analysis?.controller.invalidate('recording');
        // 録音中は解析対象なし(前回の録音ファイルは録音開始時に破棄されるため)
        setRecordingSource(null);
      }),
    [
      runAction,
      recordingState.status,
      playbackState.status,
      recordingController,
      practicePlaybackController,
      analysis,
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
      <PracticePane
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
        spectrogram={paneSpectrogramProps('practice')}
      />
      <RecordingPane
        waveform={recordingWaveform}
        positionMs={recordingState.positionMs}
        durationMs={recordingState.durationMs}
        status={recordingState.status}
        hasRecording={
          recordingState.status !== 'recording' && recordingState.durationMs > 0
        }
        onRecordButtonPress={handleRecordButtonPress}
        onPlayPause={handleRecordingPlayPause}
        onSeekBack={handleRecordingSeekBack}
        onSeekForward={handleRecordingSeekForward}
        spectrogram={paneSpectrogramProps('recording')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f2f3f5',
  },
});
