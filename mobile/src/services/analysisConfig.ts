import type { SpectrogramRenderMode } from '../types/AnalysisState';
import type { AnalysisApiConfig, AnalyzeOptions } from './AnalysisApiClient';

/**
 * スペクトログラムの表示方式(`functional-design.md`「表示方式の切り戻し」)。
 *
 * 実機でパフォーマンス等の問題があった場合は `'fit'`(当初設計の間引き方式)に
 * 変更する。画面・コンポーネントの変更は不要。
 */
export const SPECTROGRAM_RENDER_MODE: SpectrogramRenderMode = 'follow';

/** `fit` 方式でサーバーに指定できる列数の範囲(APIの `maxTimeFrames`)。 */
const MIN_FIT_TIME_FRAMES = 100;
const MAX_FIT_TIME_FRAMES = 2000;

/**
 * ビルド時の環境変数から解析APIの接続設定を作る。URL・キーのどちらかが
 * 未設定なら null(音響分析機能を無効にし、切替ボタンを表示しない)。
 */
export function readAnalysisApiConfig(env: {
  url: string | undefined;
  apiKey: string | undefined;
}): AnalysisApiConfig | null {
  const baseUrl = env.url?.trim().replace(/\/+$/, '') ?? '';
  const apiKey = env.apiKey?.trim() ?? '';
  if (!baseUrl || !apiKey) return null;
  return { baseUrl, apiKey };
}

/**
 * 表示方式に応じた解析リクエストの指定を作る。
 *
 * @param displayWidthPx `fit` 方式で使う表示幅(物理ピクセル)
 *
 * TODO(fit 方式へ切り戻す場合): 現状はアプリ起動時の画面幅で固定される
 * (App.tsx)。画面回転・折りたたみ端末に追従させるには、SpectrogramView の
 * 実測幅(onLayout)から解析リクエスト時に maxTimeFrames を計算するよう見直す。
 */
export function analyzeOptionsFor(
  renderMode: SpectrogramRenderMode,
  displayWidthPx: number
): AnalyzeOptions {
  if (renderMode === 'follow') return { frequencyScale: 'log' };
  const maxTimeFrames = Math.min(
    Math.max(Math.round(displayWidthPx), MIN_FIT_TIME_FRAMES),
    MAX_FIT_TIME_FRAMES
  );
  return { frequencyScale: 'log', maxTimeFrames };
}
