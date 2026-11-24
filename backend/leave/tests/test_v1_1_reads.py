"""v1.1 balances, histories, queues and action flags (#73).

Proves:
- Dashboard annual balance includes AUTO_APPROVED reservations
- Special leave has no quota effect on dashboard
- Pending queue counts only PENDING (not AUTO_APPROVED)
- History/detail serialize new type (SPECIAL) and status (AUTO_APPROVED)
- can_edit / can_cancel flags agree with eligibility rules for new states
- Staff-leave records include new types/statuses with correct Approver flags
- No-store headers on all responses
"""

from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from leave.models import LeaveApplication

User = get_user_model()

DASHBOARD_URL = "/api/dashboard/"
HISTORY_URL = "/api/leave-applications/"
DETAIL_URL = "/api/leave-applications/{}/"
APPROVALS_URL = "/api/approvals/"
STAFF_LEAVE_URL = "/api/staff-leave/"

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


def create_app(user, **overrides):
    today = timezone.localdate()
    defaults = dict(
        applicant=user,
        type=LeaveApplication.Type.ANNUAL,
        start_date=today + timedelta(days=5),
        end_date=today + timedelta(days=6),
        reason="",
        status=LeaveApplication.Status.PENDING,
    )
    defaults.update(overrides)
    return LeaveApplication.objects.create(**defaults)


# ── Dashboard balance tests ──────────────────────────────────────


class DashboardBalanceTests(TestCase):
    def setUp(self):
        self.user = create_user()
        self.today = timezone.localdate()
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def test_auto_approved_annual_reduces_balance(self):
        create_app(
            self.user,
            status=LeaveApplication.Status.AUTO_APPROVED,
            start_date=self.today + timedelta(days=5),
            end_date=self.today + timedelta(days=6),
        )
        resp = self.client.get(DASHBOARD_URL)
        self.assertEqual(resp.status_code, 200)
        data = resp.json()["data"]
        self.assertEqual(data["annual_leave_balance"], 12 - 2)

    def test_pending_annual_reduces_balance(self):
        create_app(
            self.user,
            status=LeaveApplication.Status.PENDING,
            start_date=self.today + timedelta(days=5),
            end_date=self.today + timedelta(days=5),
        )
        resp = self.client.get(DASHBOARD_URL)
        data = resp.json()["data"]
        self.assertEqual(data["annual_leave_balance"], 12 - 1)

    def test_approved_annual_reduces_balance(self):
        create_app(
            self.user,
            status=LeaveApplication.Status.APPROVED,
            start_date=self.today + timedelta(days=5),
            end_date=self.today + timedelta(days=7),
        )
        resp = self.client.get(DASHBOARD_URL)
        data = resp.json()["data"]
        self.assertEqual(data["annual_leave_balance"], 12 - 3)

    def test_cancelled_does_not_reduce_balance(self):
        create_app(
            self.user,
            status=LeaveApplication.Status.CANCELLED,
        )
        resp = self.client.get(DASHBOARD_URL)
        data = resp.json()["data"]
        self.assertEqual(data["annual_leave_balance"], 12)

    def test_special_leave_does_not_affect_annual_balance(self):
        create_app(
            self.user,
            type=LeaveApplication.Type.SPECIAL,
            status=LeaveApplication.Status.PENDING,
            start_date=self.today + timedelta(days=3),
            end_date=self.today + timedelta(days=3),
            reason="Birthday",
        )
        resp = self.client.get(DASHBOARD_URL)
        data = resp.json()["data"]
        self.assertEqual(data["annual_leave_balance"], 12)

    def test_special_leave_does_not_affect_sick_days_taken(self):
        create_app(
            self.user,
            type=LeaveApplication.Type.SPECIAL,
            status=LeaveApplication.Status.AUTO_APPROVED,
            start_date=self.today - timedelta(days=1),
            end_date=self.today - timedelta(days=1),
            reason="Birthday",
        )
        resp = self.client.get(DASHBOARD_URL)
        data = resp.json()["data"]
        self.assertEqual(data["sick_days_taken"], 0)

    def test_dashboard_no_store_header(self):
        resp = self.client.get(DASHBOARD_URL)
        self.assertEqual(resp["Cache-Control"], "no-store")


