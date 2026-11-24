# API contract examples

This folder contains JSON examples of API requests and responses. Read
[the shared API contract](../docs/api_contract.md) for the rules behind them.
These files will feed the frontend mock mode using Mock Service Worker, or MSW,
and backend contract tests. Those consumers are not implemented in this folder.
A file marked `planned` describes agreed behaviour that still needs implementation.
A single scenario can also be marked planned; see
[v1.1 scenarios](#v11-scenarios).

Unmarked scenarios describe implemented behaviour and are replayed by the
backend tests. The [v1.1 revision](../docs/api_contract.md#v11-revision-provisional)
adds the v1.1 scenarios, and the backend implements all of them.
Preserve old Approved records as historical manual decisions; do not rerun
automation on stored data.

Each endpoint file covers one HTTP method and path. Shared protocol failures live
in [common.errors.json](common.errors.json), including the unmatched API route.
Endpoint files list their own errors. Login and logout also keep CSRF examples
because CSRF is part of their session lifecycle.

## File format

This annotated example shows the complete shape of the health file. Comments
explain the format here; the actual `.json` files contain no comments.

```jsonc
{
  "method": "GET",                 // The HTTP method.
  "path": "/health/",              // Add the /api prefix when sending a request.
  "status": "implemented",         // Other files may be planned.
  "tickets": ["#2"],               // Related implementation tickets.
  "access": "public",              // Other values are signed-in and approver.
  "errors": [{"status": 503, "code": "not_ready"}], // Endpoint errors only.
  "scenarios": {
    "ready": {                     // A stable name for one independent example.
      "as": "anonymous",           // A demo actor, not an HTTP field.
      "response": {"status": 200, "body": {"data": {"status": "ok"}}}
    },
    "account_table_unavailable": {
      "as": "anonymous",
      "setup": {"fault": "account_table_probe_fails"}, // Arrange this test fault first.
      "response": {"status": 503, "body": {"error": {
        "code": "not_ready", "message": "The service is not ready.", "fields": {}
      }}}
    }
  }
}
```

The response body is the complete JSON sent over HTTP, including the `data` or
`error` wrapper. A 204 response has no body. Optional `response.headers` records
response headers that the example promises. Error messages illustrate wording;
consumers should compare the HTTP status, error code and field keys.

Scenarios use the following optional fields when needed.

| Field | Meaning |
| --- | --- |
| `request` | This is the JSON request body. GET, logout and cancel examples omit it. Cancellation uses the record's current eligibility and ignores any supplied body. |
| `params` | These values fill path segments such as `{id}`. |
| `query` | These values form the query string. An array means repeated parameters. |
| `request_headers` | These values change request headers. The login and logout CSRF examples use `null` to remove `X-CSRFToken`. |
| `setup` | This describes a fixture or fault that a test or mock must arrange before the request. |
| `cookie_effects` | This describes cookie changes and session invalidation to check after the response. |
| `note` | This explains a shared error's scope or trigger, or why a planned scenario has its outcome. It is not an HTTP field. |
| `status` | `"planned"` marks a scenario that is not implemented yet. Backend replay skips it and the mock never picks it by default; choose it as an override. Absent means it follows the file's status. |
| `tickets` | The tickets that implement a planned scenario. |

The remaining setup cases are `inactive_account`, `created_account`,
`prior_login_attempts_from_same_ip` and `extra_leave` (a list of
[supplementary record](#supplementary-v11-records) IDs to add to the baseline). The remaining `fault` values are
`account_table_probe_fails` and `account_save_integrity_race`. A normal request
does not cause these faults unless the consumer explicitly arranges them.

By default, send `Accept: application/json`. Send `Content-Type: application/json`
when a JSON body is present. Signed-in actors use their session, and writes use
a fresh valid CSRF token and cookie unless an example states otherwise. Cookie
values and CSRF tokens are generated at runtime. The token in `csrf.get.json`
only illustrates the string shape and must not be used as a live credential.

The shared error file uses `*` for method and path because it is a reusable
catalogue for every endpoint. Its notes describe each trigger instead of
introducing extra request or setup formats. Apply protocol errors where the
endpoint processes the relevant method, response type or body. CSRF applies to
writes. Read both the endpoint file and the common file to find the applicable
errors.

Every planned response, including shared errors when used by a planned endpoint,
requires `Cache-Control: no-store`. For implemented endpoints, a missing header
means this folder makes no guarantee about it. Implemented success responses
show their promised headers explicitly. Extra framework headers and cookie
attributes may appear. Unhandled server or middleware failures may return
non-JSON responses and are outside these controlled examples.

## Fixed demo world

Business date is Monday 2026-11-02 in Asia/Hong_Kong. The read snapshot is
2026-11-02T09:30:00+08:00; successful mutations occur at 10:00 the same day.
Every scenario starts afresh from the baseline below. Scenarios are independent,
not steps in a sequence. No scenario changes the business date.
All identities and passwords are fictional. Active demo accounts use the
illustrative password Cedar!River9-Lantern unless a scenario resets it.

### Accounts

| Actor | ID | Name | Email | Birthday | Staff ID | Department | Joined | Role | Baseline |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| kevin | 1 | Kevin Lau | kevin.lau@example.com | 1987-04-12 | A001 | Management | 2015 | APPROVER | Yes |
| alice | 2 | Alice Chan | alice.chan@example.com | 1995-03-14 | S101 | Engineering | 2021 | STAFF | Yes |
| brian | 3 | Brian Wong | brian.wong@example.com | 1992-07-08 | S102 | Operations | 2019 | STAFF | Yes |
| chloe | 4 | Chloe Lee | chloe.lee@example.com | 1997-10-22 | S103 | Finance | 2023 | STAFF | Yes |
| daniel | 5 | Daniel Ho | daniel.ho@example.com | 1994-01-16 | S104 | Product | 2022 | STAFF | No, after creation |

Kevin Lau is the only seeded Approver. Everyone else is Staff.
Daniel is absent in the baseline. accounts.create.json adds him as id 5;
the empty-history scenario explicitly sets up that resulting account.
Editing an email/profile preserves the id and all leave associations.

### Stored leave records

Every date range is inclusive, single-year and full-day.
All timestamp and reason/comment strings are present in the history examples.
The table includes both types and every status. Cancelled and Rejected records
do not reserve quota or block overlap.

| ID | Applicant | Type | Start | End | Days | Status | Reason | Approval comment |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 101 | 2 | ANNUAL | 2026-11-10 | 2026-11-12 | 3 | PENDING | "" | "" |
| 102 | 2 | ANNUAL | 2026-11-20 | 2026-11-21 | 2 | APPROVED | "" | Approved. |
| 103 | 2 | SICK | 2026-11-01 | 2026-11-03 | 3 | APPROVED | Recovery. | Approved. |
| 104 | 2 | ANNUAL | 2026-11-15 | 2026-11-19 | 5 | REJECTED | Family visit. | Coverage is unavailable. |
| 105 | 2 | ANNUAL | 2026-11-10 | 2026-11-11 | 2 | CANCELLED | "" | "" |
| 106 | 2 | SICK | 2026-10-24 | 2026-10-26 | 3 | PENDING | "" | "" |
| 107 | 3 | ANNUAL | 2026-11-16 | 2026-11-20 | 5 | PENDING | Family trip. | "" |
| 108 | 3 | ANNUAL | 2026-11-02 | 2026-11-03 | 2 | APPROVED | "" | Approved. |
| 109 | 3 | SICK | 2026-10-26 | 2026-10-27 | 2 | APPROVED | Recovered. | Approved. |
| 110 | 1 | ANNUAL | 2026-11-05 | 2026-11-05 | 1 | PENDING | "" | "" |
| 111 | 4 | SICK | 2026-11-10 | 2026-11-11 | 2 | APPROVED | Medical procedure. | Approved. |
| 112 | 4 | ANNUAL | 2026-12-30 | 2026-12-31 | 2 | APPROVED | "" | Approved. |
| 113 | 2 | ANNUAL | 2027-01-05 | 2027-01-06 | 2 | APPROVED | "" | Approved. |

Record 103 is ongoing Approved Sick leave, so two of its three dates have
elapsed and cancellation is forbidden. Record 108 starts today and is also
not cancellable. Record 106 was submitted today with end exactly seven days
ago, despite its start being nine days ago; Pending past leave remains
editable/cancellable, though editing still rechecks date rules. Record 107
is longer than four days and needs a decision comment. Record 113 demonstrates
that next year's Approved annual leave does not consume this year's balance.

### Baseline figures

The annual balance is 12 minus that year's PENDING/APPROVED annual days.
The Sick balance is 14 minus that year's PENDING/APPROVED Sick days. Sick
balance is a fixture/accounting check, not an extra dashboard response field.

| Actor | 2026 annual reserved | Annual balance | Sick reserved | Sick balance | Sick days taken |
| --- | --- | --- | --- | --- | --- |
| Kevin Lau | 1 | 11 | 0 | 14 | 0 |
| Alice Chan | 5 | 7 | 6 | 8 | 2 |
| Brian Wong | 7 | 5 | 2 | 12 | 2 |
| Chloe Lee | 2 | 10 | 2 | 12 | 0 |

Alice has a separate 2027 annual reservation of 2, leaving 10 in 2027.
The Pending queue is [106, 110, 101, 107], length 4, ordered by start_date/id.
Kevin's dashboard count is 4. Staff dashboards omit that field entirely.
Alice's history includes 101 through 106 and 113, in created_at/id descending
order. Staff-date results for 2026-11-10 are [101, 105, 111]; 2026-11-16 gives
[104, 107]; 2026-11-05 gives Kevin's [110]; 2026-11-30 is empty.
The date-query examples return all matching statuses, not just Approved.

### Independent mutation checks

| Scenario | Expected accounting/state after success |
| --- | --- |
| Create Alice annual 114 for Nov 4-6 | 2026 annual balance 4; queue length 5 |
| Create Alice future Sick 114 for Nov 25-26 | Sick balance 6; sick days taken still 2 |
| Create Alice 2027 annual 114 for Jan 10-19 | 2027 annual balance 0; 2026 balance stays 7 |
| Create Chloe Sick 114 ending exactly seven days ago | Sick balance 9; sick days taken stays 0; queue length 5 |
| Create Chloe annual 114 starting tomorrow | Annual balance 9; queue length 5 |
| Create Alice annual 114 for Nov 23-26 without a reason | Annual balance 3; queue length 5 |
| Create Alice annual 114 while supplying protected fields | Same result as Nov 4-6 creation; applicant stays 2 and status stays PENDING |
| Extend Alice 101 from 3 to 4 days | 2026 annual balance 6; queue length 4 |
| Submit an empty edit for Alice 101 | Annual balance stays 7; queue length stays 4; date rules still pass |
| Change Alice 101 from Annual to Sick | Annual balance 10; Sick balance 5 |
| Move Alice 101 to Feb 10-12, 2027 | 2026 annual balance 10; 2027 annual balance 7 |
| Cancel Alice Pending 101 | Annual balance 10; queue length 3 |
| Cancel Alice future Approved 102 | Annual balance 9; queue length stays 4; retain approval_comment |
| Cancel Alice backdated Pending 106 | Sick balance 11; queue length 3 |
| Approve Brian 107 | Annual balance stays 5; queue length 3 |
| Reject Brian 107 | Annual balance 10; queue length 3 |
| Kevin approves own 110 | Annual balance stays 11; queue length 3; can_cancel true |
| Approve Alice backdated 106 | Sick balance stays 8; sick days taken becomes 5; queue length 3 |

Every rejected/stale write leaves the world unchanged. In particular, a second
cancel/rejection cannot release any reservation twice. Failed examples refer
to baseline final-state records rather than secretly applying earlier scenarios.

## v1.1 scenarios

Every v1.1 scenario is implemented, and the backend contract tests replay it.
They follow the [v1.1 revision](../docs/api_contract.md#v11-revision-provisional).
No scenario is marked `"status": "planned"` any more. The supplementary records
below come from the `extra_leave` fixture in `leave/demo.py`.

Two v1.0 create examples (`created` and `applicant_and_status_ignored`) use
Nov 4-6 instead of Nov 6-7. Three days are never automatic, so they stay
Pending in both versions; Nov 6-7 is Auto-approved under the v1.1 rules.

### Supplementary v1.1 records

The baseline stays as above. A scenario adds these records only when its
`setup.extra_leave` lists them. Each was valid, and decided by the v1.1 rules,
when created, given the records that existed at that time. IDs start at 201 so
they never collide with records a scenario creates. A scenario starts from
records 101 to 113 plus only the records its `setup.extra_leave` lists. The next
generated ID is one greater than the highest inserted ID: 114 without
supplementary records, 202 after `[201]` and 203 after `[202]`.

| ID | Applicant | Type | Start | End | Days | Status | Reason | Approval comment | Created | Updated |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 201 | 3 | ANNUAL | 2026-11-09 | 2026-11-09 | 1 | AUTO_APPROVED | "" | "" | 2026-10-28 | 2026-10-28 |
| 202 | 3 | ANNUAL | 2026-11-11 | 2026-11-11 | 1 | AUTO_APPROVED | "" | "" | 2026-10-28 | 2026-10-28 |
| 203 | 2 | ANNUAL | 2026-11-05 | 2026-11-05 | 1 | AUTO_APPROVED | "" | "" | 2026-10-31 | 2026-10-31 |
| 204 | 4 | ANNUAL | 2026-10-30 | 2026-10-30 | 1 | AUTO_APPROVED | "" | "" | 2026-10-20 | 2026-10-20 |
| 205 | 2 | SPECIAL | 2026-11-09 | 2026-11-09 | 1 | PENDING | Wedding. | "" | 2026-11-01 | 2026-11-01 |
| 206 | 4 | ANNUAL | 2027-01-12 | 2027-01-12 | 1 | AUTO_APPROVED | "" | "" | 2026-11-01 | 2026-11-01 |
| 207 | 3 | SPECIAL | 2027-07-06 | 2027-07-06 | 1 | AUTO_APPROVED | Birthday. | "" | 2026-11-01 | 2026-11-01 |

Timestamps are 09:00 Hong Kong time. With a record added, the affected figures
become: Alice annual balance 6 (203); Brian 4 (201), 3 (201 and 202); Chloe 9
(204); queue length 5 (205). Special leave (205) changes no balance.

No scenario lists 206 or 207. They exist for the local demo: `seed_demo` loads
records 101 to 113 and every supplementary record, so the demo also has future
Auto-approved Annual and Special leave (Brian's birthday is 8 July) that its
owner or the Approver can still cancel.

### v1.1 mutation checks

| Scenario | Setup | Expected accounting/state after success |
| --- | --- | --- |
| Alice annual Nov 6-7 (`annual_auto_approved`) | none | Auto-approved; annual balance 5; queue stays 4 |
| Kevin annual Nov 9-10 (`annual_auto_one_colleague_each_day`), new ID 202 | 201 | Auto-approved; one other person per day; Kevin balance 9; queue stays 4 |
| Kevin annual Nov 11 (`annual_manual_two_colleagues_same_day`), new ID 203 | 202 | Pending (111 and 202 on the same day); Kevin balance 10; queue 5 |
| Alice Special 2027-03-10 (`special_birthday_auto_approved`) | none | Auto-approved; no balance changes; queue stays 4 |
| Alice Special Nov 9 (`special_outside_birthday_window`) | none | Pending; no balance changes; queue 5 |
| Alice Special 2027-03-13 to 14 (`special_two_days`) | none | Pending; no balance changes; queue 5 |
| Chloe Special Oct 26 (`special_backdated_within_seven_days`) | none | Pending though in the birthday window (not submitted in advance); queue 5 |
| Shorten Alice 101 to Nov 10-11 (`pending_edit_auto_approved`) | none | Auto-approved; annual balance 8; queue 3 |
| Change Alice 101 to Special (`pending_edit_to_special`) | none | Pending; annual balance 10; queue stays 4 |
| Alice cancels 203 (`auto_approved_cancelled_by_owner`) | 203 | Annual balance 6 to 7 |
| Kevin cancels Brian's 201 (`approver_cancels_auto_approved`) | 201 | Brian balance 4 to 5 |
| Alice cancels Special 205 (`special_pending_cancelled`) | 205 | No balance changes; queue 5 to 4 |
| Kevin approves Special 205 (`special_approved`) | 205 | No balance changes; queue 5 to 4 |

Rejected remaining planned writes (`auto_approved_not_editable`, the cancel
403/409 cases and
`auto_approved_not_pending`) leave the world unchanged.

## Files

There are 18 endpoint files and one shared error file, with 196 scenarios in total.

| File | Method and path | Status | Related tickets | Scenarios |
| --- | --- | --- | --- | --- |
| [accounts.create.json](accounts.create.json) | POST /accounts/ | implemented | #8 | 10 |
| [accounts.get.json](accounts.get.json) | GET /accounts/{id}/ | implemented | #8 | 5 |
| [accounts.list.json](accounts.list.json) | GET /accounts/ | implemented | #8 | 3 |
| [accounts.update.json](accounts.update.json) | PATCH /accounts/{id}/ | implemented | #8 | 13 |
| [approvals.list.json](approvals.list.json) | GET /approvals/ | implemented | #15 | 4 |
| [auth.login.json](auth.login.json) | POST /auth/login/ | implemented | #7 | 8 |
| [auth.logout.json](auth.logout.json) | POST /auth/logout/ | implemented | #7 | 3 |
| [auth.me.json](auth.me.json) | GET /auth/me/ | implemented | #7 | 3 |
| [common.errors.json](common.errors.json) | * * | implemented | #2 / #7 | 7 |
| [csrf.get.json](csrf.get.json) | GET /csrf/ | implemented | #2 | 1 |
| [dashboard.get.json](dashboard.get.json) | GET /dashboard/ | implemented | #17 / #18 | 7 |
| [health.get.json](health.get.json) | GET /health/ | implemented | #2 | 2 |
| [leave-applications.cancel.json](leave-applications.cancel.json) | POST /leave-applications/{id}/cancel/ | implemented | #13 / #14 | 18 |
| [leave-applications.create.json](leave-applications.create.json) | POST /leave-applications/ | implemented | #10 / #11 | 32 |
| [leave-applications.decision.json](leave-applications.decision.json) | POST /leave-applications/{id}/decision/ | implemented | #15 | 19 |
| [leave-applications.get.json](leave-applications.get.json) | GET /leave-applications/{id}/ | implemented | #17 / #13 | 11 |
| [leave-applications.list.json](leave-applications.list.json) | GET /leave-applications/ | implemented | #17 | 8 |
| [leave-applications.update.json](leave-applications.update.json) | PATCH /leave-applications/{id}/ | implemented | #10 / #13 | 29 |
| [staff-leave.list.json](staff-leave.list.json) | GET /staff-leave/ | implemented | #18 | 13 |

The shared contract defines validation, permissions, ordering and what the
frontend must refresh after a successful write. Update the contract, these
examples and the contract changelog together when the agreement changes.
The four product interpretations in the contract remain working defaults until
the owners resolve them with client evidence.
