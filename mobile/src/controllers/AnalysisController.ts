import type {
  AnalysisApi,
  AnalyzeOptions,
} from '../services/AnalysisApiClient';
import type { AudioAnalysis, FrequencyScale } from '../types/AudioAnalysis';
import {
  IDLE_ANALYSIS_STATE,
  type AnalysisState,
  type AnalysisTarget,
} from '../types/AnalysisState';
import { AnalysisError } from '../types/AnalysisError';

type Listener = (target: AnalysisTarget, state: AnalysisState) => void;

interface InFlight {
  key: string;
  abort: AbortController;
  promise: Promise<void>;
}

/**
 * 練習音声・録音音声それぞれの音響分析の状態を管理する
 * (`functional-design.md`「AnalysisController」参照)。
 *
 * - 同じ音声の解析結果は周波数軸(対数/線形)ごとにメモリにキャッシュし、
 *   再送信しない(軸を切り替えて戻したときも再送信しない)
 * - 対象が差し替えられた場合は進行中のリクエストを中断し、古い結果を破棄する
 * - 失敗は例外として投げず、状態(`status: 'error'`)で通知する
 *   (解析は付加機能であり、コア機能を止めないため)
 *
 * 他のコントローラーには依存しない(連携は `MainScreen` が調停する)。
 */
export class AnalysisController {
  private readonly states: Record<AnalysisTarget, AnalysisState> = {
    practice: IDLE_ANALYSIS_STATE,
    recording: IDLE_ANALYSIS_STATE,
  };
  /** 対象ごとの解析結果のキャッシュ(キーは requestKey)。現在の音声の分のみ保持する。 */
  private readonly caches: Record<AnalysisTarget, Map<string, AudioAnalysis>> =
    {
      practice: new Map(),
      recording: new Map(),
    };
  private readonly cachedUris: Record<AnalysisTarget, string | null> = {
    practice: null,
    recording: null,
  };
  private readonly inFlight: Record<AnalysisTarget, InFlight | null> = {
    practice: null,
    recording: null,
  };
  private readonly listeners = new Set<Listener>();

  constructor(
    private readonly api: AnalysisApi,
    private readonly options: AnalyzeOptions
  ) {}

  /**
   * 音声を解析する。解析済み・解析中の同じ音声(同じ周波数軸)であれば
   * 再送信しない。
   *
   * @param frequencyScale 周波数軸。省略時はコンストラクタの指定
   */
  analyze(
    target: AnalysisTarget,
    fileUri: string,
    frequencyScale: FrequencyScale = this.options.frequencyScale
  ): Promise<void> {
    const key = requestKey(fileUri, frequencyScale);
    const current = this.inFlight[target];
    if (current?.key === key) return current.promise;

    if (this.cachedUris[target] !== fileUri) {
      this.caches[target].clear();
      this.cachedUris[target] = fileUri;
    }
    const cached = this.caches[target].get(key);
    if (cached) {
      this.cancel(target);
      if (this.states[target].analysis !== cached) {
        this.setState(target, {
          status: 'ready',
          analysis: cached,
          error: null,
        });
      }
      return Promise.resolve();
    }

    this.cancel(target);
    this.setState(target, { status: 'loading', analysis: null, error: null });

    const abort = new AbortController();
    const promise = this.request(
      target,
      fileUri,
      { ...this.options, frequencyScale },
      key,
      abort
    );
    this.inFlight[target] = { key, abort, promise };
    return promise;
  }

  /** 解析結果を破棄する(練習音声の差し替え・新規録音の開始時)。 */
  invalidate(target: AnalysisTarget): void {
    this.cancel(target);
    this.caches[target].clear();
    this.cachedUris[target] = null;
    this.setState(target, IDLE_ANALYSIS_STATE);
  }

  getState(target: AnalysisTarget): AnalysisState {
    return this.states[target];
  }

  onStateChange(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private async request(
    target: AnalysisTarget,
    fileUri: string,
    options: AnalyzeOptions,
    key: string,
    abort: AbortController
  ): Promise<void> {
    const isCurrent = () => this.inFlight[target]?.abort === abort;
    try {
      const analysis = await this.api.analyze(fileUri, options, abort.signal);
      if (!isCurrent()) return;
      this.caches[target].set(key, analysis);
      this.setState(target, { status: 'ready', analysis, error: null });
    } catch (error) {
      if (!isCurrent()) return;
      const analysisError =
        error instanceof AnalysisError
          ? error
          : new AnalysisError('server', 'Unexpected analysis failure');
      this.setState(target, {
        status: 'error',
        analysis: null,
        error: analysisError,
      });
    } finally {
      if (isCurrent()) this.inFlight[target] = null;
    }
  }

  private cancel(target: AnalysisTarget): void {
    const current = this.inFlight[target];
    if (!current) return;
    this.inFlight[target] = null;
    current.abort.abort();
  }

  private setState(target: AnalysisTarget, state: AnalysisState): void {
    this.states[target] = state;
    for (const listener of this.listeners) {
      listener(target, state);
    }
  }
}

function requestKey(fileUri: string, frequencyScale: FrequencyScale): string {
  return `${frequencyScale}:${fileUri}`;
}
