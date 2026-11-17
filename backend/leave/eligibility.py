"""Who may edit or cancel a leave record right now.

One definition, shared by the `can_edit` / `can_cancel` flags that reads
return and by the edit and cancel endpoints, so request and output code can
never disagree about eligibility. The flags describe status and date
eligibility at read time only. Writes must still recheck inside their
transaction, because the state can change between a read and the action.

v1.1: Auto-approved leave behaves like Approved leave for its owner (cancellable
until the day before it starts, never editable). The Approver may also cancel
another person's future Auto-approved leave, and nothing else of theirs.
"""

from accounts.models import User

from .states import APPROVED_STATUSES, Status


def can_edit(leave, viewer):
    """The owner may edit a record that is still Pending."""
    return leave.applicant_id == viewer.pk and leave.status == Status.PENDING


def can_cancel(leave, viewer, today):
    """Whether `viewer` may cancel `leave` on the business date `today`.

    The owner may cancel Pending leave at any date, or Approved or
    Auto-approved leave that starts after `today` (not on its start date or
    later). The Approver may additionally cancel another person's
    Auto-approved leave that starts after `today`.
    """
    starts_later = leave.start_date > today
    if leave.applicant_id == viewer.pk:
        if leave.status == Status.PENDING:
            return True
        return leave.status in APPROVED_STATUSES and starts_later
    return (
        getattr(viewer, "role", None) == User.Role.APPROVER
        and leave.status == Status.AUTO_APPROVED
        and starts_later
    )