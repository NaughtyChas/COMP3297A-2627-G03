"""Verify local demo provisioning without touching existing identities."""

from datetime import date, datetime
from io import StringIO

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, override_settings

from accounts.management.commands.seed_demo import DEMO_ACCOUNTS
from core.testing.contract import load_contract
from leave.demo import V11_EXTRA_LEAVE_RECORDS
from leave.models import LeaveApplication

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

    def test_creates_the_contract_leave_records(self):
        output = self.run_command()
        accounts = load_contract("accounts.list.json")["scenarios"]["all_accounts"]
        emails = {
            account["id"]: account["email"]
            for account in accounts["response"]["body"]["data"]["items"]
        }
        scenarios = load_contract("leave-applications.list.json")["scenarios"]
        expected = [
            record
            for name in ("alice_history", "brian_history", "chloe_history", "kevin_history")
            for record in scenarios[name]["response"]["body"]["data"]["items"]
        ]
        self.assertEqual(sorted(record["id"] for record in expected), list(range(101, 114)))
        self.assertEqual(LeaveApplication.objects.count(), 20)
        for record in expected:
            leave = LeaveApplication.objects.get(
                applicant__email=emails[record["applicant"]],
                start_date=record["start_date"],
                status=record["status"],
            )
            for field in ("type", "end_date", "days", "reason", "approval_comment"):
                actual = getattr(leave, field)
                self.assertEqual(
                    actual.isoformat() if isinstance(actual, date) else actual,
                    record[field],
                )
            for field in ("created_at", "updated_at"):
                self.assertEqual(
                    getattr(leave, field), datetime.fromisoformat(record[field])
                )
        self.assertIn("Created 20 demo leave records for 4 accounts.", output)

    def test_creates_the_supplementary_v11_records(self):
        self.run_command()
        emails = {
            index: account["email"] for index, account in enumerate(DEMO_ACCOUNTS, start=1)
        }
        self.assertEqual([record["id"] for record in V11_EXTRA_LEAVE_RECORDS], list(range(201, 208)))
        for record in V11_EXTRA_LEAVE_RECORDS:
            leave = LeaveApplication.objects.get(
                applicant__email=emails[record["applicant"]],
                type=record["type"],
                start_date=record["start_date"],
            )
            for field in ("end_date", "status", "reason", "approval_comment", "created_at"):
                self.assertEqual(getattr(leave, field), record[field])
        statuses = set(LeaveApplication.objects.values_list("status", flat=True))
        self.assertEqual(statuses, set(LeaveApplication.Status.values))
        types = set(LeaveApplication.objects.values_list("type", flat=True))
        self.assertEqual(types, set(LeaveApplication.Type.values))

    def test_second_run_adds_no_leave(self):
        self.run_command()
        before = list(LeaveApplication.objects.order_by("pk").values())
        output = self.run_command()
        self.assertEqual(list(LeaveApplication.objects.order_by("pk").values()), before)
        self.assertIn("Created 0 demo leave records for 0 accounts.", output)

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
        self.assertFalse(approver.leave_applications.exists())
        self.assertEqual(LeaveApplication.objects.count(), 19)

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
