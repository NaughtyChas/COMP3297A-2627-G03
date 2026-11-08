from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.test import TestCase

from leave import rules
from leave.models import LeaveApplication

User = get_user_model()

TODAY = date(2027, 6, 15)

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
        start_date=TODAY + timedelta(days=10),
        end_date=TODAY + timedelta(days=12),
        reason="",
    )
    return LeaveApplication.objects.create(**{**defaults, **overrides})


class CountDaysTests(TestCase):
    def test_same_day_counts_as_one(self):
        self.assertEqual(rules.count_days(TODAY, TODAY), 1)

    def test_inclusive_range(self):
        self.assertEqual(rules.count_days(TODAY, TODAY + timedelta(days=4)), 5)


class ValidateApplicationDateOrderTests(TestCase):
    def test_end_before_start_is_rejected(self):
        applicant = make_staff()
        with self.assertRaises(ValidationError):
            rules.validate_application(
                applicant=applicant,
                leave_type=LeaveApplication.Type.ANNUAL,
                start_date=TODAY + timedelta(days=5),
                end_date=TODAY + timedelta(days=1),
                reason="",
                today=TODAY,
            )

    def test_cross_calendar_year_is_rejected(self):
        applicant = make_staff()
        with self.assertRaises(ValidationError):
            rules.validate_application(
                applicant=applicant,
                leave_type=LeaveApplication.Type.ANNUAL,
                start_date=date(2027, 12, 30),
                end_date=date(2028, 1, 3),
                reason="",
                today=date(2027, 12, 1),
            )


class AnnualAdvanceNoticeTests(TestCase):
    def test_starting_today_is_rejected(self):
        applicant = make_staff()
        with self.assertRaises(ValidationError):
            rules.validate_application(
                applicant=applicant,
                leave_type=LeaveApplication.Type.ANNUAL,
                start_date=TODAY,
                end_date=TODAY,
                reason="",
                today=TODAY,
            )

    def test_starting_tomorrow_is_allowed(self):
        applicant = make_staff()
        days = rules.validate_application(
            applicant=applicant,
            leave_type=LeaveApplication.Type.ANNUAL,
            start_date=TODAY + timedelta(days=1),
            end_date=TODAY + timedelta(days=1),
            reason="",
            today=TODAY,
        )
        self.assertEqual(days, 1)


class SickBackdatingTests(TestCase):
    def test_end_date_exactly_seven_days_ago_is_allowed(self):
        applicant = make_staff()
        days = rules.validate_application(
            applicant=applicant,
            leave_type=LeaveApplication.Type.SICK,
            start_date=TODAY - timedelta(days=9),
            end_date=TODAY - timedelta(days=7),
            reason="",
            today=TODAY,
        )
        self.assertEqual(days, 3)

    def test_end_date_eight_days_ago_is_rejected(self):
        applicant = make_staff()
        with self.assertRaises(ValidationError):
            rules.validate_application(
                applicant=applicant,
                leave_type=LeaveApplication.Type.SICK,
                start_date=TODAY - timedelta(days=10),
                end_date=TODAY - timedelta(days=8),
                reason="",
                today=TODAY,
            )

    def test_future_sick_leave_is_allowed(self):
        applicant = make_staff()
        days = rules.validate_application(
            applicant=applicant,
            leave_type=LeaveApplication.Type.SICK,
            start_date=TODAY + timedelta(days=30),
            end_date=TODAY + timedelta(days=31),
            reason="",
            today=TODAY,
        )
        self.assertEqual(days, 2)

    def test_sick_leave_starting_today_is_allowed_unlike_annual(self):
        applicant = make_staff()
        days = rules.validate_application(
            applicant=applicant,
            leave_type=LeaveApplication.Type.SICK,
            start_date=TODAY,
            end_date=TODAY,
            reason="",
            today=TODAY,
        )
        self.assertEqual(days, 1)


class ReasonThresholdTests(TestCase):
    def test_four_days_does_not_require_a_reason(self):
        applicant = make_staff()
        days = rules.validate_application(
            applicant=applicant,
            leave_type=LeaveApplication.Type.ANNUAL,
            start_date=TODAY + timedelta(days=1),
            end_date=TODAY + timedelta(days=4),
            reason="",
            today=TODAY,
        )
        self.assertEqual(days, 4)

    def test_five_days_requires_a_non_empty_reason(self):
        applicant = make_staff()
        with self.assertRaises(ValidationError):
            rules.validate_application(
                applicant=applicant,
                leave_type=LeaveApplication.Type.ANNUAL,
                start_date=TODAY + timedelta(days=1),
                end_date=TODAY + timedelta(days=5),
                reason="   ",
                today=TODAY,
            )

    def test_five_days_with_reason_is_allowed(self):
        applicant = make_staff()
        days = rules.validate_application(
            applicant=applicant,
            leave_type=LeaveApplication.Type.ANNUAL,
            start_date=TODAY + timedelta(days=1),
            end_date=TODAY + timedelta(days=5),
            reason="Family trip",
            today=TODAY,
        )
        self.assertEqual(days, 5)


