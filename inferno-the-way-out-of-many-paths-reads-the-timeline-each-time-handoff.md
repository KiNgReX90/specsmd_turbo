# Handoff: the way out for many paths outside an item reads the whole timeline again for each path, and one git call is made per file

Row 0gj, read at this branch's `06d960a5`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

1. `verify-item` prints for a path outside the item how it is cleared, and asks for each path whether a grant would pass (`grantFree`, `S/run-outside.cjs:40`). `besideAt` (`S/run-peers.cjs:381`) then builds `layout` from all records and snapshots of the tree and reads each delta between two snapshots, for every path anew. Nothing in it but the last question depends on the path.
2. `takersOf` (`S/run-test-states.cjs:123`) runs one `git grep` over the tree for each file it is asked about.

## Evidence

The first host, item `rtc-the-answering-cases-are-repaired` at `43eac3886`, 29 December 2026.

- 38 paths outside the item: the ownership read takes 1,180 seconds, and 1,001 of them are the way out that is printed. The answer itself was right.
- The read of the item's tests without an answer takes 105 seconds. With one grep for all files it takes 12 to 28.

## How to fix

1. The layout and the paths of each delta are read once for one call of `outsideLines`, and each path is asked of that. `besideAt` stays as it is for its other caller (`S/run-grant.cjs:188`), which asks one path.
2. One `git grep -o` over the code files lists every text that ends as a path does, and `takersOf` reads its answer from that list. The measuring copy in the handoff of row 0gi shows it (`sayers`).

**The tests:**

- An item with 40 paths outside it, two of them not free for a grant: the lines are byte for byte those of today, and the snapshots are listed once, counted.
- A tree with 50 files that take each other in: the same files are read as the product's as before, and one grep is run.

**Does any check run on less.** No. The same questions are asked of the same records.

**What a host does until then.** It waits 17 minutes longer for that one call.

Read in the code, and measured on the item's commits. Point 2 was tried in the measuring copy only, and the flow's suites never ran on it.
