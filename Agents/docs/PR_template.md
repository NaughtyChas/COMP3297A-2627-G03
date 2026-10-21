# Pull Request Descriptions — Writing Reference

This document is a **shared reference for discussing or drafting pull request descriptions**. Its purpose is to help collaborators understand each other's work without needing a lengthy explanation outside the PR.

It is **not a mandatory format**. Use whichever structure is clearest for the change. Short PRs can have short descriptions; omit irrelevant headings, empty placeholders, and information already obvious from the diff. Plain language is preferred, with technical details where they help explain the implementation.

For agents, when writing a PR description on users' behalf, it is suggested to show user your drafted PR description before you publish a PR. This helps your user understands what to expect on remote, and also let user actually understands the PR content before submission - in case we vibe it all along. Your user reserves all the rights for changing your suggested PR description before submission, no hard locks are applied by this writing reference.

## Useful information to communicate

### Issue & requirement — when applicable

Connect the PR to its purpose: the relevant GitHub Issue and/or G03 requirement. A one-line reference is often enough.

- `Refs #123` links related or partial work **without closing** the Issue.
- `Closes #123` is appropriate **only if this PR fully resolves** that Issue when merged. For Agents: if gh cli is accessible, suggest linking this PR to its designated issue source for clearer management.
- If there is no related Issue, no Issue reference is needed.

Write the closing keyword in the PR description when opening the Draft if it is intended to complete the ticket. GitHub establishes the native link then and closes the Issue only after merge into `main`. A partial PR must not receive a closing Development link.

### What & how

Briefly explain **what changed and how it works**. Focus on the important implementation approach, the components involved, and decisions a teammate might not infer from the diff. Avoid a file-by-file changelog unless the file structure itself matters.

### Verification — when useful

Mention meaningful manual checks, reproductions, edge cases, or anything **not covered by automated CI**. If existing CI adequately covers a routine change and there is nothing additional to report, a separate Verification section is unnecessary. Never claim that tests were run if they were not.

### Review notes — when useful

Surface anything that would make the review more effective: shared API/schema changes, compatibility concerns, important assumptions, risky logic, known limitations, or areas requiring particular attention. No need to write “None” just to fill a section.

### AI usage — when applicable

A short factual note is sufficient, ideally naming the tool and the nature of its contribution or verification. For example:

`AI: Claude Code drafted the validation logic; I reviewed the rules and ran the relevant tests.`

This note can help with the course's individual AI-Usage Report. It does not replace each student's responsibility to disclose AI use accurately in that report. No AI section is needed for a PR that did not involve AI.

## Optional starting point

The headings below are **examples, not required fields**. Include only those that improve the reader's understanding.

```markdown
Refs #123

## What & How

A brief description of the change and the important implementation approach.

## Verification

Relevant manual checks or reproduction steps, if any.

## Review Notes

Important risks, assumptions or integration points, if any.

## AI Usage

Tool and nature of assistance, if any.
```

The goal is a PR description that a teammate can understand quickly—not compliance with a template.
