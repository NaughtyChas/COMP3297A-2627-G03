from datetime import date, datetime
from types import SimpleNamespace
from unittest import mock
from zoneinfo import ZoneInfo

from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from accounts.models import User
from accounts.tests.test_auth_api import error_code, make_user
from leave import accounting, rules
from leave.eligibility import can_cancel, can_edit
from leave.models import LeaveApplication

DASHBOARD = "/api/dashboard/"
HISTORY = "/api/leave-applications/"
TODAY = date(2026, 11, 2)  # the demo world's business date (a Monday)
HK = ZoneInfo("Asia/Hong_Kong")

LEAVE_FIELDS = {
    "id",
    "applicant",
    "type",
    "start_date",
    "end_date",
    "days",
    "reason",
    "status",
    "approval_comment",
    "created_at",
    "updated_at",
    "can_edit",
    "can_cancel",
}

# The stored records of the fixed demo world in Agents/contract/README.md:
# (id, applicant, type, start, end, days, status, reason, comment, created_at)
DEMO_LEAVE = [
    (101, "alice", "ANNUAL", (2026, 11, 10), (2026, 11, 12), 3, "PENDING", "", "", (2026, 10, 30)),
    (102, "alice", "ANNUAL", (2026, 11, 20), (2026, 11, 21), 2, "APPROVED", "", "Approved.", (2026, 10, 20)),
    (103, "alice", "SICK", (2026, 11, 1), (2026, 11, 3), 3, "APPROVED", "Recovery.", "Approved.", (2026, 10, 29)),
    (104, "alice", "ANNUAL", (2026, 11, 15), (2026, 11, 19), 5, "REJECTED", "Family visit.", "Coverage is unavailable.", (2026, 10, 25)),
    (105, "alice", "ANNUAL", (2026, 11, 10), (2026, 11, 11), 2, "CANCELLED", "", "", (2026, 10, 27)),
    (106, "alice", "SICK", (2026, 10, 24), (2026, 10, 26), 3, "PENDING", "", "", (2026, 11, 2)),
    (107, "brian", "ANNUAL", (2026, 11, 16), (2026, 11, 20), 5, "PENDING", "Family trip.", "", (2026, 10, 30)),
    (108, "brian", "ANNUAL", (2026, 11, 2), (2026, 11, 3), 2, "APPROVED", "", "Approved.", (2026, 10, 28)),
    (109, "brian", "SICK", (2026, 10, 26), (2026, 10, 27), 2, "APPROVED", "Recovered.", "Approved.", (2026, 10, 26)),
    (110, "kevin", "ANNUAL", (2026, 11, 5), (2026, 11, 5), 1, "PENDING", "", "", (2026, 11, 1)),
    (111, "chloe", "SICK", (2026, 11, 10), (2026, 11, 11), 2, "APPROVED", "Medical procedure.", "Approved.", (2026, 10, 28)),
    (112, "chloe", "ANNUAL", (2026, 12, 30), (2026, 12, 31), 2, "APPROVED", "", "Approved.", (2026, 10, 20)),
    (113, "alice", "ANNUAL", (2027, 1, 5), (2027, 1, 6), 2, "APPROVED", "", "Approved.", (2026, 10, 10)),
]


