from datetime import date, datetime, timedelta, timezone

from django.test import TransactionTestCase
from rest_framework.test import APIClient

from accounts.tests.test_auth_api import error_code
from leave.models import LeaveApplication

from .test_read_endpoints import DASHBOARD, HISTORY, LEAVE_FIELDS, DemoWorldMixin

APPROVALS = "/api/approvals/"


class ApprovalTestCase(DemoWorldMixin, TransactionTestCase):
    """business_write() is a durable outer transaction, so these tests cannot
    run inside TestCase's wrapping transaction."""

    def queue(self, who="kevin"):
        return self.get(who, APPROVALS)

    def revision(self, pk):
        """What the queue would have shown for this record just now."""
        record = LeaveApplication.objects.filter(pk=pk).first()
        return record.updated_at.isoformat() if record else "2026-11-02T10:00:00+08:00"

    def decide(self, pk, decision="APPROVED", comment=None, who="kevin", **body):
        payload = {"decision": decision, "reviewed_updated_at": self.revision(pk), **body}
        if comment is not None:
            payload["comment"] = comment
        return self.clients[who].post(f"{HISTORY}{pk}/decision/", payload, format="json")

    def balance(self, who):
        return self.get(who, DASHBOARD).json()["data"]["annual_leave_balance"]

    def record(self, pk):
        return LeaveApplication.objects.get(pk=pk)

    def assertCode(self, response, status, code):
        self.assertEqual(response.status_code, status)
        self.assertEqual(error_code(response), code)


class QueueTests(ApprovalTestCase):
    def test_every_pending_record_earliest_start_first(self):
        response = self.queue()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.ids(response), [106, 110, 101, 107])

    def test_items_are_leave_objects_with_the_applicant_summary(self):
        for item in self.queue().json()["data"]["items"]:
            self.assertEqual(set(item), LEAVE_FIELDS | {"applicant_summary"})
            self.assertEqual(item["applicant_summary"]["id"], item["applicant"])
            self.assertEqual(
                set(item["applicant_summary"]), {"id", "name", "staff_id", "department"}
            )

    def test_flags_belong_to_the_approver(self):
        flags = {
            item["id"]: (item["can_edit"], item["can_cancel"])
            for item in self.queue().json()["data"]["items"]
        }
        self.assertEqual(
            flags,
            {106: (False, False), 110: (True, True), 101: (False, False), 107: (False, False)},
        )

    def test_the_approvers_own_application_is_included(self):
        self.assertIn(110, self.ids(self.queue()))

    def test_empty_queue(self):
        for pk in (106, 110, 101, 107):
            self.set_status(pk, "CANCELLED")
        self.assertEqual(self.queue().json(), {"data": {"items": []}})

    def test_staff_are_refused(self):
        for who in ("alice", "brian"):
            with self.subTest(who=who):
                self.assertCode(self.queue(who), 403, "permission_denied")

    def test_anonymous_is_not_authenticated(self):
        self.assertCode(self.anonymous.get(APPROVALS), 403, "not_authenticated")

    def test_responses_are_no_store_including_errors(self):
        self.assertEqual(self.queue()["Cache-Control"], "no-store")
        self.assertEqual(self.queue("alice")["Cache-Control"], "no-store")
        self.assertEqual(self.anonymous.get(APPROVALS)["Cache-Control"], "no-store")

    def test_the_queue_and_the_dashboard_count_agree_after_a_decision(self):
        self.decide(101)
        self.assertEqual(self.ids(self.queue()), [106, 110, 107])
        count = self.get("kevin", DASHBOARD).json()["data"]["pending_application_count"]
        self.assertEqual(count, 3)


