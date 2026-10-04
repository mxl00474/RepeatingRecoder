"""解析API(`POST /api/v1/analysis`)のレスポンスJSONからスペクトログラムをPNG画像にする.

デプロイ後の動作確認用の開発ツール。APIの処理とは独立しており、本番イメージには含めない
(`Dockerfile` は `src/` と `main.py` のみをコピーする)。レスポンスの形式は
docs/design/functional-design.md「API設計」を参照。

使い方(詳細・画像の見方は backend/scripts/README.md):
    pip install numpy matplotlib
    python3 scripts/view_spectrogram.py /tmp/result.json -o spectrogram.png

gzip 圧縮のまま保存したレスポンス(curl に `--compressed` を付けずに
`Accept-Encoding: gzip` で受け取ったもの)もそのまま読み込める。
"""

import argparse
import base64
import gzip
import json
from pathlib import Path
from typing import Any

import matplotlib

matplotlib.use("Agg")  # 画面のない環境でもファイルに保存できるようにする
import matplotlib.pyplot as plt
import numpy as np

GZIP_MAGIC = b"\x1f\x8b"
Y_TICK_COUNT = 6


def load_response(path: Path) -> dict[str, Any]:
    """レスポンスJSONを読み込む(gzip 圧縮されていれば展開する)."""
    raw = path.read_bytes()
    if raw.startswith(GZIP_MAGIC):
        raw = gzip.decompress(raw)
    data: dict[str, Any] = json.loads(raw)
    if "error" in data:
        raise SystemExit(f"APIがエラーを返しています: {data['error']}")
    return data


def decode_spectrogram(spectrogram: dict[str, Any]) -> np.ndarray:
    """`uint8-base64` のデータを dB 値の2次元配列(行0が最高周波数)に変換する."""
    rows = int(spectrogram["freqBins"])
    cols = int(spectrogram["timeFrames"])
    levels = np.frombuffer(base64.b64decode(spectrogram["data"]), dtype=np.uint8)
    db_floor = float(spectrogram["dbFloor"])
    # 0 = dbFloor、255 = 0dB(音声内の最大値基準)
    return levels.reshape(rows, cols).astype(np.float32) / 255.0 * -db_floor + db_floor


def row_frequencies(spectrogram: dict[str, Any], positions: np.ndarray) -> np.ndarray:
    """下端からの行位置(0 = 最低周波数)に対応する中心周波数(Hz)を返す."""
    rows = int(spectrogram["freqBins"])
    low = float(spectrogram["minFrequencyHz"])
    high = float(spectrogram["maxFrequencyHz"])
    ratio = positions / (rows - 1)
    if spectrogram["frequencyScale"] == "log":
        return np.asarray(low * (high / low) ** ratio)
    return np.asarray(high * ratio)


def render(response: dict[str, Any], output: Path) -> None:
    """スペクトログラムを描画してPNGに保存する."""
    spectrogram = response["spectrogram"]
    db = decode_spectrogram(spectrogram)
    rows, cols = db.shape
    seconds = cols * float(spectrogram["frameDurationMs"]) / 1000

    width = max(8.0, min(seconds * 2, 40.0))  # 長い音声ほど横長にする(上限あり)
    fig, ax = plt.subplots(figsize=(width, 4))
    # 行0が最高周波数なので、そのまま上から描画する
    ax.imshow(
        db,
        aspect="auto",
        origin="upper",
        cmap="magma",
        extent=(0, seconds, 0, rows),
    )
    ticks = np.linspace(0, rows - 1, Y_TICK_COUNT)
    ax.set_yticks(
        ticks + 0.5, [f"{hz:.0f}" for hz in row_frequencies(spectrogram, ticks)]
    )
    ax.set_xlabel("time (s)")
    ax.set_ylabel("frequency (Hz)")
    ax.set_title(
        f"{response['durationMs']} ms, {cols} frames x {rows} bins "
        f"({spectrogram['frequencyScale']})"
    )
    fig.tight_layout()
    fig.savefig(output, dpi=120)
    plt.close(fig)


def main() -> None:
    """コマンドライン引数を解釈して画像を出力する."""
    parser = argparse.ArgumentParser(
        description="解析APIのレスポンスJSONからスペクトログラムをPNG画像にする"
    )
    parser.add_argument("input", type=Path, help="レスポンスJSON(gzip のままでも可)")
    parser.add_argument(
        "-o",
        "--output",
        type=Path,
        default=Path("spectrogram.png"),
        help="出力するPNGのパス(既定: spectrogram.png)",
    )
    args = parser.parse_args()

    render(load_response(args.input), args.output)
    print(f"saved: {args.output}")


if __name__ == "__main__":
    main()
