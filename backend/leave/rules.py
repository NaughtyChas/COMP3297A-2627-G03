"""Reusable leave-application business rules (#10).

These are pure read/validate functions against current database state. They
raise django.core.exceptions.ValidationError in the shared {field: [message]}
shape, which core.errors.exception_handler reports as 400 validation_error.

Callers (#11 submission, #13 pending edit) must call validate_application()
and persist the result inside core.transactions.business_write(), so the
read here and the eventual save happen in the same transaction. exclude_pk
lets an edit exclude its own existing row from overlap/quota checks.

Open product interpretation (see Agents/docs/api_contract.md, "Open product
interpretations"): only applications that cross a calendar-year boundary are
rejected here. Which calendar year(s) are otherwise allowed has not been
confirmed with the client, so no current-year-only restriction is applied.
"""

from datetime import timedelta

from django.core.exceptions import ValidationError
from django.db.models import Sum
from django.utils import timezone

from .models import LeaveApplication

LONG_LEAVE_REASON_THRESHOLD_DAYS = 4
SICK_BACKDATING_WINDOW_DAYS = 7

# Both Pending and Approved applications reserve balance and block overlap;
# Rejected/Cancelled do not (contract: "Business writes and SQLite").
RESERVING_STATUSES = (LeaveApplication.Status.PENDING, LeaveApplication.Status.APPROVED)


def count_days(start_date, end_date):
    """Inclusive full-day count. Caller must ensure end_date >= start_date."""
    return (end_date - start_date).days + 1


def reserved_days(applicant, leave_type, year, exclude_pk=None):
    """Sum of days already reserved by this applicant's own Pending/Approved
    applications of this type in the given calendar year, excluding exclude_pk."""
    qs = LeaveApplication.objects.filter(
        applicant=applicant,
        type=leave_type,
        status__in=RESERVING_STATUSES,
        start_date__year=year,
    )
    if exclude_pk is not None:
        qs = qs.exclude(pk=exclude_pk)
    return qs.aggregate(total=Sum("days"))["total"] or 0


def remaining_quota(applicant, leave_type, year, exclude_pk=None):
    quota = (
        applicant.annual_leave_quota
        if leave_type == LeaveApplication.Type.ANNUAL
        else applicant.sick_leave_quota
    )
    return quota - reserved_days(applicant, leave_type, year, exclude_pk=exclude_pk)


def overlaps_existing(applicant, start_date, end_date, exclude_pk=None):
    """Inclusive-date overlap with the applicant's own Pending/Approved leave,
    across either leave type."""
    qs = LeaveApplication.objects.filter(
        applicant=applicant,
        status__in=RESERVING_STATUSES,
        start_date__lte=end_date,
        end_date__gte=start_date,
    )
    if exclude_pk is not None:
        qs = qs.exclude(pk=exclude_pk)
    return qs.exists()


def validate_application(
    *, applicant, leave_type, start_date, end_date, reason, exclude_pk=None, today=None
):
    """Validate one application and return its inclusive day count.

    Raises ValidationError on any rule violation; raises nothing and returns
    `days` when every rule passes. Run inside business_write() and save the
    application plus its balance effect in the same transaction.
    """
    today = today or timezone.localdate()
    errors = {}

    if start_date is None or end_date is None:
        raise ValidationError({"start_date": ["Start and end dates are required."]})
    if end_date < start_date:
        raise ValidationError(
            {"end_date": ["End date cannot be before the start date."]}
        )
    if start_date.year != end_date.year:
        errors.setdefault("end_date", []).append(
            "Leave applications cannot span more than one calendar year."
        )

    days = count_days(start_date, end_date)

    if leave_type == LeaveApplication.Type.ANNUAL:
        if start_date <= today:
            errors.setdefault("start_date", []).append(
                "Annual leave must be applied at least 1 day in advance."
            )
    elif leave_type == LeaveApplication.Type.SICK:
        if end_date < today - timedelta(days=SICK_BACKDATING_WINDOW_DAYS):
            errors.setdefault("end_date", []).append(
                f"Sick leave cannot end more than {SICK_BACKDATING_WINDOW_DAYS} days in the past."
            )
    else:
        errors.setdefault("type", []).append("Unknown leave type.")

    if days > LONG_LEAVE_REASON_THRESHOLD_DAYS and not (reason or "").strip():
        errors.setdefault("reason", []).append(
            f"A reason is required for leave longer than {LONG_LEAVE_REASON_THRESHOLD_DAYS} days."
        )

    if errors:
        raise ValidationError(errors)

    if overlaps_existing(applicant, start_date, end_date, exclude_pk=exclude_pk):
        raise ValidationError(
            {
                "non_field_errors": [
                    "This period overlaps one of your existing Pending or Approved applications."
                ]
            }
        )

    if days > remaining_quota(applicant, leave_type, start_date.year, exclude_pk=exclude_pk):
        raise ValidationError(
            {"non_field_errors": ["This application exceeds your remaining leave balance."]}
        )

    return days
