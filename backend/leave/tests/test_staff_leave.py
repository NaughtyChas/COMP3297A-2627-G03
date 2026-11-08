from django.db import connection
from django.test.utils import CaptureQueriesContext

from accounts.models import User
from accounts.tests.test_auth_api import error_code
from leave import queries

from .test_read_endpoints import DASHBOARD, LEAVE_FIELDS, ReadEndpointTestCase

STAFF_LEAVE = "/api/staff-leave/"
SUMMARY_FIELDS = {"id", "name", "staff_id", "department"}


def on(day):
    return f"{STAFF_LEAVE}?date={day}"


class StaffLeaveTests(ReadEndpointTestCase):
    def items(self, who, day):
        return self.get(who, on(day)).json()["data"]["items"]

    def test_records_for_a_date_match_the_demo_world(self):
        expected = {
            "2026-11-10": [101, 105, 111],
            "2026-11-16": [104, 107],
            "2026-11-05": [110],
            "2026-11-30": [],
        }
        for day, ids in expected.items():
            with self.subTest(day=day):
                response = self.get("kevin", on(day))
                self.assertEqual(response.status_code, 200)
                self.assertEqual(self.ids(response), ids)
                self.assertEqual(response.json()["data"]["date"], day)

    def test_every_stored_status_is_returned(self):
        statuses = {item["status"] for item in self.items("kevin", "2026-11-10")}
        self.assertEqual(statuses, {"PENDING", "CANCELLED", "APPROVED"})
        rejected = [item["status"] for item in self.items("kevin", "2026-11-16")]
        self.assertIn("REJECTED", rejected)

    def test_the_period_is_inclusive_at_both_ends(self):
        # Record 101 covers Nov 10 to Nov 12.
        for day, present in (
            ("2026-11-09", False),
            ("2026-11-10", True),
            ("2026-11-12", True),
            ("2026-11-13", False),
        ):
            with self.subTest(day=day):
                self.assertEqual(101 in self.ids(self.get("kevin", on(day))), present)

    def test_selection_is_by_leave_date_not_submission_date(self):
        # Record 106 was submitted on Nov 2 but covers Oct 24 to 26.
        self.assertEqual(self.ids(self.get("kevin", on("2026-10-25"))), [106])
        self.assertEqual(self.ids(self.get("kevin", on("2026-11-02"))), [103, 108])

    def test_the_approvers_own_applications_are_included(self):
        items = self.items("kevin", "2026-11-05")
        self.assertEqual([item["id"] for item in items], [110])
        self.assertEqual(items[0]["applicant"], self.users["kevin"].pk)
        self.assertEqual(items[0]["applicant_summary"]["name"], "Kevin Lau")

    def test_each_item_is_a_leave_object_plus_the_applicant_summary(self):
        users = {user.pk: user for user in self.users.values()}
        for item in self.items("kevin", "2026-11-10"):
            self.assertEqual(set(item), LEAVE_FIELDS | {"applicant_summary"})
            summary = item["applicant_summary"]
            self.assertEqual(set(summary), SUMMARY_FIELDS)
            self.assertEqual(summary["id"], item["applicant"])
            person = users[item["applicant"]]
            self.assertEqual(
                summary,
                {
                    "id": person.pk,
                    "name": person.name,
                    "staff_id": person.staff_id,
                    "department": person.department,
                },
            )

    def test_the_summary_shows_current_details_not_a_snapshot(self):
        User.objects.filter(pk=self.users["alice"].pk).update(department="Research")
        by_id = {item["id"]: item for item in self.items("kevin", "2026-11-10")}
        self.assertEqual(by_id[101]["applicant_summary"]["department"], "Research")

    def test_action_flags_belong_to_the_viewer(self):
        for item in self.items("kevin", "2026-11-10"):  # other people's records
            self.assertEqual((item["can_edit"], item["can_cancel"]), (False, False))
        own = self.items("kevin", "2026-11-05")[0]  # Kevin's own Pending record
        self.assertEqual((own["can_edit"], own["can_cancel"]), (True, True))

    def test_any_calendar_date_is_allowed(self):
        self.assertEqual(self.ids(self.get("kevin", on("2027-01-05"))), [113])
        self.assertEqual(self.ids(self.get("kevin", on("2020-01-01"))), [])

    def test_results_are_ordered_by_start_date_then_id(self):
        self.assertEqual(self.ids(self.get("kevin", on("2026-11-16"))), [104, 107])
        self.assertEqual(self.ids(self.get("kevin", on("2026-11-10"))), [101, 105, 111])

    def test_other_query_parameters_are_ignored(self):
        response = self.clients["kevin"].get(
            STAFF_LEAVE, {"date": "2026-11-10", "status": "APPROVED", "applicant": 2}
        )
        self.assertEqual(self.ids(response), [101, 105, 111])

    def test_the_query_count_does_not_grow_with_the_number_of_records(self):
        def count(day):
            with CaptureQueriesContext(connection) as captured:
                self.get("kevin", on(day))
            return len(captured)

        self.assertEqual(count("2026-11-10"), count("2026-11-05"))


