import io

import httpx
import pytest
from fastapi import FastAPI, UploadFile
from pydantic import SecretStr

from src.api import analysis_router
from src.api.dependencies import get_analysis_service
from src.app import _lifespan, create_app
from src.config import Settings, get_settings
from src.errors import FileTooLargeError
from tests.conftest import API_KEY, encode_m4a, encode_wav, sine

HEADERS = {"X-API-Key": API_KEY}


def wav_file(seconds: float = 1.0) -> dict[str, tuple[str, bytes, str]]:
    return {
        "file": ("voice.wav", encode_wav(sine(1_000, seconds), 16_000), "audio/wav")
    }


def client_for(app: FastAPI, *, raise_app_exceptions: bool = True) -> httpx.AsyncClient:
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=raise_app_exceptions)
    return httpx.AsyncClient(transport=transport, base_url="http://test")


class TestHealth:
    async def test_returns_ok_without_api_key(self, client: httpx.AsyncClient) -> None:
        response = await client.get("/health")

        assert response.status_code == 200
        assert response.json() == {"status": "ok"}


class TestAnalysisAuth:
    async def test_rejects_missing_api_key(self, client: httpx.AsyncClient) -> None:
        response = await client.post("/api/v1/analysis", files=wav_file())

        assert response.status_code == 401
        assert response.json()["error"]["code"] == "UNAUTHORIZED"

    async def test_rejects_wrong_api_key(self, client: httpx.AsyncClient) -> None:
        response = await client.post(
            "/api/v1/analysis", files=wav_file(), headers={"X-API-Key": "wrong"}
        )

        assert response.status_code == 401


class TestAnalysisSuccess:
    async def test_returns_camel_case_spectrogram_for_wav(
        self, client: httpx.AsyncClient
    ) -> None:
        # Given / When: 1秒のWAVを送る
        response = await client.post(
            "/api/v1/analysis",
            files=wav_file(),
            headers={**HEADERS, "Accept-Encoding": "gzip"},
        )

        # Then: camelCase のキーでスペクトログラムが返り、gzip 圧縮される
        assert response.status_code == 200
        assert response.headers["content-encoding"] == "gzip"
        body = response.json()
        spectrogram = body["spectrogram"]
        assert set(spectrogram) == {
            "timeFrames",
            "freqBins",
            "frequencyScale",
            "minFrequencyHz",
            "maxFrequencyHz",
            "frameDurationMs",
            "dbFloor",
            "encoding",
            "data",
        }
        assert spectrogram["encoding"] == "uint8-base64"
        assert abs(body["durationMs"] - 1000) <= 10
        # features 省略時はフォルマントも返る(camelCase、各列の長さが一致)
        formants = body["formants"]
        assert set(formants) == {"timeStepMs", "startMs", "f1", "f2", "f3"}
        assert formants["timeStepMs"] == 10
        assert len(formants["f1"]) == len(formants["f2"]) == len(formants["f3"]) > 0

    async def test_omits_formants_when_only_spectrogram_requested(
        self, client: httpx.AsyncClient
    ) -> None:
        response = await client.post(
            "/api/v1/analysis",
            files=wav_file(),
            data={"features": "spectrogram"},
            headers=HEADERS,
        )

        assert response.status_code == 200
        assert response.json()["formants"] is None

    async def test_accepts_m4a_and_form_options(
        self, client: httpx.AsyncClient
    ) -> None:
        # Given: AAC/M4A と、線形軸・列数上限の指定
        m4a = encode_m4a(sine(1_000, 3.0, 44_100), 44_100)

        # When
        response = await client.post(
            "/api/v1/analysis",
            files={"file": ("voice.m4a", m4a, "audio/mp4")},
            data={
                "features": "spectrogram",
                "frequencyScale": "linear",
                "maxFrequencyHz": "5000",
                "maxTimeFrames": "100",
            },
            headers=HEADERS,
        )

        # Then
        assert response.status_code == 200
        spectrogram = response.json()["spectrogram"]
        assert spectrogram["frequencyScale"] == "linear"
        assert spectrogram["maxFrequencyHz"] == 5000
        assert spectrogram["timeFrames"] <= 100


