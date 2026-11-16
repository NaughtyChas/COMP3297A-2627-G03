# Developing LeaveFlowSE

For v1.1 work, read the [requirement changes and client clarification](../Agents/docs/full_spec.md#v11-requirement-changes)
and the [provisional v1.1 revision](../Agents/docs/api_contract.md#v11-revision-provisional)
first. Unmarked scenarios and backend fixtures remain v1.0; scenarios marked
planned describe the provisional v1.1 target. Coordinate shared rule, enum and serializer
edits between owners. Frontend tickets include real backend integration.
The memo requires no framework, database or dependency migration.

The foundation uses React/JavaScript, Vite, HeroUI v3, Tailwind CSS v4,
React Router, TanStack Query, Django 5.2, Django REST Framework and SQLite.
Use Node 24.6 or later in the 24.x line, npm 11, Python 3.13 and uv. Exact
versions are in `frontend/package-lock.json` and `backend/uv.lock`. Commit both
lockfiles when intentionally changing dependencies.

Follow the [README setup](../README.md#local-development) to run both apps.
The [shared API contract](../Agents/docs/api_contract.md) defines the
interfaces that the frontend and backend teams maintain together.

## What the foundation provides

| Area | Provided now | Extended by |
| --- | --- | --- |
| Django project | `backend/config/` settings, SQLite in `IMMEDIATE` mode, DRF defaults | All backend tickets |
| Accounts | `accounts.User`: email sign-in, `role`, six required personal fields, fixed 12/14-day quotas, a single-Approver rule that also blocks demoting, deactivating or deleting the Approver; `manage.py seed_approver`; Approver-only list, create and edit under `/api/accounts/` | #22 builds the account screens |
| Authentication | Session authentication as the DRF default; `/api/csrf/`; `/api/auth/` login, current user and logout; `accounts.permissions.IsApprover` and `IsOwner` | Backend tickets reuse the permission classes |
| Errors | `core/errors.py`: one JSON error envelope for controlled API errors (DRF, CSRF, database busy); unexpected server failures may be non-JSON and reach the client as `request_failed` | All backend tickets raise DRF exceptions or `ApiProblem` |
| Business writes | `core.transactions.business_write()` | #10, #11, #13, #14, #15 |
| Readiness | `GET /api/health/` checks the real database | #3 and #4 reuse it for startup checks |
| API access | `frontend/src/api/client.js`: `apiRequest()` and `ApiError` | #20 adds session handling on top |
| Server data | `frontend/src/api/query.js`: shared `QueryClient` and `queryKeys` | Every page registers its keys there |
| App shell | `frontend/src/app/`: shared session, the screen registry in `routes.js` and the layout; `/` redirects to the home screen | Every page registers its screen there |
| Mock mode | `npm run dev:mock` answers `/api` from `Agents/contract/` examples, with a panel to choose who is signed in and which example each endpoint returns | Every contract change adds its examples |
| Demo data | `manage.py seed_demo` creates the contract's demo accounts and leave records in a local database; `leaveflow.py setup --demo` loads the same data into a separate demo database; `npm run verify` screenshots a path and checks it for errors | Contract changes update `leave/demo.py` |
| Contract tests | `core.testing.contract.assert_scenario()` replays a contract example against the backend; `frontend/e2e/contract.js` serves examples to Playwright tests | Backend tickets test their examples with it |
| Leave reads | `leave/accounting.py` (annual balance via `rules.remaining_quota`, sick days taken, pending count), `leave/eligibility.py` (`can_edit`, `can_cancel`), `leave/output_serializers.py` (`LeaveSerializer`), `leave/read_views.py` (dashboard, history, detail) | #11, #13, #14, #15 reuse the serializer, eligibility and accounting |
| Leave queries | `leave/queries.py`: `pending_applications()` (the one definition of the approval queue and count) and `applications_covering(day)`; `leave/output_serializers.py`: `LeaveWithApplicantSerializer` | #15 reuses the queue query and the applicant summary serializer |
| Approvals | `leave/decisions.py` (`decide()`: one conditional Pending transition inside `business_write()`), `leave/approval_views.py` (queue and decision endpoints) | #13 and #14 follow the same pattern for edit and cancel |

The frontend session uses the #7 interfaces. See
[Session, routes and screens](#session-routes-and-screens) for how screens
connect to it. The leave, approval and records screens belong to their tickets
and must meet the contract when they are added.

## Backend conventions

Create a Django app per feature area, for example `leave/`. Use DRF serializers
for request shape and field validation, and keep business rules in service
functions called by views. Enforce authentication, ownership and the Approver
role on the backend; hiding a frontend control does not grant or revoke access.

DRF endpoints require an authenticated session unless a view explicitly opts
out. Raise `core.errors.ApiProblem(code, message, status)` for business errors
so the frontend receives the contract's error shape. Validation errors are
converted automatically.

Use a stable user ID for relationships. Reference the user model through
`settings.AUTH_USER_MODEL` or `get_user_model()`, never `django.contrib.auth.models.User`.

Every endpoint that returns a leave record uses `LeaveSerializer`, so pages see
one shape and one meaning for `can_edit` and `can_cancel`. Reservations are
counted per calendar year in `leave/accounting.py`; submission, editing and
reads must share that one implementation so a read always matches what a write
reserved.

### Writes that change balances or status

Overlapping requests must not overspend leave, create overlapping applications
or restore a balance twice. Use one shared pattern:

```python
from core.transactions import business_write

def perform_business_change(user, validated_data):
    with business_write():
        # Read current state here, including the request's owner.
        # Check rules, apply a conditional transition and adjust accounting.
        # Return the result only after the transaction commits.
        ...
```

`business_write()` is a durable outer transaction. SQLite starts it with
`BEGIN IMMEDIATE`, so competing writes wait up to five seconds and then fail
with a controlled `database_busy` (503) response.

- Read and validate balance, overlap and status **inside** the boundary.
- Use conditional updates that include ownership and the allowed old state,
  for example "only if still Pending". Adjust the balance only when the
  transition actually happened.
- Save the application and its accounting effect together. Exceptions roll the
  whole operation back. Do not catch a database error and keep writing.
- Do not nest `business_write()`, wrap the whole request in `ATOMIC_REQUESTS`,
  or keep slow work inside the transaction.
- SQLite `select_for_update()` has no effect. Do not rely on it, on frontend
  button disabling or on automatic retries.

`core/tests/test_transactions.py` demonstrates competing reservations, one-time
transitions and rollback using a probe table. Feature owners must test their
real models the same way: a file-backed SQLite database and separate
connections in a `TransactionTestCase`, not a mocked database.

The decision tests use `TransactionTestCase` because `business_write()` is durable, with the shared `DemoWorldMixin` in `leave/tests/test_read_endpoints.py` providing the demo world to both `TestCase` and `TransactionTestCase` classes.

### Permissions and accounts

- Protect Approver-only endpoints with `permission_classes = [IsApprover]` from
  `accounts.permissions`. Use `IsOwner` (with the view's `owner_field`) for single
  objects a user owns. It does not filter lists, so list endpoints filter by
  `request.user` themselves.
- Never take `role`, quotas or admin flags from request data, and never create an
  Approver outside `seed_approver`. Declare only the writable serializer fields;
  anything undeclared is ignored.
- Validate passwords with an unsaved user: build the user, call
  `validate_password(password, user)`, then store with `set_password()`. The
  similarity check needs the user's email, name and staff ID.
- `QuerySet.update()`, `bulk_create()` and raw SQL skip `User.save()` and its
  validation. Use `save()` for account changes; the database constraints are the
  last guard.
- `accounts/account_views.py` and `account_serializers.py` show the pattern for
  an Approver-only endpoint with field-level errors.

## Frontend conventions

Use HeroUI v3 as the primary component library and match the installed v3
documentation; do not mix in v2 examples. Other libraries are welcome when
they help; coordinate new dependencies and shared styling before adding them.
Put feature code under `frontend/src/features/<area>/`.

Call the backend only through `apiRequest()`. It sends JSON to the same-origin
`/api`, obtains a CSRF token before writes, returns the response's `data`, and
throws `ApiError` with `status`, `code`, `message` and `fields`. Branch on
`code`, and use `fields` for field-level form errors. It never replays a write.

Use TanStack Query for server data:

```jsx
import { useQuery } from '@tanstack/react-query'
import { apiRequest } from '../../api/client'
import { queryKeys } from '../../api/query'

export function LeaveHistory({ userId }) {
  const history = useQuery({
    queryKey: queryKeys.leaveHistory(userId),
    queryFn: ({ signal }) => apiRequest('/leave-applications/', { signal }),
  })
  if (history.isPending) return <p role="status">Loading leave history...</p>
  if (history.isError) return <p role="alert">{history.error.message}</p>
  return <p>{history.data.items.length} applications</p>
}
```

This example uses a planned endpoint and a key that its ticket must add to
`queryKeys`. Build it against [mock mode](#mock-mode-and-demo-data) until the
endpoint merges, but do not ship a mock as completed integration.

- Every private query key includes the user ID and its filters. The one
  exception is `queryKeys.currentUser`, which finds out who the user is; read it
  through `useSession()`, never with a second query.
- Use `useMutation` for writes. After confirmed success, invalidate every
  affected query, for example history and dashboard after a leave submission.
- Do not copy server balances into separate state or apply optimistic balance
  changes. Keep unsaved input and open dialogs in component state.
- After an uncertain network failure, refetch before offering the action again.
- #20 owns the session provider, clearing cached data on sign-out or account
  change, and redirecting on `not_authenticated`.

After a confirmed leave or approval write, call
`invalidateDashboard(queryClient, user.id)` from
`src/features/dashboard/dashboardQuery.js`, or invalidate the shared
`['users', user.id]` prefix when several private views changed. Never compute
or patch dashboard totals in the browser.

### Session, routes and screens

`SessionProvider` (`src/features/auth/`) owns the only current-user query,
`queryKeys.currentUser`, which calls `GET /auth/me/`. It is the one private key
that cannot include a user ID, because the ID is not known yet. Screens read the
session with `useSession()`, which returns `user`, `isChecking`, `error`,
`retry`, `signIn`, `signOut` and `paths`. Never fetch `/auth/me/` a second time.

- Wrap every private screen in `AuthenticatedLayout`. It shows a status
  screen during the first session check. Routine rechecks keep the screen
  mounted; a failed one hides it, with its state intact, until a retry
  succeeds. It redirects to sign-in when there is no user. `not_authenticated` signs the user out and clears private cached
  data; `permission_denied` does not.
- `/` redirects to the home screen: the dashboard once it is available,
  otherwise the profile. Unmatched paths show a "Page not found" screen.
- `SignInPage` takes an async `onSignIn({ email, password })` that rejects with
  an `ApiError` on failure. Credentials are never stored or logged.
- `ProfilePage` takes `user`, `summary`, `isPending`, `error` and `onRetry`. It
  shows the returned 12/14-day entitlements, and how much of each is left or
  taken once the dashboard `summary` has loaded. Dates go through
  `src/lib/leaveFormat.js`, which never converts through a JS timestamp.
- `RequestDialog` is the shared view of one request, used by Approvals, My leave
  and Leave records. `useConfirm()` is the shared confirmation dialog.
  Dialogs render outside the screen, so any new one must also close while
  `useScreenHidden()` is true, or it stays open over a failed session check.
  Queries have no stale time, because another person can change the data, so a
  page re-reads it on entry and shows the last known values meanwhile.
  Label types, statuses and dates with `TypeChip`, `StatusPill` and
  `leaveFormat.js`, so raw enum values never reach the screen.
- `features/requests/leaveChecks.js` gives the request form its live rule checks.
  They only advise. The server decides, so a check never disables Submit.

Development previews run only under `npm run dev` and are excluded from
production builds. `/_dev/profile` and `/_dev/sign-in` show each screen's states
with fictional data, and `/_dev/components` shows the shared components in both
themes. To see the Accounts and Approvals states, use
[mock mode](#mock-mode-and-demo-data). `/_dev/session` runs the full flow against an in-memory
fake service: sign in as `staff@example.com` or `approver@example.com` with
password `preview-only`. Previews send no real authentication requests.

### Screens and navigation

Every page path is registered in `frontend/src/app/routes.js`. When your screen
lands, add its route in `App.jsx` under the `SessionProvider` route, wrap the
screen in `AuthenticatedLayout` (as `SessionProfile` does) and set its
`available` entry to `true`. The sidebar, breadcrumb and New request button
follow the registry. Link to other pages through `appPaths`, never a typed path.

### Visual rules

The look comes from `frontend/src/styles.css` and the components in
`frontend/src/components/`. Reuse them, follow what existing screens do, and
keep these rules:

- Use theme tokens (HeroUI variables such as `--accent`, `--surface`,
  `--muted`, or the token utilities) instead of fixed colours, so both light
  and dark themes work. Text people need to read uses `--foreground` or
  `--muted`; `--faint` is below 4.5:1 contrast, so keep it for placeholders
  and decoration.
- Put screen CSS in `@layer screens`, starting the file with the same
  `@layer theme, base, components, screens, utilities;` line as
  `app-shell.css`. Unlayered rules beat Tailwind utilities, and screen rules
  outside the layer lose to HeroUI component styles.
- Show leave status only with `StatusPill`, so Pending, Approved, Rejected and
  Cancelled keep one colour each everywhere. The orange `--attention` colour
  marks urgency only; the brand green is for primary actions and selection.
- Use HeroUI components before writing your own. Buttons come in two sizes:
  `sm` inside rows and toolbars, default for primary actions.
- Show loading with `SkeletonRows` in the shape of the content, not a
  full-page spinner. Show field errors from `ApiError.fields` next to the
  field, and send other failures through `notifyApiError()`.
- Keep motion short (under 0.3 s) and check that the screen still works with
  reduced motion and at a 390px width.

### Mock mode and demo data

Two ways to see a screen in the browser, for different stages of a ticket:

- **Before the endpoint exists**, run `npm run dev:mock` in `frontend/`. No
  backend is needed. Every `/api` request is answered from the examples in
  `Agents/contract/`, and the "Mock data" panel in the corner chooses who is
  signed in and forces any endpoint to one of its examples, such as an error.
  Saving returns the example response but does not change later reads. Feature
  code never imports from `src/mocks/`; nothing changes when the real endpoint
  arrives. A `mock_missing_example` error means the contract has no example
  for that request: add one through the contract change process instead of
  working around it.
- **Once the endpoint has merged**, use the real backend with known data. In
  `backend/`, point `SQLITE_PATH` at a throwaway file, run `migrate`, then
  `uv run manage.py seed_demo`. It creates the demo accounts from the contract
  (Kevin as the Approver if no Approver exists yet, and Alice, Brian and
  Chloe as Staff) and prints their password. It refuses to run unless
  `DJANGO_DEBUG=true`, and running it again changes nothing.

Either way, `npm run verify -- --path /profile --as alice` takes screenshots at
1280px and 390px in light and dark themes and fails on console errors, failed
API requests or horizontal overflow. Against the real backend, pass
`--email` and `--password` instead of `--as`. In Git Bash, write
`--path profile` without the leading slash. The screenshots go to
`frontend/verify-output/`, which git ignores.

Backend tests can replay an example with
`assert_scenario(self, "leave-applications.create.json", "quota_exceeded")`
from `core.testing.contract`; see its docstring for fixtures. Playwright tests
can answer one endpoint from an example with `useContract()` from
`frontend/e2e/contract.js`. The agent playbooks
[use-mocks](../Agents/playbooks/use-mocks.md) and
[verify-ticket](../Agents/playbooks/verify-ticket.md) walk through both.

## Local verification

From `backend/`:

```sh
uv sync --locked
uv run manage.py check
uv run manage.py makemigrations --check --dry-run
uv run ruff check .
uv run manage.py test --noinput
```

From `frontend/`:

```sh
npm ci
npm run check
npx playwright install chromium
npm run test:e2e
```

Before the first browser check, run `uv run python configure_local.py` and
`uv run manage.py migrate` in `backend/`. Stop any running development or preview
servers. `test:e2e` starts Django and the built frontend itself, waits for both
to respond, and stops them afterwards. Run `npm run build` again after changing
frontend code. Failure reports are in `frontend/playwright-report/`, traces and
screenshots in `frontend/test-results/`, and service logs in `ci-artifacts/`.

CI's `check` job runs these same backend commands and the three parts of
`npm run check` separately: `npm run lint`, `npm test`, and `npm run build`.
It runs the Chromium smoke through Vite preview, then through the local source
route with `leaveflow.py setup` and `start`, once for the empty database and
once with `--demo`. All of them use `DEBUG=false` and separate SQLite databases.
The `docker` job builds
and starts Compose, probes health, SPA deep links, built JavaScript and JSON
API 404s, and runs the same browser smoke. It also verifies uid 10001 and a
database marker after restart. Logs are always captured; failures upload logs,
browser reports and traces for seven days. The disposable volume is removed.
These checks prove startup, not the later business features.

To smoke-test the source route locally, first run `uv run leaveflow.py setup`
from the repository root. Leave the server stopped; Playwright starts and stops
it on port 8010, using the route's own database. From `frontend/`:

```powershell
$env:E2E_TARGET = 'source'
npm run test:e2e
Remove-Item Env:E2E_TARGET
```

In a POSIX shell, use `E2E_TARGET=source npm run test:e2e` instead. With no
`E2E_TARGET`, the command keeps the preview behavior described above.

To check Docker, create `.env.docker` as in the README. Use a separate Compose
project so the smoke cannot remove your development data. From the root in
PowerShell, after installing Chromium with the frontend commands above:

```powershell
$env:COMPOSE_PROJECT_NAME = 'leaveflow-smoke'
docker compose up --build -d --wait --wait-timeout 180
Get-Content -Raw .github/ci/docker-smoke.py | docker compose exec -T app .venv/bin/python - write-marker
$env:E2E_TARGET = 'external'
$env:E2E_BASE_URL = 'http://127.0.0.1:8000'
Push-Location frontend
npm run test:e2e
Pop-Location
docker compose restart app
docker compose up -d --no-build --wait --wait-timeout 180
Get-Content -Raw .github/ci/docker-smoke.py | docker compose exec -T app .venv/bin/python - verify-marker
docker compose logs --no-color
docker compose down -v
Remove-Item Env:COMPOSE_PROJECT_NAME, Env:E2E_TARGET, Env:E2E_BASE_URL
```

Stop any server on port 8000 before starting Compose. Run `docker compose down -v`
even if a check fails; it deletes this smoke project's data. In POSIX shells,
export the same variables and replace each `Get-Content` pipeline with
`docker compose exec -T app .venv/bin/python - MODE < .github/ci/docker-smoke.py`,
where `MODE` is `write-marker` or `verify-marker`. In Git Bash, prefix container
commands with `MSYS_NO_PATHCONV=1` to preserve Linux paths.

The Playwright config accepts `E2E_TARGET=preview|source|external` and
`E2E_BACKEND_COMMAND`, `E2E_FRONTEND_COMMAND`,
`E2E_BACKEND_URL`, and `E2E_BASE_URL` for different local ports or commands.
Set both the command and its readiness URL when changing a port. Readiness
polling is bounded to 60 seconds per server; `E2E_STARTUP_TIMEOUT_MS` overrides
that bound. Existing servers are deliberately not reused. The external target
requires `E2E_BASE_URL` and starts no servers.

The workflow runs on every pull request, pushes to `main`, and manual dispatch.
`CI / required` passes only after both `check` and `docker` succeed. Selecting that
check in the branch ruleset remains an owner setting after real Actions
acceptance. Releases use a manual Git tag and GitHub Release; there is no
deployment workflow.

For production source and Docker commands, follow [Deployment](../README.md#deployment).
Production builds use `/static/` as the Vite asset base; `collectstatic` copies
the build into `backend/staticfiles/`, and WhiteNoise serves it. Vite already
hashes its built assets, so Django's storage compresses files without renaming
them again. SPA navigation reads the collected `index.html`; missing `/static/`,
`/assets/` or file-like paths remain 404s, and `/api` keeps the shared JSON errors.
Development still uses Vite on port 5173 and the same-origin API proxy.
