# Handoff: verify-item reads a new test's machine-precondition skip as a switch-off, so the item's proof never passes, and its minor-only fix review settles only on a hand baseline or on a proof of nothing

Row 0cv. Met on the first host by a Delta session (Motion) on 2026-12-07 at 23:41Z, on the build at `e16eb920` (0.1.85), whose `S/run-test-files.cjs`, `S/run-item-proof.cjs`, `S/run-attribute.cjs` and `S/run-review.cjs` the tip holds unchanged, and reproduced on Alpha the same day with the script below.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Host paths are under `/home/ruben/.local/share/skoft-agents/Skoft_CRA/` on Alpha.

## What is wrong

1. **A guard reads as a mute.** `S/run-test-files.cjs:39` reads a node --test `skip`, `todo` or `only` option as a switch-off whenever its value is not literally `false`, `0`, `null` or `undefined`, so `{ skip: await waylandSkip('pixman') }` is one. `readDiff` reads every line the diff adds to a test file, a new test's too (`S/run-item-proof.cjs:291-301`), and verify-item fails on any entry (`:436-437`). The list's own reason is "Each one mutes a red test" (`S/run-test-files.cjs:21`). A test the base did not hold mutes nothing, and on a machine that has the precondition it runs.
2. **The red never leaves the item.** verify-item diffs from the item's first dispatch baseline (`S/run-attribute.cjs:122`), so every proof after a correction reads the same lines again and stays `passed: false`.
3. **Two readers turn the false red into a stop.** The minor-only settle refuses a proof that did not pass (`S/run-review.cjs:380`, called from `settle` at `:390-401`). The contract reviewer's text makes `passed: false` a `blocker` (`agents/reviewer/agent.md:21`). `integrate --item`, the intent review, the gate and ship read no item proof's `passed`, so a clean review or a delta round lands the item, and a minor-only review does not.
4. **A session is left one proof that fails and one that proves nothing.** `verify-item --since <the commit the fix review read>` proves the correction alone and passes while the correction stays inside the spec's `ownership.editable`. Under `--since` a granted path reads outside (`S/run-item-proof.cjs:336-341`, `:366-372`, row 0bm), so a correction on a grant fails there too. `verify-item --since HEAD` writes a proof of an empty diff with `passed: true`, and the settle takes it. `proofProblem` (`S/run-review.cjs:371-383`) asks that the proof passed, came after the fix review and is current, never that its diff holds what the correction changed. Such a proof runs no real-app prove either, since the prove walks only the journeys the proof's diff changed (`S/run-real-app-prove.cjs:56-57`).

## Evidence

- **The session's FLOW line**, Delta outbox #24, 2026-12-07 23:42:48Z, verbatim: "FLOW: verify-item fails (exit 2, proof passed false) on a new journey's machine precondition, test('TC-373 ...', { skip: await waylandSkip('pixman') }) and TC-372's waylandSkip('gl'), because run-test-files.cjs:39 counts any node --test skip option not literally false as a switch-off, new tests included; the same prove ran TC-373 green on Delta (red first on main) and skipped only TC-372 for llvmpipe, and main holds dozens of such guards (feedback.test.mjs:408, maker-locale.test.mjs:50). Fix: count a skip option on a test the base did not hold only when it is a literal true or string, or let the proof keep the guard when real_app ran the case. Workaround: I keep the guards as the spec's criterion 6 names them, send the fresh reviews with the proof as is and tell the reviewers why; review dispatch and integrate --item do not read passed, settle does."
- **The proof**, read on Delta at 23:45Z: `~/.cache/specsmd-inferno/Skoft_CRA/item-proofs/every-machine-starts-on-the-cut-and-earns-its-motion/mte-the-binary-proves-motion-is-earned-unfelt-and-lost-at-the-first-late-frame.json`. It holds `passed: false`, `finished_at` 2026-12-07T23:41:28.877Z, `since` `a3798c1f1`, `head` `10f6b5621`, `outside: []` and `commands: []`, since the item carries no finalize_check. Its `real_app` ran `DF_GATE_LANE=smoke node scripts/real-app-lane.mjs --base main --changed` with exit 0 in 1,157 s, 2 passed and 0 failed. Its `switched_off` holds the two guards and nothing else:
  - `integration/motion.test.mjs:287: test('TC-373 a machine too slow for motion never shows a moving frame', { skip: await waylandSkip('pixman') }, async (context) => {`
  - `integration/motion.test.mjs:347: test('TC-372 a machine that carries motion earns it unfelt', { skip: await waylandSkip('gl') }, async (context) => {`
