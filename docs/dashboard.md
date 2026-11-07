# Dashboard (#24)

The protected `/dashboard` screen implements the summary part of Full Spec
section 3. Staff see their annual quota, annual balance and sick days taken.
The Approver also sees the company Pending count, including their own requests.
Personal history remains #25; submission, editing and cancellation remain #27/#28.

## Interface and data

The cards use the shared HeroUI v3 shell and light/dark tokens from #46.
The remaining balance is highlighted; each card explains what its number means.
Refresh fetches current server values, keeps the old figures labelled as updating
while waiting, and disables duplicate refreshes. A failed read hides stale totals
and offers Try again. Initial loading uses card skeletons.

The page calls `GET /api/dashboard/` through `apiRequest()`. It never calculates
balances. The response's year and Hong Kong business date are displayed as sent.
The contract defines sick days taken as Approved Sick dates that have elapsed
in the year, including today; Pending and future dates contribute zero. This is
a team decision pending client confirmation, not a new client requirement.

After a confirmed submission, edit, cancellation or decision, feature owners
must await `invalidateDashboard(queryClient, user.id)` or invalidate
`['users', user.id]` when several private views change. Both paths refetch a
mounted dashboard. Query keys include the signed-in ID; the shared session
provider clears private cached data on sign-out/account change.

UI references: [BambooHR time off](https://www.bamboohr.com/platform/time-and-attendance/time-off)
and [Personio balances](https://support.personio.de/hc/en-us/articles/23107147477277-Explore-your-Time-off-page)
informed readable balance summaries and explanations next to values. Product
rules and component styling continue to follow this repository's contract and #46.

## Real API verification

Start Django with a fresh local database, run `migrate` and `seed_demo`, and start
the frontend with `npm run dev`. In `frontend/`, run:

```sh
node scripts/verify-dashboard.mjs --password <seed_demo-password>
npm run verify -- --path /dashboard --email alice.chan@example.com --password <seed_demo-password>
npm run verify -- --path /dashboard --email kevin.lau@example.com --password <seed_demo-password>
```

The first command signs in through real forms as Approver then Staff in the same
browser context, compares every card with Django's response, checks `no-store`,
refresh, sign-out and role isolation, and captures both themes at 1280/390 px with
reduced motion. Override `--base`, `--staff` or `--approver` for other local setups.
It fails on an assertion error and writes screenshots and JSON to the ignored
`frontend/verify-output/` directory. The standard verify command also checks
console errors, failed API requests and horizontal overflow.

## Evidence from 7 November 2026

Checked against the real backend from `main` at `098d604`, in a separate local
integration worktree combining that revision with the #46/#24 stack. The fresh
database contained the demo accounts and the 13 shared-contract records from
`leave/tests/test_read_endpoints.py:DEMO_LEAVE`.

- `npm run check`: lint, 99 unit tests and production build passed.
- Production Vite preview, connected to Django: all 24 Playwright tests passed
  after the #46 update, including session rechecks, failure/retry and delayed
  refresh with updated values.
- Real dashboard script: all 8 role/width/theme combinations passed. Alice had
  quota 12, balance 7, sick days 3; Kevin had quota 12, balance 11, sick days 0 and
  company Pending count 4. The real business date was 2026-11-07; fixed mock
  examples use 2026-11-02, so sick-day totals need not match the mocks.
- Standard screen verification passed for both accounts in both themes and sizes:
  no unexpected console errors, page errors, failed API requests or overflow.
- Integration backend: system check, migration drift check, Ruff and all 209
  tests passed. No backend source was changed by #24.
- Mounted-query tests prove both invalidation paths fetch updated server totals.
  End-to-end submission/edit/cancel/decision UI flows belong to their tickets and
  must use those hooks when integrated; they are not delivered by this PR.

The build retains the existing warning about a JavaScript chunk above 500 kB.
Source deployment and Docker were not rerun locally; the PR's required CI jobs
cover those targets.

## Merge and maintenance

PR #53 remains stacked on #46. Merge #46 into `main` first, then retarget #53 to
`main`, resolve any integration conflicts, and rerun required CI before merging.
The #46 update was merged into #24's branch. Its `SessionScreens.jsx` conflict
was resolved by keeping the behavior that preserves mounted screens during
routine session rechecks, together with #24's dashboard redirect. Recheck the
PR after retargeting to `main` because its merge base will change.

Do not close #24 manually before the completing PR reaches `main`. Keep
`Closes #24` in the PR body. Future mutation screens should add their own real
flow check proving dashboard values update without a page reload. Keep API
changes in the shared contract and examples, and do not copy balances into
component state or browser storage.
