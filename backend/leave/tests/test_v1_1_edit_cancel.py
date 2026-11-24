"""v1.1 editing and cancellation lifecycle (#72).

Covers:
- Pending edits across Annual/Sick/Special with auto-approval re-evaluation
- AUTO_APPROVED non-editable
- Owner cancel of auto-approved future leave
- Approver cancel of another person's future auto-approved leave
- Permission and state guards for the new cancel scenarios
- Special leave has no quota effect on cancel
- Type transitions (Annual→Special, Special→Annual) and quota reconciliation
"""

from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from leave.models import LeaveApplication

User = get_user_model()

DETAIL_URL = "/api/leave-applications/{}/"
CANCEL_URL = "/api/leave-applications/{}/cancel/"

PROFILE = dict(
    name="Test Staff",
    birthday=date(1990, 6, 15),
    staff_id="S001",
    department="Ops",
    year_joined=2020,
)


def create_user(email="staff@company.com", **overrides):
    return User.objects.create_user(
        email, "Correct-Horse-Battery-9", **{**PROFILE, **overrides}
    )


def create_approver():
    return User.objects.create_user(
        "approver@company.com",
        "Approver-Pass-123",
        name="Approver",
        birthday=date(1985, 1, 15),
        staff_id="A001",
        department="Management",
        year_joined=2020,
        role=User.Role.APPROVER,
    )


def create_app(user, today, **overrides):
    defaults = dict(
        applicant=user,
        type=LeaveApplication.Type.ANNUAL,
        start_date=today + timedelta(days=2),
        end_date=today + timedelta(days=3),
        reason="",
        status=LeaveApplication.Status.PENDING,
    )
    defaults.update(overrides)
    return LeaveApplication.objects.create(**defaults)


# ── Edit: type transitions and auto-approval re-evaluation ──────────


class EditTypeTransitionTests(TestCase):
    def setUp(self):
        self.user = create_user()
        self.today = timezone.localdate()
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def test_edit_annual_to_special_with_reason(self):
        app = create_app(self.user, self.today, reason="old reason")
        url = DETAIL_URL.format(app.pk)
        resp = self.client.patch(url, {"type": "SPECIAL", "reason": "Birthday"}, format="json")
        self.assertEqual(resp.status_code, 200)
        app.refresh_from_db()
        self.assertEqual(app.type, LeaveApplication.Type.SPECIAL)

    def test_edit_special_to_annual_checks_quota(self):
        """Switching from Special (no quota) to Annual must check Annual quota."""
        app = create_app(
            self.user,
            self.today,
            type=LeaveApplication.Type.SPECIAL,
            start_date=self.today + timedelta(days=2),
            end_date=self.today + timedelta(days=2),
            reason="Birthday",
        )
        # Fill annual quota (12 days)
        create_app(
            self.user,
            self.today,
            start_date=self.today + timedelta(days=20),
            end_date=self.today + timedelta(days=31),
            reason="Long trip",
        )
        url = DETAIL_URL.format(app.pk)
        resp = self.client.patch(url, {"type": "ANNUAL"}, format="json")
        self.assertEqual(resp.status_code, 400)
        self.assertIn("non_field_errors", resp.json()["error"]["fields"])

    def test_edit_special_requires_reason(self):
        app = create_app(self.user, self.today, reason="old")
        url = DETAIL_URL.format(app.pk)
        resp = self.client.patch(url, {"type": "SPECIAL", "reason": ""}, format="json")
        self.assertEqual(resp.status_code, 400)
        self.assertIn("reason", resp.json()["error"]["fields"])

    def test_edit_excludes_own_row_from_quota(self):
        """Editing a Pending Annual without changing days should not fail quota."""
        app = create_app(self.user, self.today)
        url = DETAIL_URL.format(app.pk)
        resp = self.client.patch(url, {"reason": "Updated"}, format="json")
        self.assertEqual(resp.status_code, 200)


class EditAutoApprovalTests(TestCase):
    def setUp(self):
        self.user = create_user()
        self.today = timezone.localdate()
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def test_shorten_pending_to_eligible_becomes_auto_approved(self):
        """A 3-day Pending Annual shortened to 1 day becomes Auto-approved."""
        app = create_app(
            self.user,
            self.today,
            start_date=self.today + timedelta(days=5),
            end_date=self.today + timedelta(days=7),
        )
        url = DETAIL_URL.format(app.pk)
        resp = self.client.patch(
            url,
            {"end_date": str(self.today + timedelta(days=5))},
            format="json",
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()["data"]
        self.assertEqual(data["status"], "AUTO_APPROVED")
        self.assertFalse(data["can_edit"])
        self.assertTrue(data["can_cancel"])

    def test_ineligible_edit_stays_pending(self):
        """A Pending edit that doesn't meet auto-approval stays Pending."""
        # Create another user's approved leave to block staffing capacity
        other = create_user("other1@co.com", staff_id="S010")
        yet_another = create_user("other2@co.com", staff_id="S011")
        target_day = self.today + timedelta(days=5)
        create_app(
            other,
            self.today,
            start_date=target_day,
            end_date=target_day,
            status=LeaveApplication.Status.APPROVED,
        )
        create_app(
            yet_another,
            self.today,
            start_date=target_day,
            end_date=target_day,
            status=LeaveApplication.Status.APPROVED,
        )
        app = create_app(
            self.user,
            self.today,
            start_date=self.today + timedelta(days=10),
            end_date=self.today + timedelta(days=10),
        )
        url = DETAIL_URL.format(app.pk)
        resp = self.client.patch(
            url,
            {"start_date": str(target_day), "end_date": str(target_day)},
            format="json",
        )
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["data"]["status"], "PENDING")


