"""`POST /api/v1/analysis`: 音声を受け取り、表示用の解析結果を返す."""

import logging
import time
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, File, Form, UploadFile
from starlette.concurrency import run_in_threadpool

from src.api.dependencies import SettingsDep, get_analysis_service, verify_api_key
from src.errors import FileTooLargeError
from src.models.analysis import AnalysisResponse
from src.services.analysis_service import (
    DEFAULT_FEATURES,
    AnalysisOptions,
    AnalysisService,
    parse_features,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1", dependencies=[Depends(verify_api_key)])

_READ_CHUNK_BYTES = 1024 * 1024


@router.post("/analysis", response_model=AnalysisResponse, response_model_by_alias=True)
async def analyze(
    settings: SettingsDep,
    service: Annotated[AnalysisService, Depends(get_analysis_service)],
    file: Annotated[UploadFile, File()],
    features: Annotated[str, Form()] = DEFAULT_FEATURES,
    frequency_scale: Annotated[
        Literal["log", "linear"], Form(alias="frequencyScale")
    ] = "log",
    max_frequency_hz: Annotated[int | None, Form(alias="maxFrequencyHz")] = None,
    max_time_frames: Annotated[int | None, Form(alias="maxTimeFrames")] = None,
) -> AnalysisResponse:
    """音声ファイルを解析してスペクトログラム(とフォルマント)を返す.

    仕様は docs/design/functional-design.md「API設計」を参照。
    解析はCPUバウンドのため、イベントループをブロックしないよう
    スレッドプールで実行する。
    """
    options = AnalysisOptions(
        features=parse_features(features),
        frequency_scale=frequency_scale,
        max_frequency_hz=max_frequency_hz,
        max_time_frames=max_time_frames,
    )
    data = await _read_limited(file, settings.max_upload_bytes)

    started = time.perf_counter()
    result = await run_in_threadpool(service.analyze, data, options)
    # 音声の内容・解析結果はログに出さない(メタデータのみ)
    logger.info(
        "analysis done duration_ms=%d elapsed_ms=%d time_frames=%d formants=%s",
        result.duration_ms,
        round((time.perf_counter() - started) * 1000),
        result.spectrogram.time_frames,
        result.formants is not None,
    )
    return result


async def _read_limited(file: UploadFile, limit: int) -> bytes:
    """アップロードされたファイルを上限サイズまで読み込む.

    Raises:
        FileTooLargeError: 上限を超えている。
    """
    if file.size is not None and file.size > limit:
        raise FileTooLargeError(f"File must be {limit // (1024 * 1024)}MB or smaller.")
    chunks: list[bytes] = []
    total = 0
    while chunk := await file.read(_READ_CHUNK_BYTES):
        total += len(chunk)
        if total > limit:
            raise FileTooLargeError(
                f"File must be {limit // (1024 * 1024)}MB or smaller."
            )
        chunks.append(chunk)
    return b"".join(chunks)
