# Handoff: a test that reads a test file as text counts as one that does its functions

Row 0gr, read at `491999e0`, which is main `35ea7e47` under `src/`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Written on 2026-12-31. No diff is printed here: the cause and the red test are known, the repair is not written.

## What is wrong

Row 0gq refuses an answer where a check of a running test went into a function that only the test put back calls. `isDone` (`S/run-test-moved.cjs`) asks for that whether a running test comes to the function. A test that names a file counts as coming to all of it, also where it only reads that file as text:

```js
const journey = readFileSync(new URL('./cart.test.js', import.meta.url), 'utf8');
test('labels', () => { expect(journey).toContain('Dutch'); });
```

Beside such a test no function of `cart.test.js` can be refused any more. The place is told first then, as surely lost.

## Evidence

- **The first host's item:** the seventh mute of row 0gi, the check of TC-391 moved into `saysGerman(said)`, is told first at `integration/checklist.test.mjs:958` and not refused. Two test files read the whole of `checklist.test.mjs` as text: `integration/lib/checklist-observations.test.mjs:13` and `scripts/checklist-labels.test.mjs:7`. Every other question says that the check is lost: `isLost`, `sure` 2, not kept, not reworded, no other test has the line. The first text of row 0gq, which did not ask `isDone`, refused it there.
- **In small, seven shapes** with a second test file `web/labels.test.js`: refused where that file has nothing to do with `cart.test.js`, told first where it reads it as text. That is so only where the item changes `labels.test.js` as well, since only the test files of an item are asked. Where it imports `says` and calls it, told first is right.

## How to fix

- A file that is only read, `readFileSync`, `readFile`, `createReadStream`, `existsSync`, `statSync` and what is asked of `node:fs` like that, is not run by it. `isDone` leaves that out. A file that is started, `spawn(process.execPath, [path])`, `fork`, `new Worker`, or taken by `import` or `require`, counts as today.
- **Only `isDone` asks it so.** Everything else that follows a name to a file stays as it is: there the wide reading holds a line or tells a place, and a narrower one could let something by.

## The red test

In `S/run-test-moved.test.cjs`: the check in a function that only the test put back calls, with a second test file that reads the first one as text and is changed by the item. Told first at `491999e0`, and refused after the repair. Beside it the same with an `import` of the function and a call of it: told first, before and after.

## What must not change

The answers of all other tests of `S/run-test-moved.test.cjs`, and the shapes of row 0gq: `git show 2e6763ce:handoff-0gq/how-lost.cjs`, `by-forms.cjs` and `honest.cjs`, with the counts that the pull request of that row gives for `491999e0`. None of the 408 honest ones is refused.
