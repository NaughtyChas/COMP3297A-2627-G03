"""One definition of leave types and states, shared by writes and reads (#70).

Submission, editing, approval, cancellation, balances, histories and the action
flags import these groups instead of repeating status lists, so a new state
cannot be handled in one place and forgotten in another.
"""

from .models import LeaveApplication

Status = LeaveApplication.Status
Type = LeaveApplication.Type

# States that hold the applicant's days: they reserve quota (Annual and Sick)
# and block overlapping applications of the same person, of either type.
# Rejected and Cancelled release their days and block nothing.
ACTIVE_STATUSES = (Status.PENDING, Status.APPROVED, Status.AUTO_APPROVED)

# States that count as approved leave: a colleague's leave in these states
# counts towards the auto-approval overlap limit (#71), and either one is
# cancellable before it starts. Manual Approved and Auto-approved stay distinct.
APPROVED_STATUSES = (Status.APPROVED, Status.AUTO_APPROVED)

# The account field that holds each type's yearly quota. Special leave has no
# quota and is deliberately absent, so asking for its quota is an error and not
# a silent fallthrough to the Sick quota.
QUOTA_FIELDS = {
    Type.ANNUAL: "annual_leave_quota",
    Type.SICK: "sick_leave_quota",
}


def has_quota(leave_type):
    return leave_type in QUOTA_FIELDS