class DemoWorldMixin:
    """The demo world: users, sessions and the 13 stored leave records.

    A mixin so it works with TestCase (read tests) and with TransactionTestCase
    (write tests, because business_write() is a durable outer transaction and
    cannot run inside TestCase's wrapping transaction).
    """

    def setUp(self):
        # Freeze the business date so the demo figures stay valid on any day.
        patcher = mock.patch("django.utils.timezone.localdate", return_value=TODAY)
        patcher.start()
        self.addCleanup(patcher.stop)

        self.users = {
            "kevin": make_user(
                "kevin.lau@example.com", role=User.Role.APPROVER, name="Kevin Lau", staff_id="A001"
            ),
            "alice": make_user("alice.chan@example.com", name="Alice Chan", staff_id="S101"),
            "brian": make_user("brian.wong@example.com", name="Brian Wong", staff_id="S102"),
            "chloe": make_user("chloe.lee@example.com", name="Chloe Lee", staff_id="S103"),
        }
        self.clients = {}
        for name, user in self.users.items():
            client = APIClient()
            client.force_login(user)
            self.clients[name] = client
        self.anonymous = APIClient()
        self.build_demo_leave()

    def build_demo_leave(self):
        # bulk_create skips save()/clean(), so historical rows need no rule checks.
        LeaveApplication.objects.bulk_create(
            LeaveApplication(
                id=pk,
                applicant=self.users[who],
                type=leave_type,
                start_date=date(*start),
                end_date=date(*end),
                days=days,
                status=status,
                reason=reason,
                approval_comment=comment,
            )
            for pk, who, leave_type, start, end, days, status, reason, comment, _ in DEMO_LEAVE
        )
        for pk, *_, created in DEMO_LEAVE:
            stamp = datetime(*created, 9, 0, tzinfo=HK)
            LeaveApplication.objects.filter(pk=pk).update(created_at=stamp, updated_at=stamp)

    def get(self, who, path):
        return self.clients[who].get(path)

    def set_status(self, pk, status):
        LeaveApplication.objects.filter(pk=pk).update(status=status)

    def ids(self, response):
        return [item["id"] for item in response.json()["data"]["items"]]


class ReadEndpointTestCase(DemoWorldMixin, TestCase):
    pass


class DashboardTests(ReadEndpointTestCase):
    def test_figures_match_the_demo_world(self):
        expected = {"alice": (7, 2), "brian": (5, 2), "chloe": (10, 0), "kevin": (11, 0)}
        for who, (balance, taken) in expected.items():
            with self.subTest(who=who):
                response = self.get(who, DASHBOARD)
                self.assertEqual(response.status_code, 200)
                data = response.json()["data"]
                self.assertEqual(data["business_date"], "2026-11-02")
                self.assertEqual(data["year"], 2026)
                self.assertEqual(data["annual_leave_quota"], 12)
                self.assertEqual(data["annual_leave_balance"], balance)
                self.assertEqual(data["sick_days_taken"], taken)

    def test_only_the_approver_gets_the_pending_count(self):
        self.assertEqual(self.get("kevin", DASHBOARD).json()["data"]["pending_application_count"], 4)
        for who in ("alice", "brian", "chloe"):
            with self.subTest(who=who):
                self.assertNotIn("pending_application_count", self.get(who, DASHBOARD).json()["data"])

    def test_requires_sign_in(self):
        response = self.anonymous.get(DASHBOARD)
        self.assertEqual(response.status_code, 403)
        self.assertEqual(error_code(response), "not_authenticated")

    def test_responses_are_no_store_including_errors(self):
        self.assertEqual(self.get("alice", DASHBOARD)["Cache-Control"], "no-store")
        self.assertEqual(self.anonymous.get(DASHBOARD)["Cache-Control"], "no-store")

    def test_cancelling_pending_leave_restores_the_balance(self):
        self.set_status(101, "CANCELLED")
        self.assertEqual(self.get("alice", DASHBOARD).json()["data"]["annual_leave_balance"], 10)

    def test_rejecting_restores_but_approving_keeps_the_reservation(self):
        self.set_status(107, "APPROVED")
        self.assertEqual(self.get("brian", DASHBOARD).json()["data"]["annual_leave_balance"], 5)
        self.set_status(107, "REJECTED")
        self.assertEqual(self.get("brian", DASHBOARD).json()["data"]["annual_leave_balance"], 10)

    def test_auto_approved_annual_leave_keeps_its_reservation(self):
        self.set_status(101, "AUTO_APPROVED")
        alice = self.users["alice"]
        self.assertEqual(accounting.annual_balance(alice, 2026), 7)
        self.assertEqual(self.get("alice", DASHBOARD).json()["data"]["annual_leave_balance"], 7)

    def test_next_years_leave_does_not_reduce_this_years_balance(self):
        alice = self.users["alice"]
        self.assertEqual(accounting.annual_balance(alice, 2026), 7)
        self.assertEqual(accounting.annual_balance(alice, 2027), 10)

    def test_pending_sick_leave_counts_only_once_approved(self):
        self.assertEqual(self.get("alice", DASHBOARD).json()["data"]["sick_days_taken"], 2)
        self.set_status(106, "APPROVED")
        self.assertEqual(self.get("alice", DASHBOARD).json()["data"]["sick_days_taken"], 5)

    def test_ongoing_sick_leave_counts_only_elapsed_days(self):
        # Record 103 runs Nov 1-3 and today is Nov 2, so two days have passed.
        self.assertEqual(accounting.sick_days_taken(self.users["alice"], 2026, TODAY), 2)
        self.assertEqual(accounting.sick_days_taken(self.users["alice"], 2026, date(2026, 11, 1)), 1)
        self.assertEqual(accounting.sick_days_taken(self.users["alice"], 2026, date(2026, 12, 1)), 3)

    def test_dashboard_uses_the_same_balance_source_as_submission(self):
        for who, user in self.users.items():
            with self.subTest(who=who):
                shown = self.get(who, DASHBOARD).json()["data"]["annual_leave_balance"]
                self.assertEqual(shown, rules.remaining_quota(user, "ANNUAL", 2026))

    def test_reserved_days_can_exclude_one_record(self):
        alice = self.users["alice"]
        self.assertEqual(rules.reserved_days(alice, "ANNUAL", 2026), 5)
        self.assertEqual(rules.reserved_days(alice, "ANNUAL", 2026, exclude_pk=101), 2)


