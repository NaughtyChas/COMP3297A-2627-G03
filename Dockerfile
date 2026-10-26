FROM node:24.6.0-bookworm-slim AS frontend
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.13.14-slim-bookworm AS runtime
COPY --from=ghcr.io/astral-sh/uv:0.12.1 /uv /uvx /usr/local/bin/
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never \
    PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    DJANGO_DEBUG=false SQLITE_PATH=/data/leaveflow.sqlite3
WORKDIR /app/backend
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --locked --no-dev
COPY backend/ ./
COPY --from=frontend /build/frontend/dist /app/frontend/dist
# collectstatic needs settings, but neither a deployment secret nor a database.
# The placeholder exists only for this build command, never in the image ENV.
RUN DJANGO_SECRET_KEY=build-only-placeholder SQLITE_PATH=/tmp/build.sqlite3 \
    DJANGO_ALLOWED_HOSTS=localhost DJANGO_CSRF_TRUSTED_ORIGINS=http://localhost:8000 \
    .venv/bin/python manage.py collectstatic --noinput \
    && useradd --create-home --uid 10001 app \
    && mkdir /data && chown app:app /data
COPY docker/entrypoint.sh /app/entrypoint.sh
# Windows checkouts can contain CRLF even though the container runs POSIX sh.
RUN sed -i 's/\r$//' /app/entrypoint.sh && chmod 755 /app/entrypoint.sh
USER app
EXPOSE 8000
ENTRYPOINT ["/app/entrypoint.sh"]
