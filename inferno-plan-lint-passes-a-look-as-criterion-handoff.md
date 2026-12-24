# Handoff: the plan lint passes an acceptance criterion that only a look at a picture can decide, so the intent review record owes it a proof that no mutant, pin or mark can give

Row 0db. Met on the first host by the Omega session of intent `the-app-says-why-too` on 2026-12-11 at its intent review record, on the build at `e16eb920` (0.1.85), whose `S/run-plan-lint.cjs`, `S/run-mutant-coverage.cjs` and planner texts the tip holds unchanged. Reproduced on Alpha on 2026-12-11 with the test below.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

## What is wrong

1. **The planner text forbids a manual check, and nothing holds it.** It says "**Never** write a question for the user, a review pause, a "your call", a "worth a look" block or a manual check" (`src/flows/inferno/agents/planner/agent.md:33`, and the same at `src/flows/inferno/commands/inferno-planner.md:33`). Its criteria paragraph says every criterion names a test file, case id or command and the value it must show, and that a criterion no mutant can turn red takes a gate mark (`agents/planner/agent.md:156`). Its fidelity line asks for "a criterion that every value matches" a design source (`:174`), and a still is the easiest such source to name.
2. **The plan lint holds a criterion to one code span.** `S/run-plan-lint.cjs:277-285` refuses a criterion with no code span, and its header says it holds it "to no more" (`:13-16`). This criterion holds two, the still's path and the command that draws it, so it passes.
3. **The cost lands at the intent's last record.** `mutantGaps` (`S/run-mutant-coverage.cjs:203-235`) owes every criterion of an item with test paths a caught mutant or a checked pin. A gate mark stands in for one only when it names a check that runs the criterion (row 0an). No mutant breaks a reader's look at a JPEG, no pin holds one, and no command the gate runs reads it. Since row 0de was built, a criterion may end in `(proof: external)` and be proven by an evidence file (`proofMark`). That is a true way for a look, and nothing at plan time names it. The record refuses clean, and the only way on is a commit of the spec alone that takes the criterion out. That move is safe only for an item's last criterion: any other renumbers those after it and credits their recorded mutants to a neighbour (row 0aj).

## Evidence

