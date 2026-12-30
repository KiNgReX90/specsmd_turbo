# Handoff: what a step runs is walked as a list where it is only asked a question

Row 0go, read at this branch's `28fc8e01` and measured with the diff of row 0gn. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. **Build it on top of 0gn. Nothing waits for it.**

## What is wrong

An answer for a test put back asks of each step under the skip what it runs (`far` in `saidAt`, `S/run-test-under.cjs:146-149`), and gets a list of steps, of which it makes a set of words and a set of signs (`farOf`, `S/run-test-signs.cjs:113`). The app of the first host is one knot: 33,507 steps that all run each other. Whoever enters it at another place walks all of it again, and keeps two more sets.

## Evidence

The first host, item `rtc-the-answering-cases-are-repaired`, on its real commits, 2026-12-30.

- The lists under the skip hold 4,860, 8,782 and 3,464 steps, and more come behind them.
- A walk for each step: 4.29 million steps in the first 786 walks, of which 51,095 are different.
- With the diff of 0gn, a part for each name that is said: at 9,437 steps that asked, 4,992 parts with 12.7 million steps, of which 56,721 are different. 236 parts of 10,000 steps or more hold 8.1 million of them, and those are 42 different lists.
- Memory follows the same line: 2.3 GB alive after the first list, 4.1 after the second.
- What did not get there: only what surely runs (19,438 walks of 800 steps, not done), one walk for steps that lead to the same code (4,315 ways for 4,860 steps), one walk for each name that is led to (one step of a registry leads to 5,508 of them).

## How to fix

1. **A graph that is asked, and no lists.** Nobody needs what a step runs. `mayTell`, `inPart` and the filter over `like` only ask whether it says a sign or a word, or holds a certain step.
   - For each commit, each place (a name of a file, as `stepsAt` gives it) stands in the graph once, with its steps, the places these lead to and the places they may call.
   - What a step under the skip runs stays the rule of 0gn: what surely runs from the places it leads to and may call itself.
   - A question goes backwards: from the places that say the sign, over all that lead there, once for each sign or word. What is kept is which places get there, and no set of words for a step. A step then looks whether one of its own places is among them. For `near` the same, from the steps that no running test does.
   - Each place is walked once and each question passes a place once. Both count for the limit.
2. **Where the graph is coarser than a walk, it takes in more and never less.** A step that waits for a name (its function is not named in what ran so far) counts as the others do. A name that is handed on as a whole leads to what any step of that commit says of it. This only leads to `may`: read in the code, `far` never refuses anything.
3. **The filter over `like` may not drop a whole circle** (`S/run-test-under.cjs:406`). It leaves a place out when it runs another one that is told. Of two that run each other both go. I found no case where the reader then gets nothing, since in each circle I built the last step was told by itself, but with more in the graph it comes closer. Leave a place out only for one that stays told.

## The tests, each red first

1. **A made tree with a knot, of the size of the real one:** an app of some 300 files whose 30,000 steps all reach each other, among them components that are taken whole, and a test file whose skipped test and whose base's side say some 5,000 and 9,000 steps, nearly all of which touch that app. The answer comes at the limit of 40 million, and what it weighs beside the texts stays under 5 million. Count it, no clock.
2. That tree is answered at node's own heap limit of 4 GB.
3. On the made trees that stand here, `gone`, `rest`, `refused` and the held lines are to the letter those of before. `may` has each place it had, and each one more is named in the pull request with why.
4. Three steps in a circle of which only the circle as a whole says the lost step: one of them is told.
5. The tests of 0gn that hold a lost step split over a helper stay green.

**The seven mutes of row 0gi stay the condition**, each held with an answer given.

**Does any check run on less.** No. What is held and what is refused stays the same, and `may` tells what it told.

**What a host does until then.** `--read-most` of row 0gn, and a long wait for that one item.
