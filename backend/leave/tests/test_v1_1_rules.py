from datetime import date
from types import SimpleNamespace

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import SimpleTestCase, TestCase

from accounts.models import User
from accounts.tests.test_auth_api import make_user
from leave import rules
from leave.eligibility import can_cancel, can_edit
from leave.models import LeaveApplication
from leave.output_serializers import LeaveSerializer
from leave.serializers import LeaveApplicationSerializer

TODAY = date(2026, 11, 2)  # a Monday
ANNUAL, SICK, SPECIAL = "ANNUAL", "SICK", "SPECIAL"
PENDING, APPROVED, AUTO = "PENDING", "APPROVED", "AUTO_APPROVED"
REJECTED, CANCELLED = "REJECTED", "CANCELLED"


def put(user, leave_type, start, end, status=PENDING):
    """Store a record directly. Stored rows are not run through the submission rules."""
    return LeaveApplication.objects.create(
        applicant=user, type=leave_type, start_date=start, end_date=end, status=status
    )


class RuleTestCase(TestCase):
    def setUp(self):
        self.user = make_user("staff@company.com")

    def validate(self, leave_type, start, end, reason="", **extra):
        return rules.validate_application(
            applicant=self.user,
            leave_type=leave_type,
            start_date=start,
            end_date=end,
            reason=reason,
            today=TODAY,
            **extra,
        )

    def assertRefused(self, field, *args, **kwargs):
        with self.assertRaises(ValidationError) as caught:
            self.validate(*args, **kwargs)
        self.assertIn(field, caught.exception.message_dict)


class SpecialLeaveTests(RuleTestCase):
    def test_a_valid_request_returns_the_inclusive_day_count(self):
        future = date(2026, 12, 1)
        self.assertEqual(self.validate(SPECIAL, future, future, "Birthday"), 1)
        self.assertEqual(self.validate(SPECIAL, future, date(2026, 12, 3), "Marriage"), 3)

    def test_a_reason_is_required_for_every_request(self):
        future = date(2026, 12, 1)
        for reason in ("", "   ", None):
            with self.subTest(reason=reason):
                self.assertRefused("reason", SPECIAL, future, future, reason)

    def test_the_end_date_may_be_at_most_seven_days_back(self):
        seven_ago, eight_ago = date(2026, 10, 26), date(2026, 10, 25)
        self.assertEqual(self.validate(SPECIAL, seven_ago, seven_ago, "Birthday"), 1)
        self.assertRefused("end_date", SPECIAL, eight_ago, eight_ago, "Birthday")

    def test_the_start_may_be_older_if_the_end_is_recent(self):
        days = self.validate(SPECIAL, date(2026, 10, 10), date(2026, 10, 27), "Maternity")
        self.assertEqual(days, 18)

    def test_today_and_future_dates_are_allowed(self):
        self.assertEqual(self.validate(SPECIAL, TODAY, TODAY, "Birthday"), 1)
        far = date(2026, 12, 20)
        self.assertEqual(self.validate(SPECIAL, far, far, "Birthday"), 1)

    def test_reversed_and_cross_year_periods_are_refused(self):
        self.assertRefused("end_date", SPECIAL, date(2026, 12, 5), date(2026, 12, 4), "x")
        self.assertRefused("end_date", SPECIAL, date(2026, 12, 30), date(2027, 1, 2), "x")

    def test_special_leave_is_never_charged_to_either_quota(self):
        put(self.user, ANNUAL, date(2026, 1, 5), date(2026, 1, 16), APPROVED)  # 12 days
        put(self.user, SICK, date(2026, 2, 2), date(2026, 2, 15), APPROVED)  # 14 days
        self.assertEqual(rules.remaining_quota(self.user, ANNUAL, 2026), 0)
        self.assertEqual(rules.remaining_quota(self.user, SICK, 2026), 0)
        # Zero quota left, yet a long Special request is accepted.
        self.assertEqual(self.validate(SPECIAL, date(2026, 12, 1), date(2026, 12, 9), "Maternity"), 9)
        put(self.user, SPECIAL, date(2026, 12, 1), date(2026, 12, 9), APPROVED)
        self.assertEqual(rules.remaining_quota(self.user, ANNUAL, 2026), 0)
        self.assertEqual(rules.remaining_quota(self.user, SICK, 2026), 0)

    def test_asking_for_a_special_quota_is_an_error(self):
        with self.assertRaises(ValueError):
            rules.remaining_quota(self.user, SPECIAL, 2026)
        with self.assertRaises(ValueError):
            rules.quota_for(self.user, SPECIAL)

    def test_special_records_do_not_reduce_annual_or_sick_balances(self):
        put(self.user, SPECIAL, date(2026, 12, 1), date(2026, 12, 3), APPROVED)
        self.assertEqual(rules.reserved_days(self.user, ANNUAL, 2026), 0)
        self.assertEqual(rules.reserved_days(self.user, SICK, 2026), 0)


