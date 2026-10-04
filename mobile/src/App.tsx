import * as DocumentPicker from 'expo-document-picker';
import { Dimensions, Linking, PixelRatio } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MainScreen, type AnalysisFeature } from './screens/MainScreen';
import { PracticePlaybackController } from './controllers/PracticePlaybackController';
import { RecordingController } from './controllers/RecordingController';
import { ExpoAudioEngine } from './controllers/ExpoAudioEngine';
import { WaveformService } from './services/WaveformService';
import { ExpoAudioDecoder } from './services/ExpoAudioDecoder';
import { AudioLoadError } from './types/AudioLoadError';
import { AnalysisController } from './controllers/AnalysisController';
import { AnalysisApiClient } from './services/AnalysisApiClient';
import { diagnoseAnalysisRequest } from './services/analysisDiagnostics';
import { AppSettingsStore } from './services/AppSettingsStore';
import { ExpoSettingsFile } from './services/ExpoSettingsFile';
import {
  SPECTROGRAM_RENDER_MODE,
  analyzeOptionsFor,
  readAnalysisApiConfig,
} from './services/analysisConfig';

/** PRDで規定された対応フォーマット。 */
const SUPPORTED_EXTENSIONS = ['.mp3', '.wav', '.m4a'];
const SUPPORTED_MIME_TYPES = [
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
];

const audioEngine = new ExpoAudioEngine();
const waveformService = new WaveformService(new ExpoAudioDecoder());
const practicePlaybackController = new PracticePlaybackController(
  audioEngine,
  waveformService
);
const recordingController = new RecordingController(
  audioEngine,
  waveformService
);

/**
 * 音響分析機能(Issue #11)。解析APIのURL・キーはビルド時の環境変数で埋め込む
 * (`docs/operations/deploy-cloud-run.md`「モバイルアプリへの設定」)。
 * 未設定のビルドでは undefined となり、従来どおり波形のみを表示する。
 */
const analysisFeature: AnalysisFeature | undefined = (() => {
  const config = readAnalysisApiConfig({
    // Expo は `process.env.EXPO_PUBLIC_*` の直接参照のみをビルド時に置換する
    url: process.env.EXPO_PUBLIC_ANALYSIS_API_URL,
    apiKey: process.env.EXPO_PUBLIC_ANALYSIS_API_KEY,
  });
  if (!config) return undefined;
  // [調査用・一時的] 送信失敗時の診断(analysisDiagnostics.ts)
  const client = new AnalysisApiClient(
    config,
    undefined,
    __DEV__ ? diagnoseAnalysisRequest : undefined
  );
  const displayWidthPx = Dimensions.get('window').width * PixelRatio.get();
  return {
    controller: new AnalysisController(
      client,
      analyzeOptionsFor(SPECTROGRAM_RENDER_MODE, displayWidthPx)
    ),
    settingsStore: new AppSettingsStore(new ExpoSettingsFile()),
    warmUp: () => client.warmUp(),
    renderMode: SPECTROGRAM_RENDER_MODE,
  };
})();

async function pickAudioFile(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: SUPPORTED_MIME_TYPES,
    copyToCacheDirectory: true,
  });
  if (result.canceled) return null;

  const asset = result.assets[0];
  const isSupported = SUPPORTED_EXTENSIONS.some((extension) =>
    asset.uri.toLowerCase().endsWith(extension)
  );
  if (!isSupported) {
    throw new AudioLoadError(
      '音声ファイルを読み込めませんでした。対応形式(MP3/WAV/M4A)を確認してください',
      asset.uri
    );
  }
  return asset.uri;
}

async function openAppSettings(): Promise<void> {
  await Linking.openSettings();
}

/** アプリのエントリーポイント(`repository-structure.md` 参照)。 */
export default function App() {
  return (
    <SafeAreaProvider>
      <MainScreen
        practicePlaybackController={practicePlaybackController}
        recordingController={recordingController}
        pickAudioFile={pickAudioFile}
        openAppSettings={openAppSettings}
        analysis={analysisFeature}
      />
    </SafeAreaProvider>
  );
}
