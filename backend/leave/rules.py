"""Reusable leave-application business rules (#10; v1.1 changes in #70).

These are pure read/validate functions against current database state. They
raise django.core.exceptions.ValidationError in the shared {field: [message]}
shape, which core.errors.exception_handler reports as 400 validation_error.

Callers (#11 submission, #13 pending edit) must call validate_application()
and persist the result inside core.transactions.business_write(), so the
read here and the eventual save happen in the same transaction. exclude_pk
lets an edit exclude its own existing row from overlap/quota checks.

v1.1: Special leave needs a reason, may end at most 7 days in the past, and
never uses either quota. Automatic Annual approvals reserve like any other
active leave. Which states count lives in leave.states, not here.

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
from .states import ACTIVE_STATUSES, QUOTA_FIELDS, Type, has_quota

LONG_LEAVE_REASON_THRESHOLD_DAYS = 4
SICK_BACKDATING_WINDOW_DAYS = 7
SPECIAL_BACKDATING_WINDOW_DAYS = 7

# Older name for the same group, kept so existing imports keep working.
RESERVING_STATUSES = ACTIVE_STATUSES


def count_days(start_date, end_date):
    """Inclusive full-day count. Caller must ensure end_date >= start_date."""
    return (end_date - start_date).days + 1


def quota_for(applicant, leave_type):
    """The applicant's yearly quota for a type that has one (Annual or Sick).

    Special leave has no quota, so asking for it is a programming error and
    raises, instead of quietly using another type's quota.
    """
    try:
        return getattr(applicant, QUOTA_FIELDS[leave_type])
    except KeyError:
        raise ValueError(f"{leave_type} leave has no quota.") from None


def reserved_days(applicant, leave_type, year, exclude_pk=None):
    """Sum of days already reserved by this applicant's own active (Pending,
    Approved or Auto-approved) applications of this type in the given calendar
    year, excluding exclude_pk."""
    qs = LeaveApplication.objects.filter(
        applicant=applicant,
        type=leave_type,
        status__in=ACTIVE_STATUSES,
        start_date__year=year,
    )
    if exclude_pk is not None:
        qs = qs.exclude(pk=exclude_pk)
    return qs.aggregate(total=Sum("days"))["total"] or 0


def remaining_quota(applicant, leave_type, year, exclude_pk=None):
    return quota_for(applicant, leave_type) - reserved_days(
        applicant, leave_type, year, exclude_pk=exclude_pk
    )


def overlaps_existing(applicant, start_date, end_date, exclude_pk=None):
    """Inclusive-date overlap with the applicant's own active leave, across
    every leave type (Annual, Sick and Special)."""
    qs = LeaveApplication.objects.filter(
        applicant=applicant,
        status__in=ACTIVE_STATUSES,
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

    This validates a request. Whether it is then approved automatically is a
    separate decision made after it passes (#71).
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

    if leave_type == Type.ANNUAL:
        if start_date <= today:
            errors.setdefault("start_date", []).append(
                "Annual leave must be applied at least 1 day in advance."
            )
    elif leave_type == Type.SICK:
        if end_date < today - timedelta(days=SICK_BACKDATING_WINDOW_DAYS):
            errors.setdefault("end_date", []).append(
                f"Sick leave cannot end more than {SICK_BACKDATING_WINDOW_DAYS} days in the past."
            )
    elif leave_type == Type.SPECIAL:
        # Only the end date is limited, so the start may be older. Future days
        # and today are allowed; the day-before rule only matters for automatic
        # approval, not for submitting.
        if end_date < today - timedelta(days=SPECIAL_BACKDATING_WINDOW_DAYS):
            errors.setdefault("end_date", []).append(
                f"Special leave cannot end more than {SPECIAL_BACKDATING_WINDOW_DAYS} days in the past."
            )
    else:
        errors.setdefault("type", []).append("Unknown leave type.")

    has_reason = bool((reason or "").strip())
    if leave_type == Type.SPECIAL and not has_reason:
        errors.setdefault("reason", []).append(
            "A reason is required for Special leave."
        )
    elif days > LONG_LEAVE_REASON_THRESHOLD_DAYS and not has_reason:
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

    # Special leave is never charged to either quota.
    if has_quota(leave_type) and days > remaining_quota(
        applicant, leave_type, start_date.year, exclude_pk=exclude_pk
    ):
        raise ValidationError(
            {"non_field_errors": ["This application exceeds your remaining leave balance."]}
        )

    return days