class DashboardApproverPendingCountTests(TestCase):
    def setUp(self):
        self.staff = create_user()
        self.approver = create_approver()
        self.today = timezone.localdate()
        self.client = APIClient()
        self.client.force_authenticate(user=self.approver)

    def test_pending_count_excludes_auto_approved(self):
        create_app(self.staff, status=LeaveApplication.Status.PENDING)
        create_app(
            self.staff,
            status=LeaveApplication.Status.AUTO_APPROVED,
            start_date=self.today + timedelta(days=10),
            end_date=self.today + timedelta(days=10),
        )
        resp = self.client.get(DASHBOARD_URL)
        data = resp.json()["data"]
        self.assertEqual(data["pending_application_count"], 1)

    def test_pending_count_includes_special_pending(self):
        create_app(
            self.staff,
            type=LeaveApplication.Type.SPECIAL,
            status=LeaveApplication.Status.PENDING,
            start_date=self.today + timedelta(days=3),
            end_date=self.today + timedelta(days=3),
            reason="Birthday",
        )
        resp = self.client.get(DASHBOARD_URL)
        data = resp.json()["data"]
        self.assertEqual(data["pending_application_count"], 1)

    def test_staff_does_not_see_pending_count(self):
        self.client.force_authenticate(user=self.staff)
        resp = self.client.get(DASHBOARD_URL)
        data = resp.json()["data"]
        self.assertNotIn("pending_application_count", data)


# ── History and detail serialization ─────────────────────────────


class HistorySerializationTests(TestCase):
    def setUp(self):
        self.user = create_user()
        self.today = timezone.localdate()
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def test_history_includes_special_type(self):
        create_app(
            self.user,
            type=LeaveApplication.Type.SPECIAL,
            status=LeaveApplication.Status.PENDING,
            start_date=self.today + timedelta(days=3),
            end_date=self.today + timedelta(days=3),
            reason="Birthday",
        )
        resp = self.client.get(HISTORY_URL)
        items = resp.json()["data"]["items"]
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["type"], "SPECIAL")

    def test_history_includes_auto_approved_status(self):
        create_app(
            self.user,
            status=LeaveApplication.Status.AUTO_APPROVED,
        )
        resp = self.client.get(HISTORY_URL)
        items = resp.json()["data"]["items"]
        self.assertEqual(items[0]["status"], "AUTO_APPROVED")

    def test_detail_returns_auto_approved_with_flags(self):
        app = create_app(
            self.user,
            status=LeaveApplication.Status.AUTO_APPROVED,
        )
        resp = self.client.get(DETAIL_URL.format(app.pk))
        data = resp.json()["data"]
        self.assertEqual(data["status"], "AUTO_APPROVED")
        self.assertFalse(data["can_edit"])
        self.assertTrue(data["can_cancel"])

    def test_detail_auto_approved_started_cannot_cancel(self):
        app = create_app(
            self.user,
            status=LeaveApplication.Status.AUTO_APPROVED,
            start_date=self.today,
            end_date=self.today,
        )
        resp = self.client.get(DETAIL_URL.format(app.pk))
        data = resp.json()["data"]
        self.assertFalse(data["can_cancel"])

    def test_history_no_store_header(self):
        resp = self.client.get(HISTORY_URL)
        self.assertEqual(resp["Cache-Control"], "no-store")

    def test_detail_no_store_header(self):
        app = create_app(self.user)
        resp = self.client.get(DETAIL_URL.format(app.pk))
        self.assertEqual(resp["Cache-Control"], "no-store")


# ── Approval queue ───────────────────────────────────────────────


