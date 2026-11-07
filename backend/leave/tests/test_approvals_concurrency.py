"""Competing decisions change an application exactly once.

Mirrors core/tests/test_transactions.py: a file-backed SQLite database and
separate connections in a TransactionTestCase, so the lock taken by
business_write() is really contended.
"""

import threading
from concurrent.futures import ThreadPoolExecutor

from django.db import close_old_connections, connection, connections
from django.test import TransactionTestCase
from rest_framework.exceptions import APIException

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

    def approve(self, pk):
        return lambda: decisions.decide(pk, "APPROVED", "Enjoy.")

    def reject(self, pk):
        return lambda: decisions.decide(pk, "REJECTED", "No cover.")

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