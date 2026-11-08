"""Approve or reject a Pending leave application (#15).

Everything happens inside `business_write()`: read the record, check its
state, apply the comment rule, then make one conditional transition. Balances
are derived from stored records, so nothing is added or subtracted here:

- Approval leaves the record reserving its days, exactly as at submission.
- Rejection moves it out of the reserving statuses, so its days are released.
- A repeated or stale decision finds the record no longer Pending and is
  refused with 409, so a release can never happen twice.

Order of checks (the contract): the request fields are validated by the caller
first, then the record must exist (404), then it must still be Pending (409),
and only then does the long-leave comment rule apply (400).
"""

from django.http import Http404
from django.utils import timezone
from rest_framework import serializers

from core.errors import ApiProblem
from core.transactions import business_write

from . import rules
from .models import LeaveApplication

Status = LeaveApplication.Status


def state_conflict():
    return ApiProblem(
        "state_conflict", "The application no longer permits this action.", 409
    )


def decide(leave_id, decision, comment):
    """Apply `decision` ("APPROVED" or "REJECTED") with an already-trimmed
    `comment`, and return the updated record.
 
    Raises Http404 for a missing record, a 409 `state_conflict` when the record
    is no longer Pending, and a 400 on `comment` when leave longer than the
    long-leave threshold has no comment. Any exception rolls the transaction
    back, so a refused decision changes nothing.
 
    The returned record is read inside the transaction. Read after the commit, a
    valid cancellation landing in between would turn an approval's response
    into 200 CANCELLED, which the contract does not allow.
    """
    with business_write():
        leave = LeaveApplication.objects.filter(pk=leave_id).first()
        if leave is None:
            raise Http404
        if leave.status != Status.PENDING:
            raise state_conflict()
 
        threshold = rules.LONG_LEAVE_REASON_THRESHOLD_DAYS
        if leave.days > threshold and not comment:
            raise serializers.ValidationError(
                {"comment": [f"A comment is required for leave longer than {threshold} days."]}
            )
 
        # Conditional transition: only a record that is still Pending changes.
        # update() skips save(), so updated_at is set explicitly.
        changed = LeaveApplication.objects.filter(
            pk=leave_id, status=Status.PENDING
        ).update(status=decision, approval_comment=comment, updated_at=timezone.now())
        if changed != 1:
            raise state_conflict()
 
        decided = LeaveApplication.objects.select_related("applicant").get(pk=leave_id)
 
    return decided