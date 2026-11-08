"""Cancel approved future leave (#14)."""

from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from leave.models import LeaveApplication

User = get_user_model()

CANCEL_URL = "/api/leave-applications/{}/cancel/"

PROFILE = dict(
    name="Test Staff",
    birthday=date(1990, 1, 2),
    staff_id="S001",
    department="Ops",
    year_joined=2020,
)


def create_user(email="staff@company.com", **overrides):
    return User.objects.create_user(email, "Correct-Horse-Battery-9", **{**PROFILE, **overrides})


def create_approved(user, today, **overrides):
    defaults = dict(
        applicant=user,
        type=LeaveApplication.Type.ANNUAL,
        start_date=today + timedelta(days=5),
        end_date=today + timedelta(days=6),
        reason="",
        status=LeaveApplication.Status.APPROVED,
    )
    defaults.update(overrides)
    return LeaveApplication.objects.create(**defaults)


class CancelApprovedFutureLeaveTests(TestCase):
    def setUp(self):
        self.user = create_user()
        self.today = timezone.localdate()
        self.app = create_approved(self.user, self.today)
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.url = CANCEL_URL.format(self.app.pk)

    def test_cancel_approved_future_leave_succeeds(self):
        resp = self.client.post(self.url)
        self.assertEqual(resp.status_code, 200)
        self.app.refresh_from_db()
        self.assertEqual(self.app.status, LeaveApplication.Status.CANCELLED)

    def test_cancel_restores_balance(self):
        from leave.rules import remaining_quota
        year = self.app.start_date.year
        before = remaining_quota(self.user, LeaveApplication.Type.ANNUAL, year)
        self.client.post(self.url)
        after = remaining_quota(self.user, LeaveApplication.Type.ANNUAL, year)
        self.assertEqual(after, before + self.app.days)

    def test_cancel_returns_cancelled_status_and_flags(self):
        resp = self.client.post(self.url)
        data = resp.json()["data"]
        self.assertEqual(data["status"], "CANCELLED")
        self.assertFalse(data["can_edit"])
        self.assertFalse(data["can_cancel"])

    def test_cannot_cancel_approved_leave_starting_today(self):
        self.app.start_date = self.today
        self.app.end_date = self.today + timedelta(days=1)
        self.app.save()
        resp = self.client.post(self.url)
        self.assertEqual(resp.status_code, 409)
        self.assertEqual(resp.json()["error"]["code"], "state_conflict")

    def test_cannot_cancel_approved_leave_in_the_past(self):
        self.app.start_date = self.today - timedelta(days=3)
        self.app.end_date = self.today - timedelta(days=1)
        self.app.save()
        resp = self.client.post(self.url)
        self.assertEqual(resp.status_code, 409)

    def test_cancel_approved_leave_starting_tomorrow_succeeds(self):
        self.app.start_date = self.today + timedelta(days=1)
        self.app.end_date = self.today + timedelta(days=2)
        self.app.save()
        resp = self.client.post(self.url)
        self.assertEqual(resp.status_code, 200)

    def test_cannot_cancel_another_users_approved_leave(self):
        other = create_user("other@company.com", staff_id="S002")
        self.client.force_authenticate(user=other)
        resp = self.client.post(self.url)
        self.assertEqual(resp.status_code, 403)

    def test_cannot_cancel_rejected_application(self):
        self.app.status = LeaveApplication.Status.REJECTED
        self.app.save()
        resp = self.client.post(self.url)
        self.assertEqual(resp.status_code, 409)

    def test_pending_still_cancellable(self):
        self.app.status = LeaveApplication.Status.PENDING
        self.app.save()
        resp = self.client.post(self.url)
        self.assertEqual(resp.status_code, 200)
        self.app.refresh_from_db()
        self.assertEqual(self.app.status, LeaveApplication.Status.CANCELLED)
