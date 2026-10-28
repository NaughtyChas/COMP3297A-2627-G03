#!/bin/sh
set -eu

cd /app/backend
.venv/bin/python manage.py migrate --noinput
exec .venv/bin/waitress-serve --listen=0.0.0.0:8000 config.wsgi:application
