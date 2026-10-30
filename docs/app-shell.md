# Shared layout: #20 work in progress

`frontend/src/app/AppShell.jsx` provides the app header, current-account summary,
navigation, and one main content region. `children` supplies the current screen.
It receives the current `user` and loading state rather than fetching or storing
another copy of authentication data.

Navigation entries have `label`, `to`, optional `end` (exact route matching),
and optional `roles`. Without `roles`, an entry is available to any signed-in
user. An Approver can also access Staff features. The navigation filter is for
presentation only; authentication and route protection are still to be added,
and the backend remains responsible for permissions.

Only connect navigation to implemented screens. The development profile preview
currently passes one real preview destination. There are no placeholder actions
for dashboard, account management, approvals or sign-out.

## Preview and next steps

Open `http://127.0.0.1:5173/_dev/profile` on the development server to see the
existing profile view inside the shared layout. The preview retains fictional
data and the loading/error/session examples. The header also removes the sample
identity when those states are selected. The production foundation stays in
place until authentication integration is ready.

`src/app/routes.js` centralizes proposed product URLs (`/sign-in`, `/dashboard`,
`/profile`). These are proposals to coordinate with the page owners, not active
production routes or client requirements.

Remaining #20 work: shared current-user state, API connection,
sign-out/cache clearing, protected routes, expired-session handling, and real
Staff/Approver integration checks. Reuse `apiRequest()` and the existing contract.

## Sign-in form

`src/features/auth/SignInPage.jsx` now provides the form. Pass an async
`onSignIn({ email, password })` callback from the shared session. That callback
will call the agreed API via `apiRequest()`, handle successful session setup and
navigation, and reject with an API error on failure. The form owns field values,
native required/email validation, submission locking and error feedback. It
trims the email but preserves password characters; successful submission clears
the password. Credentials are not persisted or logged.

The development-only `/_dev/sign-in` preview simulates success, invalid
credentials, network failure, throttling and a field error. It sends no login
request and creates no session. Use fictional values to exercise the form.
The production sign-in route remains inactive until the session layer is added.

## Branch and PR scope

The local #20 branch currently starts from the #21 view checkpoint. Before
opening PRs, make the dependencies explicit: the profile-view checkpoint can be
a partial PR with `Refs #21`; subsequent #20 work should be reviewed without
duplicating that already-merged change. #21 closes only after real integration.
Do not accumulate unrelated #22/#30/#31 implementation in the same PR.

## Verification of the layout step

Frontend lint, 13 unit tests and the production build passed. Both existing
Playwright startup tests passed against the production preview and real local
backend. Browser checks verified active navigation, the single main landmark,
keyboard skip-to-content, clearing the sample identity on session expiry, and
no horizontal overflow at 960/800/760/390/320px. Desktop and mobile screenshots
were reviewed. These checks do not claim real login or permission integration.

## Verification of the sign-in form step

Frontend lint, 17 unit tests and the production build passed, along with both
existing browser startup tests against the built frontend and local backend.
Local browser checks exercised required/email validation, password visibility,
keyboard submission, disabled pending controls, password clearing on success,
all simulated error scenarios, error focus and clearing field errors on edit.
The 390px and 320px layouts have no horizontal overflow; desktop and 320px
screenshots were reviewed. Feedback space keeps the password toggle stable
when validation messages clear on blur. The preview makes no auth requests,
stores no credentials, and its fixture code is excluded from production output.
