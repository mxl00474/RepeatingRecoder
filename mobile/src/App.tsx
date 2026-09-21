import * as DocumentPicker from 'expo-document-picker';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MainScreen } from './screens/MainScreen';
import { PracticePlaybackController } from './controllers/PracticePlaybackController';
import { RecordingController } from './controllers/RecordingController';
import { ExpoAudioEngine } from './controllers/ExpoAudioEngine';
import { WaveformService } from './services/WaveformService';
import { ExpoAudioDecoder } from './services/ExpoAudioDecoder';
import { AudioLoadError } from './types/AudioLoadError';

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
      />
    </SafeAreaProvider>
  );
}
