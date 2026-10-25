# Developing LeaveFlowSE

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
| Account identity | `accounts.User`: email sign-in identifier and `role` | #6 adds personal fields, entitlements and Approver provisioning |
| Authentication | Session authentication configured as the DRF default; `/api/csrf/` | #7 adds login, logout, current user and permission checks |
| Errors | `core/errors.py`: one JSON error envelope for every API failure | All backend tickets raise DRF exceptions or `ApiProblem` |
| Business writes | `core.transactions.business_write()` | #10, #11, #13, #14, #15 |
| Readiness | `GET /api/health/` checks the real database | #3 and #4 reuse it for startup checks |
| API access | `frontend/src/api/client.js`: `apiRequest()` and `ApiError` | #20 adds session handling on top |
| Server data | `frontend/src/api/query.js`: shared `QueryClient` and `queryKeys` | Every page registers its keys there |
| App shell | A temporary status page in `frontend/src/App.jsx` | #20 replaces it with the layout, routes and sign-in |

Nothing here implements sign-in, accounts, leave, approval or records. Those
belong to their tickets and must meet the contract when they are added.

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
`queryKeys`. Do not ship a mock as completed integration.

- Every private query key includes the user ID and its filters.
- Use `useMutation` for writes. After confirmed success, invalidate every
  affected query, for example history and dashboard after a leave submission.
- Do not copy server balances into separate state or apply optimistic balance
  changes. Keep unsaved input and open dialogs in component state.
- After an uncertain network failure, refetch before offering the action again.
- #20 owns the session provider, clearing cached data on sign-out or account
  change, and redirecting on `not_authenticated`.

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

CI runs these same backend commands and the three parts of `npm run check`
separately: `npm run lint`, `npm test`, and `npm run build`. It then migrates a
fresh temporary SQLite database and runs `npm run test:e2e` in Chromium.
The browser verifies the rendered status and `/api/health/` through Vite's
same-origin proxy. This proves startup, not the later business features.

The Playwright config accepts `E2E_BACKEND_COMMAND`, `E2E_FRONTEND_COMMAND`,
`E2E_BACKEND_URL`, and `E2E_BASE_URL` for different local ports or commands.
Set both the command and its readiness URL when changing a port. Readiness
polling is bounded to 60 seconds per server; `E2E_STARTUP_TIMEOUT_MS` overrides
that bound. Existing servers are deliberately not reused.

The workflow runs on every pull request, pushes to `main`, and manual dispatch.
`CI / required` passes only after every mandatory job succeeds. Selecting that
check in the branch ruleset remains an owner setting after real Actions
acceptance. Releases use a manual Git tag
and GitHub Release; there is no deployment workflow.

For production source and Docker commands, follow [Deployment](../README.md#deployment).
Production builds use `/static/` as the Vite asset base; `collectstatic` copies
the build into `backend/staticfiles/`, and WhiteNoise serves it. Vite already
hashes its built assets, so Django's storage compresses files without renaming
them again. SPA navigation reads the collected `index.html`; missing `/static/`,
`/assets/` or file-like paths remain 404s, and `/api` keeps the shared JSON errors.
Development still uses Vite on port 5173 and the same-origin API proxy.