class ApprovalQueueTests(TestCase):
    def setUp(self):
        self.staff = create_user()
        self.approver = create_approver()
        self.today = timezone.localdate()
        self.client = APIClient()
        self.client.force_authenticate(user=self.approver)

    def test_queue_contains_only_pending(self):
        pending = create_app(self.staff, status=LeaveApplication.Status.PENDING)
        create_app(
            self.staff,
            status=LeaveApplication.Status.AUTO_APPROVED,
            start_date=self.today + timedelta(days=10),
            end_date=self.today + timedelta(days=10),
        )
        create_app(
            self.staff,
            status=LeaveApplication.Status.APPROVED,
            start_date=self.today + timedelta(days=15),
            end_date=self.today + timedelta(days=15),
        )
        resp = self.client.get(APPROVALS_URL)
        items = resp.json()["data"]["items"]
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["id"], pending.pk)

    def test_queue_includes_pending_special(self):
        create_app(
            self.staff,
            type=LeaveApplication.Type.SPECIAL,
            status=LeaveApplication.Status.PENDING,
            start_date=self.today + timedelta(days=3),
            end_date=self.today + timedelta(days=3),
            reason="Birthday",
        )
        resp = self.client.get(APPROVALS_URL)
        items = resp.json()["data"]["items"]
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["type"], "SPECIAL")


# ── Staff-leave records (Approver) ───────────────────────────────


class StaffLeaveRecordTests(TestCase):
    def setUp(self):
        self.staff = create_user()
        self.approver = create_approver()
        self.today = timezone.localdate()
        self.client = APIClient()
        self.client.force_authenticate(user=self.approver)

    def test_staff_leave_includes_auto_approved(self):
        target_day = self.today + timedelta(days=5)
        create_app(
            self.staff,
            status=LeaveApplication.Status.AUTO_APPROVED,
            start_date=target_day,
            end_date=target_day,
        )
        resp = self.client.get(STAFF_LEAVE_URL, {"date": str(target_day)})
        items = resp.json()["data"]["items"]
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["status"], "AUTO_APPROVED")

    def test_staff_leave_includes_special(self):
        target_day = self.today + timedelta(days=3)
        create_app(
            self.staff,
            type=LeaveApplication.Type.SPECIAL,
            status=LeaveApplication.Status.PENDING,
            start_date=target_day,
            end_date=target_day,
            reason="Birthday",
        )
        resp = self.client.get(STAFF_LEAVE_URL, {"date": str(target_day)})
        items = resp.json()["data"]["items"]
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["type"], "SPECIAL")

    def test_approver_sees_can_cancel_on_others_future_auto_approved(self):
        target_day = self.today + timedelta(days=5)
        create_app(
            self.staff,
            status=LeaveApplication.Status.AUTO_APPROVED,
            start_date=target_day,
            end_date=target_day,
        )
        resp = self.client.get(STAFF_LEAVE_URL, {"date": str(target_day)})
        items = resp.json()["data"]["items"]
        self.assertTrue(items[0]["can_cancel"])

    def test_approver_cannot_cancel_others_future_approved(self):
        target_day = self.today + timedelta(days=5)
        create_app(
            self.staff,
            status=LeaveApplication.Status.APPROVED,
            start_date=target_day,
            end_date=target_day,
        )
        resp = self.client.get(STAFF_LEAVE_URL, {"date": str(target_day)})
        items = resp.json()["data"]["items"]
        self.assertFalse(items[0]["can_cancel"])

    def test_approver_cannot_cancel_others_pending(self):
        target_day = self.today + timedelta(days=5)
        create_app(
            self.staff,
            status=LeaveApplication.Status.PENDING,
            start_date=target_day,
            end_date=target_day,
        )
        resp = self.client.get(STAFF_LEAVE_URL, {"date": str(target_day)})
        items = resp.json()["data"]["items"]
        self.assertFalse(items[0]["can_cancel"])

    def test_staff_leave_has_applicant_summary_without_birthday(self):
        target_day = self.today + timedelta(days=5)
        create_app(
            self.staff,
            status=LeaveApplication.Status.APPROVED,
            start_date=target_day,
            end_date=target_day,
        )
        resp = self.client.get(STAFF_LEAVE_URL, {"date": str(target_day)})
        item = resp.json()["data"]["items"][0]
        summary = item["applicant_summary"]
        self.assertIn("name", summary)
        self.assertIn("staff_id", summary)
        self.assertNotIn("birthday", summary)
        self.assertNotIn("email", summary)

    def test_staff_leave_no_store_header(self):
        resp = self.client.get(STAFF_LEAVE_URL, {"date": str(self.today)})
        self.assertEqual(resp["Cache-Control"], "no-store")
