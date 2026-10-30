"""Provision the single initial Approver.

If an Approver already exists, nothing is changed and the command exits 0
without needing any environment variables.
"""

import os
from datetime import date
import re

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError

REQUIRED_ENV = (
    "APPROVER_EMAIL",
    "APPROVER_PASSWORD",
    "APPROVER_NAME",
    "APPROVER_BIRTHDAY",
    "APPROVER_STAFF_ID",
    "APPROVER_DEPARTMENT",
    "APPROVER_YEAR_JOINED",
)

ISO_DATE = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")


class Command(BaseCommand):
    help = "Create the single initial Approver account if none exists."

    def handle(self, *args, **options):
        User = get_user_model()

        # Idempotent fast path: no env vars needed on later startups.
        existing = User.objects.filter(role=User.Role.APPROVER).first()
        if existing is not None:
            self.stdout.write(f"Approver already exists ({existing.email}); nothing to do.")
            return

        missing = [name for name in REQUIRED_ENV if not os.environ.get(name, "").strip()]
        if missing:
            raise CommandError(
                "No Approver exists and these environment variables are not set: "
                + ", ".join(missing)
            )

        email = os.environ["APPROVER_EMAIL"].strip()
        credential = os.environ["APPROVER_PASSWORD"]

        raw_birthday = os.environ["APPROVER_BIRTHDAY"].strip()
        if not ISO_DATE.fullmatch(raw_birthday):
            raise CommandError("APPROVER_BIRTHDAY must be in YYYY-MM-DD format.")
        try:
            birthday = date.fromisoformat(raw_birthday)
        except ValueError:
            raise CommandError("APPROVER_BIRTHDAY must be a real calendar date.")
        try:
            year_joined = int(os.environ["APPROVER_YEAR_JOINED"].strip())
        except ValueError:
            raise CommandError("APPROVER_YEAR_JOINED must be an integer year.")

        name = os.environ["APPROVER_NAME"].strip()
        staff_id = os.environ["APPROVER_STAFF_ID"].strip()
        department = os.environ["APPROVER_DEPARTMENT"].strip()

        candidate = User(
            email=email,
            name=name,
            birthday=birthday,
            staff_id=staff_id,
            department=department,
            year_joined=year_joined,
            role=User.Role.APPROVER,
        )

        try:
            validate_password(credential, candidate)
            user, created = User.objects.ensure_approver(
                email,
                credential,
                name=name,
                birthday=birthday,
                staff_id=staff_id,
                department=department,
                year_joined=year_joined,
            )
        except ValidationError as exc:
            raise CommandError("Could not create Approver: " + "; ".join(exc.messages))
        if created:
            self.stdout.write(self.style.SUCCESS(f"Created Approver {user.email}."))
        else:
            self.stdout.write(f"Approver already exists ({user.email}); nothing to do.")
