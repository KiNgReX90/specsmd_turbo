# Handoff: beside a test put back under the base's skip, a step that stands word for word still counts as lost once the harness function of its file says one row more

Row 0ga, at main `9a4f7c39`, here the tip. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`. It is the rest of row 0fr, on the item that row was written for.

## What is wrong

`verify-item` still says `switched off` of the first host's item, for three tests that are gone by their title. None of the three was muted. The new `gone:` lines name them, so each could be followed to its cause.

1. **Two renamed tests, stopped on a step that stands there in the same words.** The item gave the harness function of that test file more to do, and renamed two tests that open with it. `turnedIn` (`S/run-test-went.cjs`) then finds a step that asks for a name that is another now, and the line says `runs no more as it did`, with no place.
   - The step stands in a function that the test hands over. What it waits for holds the whole text of the harness function, beside the line that calls it.
   - `askedAmong` (`S/run-test-often.cjs`) takes every such text that neither takes a name nor gives one with `const`, `let` or `var` for a condition. A `function` declaration is one. So each name in it counts as asked for, its own name too, and that one is another now.
2. **One test that three other items took out**, in one commit that names them. It is stopped on an `assert.deepEqual` that "came back" in a test that runs. That test stands in a loop over a table of the file, so it counts as code that may not run.

## Evidence

The first host, Delta, item `rtc-the-answering-cases-are-repaired` of `real-app-tests-wait-on-one-readiness-contract-and-live-on-the-cheapest-layer`. Read on 28 December 2026 with both versions over its recorded proof (start `c161c325c`, 45 paths) and its branch at `197da9d46`:

```
switched off: integration/checklist.test.mjs:593
  gone: integration/lib/checklist-case-setup.test.mjs: "the TC-067 folder scan test scans npm-project and imports nothing, ...": its step "scans . push ( [ folder , options ] )" runs no more as it did
  gone: integration/lib/checklist-case-setup.test.mjs: "TC-391 owns its English product, inventory, modern date and markets ...": its step "document . documentElement . lang = 'nl'" runs no more as it did
  gone: scripts/tester/marks-pinned.test.mjs: "a tile tone is pinned on the tag its parent hands the test id to, ...": its step "assert . deepEqual ( tones ( [ . . . handedTile ( [ 'data-tone' ] ) , badge , button ] ) , [ ] )" came back at scripts/tester/marks-pinned.test.mjs:370
```

- Both renamed tests do more than before. `scans.push([folder, options])` stands in the same line of both states, in `scan: async (_, folder, options) => { ... }`.
- The base holds both new titles, since it has the file as the item leaves it. With the base's file as the item found it, neither is stopped.
- The third went in `1a9785521`, whose `Item:` trailers name three other items.
- The answer takes 73 to 80 seconds on an idle machine, and took 2.3 seconds at `09172333`.
- The item has been finished since 2026-12-26T17:10Z and cannot land.

A script cut the real file down while the same step stayed lost. These two states of one test file are what is left of it, beside a file in which the item puts `test.skip('the Dutch list', async () => { await nothing(); });` back. The base holds the second state.

```js
// the item's start
function realHelperSession(){t={driver:{execute(){}}}}test(context=>{const session=realHelperSession
	const steps={...session.steps,scan:async(_,folder,options)=>{scans.push([folder,options])}}})
```

```js
// as the item leaves it
function realHelperSession(){(script=[])(()=>{});t={driver:{execute(){}}}}(async=>{([].filter(includes()))})
test('scans one and takes no triage',context=>{const session=realHelperSession()
	const steps={...session.steps,scan:async(_,folder,options)=>{scans.push([folder,options])}}})
```

## How to fix

1. **A function of the file is what gives its name**, not a condition. What stands in it is asked for only where a condition asks for that name.
2. **That alone moves the stop.** Tried on a scratch copy. On the example above and on the real item the step then "came back" at its own line, in the test that runs on (`checklist-case-setup.test.mjs:195`), and the second renamed test stays as it is. A step inside a function that a test hands over is not sure, so the running test itself counts as code that may not run. A step that stands in the test in its place, in the same words and behind the same heads, runs as much as it did. It is no place where a lost step came back.
3. **A test in a loop over a table of its file ran before the item too.** Where the item left that table and that loop as they were, what stands in it runs as it did.

**The test that pins it** is the item itself: its three `gone:` lines must be away, by name, on the real commits. The example above goes into `run-test-went-harness.test.cjs`. Beside it stands the case that must stay red: the harness function gets an early `return`, or a condition around what it handed back.

**Does any check run on less.** Points 2 and 3 let a test through that is stopped now. What still stops a muted one is that its words, its meaning or a sign of it stand under a skip. The 24 skip shapes, and the cases of 0fg and 0fr, must answer as they do.

Read only, but for the try of point 1.
