"""The v1.1 migration keeps existing rows and their manual states.

The leave app is rolled back to its v1.0 schema, rows are inserted with raw SQL
(so the test does not depend on the v1.1 model), the migration is applied, and
every row must be unchanged. Create the migration with this exact name:

    python manage.py makemigrations leave -n v1_1_special_and_auto_approved
"""

from datetime import date

from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.db.migrations.loader import MigrationLoader
from django.test import TransactionTestCase

from accounts.tests.test_auth_api import make_user
from leave.models import LeaveApplication

MIGRATION_SUFFIX = "v1_1_special_and_auto_approved"

# id, type, status: one of each historical state, both v1.0 types.
V10_ROWS = (
    (1, "ANNUAL", "PENDING"),
    (2, "ANNUAL", "APPROVED"),
    (3, "SICK", "APPROVED"),
    (4, "ANNUAL", "REJECTED"),
    (5, "SICK", "CANCELLED"),
)


class V11MigrationTests(TransactionTestCase):
    def test_upgrade_preserves_rows_and_manual_states(self):
        loader = MigrationLoader(connection)
        target = next(
            key
            for key in loader.disk_migrations
            if key[0] == "leave" and key[1].endswith(MIGRATION_SUFFIX)
        )
        before = next(
            dep for dep in loader.disk_migrations[target].dependencies if dep[0] == "leave"
        )
        latest = MigrationExecutor(connection).loader.graph.leaf_nodes()
        # Whatever happens below, leave the test database fully migrated.
        self.addCleanup(lambda: MigrationExecutor(connection).migrate(latest))

        MigrationExecutor(connection).migrate([before])
        user = make_user("staff@company.com")
        table = LeaveApplication._meta.db_table
        with connection.cursor() as cursor:
            for pk, leave_type, status in V10_ROWS:
                cursor.execute(
                    f"INSERT INTO {table} (id, applicant_id, type, start_date, end_date, days, "
                    "reason, status, approval_comment, created_at, updated_at) "
                    "VALUES (%s, %s, %s, '2026-11-10', '2026-11-11', 2, 'Kept.', %s, 'Note.', "
                    "'2026-10-01 09:00:00', '2026-10-02 09:00:00')",
                    [pk, user.pk, leave_type, status],
                )

        MigrationExecutor(connection).migrate([target])

        rows = {leave.pk: leave for leave in LeaveApplication.objects.all()}
        self.assertEqual(set(rows), {pk for pk, _, _ in V10_ROWS})
        for pk, leave_type, status in V10_ROWS:
            leave = rows[pk]
            self.assertEqual((leave.type, leave.status), (leave_type, status))
            self.assertEqual((leave.start_date, leave.end_date, leave.days), (date(2026, 11, 10), date(2026, 11, 11), 2))
            self.assertEqual((leave.reason, leave.approval_comment), ("Kept.", "Note."))
            self.assertEqual(leave.applicant_id, user.pk)
        # Manual Approved stays distinct from the new automatic state.
        self.assertEqual(LeaveApplication.objects.filter(status="AUTO_APPROVED").count(), 0)

        # The new values are usable after the upgrade.
        LeaveApplication.objects.create(
            applicant=user,
            type="SPECIAL",
            start_date=date(2026, 12, 1),
            end_date=date(2026, 12, 1),
            reason="Birthday",
        )
        LeaveApplication.objects.create(
            applicant=user,
            type="ANNUAL",
            start_date=date(2026, 12, 8),
            end_date=date(2026, 12, 9),
            status="AUTO_APPROVED",
        )