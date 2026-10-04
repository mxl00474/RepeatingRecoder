import type {
  AudioAnalysis,
  FormantTrack,
  FormantValues,
  FrequencyScale,
  SpectrogramData,
} from '../types/AudioAnalysis';
import { AnalysisError, type AnalysisErrorCode } from '../types/AnalysisError';
import { decodeBase64 } from './base64';
import { xhrFetch } from './xhrFetch';

/** 解析APIの接続設定(ビルド時の環境変数から作る。App.tsx 参照)。 */
export interface AnalysisApiConfig {
  /** 例: https://xxx.a.run.app(末尾の `/` なし)。 */
  baseUrl: string;
  apiKey: string;
  /** 解析リクエストのタイムアウト(既定30秒。コールドスタートを含めても収まる値)。 */
  timeoutMs?: number;
}

export interface AnalyzeOptions {
  frequencyScale: FrequencyScale;
  /** 指定した場合、サーバーが時間方向を間引く(表示方式 `fit`)。 */
  maxTimeFrames?: number;
}

/** `AnalysisController` が依存する解析APIのインターフェース(テストで差し替える)。 */
export interface AnalysisApi {
  analyze(
    fileUri: string,
    options: AnalyzeOptions,
    signal?: AbortSignal
  ): Promise<AudioAnalysis>;
}

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

const DEFAULT_TIMEOUT_MS = 30_000;

/** 解析APIに要求する解析結果(スペクトログラムとフォルマント)。 */
const ANALYSIS_FEATURES = 'spectrogram,formants';

const MIME_TYPE_BY_EXTENSION: Record<string, string> = {
  m4a: 'audio/mp4',
  mp4: 'audio/mp4',
  aac: 'audio/aac',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
};

const ERROR_CODE_BY_API_CODE: Record<string, AnalysisErrorCode> = {
  UNAUTHORIZED: 'unauthorized',
  FILE_TOO_LARGE: 'fileTooLarge',
  UNSUPPORTED_AUDIO: 'unsupportedAudio',
  AUDIO_TOO_LONG: 'audioTooLong',
  AUDIO_TOO_SHORT: 'audioTooShort',
};

/**
 * 解析API(`POST /api/v1/analysis`)のクライアント
 * (`functional-design.md`「AnalysisApiClient」参照)。
 */
export class AnalysisApiClient implements AnalysisApi {
  private readonly timeoutMs: number;

  constructor(
    private readonly config: AnalysisApiConfig,
    // グローバルの fetch(Expo SDK 57 では expo/fetch)は React Native 形式の
    // ファイルを FormData で送れないため、ネイティブ通信の XMLHttpRequest を使う
    // (xhrFetch.ts 参照)
    private readonly fetchFn: FetchFn = xhrFetch
  ) {
    this.timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  async analyze(
    fileUri: string,
    options: AnalyzeOptions,
    signal?: AbortSignal
  ): Promise<AudioAnalysis> {
    const body = new FormData();
    // React Native の FormData はファイルを { uri, name, type } で受け取り、
    // ファイル全体をJSのメモリに読み込まずに送信する。
    body.append('file', {
      uri: fileUri,
      name: fileNameOf(fileUri),
      type: mimeTypeOf(fileUri),
    });
    body.append('features', ANALYSIS_FEATURES);
    body.append('frequencyScale', options.frequencyScale);
    if (options.maxTimeFrames !== undefined) {
      body.append('maxTimeFrames', String(options.maxTimeFrames));
    }

    const response = await this.request('/api/v1/analysis', {
      method: 'POST',
      headers: { 'X-API-Key': this.config.apiKey },
      body,
      signal,
    });
    if (!response.ok) {
      throw await toAnalysisError(response);
    }
    try {
      return parseAnalysisResponse(await response.json());
    } catch (error) {
      if (error instanceof AnalysisError) throw error;
      throw new AnalysisError('server', 'Invalid response from analysis API');
    }
  }

  /**
   * サーバーを起動させておくための `/health` 呼び出し(コールドスタート対策)。
   * 結果は待たず、失敗は無視する。
   */
  warmUp(): void {
    this.fetchFn(`${this.config.baseUrl}/health`).catch(() => {});
  }

  private async request(path: string, init: RequestInit): Promise<Response> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.timeoutMs);
    const external = init.signal;
    const onExternalAbort = () => controller.abort();
    external?.addEventListener('abort', onExternalAbort);
    try {
      return await this.fetchFn(`${this.config.baseUrl}${path}`, {
        ...init,
        signal: controller.signal,
      });
    } catch {
      if (external?.aborted) {
        throw new AnalysisError('cancelled', 'Analysis request was cancelled');
      }
      if (timedOut) {
        throw new AnalysisError('timeout', 'Analysis request timed out');
      }
      throw new AnalysisError('network', 'Could not reach analysis API');
    } finally {
      clearTimeout(timer);
      external?.removeEventListener('abort', onExternalAbort);
    }
  }
}

