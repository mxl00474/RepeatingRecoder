"""デコード → スペクトログラム → フォルマントの処理を調停する."""

import base64
from dataclasses import dataclass
from typing import Literal

from src.config import Settings
from src.errors import InvalidParameterError
from src.models.analysis import (
    AnalysisResponse,
    FormantTrackResponse,
    SpectrogramResponse,
)
from src.services.audio_decoder import decode_audio
from src.services.formant_service import FormantTrack, compute_formants
from src.services.spectrogram_service import (
    DB_FLOOR,
    FrequencyScale,
    Spectrogram,
    compute_spectrogram,
)

Feature = Literal["spectrogram", "formants"]
SUPPORTED_FEATURES: frozenset[Feature] = frozenset({"spectrogram", "formants"})
DEFAULT_FEATURES = "spectrogram,formants"


@dataclass(frozen=True)
class AnalysisOptions:
    """解析の指定内容."""

    features: frozenset[Feature]
    frequency_scale: FrequencyScale = "log"
    max_frequency_hz: int | None = None
    max_time_frames: int | None = None


def parse_features(raw: str) -> frozenset[Feature]:
    """`features` パラメーター(カンマ区切り)を解釈する.

    スペクトログラムはレスポンスの必須項目のため、`spectrogram` を含む必要がある。

    Raises:
        InvalidParameterError: 空、未対応の値を含む、または `spectrogram` を含まない。
    """
    names = {name.strip() for name in raw.split(",") if name.strip()}
    if not names:
        raise InvalidParameterError("features must not be empty.")
    unsupported = names - SUPPORTED_FEATURES
    if unsupported:
        raise InvalidParameterError(
            f"Unsupported features: {', '.join(sorted(unsupported))}."
        )
    if "spectrogram" not in names:
        raise InvalidParameterError("features must include spectrogram.")
    return frozenset(feature for feature in SUPPORTED_FEATURES if feature in names)


class AnalysisService:
    """音声を解析してレスポンスモデルを組み立てる(HTTPには依存しない)."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    def analyze(self, data: bytes, options: AnalysisOptions) -> AnalysisResponse:
        """音声のバイト列を解析する.

        CPUバウンドな同期処理のため、APIレイヤーからはスレッドプールで呼び出す。

        Raises:
            AppError の派生クラス(音声の不正・長さ・パラメーター)。
        """
        audio = decode_audio(
            data,
            max_duration_seconds=self._settings.max_duration_seconds,
            min_duration_seconds=self._settings.min_duration_seconds,
        )
        spectrogram = compute_spectrogram(
            audio.samples,
            audio.sample_rate_hz,
            frequency_scale=options.frequency_scale,
            max_frequency_hz=options.max_frequency_hz,
            max_time_frames=options.max_time_frames,
        )
        formants = (
            compute_formants(audio.samples, audio.sample_rate_hz)
            if "formants" in options.features
            else None
        )
        return AnalysisResponse(
            duration_ms=audio.duration_ms,
            spectrogram=_to_response(spectrogram),
            formants=(_to_formant_response(formants) if formants is not None else None),
        )


def _to_response(spectrogram: Spectrogram) -> SpectrogramResponse:
    return SpectrogramResponse(
        time_frames=spectrogram.time_frames,
        freq_bins=spectrogram.freq_bins,
        frequency_scale=spectrogram.frequency_scale,
        min_frequency_hz=spectrogram.min_frequency_hz,
        max_frequency_hz=spectrogram.max_frequency_hz,
        frame_duration_ms=spectrogram.frame_duration_ms,
        db_floor=DB_FLOOR,
        data=base64.b64encode(spectrogram.values.tobytes()).decode("ascii"),
    )


def _to_formant_response(track: FormantTrack) -> FormantTrackResponse:
    return FormantTrackResponse(
        time_step_ms=track.time_step_ms,
        start_ms=track.start_ms,
        f1=track.f1,
        f2=track.f2,
        f3=track.f3,
    )
