# Handoff: verify-item takes no answer where it cannot prove that a test runs on, so an item over a whole suite waits for a version of the flow that can read it

Row 0gg, read at this branch's `3ba08e73`, here the tip, and at main `9a4f7c39`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`. It is the item of rows 0fg, 0fr and 0ga. **The tip does not free it.**

## What is wrong

An item puts a test back that the base has under a skip. `verify-item` then asks for proof that no test of the item's files was muted by that, and says `switched off` where it has none.

1. **The question goes to every test, not to the three that are gone.** As soon as one test is gone by its title, `anyBack` in `S/run-test-went.cjs` asks each test that ran before in the files the item changed. The first that it cannot prove holds the item. An item that rewrites a suite has many of those.
2. **There is no answer to it.** A path outside is granted or put back, and a red check is repaired. Here nothing the session, a reviewer or the owner says counts, and to leave the test out would take the base's test away. The item waits until a version of the flow can read its code.
3. **A better reader does not end that.** Three versions each closed the case they were given, and the item met the next one.

## Evidence

The first host, Delta, item `rtc-the-answering-cases-are-repaired` of `real-app-tests-wait-on-one-readiness-contract-and-live-on-the-cheapest-layer`. Its recorded proof (start `c161c325c`, 45 paths) was read with the scripts of both versions on 29 December 2026, at its head of the day before, `197da9d46`, and at its head of now, `09266b979`. The tip says at both:

```
switched off: integration/checklist.test.mjs:593
  gone: integration/lib/checklist-case-setup.test.mjs: "the TC-067 folder scan test scans npm-project and imports nothing, ...": its step "scans . push ( [ folder , options ] )" came back at integration/lib/checklist-case-setup.test.mjs:195
  gone: integration/lib/checklist-case-setup.test.mjs: "TC-391 owns its English product, inventory, modern date and markets ...": its step "document . documentElement . lang = 'nl'" runs no more as it did
  gone: scripts/tester/marks-pinned.test.mjs: "a tile tone is pinned on the tag its parent hands the test id to, ...": its step "..." came back
```

- **All three are false.** The first two stand in a file that reads byte for byte as the base has it, at the tip of the base that the branch holds. The step of the first came back in its own test, in the same words. The third went in a commit whose `Item:` trailers name three other items.
- **27 tests of nine files come back,** counted with a copy of the reader that goes on after the first one. 24 of them run on under their own title. The count was stopped before the commits since the start were read, so there may be more. Were the two renamed tests proven, the third would still be held, by any one of the other 25.
- **The skipped test holds none of what was lost.** It is the base's own, with eight rows said in other words. None of the 27 steps stands in it.
- **0ga holds for a small harness only.** The harness function of `checklist-case-setup.test.mjs` changed in eight places. With none of them both renamed tests pass, and with any one of them alone both are stopped, also with the one row `let triageReads = 0;`.
- One reading of this item takes 134 and 169 seconds with the tip, 110 and 116 with `9a4f7c39`.
- The item has been finished since 2026-12-26T17:10Z and cannot land.

## How to fix

**An answer, for the one line that is held.** `verify-item --put-back '<file>: <title of the test put back>' --because '<what was compared>'`.

- **It is taken** where that line is a test the base has under the same skip, and what holds it is a test that is gone or one that came back. The line then stands in `tests_changed.guarded` of the proof, with the base's words as now, and with the answer and the tests that were told as gone.
- **It is refused** where a lost step stands under that very skip, in its own words or in what they mean, and the base's own test does not say it there. That is the mute the check is for, and no answer opens it. It is refused as well for a skip the base does not have, and where nothing is held.
- **It is told.** `verify-item` prints it with the line. The print of the item's review gives it to both readers, with each test that is gone, as a line to compare: what the old test did and nothing does any more is a finding.
- **It lasts** as long as the test put back and the tests told as gone read as they did. A later `verify-item`, `integrate` or gate takes it from the last proof of the item. When one of them changed, it is asked again.
- Without the option nothing changes: the reader, its lines and every case it holds stay as they are.

**The tests:**

- A put-back test beside a renamed one that the reader cannot prove: held without an answer, `guarded` with one, and the answer stands in the proof and in the print of the review.
- The same where the renamed test's lost step stands under the put-back skip: held with an answer too.
- An answer for a skip that the base does not have, and one where nothing is held: refused, and the refusal names which.
- A second `verify-item` after another file of the item changed keeps the answer. One after the put-back test changed asks again.

**Decided, with what was weighed against it:**

- One more round on the reader: each of the 27 is a case of its own, and the next item brings others.
- To ask only the tests that are gone: a test that keeps its title and loses a step to the skip has to stop, and the suite pins that.
- To leave out what stands behind a condition in a running test: tried, and 45 cases that the suite holds for muted pass.
- To leave out a file that reads as the base has it: that clears two of the three, and the third is still held.
- To let the reader show what it cannot prove, with no answer asked: a mute would then pass with a line that nobody had to write (row 0gb).

**Does any check run on less.** One stop can now be answered. What holds a mute then is the refusal above, the answer in the proof, and two readers who are given each gone test by name.

**What a host does until then.** Nothing: the item waits.

Read in the code and on the item's commits, not built.
