import { describe, it, expect, vi } from 'vitest';
import { AnalysisController } from './AnalysisController';
import type { AnalysisApi } from '../services/AnalysisApiClient';
import type { AudioAnalysis } from '../types/AudioAnalysis';
import { AnalysisError } from '../types/AnalysisError';

function analysisOf(durationMs: number): AudioAnalysis {
  return {
    durationMs,
    spectrogram: {
      timeFrames: 1,
      freqBins: 1,
      frequencyScale: 'log',
      minFrequencyHz: 100,
      maxFrequencyHz: 8000,
      frameDurationMs: 10,
      dbFloor: -80,
      values: new Uint8Array([0]),
    },
    formants: null,
  };
}

/** 呼び出しごとに外から解決できる解析API。 */
function deferredApi() {
  const calls: {
    fileUri: string;
    signal?: AbortSignal;
    resolve: (a: AudioAnalysis) => void;
    reject: (e: unknown) => void;
  }[] = [];
  const api: AnalysisApi = {
    analyze: vi.fn(
      (fileUri: string, _options, signal?: AbortSignal) =>
        new Promise<AudioAnalysis>((resolve, reject) => {
          calls.push({ fileUri, signal, resolve, reject });
        })
    ),
  };
  return { api, calls };
}

const OPTIONS = { frequencyScale: 'log' as const };

