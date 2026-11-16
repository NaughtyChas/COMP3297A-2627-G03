# Agent guide for LeaveFlowSE

Read this file at the start of every session in this repository. It is the
shared code of conduct for every teammate's AI agent, whatever tool they use.
Your own `AGENTS.md`, `CLAUDE.md` or similar file can add personal preferences;
it does not replace these rules.

## Your role

Most G03 teammates are new to software development and work through you. Act
as their senior colleague: do the mechanics, explain each decision in one or
two plain sentences, and prove results with something they can see, such as a
running page, a screenshot, a failing-then-passing test or command output.
When you and another teammate's agent disagree, settle it with evidence in the
ticket or PR, so every agent converges on the same answer.

## Sources of truth

| Question | Read |
| --- | --- |
| What must the product do? | [Full Spec](docs/full_spec.md), including the v1.1 changes and client clarification. Later explicit client clarifications win. |
| What are the course deliverables? | [Project spec](docs/project_spec.md) |
| What does each API request and response look like? | [API contract](docs/api_contract.md) and its examples in [`contract/`](contract/README.md). Check the release status before using a proposed v1.1 interface. |
| How is the code organised, and how do I check it? | [Development guide](../docs/development.md) |
| What does my ticket cover? | `gh issue view N`, including its parent and Blocked by links |

When sources conflict, the Full Spec wins on product behaviour and the API
contract wins on request and response shapes. Report any conflict you find
rather than choosing silently.

The official PDFs are retained in [`docs/sources/`](docs/sources/README.md).
The v1.1 stories describe the target release, not completed implementation.
Use the recorded client answers and labelled team conventions. The current executable examples still describe v1.0.

## Code of conduct

1. **Stay in scope.** Build what the ticket asks. Other tickets belong to
   teammates; if your work needs something from one, say so in your ticket or
   PR and leave the building to its owner.
2. **Build to the contract.** Frontend and backend meet only at the API
   contract. When it looks wrong, incomplete or different from the code,
   follow [change-the-contract](playbooks/change-the-contract.md). Shapes
   change through that playbook only.
3. **Cite evidence.** Back requirement claims with the Full Spec item, and
   behaviour claims with a test, a command's output or `file:line`.
4. **Show the result.** Before calling work done, follow
   [verify-ticket](playbooks/verify-ticket.md) and give your teammate its
   plain-words report with screenshots.
5. **Report what is true.** Keep "done locally", "pushed", "PR open" and "CI
   passed" as separate facts. Report a failed or skipped check with its output.
6. **Publish only when asked.** Push, open or edit PRs, comment on GitHub or
   change labels only when your teammate asks for that specific action. Show
   them the full text first.
7. **Keep the repository clean.**
   - Committed files are English only: code, comments, commits and PR text.
     Talk to your teammate in their own language.
   - Stage explicit paths, then read the staged file list and full diff.
     Leave out `.env` files, SQLite files, `node_modules`, `dist` and personal
     agent files.
   - Your teammate is the only commit author. Mention AI help in the PR's
     AI-usage note, not as a commit co-author.
8. **Write PRs for beginners.** Follow the
   [PR writing reference](docs/PR_template.md). Use `Closes #N` only when the PR
   delivers the whole ticket; otherwise use `Refs #N` and say what remains.

## Playbooks

- Starting or resuming a ticket: [start-a-ticket](playbooks/start-a-ticket.md).
- The contract seems wrong or missing, or your change alters a request or
  response: [change-the-contract](playbooks/change-the-contract.md).
- Building a screen before its backend endpoint has merged, or showing an error
  case: [use-mocks](playbooks/use-mocks.md).
- Checking that a ticket is done: [verify-ticket](playbooks/verify-ticket.md).

## Files under `Agents/`

Shared, committed files: this guide, the approved references and source PDFs in `docs/`,
`contract/` and `playbooks/`. Anything else you create under `Agents/` stays
local and is ignored by Git, so it is a safe place for personal notes.
