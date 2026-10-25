"""Exercise the shared transaction pattern without implementing leave features."""

from concurrent.futures import ThreadPoolExecutor
import threading

from django.db import close_old_connections, connection, connections
from django.test import TransactionTestCase

from core.transactions import business_write


class BusinessWriteTests(TransactionTestCase):
    def setUp(self):
        with connection.cursor() as cursor:
            cursor.execute(
                "CREATE TABLE foundation_write_probe (id INTEGER PRIMARY KEY, remaining INTEGER, status TEXT)"
            )
            cursor.execute(
                "INSERT INTO foundation_write_probe VALUES (1, 5, 'PENDING')"
            )

    def tearDown(self):
        with connection.cursor() as cursor:
            cursor.execute("DROP TABLE foundation_write_probe")

    def compete(self, operation):
        barrier = threading.Barrier(2)

        def run():
            close_old_connections()
            try:
                barrier.wait(timeout=10)
                with business_write():
                    return operation()
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            futures = [pool.submit(run) for _ in range(2)]
            return [future.result(timeout=15) for future in futures]

    def test_competing_reservations_cannot_overspend(self):
        self.assertNotEqual(connection.settings_dict["NAME"], ":memory:")

        def reserve():
            with connection.cursor() as cursor:
                cursor.execute(
                    "SELECT remaining FROM foundation_write_probe WHERE id=1"
                )
                remaining = cursor.fetchone()[0]
                if remaining < 4:
                    return False
                cursor.execute(
                    "UPDATE foundation_write_probe SET remaining=%s WHERE id=1",
                    [remaining - 4],
                )
                return True

        self.assertEqual(sorted(self.compete(reserve)), [False, True])
        with connection.cursor() as cursor:
            cursor.execute("SELECT remaining FROM foundation_write_probe")
            self.assertEqual(cursor.fetchone()[0], 1)

    def test_competing_transitions_adjust_once(self):
        def cancel():
            with connection.cursor() as cursor:
                cursor.execute(
                    "UPDATE foundation_write_probe SET status='CANCELLED' WHERE id=1 AND status='PENDING'"
                )
                changed = cursor.rowcount
                if changed:
                    cursor.execute(
                        "UPDATE foundation_write_probe SET remaining=remaining+4 WHERE id=1"
                    )
                return changed

        self.assertEqual(sorted(self.compete(cancel)), [0, 1])
        with connection.cursor() as cursor:
            cursor.execute("SELECT remaining FROM foundation_write_probe")
            self.assertEqual(cursor.fetchone()[0], 9)

    def test_failure_rolls_back_the_entire_operation(self):
        with self.assertRaises(RuntimeError):
            with business_write():
                with connection.cursor() as cursor:
                    cursor.execute("UPDATE foundation_write_probe SET remaining=0")
                raise RuntimeError("Controlled failure")
        with connection.cursor() as cursor:
            cursor.execute("SELECT remaining FROM foundation_write_probe")
            self.assertEqual(cursor.fetchone()[0], 5)
