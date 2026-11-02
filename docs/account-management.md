# Account management: #22 preview and integration preparation

This checkpoint provides account selection, read-only details and a create-Staff
form and editing with simulated submission. The real `/accounts` route now reads
the account list through the shared authenticated session and allows only the
Approver to fetch it. Real creation/editing remains unfinished.

## Review locally

Start the frontend development server and open `/_dev/accounts`. Select a
fictional account using the mouse, or Tab to its button and press Enter/Space.
The selected button stays marked and a live status announces whose details are
shown. The Approver's own account has a `You` label. On narrow screens, details
appear below the list.

The preview controls demonstrate loading, request failure/retry, an empty list,
Staff access and an expired session. They do not call an account API or create a
session. The short banner identifies fictional data. The fixture and preview
route are excluded from production JavaScript. `/accounts` displays real account
selection and read-only details after sign-in against a backend including #43.

On 2026-11-02, real-browser checks against main `14ebb30` passed for unauthenticated
redirect, Approver list/detail selection and refresh, Staff navigation/route
denial without a list fetch, and backend 403 permission denial. Lint, 29 unit
tests and build passed. Integration used an isolated database with fictional users.

Backend #43 now resolves the earlier questions below: list responses contain
full accounts in `data.items`, POST/PATCH return the saved account in `data`,
and an Approver's own password change retains the current session. The adapter
for real writes and subsequent shared identity refresh is the next step.

## Data boundary

Selecting an account now enables Edit selected account in the preview. The
shared form preloads only six personal fields, never a stored password. Edit
submission includes changed fields only. Change password is opt-in; enabling it
requires a new password, and disabling it clears that input and omits password
from submission. Forms remount by account ID and cancel confirms dirty inputs.
The simulated edit preserves ID/role, excludes passwords from display records,
and updates the preview header after editing the current Approver's name.
Edit failure demonstrates an unsuccessful save without changing the record.

Browser checks passed for prefill, edits without password, password opt-in and
clearing, self-account header updates, duplicate email, failed save/cancel and
320px overflow; the mobile screenshot was reviewed. Lint, the 27 existing unit
tests and production build also passed. Real password/session behavior still
requires agreement and integration with #7/#8; the preview does not store or
apply passwords to an authentication system.

The preview now offers Create staff account with six required personal fields
and an initial password. Duplicate emails produce field feedback; Create failure
simulates an uncertain request result. Success adds and selects a fictional Staff
record for this preview only. Passwords are excluded from those records, and
success/cancellation unmounts the form. Cancel asks before discarding input.
The form accepts an async `onCreate(payload)` callback; real writes and recovery
reads still need the agreed #8 adapter. No role or quota inputs are offered.

Creation browser checks passed for required fields, duplicate email, pending
controls, success, failure, cancellation and password cleanup. The 320px form
was checked for overflow and visually reviewed. These are simulated operations.
Year joined requires a whole number from 1900 through the current year; birthday
must be strictly before today. These match the account model in backend PR #41
at `72b9fec`. Calendar bounds use `Asia/Hong_Kong`, matching Django, even if the
browser is in another timezone. The backend remains authoritative for validation.
The native birthday input follows browser
locale for display while its value remains YYYY-MM-DD (verified in the form).

`features/accounts/AccountsPage.jsx` accepts:

- `viewer`: the shared current-user object; must have role `APPROVER`.
- `accounts`: display records with a stable `id`, role and six personal fields.
- `selectedId` and `onSelect(id)`: controlled selection owned by the caller.
- `isPending`, `error` and `onRetry`: account-request state supplied by the caller.

Only the six named fields are rendered in the detail view; password fields and
hashes are never displayed. Birthday stays a date-only string. A missing field
shows `Not available`. A selection absent from the current list shows the
selection prompt rather than stale details.

The view hides supplied data while loading, after errors, or without Approver
identity. This supports the UI flow but does not replace the real session route
guard and backend permission checks. Cards use the existing HeroUI components;
account selection uses ordinary keyboard-operable buttons with `aria-pressed`.

The full records in the preview are fictional display props, **not a new API
contract**. The current contract describes `GET /accounts/` as summaries and
does not define a detail-read endpoint. Before real integration, agree whether
summaries include all six fields or another read is needed, the POST/PATCH
response shape, and the session behavior after editing one's own password.

## Next steps and branch scope

Create and edit/optional-password previews are implemented. Remaining work is
real #8 integration and Approver route protection using #20's shared session.
Keep visual changes coordinated with the UI revamp mentioned in #39's review.

Before implementing the adapter, confirm these points with #8's implementation
and the shared contract; do not assume endpoints or response shapes:

| Area | Needed agreement / verification |
| --- | --- |
| Account reads | Whether list summaries contain all six editable fields, or a detail read is required. |
| Create and update | Exact request keys and success response shapes; keep role and quotas out of form payloads. |
| Password errors | Render backend field errors; backend must validate against the proposed user details. |
| Own password change | Whether the current session is retained or invalidated, and how the UI rechecks identity. |
| Own profile change | Refresh shared identity after a confirmed save, including changed name/email. |
| Access and failures | Restrict the product route to Approver; clear private data on session expiry and distinguish permission denial from an expired session. |
| Uncertain writes | Reconcile against a server read before retrying; never automatically replay account creation or password writes. |

Integration acceptance should cover Staff denial, create/edit persistence after
refresh, duplicate emails, field errors, unchanged role/quotas, optional password
updates and own-account session behavior. Simulated saves do not establish these.

`ticket/22-account-management` starts at the validated #20 checkpoint `be868a1`
because #40 is not merged. Keep its changes separate from #40. When publishing,
choose a comparison base that excludes the existing #20 work and explain the
dependency; retarget to main after that foundation merges. This checkpoint is
partial work and must not close #22 by itself.

## Verification

The date-boundary follow-up passed frontend lint, all 29 unit tests and the
production build. Added calendar tests cover the Hong Kong new-year boundary
and leap day. Browser checks reject -3, 0, 1899, fractional/future years and
today/future birthdays; 1900, the current year and yesterday pass date validation.
Create/edit preview regressions also pass, including optional password behavior,
duplicate-email feedback, failure/cancel and 320px layout checks.

Frontend lint, 27 unit tests and build passed. Four new view tests cover field
selection, exclusion of credentials, access/request states and missing
selections. Local browser checks covered mouse/keyboard selection, the own-account
label, each preview state and Retry, long identity values, no API requests or
browser errors, and no overflow at 960/760/390/320px. Desktop and 320px screenshots
were visually reviewed; fixture markers were absent from production JavaScript.

The seven existing browser tests also passed against the production build:
five mocked authentication tests and two real-backend startup tests. These are
regressions, not real account-management integration. Docker/source deployment
and real #8 account operations have not been tested for this checkpoint.
