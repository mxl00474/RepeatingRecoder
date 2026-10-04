import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import type { AnalysisController } from '../controllers/AnalysisController';
import {
  DEFAULT_APP_SETTINGS,
  type AppSettings,
  type AppSettingsStore,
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

const DEFAULT_SPECTROGRAM_WINDOW_SECONDS =
  DEFAULT_APP_SETTINGS.spectrogramWindowSeconds;
const DEFAULT_SHOW_FORMANTS = DEFAULT_APP_SETTINGS.showFormants;
const DEFAULT_FREQUENCY_SCALE = DEFAULT_APP_SETTINGS.frequencyScale;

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

/** 解析対象の音声(読み込みのたびに version を進める)。 */
export interface AudioSource {
  fileUri: string;
  version: number;
}

export function nextSource(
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
 * MainScreen の音響分析機能(スペクトログラム表示)の状態管理
 * (`functional-design.md`「表示設定: 波形表示とスペクトログラム表示の切替」)。
 *
 * - 起動時に表示設定を復元する(同意がなければ保存値にかかわらず波形で表示)
 * - 表示の切替時に送信同意を確認し、設定を保存する
 * - スペクトログラム表示中のペインの音声だけを解析する
 * - フォルマント表示の ON/OFF・周波数軸(対数/線形)を切り替えて保存する
 *
 * `MainScreen` 専用のフック(controllers を扱うため `hooks/` ではなく
 * `screens/` に置く。`repository-structure.md` 参照)。
 *
 * @returns ペインごとの PaneSpectrogramProps を返す関数。analysis 未指定なら
 *   常に undefined(切替ボタンを出さず波形のみ表示する)
 */
export function useAnalysisDisplay(
  analysis: AnalysisFeature | undefined,
  practiceSource: AudioSource | null,
  recordingSource: AudioSource | null
): (target: AnalysisTarget) => PaneSpectrogramProps | undefined {
  // 設定の読み込みが終わるまでは null(その間は波形で表示する)
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [analysisStates, setAnalysisStates] = useState<
    Record<AnalysisTarget, AnalysisState>
  >({ practice: IDLE_ANALYSIS_STATE, recording: IDLE_ANALYSIS_STATE });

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

  const frequencyScale = settings?.frequencyScale ?? DEFAULT_FREQUENCY_SCALE;

  // スペクトログラム表示中のペインのみ解析する(波形表示なら送信しない)。
  // 解析済み・解析中の同じ音声(同じ周波数軸)は AnalysisController が再送信しない。
  useEffect(() => {
    if (
      analysis &&
      effectiveModes.practice === 'spectrogram' &&
      practiceSource
    ) {
      void analysis.controller.analyze(
        'practice',
        practiceSource.fileUri,
        frequencyScale
      );
    }
  }, [analysis, effectiveModes.practice, practiceSource, frequencyScale]);

  useEffect(() => {
    if (
      analysis &&
      effectiveModes.recording === 'spectrogram' &&
      recordingSource
    ) {
      void analysis.controller.analyze(
        'recording',
        recordingSource.fileUri,
        frequencyScale
      );
    }
  }, [analysis, effectiveModes.recording, recordingSource, frequencyScale]);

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

  const handleToggleFormants = useCallback(() => {
    if (!settings) return;
    updateSettings({ ...settings, showFormants: !settings.showFormants });
  }, [settings, updateSettings]);

  // 周波数軸は両ペイン共通(練習音声と録音音声を同じ軸で比較するため)。
  // 切り替えると、表示中のペインは新しい軸で解析し直す(上の effect)
  const handleToggleFrequencyScale = useCallback(() => {
    if (!settings) return;
    updateSettings({
      ...settings,
      frequencyScale: settings.frequencyScale === 'log' ? 'linear' : 'log',
    });
  }, [settings, updateSettings]);

  const handleRetryAnalysis = useCallback(
    (target: AnalysisTarget) => {
      const source = target === 'practice' ? practiceSource : recordingSource;
      if (analysis && source) {
        void analysis.controller.analyze(
          target,
          source.fileUri,
          frequencyScale
        );
      }
    },
    [analysis, practiceSource, recordingSource, frequencyScale]
  );

  return (target: AnalysisTarget): PaneSpectrogramProps | undefined =>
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
          showFormants: settings?.showFormants ?? DEFAULT_SHOW_FORMANTS,
          onToggleFormants: handleToggleFormants,
          frequencyScale,
          onToggleFrequencyScale: handleToggleFrequencyScale,
        }
      : undefined;
}
