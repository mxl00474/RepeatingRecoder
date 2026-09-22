import type { AudioDecoder } from './AudioDecoder';
import type { WaveformData } from '../types/WaveformData';
import { AudioLoadError } from '../types/AudioLoadError';

/**
 * 波形バーの表示本数(`PracticePlaybackController`/`RecordingController`共通)。
 * 増やすほど波形の解像度は上がるが、`WaveformView`はこの本数分のSVG要素を
 * 描画するため描画負荷とのトレードオフがある(PR #10レビュー参照)。
 */
export const TARGET_WAVEFORM_SAMPLE_COUNT = 1000;

/**
 * 生の振幅データを目標本数のバケットに分割し、各バケット内の最大振幅値を
 * 代表値として採用する(ピーク抽出方式。`functional-design.md`「アルゴリズム
 * 設計」参照)。
 *
 * 各バケットの範囲は生データ全体の長さに対する比率(`i/targetSampleCount`〜
 * `(i+1)/targetSampleCount`)で決定する(固定バケットサイズではなく)。これにより、
 * 生データの要素数が`targetSampleCount`より少ない場合(例: 録音中の
 * メータリング値のように取得間隔が粗い場合)でも、全バケットに均等に値が
 * 分配される。固定バケットサイズ方式だと、要素数が少ない場合に先頭側の
 * バケットにしか値が入らず、残りが0になる(波形が左に圧縮されて見える)
 * 問題があった。
 */
function downsample(
  rawAmplitudes: number[],
  targetSampleCount: number
): number[] {
  const peaks: number[] = [];

  for (let i = 0; i < targetSampleCount; i++) {
    const start = Math.floor((i * rawAmplitudes.length) / targetSampleCount);
    // 生データが少ない場合でも各バケットが最低1要素を参照できるよう、
    // 比率による終端と`start + 1`の大きい方を採用する。
    const end = Math.min(
      Math.max(
        start + 1,
        Math.floor(((i + 1) * rawAmplitudes.length) / targetSampleCount)
      ),
      rawAmplitudes.length
    );

    // ループで最大値を求める(長尺音声だとbucketの要素数が
    // 数万を超えうるため、Math.max(...bucket)のスプレッド構文は
    // 引数上限に抵触する可能性があり使用しない)
    let peak = 0;
    for (let j = start; j < end; j++) {
      if (rawAmplitudes[j] > peak) peak = rawAmplitudes[j];
    }
    peaks.push(peak);
  }

  return peaks;
}

/** 全バケットの最大値を1.0として、各ピーク値を0.0〜1.0の範囲にスケーリングする。 */
function normalize(peaks: number[]): number[] {
  const max = Math.max(...peaks, 0.0001); // 0除算防止
  return peaks.map((p) => p / max);
}

/**
 * 音声ファイルから振幅データを抽出し、画面幅に応じたバー本数に間引いた
 * `WaveformData` を生成するサービス(`functional-design.md` 参照)。
 */
export class WaveformService {
  constructor(private readonly decoder: AudioDecoder) {}

  async generate(
    fileUri: string,
    targetSampleCount: number
  ): Promise<WaveformData> {
    let rawAmplitudes: number[];
    try {
      rawAmplitudes = await this.decoder.decode(fileUri);
    } catch (cause) {
      throw new AudioLoadError(
        '音声ファイルを読み込めませんでした。対応形式(MP3/WAV/M4A)を確認してください',
        fileUri,
        cause instanceof Error ? cause : undefined
      );
    }

    const peaks = normalize(downsample(rawAmplitudes, targetSampleCount));
    return { peaks, sampleCount: peaks.length };
  }

  /**
   * 既に取得済みの振幅データ(録音中のリアルタイムメータリング値等)から
   * `WaveformData` を生成する。ファイルデコードを伴わないため同期的に実行できる
   * (`ExpoAudioDecoder`を経由しない録音音声側の波形生成で使用。Issue #3参照)。
   */
  generateFromAmplitudes(
    rawAmplitudes: number[],
    targetSampleCount: number
  ): WaveformData {
    const peaks = normalize(downsample(rawAmplitudes, targetSampleCount));
    return { peaks, sampleCount: peaks.length };
  }
}
