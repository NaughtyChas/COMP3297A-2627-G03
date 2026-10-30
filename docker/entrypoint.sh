#!/bin/sh
set -eu

cd /app/backend
.venv/bin/python manage.py migrate --noinput
.venv/bin/python manage.py seed_approver
exec .venv/bin/waitress-serve --listen=0.0.0.0:8000 config.wsgi:application
