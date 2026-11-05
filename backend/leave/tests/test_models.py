from datetime import date

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError, connection, transaction
from django.test import TestCase

from leave.models import LeaveApplication

User = get_user_model()

PROFILE = dict(
    name="Test Staff",
    birthday=date(1990, 1, 2),
    staff_id="S001",
    department="Ops",
    year_joined=2020,
)


def make_staff(email="staff@company.com", **overrides):
    return User.objects.create_user(email, "Correct-Horse-Battery-9", **{**PROFILE, **overrides})


def make_application(applicant, **overrides):
    defaults = dict(
        applicant=applicant,
        type=LeaveApplication.Type.ANNUAL,
        start_date=date(2027, 3, 10),
        end_date=date(2027, 3, 12),
        reason="",
    )
    return LeaveApplication.objects.create(**{**defaults, **overrides})


class LeaveApplicationModelTests(TestCase):
    def test_days_is_the_inclusive_calendar_count(self):
        application = make_application(
            make_staff(), start_date=date(2027, 3, 10), end_date=date(2027, 3, 10)
        )
        self.assertEqual(application.days, 1)

        application = make_application(
            make_staff("other@company.com"),
            start_date=date(2027, 3, 10),
            end_date=date(2027, 3, 12),
        )
        self.assertEqual(application.days, 3)

    def test_end_before_start_is_rejected(self):
        with self.assertRaises(ValidationError):
            make_application(
                make_staff(), start_date=date(2027, 3, 12), end_date=date(2027, 3, 10)
            )

    def test_defaults_to_pending_with_no_comment(self):
        application = make_application(make_staff())
        self.assertEqual(application.status, LeaveApplication.Status.PENDING)
        self.assertEqual(application.approval_comment, "")

    def test_db_constraint_blocks_end_before_start_even_without_full_clean(self):
        application = make_application(make_staff())
        with self.assertRaises(IntegrityError), transaction.atomic():
            LeaveApplication.objects.filter(pk=application.pk).update(
                start_date=date(2027, 3, 20), end_date=date(2027, 3, 1)
            )

    def test_db_constraint_blocks_non_positive_days(self):
        application = make_application(make_staff())
        with self.assertRaises(IntegrityError), transaction.atomic():
            with connection.cursor() as cursor:
                cursor.execute(
                    "UPDATE leave_leaveapplication SET days=0 WHERE id=%s",
                    [application.pk],
                )

    def test_str_includes_identifying_fields(self):
        application = make_application(make_staff())
        text = str(application)
        self.assertIn("ANNUAL", text)
        self.assertIn("PENDING", text)
