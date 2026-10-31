# Shared API contract

This is the shared agreement between the frontend and backend teams. #2 created
it; feature owners extend it in their PR before changing a shared shape.
The [G03 Full Spec](full_spec.md) and explicit client follow-up remain the source
of product requirements. Implementation choices below are team conventions.

## Transport, identity and errors

- Browser base: `/api`, on the frontend's origin. Every endpoint ends in `/`.
- JSON request/response fields use `snake_case`. IDs are stable database integers.
- Successful JSON responses have `{ "data": ... }`. A successful logout is 204
  with no body. Collection responses use `data.items`; pagination is not yet required.
- Errors have `{ "error": { "code": "...", "message": "...", "fields": {} } }`.
  `fields` maps field names to arrays of messages; `non_field_errors` is allowed.
  Clients branch on `code`, not English text. Unexpected server failures may be
  non-JSON; the shared client provides a generic error without exposing details.
- Dates use `YYYY-MM-DD`; event timestamps use timezone-aware ISO 8601.
  Business date means `timezone.localdate()` in `Asia/Hong_Kong`, not the browser
  timezone or UTC date. Leave days are inclusive calendar dates, with no conversion
  of date-only values through JavaScript UTC timestamps.
- Sessions use Django's database session backend and HttpOnly, SameSite=Lax cookies.
  Call `GET /csrf/`, send its `data.csrf_token` as `X-CSRFToken` on every write,
  including login/logout. Login rotates the CSRF secret; obtain a fresh token
  after successful login. `apiRequest` fetches the token; #20 resets it on
  sign-in and sign-out.
- Authentication, ownership and business role are enforced by the backend.
  DRF defaults to authenticated access; only explicit public endpoints opt out.
  Session auth returns 403 with `not_authenticated` for an absent/expired session,
  403 with `permission_denied` for a denied role/ownership, and 403 with
  `csrf_failed` for CSRF rejection. Invalid login credentials return 401 with
  `invalid_credentials`. No JWT, browser token storage or separate CORS API is used.
- Login attempts are limited per client IP (`REMOTE_ADDR`), 10 per minute by
  default (`LOGIN_THROTTLE_RATE`). Every attempt counts, successful or not.
  Excess requests return 429 `throttled` with `Retry-After`; the client does not
  automatically retry.
- Validation errors: 400 `validation_error`; missing resource: 404 `not_found`;
  stale business state: planned 409 `state_conflict`; contention timeout: 503
  `database_busy`. Writes are never automatically retried. Re-read state after
  uncertain network results. Reads and login responses must not cache private data.

## Implemented foundation endpoints

| Method and path, relative to `/api` | Access | Result |
| --- | --- | --- |
| `GET /health/` | Public | `data.status = "ok"` only after a real account-table query succeeds; otherwise 503 `not_ready` |
| `GET /csrf/` | Public | `data.csrf_token`, with the CSRF cookie; no-store |

Any other `/api` path returns 404 `not_found` in the shared error shape.

## Implemented authentication endpoints

| Method and path, relative to `/api` | Access | Result |
| --- | --- | --- |
| `POST /auth/login/` | Public + CSRF | Body `{email, password}`; current-user object and session cookie; no-store. Unknown email, wrong password and inactive accounts all return 401 `invalid_credentials`; missing fields return 400 `validation_error` |
| `GET /auth/me/` | Signed in | Current-user object; no-store |
| `POST /auth/logout/` | CSRF | Flush session, expire session cookie; 204, including when already signed out |

Email matching ignores case and surrounding spaces. Backend tickets protect
their endpoints with `accounts.permissions`: `IsApprover` allows only the
Approver, and `IsOwner` compares an object's owner foreign key (the view's
`owner_field`, default `applicant`) with the signed-in user. `IsOwner` checks
single objects only; list endpoints filter by the signed-in user themselves.

Current user, with example values:

```json
{
  "data": {
    "id": 1,
    "email": "staff@example.com",
    "name": "Example Staff",
    "birthday": "1998-03-04",
    "staff_id": "S001",
    "department": "Operations",
    "year_joined": 2024,
    "role": "STAFF",
    "annual_leave_quota": 12,
    "sick_leave_quota": 14
  }
}
```

