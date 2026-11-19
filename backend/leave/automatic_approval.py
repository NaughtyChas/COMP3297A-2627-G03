"""Automatic approval eligibility for Annual and Special leave (#71)."""

from calendar import isleap
from datetime import date, timedelta

from django.utils import timezone

from .models import LeaveApplication
from .states import APPROVED_STATUSES, Status, Type

MAX_AUTOMATIC_ANNUAL_DAYS = 2
MAX_OTHER_APPROVED_STAFF_PER_DAY = 1
SPECIAL_BIRTHDAY_WINDOW_DAYS = 7


def _birthday_in_year(applicant, year):
    birthday = applicant.birthday
    day = birthday.day
    if birthday.month == 2 and day == 29 and not isleap(year):
        day = 28
    return date(year, birthday.month, day)


def _within_birthday_window(applicant, leave_date):
    birthday = _birthday_in_year(applicant, leave_date.year)
    return abs((leave_date - birthday).days) <= SPECIAL_BIRTHDAY_WINDOW_DAYS


def _has_staffing_capacity(applicant, start_date, end_date):
    day = start_date
    while True:
        away = (
            LeaveApplication.objects.filter(
                status__in=APPROVED_STATUSES,
                start_date__lte=day,
                end_date__gte=day,
            )
            .exclude(applicant_id=applicant.pk)
            .values("applicant_id")
            .distinct()
            .count()
        )
        if away > MAX_OTHER_APPROVED_STAFF_PER_DAY:
            return False
        if day == end_date:
            return True
        day += timedelta(days=1)


def automatic_status(
    *, applicant, leave_type, start_date, end_date, days, today=None
):
    """Return Auto-approved only when the valid request meets all v1.1 rules.

    Call after shared request validation and inside `business_write()` so
    balance/overlap checks, staffing eligibility and persistence are serialized.
    """
    today = today or timezone.localdate()
    if leave_type == Type.ANNUAL:
        eligible = days <= MAX_AUTOMATIC_ANNUAL_DAYS
    elif leave_type == Type.SPECIAL:
        eligible = (
            days == 1
            and start_date > today
            and _within_birthday_window(applicant, start_date)
        )
    else:
        return Status.PENDING

    if eligible and _has_staffing_capacity(applicant, start_date, end_date):
        return Status.AUTO_APPROVED
    return Status.PENDING
