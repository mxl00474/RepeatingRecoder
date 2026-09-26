"""FastAPI の依存関係(APIキー検証・サービスの生成)."""

import secrets
from typing import Annotated

from fastapi import Depends, Header

from src.config import Settings, get_settings
from src.errors import UnauthorizedError
from src.services.analysis_service import AnalysisService

SettingsDep = Annotated[Settings, Depends(get_settings)]


def verify_api_key(
    settings: SettingsDep,
    x_api_key: Annotated[str | None, Header()] = None,
) -> None:
    """`X-API-Key` ヘッダーを検証する(タイミング攻撃対策に compare_digest を使う).

    Raises:
        UnauthorizedError: ヘッダーがない、または一致しない。
    """
    expected = settings.api_key.get_secret_value()
    if x_api_key is None or not secrets.compare_digest(
        x_api_key.encode(), expected.encode()
    ):
        raise UnauthorizedError("Invalid or missing API key.")


def get_analysis_service(settings: SettingsDep) -> AnalysisService:
    """解析サービスを生成する."""
    return AnalysisService(settings)