class ActiveStateTests(RuleTestCase):
    def test_every_active_state_of_every_type_blocks_an_overlapping_request(self):
        for existing_type in (ANNUAL, SICK, SPECIAL):
            for status in (PENDING, APPROVED, AUTO):
                if existing_type == SICK and status == AUTO:
                    continue  # Sick leave is never auto-approved
                with self.subTest(existing=existing_type, status=status):
                    record = put(self.user, existing_type, date(2026, 11, 10), date(2026, 11, 11), status)
                    self.assertRefused("non_field_errors", ANNUAL, date(2026, 11, 11), date(2026, 11, 12))
                    self.assertRefused("non_field_errors", SPECIAL, date(2026, 11, 10), date(2026, 11, 10), "x")
                    record.delete()

    def test_rejected_and_cancelled_leave_block_nothing(self):
        for status in (REJECTED, CANCELLED):
            with self.subTest(status=status):
                record = put(self.user, ANNUAL, date(2026, 11, 10), date(2026, 11, 11), status)
                self.assertEqual(self.validate(ANNUAL, date(2026, 11, 10), date(2026, 11, 11)), 2)
                record.delete()

    def test_an_edit_may_overlap_its_own_row(self):
        record = put(self.user, ANNUAL, date(2026, 11, 10), date(2026, 11, 11), PENDING)
        days = self.validate(ANNUAL, date(2026, 11, 10), date(2026, 11, 12), exclude_pk=record.pk)
        self.assertEqual(days, 3)

    def test_an_automatic_annual_approval_reserves_its_days(self):
        put(self.user, ANNUAL, date(2026, 11, 3), date(2026, 11, 4), AUTO)
        self.assertEqual(rules.reserved_days(self.user, ANNUAL, 2026), 2)
        self.assertEqual(rules.remaining_quota(self.user, ANNUAL, 2026), 10)

    def test_the_quota_is_exact(self):
        put(self.user, ANNUAL, date(2026, 12, 1), date(2026, 12, 10), AUTO)  # 10 days
        self.assertEqual(self.validate(ANNUAL, date(2026, 11, 10), date(2026, 11, 11)), 2)
        self.assertRefused("non_field_errors", ANNUAL, date(2026, 11, 10), date(2026, 11, 12))


class UnchangedRuleTests(RuleTestCase):
    def test_annual_needs_one_day_of_notice(self):
        self.assertRefused("start_date", ANNUAL, TODAY, TODAY)
        self.assertEqual(self.validate(ANNUAL, date(2026, 11, 3), date(2026, 11, 3)), 1)

    def test_sick_may_end_seven_days_back_but_not_eight(self):
        reason = "Recovery from illness."
        self.assertEqual(
            self.validate(SICK, date(2026, 10, 20), date(2026, 10, 26), reason), 7
        )
        self.assertRefused(
            "end_date", SICK, date(2026, 10, 25), date(2026, 10, 25), reason
        )

    def test_long_leave_needs_a_reason_but_four_days_do_not(self):
        self.assertEqual(self.validate(ANNUAL, date(2026, 12, 1), date(2026, 12, 4)), 4)
        self.assertRefused("reason", ANNUAL, date(2026, 12, 1), date(2026, 12, 5))

    def test_unsupported_types_are_refused(self):
        for bad in ("VACATION", "annual", "", None):
            with self.subTest(type=bad):
                self.assertRefused("type", bad, date(2026, 12, 1), date(2026, 12, 1), "x")


class ModelTests(TestCase):
    def setUp(self):
        self.user = make_user("staff@company.com")

    def test_the_new_values_fit_and_survive_a_round_trip(self):
        special = put(self.user, SPECIAL, date(2026, 12, 1), date(2026, 12, 1), PENDING)
        auto = put(self.user, ANNUAL, date(2026, 12, 8), date(2026, 12, 9), AUTO)
        self.assertEqual(LeaveApplication.objects.get(pk=special.pk).type, "SPECIAL")
        self.assertEqual(LeaveApplication.objects.get(pk=auto.pk).status, "AUTO_APPROVED")

    def test_unsupported_values_are_refused(self):
        for field, value in (("type", "VACATION"), ("status", "DONE")):
            with self.subTest(**{field: value}):
                leave = LeaveApplication(
                    applicant=self.user,
                    type="ANNUAL",
                    start_date=date(2026, 12, 1),
                    end_date=date(2026, 12, 1),
                    status="PENDING",
                )
                setattr(leave, field, value)
                with self.assertRaises(ValidationError):
                    leave.save()

    def test_sick_leave_can_never_be_auto_approved(self):
        with self.assertRaises(ValidationError):
            put(self.user, SICK, date(2026, 12, 1), date(2026, 12, 1), AUTO)
        # And the database refuses it even when the model checks are skipped.
        with self.assertRaises(IntegrityError), transaction.atomic():
            LeaveApplication.objects.bulk_create(
                [
                    LeaveApplication(
                        applicant=self.user,
                        type="SICK",
                        start_date=date(2026, 12, 1),
                        end_date=date(2026, 12, 1),
                        days=1,
                        status="AUTO_APPROVED",
                    )
                ]
            )


