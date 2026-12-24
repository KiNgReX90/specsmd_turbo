# Handoff: a fold of the base between the intent review's dispatch and its record voids the record over any path outside the ledger, though under `review.outside` the same fold one minute after the record keeps the review current

## What is wrong

`review --tree` notes its dispatch with the head and the whole-tree hash, `proofs.scopeHash(tree)` with no scope (`S/run-intent-read.cjs:48`). The record compares that hash with the tree's (`S/run-intent-review.cjs:207`). Any other hash drops the note (`:209`) and records nothing: `the code moved since the dispatch at <head>, so <review file> reads another tree; nothing recorded` (`:213`). The whole-tree hash leaves out only the ledger (`lib.inLedger`), so a fold of any base commit outside `.specs-inferno/` moves it.

A recorded review is held to a narrower rule. Under `review.outside`, `reviewCurrent` (`S/run-intent-owed.cjs:151-156`) keeps it current while its `tree_outside` matches `outsideHashes` (`:109-125`), which leave out every path the base synced and the intent never touched. `["**"]` binds the review to the files the intent changed. So a fold that leaves those files alone keeps a recorded review current, and the same fold voids a review that was dispatched and not yet recorded, though its reviewer read the same intent files. The first host sets `review.outside: ["**"]` (`.specs-inferno/config.yaml:27-31`), whose comment says that a fold of main that touches none of the intent's files keeps the review current.

The scan's collect has the same check. `scan` notes `hash: proofs.scopeHash(tree)` (`S/run-scan.cjs:136`) and the collect refuses any other (`:199-204`): `the code moved since the scan dispatch at <head>, so the results read another tree; nothing recorded`.

The refusal's way on is a fresh dispatch of the tree as it stands. When no review was recorded before, that dispatch prints the intent's whole range again (`previous: null`). A reviewer that cannot be resumed then reads the whole intent again for a fold that changed none of its files.

## Evidence

