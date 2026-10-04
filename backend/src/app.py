"""FastAPI アプリケーションの生成."""

import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager

import numpy as np
from fastapi import FastAPI, Request, Response
from fastapi.middleware.gzip import GZipMiddleware

from src.api.analysis_router import router as analysis_router
from src.api.error_handlers import error_response, register_error_handlers
from src.config import Settings, get_settings
from src.models.analysis import HealthResponse
from src.services.audio_decoder import TARGET_SAMPLE_RATE_HZ
from src.services.formant_service import compute_formants
from src.services.spectrogram_service import compute_spectrogram

logger = logging.getLogger(__name__)

MULTIPART_OVERHEAD_BYTES = 64 * 1024
"""Content-Length による事前チェックで、ファイル本体以外(境界・他フィールド)に許す量."""

GZIP_MINIMUM_BYTES = 1024


@asynccontextmanager
async def _lifespan(_app: FastAPI) -> AsyncIterator[None]:
    # 初回リクエストの遅延を減らすため、起動時に解析処理を1度実行しておく
    # (Cloud Run のコールドスタート対策。docs/design/architecture.md 参照)
    warmup = np.random.default_rng(0).standard_normal(TARGET_SAMPLE_RATE_HZ)
    compute_spectrogram(warmup.astype(np.float32), TARGET_SAMPLE_RATE_HZ)
    compute_formants(warmup.astype(np.float32), TARGET_SAMPLE_RATE_HZ)
    yield


def create_app(settings: Settings | None = None) -> FastAPI:
    """アプリケーションを生成する.

    Args:
        settings: 設定。None の場合は環境変数から読み込む(テストでは明示的に渡す)。
    """
    resolved = settings or get_settings()
    app = FastAPI(title="Repeating Recorder Analysis API", lifespan=_lifespan)
    app.dependency_overrides[get_settings] = lambda: resolved
    app.add_middleware(GZipMiddleware, minimum_size=GZIP_MINIMUM_BYTES)
    register_error_handlers(app)

    @app.middleware("http")
    async def reject_oversized_body(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        # multipart のパース(ファイル全体の受信)前に、宣言サイズで上限超過を弾く。
        # Content-Length は偽装・省略(chunked 転送)されうるため、実際に読み込んだ
        # サイズの確認は analysis_router._read_limited でも行う(二段階のチェック)
        declared = request.headers.get("content-length")
        limit = resolved.max_upload_bytes + MULTIPART_OVERHEAD_BYTES
        if declared is not None and declared.isdigit() and int(declared) > limit:
            return error_response(
                "FILE_TOO_LARGE",
                f"File must be {resolved.max_upload_bytes // (1024 * 1024)}MB "
                "or smaller.",
            )
        return await call_next(request)

    # `/healthz` は Cloud Run の予約パス(末尾が z の1階層パス)と衝突し、
    # アプリに届く前に Google 側の 404 が返るため使わない
    @app.get("/health", response_model=HealthResponse)
    async def health() -> HealthResponse:
        """ヘルスチェック・ウォームアップ用(認証不要)."""
        return HealthResponse()

    app.include_router(analysis_router)
    return app
