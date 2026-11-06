"""Shared read queries, so features that must agree use one definition.

`pending_applications()` is the single definition of "awaiting approval". The
dashboard's Approver count (#17, #18) and the approval queue (#15) both use it,
so the number on the dashboard always equals the length of the queue read from
the same database snapshot.
"""

from .models import LeaveApplication


def pending_applications():
    """Every Pending application of every applicant, type and year, including
    the Approver's own, earliest start first (then by id)."""
    return (
        LeaveApplication.objects.filter(status=LeaveApplication.Status.PENDING)
        .select_related("applicant")
        .order_by("start_date", "id")
    )


def applications_covering(day):
    """Every application, whatever its status, whose inclusive leave period
    contains `day`. Selected by leave date, never by submission date."""
    return (
        LeaveApplication.objects.filter(start_date__lte=day, end_date__gte=day)
        .select_related("applicant")
        .order_by("start_date", "id")
    )