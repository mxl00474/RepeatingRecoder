"""表示用スペクトログラムの生成.

アルゴリズムは docs/design/functional-design.md
「アルゴリズム設計: スペクトログラム生成(バックエンド)」を参照。
"""

import math
from dataclasses import dataclass
from typing import Literal

import librosa
import numpy as np
import numpy.typing as npt

from src.errors import InvalidParameterError

FrequencyScale = Literal["log", "linear"]

PRE_EMPHASIS_COEFFICIENT = 0.97
STFT_N_FFT = 512
STFT_WINDOW_LENGTH_SAMPLES = 400  # 25ms @16kHz
STFT_HOP_LENGTH_SAMPLES = 160  # 10ms @16kHz
FREQ_BINS = 128
DB_FLOOR = -80.0
LOG_SCALE_MIN_FREQUENCY_HZ = 100.0
MIN_MAX_FREQUENCY_HZ = 1_000
MAX_MAX_FREQUENCY_HZ = 8_000
DEFAULT_MAX_FREQUENCY_HZ: dict[FrequencyScale, int] = {"log": 8_000, "linear": 5_000}
MIN_TIME_FRAMES = 100
MAX_TIME_FRAMES = 2_000
_SILENCE_THRESHOLD = 1e-8
_AMPLITUDE_MIN = 1e-10


@dataclass(frozen=True)
class Spectrogram:
    """表示用に量子化したスペクトログラム.

    Attributes:
        values: (FREQ_BINS, time_frames) の uint8 行列。行0が最高周波数、
            0 = DB_FLOOR、255 = 0dB(音声内の最大値基準)。
        frequency_scale: 周波数軸の種類。
        min_frequency_hz: 最下行の中心周波数。
        max_frequency_hz: 最上行の中心周波数。
        frame_duration_ms: 1列あたりの時間(ミリ秒)。
    """

    values: npt.NDArray[np.uint8]
    frequency_scale: FrequencyScale
    min_frequency_hz: float
    max_frequency_hz: float
    frame_duration_ms: float

    @property
    def time_frames(self) -> int:
        """列数."""
        return int(self.values.shape[1])

    @property
    def freq_bins(self) -> int:
        """行数."""
        return int(self.values.shape[0])


def compute_spectrogram(
    samples: npt.NDArray[np.float32],
    sample_rate_hz: int,
    *,
    frequency_scale: FrequencyScale = "log",
    max_frequency_hz: int | None = None,
    max_time_frames: int | None = None,
) -> Spectrogram:
    """波形から表示用スペクトログラムを生成する.

    Args:
        samples: モノラルの波形(float32)。
        sample_rate_hz: サンプリング周波数。
        frequency_scale: 周波数軸。`log` は 100Hz〜上限を対数間隔、
            `linear` は 0Hz〜上限を等間隔で128行にまとめる。
        max_frequency_hz: 上限周波数。None の場合は軸の種類ごとの既定値。
        max_time_frames: None の場合は時間方向を間引かない(10ms間隔)。
            指定した場合は列数がこの値以下になるよう最大値で間引く。

    Returns:
        表示用スペクトログラム。

    Raises:
        InvalidParameterError: パラメーターが範囲外。
    """
    max_hz = (
        DEFAULT_MAX_FREQUENCY_HZ[frequency_scale]
        if max_frequency_hz is None
        else max_frequency_hz
    )
    _validate(sample_rate_hz, max_hz, max_time_frames)

    magnitude = _stft_magnitude(samples)
    min_hz = LOG_SCALE_MIN_FREQUENCY_HZ if frequency_scale == "log" else 0.0
    rows = _aggregate_frequency_rows(
        magnitude, sample_rate_hz, frequency_scale, min_hz, float(max_hz)
    )
    db = _to_db(rows)

    frame_duration_ms = STFT_HOP_LENGTH_SAMPLES * 1000 / sample_rate_hz
    if max_time_frames is not None and db.shape[1] > max_time_frames:
        bucket = math.ceil(db.shape[1] / max_time_frames)
        db = _max_pool_time(db, bucket)
        frame_duration_ms *= bucket

    return Spectrogram(
        values=_quantize(db)[::-1].copy(),  # 行0 = 最高周波数(画像の上端)
        frequency_scale=frequency_scale,
        min_frequency_hz=min_hz,
        max_frequency_hz=float(max_hz),
        frame_duration_ms=frame_duration_ms,
    )


def _validate(
    sample_rate_hz: int, max_frequency_hz: int, max_time_frames: int | None
) -> None:
    if not MIN_MAX_FREQUENCY_HZ <= max_frequency_hz <= MAX_MAX_FREQUENCY_HZ:
        raise InvalidParameterError(
            f"maxFrequencyHz must be between {MIN_MAX_FREQUENCY_HZ} "
            f"and {MAX_MAX_FREQUENCY_HZ}."
        )
    if max_frequency_hz > sample_rate_hz / 2:
        raise InvalidParameterError("maxFrequencyHz exceeds the Nyquist frequency.")
    if max_time_frames is not None and not (
        MIN_TIME_FRAMES <= max_time_frames <= MAX_TIME_FRAMES
    ):
        raise InvalidParameterError(
            f"maxTimeFrames must be between {MIN_TIME_FRAMES} and {MAX_TIME_FRAMES}."
        )