`accounts.User` (#6) stores `email`, `name`, `birthday`, `staff_id`,
`department` and `year_joined`, all required, plus `role` and the fixed
`annual_leave_quota` (12) and `sick_leave_quota` (14). The integer `id` is the
stable identity; leave records reference it, so editing an email keeps them
linked. Email is unique regardless of case. The model and the database allow at
most one Approver. `User.save()` runs model validation, and the shared error
handler returns its failures as 400 `validation_error` with `fields`.
`manage.py seed_approver` creates the single Approver from `APPROVER_*`
settings on deployment and does nothing once an Approver exists.
Roles are `STAFF` and `APPROVER`; both can use staff features. Quotas are fixed,
not editable account fields. Email is normalized to lowercase. `staff_id`
uniqueness was not specified by the client. Never expose a password/hash,
session identifier or Django administrative flags.

## Planned feature interfaces

These paths and shapes are agreed starting points, **not implemented endpoints**.

| Ticket | Endpoint | Initial request/result |
| --- | --- | --- |
| #8 | `GET /accounts/` | Approver-only; `data.items` contains account summaries |
| #8 | `POST /accounts/` | Six mandatory personal fields plus `password`; create Staff only |
| #8 | `PATCH /accounts/{id}/` | Approver-only; changed personal fields, optional new `password`; preserve identity, role and quotas |
| #11 | `POST /leave-applications/` | `{type, start_date, end_date, reason}`; create the signed-in user's Pending record |
| #17 | `GET /leave-applications/` | Own history; `data.items` contains leave objects |
| #13 | `PATCH /leave-applications/{id}/` | Own Pending application; same editable fields and rules as submission |
| #13/#14 | `POST /leave-applications/{id}/cancel/` | Own eligible Pending/Approved application; updated leave object |
| #15 | `GET /approvals/` | Approver-only Pending queue, ordered by `start_date`, then `id` |
| #15 | `POST /leave-applications/{id}/decision/` | Approver-only `{decision: "APPROVED" or "REJECTED", comment}`; updated leave object |
| #17/#18 | `GET /dashboard/` | Annual quota/balance, sick-day summary; additional Pending count for Approver |
| #18 | `GET /staff-leave/?date=YYYY-MM-DD` | Approver-only; match the inclusive leave period, not submission date |

Leave objects initially contain `id`, `applicant_id`, `type`, `start_date`,
`end_date`, `days`, `reason`, `status`, `approval_comment`, `created_at` and
`updated_at`. Types are `ANNUAL`/`SICK`; statuses are `PENDING`, `APPROVED`,
`REJECTED`, `CANCELLED`. Optional reason/comment are empty strings when absent.
Record-query results also contain the staff identity needed for display.
Dashboard fields start with `annual_leave_quota`, `annual_leave_balance`,
`sick_days_taken` and, for Approver only, `pending_application_count`.
Pending totals include the Approver's own requests. Self-approval is allowed.

The backend owns eligibility. History responses should add agreed `can_edit`
and `can_cancel` flags so frontend pages share the same state/date meaning;
the backend must still recheck when the action arrives.

## Business writes and SQLite

Use `core.transactions.business_write()` (implemented) as the outermost write boundary.
It uses Django `atomic(durable=True)` and SQLite `IMMEDIATE` mode, with a bounded
five-second lock wait. Read current state and validate ownership, dates, overlap,
quota and status **inside** this boundary. Save the application and its accounting
effect together. On exception, roll back the whole operation.

Only a successful conditional transition can adjust a reservation. Approval
retains the submitted reservation; rejection and eligible cancellation restore
it once. Editing accounts for the old reservation, including a leave-type change.
Do not use `select_for_update()` as a SQLite lock, calculate from stale frontend
data, rely on button disabling, or silently retry failed mutations.

This contract establishes the pattern, not a finished leave implementation.
Feature tests must verify the real model with separate connections to a temporary
file-backed database: no overspending, no competing overlaps, one-time restoration,
conflicting decisions and rollback. A database-busy response is a controlled
failure, not permission to continue outside the transaction.

## Open product interpretations

- Cross-calendar-year applications are outside scope. The allowed target year(s)
  within single-year periods have not been confirmed; do not silently add a
  current-year-only restriction. Record the chosen handling in #10.
- `sick_days_taken` needs an agreed definition in #17. It is distinct from the
  sick-quota reservation made on submission; that reservation applies to Pending
  leave as well as Approved leave.
- Which statuses appear in date-based staff records is unresolved. Returning all
  matching stored statuses is a proposal, not a client clarification. Settle it
  in #18 and use the same scope in #31.
- Personal history's treatment of Cancelled records must be recorded in #17.
  Showing all stored statuses is a proposal, not an additional client requirement.

## References

- [Django session authentication and CSRF](https://www.django-rest-framework.org/api-guide/authentication/#sessionauthentication)
- [Custom user model before first migration](https://docs.djangoproject.com/en/5.2/topics/auth/customizing/#using-a-custom-user-model-when-starting-a-project)
- [Django SQLite transaction behaviour](https://docs.djangoproject.com/en/5.2/ref/databases/#transactions-behavior)
- [HeroUI v3 quick start](https://heroui.com/en/docs/react/getting-started/quick-start)
- [TanStack Query invalidation](https://tanstack.com/query/latest/docs/framework/react/guides/query-invalidation)
