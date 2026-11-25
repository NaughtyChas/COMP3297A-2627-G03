"""The contract's demo leave records (Agents/contract/README.md, "Stored leave records").

The contract replay tests load records 101 to 113, plus the supplementary v1.1
records a scenario lists. `seed_demo` loads all of them into a local database,
so the demo shows every type and status the examples use.
`applicant` is the contract's account ID: 1 Kevin, 2 Alice, 3 Brian, 4 Chloe.
"""

from datetime import date, datetime

from .models import LeaveApplication


def _record(id, applicant, type, start, end, status, created, updated, reason="", comment=""):
    return dict(
        id=id,
        applicant=applicant,
        type=type,
        start_date=date.fromisoformat(start),
        end_date=date.fromisoformat(end),
        reason=reason,
        status=status,
        approval_comment=comment,
        created_at=datetime.fromisoformat(f"{created}T09:00:00+08:00"),
        updated_at=datetime.fromisoformat(f"{updated}T09:00:00+08:00"),
    )


DEMO_LEAVE_RECORDS = (
    _record(101, 2, "ANNUAL", "2026-11-10", "2026-11-12", "PENDING", "2026-10-30", "2026-10-30"),
    _record(102, 2, "ANNUAL", "2026-11-20", "2026-11-21", "APPROVED", "2026-10-20", "2026-10-21", comment="Approved."),
    _record(103, 2, "SICK", "2026-11-01", "2026-11-03", "APPROVED", "2026-10-29", "2026-10-30", reason="Recovery.", comment="Approved."),
    _record(104, 2, "ANNUAL", "2026-11-15", "2026-11-19", "REJECTED", "2026-10-25", "2026-10-26", reason="Family visit.", comment="Coverage is unavailable."),
    _record(105, 2, "ANNUAL", "2026-11-10", "2026-11-11", "CANCELLED", "2026-10-27", "2026-10-29"),
    _record(106, 2, "SICK", "2026-10-24", "2026-10-26", "PENDING", "2026-11-02", "2026-11-02"),
    _record(107, 3, "ANNUAL", "2026-11-16", "2026-11-20", "PENDING", "2026-10-30", "2026-10-30", reason="Family trip."),
    _record(108, 3, "ANNUAL", "2026-11-02", "2026-11-03", "APPROVED", "2026-10-21", "2026-10-22", comment="Approved."),
    _record(109, 3, "SICK", "2026-10-26", "2026-10-27", "APPROVED", "2026-10-28", "2026-10-29", reason="Recovered.", comment="Approved."),
    _record(110, 1, "ANNUAL", "2026-11-05", "2026-11-05", "PENDING", "2026-11-01", "2026-11-01"),
    _record(111, 4, "SICK", "2026-11-10", "2026-11-11", "APPROVED", "2026-10-30", "2026-10-31", reason="Medical procedure.", comment="Approved."),
    _record(112, 4, "ANNUAL", "2026-12-30", "2026-12-31", "APPROVED", "2026-11-01", "2026-11-01", comment="Approved."),
    _record(113, 2, "ANNUAL", "2027-01-05", "2027-01-06", "APPROVED", "2026-11-01", "2026-11-01", comment="Approved."),
)

V11_EXTRA_LEAVE_RECORDS = (
    _record(201, 3, "ANNUAL", "2026-11-09", "2026-11-09", "AUTO_APPROVED", "2026-10-28", "2026-10-28"),
    _record(202, 3, "ANNUAL", "2026-11-11", "2026-11-11", "AUTO_APPROVED", "2026-10-28", "2026-10-28"),
    _record(203, 2, "ANNUAL", "2026-11-05", "2026-11-05", "AUTO_APPROVED", "2026-10-31", "2026-10-31"),
    _record(204, 4, "ANNUAL", "2026-10-30", "2026-10-30", "AUTO_APPROVED", "2026-10-20", "2026-10-20"),
    _record(205, 2, "SPECIAL", "2026-11-09", "2026-11-09", "PENDING", "2026-11-01", "2026-11-01", reason="Wedding."),
    _record(206, 4, "ANNUAL", "2027-01-12", "2027-01-12", "AUTO_APPROVED", "2026-11-01", "2026-11-01"),
    _record(207, 3, "SPECIAL", "2027-07-06", "2027-07-06", "AUTO_APPROVED", "2026-11-01", "2026-11-01", reason="Birthday."),
)


def _create_records(records, applicants, keep_ids):
    created = []
    for record in records:
        applicant = applicants.get(record["applicant"])
        if applicant is None:
            continue
        fields = {
            key: value
            for key, value in record.items()
            if key not in {"id", "applicant", "created_at", "updated_at"}
        }
        leave = LeaveApplication(applicant=applicant, **fields)
        if keep_ids:
            leave.pk = record["id"]
        leave.save(force_insert=True)
        LeaveApplication.objects.filter(pk=leave.pk).update(
            created_at=record["created_at"], updated_at=record["updated_at"]
        )
        created.append(leave)
    return created


def create_demo_leave(applicants, keep_ids=False, supplementary=False):
    """Create the records whose applicant is in `applicants` (contract ID -> user).

    Saves through the model, so day counts and date checks apply, then sets the
    contract's timestamps, which auto_now/auto_now_add would otherwise replace.
    `keep_ids` also keeps the contract's record IDs (tests use an empty table).
    `supplementary` adds every supplementary v1.1 record, as the demo does.
    """
    records = DEMO_LEAVE_RECORDS + (V11_EXTRA_LEAVE_RECORDS if supplementary else ())
    return _create_records(records, applicants, keep_ids)


def create_extra_demo_leave(applicants, record_ids, keep_ids=False):
    """Create only requested supplementary v1.1 contract fixtures."""
    records_by_id = {record["id"]: record for record in V11_EXTRA_LEAVE_RECORDS}
    unknown = set(record_ids) - records_by_id.keys()
    if unknown:
        raise ValueError(f"Unknown supplementary leave record IDs: {sorted(unknown)}")
    records = [records_by_id[record_id] for record_id in sorted(set(record_ids))]
    return _create_records(records, applicants, keep_ids)
