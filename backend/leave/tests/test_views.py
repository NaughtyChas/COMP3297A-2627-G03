"""Functional tests for POST /api/leave-applications/ (#11)."""

from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from leave.models import LeaveApplication

User = get_user_model()

URL = "/api/leave-applications/"

PROFILE = dict(
    name="Test Staff",
    birthday=date(1990, 1, 2),
    staff_id="S001",
    department="Ops",
    year_joined=2020,
)


def make_staff(email="staff@company.com", **overrides):
    return User.objects.create_user(email, "Correct-Horse-Battery-9", **{**PROFILE, **overrides})


def error_code(response):
    return response.json()["error"]["code"]


class LeaveApplicationCreateViewTests(TestCase):
    def setUp(self):
        self.user = make_staff()
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.today = timezone.localdate()

    def post_application(self, **overrides):
        body = dict(
            type=LeaveApplication.Type.ANNUAL,
            start_date=str(self.today + timedelta(days=1)),
            end_date=str(self.today + timedelta(days=3)),
            reason="",
        )
        body.update(overrides)
        return self.client.post(URL, body, format="json")

    def test_anonymous_request_is_rejected(self):
        self.client.force_authenticate(user=None)
        response = self.post_application()
        self.assertEqual(response.status_code, 403)
        self.assertEqual(error_code(response), "not_authenticated")

    def test_valid_submission_creates_a_pending_application(self):
        response = self.post_application()
        self.assertEqual(response.status_code, 201)
        data = response.json()["data"]
        self.assertEqual(data["status"], "PENDING")
        self.assertEqual(data["type"], "ANNUAL")
        self.assertEqual(data["days"], 3)
        application = LeaveApplication.objects.get(pk=data["id"])
        self.assertEqual(application.applicant_id, self.user.pk)

    def test_applicant_cannot_be_spoofed(self):
        other = make_staff("other@company.com")
        response = self.post_application(applicant=other.pk)
        self.assertEqual(response.status_code, 201)
        application = LeaveApplication.objects.get(pk=response.json()["data"]["id"])
        self.assertEqual(application.applicant_id, self.user.pk)

    def test_missing_dates_are_a_validation_error(self):
        response = self.client.post(URL, {"type": "ANNUAL"}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(error_code(response), "validation_error")
        self.assertTrue({"start_date", "end_date"} <= set(response.json()["error"]["fields"]))

    def test_annual_leave_without_a_day_s_notice_is_a_validation_error(self):
        response = self.post_application(
            start_date=str(self.today), end_date=str(self.today)
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(error_code(response), "validation_error")
        self.assertIn("start_date", response.json()["error"]["fields"])

    def test_long_leave_without_a_reason_is_a_validation_error(self):
        response = self.post_application(
            start_date=str(self.today + timedelta(days=1)),
            end_date=str(self.today + timedelta(days=5)),
            reason="",
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("reason", response.json()["error"]["fields"])

    def test_overlapping_application_is_rejected(self):
        self.post_application()
        response = self.post_application(
            start_date=str(self.today + timedelta(days=2)),
            end_date=str(self.today + timedelta(days=4)),
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(error_code(response), "validation_error")
        self.assertEqual(
            LeaveApplication.objects.filter(applicant=self.user).count(), 1
        )

    def test_exceeding_remaining_quota_is_rejected(self):
        self.post_application(
            start_date=str(self.today + timedelta(days=1)),
            end_date=str(self.today + timedelta(days=10)),
            reason="First half of the year",
        )
        response = self.post_application(
            start_date=str(self.today + timedelta(days=20)),
            end_date=str(self.today + timedelta(days=22)),
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(error_code(response), "validation_error")
        self.assertEqual(
            LeaveApplication.objects.filter(applicant=self.user).count(), 1
        )

    def test_sick_leave_can_be_backdated_within_seven_days(self):
        response = self.post_application(
            type=LeaveApplication.Type.SICK,
            start_date=str(self.today - timedelta(days=6)),
            end_date=str(self.today - timedelta(days=5)),
            reason="",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["data"]["days"], 2)

    def test_annual_and_sick_quotas_do_not_interfere(self):
        self.post_application(
            type=LeaveApplication.Type.ANNUAL,
            start_date=str(self.today + timedelta(days=1)),
            end_date=str(self.today + timedelta(days=12)),
            reason="All my annual leave",
        )
        response = self.post_application(
            type=LeaveApplication.Type.SICK,
            start_date=str(self.today + timedelta(days=30)),
            end_date=str(self.today + timedelta(days=31)),
        )
        self.assertEqual(response.status_code, 201)
