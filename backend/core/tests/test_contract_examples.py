"""Exercise every implemented endpoint example against an independent demo world."""

from datetime import datetime, timezone
from pathlib import Path
from unittest import expectedFailure
from unittest.mock import patch

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import IntegrityError, OperationalError
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from accounts.throttles import LoginRateThrottle
from core.testing.contract import assert_scenario, load_contract
from leave.demo import create_demo_leave, create_extra_demo_leave

User = get_user_model()
PASSWORD = "Cedar!River9-Lantern"
BUSINESS_TIME = datetime(2026, 11, 2, 2, tzinfo=timezone.utc)

# Add (file, scenario) pairs here only for a documented contract mismatch.
EXPECTED_FAILURES = set()


@override_settings(PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
class ContractExampleTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        accounts = load_contract("accounts.list.json")["scenarios"]["all_accounts"]
        users = {}
        for account in sorted(
            accounts["response"]["body"]["data"]["items"], key=lambda item: item["id"]
        ):
            users[account["id"]] = User.objects.create_user(password=PASSWORD, **account)
        cls.users = users
        create_demo_leave(users, keep_ids=True)

    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.enterContext(
            patch("django.utils.timezone.now", return_value=BUSINESS_TIME)
        )
        self.enterContext(patch.object(LoginRateThrottle, "timer", return_value=1000.0))
        self.enterContext(patch.object(LoginRateThrottle, "rate", "10/min"))

    def arrange_scenario(self, scenario):
        setup = scenario.get("setup", {})
        unknown = set(setup) - {
            "inactive_account",
            "prior_login_attempts_from_same_ip",
            "fault",
            "created_account",
            "extra_leave",
        }
        if unknown:
            self.fail(f"No fixture for setup keys: {sorted(unknown)}")
        if "inactive_account" in setup:
            user = User.objects.get(pk=setup["inactive_account"])
            user.is_active = False
            user.save()
        if "created_account" in setup:
            User.objects.create_user(password=PASSWORD, **setup["created_account"])
        if "extra_leave" in setup:
            create_extra_demo_leave(self.users, setup["extra_leave"], keep_ids=True)
        if "prior_login_attempts_from_same_ip" in setup:
            client = APIClient(enforce_csrf_checks=True)
            token = client.get("/api/csrf/").json()["data"]["csrf_token"]
            for _ in range(setup["prior_login_attempts_from_same_ip"]):
                response = client.post(
                    "/api/auth/login/",
                    {"email": "nobody@example.com", "password": "incorrect"},
                    format="json",
                    HTTP_X_CSRFTOKEN=token,
                )
                self.assertEqual(response.status_code, 401, "Prior login attempt setup")
        fault = setup.get("fault")
        if fault == "account_table_probe_fails":
            self.enterContext(
                patch.object(
                    User.objects,
                    "exists",
                    side_effect=OperationalError("missing table"),
                )
            )
        elif fault == "account_save_integrity_race":
            original_save = User.save

            def fail_account_write(user, *args, **kwargs):
                # Session sign-in updates last_login before the API write.
                if kwargs.get("update_fields") == ["last_login"]:
                    return original_save(user, *args, **kwargs)
                raise IntegrityError("Simulated concurrent account constraint")

            self.enterContext(
                patch.object(
                    User, "save", autospec=True, side_effect=fail_account_write
                )
            )
        elif fault is not None:
            self.fail(f"No fault injection for {fault}")


def _scenario_test(filename, name):
    def test(self):
        self.arrange_scenario(load_contract(filename)["scenarios"][name])
        assert_scenario(self, filename, name)

    test.__doc__ = f"{filename}: {name}"
    return test


# Separate test methods give each scenario a database rollback and let a
# documented mismatch become an expected failure without hiding other examples.
for _path in sorted(
    (Path(settings.BASE_DIR).parent / "Agents" / "contract").glob("*.json")
):
    _endpoint = load_contract(_path.name)
    # common.errors.json uses "*" as a catalogue of shared errors, not a request.
    if _endpoint["status"] != "implemented" or _endpoint["method"] == "*":
        continue
    for _name, _scenario in _endpoint["scenarios"].items():
        # A planned scenario describes agreed target behaviour; its ticket turns
        # it on by deleting the scenario's "status" once the backend matches it.
        if _scenario.get("status") == "planned":
            continue
        _method = _scenario_test(_path.name, _name)
        if (_path.name, _name) in EXPECTED_FAILURES:
            _method = expectedFailure(_method)
        setattr(
            ContractExampleTests,
            f"test_{_path.stem.replace('.', '_')}_{_name}",
            _method,
        )