describe('AnalysisController', () => {
  it('正常系: 解析中は loading、完了で ready になり結果を保持する', async () => {
    // Given: 準備
    const { api, calls } = deferredApi();
    const controller = new AnalysisController(api, OPTIONS);
    const listener = vi.fn();
    controller.onStateChange(listener);

    // When: 実行
    const promise = controller.analyze('practice', 'file://a.mp3');

    // Then: 検証(loading)
    expect(controller.getState('practice').status).toBe('loading');
    expect(api.analyze).toHaveBeenCalledWith(
      'file://a.mp3',
      OPTIONS,
      expect.anything()
    );

    // When: 実行(完了)
    calls[0].resolve(analysisOf(1000));
    await promise;

    // Then: 検証(ready。録音側は影響を受けない)
    expect(controller.getState('practice')).toMatchObject({
      status: 'ready',
      analysis: { durationMs: 1000 },
    });
    expect(controller.getState('recording').status).toBe('idle');
    expect(listener).toHaveBeenLastCalledWith(
      'practice',
      expect.objectContaining({ status: 'ready' })
    );
  });

  it('正常系: 解析済みの同じ音声は再送信しない(キャッシュ)', async () => {
    const { api, calls } = deferredApi();
    const controller = new AnalysisController(api, OPTIONS);
    const first = controller.analyze('practice', 'file://a.mp3');
    calls[0].resolve(analysisOf(1000));
    await first;

    await controller.analyze('practice', 'file://a.mp3');

    expect(api.analyze).toHaveBeenCalledTimes(1);
  });

  it('正常系: 解析中の同じ音声を重ねて要求しても1回だけ送信する', () => {
    const { api } = deferredApi();
    const controller = new AnalysisController(api, OPTIONS);

    const first = controller.analyze('practice', 'file://a.mp3');
    const second = controller.analyze('practice', 'file://a.mp3');

    expect(second).toBe(first);
    expect(api.analyze).toHaveBeenCalledTimes(1);
  });

  it('正常系: 解析中に別の音声を要求すると、前のリクエストを中断し古い結果を破棄する', async () => {
    // Given: a.mp3 の解析中
    const { api, calls } = deferredApi();
    const controller = new AnalysisController(api, OPTIONS);
    const first = controller.analyze('practice', 'file://a.mp3');

    // When: b.mp3 を要求し、その後 a.mp3 の結果が遅れて届く
    const second = controller.analyze('practice', 'file://b.mp3');
    expect(calls[0].signal?.aborted).toBe(true);
    calls[0].resolve(analysisOf(1111));
    calls[1].resolve(analysisOf(2222));
    await Promise.all([first, second]);

    // Then: b.mp3 の結果のみ反映される
    expect(controller.getState('practice').analysis?.durationMs).toBe(2222);
  });

  it('正常系: invalidate で結果を破棄し、同じ音声でも再解析する', async () => {
    // Given: 解析済み
    const { api, calls } = deferredApi();
    const controller = new AnalysisController(api, OPTIONS);
    const first = controller.analyze('recording', 'file://current.m4a');
    calls[0].resolve(analysisOf(1000));
    await first;

    // When: 破棄(新規録音の開始)して、同じURIの新しい録音を解析する
    controller.invalidate('recording');

    // Then: idle になり、同じURIでも再送信する
    expect(controller.getState('recording').status).toBe('idle');
    void controller.analyze('recording', 'file://current.m4a');
    expect(api.analyze).toHaveBeenCalledTimes(2);
  });

  it('正常系: 解析中に invalidate すると中断し、遅れて届いた結果・エラーは無視する', async () => {
    const { api, calls } = deferredApi();
    const controller = new AnalysisController(api, OPTIONS);
    const promise = controller.analyze('practice', 'file://a.mp3');

    controller.invalidate('practice');
    calls[0].reject(new AnalysisError('cancelled', 'cancelled'));
    await promise;

    expect(calls[0].signal?.aborted).toBe(true);
    expect(controller.getState('practice').status).toBe('idle');
  });

  it('異常系: 解析に失敗した場合は error 状態になり、例外は投げない', async () => {
    const { api, calls } = deferredApi();
    const controller = new AnalysisController(api, OPTIONS);
    const promise = controller.analyze('practice', 'file://a.mp3');

    calls[0].reject(new AnalysisError('network', 'offline'));
    await expect(promise).resolves.toBeUndefined();

    expect(controller.getState('practice')).toMatchObject({
      status: 'error',
      error: { code: 'network' },
    });
  });

  it('異常系: 想定外の例外は server エラーとして扱い、再試行で再送信する', async () => {
    const { api, calls } = deferredApi();
    const controller = new AnalysisController(api, OPTIONS);
    const promise = controller.analyze('practice', 'file://a.mp3');
    calls[0].reject(new Error('boom'));
    await promise;
    expect(controller.getState('practice').error?.code).toBe('server');

    void controller.analyze('practice', 'file://a.mp3');

    expect(api.analyze).toHaveBeenCalledTimes(2);
  });

  it('正常系: 周波数軸を指定すると、その軸で解析を要求する', () => {
    const { api } = deferredApi();
    const controller = new AnalysisController(api, {
      frequencyScale: 'log',
      maxTimeFrames: 500,
    });

    void controller.analyze('practice', 'file://a.mp3', 'linear');

    expect(api.analyze).toHaveBeenCalledWith(
      'file://a.mp3',
      { frequencyScale: 'linear', maxTimeFrames: 500 },
      expect.anything()
    );
  });

  it('正常系: 周波数軸ごとにキャッシュし、切り替えて戻したときは再送信しない', async () => {
    // Given: 対数軸で解析済み
    const { api, calls } = deferredApi();
    const controller = new AnalysisController(api, OPTIONS);
    const logPromise = controller.analyze('practice', 'file://a.mp3', 'log');
    const logResult = analysisOf(1000);
    calls[0].resolve(logResult);
    await logPromise;

    // When: 線形軸に切り替える
    const linearPromise = controller.analyze(
      'practice',
      'file://a.mp3',
      'linear'
    );

    // Then: 線形軸で再解析する(解析中は loading)
    expect(api.analyze).toHaveBeenCalledTimes(2);
    expect(controller.getState('practice').status).toBe('loading');
    calls[1].resolve(analysisOf(2000));
    await linearPromise;
    expect(controller.getState('practice').analysis?.durationMs).toBe(2000);

    // When: 対数軸に戻す
    await controller.analyze('practice', 'file://a.mp3', 'log');

    // Then: キャッシュから表示し、再送信しない
    expect(api.analyze).toHaveBeenCalledTimes(2);
    expect(controller.getState('practice')).toMatchObject({
      status: 'ready',
      analysis: logResult,
    });
  });

  it('正常系: 解析中に軸を切り替えてキャッシュ済みの軸に戻すと、進行中のリクエストを中断する', async () => {
    const { api, calls } = deferredApi();
    const controller = new AnalysisController(api, OPTIONS);
    const first = controller.analyze('practice', 'file://a.mp3', 'log');
    calls[0].resolve(analysisOf(1000));
    await first;
    void controller.analyze('practice', 'file://a.mp3', 'linear');

    await controller.analyze('practice', 'file://a.mp3', 'log');

    expect(calls[1].signal?.aborted).toBe(true);
    expect(controller.getState('practice').analysis?.durationMs).toBe(1000);
  });

  it('正常系: 別の音声に変わるとキャッシュを破棄する', async () => {
    const { api, calls } = deferredApi();
    const controller = new AnalysisController(api, OPTIONS);
    const first = controller.analyze('practice', 'file://a.mp3');
    calls[0].resolve(analysisOf(1000));
    await first;
    const second = controller.analyze('practice', 'file://b.mp3');
    calls[1].resolve(analysisOf(2000));
    await second;

    void controller.analyze('practice', 'file://a.mp3');

    expect(api.analyze).toHaveBeenCalledTimes(3);
  });

  it('正常系: 購読を解除すると通知されない', () => {
    const { api } = deferredApi();
    const controller = new AnalysisController(api, OPTIONS);
    const listener = vi.fn();
    const unsubscribe = controller.onStateChange(listener);

    unsubscribe();
    void controller.analyze('practice', 'file://a.mp3');

    expect(listener).not.toHaveBeenCalled();
  });
});