class StaffLeaveValidationTests(ReadEndpointTestCase):
    def assertBadDate(self, response):
        self.assertEqual(response.status_code, 400)
        self.assertEqual(error_code(response), "validation_error")
        self.assertIn("date", response.json()["error"]["fields"])

    def test_a_missing_date_is_rejected(self):
        self.assertBadDate(self.get("kevin", STAFF_LEAVE))

    def test_a_repeated_date_is_rejected(self):
        response = self.clients["kevin"].get(
            STAFF_LEAVE, {"date": ["2026-11-10", "2026-11-11"]}
        )
        self.assertBadDate(response)

    def test_blank_malformed_and_impossible_dates_are_rejected(self):
        for value in (
            "",
            "2026-11-1",
            "20261110",
            "2026-13-01",
            "2026-02-30",
            "not-a-date",
            "2026-11-10T00:00:00",
            "0000-01-01",
        ):
            with self.subTest(date=value):
                self.assertBadDate(self.clients["kevin"].get(STAFF_LEAVE, {"date": value}))


class StaffLeaveAccessTests(ReadEndpointTestCase):
    def test_staff_are_refused_before_the_date_is_checked(self):
        for who in ("alice", "brian", "chloe"):
            with self.subTest(who=who):
                response = self.clients[who].get(STAFF_LEAVE, {"date": "garbage"})
                self.assertEqual(response.status_code, 403)
                self.assertEqual(error_code(response), "permission_denied")

    def test_anonymous_requests_are_not_authenticated(self):
        response = self.anonymous.get(STAFF_LEAVE, {"date": "garbage"})
        self.assertEqual(response.status_code, 403)
        self.assertEqual(error_code(response), "not_authenticated")

    def test_every_response_is_no_store(self):
        self.assertEqual(self.get("kevin", on("2026-11-10"))["Cache-Control"], "no-store")
        self.assertEqual(self.get("kevin", STAFF_LEAVE)["Cache-Control"], "no-store")
        self.assertEqual(self.get("alice", on("2026-11-10"))["Cache-Control"], "no-store")
        self.assertEqual(self.anonymous.get(on("2026-11-10"))["Cache-Control"], "no-store")


class PendingDefinitionTests(ReadEndpointTestCase):
    def test_the_queue_is_every_pending_record_earliest_start_first(self):
        queue = [leave.pk for leave in queries.pending_applications()]
        self.assertEqual(queue, [106, 110, 101, 107])

    def test_the_dashboard_count_equals_the_queue_length(self):
        shown = self.get("kevin", DASHBOARD).json()["data"]["pending_application_count"]
        self.assertEqual(shown, queries.pending_applications().count())
        self.set_status(101, "APPROVED")
        shown = self.get("kevin", DASHBOARD).json()["data"]["pending_application_count"]
        self.assertEqual(shown, queries.pending_applications().count())
        self.assertEqual(shown, 3)