"""Create the fictional accounts and leave records for local walkthroughs."""

from datetime import date

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db import IntegrityError, transaction

from leave.demo import create_demo_leave

DEMO_PASSWORD = "Cedar!River9-Lantern"
DEMO_ACCOUNTS = (
    dict(
        email="kevin.lau@example.com",
        name="Kevin Lau",
        birthday=date(1987, 4, 12),
        staff_id="A001",
        department="Management",
        year_joined=2015,
    ),
    dict(
        email="alice.chan@example.com",
        name="Alice Chan",
        birthday=date(1995, 3, 14),
        staff_id="S101",
        department="Engineering",
        year_joined=2021,
    ),
    dict(
        email="brian.wong@example.com",
        name="Brian Wong",
        birthday=date(1992, 7, 8),
        staff_id="S102",
        department="Operations",
        year_joined=2019,
    ),
    dict(
        email="chloe.lee@example.com",
        name="Chloe Lee",
        birthday=date(1997, 10, 22),
        staff_id="S103",
        department="Finance",
        year_joined=2023,
    ),
)


class Command(BaseCommand):
    help = (
        "Create local demo accounts and their leave records only when DEBUG is True.\n"
        "An account that already has leave records keeps them unchanged."
    )

    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("seed_demo is for local use only; DEBUG must be True.")

        User = get_user_model()
        summary = []
        try:
            with transaction.atomic():
                approver, created = User.objects.ensure_approver(
                    password=DEMO_PASSWORD, **DEMO_ACCOUNTS[0]
                )
                summary.append((approver, created))
                for profile in DEMO_ACCOUNTS[1:]:
                    user = User.objects.filter(email__iexact=profile["email"]).first()
                    created = user is None
                    if created:
                        user = User.objects.create_user(
                            password=DEMO_PASSWORD, role=User.Role.STAFF, **profile
                        )
                    summary.append((user, created))

                # Contract account IDs follow DEMO_ACCOUNTS order. A different
                # existing Approver, or anyone with leave already, gets none.
                applicants = {
                    contract_id: user
                    for contract_id, (user, _) in enumerate(summary, start=1)
                    if user.email.lower() == DEMO_ACCOUNTS[contract_id - 1]["email"]
                    and not user.leave_applications.exists()
                }
                leave = create_demo_leave(applicants, supplementary=True)
        except (ValidationError, IntegrityError) as exc:
            raise CommandError(f"Could not seed demo data: {exc}") from exc

        for user, created in summary:
            outcome = "Created" if created else "Already exists; left untouched"
            self.stdout.write(
                f"{outcome}: {user.name} <{user.email}> ({user.role}, id {user.pk})."
            )
        self.stdout.write(
            f"Created {len(leave)} demo leave records for {len(applicants)} accounts."
        )
        self.stdout.write(f"Demo password for newly created accounts: {DEMO_PASSWORD}")
        self.stdout.write("Existing accounts and passwords were left unchanged.")
