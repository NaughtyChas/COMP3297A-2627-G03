"""Create the accounts and leave records that the live demo memo requires."""

from datetime import date, datetime

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from leave.models import LeaveApplication

from .seed_demo import DEMO_PASSWORD

APPROVER = dict(
    email="approver@example.com",
    name="Morgan Chan",
    birthday=date(1982, 6, 15),
    staff_id="STF-0001",
    department="Human Resources",
    year_joined=2012,
)
STAFF = (
    dict(
        email="alex@example.com",
        name="Alex",
        birthday=date(1994, 2, 18),
        staff_id="STF-1001",
        department="Engineering",
        year_joined=2020,
    ),
    dict(
        email="bianca@example.com",
        name="Bianca",
        birthday=date(1996, 9, 3),
        staff_id="STF-1002",
        department="Marketing",
        year_joined=2022,
    ),
    # For anything shown outside the memo's flow, which must not touch Alex or Bianca.
    dict(
        email="chris@example.com",
        name="Chris",
        birthday=date(1991, 12, 1),
        staff_id="STF-1003",
        department="Finance",
        year_joined=2018,
    ),
)
# (applicant email, type, start, end, reason, status, created, decided)
LEAVE = (
    ("alex@example.com", "ANNUAL", "2026-11-07", "2026-11-08", "", "APPROVED", "2026-10-26", "2026-10-27"),
    ("alex@example.com", "ANNUAL", "2026-11-12", "2026-11-14", "Family travel", "APPROVED", "2026-10-28", "2026-10-29"),
    ("bianca@example.com", "ANNUAL", "2026-11-20", "2026-11-20", "Personal appointment", "PENDING", "2026-11-03", "2026-11-03"),
    ("bianca@example.com", "SICK", "2026-10-31", "2026-10-31", "", "APPROVED", "2026-11-02", "2026-11-02"),
)


def _timestamp(day):
    return datetime.fromisoformat(f"{day}T09:00:00+08:00")


class Command(BaseCommand):
    help = (
        "Load the live demo memo's data into an empty database. Local use only: "
        "DEBUG must be True. To reset, start again from an empty database."
    )

    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("seed_live_demo is for local use only; DEBUG must be True.")
        User = get_user_model()
        if User.objects.exists():
            raise CommandError(
                "seed_live_demo needs an empty database, so the demo starts from the "
                "memo's data exactly. Use a new database file."
            )

        with transaction.atomic():
            User.objects.ensure_approver(password=DEMO_PASSWORD, **APPROVER)
            users = {
                profile["email"]: User.objects.create_user(
                    password=DEMO_PASSWORD, role=User.Role.STAFF, **profile
                )
                for profile in STAFF
            }
            for email, type, start, end, reason, status, created, decided in LEAVE:
                leave = LeaveApplication(
                    applicant=users[email],
                    type=type,
                    start_date=date.fromisoformat(start),
                    end_date=date.fromisoformat(end),
                    reason=reason,
                    status=status,
                )
                leave.save(force_insert=True)
                LeaveApplication.objects.filter(pk=leave.pk).update(
                    created_at=_timestamp(created), updated_at=_timestamp(decided)
                )

        for profile in (APPROVER, *STAFF):
            self.stdout.write(f"Created: {profile['name']} <{profile['email']}> ({profile['staff_id']}).")
        self.stdout.write(f"Created {len(LEAVE)} leave records for Alex and Bianca.")
        self.stdout.write(f"Password for every account: {DEMO_PASSWORD}")
