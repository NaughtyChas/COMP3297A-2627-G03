# Account management: #22 first view

This checkpoint provides account selection, read-only details and a create-Staff
form and editing with simulated submission. The real #8 API adapter and product-route integration remain
unfinished. It does not complete #22.

## Review locally

Start the frontend development server and open `/_dev/accounts`. Select a
fictional account using the mouse, or Tab to its button and press Enter/Space.
The selected button stays marked and a live status announces whose details are
shown. The Approver's own account has a `You` label. On narrow screens, details
appear below the list.

The preview controls demonstrate loading, request failure/retry, an empty list,
Staff access and an expired session. They do not call an account API or create a
session. The short banner identifies fictional data. The fixture and preview
route are excluded from production JavaScript. `/accounts` is not active yet.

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
Year joined now requires a positive whole number: browser regression checks
reject -3, 0 and 2024.5 and accept 2025. No company-specific lower bound or
current-year maximum is assumed; backend validation must also enforce the
agreed rule during integration. The native birthday input follows browser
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

After review of this view, add the create-Staff form, then edit/optional-password
behavior, followed by real #8 integration and Approver route protection using
#20's shared session. No nonfunctional create/save controls are included here.

`ticket/22-account-management` starts at the validated #20 checkpoint `be868a1`
because #40 is not merged. Keep its changes separate from #40. When publishing,
choose a comparison base that excludes the existing #20 work and explain the
dependency; retarget to main after that foundation merges. This checkpoint is
partial work and must not close #22 by itself.

## Verification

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
