# Handoff: a test put back with new steps is still switched off on the commits that row 0fg was written for

Row 0fr, at main `09172333`, here the tip. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`. It is what row 0fg left.

## What is wrong

Row 0fg lets an item put back a test under the base's own skip once each test that is gone is accounted for. Its handoff named one item of the first host, with its commits, and the diff printed there let that item through. What was built asks more, and on those same commits it still says that the item switched the test off. The item is void, with no clean record and no landing. Three things in the check stop it, and each does so alone:

1. **A title the base had all along counts as one that a fold brought.** `runsOn` (`S/run-test-went.cjs:392`) lets a gone test run on under another title when that title is new. `stood` (`S/run-test-gone.cjs:195`) tells whether it is. For an ordinary fold it asks only whether the fold's tip has the title, and not whether the base had it before that fold. A sibling had renamed two tests, and the item gave them the base's titles back. The next fold brought neither title, and both tests count as gone since. For a landing the same line does ask it.
2. **A reworded step counts as one that came back.** Beside one gone test the check asks of every test that ran at the item's start (`anyBack`, `S/run-test-went.cjs:379`) whether a step that no running test does any more has a call in code that may not run. It compares the name of the call alone (`Muted.has`, line 116). The put-back test drives the app by the harness that the tests beside it use. So `click(this)` that became `click(that)` in a running test came back, since the put-back test says `click` as well.
3. **The files are too large to judge.** They weigh 12.6 million, and 10 million is the most that is read (`MOST`, `S/run-test-steps.cjs:56`). Beyond it no test is accounted for.

And no line says any of it. `verify-item` prints `switched off: <file>:<line>: <text>`: not which tests it holds to be gone, not what came back, and not that it stopped at the size. The host found the three with an instrumented copy of the scripts.

## Evidence

Read on 27 December 2026 in a scratch repository with the first host's commits, by the tip's scripts, with the folds and the base's tips as `verify-item` reads them. The item is `rtc-the-answering-cases-are-repaired`, its start `c161c325c`, the line `integration/checklist.test.mjs:593`.

| | The commits of row 0fg | Today |
| --- | --- | --- |
| HEAD, and the item's changed paths | `9f8726627`, 41 | `b30374b45`, 45 |
| Answer | switched off | switched off |
| Tests that are gone | 3 | the same 3 |
| Weight, of 10,000,000 | 12,602,084 | 12,602,102 |
| Answer with the size let go | switched off | switched off |
| Tests that come back then | 349 of 354 | 349 of 354 |

The three gone tests are none of them the one that is put back:

| Gone | What became of it | Stopped by |
| --- | --- | --- |
| "the TC-067 folder scan test scans npm-project and imports nothing, ..." of `integration/lib/checklist-case-setup.test.mjs` | the item gave it the base's title back in `3de6b0889`, and 9 of its 10 steps run | 1, 2 and 3 |
| "TC-391 owns its English product, ..." of that file | the same commit, now "TC070 owns its English product, ...", and 19 of its 21 steps run | 1, 2 and 3 |
| "a tile tone is pinned on the tag ..." of `scripts/tester/marks-pinned.test.mjs` | `1a9785521` took it out, and its trailers name three other items, so it is accounted for | 2 and 3 |

What makes the 349 come back: for 173 a step of their own, for 176 a function they name. Of those 173, 53 have such a step by the name `prepareChecklistCase`, 39 by `click`, 33 by `read`, 24 by `wait` and 24 by `includes`: calls of the harness and of the language. Asked of the three gone tests alone it stays the same: each comes back, by names such as `prepareChecklistCase`, `locator`, `push` and `button`.

The smallest cases, run with `off` of `S/run-test-went.test.cjs`. In each, `sells` is renamed to `sells two`, and `the Dutch list` is put back with steps of its own:

| Case | At the tip |
| --- | --- |
| The base had `sells two` all along, no fold since | let through |
| The same, and a fold brings a test `later` | switched off |
| `clicks(shop)` of the renamed test becomes `clicks(desk)`, the put-back one says `clicks(till)` | switched off |
| The same, and the put-back one has no such call | let through |
| Another test keeps its title, its `clicks(shop)` becomes `clicks(desk)`, the put-back one says `clicks(till)` | switched off |
| The same, and `sells` keeps its title too | let through |

The last two differ in the new name of `sells` alone. The step that is said to come back is another test's, and it is the same in both.

## How to fix

How much the check may let through is the flow's to judge. The host asks for no looser one, and the item waits.

1. **The titles.** `stood` takes a title as a fold's only where the fold brought it, as it does for a landing: `tallied('title', tip).has(title) && !tallied('title', held).has(title)`, without the `landing &&`. Tried on the tip: `run-test-went` and `run-test-changes-put-back` stay green, 476 of 476, the second small case is let through, and a title that a fold did bring stays none of the item's. On both states of the host the first two tests are then accounted for, and point 2 is all that stops the item once the size is let go.
2. **What came back.** Two questions belong together, since the item stays where it is when either is left as it is: of which tests it is asked, all that ran or the gone ones, and what makes two steps the same, the name of a call or more than that. One sign may tell a reworded step from one that went under the skip: the test that ran it still makes a call by that name, as often as before. In the pinned cases `a call with another value` and `a step of a test that keeps its name` it makes none any more. This was read in the code and not tried on the host's commits.
3. **The size.** With it let go the answer took 23 to 38 s on a desktop with other work on it, against 14 to 16 s up to the cap.
4. **Say why.** Behind the line come the tests that are held to be gone, each with its file and what stopped it: the step and where it stands, or the size. This lets nothing through, and it is worth having whatever is decided on the other three.

What must not change: a live test that comes back under a skip in other words is a switch-off, also in part. `one beside a new test a fold brought` stays one: the item drops a test, and a fold brings another with more than half of its steps. So does every other case of `run-test-went.test.cjs` and `run-test-changes-put-back.test.cjs`.

The tests: the second, the third and the fifth of the small cases, red at the tip. Whether the item is free is then read on its own two states, which the host does before it says so.
