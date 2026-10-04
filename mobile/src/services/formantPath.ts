import type {
  FormantTrack,
  FormantValues,
  SpectrogramData,
} from '../types/AudioAnalysis';
import { frequencyToY, timeToX, type Viewport } from './spectrogramGeometry';

/** 描画するフォルマント(F1/F2/F3)。 */
export const FORMANT_KEYS = ['f1', 'f2', 'f3'] as const;
export type FormantKey = (typeof FORMANT_KEYS)[number];

/** 周波数軸の情報(`frequencyToY` に渡す)。 */
export type FrequencyAxis = Pick<
  SpectrogramData,
  'frequencyScale' | 'minFrequencyHz' | 'maxFrequencyHz'
>;

/** 表示幅1pxあたりに描く点の上限(これを超える場合は間引く)。 */
const MAX_POINTS_PER_PX = 1;

/**
 * フォルマント1本を、表示窓内の描画座標の折れ線(SVGパス文字列)に変換する
 * (`functional-design.md`「端末側の描画」)。
 *
 * - 値が null の区間(無声・無音)で線を途切れさせる
 * - 表示窓の外側は、窓の端をまたぐ1点を除いて描画しない
 * - 表示幅より点が多い場合(表示窓「全体」の長い音声など)は等間隔に間引く
 *
 * @returns SVGパス(`M x y L x y ...`)。描く線がなければ空文字列
 */
export function formantToPath(
  track: FormantTrack,
  values: FormantValues,
  axis: FrequencyAxis,
  viewport: Viewport,
  width: number,
  height: number
): string {
  if (width <= 0 || height <= 0 || values.length === 0) return '';
  const { first, last } = visibleFrameRange(track, values.length, viewport);
  if (first > last) return '';

  const maxPoints = Math.max(Math.floor(width * MAX_POINTS_PER_PX), 1);
  const step = Math.max(Math.ceil((last - first + 1) / maxPoints), 1);

  const commands: string[] = [];
  let segmentLength = 0;
  let pendingMove = '';
  for (let i = first; i <= last; i += step) {
    const hz = values[i];
    if (hz === null || hz <= 0) {
      segmentLength = 0;
      continue;
    }
    const x = timeToX(track.startMs + i * track.timeStepMs, viewport, width);
    const y = frequencyToY(hz, axis, height);
    const point = `${round(x)} ${round(y)}`;
    if (segmentLength === 0) {
      // 1点だけの区間は線にならないため、次の点が来るまで書き出さない
      pendingMove = `M${point}`;
    } else {
      if (segmentLength === 1) commands.push(pendingMove);
      commands.push(`L${point}`);
    }
    segmentLength += 1;
  }
  return commands.join(' ');
}

/** 現在の再生位置における F1/F2/F3 の値(Hz)。範囲外・無声区間は null。 */
export type FormantReading = Record<FormantKey, number | null>;

/** 再生位置に最も近いフレームの F1/F2/F3 を返す。 */
export function formantsAt(
  track: FormantTrack,
  positionMs: number
): FormantReading {
  const index = Math.round((positionMs - track.startMs) / track.timeStepMs);
  const valueAt = (values: FormantValues) =>
    index >= 0 && index < values.length ? values[index] : null;
  return {
    f1: valueAt(track.f1),
    f2: valueAt(track.f2),
    f3: valueAt(track.f3),
  };
}

export interface ReadoutLabel {
  key: FormantKey;
  hz: number;
  /** ラベル上端の縦位置。 */
  top: number;
}

/**
 * 右端のフォルマント値ラベルの縦位置を決める。各ラベルは線の高さ
 * (中心)に置き、近接して重なる場合は上下に押し広げ、表示エリア内に収める。
 *
 * @param labelHeight ラベル1つの高さ
 */
export function layoutReadoutLabels(
  reading: FormantReading,
  axis: FrequencyAxis,
  height: number,
  labelHeight: number
): ReadoutLabel[] {
  const labels: ReadoutLabel[] = [];
  for (const key of FORMANT_KEYS) {
    const hz = reading[key];
    if (hz === null) continue;
    const centerY = frequencyToY(hz, axis, height);
    labels.push({ key, hz, top: centerY - labelHeight / 2 });
  }
  // 上(高い周波数)から順に並べ、重なりを下へ押し出す
  labels.sort((a, b) => a.top - b.top);
  const maxTop = Math.max(height - labelHeight, 0);
  for (let i = 0; i < labels.length; i++) {
    const minTop = i === 0 ? 0 : labels[i - 1].top + labelHeight;
    labels[i].top = Math.max(labels[i].top, minTop);
  }
  // 下端からはみ出した分を上へ押し戻す
  for (let i = labels.length - 1; i >= 0; i--) {
    const limit =
      i === labels.length - 1 ? maxTop : labels[i + 1].top - labelHeight;
    labels[i].top = Math.max(Math.min(labels[i].top, limit), 0);
  }
  return labels;
}

/** フォルマントの値の表記(例: 「F2 1850Hz」)。 */
export function formatFormantLabel(key: FormantKey, hz: number): string {
  return `${key.toUpperCase()} ${Math.round(hz)}Hz`;
}

/** 表示窓に入るフレームの範囲(窓の両端をまたぐ1フレームずつを含む)。 */
function visibleFrameRange(
  track: FormantTrack,
  frameCount: number,
  viewport: Viewport
): { first: number; last: number } {
  const startIndex = (viewport.startMs - track.startMs) / track.timeStepMs;
  const endIndex =
    (viewport.startMs + viewport.lengthMs - track.startMs) / track.timeStepMs;
  return {
    first: Math.max(Math.floor(startIndex), 0),
    last: Math.min(Math.ceil(endIndex), frameCount - 1),
  };
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}