class TestAnalysisErrors:
    async def test_unsupported_audio_returns_415(
        self, client: httpx.AsyncClient
    ) -> None:
        response = await client.post(
            "/api/v1/analysis",
            files={"file": ("x.m4a", b"not audio" * 100, "audio/mp4")},
            headers=HEADERS,
        )

        assert response.status_code == 415
        assert response.json()["error"]["code"] == "UNSUPPORTED_AUDIO"

    async def test_too_long_audio_returns_422(self) -> None:
        # Given: 上限1秒の設定で2秒の音声
        app = create_app(Settings(api_key=SecretStr(API_KEY), max_duration_seconds=1.0))
        async with client_for(app) as client:
            response = await client.post(
                "/api/v1/analysis", files=wav_file(2.0), headers=HEADERS
            )

        assert response.status_code == 422
        assert response.json()["error"]["code"] == "AUDIO_TOO_LONG"

    async def test_too_short_audio_returns_422(self, client: httpx.AsyncClient) -> None:
        response = await client.post(
            "/api/v1/analysis", files=wav_file(0.05), headers=HEADERS
        )

        assert response.status_code == 422
        assert response.json()["error"]["code"] == "AUDIO_TOO_SHORT"

    async def test_declared_body_over_limit_returns_413(self) -> None:
        # Given: 上限1KBの設定で、Content-Length が上限+余裕分を超える
        app = create_app(Settings(api_key=SecretStr(API_KEY), max_upload_bytes=1_000))
        async with client_for(app) as client:
            response = await client.post(
                "/api/v1/analysis", files=wav_file(3.0), headers=HEADERS
            )

        assert response.status_code == 413
        assert response.json()["error"]["code"] == "FILE_TOO_LARGE"

    async def test_file_over_limit_returns_413(self) -> None:
        # Given: Content-Length は余裕分の範囲内だが、ファイル自体が上限(10KB)を超える
        app = create_app(Settings(api_key=SecretStr(API_KEY), max_upload_bytes=10_000))
        async with client_for(app) as client:
            response = await client.post(
                "/api/v1/analysis", files=wav_file(1.0), headers=HEADERS
            )

        assert response.status_code == 413

    @pytest.mark.parametrize(
        "data",
        [
            {"frequencyScale": "mel"},
            {"maxFrequencyHz": "500"},
            {"maxFrequencyHz": "abc"},
            {"maxTimeFrames": "10"},
            {"features": "formants"},
            {"features": "pitch"},
        ],
    )
    async def test_invalid_parameters_return_400(
        self, client: httpx.AsyncClient, data: dict[str, str]
    ) -> None:
        response = await client.post(
            "/api/v1/analysis", files=wav_file(), data=data, headers=HEADERS
        )

        assert response.status_code == 400
        assert response.json()["error"]["code"] == "INVALID_PARAMETER"

    async def test_missing_file_returns_400(self, client: httpx.AsyncClient) -> None:
        response = await client.post(
            "/api/v1/analysis", data={"features": "spectrogram"}, headers=HEADERS
        )

        assert response.status_code == 400

    async def test_unexpected_error_returns_500_without_details(
        self, app: FastAPI
    ) -> None:
        # Given: 解析サービスが想定外の例外を投げる
        class BrokenService:
            def analyze(self, *_: object) -> None:
                raise RuntimeError("secret internal detail")

        app.dependency_overrides[get_analysis_service] = lambda: BrokenService()

        # When
        async with client_for(app, raise_app_exceptions=False) as client:
            response = await client.post(
                "/api/v1/analysis", files=wav_file(), headers=HEADERS
            )

        # Then: 内部の詳細は返さない
        assert response.status_code == 500
        assert response.json()["error"]["code"] == "INTERNAL_ERROR"
        assert "secret" not in response.text


class TestReadLimited:
    async def test_reads_in_chunks_when_size_is_unknown(self) -> None:
        # Given: サイズ不明(size=None)のアップロード
        upload = UploadFile(io.BytesIO(b"a" * 3_000_000), size=None)

        # When / Then: 上限2MBを読み込みの途中で検出する
        with pytest.raises(FileTooLargeError):
            await analysis_router._read_limited(upload, 2_000_000)

    async def test_returns_content_within_limit(self) -> None:
        upload = UploadFile(io.BytesIO(b"abc"), size=None)

        assert await analysis_router._read_limited(upload, 10) == b"abc"


class TestAppSetup:
    async def test_lifespan_runs_warmup(self, app: FastAPI) -> None:
        # When / Then: 起動時のウォームアップが例外なく完了する
        async with _lifespan(app):
            pass

    def test_get_settings_reads_environment(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        # Given: 環境変数でAPIキーと上限を指定
        get_settings.cache_clear()
        monkeypatch.setenv("ANALYSIS_API_KEY", "from-env")
        monkeypatch.setenv("ANALYSIS_MAX_DURATION_SECONDS", "60")

        # When
        settings = get_settings()

        # Then
        assert settings.api_key.get_secret_value() == "from-env"
        assert settings.max_duration_seconds == 60
        get_settings.cache_clear()

    async def test_create_app_without_settings_uses_environment(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        get_settings.cache_clear()
        monkeypatch.setenv("ANALYSIS_API_KEY", "env-key")
        app = create_app()
        async with client_for(app) as client:
            response = await client.post(
                "/api/v1/analysis", files=wav_file(), headers={"X-API-Key": "env-key"}
            )
        get_settings.cache_clear()

        assert response.status_code == 200
