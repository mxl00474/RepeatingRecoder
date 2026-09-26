"""アプリケーション例外.

サービスレイヤーはHTTPに依存しないため、例外は `code` のみを持つ。
HTTPステータスへの対応付けは `src/api/error_handlers.py` が行う。
"""


class AppError(Exception):
    """本アプリケーションの例外の基底クラス."""

    code: str = "INTERNAL_ERROR"

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


class InvalidParameterError(AppError):
    """リクエストパラメーターが不正."""

    code = "INVALID_PARAMETER"


class UnauthorizedError(AppError):
    """APIキーがない、または一致しない."""

    code = "UNAUTHORIZED"


class FileTooLargeError(AppError):
    """アップロードされたファイルがサイズ上限を超えている."""

    code = "FILE_TOO_LARGE"


class UnsupportedAudioError(AppError):
    """音声としてデコードできない、または音声ストリームがない."""

    code = "UNSUPPORTED_AUDIO"


class AudioTooLongError(AppError):
    """音声が長さの上限を超えている."""

    code = "AUDIO_TOO_LONG"


class AudioTooShortError(AppError):
    """音声が短すぎて解析できない."""

    code = "AUDIO_TOO_SHORT"
