# Handoff: the plan lint takes a lead-in line as an item criterion, and an external proof of a success criterion still counts after the code it was taken on changed

Row 0de. The form this row first asked for is built on this branch. An item criterion whose line ends in `(proof: external)` or `(proof: code)` is held by the intent review's `criteria` entry `<item>:<n>`, its check run green by the record and its evidence bound to the files `review.external` names. It stands in `97f4de5f`, `2988f0f0`, `652d7f4e`, `0eedaf09`, `ad29b136` and `915c1677`, as the first host's Fable oracle ruled on 2026-12-13. A cold Fable review passed `915c1677` on 2026-12-14. The text of that part is in history at `a7c7adca`. Two points stay open, both read and reproduced on `915c1677`.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of `915c1677`, whose `src/` the branch's tip `1eb4a145` holds.

## What is wrong

1. **The plan lint lets a lead-in in as a criterion.** `acceptanceCriteria` (`S/run-mutant-coverage.cjs:48-55`) reads every list line under the heading as a criterion, also one that ends in a colon over the lines it leads. The lint asks such a line for one code span only (`S/run-plan-lint.cjs:284`), so a lead-in that names the command of the lines under it passes. It claims nothing, so no mutant and no pin can hold it. Once an item review recorded, taking it out renumbers every recorded mutant after it (row 0aj). The lint's `ONCE` tail (`:260`) still sends a one-time measurement to the brief alone and names no mark.
2. **An external proof of a success criterion is bound to no code.** The hold reads entries named `<item>:<n>` alone (`ofItem`, `S/run-criterion-proofs.cjs:45`). An `SC-<n>` entry with `proof: external` may carry `at`, and nothing reads it. Its `where` never runs. The merge asks for its evidence path alone (`mergeOwed`, `S/run-intent-owed.cjs:253-258`). So a walk stays the proof of that criterion after the intent changed the code it walked.

## Evidence

- **The lead-in.** Criterion 10 of the host's item `mte-the-rail-chevron-is-a-cut-on-both-tiers` is ``**Pins**, `git ls-files` and `git grep` in the item's tree after the change:``. It leads criteria 11 to 14 (the first text of this row said 11 to 13), and it passed the lint. The host gives it a `(proof: code)` mark in a commit of its spec alone, and a check that joins the checks of the four lines it leads.
- **The success criteria.** The same intent's pending review holds SC-11 and SC-12 as external, on the evidence folders `tc372-alpha` and `tc392`. The fold of the intent ahead changes at least 8 inputs of the release binary that this intent changed too, `src-tauri/src/commands/mod.rs` and `src/app.css` among them. Read on Alpha on 2026-12-14 on a scratch copy of that fold, the item entries on those walks are refused by name for it, and both success criteria still count.
- **Reproduced on Alpha on 2026-12-14 at 10:01Z**, on a `git archive` copy of `915c1677`, with the two tests below on the flow's own fixtures. The lint answers `clean gift-cards: 2 open items, 2 criteria`. The record answers `intent review clean, recorded`, though the entry carries `at` and a bound file changed after it, and the merge owes nothing.

## How to fix

1. **The lint refuses a lead-in.** Beside the code span check (`S/run-plan-lint.cjs:284`), a criterion whose text ends in a colon is a finding: `acceptance criterion <n> ends in a colon and claims nothing: write it as a sentence above the list, or give it the claim of the lines it leads`. The `ONCE` tail (`:260`) adds the item's way: `, or its item criterion ends in (proof: external)`.
2. **An `SC-<n>` entry that carries `at` is held as an item's entry is.** `ofItem` (`S/run-criterion-proofs.cjs:45`) stays as it is, since `marked` (`:51-59`) reads the item and the number out of every entry it lets through and would throw on `SC-1`. A second predicate beside it takes an external entry whose criterion opens with an SC id (`criterionId`, `S/run-after-ship.cjs`) and that carries `at`. `recordProofs` (`:155-164`) takes the entries of both. Its evidence is then a file that names that commit, its `where` is a check of that file the record runs green, and a bound file changed since refuses it by name. `mergeOwed` (`S/run-intent-owed.cjs:244-262`) asks `problem` of `S/run-criterion-proofs.cjs` again for each such entry, so a later change of the intent owes the walk again. An entry without `at` reads as today, since the evidence of a success criterion may come after the record and may be a person's reading (test 10 of `S/run-criterion-proofs.test.cjs`). The reviewer text (`agents/reviewer/agent.md` and `commands/inferno-reviewer.md`, the same body) asks for `at` on an external entry whose evidence exists.

Row 0cf's hand runs stand in the `where` of such entries on the first host today, and a `where` with prose in it is no check. Build row 0cf first, or write those entries without `at` until it is built.

The tests, both red today. In `S/run-plan-lint.test.cjs`:

```js
test("a criterion that ends in a colon, a lead-in of the lines under it, is a finding", () => {
  const items = withItem("card-store", "- [ ] A card of 25 shows 25 (", "- [ ] **Balances**, `node --test` in the item's tree:\n- [ ] A card of 25 shows 25 (");
  assertOneFinding(plan({ items }), /^FINDING card-store: acceptance criterion 1 ends in a colon and claims nothing/);
});
```

In `S/run-criterion-proofs.test.cjs`, on its own helpers:

```js
test("an external proof of a success criterion is refused once a bound file changed since the commit it was taken on", () => {
  const { fixture, tree } = planned(MARKED);
  itemReviewed(fixture, tree);
  const walk = evidenceAt(tree);
  write(tree, "docs/b.md", "the intent changed this after the walk\n");
  git(tree, ["commit", "-qam", "a change after the walk"]);

  const result = intentReview(fixture, tree,
    reviewed(entry({ criterion: "SC-1", where: `grep -q PASS ${walk.rel}`, evidence: walk.rel, at: walk.at })));

  assert.equal(result.code, 2, shown(result));
  assert.match(result.err, /docs\/b\.md changed since [0-9a-f]{7}, so its evidence is of an older build/);
});
```

## Which part is the flow and which the host

Both points are the flow's. The host's part is `review.external`, which its config names with the install of `915c1677`.

## Until it is built

A planner writes no lead-in as a list line. One already recorded takes `(proof: code)` in a commit of its spec alone, and its check joins the checks of the lines it leads. After a fold or a commit that changes a file the proof binds, the intent reviewer reads the evidence of each external success criterion again and names the walk it rests on.