- **The session's FLOW line**, its outbox #17 on Omega (`~/dev/intent-mail/outbox.log`), 2026-12-11 about 01:45Z, defect (2) verbatim: "the planner wrote a manual check, a still read by eye, as an acceptance criterion and the plan lint let it through, though no mutant, pin or mark can prove one; I moved it to the item's Technical Notes in a spec-alone commit (578cfb60f)." Its defect (1) is row 0da.
- **The criterion.** Item `asw-a-scope-question-keeps-its-sentence-and-first-paragraph`, criterion 6 of 6 at `2b00d5d10`: "The still `mockups/app-signal-arc/stills/03-checklist-1440x900.jpg` is newer than this item's first commit and shows each Scope sentence under its name, read at 1440x900 by the reviewer against `node mockups/app-signal-arc/build.mjs`." The item review at `b115055b4` recorded mutants for criteria 1 to 5 and nothing for 6.
- **The intent reviewer's read**, under SC-7 of `review.yaml`, recorded in `e97dcd39e`: "criterion 6 of asw-a-scope-question-keeps-its-sentence-and-first-paragraph is one no mutant can reach, a reviewer's read of a JPEG still that no test reads; read here, mockups/app-signal-arc/stills/03-checklist-1440x900.jpg (committed in b115055b4, after the item's spec commit df58c77d2) shows the first Scope plate at 1440x900 with What are you putting on the EU market? under Product on the EU market, as design.html:563 draws it inside the same field-block__head; it owes a gate mark added in a commit of its spec alone." A mark there would name a command that never reads the still, which is the false proof row 0an ends.
- **The way on**, from the session's transcript on Omega: at 01:27:47Z the session read the record's two gaps, and at 01:29:41Z it committed `578cfb60f`, which moves the line from Acceptance Criteria to Technical Notes and changes the spec alone. It was the item's last criterion, so no recorded mutant moved. The record took the review once row 0da's gap was cleared.
- **How often, measured on Alpha on 2026-12-11** with the flow's own readers (`readItemSpec`, `acceptanceCriteria`, `testPaths`, `gateMark`) over the host's main at `13c3f2134`, 1,528 item specs, open and archived, with 11,599 criteria. 22 criteria name a picture in a code span. The rule of point 1 below finds 21 of them. 13 are looks like this one, such as "The press sits at the right of the State row in the accent variant, as `reference/F19-new.png` draws it". 8 give a picture's size, bytes, hash or crop check, or an entry for it, and name no test of their item, which the rule asks the planner to name. Of the 132 open specs only this one holds such a criterion.
- **Reproduced** on Alpha on 2026-12-11 at 02:05Z, against a copy of the installed `S/` at `e16eb920`, on the fixture of `S/run-criterion-marks-integrate.test.cjs`. The test passes there and pins the defect:

```js
const assert = require("node:assert/strict");
const test = require("node:test");

const { git, run, write } = require("./review-fixture.cjs");
const { INTENT_REVIEW } = require("./run-review-mutants-fixture.cjs");
const { FIRST_AND_THIRD, itemReviewed, lint, planned, shown } = require("./run-criterion-marks-fixture.cjs");

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The plan with a-one's criterion 2 as given, its item review recorded. */
function host(criterion) {
  const { fixture, tree } = planned(criterion);
  git(tree, ["commit", "--allow-empty", "-qm", "the host's integrate check"]);
  itemReviewed(fixture, tree);
  return { fixture, tree };
}

// Row 0db on e16eb920: a criterion that only a look at a picture can decide passes the plan lint on its two code spans.
test("a criterion read by eye from a still passes the plan lint, and the intent review record owes it a proof none can give", () => {
  const still = "the still `mockups/stills/plate-1440x900.jpg` shows the sentence under its name, read at 1440x900 by the reviewer against `node mockups/build.mjs`";
  const { fixture, tree } = host(still);
  const linted = lint(fixture, tree);
  assert.equal(linted.code, 0, `the plan lint takes it: ${shown(linted)}`);

  assert.equal(run(fixture, ["review", "--tree", tree]).code, 3);
  write(tree, INTENT_REVIEW, FIRST_AND_THIRD);
  const refused = run(fixture, ["review", "--tree", tree, "--reviewer", "rev-1"]);
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, new RegExp(`a-one owes a caught mutant or a checked pin for criteria 2 "${escaped(still)}"\\. Propose one mutant`));
});
```

## Hours

About 2 min of the orchestrator's wall time on Omega on 2026-12-11, 01:27:47Z to 01:29:41Z, at the intent's last record, and the part of the intent reviewer's 12.6 min read that went to the still, not timed. The session counted 15 min for this row and row 0da together. Before an item's first review records a mutant the same move costs nothing. After it, only the item's last criterion moves safely (row 0aj).

## How to fix

1. **The plan lint refuses a look.** In `S/run-plan-lint.cjs`, beside the code span check (`:277-285`), a criterion is a finding when a code span names a picture (`.jpg`, `.jpeg`, `.png`, `.gif`, `.webp`, `.avif`, `.bmp`, `.tif`, `.tiff`) and the line names no test path of the item's manifest (`testPaths`, `S/run-review-pins.cjs:27-32`), no case id, no gate mark and no proof mark (`(proof: external)` or `(proof: code)`). A case id is what the host's `cases` openers capture, and `TC-<number>` on a host with none. The finding reads: `acceptance criterion <n> names the picture <path> and no test of the item: name the test that measures what it must show, end it in (proof: external) when an evidence file will show it, or move a look only a person can judge to Technical Notes`, with the lint's `ONCE` tail for a look the merge must wait for. The header's "to no more" (`:13-16`) names this one rule.
2. **The planner text says where a look goes.** In `agents/planner/agent.md:156` its copy in `commands/inferno-planner.md` and the Codex planner's (`src/flows/inferno/codex/skills/specsmd-inferno-planner/references/procedure.md:141`), one sentence after the gate mark sentence: a look only a person can judge, a still or a screenshot read by eye, is never an acceptance criterion; the values it would check go into the render or end-to-end criterion that measures them, and the look into Technical Notes. The fidelity line (`:174`) names a criterion "that a test measures every value against it". Both planner texts stand at their word ceiling with nothing left (3165 for Claude, 2946 for Codex, `src/__tests__/unit/inferno/text-budget.test.ts`), so each new word replaces one in the same paragraph.

Tests: the test above, with its first assert turned, goes into the plan lint's tests: the lint exits 2 and prints the finding for criterion 2. Beside it, a criterion that names a `.png` and a test path of the manifest passes, and so does one that names a picture and ends in a gate mark the config holds, or in `(proof: external)`.

**Neighbours.** Row 0br adds a finding to the same loop of the plan lint. Row 0aj owns the renumbering that taking a criterion out causes.

## Which part is the flow and which the host

All of it is the flow's. The host's plans are written by the flow's planner, and the host keeps no rule of its own on criteria.

## Until it is built

A criterion only a look can decide, a still or a screenshot read by eye, moves to the item's Technical Notes in a commit of that spec alone when it is the item's last criterion. Any other is rewritten in place, in a commit of that spec alone, to the value a test of the item measures, so no criterion's number moves.
