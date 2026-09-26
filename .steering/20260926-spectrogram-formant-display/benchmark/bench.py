"""Issue #11 feasibility benchmark: STFT spectrogram + Burg formant tracking.

Generates a speech-like synthetic signal (glottal pulse train with varying F0
filtered through time-varying formant resonators, with pauses and noise
bursts), encodes it to AAC/M4A (same codec as expo-audio recordings), then
times each server-side stage for several durations.
"""

import base64
import io
import json
import sys
import time
import zlib

import av
import librosa
import numpy as np
import parselmouth
from scipy.signal import lfilter

SR_IN = 44100
SR = 16000


def resonator(x, f, bw, sr):
    r = np.exp(-np.pi * bw / sr)
    theta = 2 * np.pi * f / sr
    return lfilter([1 - r], [1, -2 * r * np.cos(theta), r * r], x)


def synth(duration_s, sr=SR_IN, seed=0):
    rng = np.random.default_rng(seed)
    n = int(duration_s * sr)
    t = np.arange(n) / sr
    f0 = 120 + 30 * np.sin(2 * np.pi * 0.7 * t)
    phase = np.cumsum(f0 / sr)
    src = (np.diff(np.floor(phase), prepend=0) > 0).astype(float)
    src += 0.02 * rng.standard_normal(n)
    out = np.zeros(n)
    seg = int(0.08 * sr)  # 80 ms vowel segments
    vowels = [(730, 1090, 2440), (270, 2290, 3010), (300, 870, 2240),
              (530, 1840, 2480), (660, 1720, 2410), (490, 1350, 1690)]
    for i, s in enumerate(range(0, n, seg)):
        e = min(s + seg, n)
        f1, f2, f3 = vowels[i % len(vowels)]
        y = src[s:e]
        y = resonator(y, f1, 80, sr) + resonator(y, f2, 100, sr) + 0.5 * resonator(y, f3, 150, sr)
        if i % 9 == 8:
            y = 0.3 * rng.standard_normal(e - s)  # fricative-like burst
        if i % 23 == 22:
            y = y * 0.0  # pause
        out[s:e] = y
    out /= np.max(np.abs(out)) + 1e-9
    return (0.8 * out).astype(np.float32)


def encode_m4a(y, sr=SR_IN):
    buf = io.BytesIO()
    with av.open(buf, mode="w", format="mp4") as c:
        st = c.add_stream("aac", rate=sr)
        st.layout = "mono"
        frame_size = 1024
        pts = 0
        for i in range(0, len(y), frame_size):
            chunk = y[i:i + frame_size]
            fr = av.AudioFrame.from_ndarray(chunk.reshape(1, -1), format="flt", layout="mono")
            fr.sample_rate = sr
            fr.pts = pts
            pts += len(chunk)
            for p in st.encode(fr):
                c.mux(p)
        for p in st.encode(None):
            c.mux(p)
    return buf.getvalue()


def decode_m4a(data, target_sr=SR):
    with av.open(io.BytesIO(data)) as c:
        res = av.AudioResampler(format="flt", layout="mono", rate=target_sr)
        chunks = []
        for fr in c.decode(audio=0):
            for r in res.resample(fr):
                chunks.append(r.to_ndarray().reshape(-1))
        for r in res.resample(None):
            chunks.append(r.to_ndarray().reshape(-1))
    return np.concatenate(chunks)


def spectrogram(y, sr=SR, max_hz=5000, n_freq_bins=128, max_frames=1000):
    D = np.abs(librosa.stft(y, n_fft=512, hop_length=160, win_length=400))
    freqs = librosa.fft_frequencies(sr=sr, n_fft=512)
    D = D[freqs <= max_hz]
    db = librosa.amplitude_to_db(D, ref=np.max, top_db=80.0)
    # frequency: resample to fixed bins; time: max-pool down to display width
    idx = np.linspace(0, db.shape[0] - 1, n_freq_bins).round().astype(int)
    db = db[idx]
    n_frames = db.shape[1]
    if n_frames > max_frames:
        bucket = int(np.ceil(n_frames / max_frames))
        pad = bucket * max_frames - n_frames
        db = np.pad(db, ((0, 0), (0, pad)), constant_values=-80.0)
        db = db.reshape(n_freq_bins, max_frames, bucket).max(axis=2)
    q = np.clip((db + 80.0) / 80.0 * 255.0, 0, 255).astype(np.uint8)
    return q


def formants(y, sr=SR):
    snd = parselmouth.Sound(y.astype(np.float64), sampling_frequency=sr)
    fm = snd.to_formant_burg(time_step=0.01, max_number_of_formants=5,
                             maximum_formant=5500, window_length=0.025)
    ts = np.array([fm.get_time_from_frame_number(i + 1) for i in range(fm.get_number_of_frames())])
    tracks = {k: [fm.get_value_at_time(k, t) for t in ts] for k in (1, 2, 3)}
    # voicing mask via intensity (formants in silence are meaningless)
    inten = snd.to_intensity(time_step=0.01)
    return ts, tracks, inten


def run(duration):
    y44 = synth(duration)
    m4a = encode_m4a(y44)
    r = {"duration_s": duration, "m4a_kb": round(len(m4a) / 1024, 1)}
    t0 = time.perf_counter(); y = decode_m4a(m4a); r["decode_s"] = time.perf_counter() - t0
    t0 = time.perf_counter(); q = spectrogram(y); r["stft_s"] = time.perf_counter() - t0
    t0 = time.perf_counter(); ts, tracks, _ = formants(y); r["formant_s"] = time.perf_counter() - t0
    t0 = time.perf_counter()
    payload = {
        "spectrogram": {"shape": list(q.shape), "data": base64.b64encode(q.tobytes()).decode()},
        "formants": {"times": [round(float(t), 3) for t in ts],
                     "f1": [None if np.isnan(v) else round(v) for v in tracks[1]],
                     "f2": [None if np.isnan(v) else round(v) for v in tracks[2]],
                     "f3": [None if np.isnan(v) else round(v) for v in tracks[3]]},
    }
    body = json.dumps(payload).encode()
    r["serialize_s"] = time.perf_counter() - t0
    r["json_kb"] = round(len(body) / 1024, 1)
    r["json_gzip_kb"] = round(len(zlib.compress(body, 6)) / 1024, 1)
    r["total_s"] = r["decode_s"] + r["stft_s"] + r["formant_s"] + r["serialize_s"]
    for k in list(r):
        if k.endswith("_s") and k != "duration_s":
            r[k] = round(r[k], 3)
    return r


if __name__ == "__main__":
    # warm-up (import/JIT/FFT plan caches), mirrors a warm Cloud Run instance
    run(2)
    durations = [float(a) for a in sys.argv[1:]] or [3, 10, 30, 60]
    for d in durations:
        best = min((run(d) for _ in range(3)), key=lambda x: x["total_s"])
        print(json.dumps(best, ensure_ascii=False))
