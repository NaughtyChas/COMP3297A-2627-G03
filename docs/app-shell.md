# Shared layout: #20 work in progress

`frontend/src/app/AppShell.jsx` provides the app header, current-account summary,
navigation, and one main content region. `children` supplies the current screen.
It receives the current `user` and loading state rather than fetching or storing
another copy of authentication data.

Navigation entries have `label`, `to`, optional `end` (exact route matching),
and optional `roles`. Without `roles`, an entry is available to any signed-in
user. An Approver can also access Staff features. The navigation filter is for
presentation only; `AuthenticatedLayout` checks the shared session before
rendering private screens. The backend remains responsible for permissions.

Only connect navigation to implemented screens. The development profile preview
currently passes one real preview destination. The connected shell adds a
working sign-out action. Dashboard, accounts and approvals are not linked yet.

## Preview and next steps

Open `http://127.0.0.1:5173/_dev/profile` on the development server to see the
existing profile view inside the shared layout. The preview retains fictional
data and the loading/error/session examples. The header also removes the sample
identity when those states are selected.

`src/app/routes.js` centralizes `/sign-in` and `/profile`, now wired to the agreed
real API through `sessionApi.js`. `/dashboard` is reserved for coordination,
not an implemented page. Successful sign-in currently opens the profile as a
temporary entry; the specified dashboard entry remains to be connected when
that screen is available. `/` redirects to the available home screen, currently
`/profile`; signed-out users then reach `/sign-in` through the shared session.
Unmatched paths show a "Page not found" screen with a link home.

Remaining #20 work: real Staff/Approver integration against #7, coordination of
other screen routes and the dashboard landing page, and replacement of the
temporary foundation entry. The current local and remote-main backend has no
auth endpoints, so `/sign-in` and `/profile` show a recoverable session-check
error against it. They do not fall back to fictional accounts.

## Sign-in form

`src/features/auth/SignInPage.jsx` now provides the form. Pass an async
`onSignIn({ email, password })` callback from the shared session. That callback
calls the agreed API via `apiRequest()`, handles successful session setup and
navigation, and reject with an API error on failure. The form owns field values,
native required/email validation, submission locking and error feedback. It
trims the email but preserves password characters; successful submission clears
the password. Credentials are not persisted or logged.

The development-only `/_dev/sign-in` preview simulates success, invalid
credentials, network failure, throttling and a field error. It sends no login
request and creates no session. Use fictional values to exercise the form.

## Shared session and full-flow preview

`SessionProvider` owns one TanStack current-user query (`queryKeys.currentUser`).
`useSession()` exposes its user, checking/error state, retry, sign-in and sign-out
actions. New private screens should use `AuthenticatedLayout` and user-scoped
query keys, not fetch a second copy of `/auth/me/`. The current-user bootstrap
is the sole private key that cannot include an ID before identity is known.

Mounting the session area or returning to the tab checks the server. Private
screens are hidden during checks and errors. `not_authenticated` redirects to
sign-in and clears cached private data; `permission_denied` is not logout.
Account/role changes clear private queries and mutation results. Reads are
cancelled and old-session responses are rejected so late requests cannot
restore another account's data. CSRF is reset around authentication changes;
submitted credentials are removed from the mutation cache after completion.

Sign-out hides private content immediately. If a login/sign-out response is
lost, the provider checks `/auth/me/` before continuing, without replaying the
write. Explicit credential/validation failures retain their form feedback.

Open `/_dev/session` for the complete flow with an isolated, in-memory simulated
service. Use `staff@example.com` or `approver@example.com`, password
`preview-only`. Controls demonstrate session expiry, a failed identity check,
and a failed next sign-out. Reloading resets this fictional session. This
preview uses the same provider/screens but its own QueryClient; it sends no auth
requests, writes no browser storage, and is excluded from production builds.

## Branch and PR scope

The local #20 branch currently starts from the #21 view checkpoint. Before
opening its PR, make the dependencies explicit: Draft PR #39 contains only the
partial #21 view checkpoint (`Refs #21`). Subsequent #20 work should be reviewed
without duplicating that change once it merges. Neither ticket closes until
its real integration is verified.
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

## Verification of the shared session step

Frontend lint, 23 unit tests and build passed. Seven browser tests passed against
the production build: five contract-mocked authentication tests and the two
existing real-backend startup tests. Authentication tests cover role/account
switching, CSRF refresh, expired sessions, unavailable/forbidden identity reads,
and lost login/sign-out responses without repeated writes. Unit tests cover
private-cache cancellation and discarding old-session/CSRF responses.

The full-flow development preview was checked at desktop, 390px and 320px widths;
desktop and 320px screenshots were reviewed. It had no horizontal overflow or
browser errors. Its fixture strings were absent from production JavaScript.
The real route was separately checked to show the current backend's missing
endpoint as a session-check error. This is frontend contract verification, not
real authentication, permission enforcement, or Docker/source-deployment QA.
