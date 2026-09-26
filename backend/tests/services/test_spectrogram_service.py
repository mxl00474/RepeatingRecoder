import math

import numpy as np
import pytest

from src.errors import InvalidParameterError
from src.services.spectrogram_service import FREQ_BINS, compute_spectrogram
from tests.conftest import sine

SR = 16_000


def expected_row(
    frequency_hz: float, *, scale: str, min_hz: float, max_hz: float
) -> float:
    """周波数に対応する行番号(行0 = 最高周波数)."""
    if scale == "log":
        fraction = math.log(frequency_hz / min_hz) / math.log(max_hz / min_hz)
    else:
        fraction = (frequency_hz - min_hz) / (max_hz - min_hz)
    return (FREQ_BINS - 1) * (1 - fraction)


def peak_row(values: np.ndarray) -> int:
    return int(values.astype(float).mean(axis=1).argmax())


class TestComputeSpectrogram:
    def test_log_scale_peak_row_matches_input_frequency(self) -> None:
        # Given: 1kHzの正弦波(1秒)
        samples = sine(1_000, 1.0)

        # When: 対数軸(100Hz〜8kHz)で計算する
        result = compute_spectrogram(samples, SR, frequency_scale="log")

        # Then: 1kHz に対応する行のエネルギーが最大
        expected = expected_row(1_000, scale="log", min_hz=100, max_hz=8_000)
        assert abs(peak_row(result.values) - expected) <= 2
        assert result.min_frequency_hz == 100
        assert result.max_frequency_hz == 8_000

    def test_linear_scale_peak_row_matches_input_frequency(self) -> None:
        # Given: 1kHzの正弦波
        samples = sine(1_000, 1.0)

        # When: 線形軸(0〜5kHz)で計算する
        result = compute_spectrogram(samples, SR, frequency_scale="linear")

        # Then: 1kHz に対応する行のエネルギーが最大
        expected = expected_row(1_000, scale="linear", min_hz=0, max_hz=5_000)
        assert abs(peak_row(result.values) - expected) <= 2
        assert result.min_frequency_hz == 0
        assert result.max_frequency_hz == 5_000

    def test_keeps_10ms_frames_by_default(self) -> None:
        # Given: 1秒の音声
        samples = sine(440, 1.0)

        # When: 間引きを指定せずに計算する
        result = compute_spectrogram(samples, SR)

        # Then: 128行 × 約100列(10ms間隔)、最大値が255に量子化される
        assert result.values.dtype == np.uint8
        assert result.freq_bins == FREQ_BINS
        assert result.time_frames == 1 + len(samples) // 160
        assert result.frame_duration_ms == 10
        assert int(result.values.max()) == 255

    def test_max_pools_time_when_max_time_frames_is_given(self) -> None:
        # Given: 3秒の無音の途中に短いクリック音(1フレーム程度)
        samples = np.zeros(SR * 3, dtype=np.float32)
        samples[SR + 800 : SR + 840] = 0.9
        full = compute_spectrogram(samples, SR)

        # When: 列数の上限を100にして計算する
        pooled = compute_spectrogram(samples, SR, max_time_frames=100)

        # Then: 列数が上限以下に減り、短いクリックのエネルギーも残る
        assert pooled.time_frames <= 100
        bucket = math.ceil(full.time_frames / 100)
        assert pooled.frame_duration_ms == 10 * bucket
        assert int(pooled.values.max()) == int(full.values.max()) == 255

    def test_does_not_pool_when_frames_are_within_limit(self) -> None:
        # Given: 列数が上限より少ない短い音声
        samples = sine(440, 0.5)

        # When
        result = compute_spectrogram(samples, SR, max_time_frames=2_000)

        # Then: 間引かない
        assert result.frame_duration_ms == 10

    def test_returns_all_zero_for_silence(self) -> None:
        # Given: 無音
        samples = np.zeros(SR, dtype=np.float32)

        # When
        result = compute_spectrogram(samples, SR)

        # Then: 全要素が0(= dB下限)
        assert int(result.values.max()) == 0

    @pytest.mark.parametrize(
        ("kwargs", "sample_rate"),
        [
            ({"max_frequency_hz": 500}, SR),
            ({"max_frequency_hz": 9_000}, SR),
            ({"max_frequency_hz": 8_000}, 12_000),
            ({"max_time_frames": 50}, SR),
            ({"max_time_frames": 5_000}, SR),
        ],
    )
    def test_rejects_out_of_range_parameters(
        self, kwargs: dict[str, int], sample_rate: int
    ) -> None:
        # Given / When / Then: 範囲外のパラメーターは InvalidParameterError
        with pytest.raises(InvalidParameterError):
            compute_spectrogram(sine(440, 0.5, sample_rate), sample_rate, **kwargs)
