"""例外 → HTTPエラーレスポンスの変換."""

import logging

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from src.errors import AppError
from src.models.analysis import ErrorDetail, ErrorResponse

logger = logging.getLogger(__name__)

STATUS_BY_CODE: dict[str, int] = {
    "INVALID_PARAMETER": status.HTTP_400_BAD_REQUEST,
    "UNAUTHORIZED": status.HTTP_401_UNAUTHORIZED,
    "FILE_TOO_LARGE": status.HTTP_413_CONTENT_TOO_LARGE,
    "UNSUPPORTED_AUDIO": status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
    "AUDIO_TOO_LONG": status.HTTP_422_UNPROCESSABLE_CONTENT,
    "AUDIO_TOO_SHORT": status.HTTP_422_UNPROCESSABLE_CONTENT,
}


def error_response(code: str, message: str) -> JSONResponse:
    """エラーコードに対応するHTTPステータスでエラーレスポンスを作る."""
    body = ErrorResponse(error=ErrorDetail(code=code, message=message))
    return JSONResponse(
        status_code=STATUS_BY_CODE.get(code, status.HTTP_500_INTERNAL_SERVER_ERROR),
        content=body.model_dump(by_alias=True),
    )


async def _handle_app_error(_request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, AppError)
    logger.info("request rejected code=%s", exc.code)
    return error_response(exc.code, exc.message)


async def _handle_validation_error(_request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, RequestValidationError)
    # 入力値そのもの(音声データを含みうる)はレスポンス・ログに含めない
    fields = sorted({".".join(str(p) for p in e["loc"]) for e in exc.errors()})
    return error_response("INVALID_PARAMETER", f"Invalid fields: {', '.join(fields)}")


async def _handle_unexpected_error(_request: Request, exc: Exception) -> JSONResponse:
    logger.error("unexpected error: %s", type(exc).__name__)
    return error_response("INTERNAL_ERROR", "An internal error occurred.")


def register_error_handlers(app: FastAPI) -> None:
    """アプリケーションに例外ハンドラーを登録する."""
    app.add_exception_handler(AppError, _handle_app_error)
    app.add_exception_handler(RequestValidationError, _handle_validation_error)
    app.add_exception_handler(Exception, _handle_unexpected_error)
