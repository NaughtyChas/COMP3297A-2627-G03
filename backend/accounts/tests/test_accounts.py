from datetime import date
from io import StringIO
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import IntegrityError, transaction
from django.test import TestCase

User = get_user_model()

STRONG = "Correct-Horse-Battery-9"

PROFILE = dict(
    name="Test Person",
    birthday=date(1990, 1, 2),
    staff_id="S001",
    department="Ops",
    year_joined=2020,
)

SEED_ENV = {
    "APPROVER_EMAIL": "Boss@Company.com",
    "APPROVER_PASSWORD": STRONG,
    "APPROVER_NAME": "The Boss",
    "APPROVER_BIRTHDAY": "1980-05-06",
    "APPROVER_STAFF_ID": "A001",
    "APPROVER_DEPARTMENT": "HR",
    "APPROVER_YEAR_JOINED": "2010",
}


def make_staff(email="staff@company.com", **overrides):
    return User.objects.create_user(email, STRONG, **{**PROFILE, **overrides})


class AccountModelTests(TestCase):
    def test_defaults_and_hashed_password(self):
        user = make_staff()
        self.assertEqual(user.role, User.Role.STAFF)
        self.assertEqual((user.annual_leave_quota, user.sick_leave_quota), (12, 14))
        self.assertNotEqual(user.password, STRONG)
        self.assertTrue(user.check_password(STRONG))

    def test_email_is_normalized_and_case_insensitively_unique(self):
        user = make_staff("Mixed@Company.com")
        self.assertEqual(user.email, "mixed@company.com")
        with self.assertRaises((ValidationError, IntegrityError)):
            make_staff("MIXED@company.com")

    def test_all_profile_fields_required(self):
        for field in PROFILE:
            with self.subTest(field=field):
                data = {k: v for k, v in PROFILE.items() if k != field}
                with self.assertRaises((ValidationError, IntegrityError)):
                    User.objects.create_user("x@company.com", STRONG, **data)

    def test_second_approver_rejected(self):
        make_staff("a@company.com", role=User.Role.APPROVER)
        with self.assertRaises(ValidationError):
            make_staff("b@company.com", role=User.Role.APPROVER)

    def test_db_constraint_blocks_second_approver_even_without_save(self):
        make_staff("a@company.com", role=User.Role.APPROVER)
        other = make_staff("b@company.com")
        with self.assertRaises(IntegrityError), transaction.atomic():
            User.objects.filter(pk=other.pk).update(role=User.Role.APPROVER)

    def test_editing_email_keeps_identity(self):
        user = make_staff()
        pk = user.pk
        user.email = "new@company.com"
        user.save()
        self.assertEqual(User.objects.get(email="new@company.com").pk, pk)

    def test_full_name(self):
        self.assertEqual(make_staff().get_full_name(), "Test Person")

    def test_ensure_approver_ignores_role_in_profile_fields(self):
        user, created = User.objects.ensure_approver(
            "a@company.com", STRONG, **{**PROFILE, "role": User.Role.STAFF}
        )
        self.assertTrue(created)
        self.assertEqual(user.role, User.Role.APPROVER)


class SeedApproverCommandTests(TestCase):
    def run_command(self, env=SEED_ENV):
        out = StringIO()
        with mock.patch.dict("os.environ", env, clear=True):
            call_command("seed_approver", stdout=out)
        return out.getvalue()

    def test_creates_approver(self):
        self.run_command()
        approver = User.objects.get(role=User.Role.APPROVER)
        self.assertEqual(approver.email, "boss@company.com")
        self.assertTrue(approver.check_password(STRONG))

    def test_repeatable_without_duplicating(self):
        self.run_command()
        self.run_command()
        self.assertEqual(User.objects.filter(role=User.Role.APPROVER).count(), 1)

    def test_later_startup_needs_no_env_vars(self):
        self.run_command()
        self.run_command(env={})
        self.assertEqual(User.objects.count(), 1)

    def test_does_not_seed_when_approver_exists_with_different_email(self):
        make_staff("other@company.com", role=User.Role.APPROVER)
        self.run_command()
        self.assertEqual(User.objects.count(), 1)

    def test_fails_loudly_when_env_missing(self):
        with self.assertRaises(CommandError):
            self.run_command(env={})

    def test_rejects_weak_password(self):
        with self.assertRaises(CommandError):
            self.run_command(env={**SEED_ENV, "APPROVER_PASSWORD": "12345678"})
        self.assertFalse(User.objects.exists())

    def test_rejects_bad_birthday(self):
        with self.assertRaises(CommandError):
            self.run_command(env={**SEED_ENV, "APPROVER_BIRTHDAY": "06/05/1980"})

    def test_rejects_non_iso_birthday_forms(self):
                for value in ("19800506", "1980-W19-2", "1980-5-6"):
                    with self.subTest(value=value), self.assertRaises(CommandError):
                        self.run_command(env={**SEED_ENV, "APPROVER_BIRTHDAY": value}) 