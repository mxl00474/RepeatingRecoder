import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { PracticePane } from '../components/PracticePane';
import { RecordingPane } from '../components/RecordingPane';
import type { PracticePlaybackController } from '../controllers/PracticePlaybackController';
import type { RecordingController } from '../controllers/RecordingController';
import type { PlaybackRate, PlaybackState } from '../types/PlaybackState';
import { SEEK_STEP_MS } from '../types/PlaybackState';
import type { RecordingState } from '../types/RecordingState';
import type { WaveformData } from '../types/WaveformData';
import { AudioLoadError } from '../types/AudioLoadError';
import { PermissionDeniedError } from '../types/PermissionDeniedError';

const EMPTY_WAVEFORM: WaveformData = { peaks: [], sampleCount: 0 };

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

  const handleSelectPracticeFile = useCallback(async () => {
    try {
      const fileUri = await pickAudioFile();
      if (!fileUri) return;

      const track = await practicePlaybackController.load(fileUri);
      setPracticeWaveform(track.waveform);
    } catch (error) {
      if (error instanceof AudioLoadError) {
        Alert.alert(
          '読み込みエラー',
          '音声ファイルを読み込めませんでした。対応形式(MP3/WAV/M4A)を確認してください'
        );
        return;
      }
      throw error;
    }
  }, [pickAudioFile, practicePlaybackController]);

  const handlePracticePlayPause = useCallback(async () => {
    if (playbackState.status === 'playing') {
      await practicePlaybackController.pause();
    } else {
      await practicePlaybackController.play();
    }
  }, [playbackState.status, practicePlaybackController]);

  const handleSeekBack = useCallback(
    () => practicePlaybackController.seekBy(-SEEK_STEP_MS),
    [practicePlaybackController]
  );

  const handleSeekForward = useCallback(
    () => practicePlaybackController.seekBy(SEEK_STEP_MS),
    [practicePlaybackController]
  );

  const handleSeek = useCallback(
    (positionMs: number) => practicePlaybackController.seekTo(positionMs),
    [practicePlaybackController]
  );

  const handleChangeRate = useCallback(
    (rate: PlaybackRate) => practicePlaybackController.setPlaybackRate(rate),
    [practicePlaybackController]
  );

  const handleRecordButtonPress = useCallback(async () => {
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

    try {
      await recordingController.startRecording();
    } catch (error) {
      if (error instanceof PermissionDeniedError) {
        Alert.alert('マイクへのアクセスが許可されていません', undefined, [
          { text: 'キャンセル', style: 'cancel' },
          { text: '設定を開く', onPress: () => void openAppSettings() },
        ]);
        return;
      }
      throw error;
    }
  }, [
    recordingState.status,
    playbackState.status,
    recordingController,
    practicePlaybackController,
    openAppSettings,
  ]);

  const handleRecordingPlayPause = useCallback(async () => {
    if (recordingState.status === 'playing') {
      await recordingController.pause();
    } else {
      await recordingController.play();
    }
  }, [recordingState.status, recordingController]);

  return (
    <View testID="main-screen" style={styles.container}>
      <View style={styles.topPane}>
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
        />
        <TouchableOpacity
          testID="select-practice-file-button"
          style={styles.selectButton}
          onPress={handleSelectPracticeFile}
        >
          <Text>練習音声を選択</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.bottomPane}>
        <RecordingPane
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
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topPane: {
    flex: 1,
  },
  bottomPane: {
    flex: 1,
  },
  selectButton: {
    alignItems: 'center',
    padding: 8,
  },
});
