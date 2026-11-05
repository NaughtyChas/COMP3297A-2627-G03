"""Dashboard figures derived from stored leave records.

Reservations and quotas come from `leave.rules`, the same year-scoped functions
that submission (#11) and editing (#13) use, so a read always matches what a
write reserved. Totals are derived on read; there is no separate balance field.
A record belongs to the calendar year of its `start_date`, because a period
never crosses a year boundary.
"""

from datetime import date

from . import rules
from .models import LeaveApplication

Status = LeaveApplication.Status
Type = LeaveApplication.Type


def annual_balance(user, year):
    """Compatibility wrapper for the shared annual-balance rule.

    New dashboard code should call ``rules.remaining_quota`` directly so the
    read path visibly shares the same calculation as leave submission/editing.
    """
    return rules.remaining_quota(user, Type.ANNUAL, year)


def sick_days_taken(user, year, today):
    """Approved Sick days in `year` that have already happened.

    Counts each day from max(start, Jan 1) through min(end, today, Dec 31).
    Pending, Rejected and Cancelled leave and future days count zero. This is
    different from the Sick quota reservation made on submission.
    """
    first, last = date(year, 1, 1), date(year, 12, 31)
    periods = LeaveApplication.objects.filter(
        applicant=user,
        type=Type.SICK,
        status=Status.APPROVED,
        start_date__lte=last,
        end_date__gte=first,
    ).values_list("start_date", "end_date")
    taken = 0
    for start, end in periods:
        low = max(start, first)
        high = min(end, today, last)
        if high >= low:
            taken += (high - low).days + 1
    return taken


def pending_application_count():
    """Every Pending application across all staff, types and years."""
    return LeaveApplication.objects.filter(status=Status.PENDING).count()