def _stft_magnitude(samples: npt.NDArray[np.float32]) -> npt.NDArray[np.float32]:
    """プリエンファシス後のSTFT振幅 (n_fft/2+1, frames)."""
    emphasized = np.append(
        samples[:1], samples[1:] - PRE_EMPHASIS_COEFFICIENT * samples[:-1]
    ).astype(np.float32)
    stft = librosa.stft(
        emphasized,
        n_fft=STFT_N_FFT,
        hop_length=STFT_HOP_LENGTH_SAMPLES,
        win_length=STFT_WINDOW_LENGTH_SAMPLES,
        window="hann",
    )
    return np.abs(stft).astype(np.float32)


def _row_center_frequencies(
    frequency_scale: FrequencyScale, min_hz: float, max_hz: float
) -> npt.NDArray[np.float64]:
    """各行の中心周波数(低い順)."""
    if frequency_scale == "log":
        return np.geomspace(min_hz, max_hz, FREQ_BINS)
    return np.linspace(min_hz, max_hz, FREQ_BINS)


def _aggregate_frequency_rows(
    magnitude: npt.NDArray[np.float32],
    sample_rate_hz: int,
    frequency_scale: FrequencyScale,
    min_hz: float,
    max_hz: float,
) -> npt.NDArray[np.float32]:
    """FFTビンを128行(低い順)にまとめる.

    1行の帯域に複数のFFTビンが含まれる場合はその最大値(細い帯域の
    エネルギーが平均化で消えないようにする)、含まれない場合(対数軸の
    低域など、行の間隔がFFTビンの間隔より狭い場合)は中心周波数での
    線形補間値を使う。
    """
    bin_hz = sample_rate_hz / STFT_N_FFT
    last_bin = magnitude.shape[0] - 1
    centers = _row_center_frequencies(frequency_scale, min_hz, max_hz)

    # 行の帯域の境界: 隣り合う中心周波数の中点(対数軸は幾何平均)
    if frequency_scale == "log":
        mids = np.sqrt(centers[:-1] * centers[1:])
    else:
        mids = (centers[:-1] + centers[1:]) / 2
    lower = np.concatenate(([centers[0]], mids))
    upper = np.concatenate((mids, [centers[-1]]))
    start = np.clip(np.ceil(lower / bin_hz).astype(int), 0, last_bin)
    stop = np.clip(np.floor(upper / bin_hz).astype(int), 0, last_bin)

    # 線形補間
    position = np.clip(centers / bin_hz, 0, last_bin)
    low_index = np.floor(position).astype(int)
    high_index = np.minimum(low_index + 1, last_bin)
    weight = (position - low_index)[:, np.newaxis].astype(np.float32)
    rows = magnitude[low_index] * (1 - weight) + magnitude[high_index] * weight

    for row, (first, last) in enumerate(zip(start, stop, strict=True)):
        if first <= last:
            rows[row] = magnitude[first : last + 1].max(axis=0)
    aggregated: npt.NDArray[np.float32] = rows.astype(np.float32)
    return aggregated


def _to_db(rows: npt.NDArray[np.float32]) -> npt.NDArray[np.float32]:
    """最大値基準のdB(DB_FLOOR〜0)。無音の場合は全要素 DB_FLOOR."""
    reference = float(rows.max()) if rows.size else 0.0
    if reference < _SILENCE_THRESHOLD:
        return np.full(rows.shape, DB_FLOOR, dtype=np.float32)
    db = 20 * np.log10(np.maximum(rows, _AMPLITUDE_MIN) / reference)
    clipped: npt.NDArray[np.float32] = np.maximum(db, DB_FLOOR).astype(np.float32)
    return clipped


def _max_pool_time(db: npt.NDArray[np.float32], bucket: int) -> npt.NDArray[np.float32]:
    """時間方向を bucket 列ごとの最大値で間引く."""
    rows, frames = db.shape
    pooled_frames = math.ceil(frames / bucket)
    padded = np.full((rows, pooled_frames * bucket), DB_FLOOR, dtype=np.float32)
    padded[:, :frames] = db
    return padded.reshape(rows, pooled_frames, bucket).max(axis=2)


def _quantize(db: npt.NDArray[np.float32]) -> npt.NDArray[np.uint8]:
    """[DB_FLOOR, 0]dB を [0, 255] に線形量子化する."""
    scaled = (db - DB_FLOOR) / -DB_FLOOR * 255
    return np.clip(np.round(scaled), 0, 255).astype(np.uint8)
