# 音響分析API(Issue #11)。Cloud Run で動作するステートレスなAPI(データベースなし)。
# デプロイ手順: docs/operations/deploy-cloud-run.md

# Stage 1: builder — 依存パッケージをインストール
FROM python:3.12-slim AS builder

WORKDIR /app

COPY requirements.txt .

# 本番用パッケージのみインストール (開発・テストツールは requirements-dev.txt に分離済み)
# PyAV の wheel は FFmpeg を同梱しているため、apt で ffmpeg を入れる必要はない
RUN pip install --no-cache-dir --prefix=/install -r requirements.txt


# Stage 2: runtime — 軽量な実行イメージ
FROM python:3.12-slim AS runtime

WORKDIR /app

# 非 root ユーザーを作成して実行する
RUN groupadd --system appgroup && useradd --system --gid appgroup appuser

# ビルドステージの依存パッケージをコピー
COPY --from=builder /install /usr/local

# アプリケーションコードをコピー
COPY main.py .
COPY src ./src

# 所有権を appuser に変更
RUN chown -R appuser:appgroup /app

USER appuser

# librosa が使う numba のキャッシュを書き込み可能な場所に置く
# (Cloud Run の /tmp はメモリ上のファイルシステム)
ENV NUMBA_CACHE_DIR=/tmp/numba-cache \
    PYTHONUNBUFFERED=1 \
    PORT=8080
EXPOSE 8080

# 解析はCPUバウンドのため、1 vCPU のインスタンスではワーカー1つで動かす
# (同時実行数は Cloud Run の --concurrency で制御する)
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT} --workers 1"]
