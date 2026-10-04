import base64

import pytest

from src.config import Settings
from src.errors import InvalidParameterError
from src.services.analysis_service import (
    AnalysisOptions,
    AnalysisService,
    parse_features,
)
from tests.conftest import encode_wav, sine


class TestParseFeatures:
    @pytest.mark.parametrize("raw", ["spectrogram", " spectrogram , ", "spectrogram,"])
    def test_accepts_spectrogram(self, raw: str) -> None:
        assert parse_features(raw) == frozenset({"spectrogram"})

    @pytest.mark.parametrize("raw", ["", " , ", "formants", "spectrogram,formants"])
    def test_rejects_empty_or_unsupported(self, raw: str) -> None:
        with pytest.raises(InvalidParameterError):
            parse_features(raw)


class TestAnalysisService:
    def test_analyze_returns_spectrogram_response(self, settings: Settings) -> None:
        # Given: 2秒のWAV
        data = encode_wav(sine(1_000, 2.0), 16_000)
        service = AnalysisService(settings)
        options = AnalysisOptions(features=frozenset({"spectrogram"}))

        # When
        result = service.analyze(data, options)

        # Then: data の長さが freqBins × timeFrames と一致し、フォルマントは null
        spectrogram = result.spectrogram
        decoded = base64.b64decode(spectrogram.data)
        assert len(decoded) == spectrogram.freq_bins * spectrogram.time_frames
        assert abs(result.duration_ms - 2000) <= 10
        assert spectrogram.frequency_scale == "log"
        assert spectrogram.db_floor == -80
        assert result.formants is None

    def test_analyze_passes_options(self, settings: Settings) -> None:
        # Given: 線形軸・上限4kHz・列数上限100 を指定
        data = encode_wav(sine(1_000, 3.0), 16_000)
        options = AnalysisOptions(
            features=frozenset({"spectrogram"}),
            frequency_scale="linear",
            max_frequency_hz=4_000,
            max_time_frames=100,
        )

        # When
        result = AnalysisService(settings).analyze(data, options)

        # Then
        assert result.spectrogram.frequency_scale == "linear"
        assert result.spectrogram.max_frequency_hz == 4_000
        assert result.spectrogram.time_frames <= 100