class OverlapTests(TestCase):
    def test_overlapping_pending_application_is_rejected(self):
        applicant = make_staff()
        make_application(
            applicant,
            start_date=TODAY + timedelta(days=10),
            end_date=TODAY + timedelta(days=12),
        )
        with self.assertRaises(ValidationError):
            rules.validate_application(
                applicant=applicant,
                leave_type=LeaveApplication.Type.SICK,
                start_date=TODAY + timedelta(days=12),
                end_date=TODAY + timedelta(days=14),
                reason="",
                today=TODAY,
            )

    def test_rejected_application_does_not_block_the_same_period(self):
        applicant = make_staff()
        make_application(
            applicant,
            start_date=TODAY + timedelta(days=10),
            end_date=TODAY + timedelta(days=12),
            status=LeaveApplication.Status.REJECTED,
        )
        days = rules.validate_application(
            applicant=applicant,
            leave_type=LeaveApplication.Type.ANNUAL,
            start_date=TODAY + timedelta(days=10),
            end_date=TODAY + timedelta(days=12),
            reason="",
            today=TODAY,
        )
        self.assertEqual(days, 3)

    def test_exclude_pk_lets_an_application_not_overlap_itself(self):
        applicant = make_staff()
        application = make_application(
            applicant,
            start_date=TODAY + timedelta(days=10),
            end_date=TODAY + timedelta(days=12),
        )
        days = rules.validate_application(
            applicant=applicant,
            leave_type=LeaveApplication.Type.ANNUAL,
            start_date=TODAY + timedelta(days=10),
            end_date=TODAY + timedelta(days=13),
            reason="",
            exclude_pk=application.pk,
            today=TODAY,
        )
        self.assertEqual(days, 4)


class QuotaTests(TestCase):
    def test_application_exceeding_remaining_annual_balance_is_rejected(self):
        applicant = make_staff()
        make_application(
            applicant,
            type=LeaveApplication.Type.ANNUAL,
            start_date=TODAY + timedelta(days=1),
            end_date=TODAY + timedelta(days=10),
        )
        self.assertEqual(rules.remaining_quota(applicant, LeaveApplication.Type.ANNUAL, TODAY.year), 2)
        with self.assertRaises(ValidationError):
            rules.validate_application(
                applicant=applicant,
                leave_type=LeaveApplication.Type.ANNUAL,
                start_date=TODAY + timedelta(days=20),
                end_date=TODAY + timedelta(days=22),
                reason="",
                today=TODAY,
            )

    def test_exclude_pk_frees_up_the_application_s_own_reservation(self):
        applicant = make_staff()
        application = make_application(
            applicant,
            type=LeaveApplication.Type.ANNUAL,
            start_date=TODAY + timedelta(days=1),
            end_date=TODAY + timedelta(days=10),
        )
        self.assertEqual(
            rules.remaining_quota(
                applicant, LeaveApplication.Type.ANNUAL, TODAY.year, exclude_pk=application.pk
            ),
            12,
        )

    def test_next_year_has_separate_quota(self):
        applicant = make_staff()
        make_application(
            applicant,
            type=LeaveApplication.Type.ANNUAL,
            start_date=TODAY + timedelta(days=1),
            end_date=TODAY + timedelta(days=10),
        )
        next_jan = date(TODAY.year + 1, 1, 10)
        days = rules.validate_application(
            applicant=applicant,
            leave_type=LeaveApplication.Type.ANNUAL,
            start_date=next_jan,
            end_date=next_jan + timedelta(days=9),
            reason="New year trip",
            today=TODAY,
        )
        self.assertEqual(days, 10)

    def test_annual_and_sick_quotas_are_independent(self):
        applicant = make_staff()
        make_application(
            applicant,
            type=LeaveApplication.Type.ANNUAL,
            start_date=TODAY + timedelta(days=1),
            end_date=TODAY + timedelta(days=12),
        )
        days = rules.validate_application(
            applicant=applicant,
            leave_type=LeaveApplication.Type.SICK,
            start_date=TODAY - timedelta(days=5),
            end_date=TODAY - timedelta(days=1),
            reason="Recovering from surgery",
            today=TODAY,
        )
        self.assertEqual(days, 5)
