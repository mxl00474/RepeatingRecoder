"""解析APIのレスポンスモデル(JSONのキーはモバイル側に合わせて camelCase)."""

from typing import Literal

from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    """JSON では camelCase、Python では snake_case で扱うモデルの基底."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class SpectrogramResponse(CamelModel):
    """表示用スペクトログラム.

    `data` は freq_bins 行 × time_frames 列の uint8 配列(行優先、行0が最高周波数)
    を base64 エンコードしたもの。
    """

    time_frames: int
    freq_bins: int
    frequency_scale: Literal["log", "linear"]
    min_frequency_hz: float
    max_frequency_hz: float
    frame_duration_ms: float
    db_floor: float
    encoding: Literal["uint8-base64"] = "uint8-base64"
    data: str


class FormantTrackResponse(CamelModel):
    """F1/F2/F3 の時系列.

    i 番目の値の時刻は start_ms + i * time_step_ms。無声・無音区間は null。
    """

    time_step_ms: float
    start_ms: float
    f1: list[int | None]
    f2: list[int | None]
    f3: list[int | None]


class AnalysisResponse(CamelModel):
    """`POST /api/v1/analysis` のレスポンス."""

    duration_ms: int
    spectrogram: SpectrogramResponse
    formants: FormantTrackResponse | None = None
    """`features` に `formants` を含まない場合は null."""


class ErrorDetail(CamelModel):
    """エラーの内容."""

    code: str
    message: str


class ErrorResponse(CamelModel):
    """エラーレスポンス."""

    error: ErrorDetail


class HealthResponse(CamelModel):
    """`GET /health` のレスポンス."""

    status: Literal["ok"] = "ok"
