import { Path } from '@shopify/react-native-skia';
import type { FormantTrack } from '../types/AudioAnalysis';
import type { Viewport } from '../services/spectrogramGeometry';
import {
  FORMANT_KEYS,
  formantToPath,
  type FrequencyAxis,
} from '../services/formantPath';

/** フォルマント線の色(turbo は全色相を使うため、色ではなく明度差で目立たせる)。 */
export const FORMANT_LINE_COLOR = '#ffffff';
const FORMANT_OUTLINE_COLOR = 'rgba(0, 0, 0, 0.75)';
const LINE_WIDTH = 1.5;
const OUTLINE_WIDTH = 3.5;

/**
 * F1/F2/F3 の折れ線を、白・黒縁の線としてスペクトログラムの上に描く
 * (Skia の Canvas 内で使う。`functional-design.md`「カラーコーディング」)。
 * 無声・無音区間では線が途切れる。各線の区別は右端のラベル(`FormantReadout`)で行う。
 */
export function FormantLines({
  track,
  axis,
  viewport,
  width,
  height,
}: {
  track: FormantTrack;
  axis: FrequencyAxis;
  viewport: Viewport;
  width: number;
  height: number;
}) {
  const paths = FORMANT_KEYS.map((key) => ({
    key,
    path: formantToPath(track, track[key], axis, viewport, width, height),
  })).filter(({ path }) => path !== '');
  return (
    <>
      {paths.map(({ key, path }) => (
        <Path
          key={`${key}-outline`}
          path={path}
          style="stroke"
          strokeWidth={OUTLINE_WIDTH}
          strokeJoin="round"
          strokeCap="round"
          color={FORMANT_OUTLINE_COLOR}
        />
      ))}
      {paths.map(({ key, path }) => (
        <Path
          key={key}
          path={path}
          style="stroke"
          strokeWidth={LINE_WIDTH}
          strokeJoin="round"
          strokeCap="round"
          color={FORMANT_LINE_COLOR}
        />
      ))}
    </>
  );
}
