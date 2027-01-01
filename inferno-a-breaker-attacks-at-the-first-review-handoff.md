# Handoff: a breaker attacks at the first review, inside the closed form

Row 0h1, read at main `80fb9229`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Written on 2027-01-01. Holds for new intents only (row 0h3). Build it after rows 0gt and 0gv.

The owner's word, 1 January 2027, in Dutch: a breaker agent tries in every way to break the acceptance criteria and what was built, does not hand back at the first thing it finds but goes on until all is tried, and hands everything back at once, so it is corrected in one go.

## What is wrong

- Nobody attacks what was built on purpose. The quality reviewer may break and run the code in its copy, and does so without a bound. The contract reviewer plants one mutant per criterion, which tests the tests and not the behaviour.
- Without a bound an attacker finds one more made-up input each round: 27% of the sampled late findings rested on a made-up text or a planted break.

## How to fix

1. **A new agent, `breaker`,** cold, in a copy of its own, dispatched once at an item's first review beside the two reviewers. Pinned in the config like the other roles.
2. **Its targets are closed:** each acceptance criterion, each Edge Cases row, and for an item with a `## Closed form` each field of every input form named under `Input`. It attacks each until its budget for it is spent or every form of attack it knows for that target is tried. The budget grows with the item's grade.
3. **It writes every attack as a runnable test in its copy,** runs it, and reports each that breaks the item: the test text, what it showed, and the ground of row 0gv (`form`, `check` or `secret`; a real user, program or outsider as `maker`, `program` or `outsider`). An input outside the closed form's `Input` is no finding.
4. **It hands everything back at once.** The orchestrator puts its findings in the same single correction as the reviewers'. The builder takes each breaker test into the item as it stands, so the attack is a test from then on.
5. **Later rounds send no breaker.** Its tests run with the item's own, and the delta reviewers read the fix.

## The red tests

- The review step of a new intent's first review prints three dispatches: contract, quality, breaker. A delta review prints two.
- A breaker file with a finding on an input the closed form does not name: refused.
- A breaker finding without its test text: refused.

## What must not change

The mutants stay with the contract reviewer. An old intent gets no breaker.
