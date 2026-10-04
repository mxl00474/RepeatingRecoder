"""フォルマント(F1/F2/F3)の時系列の抽出.

アルゴリズムは docs/design/functional-design.md
「アルゴリズム設計: フォルマント抽出(バックエンド、Phase 2)」を参照。
"""

from dataclasses import dataclass

import numpy as np
import numpy.typing as npt
import parselmouth

FORMANT_TIME_STEP_S = 0.01
FORMANT_MAX_NUMBER = 5
FORMANT_MAXIMUM_HZ = 5_500.0
FORMANT_WINDOW_LENGTH_S = 0.025
PITCH_FLOOR_HZ = 75.0
INTENSITY_RANGE_DB = 30.0
"""最大強度からこの値以上小さいフレームは無音とみなし、フォルマントを返さない."""

FORMANT_NUMBERS = (1, 2, 3)


@dataclass(frozen=True)
class FormantTrack:
    """F1/F2/F3 の時系列.

    Attributes:
        time_step_ms: フレーム間隔(ミリ秒)。
        start_ms: 先頭フレームの時刻(ミリ秒)。i 番目の時刻は
            start_ms + i * time_step_ms。
        f1: F1(Hz、整数)。無声・無音区間は None。
        f2: F2(同上)。
        f3: F3(同上)。
    """

    time_step_ms: float
    start_ms: float
    f1: list[int | None]
    f2: list[int | None]
    f3: list[int | None]


def compute_formants(
    samples: npt.NDArray[np.float32], sample_rate_hz: int
) -> FormantTrack:
    """波形から F1/F2/F3 の時系列を抽出する.

    Praat の Burg 法でフォルマントを推定し、ピッチのないフレーム(無声音)と
    強度が(最大強度 − 30dB)未満のフレーム(無音)は None にする
    (意味のないフォルマント値を描画しないため)。

    Args:
        samples: モノラルの波形(float32)。
        sample_rate_hz: サンプリング周波数。
    """
    sound = parselmouth.Sound(samples.astype(np.float64), sample_rate_hz)
    formant = sound.to_formant_burg(
        time_step=FORMANT_TIME_STEP_S,
        max_number_of_formants=FORMANT_MAX_NUMBER,
        maximum_formant=FORMANT_MAXIMUM_HZ,
        window_length=FORMANT_WINDOW_LENGTH_S,
    )
    times = np.asarray(formant.xs(), dtype=np.float64)
    voiced = _voiced_mask(sound, times)

    tracks: list[list[int | None]] = []
    for number in FORMANT_NUMBERS:
        values = np.array(
            [formant.get_value_at_time(number, float(t)) for t in times],
            dtype=np.float64,
        )
        tracks.append(_to_hz_list(values, voiced))

    return FormantTrack(
        time_step_ms=FORMANT_TIME_STEP_S * 1000,
        start_ms=round(float(times[0]) * 1000, 3) if len(times) > 0 else 0.0,
        f1=tracks[0],
        f2=tracks[1],
        f3=tracks[2],
    )


def _voiced_mask(
    sound: parselmouth.Sound, times: npt.NDArray[np.float64]
) -> npt.NDArray[np.bool_]:
    """各時刻が有声かつ十分な強度を持つかを返す."""
    pitch = sound.to_pitch(time_step=FORMANT_TIME_STEP_S, pitch_floor=PITCH_FLOOR_HZ)
    pitch_times = np.asarray(pitch.xs(), dtype=np.float64)
    pitch_values = np.asarray(pitch.selected_array["frequency"], dtype=np.float64)
    has_pitch = _nearest(pitch_times, pitch_values > 0, times)

    intensity = sound.to_intensity(time_step=FORMANT_TIME_STEP_S)
    intensity_times = np.asarray(intensity.xs(), dtype=np.float64)
    intensity_db = np.asarray(intensity.values[0], dtype=np.float64)
    finite = np.isfinite(intensity_db)
    if len(intensity_times) == 0 or not finite.any():
        return np.zeros(len(times), dtype=np.bool_)
    threshold = float(intensity_db[finite].max()) - INTENSITY_RANGE_DB
    loud = np.interp(
        times,
        intensity_times[finite],
        intensity_db[finite],
    )
    return has_pitch & (loud >= threshold)


def _nearest(
    source_times: npt.NDArray[np.float64],
    source_values: npt.NDArray[np.bool_],
    times: npt.NDArray[np.float64],
) -> npt.NDArray[np.bool_]:
    """`times` の各時刻に最も近い `source_times` の値を返す(範囲外は False)."""
    if len(source_times) == 0:
        return np.zeros(len(times), dtype=np.bool_)
    step = (
        source_times[1] - source_times[0]
        if len(source_times) > 1
        else FORMANT_TIME_STEP_S
    )
    index = np.rint((times - source_times[0]) / step).astype(np.int64)
    inside = (index >= 0) & (index < len(source_times))
    result = np.zeros(len(times), dtype=np.bool_)
    result[inside] = source_values[index[inside]]
    return result


def _to_hz_list(
    values: npt.NDArray[np.float64], voiced: npt.NDArray[np.bool_]
) -> list[int | None]:
    """Hz の整数のリストにする(無声・推定なしは None)."""
    return [
        round(value) if is_voiced and np.isfinite(value) else None
        for value, is_voiced in zip(values.tolist(), voiced.tolist(), strict=True)
    ]