class HistoryTests(ReadEndpointTestCase):
    def test_lists_only_own_records_newest_created_first(self):
        response = self.get("alice", HISTORY)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.ids(response), [106, 101, 103, 105, 104, 102, 113])
        for item in response.json()["data"]["items"]:
            self.assertEqual(set(item), LEAVE_FIELDS)
            self.assertEqual(item["applicant"], self.users["alice"].pk)

    def test_cancelled_and_all_years_are_included(self):
        ids = self.ids(self.get("alice", HISTORY))
        self.assertIn(105, ids)  # Cancelled
        self.assertIn(113, ids)  # next year

    def test_same_created_time_is_ordered_by_id_descending(self):
        stamp = datetime(2026, 10, 20, 9, 0, tzinfo=HK)
        LeaveApplication.objects.filter(pk=111).update(created_at=stamp)
        self.assertEqual(self.ids(self.get("chloe", HISTORY)), [112, 111])

    def test_approver_history_is_their_own_records_only(self):
        response = self.get("kevin", HISTORY)
        self.assertEqual(self.ids(response), [110])
        item = response.json()["data"]["items"][0]
        self.assertTrue(item["can_edit"] and item["can_cancel"])

    def test_empty_history_is_an_empty_list(self):
        newcomer = make_user("daniel.ho@example.com", name="Daniel Ho", staff_id="S104")
        client = APIClient()
        client.force_login(newcomer)
        self.assertEqual(client.get(HISTORY).json(), {"data": {"items": []}})

    def test_action_flags_follow_status_and_dates(self):
        flags = {
            item["id"]: (item["can_edit"], item["can_cancel"])
            for item in self.get("alice", HISTORY).json()["data"]["items"]
        }
        self.assertEqual(
            flags,
            {
                101: (True, True),  # Pending
                102: (False, True),  # Approved, starts in the future
                103: (False, False),  # Approved, already started
                104: (False, False),  # Rejected
                105: (False, False),  # Cancelled
                106: (True, True),  # Pending, backdated Sick leave
                113: (False, True),  # Approved, starts next year
            },
        )

    def test_approved_leave_starting_today_cannot_be_cancelled(self):
        item = self.get("brian", HISTORY).json()["data"]["items"][-1]
        brian = {i["id"]: i for i in self.get("brian", HISTORY).json()["data"]["items"]}
        self.assertEqual(item["id"], 109)
        self.assertEqual((brian[108]["can_edit"], brian[108]["can_cancel"]), (False, False))

    def test_query_parameters_cannot_widen_the_list(self):
        response = self.get("alice", HISTORY + "?applicant=3&status=PENDING&year=2027")
        self.assertEqual(self.ids(response), [106, 101, 103, 105, 104, 102, 113])

    def test_requires_sign_in_and_is_no_store(self):
        response = self.anonymous.get(HISTORY)
        self.assertEqual(response.status_code, 403)
        self.assertEqual(error_code(response), "not_authenticated")
        self.assertEqual(response["Cache-Control"], "no-store")
        self.assertEqual(self.get("alice", HISTORY)["Cache-Control"], "no-store")


