"""Probe the disposable Compose deployment before and after a restart.

Run via stdin inside the container with write-marker, then verify-marker.
The marker table belongs only to this disposable CI database.
"""

from html.parser import HTMLParser
import json
import os
from pathlib import Path
import sqlite3
import sys
from urllib.error import HTTPError
from urllib.request import urlopen


class Scripts(HTMLParser):
    def __init__(self):
        super().__init__()
        self.sources = []

    def handle_starttag(self, tag, attrs):
        if tag == "script":
            source = dict(attrs).get("src", "")
            if source.startswith("/static/assets/") and source.endswith(".js"):
                self.sources.append(source)


def get(path, expected_status=200, content_type="application/json"):
    try:
        response = urlopen(f"http://127.0.0.1:8000{path}", timeout=10)
    except HTTPError as error:
        response = error
    with response:
        if response.status != expected_status:
            raise RuntimeError(f"{path}: expected {expected_status}, got {response.status}")
        if content_type not in response.headers.get("Content-Type", ""):
            raise RuntimeError(f"{path}: unexpected content type")
        return response.read()


mode = sys.argv[1]
if mode not in {"write-marker", "verify-marker"}:
    raise ValueError("Use write-marker or verify-marker.")
if os.getuid() != 10001:
    raise RuntimeError("The container must run as uid 10001.")
if os.environ.get("DJANGO_DEBUG") != "false":
    raise RuntimeError("The container must run with DEBUG=false.")

if json.loads(get("/api/health/")) != {"data": {"status": "ok"}}:
    raise RuntimeError("Unexpected health response.")
html = get("/smoke/deep-link", content_type="text/html").decode()
if '<div id="root">' not in html:
    raise RuntimeError("The deep link did not return the SPA HTML.")
scripts = Scripts()
scripts.feed(html)
if not scripts.sources:
    raise RuntimeError("The SPA does not reference a built /static/assets/*.js file.")
for source in scripts.sources:
    get(source, content_type="javascript")
error = json.loads(get("/api/smoke-not-found/", expected_status=404))
if error.get("error", {}).get("code") != "not_found":
    raise RuntimeError("Unknown API paths must return a JSON not_found error.")

database = Path(os.environ["SQLITE_PATH"])
if not database.is_file():
    raise RuntimeError("The migrated SQLite database is missing.")
with sqlite3.connect(database) as connection:
    if not connection.execute("SELECT COUNT(*) FROM django_migrations").fetchone()[0]:
        raise RuntimeError("The database has no migrations.")
    if mode == "write-marker":
        connection.execute("CREATE TABLE ci_deployment_smoke (marker TEXT NOT NULL)")
        connection.execute("INSERT INTO ci_deployment_smoke VALUES ('survives-restart')")
    elif connection.execute("SELECT marker FROM ci_deployment_smoke").fetchall() != [
        ("survives-restart",)
    ]:
        raise RuntimeError("The database marker did not survive the restart.")
print(f"Docker probes passed: uid, health, deep link, static JavaScript, JSON 404, {mode}.")
