"""音声のデコード(PyAV)と解析用のサンプル列への変換.

音声はメモリ上(`BytesIO`)でのみ扱い、一時ファイルには書き出さない
(プライバシー方針: docs/design/architecture.md「音響分析機能のデータ送信」)。
"""

import io
from dataclasses import dataclass

import av
import numpy as np
import numpy.typing as npt

from src.errors import AudioTooLongError, AudioTooShortError, UnsupportedAudioError

TARGET_SAMPLE_RATE_HZ = 16_000
"""解析用のサンプリング周波数.

フォルマント推定の上限(5.5kHz)を扱えるナイキスト周波数8kHzを確保しつつ、
44.1kHzのまま処理するより計算量を約1/3にできる。
"""

_AV_TIME_BASE = 1_000_000  # PyAV のコンテナの duration の単位(マイクロ秒)


@dataclass(frozen=True)
class DecodedAudio:
    """16kHz・モノラル・float32 にデコードした音声."""

    samples: npt.NDArray[np.float32]
    sample_rate_hz: int

    @property
    def duration_ms(self) -> int:
        """音声の長さ(ミリ秒)."""
        return round(len(self.samples) * 1000 / self.sample_rate_hz)


def decode_audio(
    data: bytes, *, max_duration_seconds: float, min_duration_seconds: float
) -> DecodedAudio:
    """音声ファイルのバイト列をデコードし、16kHzモノラルのサンプル列に変換する.

    Args:
        data: 音声ファイル(MP3/WAV/M4A/AAC 等)のバイト列。
        max_duration_seconds: 許容する音声長の上限(秒)。
        min_duration_seconds: 許容する音声長の下限(秒)。

    Returns:
        デコード済みの音声。

    Raises:
        UnsupportedAudioError: デコードできない、または音声ストリームがない。
        AudioTooLongError: 音声が上限より長い。
        AudioTooShortError: 音声が下限より短い。
    """
    max_samples = int(max_duration_seconds * TARGET_SAMPLE_RATE_HZ)
    try:
        with av.open(io.BytesIO(data), mode="r") as container:
            if not container.streams.audio:
                raise UnsupportedAudioError("No audio stream found.")
            stream = container.streams.audio[0]
            declared_seconds = _declared_duration_seconds(container, stream)
            if declared_seconds is not None and declared_seconds > max_duration_seconds:
                raise AudioTooLongError(
                    f"Audio must be {max_duration_seconds:g} seconds or shorter."
                )
            samples = _decode_to_mono(container, stream, max_samples)
    except av.FFmpegError as e:
        raise UnsupportedAudioError("Audio could not be decoded.") from e

    if len(samples) > max_samples:
        raise AudioTooLongError(
            f"Audio must be {max_duration_seconds:g} seconds or shorter."
        )
    if len(samples) < min_duration_seconds * TARGET_SAMPLE_RATE_HZ:
        raise AudioTooShortError(
            f"Audio must be at least {min_duration_seconds:g} seconds long."
        )
    return DecodedAudio(samples=samples, sample_rate_hz=TARGET_SAMPLE_RATE_HZ)


def _declared_duration_seconds(
    container: av.container.InputContainer, stream: av.AudioStream
) -> float | None:
    """コンテナのメタデータ上の音声長(秒)。分からない場合は None."""
    if stream.duration is not None and stream.time_base is not None:
        return float(stream.duration * stream.time_base)
    if container.duration is not None:
        return container.duration / _AV_TIME_BASE
    return None


def _decode_to_mono(
    container: av.container.InputContainer,
    stream: av.AudioStream,
    max_samples: int,
) -> npt.NDArray[np.float32]:
    """音声ストリームをデコードし、16kHzモノラルにリサンプルする.

    メタデータに長さがない音声でも上限を大きく超えて処理しないよう、
    上限を超えた時点でデコードを打ち切る(呼び出し元で AudioTooLongError にする)。
    """
    resampler = av.AudioResampler(
        format="flt", layout="mono", rate=TARGET_SAMPLE_RATE_HZ
    )
    chunks: list[npt.NDArray[np.float32]] = []
    total = 0
    for frame in container.decode(stream):
        for resampled in resampler.resample(frame):
            chunk = resampled.to_ndarray().reshape(-1).astype(np.float32, copy=False)
            chunks.append(chunk)
            total += len(chunk)
        if total > max_samples:
            break
    else:
        for resampled in resampler.resample(None):
            chunks.append(
                resampled.to_ndarray().reshape(-1).astype(np.float32, copy=False)
            )
    if not chunks:
        return np.zeros(0, dtype=np.float32)
    return np.concatenate(chunks)