class EditAutoApprovedNonEditableTests(TestCase):
    def setUp(self):
        self.user = create_user()
        self.today = timezone.localdate()
        self.app = create_app(
            self.user,
            self.today,
            status=LeaveApplication.Status.AUTO_APPROVED,
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.url = DETAIL_URL.format(self.app.pk)

    def test_cannot_edit_auto_approved(self):
        resp = self.client.patch(self.url, {"reason": "Change"}, format="json")
        self.assertEqual(resp.status_code, 409)
        self.assertEqual(resp.json()["error"]["code"], "state_conflict")


# ── Cancel: owner cancel of auto-approved ────────────────────────


class CancelAutoApprovedOwnerTests(TestCase):
    def setUp(self):
        self.user = create_user()
        self.today = timezone.localdate()
        self.app = create_app(
            self.user,
            self.today,
            status=LeaveApplication.Status.AUTO_APPROVED,
            start_date=self.today + timedelta(days=5),
            end_date=self.today + timedelta(days=6),
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.url = CANCEL_URL.format(self.app.pk)

    def test_owner_cancel_future_auto_approved(self):
        resp = self.client.post(self.url)
        self.assertEqual(resp.status_code, 200)
        self.app.refresh_from_db()
        self.assertEqual(self.app.status, LeaveApplication.Status.CANCELLED)

    def test_owner_cancel_auto_approved_starting_today_fails(self):
        self.app.start_date = self.today
        self.app.end_date = self.today + timedelta(days=1)
        self.app.save()
        resp = self.client.post(self.url)
        self.assertEqual(resp.status_code, 409)

    def test_owner_cancel_auto_approved_restores_balance(self):
        from leave.rules import remaining_quota

        year = self.app.start_date.year
        before = remaining_quota(self.user, LeaveApplication.Type.ANNUAL, year)
        self.client.post(self.url)
        after = remaining_quota(self.user, LeaveApplication.Type.ANNUAL, year)
        self.assertEqual(after, before + self.app.days)


# ── Cancel: Approver cancel of another's auto-approved ───────────


class ApproverCancelAutoApprovedTests(TestCase):
    def setUp(self):
        self.staff = create_user()
        self.approver = create_approver()
        self.today = timezone.localdate()
        self.app = create_app(
            self.staff,
            self.today,
            status=LeaveApplication.Status.AUTO_APPROVED,
            start_date=self.today + timedelta(days=5),
            end_date=self.today + timedelta(days=5),
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.approver)
        self.url = CANCEL_URL.format(self.app.pk)

    def test_approver_cancel_others_future_auto_approved(self):
        resp = self.client.post(self.url)
        self.assertEqual(resp.status_code, 200)
        self.app.refresh_from_db()
        self.assertEqual(self.app.status, LeaveApplication.Status.CANCELLED)

    def test_approver_cancel_others_started_auto_approved_fails(self):
        self.app.start_date = self.today
        self.app.end_date = self.today
        self.app.save()
        resp = self.client.post(self.url)
        self.assertEqual(resp.status_code, 409)
        self.assertEqual(resp.json()["error"]["code"], "state_conflict")

    def test_approver_cannot_cancel_others_pending(self):
        self.app.status = LeaveApplication.Status.PENDING
        self.app.save()
        resp = self.client.post(self.url)
        self.assertEqual(resp.status_code, 403)

    def test_approver_cannot_cancel_others_manually_approved(self):
        self.app.status = LeaveApplication.Status.APPROVED
        self.app.save()
        resp = self.client.post(self.url)
        self.assertEqual(resp.status_code, 403)

    def test_staff_cannot_cancel_others_auto_approved(self):
        other_staff = create_user("other@co.com", staff_id="S099")
        self.client.force_authenticate(user=other_staff)
        resp = self.client.post(self.url)
        self.assertEqual(resp.status_code, 403)

    def test_approver_double_cancel_returns_409(self):
        self.client.post(self.url)
        resp = self.client.post(self.url)
        self.assertEqual(resp.status_code, 409)

    def test_approver_cancel_others_rejected_returns_409(self):
        self.app.status = LeaveApplication.Status.REJECTED
        self.app.save()
        resp = self.client.post(self.url)
        self.assertEqual(resp.status_code, 409)


# ── Cancel: Special leave has no quota effect ────────────────────


class CancelSpecialLeaveTests(TestCase):
    def setUp(self):
        self.user = create_user()
        self.today = timezone.localdate()
        self.app = create_app(
            self.user,
            self.today,
            type=LeaveApplication.Type.SPECIAL,
            start_date=self.today + timedelta(days=3),
            end_date=self.today + timedelta(days=3),
            reason="Birthday",
            status=LeaveApplication.Status.PENDING,
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.url = CANCEL_URL.format(self.app.pk)

    def test_cancel_special_does_not_change_annual_balance(self):
        from leave.rules import remaining_quota

        year = self.app.start_date.year
        before = remaining_quota(self.user, LeaveApplication.Type.ANNUAL, year)
        self.client.post(self.url)
        after = remaining_quota(self.user, LeaveApplication.Type.ANNUAL, year)
        self.assertEqual(before, after)

    def test_cancel_special_does_not_change_sick_balance(self):
        from leave.rules import remaining_quota

        year = self.app.start_date.year
        before = remaining_quota(self.user, LeaveApplication.Type.SICK, year)
        self.client.post(self.url)
        after = remaining_quota(self.user, LeaveApplication.Type.SICK, year)
        self.assertEqual(before, after)
