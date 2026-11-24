# Shared API contract

This file is the single source of truth for the interface between the LeaveFlowSE
frontend and backend. The endpoint sections describe the implemented v1.0
interface. The [v1.1 revision](#v11-revision-provisional) below adds to it. The
backend and the frontend implement all of it.

The [G03 Full Spec](full_spec.md) and explicit client follow-ups decide product
behaviour. Everything below that the client did not ask for is a team convention
and is labelled as one. Complete request and response examples are in
[`../contract/`](../contract/README.md). To change anything here, follow
[Changing this contract](#changing-this-contract).

## v1.1 revision (provisional)

Product authority: [Requirement Change Memo v1](full_spec.md#v11-requirement-changes)
and the [client answers](full_spec.md#v11-client-clarification). Tickets: #69
(this agreement), #70 to #73 (backend), #74 to #76 (frontend). Executable
examples are the [v1.1 scenarios](../contract/README.md#v11-scenarios) in
`../contract/`.

### Status: a starting point, expected to change

This revision was written before any v1.1 code existed. The backend now
implements all of it (#70 to #73), and the backend tests replay every v1.1
scenario. The shape stayed additive: two new enum values, no new endpoints, no
new error codes and no new response fields. Nothing is planned any more, so the
rules below for changing planned behaviour no longer apply. Change v1.1
behaviour like any implemented endpoint, following
[Changing this contract](#changing-this-contract).

- **Backend owners may change it.** If the real business logic needs a
  different rule, check order, message or example, change it in your ticket PR.
  Do not stop and wait first, and do not open a separate contract PR. Still
  write down the evidence, the affected tickets and whether the change is
  additive or breaking (rule 4 in
  [Changing this contract](#changing-this-contract)). In the same PR, update
  this section, the affected JSON examples, the examples README and the
  changelog, and describe the change under "API contract change". Product
  behaviour must still follow the Full Spec and the client answers.
- **Agreement is needed only when someone already depends on it.** If the
  change is breaking and a frontend ticket has already merged code or opened a
  PR that uses the changed behaviour, mention that owner and get their OK in the
  PR before merging. Recheck those dependencies just before merging. If no
  published frontend code uses it yet, mentioning them is enough.
- **Frontend owners** build against the planned examples and must not depend
  on example wording, IDs or anything not written here. Your PR says which
  planned scenarios it relies on, so the backend owner knows to ask you. Work
  that is not in a PR yet is not protected: compare it with the latest contract
  on `main` before opening your PR and again before merging, and adapt it.
- Publishing (pushing, opening PRs, labels, mentions) still needs the person's
  own go-ahead, as in rule 7.
- When the backend matches a planned scenario, its ticket deletes that
  scenario's `"status"` and `"tickets"` so the replay test starts checking it.

### Wire values

| Field | v1.0 values | Added in v1.1 |
| --- | --- | --- |
| `type` | `ANNUAL`, `SICK` | `SPECIAL` |
| `status` | `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED` | `AUTO_APPROVED` |

Show `AUTO_APPROVED` as "Auto-approved", never as "Approved". An automatic
decision leaves `approval_comment` as `""`; there is no system comment and no
extra field naming who decided. Consumers should show an unknown enum value as
its raw text instead of failing, so a later addition is not breaking.

`APPROVED` and `AUTO_APPROVED` together are an *approved absence*. Wherever
v1.0 treats Approved leave as holding its days (reservations, personal overlap,
cancellation before the start date), Auto-approved behaves the same.

### Create and Pending edit

`POST /leave-applications/` and `PATCH /leave-applications/{id}/` keep their
request fields. `type` also accepts `SPECIAL`. All v1.0 validation stays, plus
these Special rules (400 `validation_error`):

| Rule | Error key |
| --- | --- |
| Special leave whose reason is empty after trimming, at any length | `reason` |
| Special leave whose `end_date` is earlier than the business date minus 7 days | `end_date` |

Special leave may start in the past (within that limit), today or later. It
reserves no Annual or Sick quota, but it blocks overlapping personal leave like
any Pending or approved record. Annual leave with insufficient balance is still
refused at submission (`non_field_errors`), including on a Pending edit.

After validation, inside the same `business_write()`, the server sets the
status. The client never sends it.

| Type | `AUTO_APPROVED` when all are true, otherwise `PENDING` |
| --- | --- |
| `ANNUAL` | At most 2 days. Balance sufficient (already guaranteed by validation). On every requested day, at most 1 *other* person has approved-absence leave of any type. |
| `SPECIAL` | Exactly 1 day. The day is within 7 days before or after the applicant's birthday in that year, inclusive. `start_date` is after the business date. At most 1 other person has approved-absence leave that day. |
| `SICK` | Never automatic. |

- Count distinct other applicants per day, including the Approver, over
  `APPROVED` and `AUTO_APPROVED` records only. Pending, Rejected and Cancelled
  never count. A different colleague on each of two days is allowed.
- A 29 February birthday falls on 28 February in non-leap years (team
  convention; the client accepts 28 February or 1 March). Cross-year periods
  stay invalid, so the window is never wrapped across a year.
- Eligibility never depends on the occasion or the reason text.
- A Pending edit is validated as a whole (excluding its own old reservation and
  dates), then the same decision runs. An eligible edit is saved as
  `AUTO_APPROVED`; otherwise it stays `PENDING`. Nothing re-evaluates stored
  records later, and the migration does not rewrite v1.0 records.

**Success:** create is 201 and edit is 200, `{"data": Leave}`, with `status`
either `PENDING` or `AUTO_APPROVED`. Clients read the returned status instead
of assuming Pending. An Auto-approved result has `can_edit` false, and
`can_cancel` true while its start date is in the future.

### Edit and decision guards

Only `PENDING` records are editable or decidable. `AUTO_APPROVED`, like
`APPROVED`, returns 409 `state_conflict` from `PATCH` and from
`POST /leave-applications/{id}/decision/`. The approval queue and
`pending_application_count` stay Pending-only and include Pending Special leave.

### Cancellation

`POST /leave-applications/{id}/cancel/` stays the only cancel endpoint, with the
same request and response shape. The rules are the same for every type.

- **Owner:** as in v1.0, with Auto-approved added: `PENDING` at any date, or
  `APPROVED`/`AUTO_APPROVED` with `start_date` after the business date.
- **Approver on another person's record:** only `AUTO_APPROVED` with
  `start_date` after the business date.
- **Staff on another person's record:** never.

Order of checks: session (403 `not_authenticated`), record exists (404
`not_found`), then:

| Viewer and record | Result |
| --- | --- |
| Owner, eligible | 200 |
| Owner, not eligible | 409 `state_conflict` |
| Approver, another person's future `AUTO_APPROVED` | 200 |
| Approver, another person's `PENDING` or `APPROVED` | 403 `permission_denied` |
| Approver, another person's started `AUTO_APPROVED`, `REJECTED` or `CANCELLED` | 409 `state_conflict` |
| Staff, another person's record | 403 `permission_denied` |

The 409 on final states makes a lost race (someone cancelled first) read as a
state change, not a permission error. Success is 200 `{"data": Leave}`,
`CANCELLED`, both flags false, `approval_comment` kept and the reservation
released once. Write it as one conditional update on the old status and date
inside `business_write()`.

### Viewer flags

`can_edit` is unchanged: owner and `PENDING`. `can_cancel` follows the table
above for the viewer reading the record. In `GET /staff-leave/` the Approver
sees `can_cancel: true` on another person's future Auto-approved record, which
is the entry point for cancelling it from `/records`. Flags remain hints; every
write rechecks.

### Reads and balances

- Every leave-returning endpoint may return the new values: history, detail,
  staff-date records, the queue and decision responses. Shapes are unchanged,
  and `applicant_summary` still excludes birthdays.
- `annual_leave_balance` counts `ANNUAL` records that are `PENDING`, `APPROVED`
  or `AUTO_APPROVED`. Special leave never changes a balance. Sick leave is never
  automatic, so `sick_days_taken` is unchanged.
- No birthday or colleague-absence data is sent for browser-side eligibility
  checks. The frontend may explain the rules, but the response status is the
  only outcome.

### After success, refresh

Create, edit and cancel (including the Approver's cancel) invalidate the same
private queries as in v1.0: dashboard, leave history, the affected application,
the approval queue and the staff leave records. After an uncertain write
result, re-read before letting the user retry.

### Backend notes

Read colleagues' absences, decide the status and save in one
`business_write()`, so two concurrent applications for the same day cannot both
be auto-approved from the same stale count. Test distinct people, inclusive per-day overlap, the birthday window
edges and concurrent writes with the real SQLite transaction mechanism (see
[Business writes and SQLite](#business-writes-and-sqlite)).

### Not included

Special leave quotas, occasion lists, attachments, notifications, reports,
background re-evaluation, editing Auto-approved or Approved leave, and the
Approver cancelling another person's Pending or manually Approved leave.

## Transport, identity and errors

### Transport

- The browser calls `/api` on the frontend's own origin. Every endpoint path ends
  in `/`.
- JSON fields use `snake_case`. IDs are stable database integers.
- A successful JSON response is `{ "data": ... }`. Collections use `data.items`;
  pagination is not required yet. A successful logout is 204 with no body.
- An error response is `{ "error": { "code": "...", "message": "...", "fields": {} } }`.
  `fields` maps field names to arrays of messages, and `non_field_errors` is
  allowed. Clients branch on `code`, never on the English message. Unexpected
  server failures may be non-JSON; the shared client then reports a generic
  `request_failed` error without exposing details.
- JSON writes send `Content-Type: application/json` and
  `Accept: application/json`.

### Dates

- Dates use `YYYY-MM-DD`. Event timestamps are timezone-aware ISO 8601.
- The business date is `timezone.localdate()` in `Asia/Hong_Kong`, not the
  browser's timezone or the UTC date.
- Leave periods are inclusive calendar dates. Never parse a date-only value
  with `new Date('YYYY-MM-DD')` and then read or format it in local time; that
  shifts the day. Keep dates as strings, or do calendar arithmetic explicitly
  in UTC (for example `T00:00:00Z` with `getUTCDate`).

### Sessions and CSRF

- Sessions use Django's database session backend with HttpOnly, SameSite=Lax
  cookies. There is no JWT, no browser token storage and no separate CORS API.
- Call `GET /csrf/` and send its `data.csrf_token` as `X-CSRFToken` on every
  write, including login and logout. Login rotates the CSRF secret, so fetch a
  fresh token after a successful login. `apiRequest` fetches the token, and #20
  resets it on sign-in and sign-out.
- Login and logout clear the frontend's cached private data.

### Access control

The backend enforces authentication, ownership and the business role. DRF
defaults to authenticated access, and only explicitly public endpoints opt out.
A missing session is 403 `not_authenticated`, not 401; the codes are listed under
[Codes that depend on the endpoint](#codes-that-depend-on-the-endpoint).

### Common errors

These apply to every endpoint and are not repeated in each endpoint's section.
Every one uses the standard error shape with `fields` set to `{}`. Examples are
in [common.errors.json](../contract/common.errors.json).

| Status | Code | When it happens |
| --- | --- | --- |
| 400 | `parse_error` | The request body is malformed JSON. Only endpoints that parse a body can return it; `GET` requests and logout never do. |
| 403 | `csrf_failed` | A write has a missing, stale or invalid CSRF token or cookie. On a signed-in write it can be returned before a role or ownership check. |
| 404 | `not_found` | The `/api` path matches no route. Unmatched paths use the same error shape. A missing record on a real route is covered by each endpoint's own errors. |
| 405 | `method_not_allowed` | The method is not supported on a routed endpoint. |
| 406 | `not_acceptable` | `Accept` cannot be served as JSON. |
| 415 | `unsupported_media_type` | `Content-Type` of a parsed body is not supported. Only endpoints that parse a body can return it. |
| 503 | `database_busy` | The database lock timed out inside the DRF boundary. |

Health turns a lock during its probe into `not_ready`. A lock while reading the
session, before the probe, can still produce `database_busy`; CSRF can hit the
same problem for an existing session. Middleware or unhandled server failures
can be non-JSON and are outside this list.

Writes are never retried automatically. After an uncertain network result,
re-read the current state before trying again.

### Codes that depend on the endpoint

Each endpoint lists the ones it can return.

| Status | Code | Meaning |
| --- | --- | --- |
| 403 | `not_authenticated` | No session or an expired session |
| 403 | `permission_denied` | The signed-in user's role or ownership is not allowed |
| 400 | `validation_error` | Invalid fields or a business rule failed; the keys are listed per endpoint |
| 404 | `not_found` | The requested record does not exist |
| 409 | `state_conflict` | The requested change is no longer allowed for the record's current state |
| 409 | `application_changed` | The application was edited after the Approver opened it |
| 401 | `invalid_credentials` | Unknown email, wrong password or inactive account |
| 429 | `throttled` | Login limit reached; the `Retry-After` header gives seconds |
| 503 | `not_ready` | Health's real account-table probe failed |

### Caching

Reads and login responses must not cache private data. The successful auth,
account and CSRF responses below send `Cache-Control: no-store`. Implemented
error responses do not all send it, and health has no explicit cache header; this
is a known gap, not finished behaviour. Every response from a leave, dashboard,
approval or staff-record endpoint, including errors, sends `Cache-Control: no-store`.

## Implemented endpoints

Paths are relative to `/api`.

### Foundation

Owner: #2. Consumer: the shell and sign-in, #20.

| Endpoint | Access | Request | Success | Endpoint-specific errors |
| --- | --- | --- | --- | --- |
| `GET /health/` | Public | No fields | `data.status = "ok"`, only after a real account-table query succeeds | 503 `not_ready` when the probe fails |
| `GET /csrf/` | Public | No fields | `data.csrf_token`, plus the CSRF cookie; no-store | None |

### Authentication

Owner: #7. Consumers: the shell and sign-in, #20.

| Endpoint | Access | Request | Success | Endpoint-specific errors |
| --- | --- | --- | --- | --- |
| `POST /auth/login/` | Public, needs CSRF | `email`: required nonblank string, max 254, trimmed. `password`: required nonempty string, max 1024, whitespace preserved | Current-user object and the session cookie; no-store | 400 `validation_error` on `email` or `password` when missing, null, blank or oversized; 401 `invalid_credentials`; 403 `csrf_failed`; 429 `throttled` |
| `GET /auth/me/` | Signed in | No fields | Current-user object; no-store | 403 `not_authenticated` |
| `POST /auth/logout/` | Needs CSRF; works when already signed out | The body is ignored | 204; flushes the session and expires the session cookie | 403 `csrf_failed` |

Login details:

- Email matching ignores case and surrounding spaces.
- Unknown email, wrong password and an inactive account all return the same 401
  `invalid_credentials`.
- The login `email` is a plain string field, not an email-format validator. A
  nonblank but malformed email therefore reaches `invalid_credentials` instead of
  failing validation.
- Attempts are limited per client IP (`REMOTE_ADDR`) to 10 per minute by default
  (`LOGIN_THROTTLE_RATE`). Every attempt counts, successful or not. Excess
  requests return 429 `throttled` with `Retry-After`, and the client does not
  retry automatically.

Backend tickets protect their endpoints with `accounts.permissions`. `IsApprover`
allows only the Approver. `IsOwner` compares an object's owner foreign key (the
view's `owner_field`, default `applicant`) with the signed-in user. `IsOwner`
checks single objects only; list endpoints filter by the signed-in user
themselves.

The current-user object, with example values:

```json
{
  "data": {
    "id": 2,
    "email": "alice.chan@example.com",
    "name": "Alice Chan",
    "birthday": "1995-03-14",
    "staff_id": "S101",
    "department": "Engineering",
    "year_joined": 2021,
    "role": "STAFF",
    "annual_leave_quota": 12,
    "sick_leave_quota": 14
  }
}
```

### Account model

Owner: #6. Consumer: `/profile`, #21.

`accounts.User` stores `email`, `name`, `birthday`, `staff_id`, `department` and
`year_joined`, all required, plus `role` and the fixed `annual_leave_quota` (12)
and `sick_leave_quota` (14).

- The integer `id` is the stable identity. Leave records reference it, so editing
  an email keeps them linked.
- Email is normalized to lowercase and is unique regardless of case.
- Roles are `STAFF` and `APPROVER`, and both can use staff features. Quotas are
  fixed and are not editable account fields.
- `staff_id` uniqueness was not specified by the client, so it is not enforced.
- The database allows at most one Approver, and the model refuses to demote,
  deactivate or delete an existing Approver. Deployment must seed that account;
  before seeding there can be zero.
- `manage.py seed_approver` creates the single Approver from the `APPROVER_*`
  settings on deployment and does nothing once an Approver exists.
- `QuerySet.update()` and raw SQL skip the model guards, but the database
  constraints still hold.
- `User.save()` runs model validation, and the shared error handler returns its
  failures as 400 `validation_error` with `fields`.
- Never expose a password or hash, a session identifier or Django administrative
  flags.

### Implemented account-management endpoints

Owner: #8. Consumer: `/accounts`, #22.

These endpoints are Approver-only, using `accounts.permissions.IsApprover`.
`IsOwner` does not apply because they manage other people's accounts, so the list
is deliberately unfiltered. A request without a session gets 403
`not_authenticated`, and Staff get 403 `permission_denied`, even for their own
account and before any object lookup. Only an authorized Approver can get 404
`not_found` for an absent account. Writes need the CSRF token. Responses are
no-store.

| Endpoint | Request | Success | Endpoint-specific errors |
| --- | --- | --- | --- |
| `GET /accounts/` | No supported query fields; unknown queries are ignored | `data.items`: every account, including the Approver, ordered by case-insensitive name ascending, then `id` ascending | 403 `not_authenticated`, 403 `permission_denied` |
| `GET /accounts/{id}/` | Required positive integer `id` | `data`: one account | 403 `not_authenticated`, 403 `permission_denied`, 404 `not_found` |
| `POST /accounts/` | All seven fields below, required | 201 `data`: the new Staff account | 403 `not_authenticated`, 403 `permission_denied`, 403 `csrf_failed`, 400 `validation_error` |
| `PATCH /accounts/{id}/` | Required positive integer `id`; any subset of the seven fields, including `{}` | `data`: the updated account | 403 `not_authenticated`, 403 `permission_denied`, 403 `csrf_failed`, 404 `not_found`, 400 `validation_error` |

Account objects have the same shape as the current-user object. The list returns
full objects so an edit form needs no second request. There is no `PUT` or
`DELETE`. Every response is a single object except the account list.

Request fields are `email`, `name`, `birthday`, `staff_id`, `department`,
`year_joined` and `password`:

```json
{
  "email": "daniel.ho@example.com",
  "name": "Daniel Ho",
  "birthday": "1994-01-16",
  "staff_id": "S104",
  "department": "Product",
  "year_joined": 2022,
  "password": "Cedar!River9-Lantern"
}
```

Rules for the request:

- `POST` requires all seven fields. `PATCH` accepts any subset, including an
  empty body, but no supplied field can be blank or null.
- Editing `email` keeps the account's `id`, so earlier leave stays attached.
- `id`, `role`, the 12 and 14 day entitlements and Django administrative flags
  are never writable. If a request includes them they are ignored, not rejected.
  `POST` always creates a Staff account.
- Problems return 400 `validation_error` with `fields` keyed by field name,
  including `password` for a rejected password. A race on a uniqueness or other
  constraint at save time may use `non_field_errors`, still as 400
  `validation_error`.

Field limits. A violation is reported under the matching field name.

| Field | Type and limits, beyond the required and partial rules above |
| --- | --- |
| `email` | Valid email string, max 254; trimmed and lowercased; unique ignoring case |
| `name` | Trimmed nonblank string, max 255 |
| `birthday` | Real `YYYY-MM-DD` date, strictly before the business date |
| `staff_id` | Trimmed nonblank string, max 64; not necessarily unique |
| `department` | Trimmed nonblank string, max 255 |
| `year_joined` | Integer from 1900 through the business year, inclusive |
| `password` | Nonempty string, max 1024, no trimming; Django's current validators require at least 8 characters and reject common, all-numeric or similar passwords |

**After success, refresh:**

- After `POST`: the account list and the new account.
- After `PATCH`: the account list, that account, the approval queue and the staff
  leave records, because their summaries use current profile details. Also the
  current user when the Approver edited their own account.
- Reads refresh nothing.

#### Initial password

The Approver chooses the initial password when creating an account and gives it
to the staff member outside the application. There is no email delivery, public
registration, forced change at first sign-in, self-service password change or
forgotten-password flow in this release. To reset a password, the Approver sends
`PATCH /accounts/{id}/` with a new `password`.

Passwords pass Django's configured validators (`AUTH_PASSWORD_VALIDATORS`),
checked against the account's new email, name and staff ID, and are stored
hashed. They are never returned. Changing a Staff member's password ends all
of their sessions. When the Approver changes their own, the session that sent
the request stays signed in and their other sessions end.

#### One Approver at all times

The API has no role field and no delete. The model rejects demoting,
deactivating or deleting the Approver and rejects a second one.

### Leave views and approvals
Implemented in `leave/read_views.py`. All three are `no-store`, including their
errors. The balance is derived per calendar year from stored records by
`leave/accounting.py` on top of `leave/rules.py`'s year-scoped reservations, so it matches what submission reserved; `can_edit` and `can_cancel` come from
`leave/eligibility.py`, which the edit and cancel endpoints reuse.

Staff records by date are implemented in `leave/read_views.py`
(`StaffLeaveView`) on top of `leave/queries.py`. `applications_covering(day)`
selects by inclusive leave dates, never by submission date. `pending_applications()`
is the single definition of "awaiting approval", shared by the dashboard's
`pending_application_count` and the approval queue (#15), so the count always
equals the queue length in the same database snapshot.

Approvals are implemented in `leave/approval_views.py`, with the transition in `leave/decisions.py`. The queue reads `leave/queries.py`'s `pending_applications()`, the same definition as the dashboard's `pending_application_count`. A decision runs inside `business_write()` and makes one conditional transition from Pending, so approval keeps the submitted reservation, rejection releases it once, and a repeated or stale decision is a
409 that changes nothing. Balances are derived from records, so no ledger entry is added or removed.

#### `GET /leave-applications/`

List the signed-in user's own leave history.

**Tickets:** #17. **Used by:** `/requests` (#25) and the dashboard history
(#24, #25).

**Access:** Any signed-in user. The list is filtered to `applicant` equal to the
viewer, including for the Approver. Other people's records are omitted, and
private data is never sent for the browser to filter.

**Request:** No body. There are no fields or supported filters. Optional status,
type, year and date filters and pagination are deferred team proposals. Unknown
query parameters are ignored and cannot widen ownership.

**Success:** 200 `{"data": {"items": [Leave]}}`. The team default is all stored
statuses and years, including `CANCELLED`. Empty history returns `items: []`.
Ordering is `created_at` descending, then `id` descending.

**Errors:**

| Status | Code | When | Field key |
| --- | --- | --- | --- |
| 403 | `not_authenticated` | No session | None |

There is no ownership 403 and no missing-object 404. Common errors also apply.

**Example file:** [leave-applications.list.json](../contract/leave-applications.list.json)

#### `GET /leave-applications/{id}/`

Read one of the signed-in user's own leave applications.

**Tickets:** #17, with #13. **Used by:** the deep link `/requests/{id}/edit` (#28).

**Access:** Signed in, and `IsOwner`. The record is looked up first, then
ownership is checked. A record that exists but belongs to someone else returns
403 `permission_denied`, including for the Approver. A missing record returns 404
`not_found`. This preserves `IsOwner`.

**Request:** Required positive integer path `id`. No body and no supported query
fields.

**Success:** 200 `{"data": Leave}` in any stored status. The edit page can explain
that a final-state record is ineligible through the flags, instead of the API
returning a false 404.

**Errors:**

| Status | Code | When | Field key |
| --- | --- | --- | --- |
| 403 | `not_authenticated` | No session | None |
| 403 | `permission_denied` | The record belongs to another user, including when the viewer is the Approver | None |
| 404 | `not_found` | The record does not exist | None |

Common errors also apply.

**Example file:** [leave-applications.get.json](../contract/leave-applications.get.json)

#### `GET /dashboard/`

Show the signed-in user's own leave figures, plus the company's pending count for the Approver.

The Approver's count of applications awaiting approval is
`pending_application_count` on this endpoint (#18). There is no separate count endpoint.

**Tickets:** #17, #18. **Used by:** `/dashboard` (#24). The history list is
fetched separately from `GET /leave-applications/` for #25, not embedded in a
second shape.

**Access:** Any signed-in user. The personal figures describe the viewer, even for
the Approver. The company pending count is Approver-only. There is no selector
for another person.

**Request:** No body. There are no fields and no supported year parameter, and
unknown query parameters are ignored.

**Success:** 200 `{"data": Dashboard}`. Every field below is required except the
role-conditional count, and the numeric fields are nonnegative integers.

| Dashboard field | Exact definition |
| --- | --- |
| `business_date` | Current `YYYY-MM-DD` in `Asia/Hong_Kong`; team technical context for date-sensitive flags |
| `year` | Integer, `business_date.year` |
| `annual_leave_quota` | 12 for this year |
| `annual_leave_balance` | 12 minus the sum of `days` over the viewer's `ANNUAL` `PENDING` or `APPROVED` records in `year`; full periods, future or elapsed; excludes `REJECTED`, `CANCELLED` and all other years |
| `sick_days_taken` | elapsed `APPROVED` `SICK` dates in `year`, from `max(start_date, Jan 1)` through `min(end_date, business_date, Dec 31)`, inclusive if nonempty; `PENDING`, `REJECTED`, `CANCELLED` and future days contribute zero |
| `pending_application_count` | Approver only: all `PENDING` records across applicants, types and years, including the Approver's own; equals the queue length in the same database snapshot. Omit it for Staff, not null or a zero placeholder |

Sick days taken differs from quota reservation. Pending Sick leave reserves its
full period but contributes zero taken days. The profile gets the 14-day Sick
quota from the account, so no extra Sick-balance dashboard field is required. The
dashboard and the queue can differ when read at different times around a write.
`QuerySet.update()` and raw SQL skip the model guards. The database constraints still stop a second Approver, but cannot stop the only Approver being demoted or deactivated this way.

**Errors:**

| Status | Code | When | Field key |
| --- | --- | --- | --- |
| 403 | `not_authenticated` | No session | None |

There is no validation error and no missing-object 404. Common errors also apply.

**Example file:** [dashboard.get.json](../contract/dashboard.get.json)

#### `GET /staff-leave/?date=YYYY-MM-DD`

List every leave record that covers one date, for the Approver.

**Tickets:** #18. **Used by:** `/records` (#31).

**Access:** Approver only. No session returns 403 `not_authenticated`, and Staff
get 403 `permission_denied` before the query is validated. All applicants,
including the Approver, are in scope, with no ownership restriction.

**Request:** No body. The query `date` is required and must be exactly one
nonblank, real `YYYY-MM-DD` string. A missing, empty, repeated, malformed or
impossible date returns 400 `validation_error` on `date`. Past, today, future
and other-year dates are allowed. There are no other supported filters, and
unknown query parameters are ignored.

**Success:** 200 `{"data": {"date": date, "items": [LeaveWithApplicant]}}`,
matching `start_date <= date <= end_date`. Records are selected by leave date, not
submission date. The team default, awaiting #18 and #31 confirmation, is all
stored statuses, including `REJECTED` and `CANCELLED`, so this query is not an
Approved-only attendance list. No matches returns `items: []`. Ordering is
`start_date` ascending, then `id` ascending.

**Errors:**

| Status | Code | When | Field key |
| --- | --- | --- | --- |
| 403 | `not_authenticated` | No session | None |
| 403 | `permission_denied` | The user is Staff | None |
| 400 | `validation_error` | `date` is missing, empty, repeated, malformed or impossible | `date` |

A valid date with no matches is not a 404. Common errors also apply.

**Example file:** [staff-leave.list.json](../contract/staff-leave.list.json)

#### `GET /approvals/`

List every pending application for the Approver to decide.

**Tickets:** #15. **Used by:** `/approvals` (#30).

**Access:** Approver only. No session returns 403 `not_authenticated`, and Staff
get 403 `permission_denied`. Other people's records are included on purpose.

**Request:** No body. There are no fields or supported filters, and unknown
query parameters are ignored.

**Success:** 200 `{"data": {"items": [LeaveWithApplicant]}}` with all `PENDING`
applications, of both types and all years, including the Approver's own. Empty
returns `items: []`. `applicant_summary` always contains `id`, `name`,
`staff_id` and `department`. Ordering is `start_date` ascending, then `id`
ascending, matching the #10 leave model.

**Errors:**

| Status | Code | When | Field key |
| --- | --- | --- | --- |
| 403 | `not_authenticated` | No session | None |
| 403 | `permission_denied` | The user is Staff | None |

There is no missing-object 404. Common errors also apply.

**Example file:** [approvals.list.json](../contract/approvals.list.json)

#### `POST /leave-applications/{id}/decision/`

Approve or reject a pending leave application.

**Tickets:** #15. **Used by:** `/approvals` (#30) and the dashboard refresh (#24);
the change also shows in `/requests` (#25), the edit detail (#28) and `/records`
(#31).

**Access:** Approver only, for their own and others' records, including
self-approval. No session returns 403 `not_authenticated`. Staff get 403
`permission_denied` before any record lookup. For an authorized Approver, a
missing record returns 404 `not_found`.

**Request:** Required positive integer `id`, and:

| Field | Rules |
| --- | --- |
| `decision` | Required string, `APPROVED` or `REJECTED`; no null |
| `comment` | Optional string, trimmed, max 1000, default `""`; no null |
| `reviewed_updated_at` | Required ISO 8601 timestamp, the `updated_at` of the record the Approver reviewed; no null |

Only these fields are writable. `approval_comment` is response-only. A leave
longer than 4 days requires a nonempty trimmed `comment` for both approval and
rejection, and an absent or blank one fails on `comment`. Up to 4 days may use
`""`. No date, reason or quota changes are accepted.

Order of checks: access (403), then request fields (400 on `decision`, `comment` or `reviewed_updated_at`), then the record's existence (404), then its state (409 `state_conflict`), then its revision (409 `application_changed`), and only then the long-leave comment rule (400 on `comment`).

**State guard:** The record must still be `PENDING`. Any other status, or a
repeated decision, returns 409 `state_conflict`. After the body is parsed and
access is checked, the state is checked before the conditional comment rule.
Submission date rules are not reapplied at decision time.

**Revision guard:** `reviewed_updated_at` must be the same moment as the record's
current `updated_at`. Otherwise the applicant edited the record after the Approver
opened it, and the response is 409 `application_changed` with no change. Any edit
counts, even one that leaves the values the same. The client should reload the
queue so the Approver can review the latest details and decide again.

**Success:** 200 `{"data": LeaveWithApplicant}` with the chosen status, the
normalized `approval_comment`, a new `updated_at` and flags specific to the
viewer. Approval keeps the reservation; rejection releases it once.

**Errors:**

| Status | Code | When | Field key |
| --- | --- | --- | --- |
| 403 | `not_authenticated` | No session | None |
| 403 | `permission_denied` | The user is Staff | None |
| 404 | `not_found` | The record does not exist | None |
| 409 | `state_conflict` | The record is no longer `PENDING`, including a repeated decision | None |
| 409 | `application_changed` | The record was edited after the Approver opened it | None |
| 400 | `validation_error` | `decision` is missing or invalid | `decision` |
| 400 | `validation_error` | `comment` is null or oversized | `comment` |
| 400 | `validation_error` | `reviewed_updated_at` is missing, null or not a timestamp | `reviewed_updated_at` |
| 400 | `validation_error` | The leave is longer than 4 days and the comment is absent or blank | `comment` |

Common errors also apply.

**After success, refresh:** dashboard, leave history, this application, the
approval queue and the staff leave records.

**Example file:** [leave-applications.decision.json](../contract/leave-applications.decision.json)


## Leave data shapes

These are team technical agreements, aligned with the #10 leave model. They are
not client clarifications.

### Leave object

All fields are present and non-null. Personal history, detail, and the create,
edit and cancel responses use this one object.

| Field | JSON type and exact meaning |
| --- | --- |
| `id` | Positive integer leave record ID |
| `applicant` | Positive integer account ID, matching the #10 leave model's serializer |
| `type` | `ANNUAL` or `SICK`; v1.1 adds `SPECIAL` (see [v1.1 revision](#v11-revision-provisional)) |
| `start_date` | `YYYY-MM-DD` date, inclusive |
| `end_date` | `YYYY-MM-DD` date, inclusive; same year as `start_date` |
| `days` | Integer of at least 1; `(end_date - start_date).days + 1`; derived by the server |
| `reason` | String, max 1000; `""` when absent |
| `status` | `PENDING`, `APPROVED`, `REJECTED` or `CANCELLED`; v1.1 adds `AUTO_APPROVED` |
| `approval_comment` | String, max 1000; `""` before a decision or when the optional comment was omitted; kept on cancellation |
| `created_at` | Timezone-aware ISO 8601 timestamp, immutable |
| `updated_at` | Timezone-aware ISO 8601 timestamp of the last persisted change, including status changes |
| `can_edit` | Boolean: the viewer owns the record and its status is `PENDING` |
| `can_cancel` | Boolean. v1.0: the viewer owns the record and either its status is `PENDING`, or its status is `APPROVED` and `start_date` is after the Hong Kong business date. v1.1: follows [Cancellation](#cancellation) for the current viewer, including future Auto-approved leave and the Approver exception |

Pending leave stays cancellable after its dates pass. Approved leave is not
cancellable on its start date or later. The Approver owns only their own
records. `can_edit` and `can_cancel` describe status and date eligibility at read
time. They do not guarantee that a later edit passes quota and date rules or that
the state stays unchanged, so every rule is rechecked inside the write
transaction.

`applicant` stays a plain integer in every response. Screens that need the
applicant's name use `applicant_summary`, below.

### `applicant_summary`

`LeaveWithApplicant` is the Leave object plus exactly one more field,
`applicant_summary`:

```json
{ "id": 2, "name": "Alice Chan", "staff_id": "S101", "department": "Engineering" }
```

- Its `id` equals `applicant`.
- The values are the applicant's current account details, not a historical
  snapshot.
- Do not include email, birthday, quotas or passwords.
- Flags remain specific to the viewer.
- It is reused in the approval queue, the decision response and the staff leave
  records.

### Create and edit fields

Only these four fields are writable. Undeclared and read-only fields are ignored,
and the session supplies `applicant`. `PATCH` merges the supplied fields with the
stored values.

| Field | Type and limits | `POST` | `PATCH` | Error key |
| --- | --- | --- | --- | --- |
| `type` | `ANNUAL` or `SICK`, case-sensitive; no null | Required | Optional; an omitted field keeps its stored value | `type` |
| `start_date` | Real `YYYY-MM-DD` date; no null | Required | Optional; an omitted field keeps its stored value | `start_date` |
| `end_date` | Real `YYYY-MM-DD` date; no null | Required | Optional; an omitted field keeps its stored value | `end_date` |
| `reason` | Trimmed string, max 1000; `""` allowed; no null | Optional, default `""` | Optional; an omitted field keeps its stored value | `reason` |

### Validation rules

Every failure below is 400 `validation_error`. Syntax, required and length checks
run first. The business rules then use the complete merged record.

| Rule | Error key |
| --- | --- |
| Missing required field, null, invalid enum or date, or excessive length | The matching field |
| End before start (stop before counting days) | `end_date` |
| The dates cross a calendar-year boundary | `end_date` |
| Annual leave with `start_date` on or before the business date | `start_date` |
| Sick leave with `end_date` earlier than the business date minus 7 days | `end_date` |
| More than 4 inclusive days and the reason is empty after trimming | `reason` |
| Inclusive overlap with the user's own `PENDING` or `APPROVED` leave, of either type | `non_field_errors` |
| The days exceed the available quota for that type and leave year | `non_field_errors` |

Details:

- Sick leave ending exactly 7 days ago is allowed, and its start may be earlier.
  Future Sick leave is allowed.
- Four days need no reason; five days do.
- Date, type and reason business errors are collected before overlap. Overlap is
  then reported before quota, matching the #10 leave model. Do not promise to
  report every independent error in one response.
- A missing date over HTTP is caught by the serializer under its own key. The
  rules helper's missing-date fallback is not the normal HTTP path.
- An empty `{}` `PATCH` is allowed but still revalidates the merged application.

### Reservations

- `PENDING` and `APPROVED` leave reserve all of their days. `REJECTED` and
  `CANCELLED` leave reserve none.
- An edit excludes its own row from both the overlap check and the quota check.
- Changing the type or year releases the old reservation and reserves the new one
  in one atomic step.
- Approval keeps the reservation. Rejection and cancellation release it once.
- Totals derived from records are valid. Do not add a second ledger that
  double-charges them.

### Calendar-year accounting

The client fixes quotas per calendar year and excludes cross-year periods. Which
target years are allowed stays open. The team default for #10, #11 and #13 is to
allow any single-year period that passes the date rules, with no current-year-only
restriction.

- Charge the period's calendar year.
- Annual availability is 12 minus that year's reserved annual days. Sick
  availability is 14 minus that year's reserved sick days.
- Elapsed Approved days stay reserved in their leave year.
- A 2027 record must not reduce the 2026 balance.

`leave.rules.reserved_days()` and `remaining_quota()` take the calendar year of the period's `start_date`, and the dashboard reads through them, so reads and writes share one implementation. Accepting the target year stays open with this explicit default, while per-calendar-year quota is already a client requirement.

## Leave write endpoints

These endpoints create, edit and cancel leave. Paths are relative to `/api`.
Every response from them, including errors, sends `Cache-Control: no-store`. The JSON file linked in each section has complete
example exchanges.

The **Errors** tables list only what is specific to the endpoint, and common
errors also apply. A read endpoint changes nothing, so it has no refresh list.

### `POST /leave-applications/`

Create a leave application for the signed-in user.

**Tickets:** #10, #11. **Used by:** `/requests/new` (#27); the result also shows
in `/requests` (#25), `/dashboard` (#24) and the approval queue (#30).

**Access:** Any signed-in user, including the Approver. It creates only the
viewer's own application, and a supplied `applicant` is ignored. There is no
target record, so ownership denial and a missing-record 404 do not apply.

**Request:** `type`, `start_date`, `end_date` and optional `reason`, with the
requiredness in [Create and edit fields](#create-and-edit-fields) and every rule
in [Validation rules](#validation-rules). No query fields.

**Success:** 201 `{"data": Leave}`. The leave is `PENDING`, `approval_comment`
is `""`, the timestamps are current and both action flags are true. It reserves
the quota for its type and year. In v1.1 the result may instead be
`AUTO_APPROVED`; see [Create and Pending edit](#create-and-pending-edit).

**Errors:**

| Status | Code | When | Field key |
| --- | --- | --- | --- |
| 403 | `not_authenticated` | No session | None |
| 400 | `validation_error` | Any create rule fails | `type`, `start_date`, `end_date`, `reason` or `non_field_errors`, per the validation table |

There is no `state_conflict` on create. Common errors also apply.

**After success, refresh:** dashboard, leave history, the new application, the
approval queue and the staff leave records.

**Example file:** [leave-applications.create.json](../contract/leave-applications.create.json)


### `PATCH /leave-applications/{id}/`

Edit the signed-in user's own `PENDING` leave application.

**Tickets:** #10, #13. **Used by:** `/requests/{id}/edit` (#28) and history (#25);
the change also shows in `/dashboard` (#24), `/approvals` (#30) and `/records`
(#31).

**Access:** Signed in, and `IsOwner`. A record that exists but belongs to someone
else returns 403 `permission_denied`, including for the Approver. A missing
record returns 404 `not_found`. Ownership is checked before state.

**Request:** Required positive integer `id`, and any of the editable fields and
limits in [Create and edit fields](#create-and-edit-fields), with every rule in
[Validation rules](#validation-rules) applied to the merged record.

**State guard:** The record must still be `PENDING`. If it is now `APPROVED`,
`REJECTED` or `CANCELLED`, the response is 409 `state_conflict`, and no data or
reservation changes. After the body is parsed and access is checked, the state is
checked before business validation. Edits of a `PENDING` record serialize and
validate the latest merged row. This release has no version token and no
same-state lost-update detection. This is how #13's rule that stale requests
must not change a record is met: a request is refused when the record's current
state no longer allows it, and a balance is never restored twice.

**Success:** 200 `{"data": Leave}`, still `PENDING` (v1.1: or
`AUTO_APPROVED` when the edited application is eligible). It preserves `id`,
`applicant` and `created_at`, and updates `updated_at` and the accounting. An
empty `{}` body still revalidates.

**Errors:**

| Status | Code | When | Field key |
| --- | --- | --- | --- |
| 403 | `not_authenticated` | No session | None |
| 403 | `permission_denied` | The record belongs to another user, including when the viewer is the Approver | None |
| 404 | `not_found` | The record does not exist | None |
| 409 | `state_conflict` | The record is no longer `PENDING` | None |
| 400 | `validation_error` | Any edit rule fails on the merged record | `type`, `start_date`, `end_date`, `reason` or `non_field_errors`, per the validation table |

Common errors also apply.

**After success, refresh:** dashboard, leave history, this application, the
approval queue and the staff leave records.

**Example file:** [leave-applications.update.json](../contract/leave-applications.update.json)

### `POST /leave-applications/{id}/cancel/`

Cancel the signed-in user's own leave application. v1.1 also lets the
Approver cancel another person's future Auto-approved leave; see
[Cancellation](#cancellation).

**Tickets:** #13, #14. **Used by:** cancellation from `/requests` (#25) and the
edit page (#28); the change also shows in `/dashboard` (#24), `/approvals` (#30)
and `/records` (#31).

**Access:** Signed in, and `IsOwner`. A record that exists but belongs to someone
else returns 403 `permission_denied`, including for the Approver. A missing
record returns 404 `not_found`. Ownership is checked before state.

**Request:** Required positive integer `id`. No body; any body is ignored.

**Cancellable when:** The record is cancellable at that moment, meaning it is
`PENDING` at any date, or it is `APPROVED` with `start_date` after the business
date. Anything else returns 409 `state_conflict`: the record is already
`REJECTED` or `CANCELLED`, or it is `APPROVED` and starts today or earlier. A
record that turned from `PENDING` to `APPROVED` with a future start between the
read and the cancel is simply cancelled. Both cases restore the balance, so no
guard against this is needed.

**Success:** 200 `{"data": Leave}`, `CANCELLED`, with both flags false. Other
fields are preserved except `updated_at`. The reservation is released once.
Submission and backdating validation is not reapplied to cancellation.

**Errors:**

| Status | Code | When | Field key |
| --- | --- | --- | --- |
| 403 | `not_authenticated` | No session | None |
| 403 | `permission_denied` | The record belongs to another user, including when the viewer is the Approver | None |
| 404 | `not_found` | The record does not exist | None |
| 409 | `state_conflict` | The record is already `REJECTED` or `CANCELLED`, or is `APPROVED` and starts today or earlier | None |

There is no `validation_error`, because there is no body. Common errors also
apply.

**After success, refresh:** dashboard, leave history, this application, the
approval queue and the staff leave records.

**Example file:** [leave-applications.cancel.json](../contract/leave-applications.cancel.json)


## Business writes and SQLite

Use `core.transactions.business_write()` (implemented) as the outermost write
boundary. It uses Django `atomic(durable=True)` and SQLite `IMMEDIATE` mode, with
a bounded five-second lock wait. Read the current state, and validate ownership,
dates, overlap, quota and status, **inside** this boundary. Save the application
and its accounting effect together. On an exception, roll back the whole
operation.

Only a successful conditional transition can adjust a reservation. Approval keeps
the submitted reservation; rejection and eligible cancellation restore it once.
Editing accounts for the old reservation, including a leave-type change.

Do not:

- use `select_for_update()` as a SQLite lock;
- calculate from stale frontend data;
- rely on button disabling;
- silently retry failed mutations.

Feature tests must verify the real model with separate connections to a temporary
file-backed database. They must cover no overspending, no competing overlaps,
one-time restoration, conflicting decisions and rollback. A database-busy
response is a controlled failure, not permission to continue outside the
transaction.

## Open product interpretations and working defaults

These defaults let both teams build the same behaviour. They are not client
clarifications and stay open until the named owners resolve them.

| Question | Explicit working default | Affected tickets |
| --- | --- | --- |
| Allowed target year | Any single year passing the date rules; charge that year, with no current-year-only restriction | #10, #11, #13, #14, #17, #24, #27, #28 |
| Sick days taken | Team decision (#17), pending client confirmation: Approved Sick days in the year that have already happened, counted through the business date. Pending, Rejected, Cancelled and future days count zero. | #17, #24 |
| Cancelled personal history | Team decision (#17), pending client confirmation: personal history returns every stored status and year, Cancelled included. | #17, #25 |
| Date-record status scope | Every stored status is returned, including Rejected and Cancelled, so the query is not an Approved-only attendance list. | #18, #31 |

Other team technical proposals are the owner detail `GET`, `applicant_summary`,
the action flags, the exact ordering, the deferred history filters, the dashboard
`business_date` and `year`, strict canonical date input, and the JSON examples.
They support existing screens and rules, not new client features. No half days,
uploads, holidays, carry-over, notifications, account deletion, multiple
Approvers or self-service profile editing are added.

## Changing this contract

The step-by-step procedure is in
[the change-the-contract playbook](../playbooks/change-the-contract.md). The rules
are:

1. **One source of truth.** Read the Full Spec and the implementation first. This
   contract is the interface source of truth, and code and contract must not
   silently diverge. When a sound backend implementation differs from the
   contract, prefer updating the contract.
2. **Bring evidence.** Propose the exact request, response and rule changes with
   evidence: a Full Spec item, an existing code path or a test. Identify every
   affected endpoint and its owning and consuming tickets. Label open
   interpretations and proposed defaults.
3. **Ride along with the ticket.** A contract change goes in the ticket PR that
   needs it, not in a separate PR. That PR updates this file, the affected JSON
   examples, the examples README when its demo world or format changes, and the
   changelog. Add the `api-contract` label so contract changes are easy to find.
   Mocks and tests must use the same revision.
4. **Classify the change.**

   | Kind | Examples |
   | --- | --- |
   | Additive: existing clients stay valid | An optional response field |
   | Breaking | A required request field; a rename or removal; a type change; stricter validation; a permission change; an error code or key change; a default filter or ordering change; a changed accounting meaning |

5. **Mention the owners.** In the PR description, @mention the owners of the
   affected tickets listed in the endpoint sections and say what changes for
   them. A breaking change needs an OK from the affected owner on the other side
   before it merges.
6. **Raise it early.** If the other side needs the change before your ticket is
   finished, open your PR as a draft with the contract change first, so they can
   build on it.
7. **Publish only when asked.** Opening the PR, adding labels and mentioning
   people happen only when the teammate asks for them.
8. **Planned means provisional.** The implementing ticket may change anything
   still marked planned in its own PR without stopping first, as described in
   [the v1.1 revision status](#status-a-starting-point-expected-to-change) and
   the playbook. Rules 1 to 4, the mention in rule 5, and rules 6 and 7 still
   apply. Rule 5's OK is needed for a breaking change only when merged code or
   an open PR on the other side already uses the changed behaviour; recheck
   this before merging. Unpublished work rechecks the latest contract itself
   before opening its PR and again before merging.

## References

- Full Spec mapping: item 1 is auth and accounts; 2 is account and profile; 3 is
  dashboard and history; 4 is create, detail, edit, cancel and the shared rules; 5
  is the approval queue and decision; 6 is staff leave records by date. Later
  client clarifications override earlier text.
- Implemented code: `core/errors.py`, `core/transactions.py`,
  `accounts/permissions.py`, the `accounts` and `leave` apps, and `config/urls.py`.
- [Examples and fixed demo world](../contract/README.md)
- [Session authentication](https://www.django-rest-framework.org/api-guide/authentication/#sessionauthentication)
- [SQLite transactions](https://docs.djangoproject.com/en/5.2/ref/databases/#transactions-behavior)

## Changelog

### 2026-11-24 (v1.1 release)

Additive, examples only. The frontend now implements the v1.1 revision (#74 to
#76). Added supplementary records 206 and 207, future Auto-approved Annual and
Special leave. No scenario lists them; `seed_demo` loads every supplementary
record so the demo shows the v1.1 states. No endpoint or scenario changed. Removed the last "(planned)" labels from the
Leave fields and the create, edit and cancel endpoints.
Affects #79.

### 2026-11-22 (B05.3 and B05.4 lifecycle and reads)

Additive. The backend now implements the whole v1.1 revision. Cancellation
follows the v1.1 table, including the Approver cancelling another person's
future Auto-approved leave. Balances, histories, the queue, date records and
the action flags handle `SPECIAL` and `AUTO_APPROVED`. No request or response
shape changed. Activated the remaining planned scenarios, so none is left.
Affects #72, #73 and #74 to #76.

### 2026-11-19 (B05.2 automatic approval)

Implemented the v1.1 automatic decision rules for new applications and Pending
edits. Valid Annual requests of up to two days and eligible one-day Special
requests become Auto-approved only when at most one other employee has
Approved or Auto-approved leave on each requested day. Sick and other valid
ineligible requests remain Pending; invalid requests remain rejected. Activated
the corresponding create and Pending-edit contract scenarios. Eligibility
checks and persistence run in the same write transaction. Affects #71.

### 2026-11-16 (v1.1 revision, provisional)

Breaking, planned. Replaced the proposal with the
[v1.1 revision](#v11-revision-provisional): new `SPECIAL` type and
`AUTO_APPROVED` status, automatic decisions on create and Pending edit, and the
Approver's cancellation of future Auto-approved leave through the existing
cancel endpoint. No new endpoints, fields or error codes. Added 28 scenarios
marked `"status": "planned"`, five supplementary records arranged by
`setup.extra_leave`, and moved two existing create examples from Nov 6-7 to
Nov 4-6 so they stay Pending under both versions. The backend replay and the
mock default selection skip planned scenarios. The revision is provisional:
backend owners may adjust it in their ticket PRs. Affects #70 to #76.

### 2026-11-16 (client clarification)

Updated the target proposal with the client reply: per-day overlap checks,
refusal of insufficient balance, automatic approval on valid Pending edits,
occasion-independent Special eligibility and cancellation across all types.
Use the Full Spec baseline for the permitted leap-day convention and scope.
This remains documentation preparation; executable v1.0 examples are unchanged.

### 2026-11-13 (v1.1 preparation)

Planning only; no executable interface or JSON example changed. Added the
proposed breaking extension and client-decision gates. Endpoint sections and
examples still describe v1.0. Record ticket numbers and the approved revision
when the v1.1 tickets are published.

### 2026-11-09 (decision revision check)

Breaking request change. `POST /leave-applications/{id}/decision/` now requires
`reviewed_updated_at` and can return 409 `application_changed`, so an Approver
cannot decide on details the applicant edited after the queue loaded. The frontend
caller changes in the same PR. Affects #15, #30.

### 2026-11-09

Clarification only. Every endpoint is implemented, so the contract no longer
calls any of them planned. No request or response shape changed. Affects #32.

### 2026-11-03 (signed-out logout example)

Clarification only. Affects #7.

The `already_signed_out` logout example no longer promises an expired session
cookie. With no session cookie the backend sends no `Set-Cookie` header, which
is what it already did.

### 2026-11-03

Additive for the planned endpoints; clarifications only for the implemented ones.
Affects #10, #11, #13, #14, #15, #17, #18 and #22, #24, #25, #27, #28, #30, #31.

Complete the planned leave, approval, dashboard and staff leave record interfaces,
with an owner detail `GET`, state guards, field-level errors, per-calendar-year
accounting and reusable JSON examples. Cancellation takes no body, common
protocol errors are documented once, and each write endpoint lists what the
frontend must refresh. The implemented transport, auth and account behaviour is
unchanged, with the documented name ordering, cache and seed guarantees
corrected.

### 2026-11-05

Additive. `GET /dashboard/`, `GET /leave-applications/` and
`GET /leave-applications/{id}/` are implemented as specified; no request or
response shape changed. Recorded the working definitions of sick days taken and
Cancelled history as team decisions pending client confirmation. Affects #24,
#25 and #28.

### 2026-11-06

Additive. `GET /staff-leave/` is implemented as specified; no request or response shape changed. The Approver's pending count is delivered as `pending_application_count` on `GET /dashboard/`. Recorded the working definition of the date-record status scope. Affects #31.

### 2026-11-07

Additive. `GET /approvals/` and `POST /leave-applications/{id}/decision/` are implemented as specified; no request or response shape changed. Documented the order of checks for a decision. Affects #30.

### 2026-11-17 (B05.1 backend foundation)

Clarification. The v1.1 target is agreed, and the backend schema, migration,
shared status groups, request validation, and common action-eligibility
primitives are implemented. Automatic decisioning and complete lifecycle
integration remain in #71 to #73, so their executable scenarios remain planned.
The migration preserves existing records and manual Approved decisions. Affects
#70.
