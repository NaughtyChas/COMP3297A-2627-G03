"""Replay an API example against the test database.

After arranging the demo world and the scenario's optional setup, call
``assert_scenario(self, "leave-applications.create.json", "quota_exceeded")``.
Each call uses a fresh CSRF-enforcing session and returns the HTTP response.
Pass ``actors={"alice": user}`` for fixtures with different account identities.
IDs are compared unless their exact data paths are explicitly listed in
``ignore_values``, for example ``{"data.id"}`` for an unreproducible sequence.
Only runtime token and event timestamp values are ignored automatically.
"""

import json
from datetime import datetime
from pathlib import Path
from urllib.parse import urlencode

from django.conf import settings
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

ACTOR_EMAILS = {
    "kevin": "kevin.lau@example.com",
    "alice": "alice.chan@example.com",
    "brian": "brian.wong@example.com",
    "chloe": "chloe.lee@example.com",
    "daniel": "daniel.ho@example.com",
}


def load_contract(filename):
    """Load a JSON example from the repository's shared contract directory."""
    directory = (Path(settings.BASE_DIR).parent / "Agents" / "contract").resolve()
    path = (directory / filename).resolve()
    if path.parent != directory or path.suffix != ".json":
        raise ValueError("Use a JSON filename directly inside Agents/contract.")
    return json.loads(path.read_text(encoding="utf-8"))


def _assert_data(test, actual, expected, ignored, path="data"):
    test.assertIs(type(actual), type(expected), path)
    if isinstance(expected, dict):
        test.assertEqual(set(actual), set(expected), path)
        for key, value in expected.items():
            _assert_data(test, actual[key], value, ignored, f"{path}.{key}")
    elif isinstance(expected, list):
        test.assertEqual(len(actual), len(expected), path)
        for index, value in enumerate(expected):
            _assert_data(test, actual[index], value, ignored, f"{path}[{index}]")
    elif path in ignored:
        return
    elif path.rsplit(".", 1)[-1] in {"created_at", "updated_at"}:
        test.assertIsNotNone(datetime.fromisoformat(actual).tzinfo, path)
    elif path.rsplit(".", 1)[-1] == "csrf_token":
        test.assertRegex(actual, r"^[a-zA-Z0-9]{64}$", path)
    else:
        test.assertEqual(actual, expected, path)


def assert_scenario(test, filename, name, *, actors=None, ignore_values=()):
    """Send one scenario; the caller owns fixtures, fault injection and cleanup."""
    endpoint = load_contract(filename)
    scenario = endpoint["scenarios"][name]
    client = APIClient(enforce_csrf_checks=True)
    actor = scenario.get("as", "anonymous")
    if actor != "anonymous":
        user = (
            actors[actor]
            if actors is not None
            else get_user_model().objects.get(email__iexact=ACTOR_EMAILS[actor])
        )
        client.force_login(user)

    effects = scenario.get("cookie_effects", {})
    other_session = None
    target = effects.get(
        "invalidate_sessions_for", effects.get("invalidate_other_sessions_for")
    )
    if target is not None:
        other_session = APIClient(enforce_csrf_checks=True)
        other_session.force_login(get_user_model().objects.get(pk=target))

    headers = {"Accept": "application/json"}
    method = endpoint["method"].upper()
    if method not in {"GET", "HEAD", "OPTIONS"}:
        token_response = client.get("/api/csrf/")
        test.assertEqual(token_response.status_code, 200, "CSRF setup")
        headers["X-CSRFToken"] = token_response.json()["data"]["csrf_token"]
    for key, value in scenario.get("request_headers", {}).items():
        if value is None:
            headers.pop(key, None)
        else:
            headers[key] = value

    url = "/api" + endpoint["path"].format(**scenario.get("params", {}))
    if scenario.get("query"):
        url += "?" + urlencode(scenario["query"], doseq=True)
    body = json.dumps(scenario["request"]) if "request" in scenario else ""
    if "request" in scenario:
        headers.setdefault("Content-Type", "application/json")
    before = {key: cookie.value for key, cookie in client.cookies.items()}
    response = client.generic(method, url, data=body, headers=headers)

    expected = scenario["response"]
    test.assertEqual(response.status_code, expected["status"], response.content)
    if expected["status"] == 204:
        test.assertEqual(response.content, b"")
    else:
        actual = response.json()
        expected_body = expected["body"]
        test.assertEqual(set(actual), set(expected_body))
        if "error" in expected_body:
            error = actual["error"]
            test.assertEqual(set(error), {"code", "message", "fields"})
            test.assertEqual(error["code"], expected_body["error"]["code"])
            test.assertIsInstance(error["message"], str)
            test.assertIsInstance(error["fields"], dict)
            test.assertEqual(
                set(error["fields"]), set(expected_body["error"]["fields"])
            )
            for messages in error["fields"].values():
                test.assertIsInstance(messages, list)
                for message in messages:
                    test.assertIsInstance(message, str)
        else:
            _assert_data(test, actual["data"], expected_body["data"], ignore_values)
    for key, value in expected.get("headers", {}).items():
        test.assertEqual(response.get(key), value, key)

    for key in effects.get("set", []) + effects.get("rotate", []):
        test.assertIn(key, response.cookies)
        test.assertTrue(response.cookies[key].value, key)
    for key in effects.get("rotate", []):
        test.assertIn(key, before)
        test.assertNotEqual(response.cookies[key].value, before[key], key)
    for key in effects.get("expire", []):
        test.assertIn(key, response.cookies)
        test.assertEqual(response.cookies[key].value, "", key)
        test.assertEqual(str(response.cookies[key]["max-age"]), "0", key)
    if other_session is not None:
        test.assertEqual(other_session.get("/api/auth/me/").status_code, 403)
    if effects.get("retain_current_session"):
        test.assertEqual(client.get("/api/auth/me/").status_code, 200)
    return response
