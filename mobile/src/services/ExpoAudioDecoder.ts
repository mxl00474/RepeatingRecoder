import { File } from 'expo-file-system';
import type { AudioDecoder } from './AudioDecoder';
import { parseWavPcmAmplitudes } from './wavPcmParser';

/**
 * `AudioDecoder` の本番実装。
 *
 * WAV(非圧縮PCM)はバイト列を直接パースして振幅データを取得できるが、
 * MP3/M4A(圧縮コーデック)はexpo-file-system単体では波形抽出に必要な
 * サンプル単位のデコードができない(`architecture.md`「音声再生・録音
 * ライブラリの選定調査」参照。expo-audioの`useAudioSampleListener`による
 * リアルタイム振幅取得は別途の実装・実機検証が必要なためP1で対応する)。
 * 実機での検証ができないCLIサンドボックス環境のため、vitestのカバレッジ
 * 対象から除外している(`vitest.config.ts` 参照)。パース本体のロジックは
 * `wavPcmParser.ts` として切り出し、そちらは実機なしで決定的にテスト済み。
 */
export class ExpoAudioDecoder implements AudioDecoder {
  async decode(fileUri: string): Promise<number[]> {
    const isWav = /\.wav$/i.test(fileUri);
    if (!isWav) {
      throw new Error(
        'MP3/M4Aの波形デコードは未対応です(P1で対応予定。functional-design.md参照)'
      );
    }

    const bytes = await new File(fileUri).bytes();
    return parseWavPcmAmplitudes(bytes);
  }
}
