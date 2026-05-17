# Stage 1: builder — 依存パッケージをインストール
FROM python:3.12-slim AS builder

WORKDIR /app

COPY requirements.txt .

# 本番用パッケージのみインストール (開発・テストツールは requirements-dev.txt に分離済み)
RUN pip install --no-cache-dir --prefix=/install -r requirements.txt


# Stage 2: runtime — 軽量な実行イメージ
FROM python:3.12-slim AS runtime

WORKDIR /app

# 非 root ユーザーを作成して実行する
RUN groupadd --system appgroup && useradd --system --gid appgroup appuser

# ビルドステージの依存パッケージをコピー
COPY --from=builder /install /usr/local

# アプリケーションコードをコピー
COPY . .

# 所有権を appuser に変更
RUN chown -R appuser:appgroup /app

USER appuser

# Cloud Run は起動時に PORT 環境変数をセットする (デフォルト: 8080)
ENV PORT=8080
EXPOSE 8080

# Alembic でスキーマを最新化してからアプリを起動する
# Cloud SQL (PostgreSQL) / SQLite どちらも DATABASE_URL 環境変数で切り替え可能
CMD ["sh", "-c", "alembic upgrade head && uvicorn main:app --host 0.0.0.0 --port ${PORT}"]
