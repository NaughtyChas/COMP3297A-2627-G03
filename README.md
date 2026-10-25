# LeaveFlowSE

COMP3297A 2026-27, Group G03. A staff leave-management web application for WorkSmartSE.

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
Pin the views you use from their options menu. My tickets uses the signed-in
member's account automatically. Ready to start excludes claimed or blocked
tickets, so its list changes as work is assigned and prerequisites finish.

[LeaveFlowSE Development](https://github.com/users/NaughtyChas/projects/6)
provides the Project tables and feature progress. Project access is managed
separately; the shared repository views remain available without it.

## Work through pull requests

1. Read an available ticket and its native dependencies, then assign it to yourself.
2. Branch from `main` and open a Draft PR when there is useful work to share.
3. Put `Closes #N` in the **PR description** if that PR is intended to deliver the whole ticket. Use `Refs #N` for partial work and state what remains.
4. Discuss and review the change in the PR. A teammate approves, applicable checks pass, and a human merges.

A Draft can carry `Closes #N` from the start. GitHub creates the relationship
then, but closes the issue only after the PR merges into `main`. Keep auto-merge
disabled. The [contributor guide](CONTRIBUTING.md) explains the remaining details.

## Requirements and shared references

- [G03 product requirements and client clarifications](Agents/docs/full_spec.md)
- [Course deliverables, assessment and deployment requirements](Agents/docs/project_spec.md)
- [Optional PR writing reference](Agents/docs/PR_template.md)

The product specification and explicit later client clarifications define
functional scope. The writing reference is guidance, not a mandatory PR format.

## Run and deploy

This branch includes a proposed [React + Vite frontend workspace](frontend/README.md)
with local startup and verification commands. Its current page is a placeholder.
The folder and tooling choices still need coordination with the owner of
[#2](https://github.com/NaughtyChas/COMP3297A-2627-G03/issues/2).

Full application setup remains tracked in #2. The backend, database and shared
API contract have not been established in this branch.
Runtime packaging and complete deployment instructions belong to
[#3](https://github.com/NaughtyChas/COMP3297A-2627-G03/issues/3); they will be added here as the application becomes runnable.

## Collaboration setup

Shared Issue views, labels and native Project workflows are configured. The
parent-issue helper is staged in [PR #33](https://github.com/NaughtyChas/COMP3297A-2627-G03/pull/33) and activates after
human review and merge. Real application CI and the remaining merge-check setup
are tracked in [#4](https://github.com/NaughtyChas/COMP3297A-2627-G03/issues/4). A bot review status is not application CI.
