"""アプリケーション設定(環境変数から読み込む)."""

from functools import lru_cache

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

MEGABYTE = 1024 * 1024


class Settings(BaseSettings):
    """解析APIの設定.

    環境変数は `ANALYSIS_` 接頭辞を付けて指定する(例: `ANALYSIS_API_KEY`)。
    本番では Secret Manager から Cloud Run の環境変数として注入する。
    """

    model_config = SettingsConfigDict(
        env_prefix="ANALYSIS_", env_file=".env", extra="ignore"
    )

    api_key: SecretStr
    max_upload_bytes: int = 20 * MEGABYTE
    max_duration_seconds: float = 120.0
    min_duration_seconds: float = 0.1


@lru_cache
def get_settings() -> Settings:
    """環境変数から設定を読み込む(プロセス内で1度だけ)."""
    return Settings()  # 必須値(api_key)は環境変数 ANALYSIS_API_KEY から与える
