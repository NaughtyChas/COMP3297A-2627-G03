"""Who may edit or cancel a leave record right now.

One definition, shared by the `can_edit` / `can_cancel` flags that history
returns and by the edit (#13) and cancel (#13, #14) endpoints, so pages and the
backend always agree. The flags describe status and date eligibility at read
time only. Writes must still recheck inside their transaction, because the
state can change between a read and the action.
"""

from .models import LeaveApplication

Status = LeaveApplication.Status


def can_edit(leave, viewer):
    """The owner may edit a record that is still Pending."""
    return leave.applicant_id == viewer.pk and leave.status == Status.PENDING


def can_cancel(leave, viewer, today):
    """The owner may cancel Pending leave at any date, or Approved leave that
    starts after the business date (not on its start date or later)."""
    if leave.applicant_id != viewer.pk:
        return False
    if leave.status == Status.PENDING:
        return True
    return leave.status == Status.APPROVED and leave.start_date > today