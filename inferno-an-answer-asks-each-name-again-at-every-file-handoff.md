# Handoff: an answer for a test put back does not end on the first host, since each name is looked up again at every file taken as a whole

Row 0gn, read at this branch's `28fc8e01`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

## What is wrong

1. **One lookup is made anew each time.** `follow` in `S/run-test-followed.cjs:333` calls `targetsOf` with `fields: said`, every name the walk has said so far, for each name that a file takes of another. Where that other file is taken as a whole (`import * as desk`), line 250 asks `sourcesOf` for each of those names. `sourcesOf` goes through every file that hands on others (`export * from`, an index of a folder), and keeps nothing of what it found. The next file taken as a whole asks the same names again, and so does the next walk, of the next test. The line came with `f434e4bf`.
2. **The limit does not see it.** `load.weight` counts the texts that are read, and these lookups read no new text. So the read neither ends nor is refused as too large, and the caller gets no word at all.

## Evidence

The first host, item `rtc-the-answering-cases-are-repaired`, `verify-item` with its answer on the real commits, 2026-12-30.

- `28fc8e01`: no verdict after 823 seconds, ended by hand at 700 seconds of processor time and 3.6 GB. Nothing was printed. The rule measured in the handoff of row 0gi took 195 seconds on the same item, on a busier machine.
- A processor profile of that run: 94% of the time stands in that one line. The walk had said about 4,400 names.
- One walk takes about 12 seconds there. The read was at the 54th of 166 tests that run on, in the first of the steps that need such a walk.
- The weight stood at 23.4 million where the limit is 40.
- The made trees do not show it. That of `S/run-test-size-fixture.cjs` is large, but its harness is one file and nothing in it hands on another with `export *`. That of `S/run-test-kit-fixture.cjs` has such an index, but six test files, and they take the kit by its names and not as a whole.

## How to fix

1. **Look each name up once.** What gives a name of a file in a state never changes during a read, so `sourcesOf` can keep its answer by state, file and name, for all walks. Keep only what was asked from outside and never what a call inside the recursion found: that one leaves out the files in `seen`, so its answer is a part of the whole one. Asking the names that the other file gives, instead of all that was said, is as good. How is yours to choose.
2. **Whatever is counted, the read ends.** Work that reads no text counts too: a lookup that was not kept, and a step the walk places. Past the limit the answer is refused with the words that stand there now, that its files are too large to judge. A read that says nothing for a quarter of an hour is the fault here, whatever caused it.
3. **Look for the next one behind it.** Take a processor profile of an answer on the made tree of point 1 below once the line is mended, and mend what stands out there in the same way.

The first host measures a copy with a kept `sourcesOf` at this moment. What it finds is written under "What the first host found" in the pull request. **Read that again before you say that you are done.**

## The tests, each red first

1. A made tree whose harness hands on through an index of a folder, three deep, with `export * from` and `module.exports = { ...require() }`, taken as a whole by forty test files (`import * as desk`), and whose tests and helpers say some 4,000 different names. The answer ends, and the number of lookups stays within a count. Count them, since a clock tells nothing on a busy machine. The count is red on `28fc8e01`.
2. The same answer as before: on the made trees that stand here, `gone`, `may`, `rest`, `refused` and the held lines are to the letter those of `28fc8e01`.
3. Two files that hand on each other (`export *` both ways), asked for one name from either side and in either order: both find it. This is what goes wrong when the inside of the recursion is kept.
4. A read past the limit by lookups alone, with light texts, is refused as too large.

**The seven mutes of row 0gi stay the condition**, each held with an answer given: `git show aeb77360:inferno-an-answer-is-weighed-against-half-the-tree-handoff.md`.

**Does any check run on less.** No. The same names are asked and the same files answer. Only the second time is saved.

**What a host does until then.** The item waits. There is no way round it.
