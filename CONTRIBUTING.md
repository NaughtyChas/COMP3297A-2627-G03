# Working on LeaveFlowSE

Choose an unassigned development ticket, assign it to yourself, and create a
short-lived branch from `main`, for example `ticket/2-application-foundation`.
Read the introduction, Work, Coordination, folded implementation context, native
parent, and Blocked by relationships before starting. Extend the shared API
contract with the teammates implementing connected features.

The initial starting tickets are [#2](https://github.com/NaughtyChas/COMP3297A-2627-G03/issues/2) (application foundation)
and [#32](https://github.com/NaughtyChas/COMP3297A-2627-G03/issues/32) (nonblocking User Stories). Frontend work can proceed
against agreed contracts after #2, but includes real API integration before it
is complete.

Use this repository Issues query for the eventual **Pick up work** view:

```text
is:issue is:open -label:parent no:assignee -is:blocked
```

Only rely on that query after the initial native dependencies have been fully
configured. A semantic prerequisite is entered once as a native relationship;
there is no dependency file, blocker spreadsheet, or Ready/Blocked label.

Open a Draft PR when there is useful work to share. A PR that fully resolves a
ticket uses `Closes #N`; partial work uses `Refs #N` and keeps the ticket open.
A closing Development link also means the whole ticket will be completed, so
do not add one to a partial PR. Target `main` for native closing keywords.

Request a teammate review when ready. A human merges after approval and the
applicable CI passes. Keep auto-merge disabled. The short writing reference in
[Agents/docs/PR_template.md](Agents/docs/PR_template.md) remains optional.

## After a human merge

- GitHub closes Issues fully resolved by the merged main-targeting PR when the
  repository's auto-closing setting is enabled.
- Native Project workflows mirror Issue closure/reopening and linked PR work.
  Claiming a ticket sets its Assignee; it can stay Todo until a PR is linked.
- Native dependencies and sub-issue progress reflect the underlying Issue state.
- `Reconcile parent issues` closes a nonempty `parent`-labelled Issue only when
  every native child is closed **as completed**. It reopens a parent when a child
  reopens or a completed parent contains an incomplete child. A child closed as
  not planned does not count as successful implementation.
- The helper runs on Issue closure/reopening/label changes, after merged PRs,
  and every six hours. New or removed relationships can be reconciled immediately
  with **Actions > Reconcile parent issues > Run workflow**.
- Eligible merged branches are removed when the repository setting is enabled.
  Release tags such as `v1.0` are created deliberately for actual snapshots.

The parent helper uses only the repository `GITHUB_TOKEN` with Issues write
permission. It does not merge PRs or update Project fields. It executes no PR
checkout or Issue/PR body text. Application CI should use separate, read-only
permissions.

## One-time setup still to finish

Tracked by [#4](https://github.com/NaughtyChas/COMP3297A-2627-G03/issues/4). The presence of this document or workflow does
not mean the following account settings or application checks are active.

1. Finish the approved native Blocked by and Relates to relationships. Hierarchy
   is already represented by native parents/sub-issues. Keep #32 nonblocking.
2. Configure the shared Project linked from the repository's Projects tab and
   import all existing Issues once. Use an Overview table with Parent issue and
   Sub-issue progress, and a Development board filtered with `-label:parent`.
3. Enable native Auto-add (this repository, `is:issue`), Auto-add sub-issues,
   Item added -> Todo, PR linked to issue -> In progress, Item closed -> Done,
   and Item reopened -> Todo. Keep status-driven Auto-close issue and
   Auto-archive off during development. If PR items are included, PR merged
   may set those PR items to Done; approval must not mark work complete.
4. In repository settings, keep auto-merge off; enable auto-closing Issues with
   merged linked PRs and automatic deletion of eligible merged head branches.
5. After #2 selects the framework/database and establishes the applications,
   implement the real frontend build, backend checks, and disposable-database
   startup checks on PRs and `main` pushes. Use one stable required CI result;
   do not substitute the parent helper for application CI.
6. Where the account plan supports private-repository branch protection,
   require a PR, one other teammate's approval, resolved conversations, and
   the real CI check. Confirm team write access before people claim tickets.

Merge the parent-helper PR manually after review to activate the helper. It
does not complete #4 while Project configuration, protections, or CI remain.
