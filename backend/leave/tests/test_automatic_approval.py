from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
import threading
from unittest import mock

from django.db import close_old_connections, connection, connections
from django.test import TestCase, TransactionTestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from accounts.tests.test_auth_api import make_user
from leave.automatic_approval import automatic_status
from leave.models import LeaveApplication
from leave.rules import remaining_quota

URL = "/api/leave-applications/"
TODAY = date(2026, 11, 2)


class AutomaticApprovalApiTests(TestCase):
    def setUp(self):
        patcher = mock.patch("django.utils.timezone.localdate", return_value=TODAY)
        patcher.start()
        self.addCleanup(patcher.stop)

        self.alice = make_user(
            "alice@company.com", birthday=date(1995, 3, 14), staff_id="S001"
        )
        self.brian = make_user("brian@company.com", staff_id="S002")
        self.chloe = make_user("chloe@company.com", staff_id="S003")
        self.client = APIClient()
        self.client.force_authenticate(user=self.alice)

    def submit(self, leave_type, start, end, reason=""):
        return self.client.post(
            URL,
            {
                "type": leave_type,
                "start_date": start.isoformat(),
                "end_date": end.isoformat(),
                "reason": reason,
            },
            format="json",
        )

    def add_leave(self, user, leave_type, start, end, status):
        return LeaveApplication.objects.create(
            applicant=user,
            type=leave_type,
            start_date=start,
            end_date=end,
            reason="Personal occasion." if leave_type == "SPECIAL" else "",
            status=status,
        )

    def test_annual_auto_approval_requires_at_most_two_days(self):
        for days, expected in ((1, "AUTO_APPROVED"), (2, "AUTO_APPROVED"), (3, "PENDING")):
            with self.subTest(days=days):
                start = TODAY + timedelta(days=days * 5)
                response = self.submit(
                    "ANNUAL", start, start + timedelta(days=days - 1)
                )
                self.assertEqual(response.status_code, 201)
                self.assertEqual(response.json()["data"]["status"], expected)
                self.assertEqual(response.json()["data"]["approval_comment"], "")
                self.assertEqual(
                    remaining_quota(self.alice, "ANNUAL", start.year), 12 - days
                )
                LeaveApplication.objects.all().delete()

    def test_special_birthday_window_is_inclusive_seven_days_each_side(self):
        birthday = date(2027, 3, 14)
        for offset, expected in (
            (0, "AUTO_APPROVED"),
            (-7, "AUTO_APPROVED"),
            (7, "AUTO_APPROVED"),
            (-8, "PENDING"),
            (8, "PENDING"),
        ):
            with self.subTest(offset=offset):
                day = birthday + timedelta(days=offset)
                response = self.submit("SPECIAL", day, day, "Personal occasion.")
                self.assertEqual(response.status_code, 201)
                self.assertEqual(response.json()["data"]["status"], expected)
                self.assertEqual(response.json()["data"]["approval_comment"], "")
                LeaveApplication.objects.all().delete()

    def test_special_uses_the_birthday_saved_when_the_request_is_written(self):
        # The session's user object still says 14 March, as if the Approver
        # changed the birthday while this request was on its way.
        User.objects.filter(pk=self.alice.pk).update(birthday=date(1995, 8, 14))
        day = date(2027, 3, 14)
        response = self.submit("SPECIAL", day, day, reason="Birthday.")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["data"]["status"], "PENDING")

    def test_special_longer_than_one_day_is_pending_even_in_the_window(self):
        start = date(2027, 3, 13)
        response = self.submit("SPECIAL", start, start + timedelta(days=1), "Birthday.")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["data"]["status"], "PENDING")

    def test_special_today_and_retroactive_are_valid_but_not_automatic(self):
        for day in (TODAY, TODAY - timedelta(days=1)):
            with self.subTest(day=day):
                response = self.submit("SPECIAL", day, day, "Personal occasion.")
                self.assertEqual(response.status_code, 201)
                self.assertEqual(response.json()["data"]["status"], "PENDING")
                LeaveApplication.objects.all().delete()

    def test_annual_today_is_refused_and_tomorrow_is_automatic(self):
        refused = self.submit("ANNUAL", TODAY, TODAY)
        self.assertEqual(refused.status_code, 400)
        self.assertIn("start_date", refused.json()["error"]["fields"])

        tomorrow = TODAY + timedelta(days=1)
        accepted = self.submit("ANNUAL", tomorrow, tomorrow)
        self.assertEqual(accepted.status_code, 201)
        self.assertEqual(accepted.json()["data"]["status"], "AUTO_APPROVED")

    def test_annual_on_last_supported_date_does_not_overflow(self):
        last_day = date.max
        response = self.submit("ANNUAL", last_day, last_day)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["data"]["status"], "AUTO_APPROVED")

    def test_annual_with_insufficient_balance_is_refused_not_manual(self):
        start = TODAY + timedelta(days=30)
        LeaveApplication.objects.create(
            applicant=self.alice,
            type="ANNUAL",
            start_date=start,
            end_date=start + timedelta(days=11),
            reason="Annual quota exhausted.",
            status="APPROVED",
        )
        response = self.submit(
            "ANNUAL",
            start + timedelta(days=15),
            start + timedelta(days=15),
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("non_field_errors", response.json()["error"]["fields"])

    def test_sick_is_never_automatically_approved(self):
        for day in (TODAY - timedelta(days=1), TODAY, TODAY + timedelta(days=1)):
            with self.subTest(day=day):
                response = self.submit("SICK", day, day)
                self.assertEqual(response.status_code, 201)
                self.assertEqual(response.json()["data"]["status"], "PENDING")
                LeaveApplication.objects.all().delete()

    def test_leap_day_birthday_uses_february_28_in_non_leap_years(self):
        leap_birthday_user = make_user(
            "leapday@company.com", birthday=date(2000, 2, 29), staff_id="S004"
        )
        for day, expected in (
            (date(2027, 2, 28), LeaveApplication.Status.AUTO_APPROVED),
            (date(2028, 2, 21), LeaveApplication.Status.PENDING),
            (date(2028, 2, 29), LeaveApplication.Status.AUTO_APPROVED),
            (date(2028, 3, 7), LeaveApplication.Status.AUTO_APPROVED),
        ):
            with self.subTest(day=day):
                status = automatic_status(
                    applicant=leap_birthday_user,
                    leave_type="SPECIAL",
                    start_date=day,
                    end_date=day,
                    days=1,
                    today=TODAY,
                )
                self.assertEqual(status, expected)

    def test_staffing_counts_use_each_day_and_include_interval_endpoints(self):
        first = TODAY + timedelta(days=20)
        second = first + timedelta(days=1)
        self.add_leave(
            self.brian,
            "ANNUAL",
            first - timedelta(days=1),
            first,
            "APPROVED",
        )
        self.add_leave(self.chloe, "SICK", second, second + timedelta(days=1), "APPROVED")
        response = self.submit("ANNUAL", first, second)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["data"]["status"], "AUTO_APPROVED")

    def test_each_approved_type_and_status_counts_as_an_absence(self):
        day = TODAY + timedelta(days=20)
        for leave_type in ("ANNUAL", "SICK", "SPECIAL"):
            for existing_status in ("APPROVED", "AUTO_APPROVED"):
                if leave_type == "SICK" and existing_status == "AUTO_APPROVED":
                    continue
                with self.subTest(type=leave_type, status=existing_status):
                    self.add_leave(self.brian, "ANNUAL", day, day, "APPROVED")
                    self.add_leave(
                        self.chloe,
                        leave_type,
                        day,
                        day,
                        existing_status,
                    )
                    response = self.submit("ANNUAL", day, day)
                    self.assertEqual(response.status_code, 201)
                    self.assertEqual(response.json()["data"]["status"], "PENDING")
                    LeaveApplication.objects.all().delete()

    def test_pending_rejected_and_cancelled_leave_do_not_count(self):
        day = TODAY + timedelta(days=20)
        for leave_type in ("ANNUAL", "SICK", "SPECIAL"):
            for existing_status in ("PENDING", "REJECTED", "CANCELLED"):
                self.add_leave(
                    self.brian, leave_type, day, day + timedelta(days=1), existing_status
                )
        response = self.submit("ANNUAL", day, day)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["data"]["status"], "AUTO_APPROVED")

    def test_duplicate_rows_for_one_employee_count_once_but_two_employees_do_not(self):
        day = TODAY + timedelta(days=20)
        self.add_leave(
            self.brian, "ANNUAL", day - timedelta(days=1), day, "APPROVED"
        )
        self.add_leave(
            self.brian, "SPECIAL", day, day + timedelta(days=1), "APPROVED"
        )
        response = self.submit("ANNUAL", day, day)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["data"]["status"], "AUTO_APPROVED")

        LeaveApplication.objects.filter(applicant=self.alice).delete()
        self.add_leave(self.chloe, "SPECIAL", day, day, "APPROVED")
        response = self.submit("ANNUAL", day, day)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["data"]["status"], "PENDING")

    def test_applicant_is_excluded_from_other_staff_count(self):
        day = TODAY + timedelta(days=20)
        self.add_leave(self.alice, "ANNUAL", day, day, "APPROVED")
        self.add_leave(self.brian, "ANNUAL", day, day, "APPROVED")
        status = automatic_status(
            applicant=self.alice,
            leave_type="ANNUAL",
            start_date=day,
            end_date=day,
            days=1,
            today=TODAY,
        )
        self.assertEqual(status, LeaveApplication.Status.AUTO_APPROVED)

    def test_approver_approved_absence_counts_as_another_employee(self):
        approver = make_user(
            "approver@company.com",
            role=User.Role.APPROVER,
            staff_id="A001",
        )
        day = TODAY + timedelta(days=20)
        self.add_leave(approver, "ANNUAL", day, day, "APPROVED")
        response = self.submit("ANNUAL", day, day)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["data"]["status"], "AUTO_APPROVED")

        self.add_leave(self.chloe, "SICK", day, day, "APPROVED")
        LeaveApplication.objects.filter(applicant=self.alice).delete()
        response = self.submit("ANNUAL", day, day)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["data"]["status"], "PENDING")

    def test_pending_edit_is_reconsidered_and_can_be_auto_approved(self):
        start = TODAY + timedelta(days=10)
        leave = self.add_leave(
            self.alice,
            "ANNUAL",
            start,
            start + timedelta(days=2),
            "PENDING",
        )
        response = self.client.patch(
            f"{URL}{leave.pk}/",
            {"end_date": (start + timedelta(days=1)).isoformat()},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["data"]["status"], "AUTO_APPROVED")
        self.assertEqual(response.json()["data"]["approval_comment"], "")

    def test_pending_edit_that_remains_ineligible_stays_pending(self):
        start = TODAY + timedelta(days=10)
        leave = self.add_leave(
            self.alice,
            "ANNUAL",
            start,
            start + timedelta(days=2),
            "PENDING",
        )
        response = self.client.patch(
            f"{URL}{leave.pk}/", {"reason": "Changed."}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["data"]["status"], "PENDING")


