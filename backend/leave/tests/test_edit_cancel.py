"""Edit and cancel pending leave applications (#13)."""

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
    birthday=date(1990, 1, 2),
    staff_id="S001",
    department="Ops",
    year_joined=2020,
)


def create_user(email="staff@company.com", **overrides):
    return User.objects.create_user(email, "Correct-Horse-Battery-9", **{**PROFILE, **overrides})


def create_pending(user, today, **overrides):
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


class EditPendingLeaveTests(TestCase):
    def setUp(self):
        self.user = create_user()
        self.today = timezone.localdate()
        self.app = create_pending(self.user, self.today)
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.url = DETAIL_URL.format(self.app.pk)

    def test_edit_start_and_end_date(self):
        resp = self.client.patch(
            self.url,
            {"start_date": str(self.today + timedelta(days=5)),
             "end_date": str(self.today + timedelta(days=6))},
            format="json",
        )
        self.assertEqual(resp.status_code, 200)
        self.app.refresh_from_db()
        self.assertEqual(self.app.start_date, self.today + timedelta(days=5))
        self.assertEqual(self.app.end_date, self.today + timedelta(days=6))
        self.assertEqual(self.app.days, 2)

    def test_edit_reason(self):
        resp = self.client.patch(self.url, {"reason": "Family trip"}, format="json")
        self.assertEqual(resp.status_code, 200)
        self.app.refresh_from_db()
        self.assertEqual(self.app.reason, "Family trip")

    def test_edit_type_from_annual_to_sick(self):
        resp = self.client.patch(self.url, {"type": "SICK"}, format="json")
        self.assertEqual(resp.status_code, 200)
        self.app.refresh_from_db()
        self.assertEqual(self.app.type, LeaveApplication.Type.SICK)

    def test_edit_does_not_treat_own_application_as_overlap(self):
        resp = self.client.patch(
            self.url,
            {"reason": "Updated reason"},
            format="json",
        )
        self.assertEqual(resp.status_code, 200)

    def test_edit_revalidates_rules(self):
        resp = self.client.patch(
            self.url,
            {"start_date": str(self.today)},
            format="json",
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn("start_date", resp.json()["error"]["fields"])

    def test_edit_checks_quota_excluding_own_reservation(self):
        create_pending(
            self.user, self.today,
            start_date=self.today + timedelta(days=10),
            end_date=self.today + timedelta(days=19),
            reason="Long trip",
        )
        resp = self.client.patch(
            self.url,
            {"start_date": str(self.today + timedelta(days=2)),
             "end_date": str(self.today + timedelta(days=3))},
            format="json",
        )
        self.assertEqual(resp.status_code, 200)

    def test_cannot_edit_approved_application(self):
        self.app.status = LeaveApplication.Status.APPROVED
        self.app.save()
        resp = self.client.patch(self.url, {"reason": "New"}, format="json")
        self.assertEqual(resp.status_code, 409)
        self.assertEqual(resp.json()["error"]["code"], "state_conflict")

    def test_cannot_edit_cancelled_application(self):
        self.app.status = LeaveApplication.Status.CANCELLED
        self.app.save()
        resp = self.client.patch(self.url, {"reason": "New"}, format="json")
        self.assertEqual(resp.status_code, 409)

    def test_cannot_edit_rejected_application(self):
        self.app.status = LeaveApplication.Status.REJECTED
        self.app.save()
        resp = self.client.patch(self.url, {"reason": "New"}, format="json")
        self.assertEqual(resp.status_code, 409)

    def test_cannot_edit_another_users_application(self):
        other = create_user("other@company.com", staff_id="S002")
        self.client.force_authenticate(user=other)
        resp = self.client.patch(self.url, {"reason": "Hack"}, format="json")
        self.assertEqual(resp.status_code, 403)

    def test_edit_nonexistent_returns_404(self):
        resp = self.client.patch(DETAIL_URL.format(99999), {"reason": "?"}, format="json")
        self.assertEqual(resp.status_code, 404)

    def test_unauthenticated_edit_rejected(self):
        self.client.force_authenticate(user=None)
        resp = self.client.patch(self.url, {"reason": "?"}, format="json")
        self.assertEqual(resp.status_code, 403)

    def test_edit_returns_updated_object_with_flags(self):
        resp = self.client.patch(self.url, {"reason": "Updated"}, format="json")
        data = resp.json()["data"]
        self.assertEqual(data["reason"], "Updated")
        self.assertEqual(data["status"], "AUTO_APPROVED")
        self.assertEqual(data["id"], self.app.pk)
        self.assertFalse(data["can_edit"])
        self.assertTrue(data["can_cancel"])


class CancelPendingLeaveTests(TestCase):
    def setUp(self):
        self.user = create_user()
        self.today = timezone.localdate()
        self.app = create_pending(self.user, self.today)
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.url = CANCEL_URL.format(self.app.pk)

    def test_cancel_pending_succeeds(self):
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

    def test_cancel_returns_updated_object_with_flags(self):
        resp = self.client.post(self.url)
        data = resp.json()["data"]
        self.assertEqual(data["status"], "CANCELLED")
        self.assertEqual(data["id"], self.app.pk)
        self.assertFalse(data["can_edit"])
        self.assertFalse(data["can_cancel"])

    def test_cannot_cancel_approved_leave_that_already_started(self):
        self.app.status = LeaveApplication.Status.APPROVED
        self.app.start_date = self.today
        self.app.end_date = self.today + timedelta(days=1)
        self.app.save()
        resp = self.client.post(self.url)
        self.assertEqual(resp.status_code, 409)
        self.assertEqual(resp.json()["error"]["code"], "state_conflict")

    def test_cannot_cancel_already_cancelled(self):
        self.app.status = LeaveApplication.Status.CANCELLED
        self.app.save()
        resp = self.client.post(self.url)
        self.assertEqual(resp.status_code, 409)

    def test_cannot_cancel_rejected(self):
        self.app.status = LeaveApplication.Status.REJECTED
        self.app.save()
        resp = self.client.post(self.url)
        self.assertEqual(resp.status_code, 409)

    def test_cannot_cancel_another_users_application(self):
        other = create_user("other@company.com", staff_id="S002")
        self.client.force_authenticate(user=other)
        resp = self.client.post(self.url)
        self.assertEqual(resp.status_code, 403)

    def test_cancel_nonexistent_returns_404(self):
        resp = self.client.post(CANCEL_URL.format(99999))
        self.assertEqual(resp.status_code, 404)

    def test_unauthenticated_cancel_rejected(self):
        self.client.force_authenticate(user=None)
        resp = self.client.post(self.url)
        self.assertEqual(resp.status_code, 403)

    def test_double_cancel_rejected(self):
        self.client.post(self.url)
        resp = self.client.post(self.url)
        self.assertEqual(resp.status_code, 409)