- **The spec asks for both guards.** Its criterion on spec line 42 says TC-372 "on a host whose weston GL renderer does not start it skips with `waylandSkip`'s reason", and its edge case on line 54 says "TC-373 and TC-372 skip with the reason".
- **The review in flight.** At 23:51Z the item had no review on record. Its quality lens file, still being written, held two findings, both minor, on `integration/lib/picture-compare.mjs` and `scripts/tester/app-help.mjs`. Both paths are the item's through its dispatches' grants and neither is in its spec's `ownership.editable`. A minor-only record of that review lands on point 4.
- **The host's convention.** Run on Alpha at 23:59Z over main at `ac4afe834` with the installed build's `isSwitchOff` and `isTestFile`: 181 lines in 86 test files read as switch-offs, 142 of them node --test options on a test's own line, and 140 of those carry a computed value, 2 a literal. Every item that adds a guarded test in the host's own style meets point 1. A guard whose `skip:` stands on a line of its own, as `integration/feedback.test.mjs:408`, is never read, since the rule reads lines.
- **Met before.** Alpha's cache holds one more failed proof of the same kind, item `bar-the-preparation-binds-the-signed-release` of intent `a-buyer-and-reviewer-prove-the-release`, 2026-11-15T11:40Z, on `scripts/release-acceptance/prepare.test.mjs:162: if (error.code === 'EPERM') return t.skip('this system makes no symlinks for this user');`. Delta's and Omega's caches hold no other. A ship removes its intent's proofs, so this count is a floor.
- **Reproduced** on Alpha on 2026-12-07 at 23:59Z, the script taken from this file, against the installed build's `S/`, which the tip holds unchanged: both tests pass, and that is the defect. `FLOW_SCRIPTS=<S/ of the build> node --test repro.test.cjs`:

```js
// Row 0cv on the build it names: FLOW_SCRIPTS=<S/ of the build> node --test repro.test.cjs
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { git, repo, run, write } = require(path.join(process.env.FLOW_SCRIPTS, "review-fixture.cjs"));

const REVIEW = ".specs-inferno/intents/alpha/reviews/a-one.yaml";
const GUARD = "test('TC-1 a new journey', { skip: await guard('pixman') }, async () => {});";
const minor = (file) => `item: a-one\nverdict: fix\nfiles: [src/a.ts, src/a2.test.ts, src/c.ts]\nfindings:\n` +
  `  - criterion: AC1 the value reads two\n    file: ${file}\n    line: 1\n    evidence: a name reads as nothing\n` +
  `    fix: name it\n    severity: minor\n`;

/** a-one built with a new guarded test and a granted src/c.ts, its minor-only fix review recorded, the correction committed. */
function corrected(file) {
  const fixture = repo();
  const tree = fixture.root;
  const at = (...args) => run(fixture, [...args, "--tree", tree]);
  const turn = (files, grants = []) => {
    const id = JSON.parse(at("dispatch-log", "alpha", "--item", "a-one", "--tier", "cheap",
      "--agent", "specsmd-inferno-builder-cheap", "--json").out).dispatch_id;
    for (const granted of grants) assert.equal(at("grant", id, "--path", granted).code, 0);
    for (const [rel, body] of Object.entries(files)) write(tree, rel, body);
    assert.equal(at("accept-dispatch", id, "--changed-paths", JSON.stringify(Object.keys(files))).code, 0);
    git(tree, ["add", "--", ...Object.keys(files)]);
    git(tree, ["commit", "-qm", "a builder's turn"]);
  };
  turn({ "src/a.ts": "export const a = 1; // built\n", "src/c.ts": "// c\n",
    "src/a2.test.ts": `const guard = async () => false;\n${GUARD}\n` }, ["src/c.ts"]);
  const first = at("verify-item", "a-one");
  assert.equal(first.code, 2);
  assert.match(first.out, /^switched off: src\/a2\.test\.ts:2: /m);
  write(tree, REVIEW, minor(file));
  assert.equal(at("review", "--item", "a-one", "--reviewer", "rev-1").code, 2);
  const read = /^commit: ([0-9a-f]+)$/m.exec(fs.readFileSync(path.join(tree, REVIEW), "utf8"))[1];
  turn({ [file]: "// corrected\n" });
  return { at, read };
}

test("a correction inside the spec's own paths settles only on a proof from the review's commit", () => {
  const { at, read } = corrected("src/a.ts");
  assert.equal(at("verify-item", "a-one").code, 2, "the guard is in the diff from the first baseline again");
  assert.match(at("review", "--item", "a-one").out, /but its verify-item proof failed$/m);
  assert.equal(at("verify-item", "a-one", "--since", read).code, 0);
  assert.match(at("review", "--item", "a-one").out, /^review a-one settled at /m);
});

test("a correction on a granted path gets no passing proof but one of an empty diff, which settles", () => {
  const { at, read } = corrected("src/c.ts");
  const since = at("verify-item", "a-one", "--since", read);
  assert.equal(since.code, 2);
  assert.match(since.out, /^outside a-one ownership\.editable: src\/c\.ts$/m);
  const empty = at("verify-item", "a-one", "--since", "HEAD");
  assert.equal(empty.code, 0);
  assert.deepEqual(JSON.parse(fs.readFileSync(/^proof (.+)$/m.exec(empty.out)[1], "utf8")).diff.paths, []);
  assert.match(at("review", "--item", "a-one").out, /^review a-one settled at /m);
});
```