class ConcurrentAutomaticApprovalTests(TransactionTestCase):
    def setUp(self):
        patcher = mock.patch("django.utils.timezone.localdate", return_value=TODAY)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.users = [
            make_user(
                f"staff{index}@company.com",
                staff_id=f"S{index:03}",
                birthday=date(1990, 1, 2),
            )
            for index in range(3)
        ]
        self.day = TODAY + timedelta(days=20)

    def submit_concurrently(self, user, barrier):
        close_old_connections()
        try:
            client = APIClient()
            client.force_authenticate(user=user)
            barrier.wait(timeout=10)
            return client.post(
                URL,
                {
                    "type": "ANNUAL",
                    "start_date": self.day.isoformat(),
                    "end_date": self.day.isoformat(),
                    "reason": "",
                },
                format="json",
            )
        finally:
            connections.close_all()

    def submit_period_concurrently(self, user, start_offset, end_offset, barrier):
        close_old_connections()
        try:
            client = APIClient()
            client.force_authenticate(user=user)
            barrier.wait(timeout=10)
            start = TODAY + timedelta(days=start_offset)
            end = TODAY + timedelta(days=end_offset)
            return client.post(
                URL,
                {
                    "type": "ANNUAL",
                    "start_date": start.isoformat(),
                    "end_date": end.isoformat(),
                    "reason": "Scheduled leave.",
                },
                format="json",
            )
        finally:
            connections.close_all()

    def test_competing_eligibility_checks_are_serialized(self):
        self.assertNotEqual(connection.settings_dict["NAME"], ":memory:")
        barrier = threading.Barrier(len(self.users))
        with ThreadPoolExecutor(max_workers=len(self.users)) as pool:
            futures = [
                pool.submit(self.submit_concurrently, user, barrier)
                for user in self.users
            ]
            responses = [future.result(timeout=20) for future in futures]

        self.assertEqual([response.status_code for response in responses], [201] * 3)
        statuses = list(
            LeaveApplication.objects.order_by("id").values_list("status", flat=True)
        )
        self.assertEqual(statuses.count("AUTO_APPROVED"), 2)
        self.assertEqual(statuses.count("PENDING"), 1)

    def test_competing_requests_cannot_overspend_annual_quota(self):
        self.assertNotEqual(connection.settings_dict["NAME"], ":memory:")
        user = self.users[0]
        barrier = threading.Barrier(2)
        with ThreadPoolExecutor(max_workers=2) as pool:
            futures = [
                pool.submit(self.submit_period_concurrently, user, 1, 7, barrier),
                pool.submit(self.submit_period_concurrently, user, 10, 16, barrier),
            ]
            responses = [future.result(timeout=20) for future in futures]

        self.assertEqual(sorted(response.status_code for response in responses), [201, 400])
        self.assertEqual(
            LeaveApplication.objects.filter(
                applicant=user, status__in=("PENDING", "APPROVED", "AUTO_APPROVED")
            ).count(),
            1,
        )
