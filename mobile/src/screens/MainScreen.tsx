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
import type { AnalysisController } from '../controllers/AnalysisController';
import type {
  AppSettings,
  AppSettingsStore,
} from '../services/AppSettingsStore';
import {
  IDLE_ANALYSIS_STATE,
  type AnalysisState,
  type AnalysisTarget,
  type DisplayMode,
  type SpectrogramRenderMode,
  type SpectrogramWindowSeconds,
} from '../types/AnalysisState';
import type { PaneSpectrogramProps } from '../components/SpectrogramView';
import { DEFAULT_APP_SETTINGS } from '../services/AppSettingsStore';

const DEFAULT_SPECTROGRAM_WINDOW_SECONDS =
  DEFAULT_APP_SETTINGS.spectrogramWindowSeconds;

/**
 * 音響分析機能(スペクトログラム表示)の依存一式。解析APIが未設定のビルドでは
 * 渡さない(その場合、切替ボタンを表示せず従来どおり波形のみを表示する)。
 */
export interface AnalysisFeature {
  controller: AnalysisController;
  settingsStore: AppSettingsStore;
  /** 解析サーバーを起動させておく(コールドスタート対策)。 */
  warmUp: () => void;
  renderMode: SpectrogramRenderMode;
}

const CONSENT_TITLE = '音声を解析サーバーへ送信します';
const CONSENT_MESSAGE =
  'スペクトログラムを表示するため、この音声を解析サーバーへ送信します。音声はサーバーに保存されず、解析後すぐに破棄されます。';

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

/** 解析対象の音声(読み込みのたびに version を進める)。 */
interface AudioSource {
  fileUri: string;
  version: number;
}

function nextSource(
  previous: AudioSource | null,
  fileUri: string
): AudioSource {
  return { fileUri, version: (previous?.version ?? 0) + 1 };
}

/** 音声送信への同意を確認する(同意した場合 true)。 */
function confirmAnalysisConsent(): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      CONSENT_TITLE,
      CONSENT_MESSAGE,
      [
        { text: '同意しない', style: 'cancel', onPress: () => resolve(false) },
        { text: '同意する', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    );
  });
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
  // 設定の読み込みが終わるまでは null(その間は波形で表示する)
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [analysisStates, setAnalysisStates] = useState<
    Record<AnalysisTarget, AnalysisState>
  >({ practice: IDLE_ANALYSIS_STATE, recording: IDLE_ANALYSIS_STATE });

  useEffect(
    () => practicePlaybackController.onStateChange(setPlaybackState),
    [practicePlaybackController]
  );

  useEffect(
    () => recordingController.onStateChange(setRecordingState),
    [recordingController]
  );

  useEffect(() => {
    if (!analysis) return;
    let active = true;
    void analysis.settingsStore.load().then((loaded) => {
      if (!active) return;
      setSettings(loaded);
      if (loaded.analysisConsent) analysis.warmUp();
    });
    return () => {
      active = false;
    };
  }, [analysis]);

  useEffect(() => {
    if (!analysis) return;
    return analysis.controller.onStateChange((target, state) =>
      setAnalysisStates((previous) => ({ ...previous, [target]: state }))
    );
  }, [analysis]);

  /**
   * 実際に表示するモード。同意がない場合は、保存された設定にかかわらず
   * 波形で表示する(`functional-design.md`「表示設定」の起動時ルール)。
   */
  const effectiveModes: Record<AnalysisTarget, DisplayMode> = {
    practice:
      settings?.analysisConsent === true
        ? settings.displayModes.practice
        : 'waveform',
    recording:
      settings?.analysisConsent === true
        ? settings.displayModes.recording
        : 'waveform',
  };

  // スペクトログラム表示中のペインのみ解析する(波形表示なら送信しない)。
  // 解析済み・解析中の同じ音声は AnalysisController が再送信しない。
  useEffect(() => {
    if (
      analysis &&
      effectiveModes.practice === 'spectrogram' &&
      practiceSource
    ) {
      void analysis.controller.analyze('practice', practiceSource.fileUri);
    }
  }, [analysis, effectiveModes.practice, practiceSource]);

  useEffect(() => {
    if (
      analysis &&
      effectiveModes.recording === 'spectrogram' &&
      recordingSource
    ) {
      void analysis.controller.analyze('recording', recordingSource.fileUri);
    }
  }, [analysis, effectiveModes.recording, recordingSource]);

  const updateSettings = useCallback(
    (next: AppSettings) => {
      setSettings(next);
      analysis?.settingsStore.save(next).catch((error: unknown) => {
        // 保存に失敗しても表示は切り替える(次回起動時に既定値に戻るのみ)
        console.error(error);
      });
    },
    [analysis]
  );

  const handleChangeDisplayMode = useCallback(
    async (target: AnalysisTarget, mode: DisplayMode) => {
      if (!settings) return;
      if (mode === 'spectrogram' && !settings.analysisConsent) {
        const consented = await confirmAnalysisConsent();
        if (!consented) return;
        analysis?.warmUp();
        updateSettings({
          ...settings,
          analysisConsent: true,
          displayModes: { ...settings.displayModes, [target]: mode },
        });
        return;
      }
      updateSettings({
        ...settings,
        displayModes: { ...settings.displayModes, [target]: mode },
      });
    },
    [settings, updateSettings, analysis]
  );

  const handleChangeWindow = useCallback(
    (windowSeconds: SpectrogramWindowSeconds) => {
      if (!settings) return;
      updateSettings({ ...settings, spectrogramWindowSeconds: windowSeconds });
    },
    [settings, updateSettings]
  );

  const handleRetryAnalysis = useCallback(
    (target: AnalysisTarget) => {
      const source = target === 'practice' ? practiceSource : recordingSource;
      if (analysis && source) {
        void analysis.controller.analyze(target, source.fileUri);
      }
    },
    [analysis, practiceSource, recordingSource]
  );

  const paneSpectrogramProps = (
    target: AnalysisTarget
  ): PaneSpectrogramProps | undefined =>
    analysis
      ? {
          displayMode: effectiveModes[target],
          onChangeDisplayMode: (mode) =>
            void handleChangeDisplayMode(target, mode),
          state: analysisStates[target],
          windowSeconds:
            settings?.spectrogramWindowSeconds ??
            DEFAULT_SPECTROGRAM_WINDOW_SECONDS,
          onChangeWindow: handleChangeWindow,
          renderMode: analysis.renderMode,
          onRetry: () => handleRetryAnalysis(target),
        }
      : undefined;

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