class ReviewedRevisionTests(ApprovalTestCase):
    """A decision applies only to the details the Approver actually reviewed."""

    def queue_item(self, pk):
        return next(item for item in self.queue().json()["data"]["items"] if item["id"] == pk)

    def edit(self, pk, who="alice", **fields):
        response = self.clients[who].patch(f"{HISTORY}{pk}/", fields, format="json")
        self.assertEqual(response.status_code, 200)
        return response

    def test_the_timestamp_from_the_queue_is_accepted(self):
        # A real edit stores microseconds; they must survive the round trip.
        LeaveApplication.objects.filter(pk=101).update(
            updated_at=datetime(2026, 11, 1, 1, 2, 3, 123456, tzinfo=timezone.utc)
        )
        reviewed = self.queue_item(101)["updated_at"]
        self.assertIn(".123456", reviewed)
        self.assertEqual(self.decide(101, reviewed_updated_at=reviewed).status_code, 200)
        self.assertEqual(self.record(101).status, "APPROVED")

    def test_the_same_moment_in_another_offset_is_accepted(self):
        moment = self.record(101).updated_at.astimezone(timezone.utc).isoformat()
        self.assertEqual(self.decide(101, reviewed_updated_at=moment).status_code, 200)

    def test_a_decision_after_the_applicant_edited_is_refused(self):
        reviewed = self.queue_item(101)["updated_at"]
        self.edit(101, start_date="2026-11-23", end_date="2026-11-27", reason="Longer trip.")
        edited = self.record(101)
        for decision in ("APPROVED", "REJECTED"):
            with self.subTest(decision=decision):
                response = self.decide(
                    101, decision, comment="Fine.", reviewed_updated_at=reviewed
                )
                self.assertCode(response, 409, "application_changed")
                self.assertEqual(response["Cache-Control"], "no-store")
                after = self.record(101)
                self.assertEqual((after.status, after.approval_comment), ("PENDING", ""))
                self.assertEqual(after.updated_at, edited.updated_at)
                self.assertEqual((after.start_date, after.days), (date(2026, 11, 23), 5))

    def test_the_latest_details_can_be_decided_after_the_refusal(self):
        reviewed = self.queue_item(101)["updated_at"]
        self.edit(101, reason="Longer trip.")
        self.assertCode(self.decide(101, reviewed_updated_at=reviewed), 409, "application_changed")
        response = self.decide(101, reviewed_updated_at=self.queue_item(101)["updated_at"])
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["data"]["reason"], "Longer trip.")

    def test_a_newer_timestamp_than_stored_is_refused_too(self):
        later = self.record(101).updated_at + timedelta(seconds=1)
        self.assertCode(
            self.decide(101, reviewed_updated_at=later.isoformat()), 409, "application_changed"
        )

    def test_the_state_is_checked_before_the_revision(self):
        self.assertCode(
            self.decide(102, reviewed_updated_at="2020-01-01T00:00:00+08:00"), 409, "state_conflict"
        )

    def test_the_revision_is_checked_before_the_comment_rule(self):
        self.assertCode(
            self.decide(107, reviewed_updated_at="2020-01-01T00:00:00+08:00"),
            409,
            "application_changed",
        )


