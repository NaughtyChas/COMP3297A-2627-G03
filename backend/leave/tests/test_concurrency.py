"""Competing submissions must not overspend the same applicant's quota (#11).

Mirrors core/tests/test_transactions.py's approach but against the real
endpoint and model: a file-backed SQLite database, one DB connection per
thread, and a barrier so both requests race to open business_write()'s
SQLite IMMEDIATE transaction at the same time.
"""

from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
import threading

from django.contrib.auth import get_user_model
from django.db import close_old_connections, connection, connections
from django.test import TransactionTestCase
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


class ConcurrentSubmissionTests(TransactionTestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            "staff@company.com", "Correct-Horse-Battery-9", **PROFILE
        )
        self.today = timezone.localdate()

    def submit(self, start_offset, end_offset, barrier):
        close_old_connections()
        try:
            client = APIClient()
            client.force_authenticate(user=self.user)
            barrier.wait(timeout=10)
            return client.post(
                URL,
                {
                    "type": LeaveApplication.Type.ANNUAL,
                    "start_date": str(self.today + timedelta(days=start_offset)),
                    "end_date": str(self.today + timedelta(days=end_offset)),
                    "reason": "Scheduled time off",
                },
                format="json",
            )
        finally:
            connections.close_all()

    def test_two_non_overlapping_requests_cannot_both_exceed_the_quota(self):
        self.assertNotEqual(connection.settings_dict["NAME"], ":memory:")
        # Two non-overlapping 7-day periods together exceed the 12-day
        # annual quota; only the quota check (not overlap) can reject the
        # loser, and exactly one request must win.
        barrier = threading.Barrier(2)
        with ThreadPoolExecutor(max_workers=2) as pool:
            futures = [
                pool.submit(self.submit, 1, 7, barrier),
                pool.submit(self.submit, 10, 16, barrier),
            ]
            statuses = sorted(future.result(timeout=15).status_code for future in futures)

        self.assertEqual(statuses, [201, 400])
        self.assertEqual(
            LeaveApplication.objects.filter(
                applicant=self.user, status=LeaveApplication.Status.PENDING
            ).count(),
            1,
        )
