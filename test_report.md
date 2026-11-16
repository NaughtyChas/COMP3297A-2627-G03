# LeaveFlowSE test report

This is historical v1.0 evidence. No v1.1 implementation or acceptance run is
reported here yet. Replace it with final-release evidence following the
[report requirements](Agents/docs/project_spec.md#test-report-requirements)
before Deliverable #3 submission.

COMP3297A group G03, for WorkSmartSE. All results below come from commit `d747bad2`, run on 9 November 2026 on Windows 11 with Python 3.13 and Node 24.6.

## Testing strategy

| Level | Tool | What it checks | Result |
| --- | --- | --- | --- |
| Backend unit and API | Django test runner | Leave rules, balances, permissions, error responses and concurrent writes on a real SQLite file | 407 passed |
| Frontend unit | Vitest | The API client, date and balance logic, form rules and some screens | 129 passed |
| Browser | Playwright | Screens in Chromium: session handling, forms, error recovery, phone width | 54 passed |
| Deployment | GitHub Actions | The checks above on every pull request, plus start-up of the source and Docker routes | Passed |
| Acceptance | Manual testing, plus a scripted run | Every user story, on the running product with demo data | See the checklist |

Most browser tests answer API calls from the examples in `Agents/contract/`, so they can force failures that are hard to cause on a live server. The backend tests replay the same examples against the real API and fail if a status, error code or response structure stops matching. They do not compare the wording of error messages.

## Unit test evidence

Backend, from `backend/`:

```text
$ uv run --with coverage coverage run --source=. --omit='*/migrations/*,*/tests/*,manage.py,configure_local.py,config/asgi.py,config/wsgi.py' manage.py test --noinput
Found 407 test(s).
System check identified no issues (0 silenced).
Ran 407 tests in 324.820s

OK
```

Frontend, from `frontend/`:

```text
$ npx vitest run --coverage --coverage.provider=v8 --coverage.include='src/**' --coverage.exclude='src/**/*.test.*' --coverage.exclude='src/mocks/**'
 Test Files  25 passed (25)
      Tests  129 passed (129)
```

## Coverage summary

| Part | Lines | Scope |
| --- | --- | --- |
| Backend | 96% (927 of 967) | Application code, without migrations, tests and start-up files |
| Frontend | 34.5% (370 of 1,072) | `src/`, without test files and mock data |

The frontend figure counts Vitest only. Vitest covers the logic well: `api/client.js` 96%, `requests/leaveDraft.js` 100%, `approvals/submitDecision.js` 93%. Screens such as the sign-in page and the leave form read 0% because Playwright tests them and is not counted here, and so do the development-only preview pages. Read 34.5% as a measure of the unit layer, not of how much of the product was exercised.

Coverage tools are not project dependencies. The backend command fetches `coverage` for that run. The frontend needs `npm i --no-save @vitest/coverage-v8@5.0.5` first.

## Acceptance validation

The team manually tested and verified each story below on the running product. To repeat the check, a Playwright script walked the same stories on 9 November 2026 in Chromium and Edge, on the production-style server (`uv run leaveflow.py start --demo`) with nothing mocked. All 37 checks passed in both browsers, with no uncaught page errors.

**Getting in**

- [x] US-01 Sign in: both roles get in, and a wrong password is refused
- [x] US-02 One Approver: exactly one exists
- [x] US-03 Create a staff account: the new person can sign in and has no Approver links
- [x] US-04 Edit an account: the change is saved

**Seeing where you stand**

- [x] US-05 Profile shows the person's own details
- [x] US-06 Leave figures: pending days are held, and cancelling approved leave returns them
- [x] US-07 History: new requests appear in My leave, and recent ones on the dashboard
- [x] US-08 Applications waiting: the Approver sees the count, and Staff do not

**Asking for time off**

- [x] US-09 Annual leave is saved as Pending
- [x] US-10 Sick leave can start in the past
- [x] US-11 First and last day both count
- [x] US-12 Leave longer than 4 days needs a reason
- [x] US-13 Overlapping leave is refused and nothing is saved
- [x] US-14 Leave over the balance is refused and nothing is saved
- [x] US-15 The result page shows the request as Pending

**Changing your mind**

- [x] US-16 Editing a pending request keeps it Pending
- [x] US-17 Cancelling a pending request works
- [x] US-18 Cancelling approved future leave returns the days

**Making the decision**

- [x] US-19 The queue shows who, dates and reason, leaves out cancelled requests, and is refused to Staff
- [x] US-20 Approve and reject save the comment, and rejecting long leave without one is refused
- [x] US-21 The Approver can decide their own leave

**Looking up a date**

- [x] US-22 A date lists staff and status, including cancelled leave, and a quiet date says so

## Known limits

- The acceptance checks followed the main path of each story, not every acceptance criterion. The automated tests cover many more criteria and failure cases.
- The Docker backup and restore steps, and `leaveflow.py` on macOS and Linux, have no recorded manual run. CI covers Docker start-up and `leaveflow.py` on Linux.
