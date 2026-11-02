# Start or resume a ticket

Follow these steps in order. Each step ends on its own condition; do not move
on until it holds.

## 1. Confirm the ticket is ready

Run `gh issue view N`. Read the scope, the folded implementation context, the
parent and every Blocked by issue.

Done when you have told your teammate, in plain words, what the ticket asks
for, that it is assigned to them, and whether each blocker is closed. If a
blocker is still open, check whether the ticket says which part can start
first. Do only that part; otherwise stop and tell them what they are waiting
for.

## 2. Get a fresh branch

For a new ticket:

```sh
git fetch origin
git switch -c ticket/N-short-name origin/main
```

To resume, switch to the existing branch and bring in `main`, then check what
changed in the contract since you last worked:

```sh
git fetch origin
git diff $(git merge-base HEAD origin/main) origin/main -- Agents/docs/api_contract.md Agents/contract
```

Done when the branch is based on the latest `origin/main`. If the contract
diff touches an endpoint this ticket uses, read the new changelog entries and
tell your teammate what changed for them.

A stacked PR is the exception: when your work builds on a teammate's PR that
has not merged yet, branch from that PR's branch instead, open your PR against
it, and say so at the top of the description. Once the lower PR merges, point
your PR at `main` and check the contract diff again.

## 3. Read the contract for this ticket

Search `Agents/docs/api_contract.md` for the ticket number. Read every endpoint
subsection that lists it, and the matching JSON files in `Agents/contract/`.

Done when you can name each endpoint the ticket uses, its success response and
every error code it can return. If the ticket needs an endpoint, field or error
the contract lacks, follow [change-the-contract](change-the-contract.md) before
building on your own guess.

## 4. Agree the plan

Tell your teammate which files you will change, what they will see when it
works, and which checks will prove it. Keep it short.

Done when your teammate agrees.

## 5. Build

- Frontend: follow the frontend conventions in `docs/development.md`. Take
  request and response shapes from the contract examples, not from memory.
- Backend: return exactly the shapes and error codes in the contract. Add a
  test for each scenario in the endpoint's JSON file.

Done when every scenario the ticket covers works and no shape differs from
the contract.

## 6. Verify and hand off

Run the applicable [local verification](../../docs/development.md#local-verification)
checks. For frontend work, open the changed screens in a browser, at desktop
width and at 390 px, in light and dark themes.

Done when you have shown your teammate the check output and the screens, and
listed anything that failed or was skipped. Commit, push or open a PR only when
they ask.
