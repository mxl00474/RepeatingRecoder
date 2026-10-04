import statistics

import numpy as np
import numpy.typing as npt
import pytest
from scipy.signal import lfilter

from src.services.formant_service import compute_formants

SAMPLE_RATE_HZ = 16_000
RNG = np.random.default_rng(0)
# 合成母音の F4/F5(実際の音声と同様に高域にも共振を置き、Burg法の推定を安定させる)
HIGHER_FORMANTS = ((3_500.0, 200.0), (4_500.0, 250.0))
GLOTTAL_TILT_COEFFICIENT = 0.97
"""声帯音源 + 口からの放射の周波数特性(-6dB/oct)を近似する1次ローパスの係数."""


def synth_vowel(
    formants_hz: tuple[float, float, float],
    seconds: float,
    f0_hz: float = 120.0,
) -> npt.NDArray[np.float32]:
    """声帯パルス列を共振器(フォルマント)に通した合成母音を作る.

    実際の音声と同じく高域ほど弱いスペクトル傾斜を付ける(傾斜がないと、
    Praat のプリエンファシスにより F1 が高めに推定される)。
    """
    n = int(seconds * SAMPLE_RATE_HZ)
    pulses = np.zeros(n)
    pulses[:: int(SAMPLE_RATE_HZ / f0_hz)] = 1.0
    signal: npt.NDArray[np.float64] = lfilter(
        [1.0], [1.0, -GLOTTAL_TILT_COEFFICIENT], pulses
    )
    bandwidths = (80.0, 90.0, 120.0)
    for frequency, bandwidth in (
        *zip(formants_hz, bandwidths, strict=True),
        *HIGHER_FORMANTS,
    ):
        r = np.exp(-np.pi * bandwidth / SAMPLE_RATE_HZ)
        theta = 2 * np.pi * frequency / SAMPLE_RATE_HZ
        signal = lfilter([1 - r], [1, -2 * r * np.cos(theta), r * r], signal)
    # 音声に近い揺らぎとして、ごく小さいノイズを加える(完全な周期信号を避ける)
    signal = signal + 1e-4 * np.abs(signal).max() * RNG.standard_normal(n)
    return (0.5 * signal / np.abs(signal).max()).astype(np.float32)


def silence(seconds: float) -> npt.NDArray[np.float32]:
    return np.zeros(int(seconds * SAMPLE_RATE_HZ), dtype=np.float32)


def median_of(values: list[int | None]) -> float:
    return statistics.median(v for v in values if v is not None)


class TestComputeFormants:
    @pytest.mark.parametrize(
        "formants_hz",
        [
            (700.0, 1_200.0, 2_600.0),  # /ɑ/ に近い母音
            (300.0, 2_300.0, 3_000.0),  # /i/ に近い母音
            (500.0, 1_500.0, 2_500.0),  # 中舌母音
        ],
    )
    @pytest.mark.parametrize("f0_hz", [110.0, 200.0])  # 男性・女性の声の高さ
    def test_estimates_known_formants_within_10_percent(
        self, formants_hz: tuple[float, float, float], f0_hz: float
    ) -> None:
        # Given: 既知のフォルマントを持つ1秒の合成母音
        samples = synth_vowel(formants_hz, 1.0, f0_hz)

        # When
        track = compute_formants(samples, SAMPLE_RATE_HZ)

        # Then: 有声フレームの中央値が ±10% 以内
        for expected, values in zip(
            formants_hz, (track.f1, track.f2, track.f3), strict=True
        ):
            assert median_of(values) == pytest.approx(expected, rel=0.1)

    def test_returns_none_for_silence_around_vowel(self) -> None:
        # Given: 無音0.5秒 → 母音1秒 → 無音0.5秒
        samples = np.concatenate(
            [silence(0.5), synth_vowel((700.0, 1_200.0, 2_600.0), 1.0), silence(0.5)]
        )

        # When
        track = compute_formants(samples, SAMPLE_RATE_HZ)

        # Then: 10ms間隔の時系列で、無音区間は None、母音区間は値がある
        assert track.time_step_ms == 10
        assert 0 < track.start_ms < 50
        times_ms = [
            track.start_ms + i * track.time_step_ms for i in range(len(track.f1))
        ]
        for time_ms, f1, f2, f3 in zip(
            times_ms, track.f1, track.f2, track.f3, strict=True
        ):
            if time_ms < 400 or time_ms > 1_600:
                assert (f1, f2, f3) == (None, None, None)
        voiced = [
            f1
            for time_ms, f1 in zip(times_ms, track.f1, strict=True)
            if 600 <= time_ms <= 1_400
        ]
        assert all(isinstance(value, int) for value in voiced)

    def test_returns_none_for_unvoiced_noise(self) -> None:
        # Given: 摩擦音相当のノイズ(ピッチなし)
        rng = np.random.default_rng(0)
        samples = (0.3 * rng.standard_normal(SAMPLE_RATE_HZ)).astype(np.float32)

        # When
        track = compute_formants(samples, SAMPLE_RATE_HZ)

        # Then: ほぼすべてのフレームが None
        voiced = [value for value in track.f1 if value is not None]
        assert len(voiced) <= len(track.f1) * 0.1

    def test_returns_all_none_for_complete_silence(self) -> None:
        track = compute_formants(silence(1.0), SAMPLE_RATE_HZ)

        assert len(track.f1) > 0
        assert set(track.f1) | set(track.f2) | set(track.f3) == {None}
