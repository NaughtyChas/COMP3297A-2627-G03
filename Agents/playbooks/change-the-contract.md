# Change the API contract

Use this playbook when the contract looks wrong or incomplete, when the code
and the contract disagree, or when your work needs a new endpoint, field or
error code. The rules it applies are in the contract's
[Changing this contract](../docs/api_contract.md#changing-this-contract)
section.

## 1. Stop and collect evidence

Pause the feature work. Write down:

- the contract text that is affected (section and line);
- what the code, the Full Spec item or a test shows instead, as `file:line` or
  a quote;
- which tickets use this endpoint (listed in its contract subsection).

Done when each claim has a source your teammate could open.

## 2. Decide which side changes

- The Full Spec disagrees with both: both follow the Full Spec.
- Backend code exists and its design is sound: change the contract to match it.
- Nothing is implemented yet: choose the simpler shape that covers every
  screen that uses it.

Then classify it as additive or breaking, using the list in the contract's
Changing this contract section.

Done when you can state the change in one sentence and name its class.

## 3. Explain it to your teammate

Tell them what is wrong, what you propose, the evidence and who is affected.

Done when they agree to propose it.

## 4. Make the change in one PR

Update all three together:

1. the endpoint subsection in `Agents/docs/api_contract.md`;
2. every affected file in `Agents/contract/`, keeping the demo world
   consistent (IDs, balances, counts);
3. a new entry at the top of the contract's Changelog: date, the change, its
   class and the affected tickets.

Code that implements the change can join the same PR. A contract-only PR
should use `Refs #N` for the ticket that found the problem.

Done when the three parts agree with each other and every JSON file still
parses.

## 5. Notify and get the review

With your teammate's go-ahead, open the PR with the `api-contract` label. Then
post this comment on every affected ticket:

```md
API contract change proposed in #PR (additive | breaking).

- Endpoint: METHOD /path/
- Change: one sentence.
- Why: evidence, with a link.
- What you need to do: nothing (additive) | the concrete change in your ticket.
```

For a breaking change, request a review from the owner of each affected ticket
on the other side (frontend or backend). Do not merge until they approve.

Done when every affected ticket has the comment and, for a breaking change,
each affected owner has approved.
