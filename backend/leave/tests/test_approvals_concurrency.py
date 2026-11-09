"""Competing decisions change an application exactly once.

Mirrors core/tests/test_transactions.py: a file-backed SQLite database and
separate connections in a TransactionTestCase, so the lock taken by
business_write() is really contended.
"""

import threading
from concurrent.futures import ThreadPoolExecutor
from unittest import mock

from django.db import close_old_connections, connection, connections
from django.test import TransactionTestCase
from django.utils import timezone
from rest_framework.exceptions import APIException

from core.transactions import business_write
from leave import decisions, rules
from leave.models import LeaveApplication

from .test_read_endpoints import DemoWorldMixin


class ConcurrentDecisionTests(DemoWorldMixin, TransactionTestCase):
    def race(self, *calls):
        """Run the calls at the same moment on separate connections.

        Each result is "ok" or, when the call was refused, its HTTP status.
        """
        barrier = threading.Barrier(len(calls))

        def run(call):
            close_old_connections()
            try:
                barrier.wait(timeout=10)
                try:
                    call()
                    return "ok"
                except APIException as exc:
                    return exc.status_code
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=len(calls)) as pool:
            futures = [pool.submit(run, call) for call in calls]
            return sorted((future.result(timeout=15) for future in futures), key=str)

    def revision(self, pk):
        return LeaveApplication.objects.get(pk=pk).updated_at

    def approve(self, pk):
        reviewed = self.revision(pk)
        return lambda: decisions.decide(pk, "APPROVED", "Enjoy.", reviewed)

    def reject(self, pk):
        reviewed = self.revision(pk)
        return lambda: decisions.decide(pk, "REJECTED", "No cover.", reviewed)

    def test_a_racing_edit_is_never_approved_unseen(self):
        """Whichever commits first, an approval never lands on edited details."""

        def edit():
            with business_write():
                changed = LeaveApplication.objects.filter(pk=107, status="PENDING").update(
                    reason="Edited.", updated_at=timezone.now()
                )
                if not changed:
                    raise decisions.state_conflict()

        self.assertEqual(self.race(self.approve(107), edit), [409, "ok"])
        record = LeaveApplication.objects.get(pk=107)
        if record.status == "APPROVED":
            self.assertEqual(record.reason, "Family trip.")
        else:
            self.assertEqual((record.status, record.reason), ("PENDING", "Edited."))

    def test_two_approvals_of_one_application_apply_once(self):
        self.assertNotEqual(connection.settings_dict["NAME"], ":memory:")
        self.assertEqual(self.race(self.approve(101), self.approve(101)), [409, "ok"])
        self.assertEqual(LeaveApplication.objects.get(pk=101).status, "APPROVED")

    def test_two_rejections_release_the_balance_once(self):
        brian = self.users["brian"]
        self.assertEqual(rules.remaining_quota(brian, "ANNUAL", 2026), 5)
        self.assertEqual(self.race(self.reject(107), self.reject(107)), [409, "ok"])
        self.assertEqual(LeaveApplication.objects.get(pk=107).status, "REJECTED")
        self.assertEqual(rules.remaining_quota(brian, "ANNUAL", 2026), 10)

    def test_approve_and_reject_race_leaves_one_consistent_outcome(self):
        brian = self.users["brian"]
        self.assertEqual(self.race(self.approve(107), self.reject(107)), [409, "ok"])
        status = LeaveApplication.objects.get(pk=107).status
        self.assertIn(status, ("APPROVED", "REJECTED"))
        # Approval keeps the reservation; rejection releases it, exactly once.
        expected = 10 if status == "REJECTED" else 5
        self.assertEqual(rules.remaining_quota(brian, "ANNUAL", 2026), expected)

    def test_the_decision_response_is_read_inside_the_transaction(self):
        """A valid cancellation that commits right after the decision must not
        change what the decision returns.

        The competing cancel starts when the decision reads its result. Read
        inside the transaction, the cancel waits for the write lock and the
        response says APPROVED; read after the commit, the cancel has already
        finished and the response would say CANCELLED.
        """
        started = []

        def cancel():
            close_old_connections()
            try:
                with business_write():
                    LeaveApplication.objects.filter(pk=101, status="APPROVED").update(
                        status="CANCELLED"
                    )
            finally:
                connections.close_all()

        real_select_related = LeaveApplication.objects.select_related

        def compete_then_read(*args, **kwargs):
            thread = threading.Thread(target=cancel)
            thread.start()
            thread.join(timeout=1)  # still blocked on the lock if the read is inside
            started.append(thread)
            return real_select_related(*args, **kwargs)

        with mock.patch.object(
            LeaveApplication.objects, "select_related", side_effect=compete_then_read
        ):
            decided = decisions.decide(101, "APPROVED", "", self.revision(101))
        started[0].join(timeout=15)

        self.assertEqual(decided.status, "APPROVED")
        self.assertEqual(decided.approval_comment, "")
        # The cancellation was valid and applies afterwards.
        self.assertEqual(LeaveApplication.objects.get(pk=101).status, "CANCELLED")