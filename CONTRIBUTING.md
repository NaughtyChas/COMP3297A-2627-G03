# Working on LeaveFlowSE

Day-to-day discussion, review, verification and delivery decisions belong in the
PR. To run the project, see [Local development](README.md#local-development).

## Start here

| I want to... | Open |
| --- | --- |
| Pick up work | [Ready to start](https://github.com/NaughtyChas/COMP3297A-2627-G03/issues/views/MDQ6VmlldzI0MzYz) |
| See my assigned tickets | [My tickets](https://github.com/NaughtyChas/COMP3297A-2627-G03/issues/views/MDQ6VmlldzI0MzY1) |
| Browse implementation work | [Development tickets](https://github.com/NaughtyChas/COMP3297A-2627-G03/issues/views/MDQ6VmlldzI0MzY2) |
| Understand feature scope and progress | [Feature overview](https://github.com/NaughtyChas/COMP3297A-2627-G03/issues/views/MDQ6VmlldzI0MzY3) |
| Review a teammate's work | [PRs needing review](https://github.com/NaughtyChas/COMP3297A-2627-G03/pulls?q=is%3Apr%20is%3Aopen%20-is%3Adraft%20review%3Arequired) |
| Follow ongoing changes | [Open pull requests](https://github.com/NaughtyChas/COMP3297A-2627-G03/pulls?q=is%3Apr%20is%3Aopen) |

The four Issue views are shared with everyone who can access this repository.
Pin the views you use from their options menu. Ready to start excludes claimed or
blocked tickets, so its list changes as work is assigned and prerequisites finish.
[LeaveFlowSE Development](https://github.com/users/NaughtyChas/projects/6)
provides the Project tables and feature progress.

AI coding agents start with the [agent guide](Agents/README.md).

## After pulling changes

Repeat only the steps affected by the changes:

| Changed | Run in |
| --- | --- |
| `backend/uv.lock` | `backend/`: `uv sync --locked` |
| A migration under `backend/*/migrations/` | `backend/`: `uv run manage.py migrate` |
| `frontend/package-lock.json` | `frontend/`: `npm ci` |

`npm ci` deletes and reinstalls `frontend/node_modules`. Stop the frontend dev
server first; on Windows, a running server locks native modules and the
reinstall fails with `EPERM`.

## Claim and develop

Read the ticket's scope, folded implementation context, parent and native
Blocked by relationships. Assign it to yourself, then create a short-lived
branch from `main`, for example `ticket/27-leave-form`.

After #2 establishes the foundation, frontend work can start against the agreed
API contract. Tickets that include integration must connect to the real backend
before completion. Coordinate changes to the same contract with the owners of
connected features.

## Link the PR once

For a PR intended to complete the whole ticket, put `Closes #27` in the **PR
description** when opening the Draft. GitHub establishes the native relationship
and the issue closes only after merge into `main`. The keyword describes the
intended delivery scope, not a claim that the Draft is already finished.

For deliberately partial work, use `Refs #27` and explain what remains. Do not
add a closing Development link to partial work. Comments, branch names and
plain issue mentions are not substitutes for a closing PR-description link.

Open a Draft when there is useful work to share. Mark it ready once the scoped
change and meaningful verification are complete. Request a teammate review,
address feedback, pass applicable checks, and merge manually. Keep auto-merge
disabled. The [PR writing reference](Agents/docs/PR_template.md) stays optional;
short changes can have short descriptions with no empty headings.

## Keep issue maintenance occasional

Edit or create issues when requirements, scope or defects change. Add a native
Parent relationship for a real sub-ticket, Blocked by for genuine prerequisites
to starting, and Relates to for coordination. Choose an area label such as
frontend, backend, setup or documentation. A defect can also carry bug.

Assignment records ownership; an issue may stay Todo until a closing PR is
linked. Do not routinely drag statuses or maintain Ready/Blocked labels.
Shared Issue views update from the real metadata. If an agent's search connector
ignores the blocked filter, inspect native dependencies before starting work.

A fully resolving main merge closes the issue, native Project workflows follow
its state, and eligible merged branches are deleted. A PR closed without merge
does not complete its issue; work can continue in a replacement PR.

## Parent progress and setup

Native child completion updates the parent progress indicator. The parent helper
closes a nonempty parent only when all native children are closed as completed,
and reopens it when children become incomplete. Not-planned closure is not
successful implementation. It also reconciles relation changes every six hours,
or through Actions > Reconcile parent issues > Run workflow.

The helper uses the repository GITHUB_TOKEN with Issues write permission,
executes no PR checkout or issue/PR body text, and neither merges PRs nor updates
Project fields. Application CI uses separate, read-only permissions.

The helper is active on main. The CI workflow checks the backend, frontend,
Vite preview, production source deployment and Docker on every pull request
and pushes to main. Deployment checks use
disposable databases and include browser startup; Docker also checks persisted
data after restart. Both mandatory jobs
must succeed. Run [Local verification](docs/development.md#local-verification)
before requesting review. A bot review status is not application CI.
After real Actions acceptance, the owner selects `CI / required` in the branch
ruleset. That repository setting is separate from the workflow file.

Project access remains owner-managed. The repository's shared Issue views are
available to repository members independently of private Project access.