class DetailTests(ReadEndpointTestCase):
    def test_owner_reads_their_record(self):
        response = self.get("alice", f"{HISTORY}101/")
        self.assertEqual(response.status_code, 200)
        data = response.json()["data"]
        self.assertEqual(set(data), LEAVE_FIELDS)
        self.assertEqual((data["id"], data["status"], data["days"]), (101, "PENDING", 3))
        self.assertEqual((data["can_edit"], data["can_cancel"]), (True, True))

    def test_final_state_records_are_still_readable(self):
        for pk in (103, 104, 105):
            with self.subTest(pk=pk):
                response = self.get("alice", f"{HISTORY}{pk}/")
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()["data"]["can_edit"], False)

    def test_someone_elses_record_is_forbidden(self):
        for who in ("brian", "kevin"):  # another Staff member, and the Approver
            with self.subTest(who=who):
                response = self.get(who, f"{HISTORY}101/")
                self.assertEqual(response.status_code, 403)
                self.assertEqual(error_code(response), "permission_denied")

    def test_missing_record_is_not_found(self):
        response = self.get("alice", f"{HISTORY}999/")
        self.assertEqual(response.status_code, 404)
        self.assertEqual(error_code(response), "not_found")

    def test_requires_sign_in_and_errors_are_no_store(self):
        response = self.anonymous.get(f"{HISTORY}101/")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(error_code(response), "not_authenticated")
        self.assertEqual(response["Cache-Control"], "no-store")
        self.assertEqual(self.get("brian", f"{HISTORY}101/")["Cache-Control"], "no-store")
        self.assertEqual(self.get("alice", f"{HISTORY}999/")["Cache-Control"], "no-store")


class EligibilityTests(SimpleTestCase):
    owner = SimpleNamespace(pk=2)
    other = SimpleNamespace(pk=3)

    def leave(self, status, start=date(2026, 11, 10)):
        return SimpleNamespace(applicant_id=2, status=status, start_date=start)

    def test_only_the_owner_of_a_pending_record_can_edit(self):
        self.assertTrue(can_edit(self.leave("PENDING"), self.owner))
        self.assertFalse(can_edit(self.leave("PENDING"), self.other))
        for status in ("APPROVED", "REJECTED", "CANCELLED"):
            self.assertFalse(can_edit(self.leave(status), self.owner))

    def test_pending_leave_is_cancellable_even_after_its_dates(self):
        self.assertTrue(can_cancel(self.leave("PENDING", date(2026, 10, 1)), self.owner, TODAY))

    def test_approved_leave_is_cancellable_only_before_it_starts(self):
        tomorrow, today = date(2026, 11, 3), TODAY
        self.assertTrue(can_cancel(self.leave("APPROVED", tomorrow), self.owner, today))
        self.assertFalse(can_cancel(self.leave("APPROVED", today), self.owner, today))
        self.assertFalse(can_cancel(self.leave("APPROVED", date(2026, 10, 1)), self.owner, today))

    def test_final_states_and_other_users_cannot_cancel(self):
        for status in ("REJECTED", "CANCELLED"):
            self.assertFalse(can_cancel(self.leave(status), self.owner, TODAY))
        self.assertFalse(can_cancel(self.leave("PENDING"), self.other, TODAY))