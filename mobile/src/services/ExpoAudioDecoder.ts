import { File } from 'expo-file-system';
import { decodeAudioData } from 'react-native-audio-api';
import type { AudioDecoder } from './AudioDecoder';
import { parseWavPcmAmplitudes } from './wavPcmParser';
import { extractAmplitudesFromAudioBuffer } from './pcmAmplitudeExtractor';

/**
 * `AudioDecoder` の本番実装。
 *
 * WAV(非圧縮PCM)はバイト列を直接パースして振幅データを取得する
 * (`wavPcmParser.ts`)。MP3/M4A(圧縮コーデック)は`react-native-audio-api`の
 * `decodeAudioData`でPCM(`AudioBuffer`)にデコードし、`pcmAmplitudeExtractor.ts`
 * で振幅データに変換する(内部でFFmpegによるデコードが行われる。採用理由は
 * `architecture.md`「音声再生・録音ライブラリの選定調査」、調査の詳細は
 * `.steering/20260922-mp3-m4a-waveform-decoding/design.md`参照)。
 * 実機での検証ができないCLIサンドボックス環境のため、vitestのカバレッジ
 * 対象から除外している(`vitest.config.ts` 参照)。パース・変換本体のロジックは
 * `wavPcmParser.ts`/`pcmAmplitudeExtractor.ts` として切り出し、そちらは
 * 実機なしで決定的にテスト済み。
 */
export class ExpoAudioDecoder implements AudioDecoder {
  async decode(fileUri: string): Promise<number[]> {
    const isWav = /\.wav$/i.test(fileUri);
    if (isWav) {
      const bytes = await new File(fileUri).bytes();
      return parseWavPcmAmplitudes(bytes);
    }

    const audioBuffer = await decodeAudioData(fileUri);
    return extractAmplitudesFromAudioBuffer(audioBuffer);
  }
}
