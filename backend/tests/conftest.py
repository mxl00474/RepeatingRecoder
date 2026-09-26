"""テスト共通のフィクスチャ.

音声のテストデータはリポジトリにコミットせず、ここで合成する
(docs/design/development-guidelines.md「音声解析(バックエンド)固有のルール」)。
"""

import io
import wave
from collections.abc import AsyncIterator, Callable

import av
import httpx
import numpy as np
import numpy.typing as npt
import pytest
from fastapi import FastAPI
from pydantic import SecretStr

from src.app import create_app
from src.config import Settings

API_KEY = "test-api-key"
SampleFactory = Callable[..., npt.NDArray[np.float32]]
EncoderFactory = Callable[..., bytes]


def sine(
    frequency_hz: float, seconds: float, sample_rate_hz: int = 16_000
) -> npt.NDArray[np.float32]:
    """正弦波を生成する."""
    t = np.arange(int(seconds * sample_rate_hz)) / sample_rate_hz
    return (0.5 * np.sin(2 * np.pi * frequency_hz * t)).astype(np.float32)


def encode_wav(
    samples: npt.NDArray[np.float32], sample_rate_hz: int, channels: int = 1
) -> bytes:
    """float32 の波形を16bit PCMのWAVにする(channels>1 の場合は同じ波形を複製)."""
    pcm = (np.clip(samples, -1, 1) * 32767).astype("<i2")
    if channels > 1:
        pcm = np.repeat(pcm[:, np.newaxis], channels, axis=1).reshape(-1)
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as writer:
        writer.setnchannels(channels)
        writer.setsampwidth(2)
        writer.setframerate(sample_rate_hz)
        writer.writeframes(pcm.tobytes())
    return buffer.getvalue()


def encode_m4a(samples: npt.NDArray[np.float32], sample_rate_hz: int) -> bytes:
    """float32 の波形をAAC/M4A(expo-audio の録音と同じコーデック)にする."""
    buffer = io.BytesIO()
    with av.open(buffer, mode="w", format="mp4") as container:
        stream = container.add_stream("aac", rate=sample_rate_hz)
        stream.layout = "mono"
        pts = 0
        for start in range(0, len(samples), 1024):
            chunk = samples[start : start + 1024]
            frame = av.AudioFrame.from_ndarray(
                chunk.reshape(1, -1), format="flt", layout="mono"
            )
            frame.sample_rate = sample_rate_hz
            frame.pts = pts
            pts += len(chunk)
            for packet in stream.encode(frame):
                container.mux(packet)
        for packet in stream.encode(None):
            container.mux(packet)
    return buffer.getvalue()


@pytest.fixture
def settings() -> Settings:
    return Settings(api_key=SecretStr(API_KEY))


@pytest.fixture
def app(settings: Settings) -> FastAPI:
    return create_app(settings)


@pytest.fixture
async def client(app: FastAPI) -> AsyncIterator[httpx.AsyncClient]:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(
        transport=transport, base_url="http://test"
    ) as async_client:
        yield async_client
