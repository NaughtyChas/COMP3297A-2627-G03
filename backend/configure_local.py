"""Create private local-development settings without overwriting existing values."""

from pathlib import Path
import secrets

destination = Path(__file__).resolve().parent / ".env"
if destination.exists():
    print("backend/.env already exists; no changes made.")
else:
    with destination.open("x", encoding="utf-8") as stream:
        stream.write(
            f"DJANGO_SECRET_KEY={secrets.token_urlsafe(48)}\n"
            "DJANGO_DEBUG=true\n"
            "DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1\n"
            "DJANGO_CSRF_TRUSTED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173\n"
        )
    print("Created backend/.env for local development. Keep this file private.")