async function toAnalysisError(response: Response): Promise<AnalysisError> {
  let apiCode: string | undefined;
  try {
    const body = (await response.json()) as { error?: { code?: unknown } };
    apiCode =
      typeof body.error?.code === 'string' ? body.error.code : undefined;
  } catch {
    apiCode = undefined;
  }
  const mapped =
    apiCode !== undefined ? ERROR_CODE_BY_API_CODE[apiCode] : undefined;
  const code: AnalysisErrorCode =
    mapped ?? (response.status === 401 ? 'unauthorized' : 'server');
  return new AnalysisError(
    code,
    `Analysis API error: ${response.status} ${apiCode ?? ''}`.trim()
  );
}

/**
 * 解析APIのレスポンス(JSON)を検証し、`AudioAnalysis` に変換する。
 *
 * @throws {AnalysisError} 形状が不正な場合(code: 'server')
 */
export function parseAnalysisResponse(json: unknown): AudioAnalysis {
  const invalid = (reason: string) =>
    new AnalysisError('server', `Invalid analysis response: ${reason}`);
  if (!isRecord(json) || !isRecord(json.spectrogram)) {
    throw invalid('missing spectrogram');
  }
  const s = json.spectrogram;
  const numbers = [
    'timeFrames',
    'freqBins',
    'minFrequencyHz',
    'maxFrequencyHz',
    'frameDurationMs',
    'dbFloor',
  ] as const;
  for (const key of numbers) {
    if (typeof s[key] !== 'number' || !Number.isFinite(s[key])) {
      throw invalid(`spectrogram.${key}`);
    }
  }
  if (typeof json.durationMs !== 'number') throw invalid('durationMs');
  if (s.frequencyScale !== 'log' && s.frequencyScale !== 'linear') {
    throw invalid('spectrogram.frequencyScale');
  }
  if (s.encoding !== 'uint8-base64' || typeof s.data !== 'string') {
    throw invalid('spectrogram.data');
  }
  let values: Uint8Array;
  try {
    values = decodeBase64(s.data);
  } catch {
    throw invalid('spectrogram.data is not base64');
  }
  const spectrogram: SpectrogramData = {
    timeFrames: s.timeFrames as number,
    freqBins: s.freqBins as number,
    frequencyScale: s.frequencyScale,
    minFrequencyHz: s.minFrequencyHz as number,
    maxFrequencyHz: s.maxFrequencyHz as number,
    frameDurationMs: s.frameDurationMs as number,
    dbFloor: s.dbFloor as number,
    values,
  };
  if (values.length !== spectrogram.freqBins * spectrogram.timeFrames) {
    throw invalid('data length does not match freqBins * timeFrames');
  }
  return {
    durationMs: json.durationMs,
    spectrogram,
    formants: parseFormants(json.formants, invalid),
  };
}

/**
 * フォルマントの時系列を検証する。null・未指定(古いAPI)の場合は null。
 */
function parseFormants(
  value: unknown,
  invalid: (reason: string) => AnalysisError
): FormantTrack | null {
  if (value === null || value === undefined) return null;
  if (!isRecord(value)) throw invalid('formants');
  const { timeStepMs, startMs } = value;
  if (
    typeof timeStepMs !== 'number' ||
    !Number.isFinite(timeStepMs) ||
    timeStepMs <= 0
  ) {
    throw invalid('formants.timeStepMs');
  }
  if (typeof startMs !== 'number' || !Number.isFinite(startMs)) {
    throw invalid('formants.startMs');
  }
  const f1 = toFormantValues(value.f1);
  const f2 = toFormantValues(value.f2);
  const f3 = toFormantValues(value.f3);
  if (!f1 || !f2 || !f3) throw invalid('formants values');
  if (f1.length !== f2.length || f1.length !== f3.length) {
    throw invalid('formants length mismatch');
  }
  return { timeStepMs, startMs, f1, f2, f3 };
}

function toFormantValues(value: unknown): FormantValues | null {
  if (!Array.isArray(value)) return null;
  const valid = value.every(
    (v) => v === null || (typeof v === 'number' && Number.isFinite(v))
  );
  return valid ? (value as FormantValues) : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function fileNameOf(fileUri: string): string {
  const name = fileUri.split('/').pop()?.split('?')[0];
  return name || 'audio';
}

function mimeTypeOf(fileUri: string): string {
  const extension = fileNameOf(fileUri).split('.').pop()?.toLowerCase() ?? '';
  return MIME_TYPE_BY_EXTENSION[extension] ?? 'application/octet-stream';
}