Read on Omega (`df-stress`) on 2026-12-01, read only, from the git log of the first host's intent `the-support-period-the-user-information-and-the-print-say-only-what-holds` and its session's transcript, on the build at `a8873ebb`, which the tip holds unchanged (the five scripts named here hash the same on the tip and in the host's install, sha256 compared on Alpha).

- 15:03:12Z: `review --tree` dispatched the intent review at `1a16b5f8d`, range `c553d6f21..1a16b5f8d`. The reviewer handed its file back at 15:19:40Z.
- 15:20:00Z: the session folded `origin/main` at `f17ed612b` by hand, as `690b25515`. The fold changed 45 paths: 44 under `mockups/app-signal-arc/` and `.specs-inferno/state.yaml`. It changed no other path.
- 15:20:04Z: the record (`review --tree <tree> --reviewer a3bbb3f46c0599712 --detach`, then `review --wait`) printed `the code moved since the dispatch at 1a16b5f, so .specs-inferno/intents/<intent>/review.yaml reads another tree; nothing recorded`. A second record at 15:20:33Z printed `the code has no dispatch on record`, since the refusal had dropped the note.
- 15:20:41Z: with the file moved aside, `review --tree` printed a fresh dispatch, `range f17ed612b..690b25515`, `previous: null`.
- `git diff c553d6f21 1a16b5f8d` and `git diff f17ed612b 690b25515`, both without `.specs-inferno/state.yaml`, are byte-identical (sha256 `a02854f9f902e0d1...`, 251 files each). The reviewer had read every line of the fresh range.
- The session resumed the same reviewer (15:20:59Z to 15:21:25Z), which confirmed its verdict and wrote its `read:` line to the fresh range. The review recorded at 15:24:47Z as `127cb1f59` (`commit: 690b25515`, `mutants: 7 ran, 7 caught`), after a `BAD_REVIEW` round on its mutants that is not this row.
- Cost: 1.4 min from the refusal to the next record, and one reviewer resume. A reviewer that cannot be resumed reads the whole intent again, 16 min here (15:03:31Z to 15:19:40Z), which is an expectation.

Reproduced on Alpha at 2026-12-01T15:28:49Z on the tip `322c0492` with the flow's own fixture. Both cases of the test below pass (`SCRIPTS=<tip>/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts node --test <file>`). Under `outside: ["**"]`, a commit of `mockups/x.html` on main folded after the record leaves the review current. The same commit folded between the dispatch and the record moves the whole-tree hash, leaves `outsideHash` as it was, and the record refuses.

```js
// Row 0cd: under review.outside ["**"], a fold of a base commit that touches none of the intent's
// files keeps a recorded intent review current, and voids one dispatched but not yet recorded.
// Run: SCRIPTS=<flow>/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts node --test <this file>
const assert = require("node:assert/strict");
const test = require("node:test");
const path = require("node:path");

const S = process.env.SCRIPTS;
const { CONFIG, INTENT_TREE, git, repo, run, worktree, write } = require(path.join(S, "review-fixture.cjs"));
const owed = require(path.join(S, "run-intent-owed.cjs"));
const proofs = require(path.join(S, "run-proofs.cjs"));
const lib = require(path.join(S, "run-lib.cjs"));

const GATED = CONFIG.replace("delivery:", "  finalize:\n    - echo gated\ndelivery:");
const BOUND = GATED.replace("  model: model-review\n", '  model: model-review\n  outside: ["**"]\n');
const REVIEW = ".specs-inferno/intents/alpha/review.yaml";
const shown = (r) => r.out + r.err;
const review = (fixture, tree, args = []) => run(fixture, ["review", "--tree", tree, ...args]);
const record = (fixture, tree) => review(fixture, tree, ["--reviewer", "rev-1"]);
const hashes = (tree) => ({ whole: proofs.scopeHash(tree), outside: owed.outsideHash(tree, lib.readConfig(tree)) });

/** The intent's work committed and an empty scan collected, under review.outside ["**"]. */
function started() {
  const fixture = repo({ config: BOUND });
  const tree = worktree(fixture, INTENT_TREE);
  write(tree, "src/a.ts", "export const a = 3;\n");
  write(tree, ".specs-inferno/intents/alpha/scan.yaml", "lines: []\n");
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "the work"]);
  return { fixture, tree };
}

/** A commit on main of a file the intent never touched, folded into the intent's tree. */
function foldMockup(fixture, tree) {
  write(fixture.root, "mockups/x.html", "<p>a mockup</p>\n");
  git(fixture.root, ["add", "-A"]);
  git(fixture.root, ["commit", "-qm", "a mockup lands on main"]);
  git(tree, ["merge", "-q", "--no-edit", "main"]);
}

test("the fold after the record: the review stays current", () => {
  const { fixture, tree } = started();
  assert.equal(review(fixture, tree).code, 3);
  write(tree, REVIEW, "verdict: clean\n");
  const recorded = record(fixture, tree);
  assert.equal(recorded.code, 0, shown(recorded));
  foldMockup(fixture, tree);
  const after = review(fixture, tree);
  assert.equal(after.code, 0, shown(after));
  assert.match(after.out, /intent review clean for the current tree/);
});

test("the same fold between the dispatch and the record: nothing recorded", () => {
  const { fixture, tree } = started();
  assert.equal(review(fixture, tree).code, 3);
  const before = hashes(tree);
  assert.match(String(before.outside), /^[0-9a-f]{64}$/, "review.outside is in force");
  write(tree, REVIEW, "verdict: clean\n");
  foldMockup(fixture, tree);
  const now = hashes(tree);
  assert.notEqual(now.whole, before.whole, "the whole-tree hash the dispatch keeps moved");
  assert.equal(now.outside, before.outside, "the outside hash the review is held to did not");
  const refused = record(fixture, tree);
  assert.equal(refused.code, 3, shown(refused));
  assert.match(refused.out, /the code moved since the dispatch at [0-9a-f]{7}.*nothing recorded/);
});
```

## How to fix

1. The dispatch note keeps the outside hash beside the whole one. `noteIntentDispatch` (`S/run-intent-read.cjs:48`) writes `outside: owed.outsideHash(tree, context.config)`, which is null when `review.outside` is unset.
2. The record's check (`S/run-intent-review.cjs:207`) also takes a tree whose whole hash moved when the note's `outside` is a string equal to `owed.outsideHash(tree, config)` now. That holds when every path changed since the dispatch is one the base synced and the intent never touched, the rule `reviewCurrent` applies after a record. The record stamps `commit:` with the note's head, as today, and `tree` and `tree_outside` of the tree it records on. The review then binds what its reviewer read and stays current by the same rule. A fold that changes a file the intent changed still refuses, and with `review.outside` unset every fold does, as today.
3. The scan's note and collect (`S/run-scan.cjs:136`, `:199`) take the same pair, so a fold the intent's files never see between `scan` and its collect keeps the scan's results.

The tests:

- `run-intent-review-read.test.cjs`, under `outside: ["**"]`: the second case above records with exit 0, its file's `commit:` names the dispatch head, the `read:` line printed at the dispatch holds, and `reviewCurrent` holds after the record. A fold of a base commit that changes `src/a.ts` between the dispatch and the record still exits 3 with `moved since the dispatch`.
- `run-scan.test.cjs`, under `outside: ["**"]`: a fold of a base commit of `mockups/x.html` between `scan` and `scan --collect` records the results, and one that changes a file the intent changed still refuses.

**What still reads what the fold brought.** The paths that moved are the base's own and the intent never touched them. The same rule keeps a recorded review current over such a fold today. The record runs the mutants on the folded tree, and the gate walks that tree.

**Neighbours.** Row 0bc gives the outside hash a base of the caller's own. When both are built, the note, the record and the scan's collect take that base, or a stacked tree compares hashes over two bases. Row 0cx's intent half changes `reviewCurrent` and `reviewIntent` too.

## Until it is built

The first host folds main into an intent's tree only outside two windows: between `scan` and its `--collect`, and between `review --tree` and the record that follows it. `review --tree` folds main itself at its dispatch (`S/run-intent-review.cjs:223`), so the review needs no fold before it. A fold that lands in a window costs a fresh dispatch. The session moves the unrecorded review file aside, runs `review --tree`, and puts the file back. The same reviewer then confirms that `git diff --name-only <dispatch head> HEAD` names none of the intent's files but the ledger, writes its `read:` line to the fresh range, and the session records.
