# LeaveFlowSE test report

COMP3297A group G03, for WorkSmartSE. This report covers release v1.1. Every result comes from commit `badf7303`, run on 24 November 2026 on Windows 11 with Python 3.13.14 and Node 24.6.0. The v1.0 report is in the Git history at commit `d747bad2`.

## Testing strategy

| Level and tool | What it checks | Result |
| --- | --- | --- |
| Backend unit and API (Django) | Leave rules, automatic approval, Special leave, balances, permissions, errors, concurrent writes on SQLite | 535 passed |
| Frontend unit (Vitest) | API client, date and balance logic, form rules, some screens | 164 passed |
| Browser, mocked API (Playwright) | Screens: sessions, forms, error recovery, phone width | 94 passed |
| Acceptance, real server (Playwright) | User stories on the demo server, nothing mocked, in Chromium and Edge | 34 of 34 checks in each |
| Concurrency, real server (Python) | Two requests sent over HTTP at the same moment | 8 of 8 rounds |
| Deployment and upgrade | Clean install, and v1.0 data upgraded to v1.1, on the source and Docker routes | Passed |

## Unit test evidence

```text
backend$ uv run --with coverage coverage run --source=. --omit='*/migrations/*,*/tests/*,manage.py,configure_local.py,config/asgi.py,config/wsgi.py' manage.py test --noinput
Found 535 test(s).
System check identified no issues (0 silenced).
Ran 535 tests in 457.811s
OK

frontend$ npx vitest run --coverage --coverage.provider=v8 --coverage.include='src/**' --coverage.exclude='src/**/*.test.*' --coverage.exclude='src/mocks/**'
 Test Files  30 passed (30)
      Tests  164 passed (164)
```

`manage.py check`, `makemigrations --check`, Ruff, ESLint and the production build also passed on the same commit.

## Coverage summary

- **Backend:** 96% of lines (1,009 of 1,050), without migrations, tests and start-up files.
- **Frontend:** 38.3% of lines (535 of 1,396) in `src/`, without tests and mock data. This counts Vitest only; Playwright tests the screens and is not counted. The run needs `npm i --no-save @vitest/coverage-v8@5.0.5` first.

## Concurrency, deployment and upgrade

- **Races:** with one person already away, two others asked for the same day at once; in 5 of 5 rounds one was Auto-approved and one Pending. The owner and the Approver cancelled the same day at once; in 3 of 3 rounds one got 200, the other 409, and the balance was restored once.
- **Clean install:** `leaveflow.py setup --demo` loaded 20 demo records. The Docker container became healthy, created the Approver and passed the start-up browser test.
- **Upgrade from v1.0:** on both routes, accounts, records, dashboards and passwords were kept, and no old request became Auto-approved. `leaveflow.py start` refused the old database until `setup` ran; Docker migrated on start-up.

## Acceptance checklist

A Playwright script walked these stories on the running product in Chromium and in Edge, each with a fresh demo database. All 34 checks passed in both, with no uncaught page errors. Stories marked (indirect) were covered by other stories' checks or the deployment runs.

- [x] US-01 Wrong password refused; Staff get no Approver pages, and Approver APIs answer 403
- [x] US-02 One Approver (indirect): a clean start creates one, and an upgrade keeps it
- [x] US-03, US-04 A new account signs in with 12 annual days; an edited department is saved
- [x] US-05 The profile shows the person's own details
- [x] US-06, US-07, US-09 (indirect) A 3-day request is Pending and holds its days; My leave shows each change
- [x] US-08 The Approver's waiting count matches the queue
- [x] US-10, US-11 Sick leave ending 6 days ago is accepted; Friday to Monday counts as 4 days
- [x] US-12, US-13, US-14 Long leave without a reason, overlap, and going over the balance are refused, nothing saved
- [x] US-15 When the reply is lost, the status check finds the one saved request
- [x] US-16 Shortening a Pending request to 2 days makes it Auto-approved and returns 1 day
- [x] US-17, US-18 Cancelling Pending, or future Auto-approved, leave returns the days once
- [x] US-19, US-20 The queue holds Pending Special leave and no Auto-approved leave; rejecting 5-day leave needs a comment
- [x] US-21, US-22 The Approver's own leave follows the same rule; a date counts only approved leave as away
- [x] US-23 1 day is Auto-approved with at most one other person away; two away, 3 days, or Sick stay Pending
- [x] US-24 Special needs a reason, is Auto-approved near the birthday, otherwise Pending, and uses no quota
- [x] US-25 The Approver cancels future Auto-approved Annual and Special leave, but not Pending or started leave

## Known limits

The script follows the main path and key edge cases of each story, not every criterion; the backend tests cover more. Docker backup and restore, and `leaveflow.py` on macOS and Linux, were not run for this release.