class EligibilityTests(SimpleTestCase):
    owner = SimpleNamespace(pk=2, role="STAFF")
    colleague = SimpleNamespace(pk=3, role="STAFF")
    approver = SimpleNamespace(pk=1, role="APPROVER")

    def leave(self, status, start=date(2026, 11, 10)):
        return SimpleNamespace(applicant_id=2, status=status, start_date=start)

    def test_only_the_owner_of_pending_leave_can_edit(self):
        self.assertTrue(can_edit(self.leave(PENDING), self.owner))
        for status in (APPROVED, AUTO, REJECTED, CANCELLED):
            self.assertFalse(can_edit(self.leave(status), self.owner))
        self.assertFalse(can_edit(self.leave(PENDING), self.approver))

    def test_the_owner_cancels_approved_and_auto_approved_leave_before_it_starts(self):
        for status in (APPROVED, AUTO):
            with self.subTest(status=status):
                self.assertTrue(can_cancel(self.leave(status, date(2026, 11, 3)), self.owner, TODAY))
                self.assertFalse(can_cancel(self.leave(status, TODAY), self.owner, TODAY))
                self.assertFalse(can_cancel(self.leave(status, date(2026, 10, 1)), self.owner, TODAY))

    def test_pending_leave_is_cancellable_at_any_date_by_its_owner_only(self):
        past = self.leave(PENDING, date(2026, 10, 1))
        self.assertTrue(can_cancel(past, self.owner, TODAY))
        self.assertFalse(can_cancel(past, self.colleague, TODAY))
        self.assertFalse(can_cancel(past, self.approver, TODAY))

    def test_the_approver_may_cancel_only_future_auto_approved_leave_of_others(self):
        future = date(2026, 11, 10)
        self.assertTrue(can_cancel(self.leave(AUTO, future), self.approver, TODAY))
        self.assertFalse(can_cancel(self.leave(AUTO, TODAY), self.approver, TODAY))
        for status in (PENDING, APPROVED, REJECTED, CANCELLED):
            with self.subTest(status=status):
                self.assertFalse(can_cancel(self.leave(status, future), self.approver, TODAY))

    def test_a_colleague_never_cancels_someone_elses_leave(self):
        for status in (PENDING, APPROVED, AUTO, REJECTED, CANCELLED):
            self.assertFalse(can_cancel(self.leave(status), self.colleague, TODAY))

    def test_rejected_and_cancelled_leave_is_final_for_the_owner(self):
        for status in (REJECTED, CANCELLED):
            self.assertFalse(can_cancel(self.leave(status, date(2026, 12, 1)), self.owner, TODAY))


class OutputMatchesEligibilityTests(TestCase):
    """Read and write serializers must share the eligibility primitives."""

    def test_read_and_write_serializer_flags_match_for_every_state_and_viewer(self):
        owner = make_user("owner@company.com")
        colleague = make_user("colleague@company.com")
        approver = make_user("boss@company.com", role=User.Role.APPROVER)
        for status in LeaveApplication.Status.values:
            for start in (date(2026, 10, 20), TODAY, date(2026, 11, 10)):
                leave = put(owner, ANNUAL, start, start, status)
                for viewer in (owner, colleague, approver):
                    with self.subTest(status=status, start=start, viewer=viewer.email):
                        request = SimpleNamespace(user=viewer)
                        data = LeaveSerializer(
                            leave, context={"request": request, "today": TODAY}
                        ).data
                        write_data = LeaveApplicationSerializer(
                            leave, context={"request": request, "today": TODAY}
                        ).data
                        self.assertEqual(data["can_edit"], can_edit(leave, viewer))
                        self.assertEqual(data["can_cancel"], can_cancel(leave, viewer, TODAY))
                        self.assertEqual(write_data["can_edit"], data["can_edit"])
                        self.assertEqual(write_data["can_cancel"], data["can_cancel"])
                leave.delete()