## How to fix

1. **A computed skip on a new test is a guard, not a switch-off.** In `S/run-test-files.cjs` the node --test option pattern keeps `todo` and `only` as they are and splits `skip`: a literal value (`true`, a string or template literal, a number other than 0) stays a switch-off, and any other value is a guard, which a new `isGuard(line, file)` names. In `readDiff` (`S/run-item-proof.cjs:291-301`) a guard on a test the base did not hold goes into `tests_changed.guarded` as `{ file, line, text }` and fails nothing. On a test the base held it stays a switch-off, since there it can mute that test where the proof runs. The base holds the test when the file at `from`, or at the move's source as `S/run-test-moves.cjs` pairs it, calls `it`, `test`, `describe` or `suite` with the same title literal. verify-item prints `guard: <file>:<line>: <text>`.
2. **The reviewer weighs each guard.** The item dispatch (`lensDispatch` in `S/run-review.cjs`) prints the proof's guards. `agents/reviewer/agent.md:21` says a guard that no criterion or edge case names is a finding, and a case the proof's runs skipped is unproven on that machine.
3. **The settle asks that the proof holds the correction.** `settle` hands `touched` to `proofProblem`, which refuses a proof whose `diff.paths` miss a touched path with "its verify-item proof does not hold <path>, which the correction changed". A proof from the first baseline or from the review's commit settles as today, and a `--since HEAD` proof settles nothing.

The session's second form, keeping the guard where `real_app` ran the case, is not the one to build. The run's output is the host's own, and TC-372, which Delta's llvmpipe skips as the spec allows, would still fail the item on every machine without GL.

Tests:

- `S/run-test-files.test.cjs`: `{ skip: true }`, `{ skip: 'why' }`, `{ todo: x }` and `{ only: x }` are switch-offs. `{ skip: await waylandSkip('gl') }` and `{ skip: !linux }` are guards and no switch-off.
- `S/run-item-proof.test.cjs`: a new test file whose one test carries `{ skip: await guard() }` exits 0 with that line under `tests_changed.guarded`. The same option added to a test the base held exits 2 with it under `switched_off`. `{ skip: true }` on a new test exits 2.
- `S/run-review-settle.test.cjs`: the repro's two cases with their outcomes turned. The plain verify-item after the correction exits 0 and settles, and the `--since HEAD` proof gets exit 3 from the settle with the new line.

## Until it is built

Keep each guard inline, as the spec names it. Never rewrite one into a form the rule does not read, and never take a proof with `--since HEAD`. Each review dispatch of such an item names the switched-off lines as the spec's guards and the proof's only red, so the contract reviewer does not file `passed: false` as a blocker. A minor-only fix review of such an item settles this way. After the correction commit, when the correction changed a path outside the spec's `ownership.editable`, commit the spec alone with those paths added to that list: they are the item's already through its grants. Fold no main until the settle. Then run `run.cjs verify-item <item> --since <the commit: line of the recorded review> --tree <tree>` and `run.cjs review --item <item> --tree <tree>`, which settles.