class DecisionTests(ApprovalTestCase):
    def test_short_leave_can_be_decided_without_a_comment(self):
        before = self.record(101)
        response = self.decide(101)
        self.assertEqual(response.status_code, 200)
        data = response.json()["data"]
        self.assertEqual(set(data), LEAVE_FIELDS | {"applicant_summary"})
        self.assertEqual((data["status"], data["approval_comment"]), ("APPROVED", ""))
        self.assertEqual(data["applicant_summary"]["name"], "Alice Chan")
        self.assertEqual((data["can_edit"], data["can_cancel"]), (False, False))
        after = self.record(101)
        self.assertGreater(after.updated_at, before.updated_at)
        for field in ("applicant_id", "type", "start_date", "end_date", "days", "reason"):
            self.assertEqual(getattr(after, field), getattr(before, field))

    def test_the_comment_is_trimmed(self):
        response = self.decide(101, comment="  Looks good.  ")
        self.assertEqual(response.json()["data"]["approval_comment"], "Looks good.")

    def test_unknown_fields_are_ignored(self):
        response = self.decide(
            101, status="REJECTED", start_date="2030-01-01", applicant=3, approval_comment="x"
        )
        self.assertEqual(response.status_code, 200)
        after = self.record(101)
        self.assertEqual(after.status, "APPROVED")
        self.assertEqual((after.start_date, after.approval_comment), (date(2026, 11, 10), ""))

    def test_approval_keeps_the_reservation(self):
        self.assertEqual(self.balance("brian"), 5)
        self.assertEqual(self.decide(107, comment="Enjoy.").status_code, 200)
        self.assertEqual(self.balance("brian"), 5)

    def test_rejection_restores_the_balance_once(self):
        self.assertEqual(self.balance("brian"), 5)
        self.assertEqual(self.decide(107, "REJECTED", comment="No cover.").status_code, 200)
        self.assertEqual(self.balance("brian"), 10)
        # A repeated rejection is refused and cannot release anything again.
        self.assertCode(self.decide(107, "REJECTED", comment="No cover."), 409, "state_conflict")
        self.assertEqual(self.balance("brian"), 10)

    def test_long_leave_needs_a_comment_for_approval_and_rejection(self):
        for decision in ("APPROVED", "REJECTED"):
            for comment in (None, "", "   "):
                with self.subTest(decision=decision, comment=comment):
                    response = self.decide(107, decision, comment)
                    self.assertEqual(response.status_code, 400)
                    self.assertEqual(error_code(response), "validation_error")
                    self.assertIn("comment", response.json()["error"]["fields"])
                    self.assertEqual(self.record(107).status, "PENDING")
        self.assertEqual(self.balance("brian"), 5)

    def test_a_refused_decision_changes_nothing(self):
        before = self.record(107)
        self.decide(107)
        after = self.record(107)
        self.assertEqual((after.status, after.approval_comment), ("PENDING", ""))
        self.assertEqual(after.updated_at, before.updated_at)

    def test_exactly_four_days_needs_no_comment(self):
        LeaveApplication.objects.bulk_create(
            [
                LeaveApplication(
                    id=120,
                    applicant=self.users["brian"],
                    type="ANNUAL",
                    start_date=date(2026, 11, 24),
                    end_date=date(2026, 11, 27),
                    days=4,
                    status="PENDING",
                )
            ]
        )
        self.assertEqual(self.decide(120).status_code, 200)

    def test_the_approver_can_decide_their_own_application(self):
        response = self.decide(110)
        self.assertEqual(response.status_code, 200)
        data = response.json()["data"]
        self.assertEqual(data["status"], "APPROVED")
        self.assertEqual((data["can_edit"], data["can_cancel"]), (False, True))
        self.assertEqual(self.balance("kevin"), 11)

    def test_stale_decisions_are_refused(self):
        self.assertEqual(self.decide(101).status_code, 200)
        self.assertCode(self.decide(101), 409, "state_conflict")
        self.assertCode(self.decide(101, "REJECTED"), 409, "state_conflict")
        after = self.record(101)
        self.assertEqual((after.status, after.approval_comment), ("APPROVED", ""))
        for pk in (102, 104, 105):  # already Approved, Rejected and Cancelled
            with self.subTest(pk=pk):
                self.assertCode(self.decide(pk), 409, "state_conflict")

    def test_the_state_is_checked_before_the_comment_rule(self):
        self.set_status(107, "APPROVED")
        self.assertCode(self.decide(107), 409, "state_conflict")

    def test_field_validation(self):
        url = f"{HISTORY}101/decision/"
        client = self.clients["kevin"]
        revision = {"reviewed_updated_at": self.revision(101)}
        for body, field in (
            ({**revision}, "decision"),
            ({**revision, "decision": "approved"}, "decision"),
            ({**revision, "decision": "CANCELLED"}, "decision"),
            ({**revision, "decision": None}, "decision"),
            ({**revision, "decision": "APPROVED", "comment": None}, "comment"),
            ({**revision, "decision": "APPROVED", "comment": "x" * 1001}, "comment"),
            ({"decision": "APPROVED"}, "reviewed_updated_at"),
            ({"decision": "APPROVED", "reviewed_updated_at": None}, "reviewed_updated_at"),
            ({"decision": "APPROVED", "reviewed_updated_at": ""}, "reviewed_updated_at"),
            ({"decision": "APPROVED", "reviewed_updated_at": "yesterday"}, "reviewed_updated_at"),
            ({"decision": "APPROVED", "reviewed_updated_at": 123}, "reviewed_updated_at"),
            ({"decision": "APPROVED", "reviewed_updated_at": True}, "reviewed_updated_at"),
        ):
            with self.subTest(body=body):
                response = client.post(url, body, format="json")
                self.assertEqual(response.status_code, 400)
                self.assertEqual(error_code(response), "validation_error")
                self.assertIn(field, response.json()["error"]["fields"])
        self.assertEqual(self.record(101).status, "PENDING")

    def test_a_non_string_comment_is_rejected_not_converted(self):
        # Record 107 is five days long: a converted "123" would have approved it.
        for comment in (123, 0, 1.5, True, ["x"], {"a": 1}):
            with self.subTest(comment=comment):
                response = self.decide(107, "APPROVED", comment)
                self.assertEqual(response.status_code, 400)
                self.assertEqual(error_code(response), "validation_error")
                self.assertIn("comment", response.json()["error"]["fields"])
                self.assertEqual(self.record(107).status, "PENDING")

    def test_a_missing_record_is_not_found(self):
        self.assertCode(self.decide(999), 404, "not_found")

    def test_staff_are_refused_before_any_lookup(self):
        self.assertCode(self.decide(101, who="alice"), 403, "permission_denied")  # own record
        self.assertCode(self.decide(999, who="alice"), 403, "permission_denied")  # missing
        self.assertEqual(self.record(101).status, "PENDING")

    def test_anonymous_requests_are_not_authenticated(self):
        response = self.anonymous.post(
            f"{HISTORY}101/decision/", {"decision": "APPROVED"}, format="json"
        )
        self.assertCode(response, 403, "not_authenticated")

    def test_writes_require_a_csrf_token(self):
        client = APIClient(enforce_csrf_checks=True)
        client.force_login(self.users["kevin"])
        response = client.post(
            f"{HISTORY}101/decision/", {"decision": "APPROVED"}, format="json"
        )
        self.assertCode(response, 403, "csrf_failed")
        self.assertEqual(self.record(101).status, "PENDING")

    def test_only_post_is_allowed(self):
        self.assertEqual(self.get("kevin", f"{HISTORY}101/decision/").status_code, 405)

    def test_responses_are_no_store_including_errors(self):
        self.assertEqual(self.decide(101)["Cache-Control"], "no-store")
        self.assertEqual(self.decide(101)["Cache-Control"], "no-store")  # 409
        self.assertEqual(self.decide(999)["Cache-Control"], "no-store")  # 404
        self.assertEqual(self.decide(107)["Cache-Control"], "no-store")  # 400
        self.assertEqual(self.decide(106, who="alice")["Cache-Control"], "no-store")  # 403