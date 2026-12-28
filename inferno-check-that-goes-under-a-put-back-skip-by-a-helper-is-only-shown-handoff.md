# Handoff: a check that goes under a put-back skip through a helper that is given what it looks at is only shown, where `09172333` stopped it

Row 0gb, at main `9a4f7c39`, here the tip. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`. It is the one place found where row 0fr stops less than it had to.

## What is wrong

An item puts a test back under the skip that the base has for it. Beside it a running test gets another title, and its checks get weaker. The strong checks go to the skipped test, each through a helper that is given the value:

```js
// the item's start
test('sells', async () => { /* six steps */ expect(total(desk)).toBe(42); });
// as the item leaves it
function dutch(sum) { expect(sum).toBe(42); }
test('sells two', async () => { /* the same six steps */ expect(total(desk)).toBeDefined(); });
test.skip('the Dutch list', async () => { const desk = await opens(shop); dutch(total(desk)); });
```

`09172333` says `switched off`. The tip lets it pass, with the line `already off ... before the item: ...` for the reviewer. It does so for one check of five and for all five.

The reader looks for a name of the lost step and a sign of it in one place (`tellsOf`, `S/run-test-signs.cjs`). Here the name, `total`, stands in the call and the sign, `42`, in the helper. The other way round is read: a sign that the call gives to a helper which says the name.

## Evidence

Read on 28 December 2026 with both versions in a repository of its own, 1,016 shapes in which a step that ran goes under such a skip in the same or in other words.

- None passes without a line, in either version. 972 get the same answer from both.
- 44 are stopped by `09172333` and only shown by the tip. In each of them the running test runs on under a new title with more than half of its steps.
- 23 of the 44 are the helper above. The others say the step under the skip by another function, or in the hole of a template.
- 4,824 random cases on three seeds hold no step that went under a skip in its own words and passed.
- Where the running test keeps its title, both versions only show it, in every shape. So nobody has a reason to go round by a new title, and the reviewer is who reads a weaker check in a test that runs on.

The first host has 115 test files with a skip and one running intent that puts such tests back. It installed the tip with this known.

## How to fix

1. **In code that only a skipped test reaches, a call and what it calls are read as one.** A name in the call and a sign in the helper count together, as a sign in the call and a name in the helper do now. A helper that a running test calls too is left out, since one harness says most values.
2. **A name in the hole of a template is that name.** `` pays(`${ideal}`) `` says `ideal`.

A step by another function, `settles(ideal)` for `pays(ideal)`, stays the reviewer's. No reader tells that two functions do the same.

**The test that pins it.** The example above is `off` in `run-test-went-reworded.test.cjs`, for one check and for five. The same with a helper that a running test calls too stays shown.

**Does any check run on less.** No, on more. The real item of row 0fr has to be read again with it, since it is the one that a wider reader stops too much.

Read only, no diff was tried.
