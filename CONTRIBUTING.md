# Working on LeaveFlowSE

Assign an issue, work through a pull request, and let GitHub maintain the task
records. Keep implementation discussion, reviews, checks and merge decisions in
the PR. Edit issues when requirements, scope or dependencies change.

## Start work

Use [available tickets](https://github.com/NaughtyChas/COMP3297A-2627-G03/issues?q=is%3Aissue%20is%3Aopen%20-label%3Aparent%20no%3Aassignee%20-is%3Ablocked).
Read the scope, folded implementation context, parent and native Blocked by
relationships, then assign a ticket to yourself. Create a short-lived branch
from `main`, for example `ticket/2-application-foundation`.

Frontend work can start against the agreed API contract after #2, but a ticket
that includes integration is not complete with mock data alone. Extend the same
shared API contract with the owners of connected features.

## Open the PR and link its issue

For a PR intended to complete the whole ticket, put this in the **PR description**:

```text
Closes #27
```

Do this when opening the Draft PR. It establishes the native relationship while
work is in progress; the issue closes only when the PR is merged into `main`.
The keyword describes the intended delivery scope, not a claim that a Draft is
already finished. Comments and branch names are not substitutes for this link.

For deliberately partial work, use `Refs #27` instead. Explain what remains.
Do not add a closing Development link to partial work. Its PR is still visible
in the Project's Pull requests view, while the issue remains open for later PRs.

Open a Draft when there is useful work to share. Mark it ready when the scoped
change and its relevant verification are complete. Request a teammate review,
address feedback, and pass the applicable checks. A human clicks Merge;
auto-merge stays disabled. PR descriptions can be short: the optional
[writing reference](Agents/docs/PR_template.md) is guidance, not a required form.

## Use the Project without maintaining cards

[LeaveFlowSE Development](https://github.com/users/NaughtyChas/projects/6)
has five views:

- **Pull requests:** open PRs, including Draft and partial work, with reviewers
  and recent updates. Open the PR for its review decision, CI and merge state.
- **My tickets:** the signed-in member's assigned, open development tickets.
- **Ready to start:** unassigned, open tickets with no open native blockers.
  Claiming a ticket removes it from this list automatically.
- **All tickets:** development tickets with owner, classification, parent
  feature, coarse status and linked PRs.
- **Feature progress:** the nine parent issues and native sub-issue completion.

New repository issues and PRs enter the Project automatically. Assignment
records ownership; an issue may stay Todo until a closing PR is linked.
Native PR linkage changes it to In Progress. A fully resolving main merge
closes it, changes it to Done and updates native dependency availability.
Do not routinely drag statuses or maintain Ready/Blocked labels.

The repository Issues search supports the blocked filter. If an agent's search
connector returns blocked tickets as available, read the native Blocked by
relationships instead of trusting that search result.

## After a human merge

GitHub closes fully resolved linked issues and deletes eligible merged branches.
Native sub-issue progress updates from the real child state. The parent helper
closes a nonempty parent only when every child is closed as completed, and
reopens it when its children become incomplete. Not-planned closure is not
successful implementation. Relationship changes are also reconciled every six
hours, or through Actions > Reconcile parent issues > Run workflow.

The helper uses only the repository GITHUB_TOKEN with Issues write permission.
It executes no PR checkout or issue/PR body text, merges no PRs and updates no
Project fields. Application CI uses separate, read-only permissions.

## Setup still in progress

The parent helper becomes active only after this PR is reviewed and merged.
Project views and native workflows are configured. The outstanding merge-check
configuration and application CI still need their own completion. Project access
is managed separately by the owner; repository access does not grant it. Track that work in [#4](https://github.com/NaughtyChas/COMP3297A-2627-G03/issues/4).

After #2 establishes the framework, database and applications, add real frontend
build, backend and disposable-database startup checks on PRs and main pushes,
with one stable required CI result. A bot review status is not application CI.
Do not treat this partial setup PR as completing #4.
