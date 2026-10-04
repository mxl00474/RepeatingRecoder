import type { FrequencyScale } from '../types/AudioAnalysis';
import type {
  AnalysisTarget,
  DisplayMode,
  SpectrogramWindowSeconds,
} from '../types/AnalysisState';

/**
 * アプリ設定(`functional-design.md`「表示設定: 波形表示とスペクトログラム
 * 表示の切替」参照)。
 */
export interface AppSettings {
  /** 音声を解析サーバーへ送信することへの同意。 */
  analysisConsent: boolean;
  /** ペインごとの表示モード。 */
  displayModes: Record<AnalysisTarget, DisplayMode>;
  /** スペクトログラムの表示窓の長さ(秒)。null は音声全体。 */
  spectrogramWindowSeconds: SpectrogramWindowSeconds;
  /** スペクトログラム上にフォルマント(F1/F2/F3)を重ねて表示するか(両ペイン共通)。 */
  showFormants: boolean;
  /** スペクトログラムの周波数軸(両ペイン共通。比較しやすいよう揃える)。 */
  frequencyScale: FrequencyScale;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  analysisConsent: false,
  displayModes: { practice: 'waveform', recording: 'waveform' },
  spectrogramWindowSeconds: 3,
  showFormants: true,
  frequencyScale: 'log',
};

const SETTINGS_VERSION = 1;

/** 設定ファイルの読み書き(本番は `ExpoSettingsFile`、テストでは差し替える)。 */
export interface SettingsFile {
  /** ファイルがない場合は null を返す。 */
  read(): Promise<string | null>;
  write(text: string): Promise<void>;
}

/**
 * 設定ファイルの内容を解釈する。壊れている・未知の値の場合は、その項目を
 * 既定値にする(アプリの起動を妨げない)。
 */
export function parseAppSettings(text: string | null): AppSettings {
  if (text === null) return DEFAULT_APP_SETTINGS;
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
  if (typeof json !== 'object' || json === null) return DEFAULT_APP_SETTINGS;
  const record = json as Record<string, unknown>;
  const modes = (
    typeof record.displayModes === 'object' && record.displayModes !== null
      ? record.displayModes
      : {}
  ) as Record<string, unknown>;
  return {
    analysisConsent: record.analysisConsent === true,
    displayModes: {
      practice: toDisplayMode(modes.practice),
      recording: toDisplayMode(modes.recording),
    },
    spectrogramWindowSeconds: toWindowSeconds(record.spectrogramWindowSeconds),
    // 項目追加前(Phase 1)の設定ファイルには存在しないため、boolean 以外は既定値
    showFormants:
      typeof record.showFormants === 'boolean'
        ? record.showFormants
        : DEFAULT_APP_SETTINGS.showFormants,
    frequencyScale: record.frequencyScale === 'linear' ? 'linear' : 'log',
  };
}

function toDisplayMode(value: unknown): DisplayMode {
  return value === 'spectrogram' ? 'spectrogram' : 'waveform';
}

function toWindowSeconds(value: unknown): SpectrogramWindowSeconds {
  if (value === 1 || value === 3 || value === 10 || value === null) {
    return value;
  }
  return DEFAULT_APP_SETTINGS.spectrogramWindowSeconds;
}

/** アプリ設定の保存・取得(`settings.json`)。 */
export class AppSettingsStore {
  constructor(private readonly file: SettingsFile) {}

  /** 設定を読み込む。読み込みに失敗した場合は既定値を返す。 */
  async load(): Promise<AppSettings> {
    try {
      return parseAppSettings(await this.file.read());
    } catch {
      return DEFAULT_APP_SETTINGS;
    }
  }

  async save(settings: AppSettings): Promise<void> {
    await this.file.write(
      JSON.stringify({ version: SETTINGS_VERSION, ...settings })
    );
  }
}
