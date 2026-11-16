# Change the API contract

Use this playbook when the contract looks wrong or incomplete, when the code
and the contract disagree, or when your work needs a new endpoint, field or
error code. The rules it applies are in the contract's
[Changing this contract](../docs/api_contract.md#changing-this-contract)
section.

## Planned parts are provisional

A section or scenario marked planned was written before the code existed, so
expect it to be wrong in places. The backend ticket that implements it may
change it as the real business logic requires, without pausing the feature
work and without agreeing the proposal in advance:

- From steps 1 and 2, still collect the evidence, list the affected tickets and
  classify the change as additive or breaking. Skip the pause.
- Skip step 3, the advance agreement.
- Do step 4 in your ticket PR: update the contract text, the JSON examples, the
  examples README and the changelog together.
- Do step 5 without waiting for a go-ahead first: mention the affected owners
  in the PR description. Their OK before merging is needed only when the change
  is breaking and they already have merged code or an open PR that uses the
  changed behaviour. Frontend PRs say which planned scenarios they rely on, so
  check those, and recheck just before merging.

Frontend work that is not in a PR yet is not protected. Compare it with the
latest contract on `main` before opening your PR and again before merging, and
adapt it. Publishing still needs the person's go-ahead (rule 7 of the
contract's Changing this contract section).

When your code matches a planned scenario, delete its `"status"` and
`"tickets"` so the replay test checks it.

Everything else (implemented behaviour) follows the full playbook.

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

## 4. Put the change in your ticket PR

Make the change on your ticket branch, in the same PR as your code. Update all
three together:

1. the endpoint subsection in `Agents/docs/api_contract.md`;
2. every affected file in `Agents/contract/`, keeping the demo world
   consistent (IDs, balances, counts);
3. a new entry at the top of the contract's Changelog: date, the change, its
   class and the affected tickets.

If the other side needs the change before your ticket is finished, commit the
contract change first and open the PR as a draft, so they can start on it.

Done when the three parts agree with each other and every JSON file still
parses.

## 5. Mention the owners

With your teammate's go-ahead, add the `api-contract` label to the PR and put
this section in its description:

```md
### API contract change (additive | breaking)

@owner-of-affected-ticket

- Endpoint: METHOD /path/
- Change: one sentence.
- Why: evidence, with a link.
- What you need to do: nothing (additive) | the concrete change in your ticket.
```

Mention the owner of every affected ticket listed in the endpoint's contract
subsection. For a breaking change, wait for an OK from each affected owner on
the other side (frontend or backend) before merging.

Done when every affected owner is mentioned and, for a breaking change, each
one has said OK.
