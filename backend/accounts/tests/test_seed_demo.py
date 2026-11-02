"""Verify local demo provisioning without touching existing identities."""

from datetime import date
from io import StringIO

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, override_settings

from core.testing.contract import load_contract

User = get_user_model()
PASSWORD = "Cedar!River9-Lantern"


@override_settings(
    DEBUG=True, PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"]
)
class SeedDemoCommandTests(TestCase):
    def run_command(self):
        output = StringIO()
        call_command("seed_demo", stdout=output)
        return output.getvalue()

    def test_creates_demo_world_with_usable_passwords(self):
        output = self.run_command()
        expected = load_contract("accounts.list.json")["scenarios"]["all_accounts"][
            "response"
        ]["body"]["data"]["items"]
        self.assertEqual(User.objects.count(), 4)
        for account in expected:
            user = User.objects.get(email=account["email"])
            for field, value in account.items():
                if field == "id":
                    continue  # Local databases need not share the contract's IDs.
                actual = getattr(user, field)
                self.assertEqual(
                    actual.isoformat() if isinstance(actual, date) else actual, value
                )
            self.assertTrue(user.check_password(PASSWORD))
            self.assertNotEqual(user.password, PASSWORD)
            self.assertIn(user.email, output)
        self.assertIn(PASSWORD, output)

    def test_second_run_changes_nothing(self):
        self.run_command()
        before = list(User.objects.order_by("pk").values())
        output = self.run_command()
        self.assertEqual(list(User.objects.order_by("pk").values()), before)
        self.assertEqual(output.count("Already exists; left untouched"), 4)
        self.assertNotIn("Created:", output)

    def test_existing_approver_is_untouched(self):
        approver = User.objects.create_user(
            "existing@example.com",
            "Existing!Secret9",
            name="Existing Approver",
            birthday=date(1980, 5, 6),
            staff_id="A999",
            department="HR",
            year_joined=2010,
            role=User.Role.APPROVER,
        )
        before = User.objects.filter(pk=approver.pk).values().get()
        output = self.run_command()
        self.assertEqual(User.objects.filter(pk=approver.pk).values().get(), before)
        self.assertEqual(User.objects.filter(role=User.Role.APPROVER).count(), 1)
        self.assertFalse(User.objects.filter(email="kevin.lau@example.com").exists())
        self.assertEqual(User.objects.filter(role=User.Role.STAFF).count(), 3)
        self.assertIn("Already exists; left untouched: Existing Approver", output)

    def test_existing_staff_profile_and_password_are_untouched(self):
        self.run_command()
        alice = User.objects.get(email="alice.chan@example.com")
        alice.department = "Research"
        alice.set_password("Changed!Secret9")
        alice.save()
        before = User.objects.filter(pk=alice.pk).values().get()
        self.run_command()
        self.assertEqual(User.objects.filter(pk=alice.pk).values().get(), before)

    @override_settings(DEBUG=False)
    def test_refuses_non_debug_database(self):
        with self.assertRaisesMessage(CommandError, "DEBUG must be True"):
            self.run_command()
        self.assertFalse(User.objects.exists())
