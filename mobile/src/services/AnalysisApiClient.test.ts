import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AnalysisApiClient, parseAnalysisResponse } from './AnalysisApiClient';
import { AnalysisError } from '../types/AnalysisError';

const CONFIG = { baseUrl: 'https://api.example.com', apiKey: 'secret-key' };

/** React Native の FormData は { uri, name, type } を受け取るため、記録用に差し替える。 */
class RecordingFormData {
  readonly entries: [string, unknown][] = [];
  append(key: string, value: unknown) {
    this.entries.push([key, value]);
  }
  get(key: string) {
    return this.entries.find(([k]) => k === key)?.[1];
  }
}

function validBody(overrides: Record<string, unknown> = {}) {
  return {
    durationMs: 1000,
    spectrogram: {
      timeFrames: 2,
      freqBins: 2,
      frequencyScale: 'log',
      minFrequencyHz: 100,
      maxFrequencyHz: 8000,
      frameDurationMs: 10,
      dbFloor: -80,
      encoding: 'uint8-base64',
      data: Buffer.from([1, 2, 3, 4]).toString('base64'),
      ...overrides,
    },
    formants: null,
  };
}

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe('AnalysisApiClient', () => {
  beforeEach(() => {
    vi.stubGlobal('FormData', RecordingFormData);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  describe('analyze', () => {
    it('正常系: APIキー付きのmultipartで送信し、スペクトログラムをデコードして返す', async () => {
      // Given: 準備
      const fetchFn = vi.fn().mockResolvedValue(jsonResponse(200, validBody()));
      const client = new AnalysisApiClient(CONFIG, fetchFn);

      // When: 実行
      const result = await client.analyze(
        'file:///data/recordings/current.m4a',
        { frequencyScale: 'log' }
      );

      // Then: 検証(送信内容)
      const [url, init] = fetchFn.mock.calls[0];
      expect(url).toBe('https://api.example.com/api/v1/analysis');
      expect(init.method).toBe('POST');
      expect(init.headers).toEqual({ 'X-API-Key': 'secret-key' });
      const body = init.body as RecordingFormData;
      expect(body.get('file')).toEqual({
        uri: 'file:///data/recordings/current.m4a',
        name: 'current.m4a',
        type: 'audio/mp4',
      });
      expect(body.get('frequencyScale')).toBe('log');
      expect(body.get('maxTimeFrames')).toBeUndefined();

      // Then: 検証(結果)
      expect(result.durationMs).toBe(1000);
      expect(Array.from(result.spectrogram.values)).toEqual([1, 2, 3, 4]);
    });

    it('正常系: maxTimeFrames を指定した場合は送信する(fit 方式)', async () => {
      const fetchFn = vi.fn().mockResolvedValue(jsonResponse(200, validBody()));
      const client = new AnalysisApiClient(CONFIG, fetchFn);

      await client.analyze('file:///a/practice.mp3', {
        frequencyScale: 'log',
        maxTimeFrames: 1000,
      });

      const body = fetchFn.mock.calls[0][1].body as RecordingFormData;
      expect(body.get('maxTimeFrames')).toBe('1000');
      expect((body.get('file') as { type: string }).type).toBe('audio/mpeg');
    });

    it('正常系: 拡張子が不明なファイルは application/octet-stream で送る', async () => {
      const fetchFn = vi.fn().mockResolvedValue(jsonResponse(200, validBody()));
      await new AnalysisApiClient(CONFIG, fetchFn).analyze('content://x/', {
        frequencyScale: 'log',
      });

      const body = fetchFn.mock.calls[0][1].body as RecordingFormData;
      expect(body.get('file')).toMatchObject({
        name: 'audio',
        type: 'application/octet-stream',
      });
    });

    it.each([
      [401, 'UNAUTHORIZED', 'unauthorized'],
      [413, 'FILE_TOO_LARGE', 'fileTooLarge'],
      [415, 'UNSUPPORTED_AUDIO', 'unsupportedAudio'],
      [422, 'AUDIO_TOO_LONG', 'audioTooLong'],
      [422, 'AUDIO_TOO_SHORT', 'audioTooShort'],
      [500, 'INTERNAL_ERROR', 'server'],
    ])(
      '異常系: HTTP %i (%s) は AnalysisError(%s) になる',
      async (status, apiCode, expected) => {
        const fetchFn = vi
          .fn()
          .mockResolvedValue(
            jsonResponse(status, { error: { code: apiCode, message: 'x' } })
          );

        await expect(
          new AnalysisApiClient(CONFIG, fetchFn).analyze('file:///a.m4a', {
            frequencyScale: 'log',
          })
        ).rejects.toMatchObject({ code: expected });
      }
    );

    it('異常系: エラー本文がJSONでない401は unauthorized、それ以外は server', async () => {
      const notJson = (status: number) =>
        ({
          ok: false,
          status,
          json: async () => {
            throw new Error('not json');
          },
        }) as unknown as Response;
      const client401 = new AnalysisApiClient(
        CONFIG,
        vi.fn().mockResolvedValue(notJson(401))
      );
      const client502 = new AnalysisApiClient(
        CONFIG,
        vi.fn().mockResolvedValue(notJson(502))
      );

      await expect(
        client401.analyze('file:///a.m4a', { frequencyScale: 'log' })
      ).rejects.toMatchObject({ code: 'unauthorized' });
      await expect(
        client502.analyze('file:///a.m4a', { frequencyScale: 'log' })
      ).rejects.toMatchObject({ code: 'server' });
    });

    it('異常系: 通信に失敗した場合は network', async () => {
      const fetchFn = vi.fn().mockRejectedValue(new TypeError('offline'));

      await expect(
        new AnalysisApiClient(CONFIG, fetchFn).analyze('file:///a.m4a', {
          frequencyScale: 'log',
        })
      ).rejects.toMatchObject({ code: 'network' });
    });

    it('異常系: タイムアウトした場合は timeout', async () => {
      // Given: 中断されるまで応答しない fetch
      vi.useFakeTimers();
      const fetchFn = vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise<Response>((_, reject) => {
            init?.signal?.addEventListener('abort', () =>
              reject(new Error('aborted'))
            );
          })
      );
      const client = new AnalysisApiClient(
        { ...CONFIG, timeoutMs: 1000 },
        fetchFn
      );

      // When: 実行
      const promise = client.analyze('file:///a.m4a', {
        frequencyScale: 'log',
      });
      const assertion = expect(promise).rejects.toMatchObject({
        code: 'timeout',
      });
      await vi.advanceTimersByTimeAsync(1000);

      // Then: 検証
      await assertion;
    });

    it('異常系: 呼び出し元が中断した場合は cancelled', async () => {
      const fetchFn = vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise<Response>((_, reject) => {
            init?.signal?.addEventListener('abort', () =>
              reject(new Error('aborted'))
            );
          })
      );
      const abort = new AbortController();
      const promise = new AnalysisApiClient(CONFIG, fetchFn).analyze(
        'file:///a.m4a',
        { frequencyScale: 'log' },
        abort.signal
      );

      abort.abort();

      await expect(promise).rejects.toMatchObject({ code: 'cancelled' });
    });

    it('異常系: レスポンスがJSONとして読めない場合は server', async () => {
      const response = {
        ok: true,
        status: 200,
        json: async () => {
          throw new SyntaxError('bad json');
        },
      } as unknown as Response;

      await expect(
        new AnalysisApiClient(
          CONFIG,
          vi.fn().mockResolvedValue(response)
        ).analyze('file:///a.m4a', { frequencyScale: 'log' })
      ).rejects.toMatchObject({ code: 'server' });
    });
  });

  describe('warmUp', () => {
    it('正常系: /healthz を呼び、失敗しても例外を投げない', async () => {
      const fetchFn = vi.fn().mockRejectedValue(new Error('offline'));
      const client = new AnalysisApiClient(CONFIG, fetchFn);

      expect(() => client.warmUp()).not.toThrow();
      await Promise.resolve();
      expect(fetchFn).toHaveBeenCalledWith('https://api.example.com/healthz');
    });
  });
});

describe('parseAnalysisResponse', () => {
  it.each([
    ['spectrogram がない', { durationMs: 1 }],
    ['null', null],
    ['数値項目が欠けている', validBody({ timeFrames: 'x' })],
    ['durationMs がない', { ...validBody(), durationMs: undefined }],
    ['frequencyScale が不正', validBody({ frequencyScale: 'mel' })],
    ['encoding が不正', validBody({ encoding: 'raw' })],
    ['data が base64 でない', validBody({ data: '!!!!' })],
    ['data の長さが形状と一致しない', validBody({ timeFrames: 3 })],
  ])('異常系: %s場合は AnalysisError(server)', (_label, body) => {
    expect(() => parseAnalysisResponse(body)).toThrow(AnalysisError);
    try {
      parseAnalysisResponse(body);
    } catch (error) {
      expect((error as AnalysisError).code).toBe('server');
    }
  });
});
