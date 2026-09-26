import pytest

from src.errors import AudioTooLongError, AudioTooShortError, UnsupportedAudioError
from src.services import audio_decoder
from src.services.audio_decoder import TARGET_SAMPLE_RATE_HZ, decode_audio
from tests.conftest import encode_m4a, encode_wav, sine

LIMITS = {"max_duration_seconds": 120.0, "min_duration_seconds": 0.1}


class TestDecodeAudio:
    def test_converts_stereo_44k_wav_to_16k_mono(self) -> None:
        # Given: 44.1kHz・ステレオ・1秒のWAV
        data = encode_wav(sine(440, 1.0, 44_100), 44_100, channels=2)

        # When: デコードする
        result = decode_audio(data, **LIMITS)

        # Then: 16kHzモノラル・約1秒になる
        assert result.sample_rate_hz == TARGET_SAMPLE_RATE_HZ
        assert result.samples.ndim == 1
        assert abs(len(result.samples) - TARGET_SAMPLE_RATE_HZ) <= 160
        assert abs(result.duration_ms - 1000) <= 10

    def test_decodes_aac_m4a(self) -> None:
        # Given: expo-audio の録音と同じ AAC/M4A(44.1kHz、2秒)
        data = encode_m4a(sine(440, 2.0, 44_100), 44_100)

        # When: デコードする
        result = decode_audio(data, **LIMITS)

        # Then: 約2秒の音声としてデコードできる(AACの先頭パディング分の誤差を許容)
        assert abs(result.duration_ms - 2000) <= 100
        assert float(abs(result.samples).max()) > 0.1

    def test_raises_unsupported_for_non_audio_bytes(self) -> None:
        # Given: 音声ではないバイト列
        data = b"this is not an audio file" * 100

        # When / Then
        with pytest.raises(UnsupportedAudioError):
            decode_audio(data, **LIMITS)

    def test_raises_too_long_from_metadata_before_decoding(self) -> None:
        # Given: 上限(2秒)より長い3秒のWAV
        data = encode_wav(sine(440, 3.0), 16_000)

        # When / Then
        with pytest.raises(AudioTooLongError):
            decode_audio(data, max_duration_seconds=2.0, min_duration_seconds=0.1)

    def test_raises_too_long_when_metadata_is_missing(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        # Given: メタデータから長さが分からない(デコード中に上限超過を検出する)
        monkeypatch.setattr(
            audio_decoder, "_declared_duration_seconds", lambda *_: None
        )
        data = encode_wav(sine(440, 3.0), 16_000)

        # When / Then
        with pytest.raises(AudioTooLongError):
            decode_audio(data, max_duration_seconds=2.0, min_duration_seconds=0.1)

    def test_raises_too_short(self) -> None:
        # Given: 下限(0.1秒)より短い0.05秒のWAV
        data = encode_wav(sine(440, 0.05), 16_000)

        # When / Then
        with pytest.raises(AudioTooShortError):
            decode_audio(data, **LIMITS)

    def test_raises_too_short_for_empty_wav(self) -> None:
        # Given: サンプルが0個のWAV
        data = encode_wav(sine(440, 0.0), 16_000)

        # When / Then
        with pytest.raises((AudioTooShortError, UnsupportedAudioError)):
            decode_audio(data, **LIMITS)
