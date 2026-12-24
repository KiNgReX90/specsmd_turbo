# Handoff: verify-item knows a switch-off by its spelling, so it fails guards and planted strings that mute nothing, passes four spellings that mute a held test, and leaves a minor-only fix review to settle on a hand baseline or on a proof of nothing

Row 0cv. Met on the first host by a Delta session (Motion) on 2026-12-07 at 23:41Z, on the build at `e16eb920` (0.1.85), whose `S/run-test-files.cjs`, `S/run-item-proof.cjs`, `S/run-attribute.cjs` and `S/run-review.cjs` the tip holds unchanged, and reproduced on Alpha the same day with the script below. Met in two more forms by three more Delta sessions from 2026-12-14 to 2026-12-22, and widened on 2026-12-23 with points 5 and 6, a count and eight more cases in the script.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Host paths are under `/home/ruben/.local/share/skoft-agents/Skoft_CRA/` on Alpha.

## What is wrong

1. **A guard reads as a mute.** `S/run-test-files.cjs:39` reads a node --test `skip`, `todo` or `only` option as a switch-off whenever its value is not literally `false`, `0`, `null` or `undefined`, so `{ skip: await waylandSkip('pixman') }` is one. `readDiff` reads every line the diff adds to a test file, a new test's too (`S/run-item-proof.cjs:291-301`), and verify-item fails on any entry (`:436-437`). The list's own reason is "Each one mutes a red test" (`S/run-test-files.cjs:21`). A test the base did not hold mutes nothing, and on a machine that has the precondition it runs.
2. **The red never leaves the item.** verify-item diffs from the item's first dispatch baseline (`S/run-attribute.cjs:122`), so every proof after a correction reads the same lines again and stays `passed: false`.
3. **Two readers turn the false red into a stop.** The minor-only settle refuses a proof that did not pass (`S/run-review.cjs:380`, called from `settle` at `:390-401`). The contract reviewer's text makes `passed: false` a `blocker` (`agents/reviewer/agent.md:21`). `integrate --item`, the intent review, the gate and ship read no item proof's `passed`, so a clean review or a delta round lands the item, and a minor-only review does not.
4. **A session is left one proof that fails and one that proves nothing.** `verify-item --since <the commit the fix review read>` proves the correction alone and passes while the correction stays inside the spec's `ownership.editable`. Under `--since` a granted path reads outside (`S/run-item-proof.cjs:336-341`, `:366-372`, row 0bm), so a correction on a grant fails there too. `verify-item --since HEAD` writes a proof of an empty diff with `passed: true`, and the settle takes it. `proofProblem` (`S/run-review.cjs:371-383`) asks that the proof passed, came after the fix review and is current, never that its diff holds what the correction changed. Such a proof runs no real-app prove either, since the prove walks only the journeys the proof's diff changed (`S/run-real-app-prove.cjs:56-57`).
5. **Three more forms that mute nothing fail the item.** Playwright's own guard, `test.skip(<condition>, '<reason>')`, matches `S/run-test-files.cjs:35`, which reads every `test.skip(` as a mute. A marker inside a string matches too, since the patterns read the raw line, and a test of a test reader plants such strings (`"test.todo('TC-001 later');"`). And a held test whose guard the base already had fails the item that edits its line, which no session has met and the script shows.
6. **Four spellings that mute a test the base held pass.** They are the conditional callee `(<condition> ? test : test.skip)('held', ...)`, `test.fixme(`, vitest's `skipIf(` and `runIf(`, and `#[ignore]` on a test in a Rust source file's own `#[cfg(test)]` module. `isTestFile` (`S/run-test-files.cjs:64`) knows a Rust test file by its path, so `readDiff` (`S/run-item-proof.cjs:284`) never reads that last one. A session can clear a red by respelling the same skip, and no line of the proof names it then.

## Evidence

- **The session's FLOW line**, Delta outbox #24, 2026-12-07 23:42:48Z, verbatim: "FLOW: verify-item fails (exit 2, proof passed false) on a new journey's machine precondition, test('TC-373 ...', { skip: await waylandSkip('pixman') }) and TC-372's waylandSkip('gl'), because run-test-files.cjs:39 counts any node --test skip option not literally false as a switch-off, new tests included; the same prove ran TC-373 green on Delta (red first on main) and skipped only TC-372 for llvmpipe, and main holds dozens of such guards (feedback.test.mjs:408, maker-locale.test.mjs:50). Fix: count a skip option on a test the base did not hold only when it is a literal true or string, or let the proof keep the guard when real_app ran the case. Workaround: I keep the guards as the spec's criterion 6 names them, send the fresh reviews with the proof as is and tell the reviewers why; review dispatch and integrate --item do not read passed, settle does."
- **The proof**, read on Delta at 23:45Z: `~/.cache/specsmd-inferno/Skoft_CRA/item-proofs/every-machine-starts-on-the-cut-and-earns-its-motion/mte-the-binary-proves-motion-is-earned-unfelt-and-lost-at-the-first-late-frame.json`. It holds `passed: false`, `finished_at` 2026-12-07T23:41:28.877Z, `since` `a3798c1f1`, `head` `10f6b5621`, `outside: []` and `commands: []`, since the item carries no finalize_check. Its `real_app` ran `DF_GATE_LANE=smoke node scripts/real-app-lane.mjs --base main --changed` with exit 0 in 1,157 s, 2 passed and 0 failed. Its `switched_off` holds the two guards and nothing else:
  - `integration/motion.test.mjs:287: test('TC-373 a machine too slow for motion never shows a moving frame', { skip: await waylandSkip('pixman') }, async (context) => {`
  - `integration/motion.test.mjs:347: test('TC-372 a machine that carries motion earns it unfelt', { skip: await waylandSkip('gl') }, async (context) => {`
- **The spec asks for both guards.** Its criterion on spec line 42 says TC-372 "on a host whose weston GL renderer does not start it skips with `waylandSkip`'s reason", and its edge case on line 54 says "TC-373 and TC-372 skip with the reason".
- **The review in flight.** At 23:51Z the item had no review on record. Its quality lens file, still being written, held two findings, both minor, on `integration/lib/picture-compare.mjs` and `scripts/tester/app-help.mjs`. Both paths are the item's through its dispatches' grants and neither is in its spec's `ownership.editable`. A minor-only record of that review lands on point 4.
- **The host's convention.** Run on Alpha at 23:59Z over main at `ac4afe834` with the installed build's `isSwitchOff` and `isTestFile`: 181 lines in 86 test files read as switch-offs, 142 of them node --test options on a test's own line, and 140 of those carry a computed value, 2 a literal. Every item that adds a guarded test in the host's own style meets point 1. A guard whose `skip:` stands on a line of its own, as `integration/feedback.test.mjs:408`, is never read, since the rule reads lines.
- **Met before.** Alpha's cache holds one more failed proof of the same kind, item `bar-the-preparation-binds-the-signed-release` of intent `a-buyer-and-reviewer-prove-the-release`, 2026-11-15T11:40Z, on `scripts/release-acceptance/prepare.test.mjs:162: if (error.code === 'EPERM') return t.skip('this system makes no symlinks for this user');`. Delta's and Omega's caches hold no other. A ship removes its intent's proofs, so this count is a floor.
- **Counted on 2026-12-23** over the run logs and the transcripts of Delta, Alpha and Beta since 2026-12-02. Omega was off and is not in the count. 37 verify-item runs printed a `switched off:` line: 35 of Delta's 316 logged runs, one of Alpha's 67 and one unlogged run on Delta. In 21 of them it was the only red.

  | Form | Runs | Where | What it was |
  | --- | --- | --- | --- |
  | node --test's `skip` with a computed value | 24 | Delta, Motion, 12-07 to 12-11 | the spec's guards |
  | A marker in a string | 9 | Delta, readiness, 12-17 to 12-22 | eight planted strings in five test files |
  | Playwright's `test.skip(<condition>, '<reason>')` | 2 | Delta, presses on 12-14 and first start on 12-15 | a recorder's two guards, and a case in a language not shipped yet |
  | `#[ignore]` on a new test | 2 | Alpha on 12-02, Delta on 12-23 | two one-time captures and a one-off PDF writer |

- **What the false reds cost: 1.5 h of wall time on Delta**, three proofs run again for a line that mutes nothing. The logs are in `~/dev/intent-mail/sessions/{first-start,readiness}/runs/` there.
  - `fsa-verify-4b` of item `fsa-welcome-shows-the-still-mark-beside-its-four-tasks` ended red at 2026-12-15 08:31:13Z after 2,175 s, its real-app prove green, on `e2e/walkthrough-look.spec.ts:114: test.skip(!isLocale('nl'), ...)` alone. The session ran the detector over two spellings and had its builder take `(DUTCH ? test : test.skip)(`, which it does not read. `fsa-verify-4c` walked the prove again and passed at 09:32:59Z, 61 min 46 s later. The case is skipped as it was before.
  - `s2-verify13` ended red at 2026-12-21 13:37:39Z after 2,765 s, its prove green over 41 journeys, on a string at `scripts/tester/case-leaves.test.mjs:252` alone. `3ec957e9b` moved that string to a fixture file and changed nothing else. `s2-verify14` walked the 41 again and passed at 14:07:58Z, 30 min 19 s later.
  - `claim-verify` ended red at 2026-12-22 22:12:20Z on a string at `scripts/integration-parser.test.mjs:40` alone, and passed 53 s later.
- **A first review sent back on it.** On Delta on 2026-12-23 at 20:49:22Z (`4e6f86340`) the contract review of `rtc-a-switched-off-test-owes-its-red-when-dutch-ships` filed a `blocker` whose only cause is `switched_off`, three planted strings in `integration/lib/dutch-ships.test.mjs` (184, 191 and 206). Its evidence says that no test there is switched off and that nothing lies outside the ownership. Two minor findings stood beside it, which alone would have settled.
- **What passes unseen**, on main at `8b8870268`: 29 lines in 11 e2e specs carry the conditional callee. 247 of the 798 Rust files that hold tests are no test file by their path, with 1,572 of the 6,930 tests. No commit on main since 2026-12-02 put an `#[ignore]` in one of those, so no such mute is known.
- **Both `#[ignore]` runs were refused rightly.** Each item had run its capture once and committed it with the record it wrote. It dropped the capture in its next commit (`af4ba3485`, `68149d65e`) and passed 8 min and 85 s after the red. The comment on the test that reads the record names the tree the record was captured on.
- **Reproduced** on Alpha on 2026-12-07 at 23:59Z, the script taken from this file, against the installed build's `S/`, which the tip holds unchanged: both tests pass, and that is the defect. The eight cases after them ran on Alpha on 2026-12-23, at 12:27Z against the installed build and at 12:29Z against the tip `5de8a741`. All eight pass. The one that says so is right, and in the other seven that is the defect. `FLOW_SCRIPTS=<S/ of the build> node --test repro.test.cjs`:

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

// Points 5 and 6: one form each, a-one's own turn.
/** What verify-item answers when a-one turns `file` from `held` (null: a new file) into `now`. */
function verdict(file, held, now) {
  const fixture = repo();
  const tree = fixture.root;
  const at = (...args) => run(fixture, [...args, "--tree", tree]);
  if (held !== null) {
    write(tree, file, held);
    git(tree, ["add", "--", file]);
    git(tree, ["commit", "-qm", "the base holds the test"]);
  }
  const id = JSON.parse(at("dispatch-log", "alpha", "--item", "a-one", "--tier", "cheap",
    "--agent", "specsmd-inferno-builder-cheap", "--json").out).dispatch_id;
  assert.equal(at("grant", id, "--path", file).code, 0);
  write(tree, "src/a.ts", "export const a = 1; // built\n");
  write(tree, file, now);
  assert.equal(at("accept-dispatch", id, "--changed-paths", JSON.stringify(["src/a.ts", file])).code, 0);
  git(tree, ["add", "--", "src/a.ts", file]);
  git(tree, ["commit", "-qm", "a builder's turn"]);
  const done = at("verify-item", "a-one");
  return { code: done.code, off: (done.out.match(/^switched off: .*$/gm) || []).length, out: done.out };
}
const refused = (seen) => assert.deepEqual([seen.code, seen.off], [2, 1], seen.out);
const passes = (seen) => assert.deepEqual([seen.code, seen.off], [0, 0], seen.out);

const NEW = (line) => `test('in Dutch', async () => {\n  ${line}\n});\n`;
const HELD = "test('held', async () => {});\n";
const RUST = (mark) => `pub fn one() -> u8 { 1 }\n#[cfg(test)]\nmod tests {\n    #[test]\n${mark}    fn held() { assert_eq!(super::one(), 2); }\n}\n`;

test("refused though it mutes nothing: Playwright's guard on a new test", () =>
  refused(verdict("e2e/a.spec.ts", null, NEW("test.skip(!isLocale('nl'), 'Dutch is switched off');"))));
test("refused though it mutes nothing: a marker in a fixture's string", () =>
  refused(verdict("scripts/a.test.mjs", HELD, `${HELD}const planted = "test.todo('TC-001 later');";\n`)));
test("passes though it mutes a held test: the skip as a conditional callee", () =>
  passes(verdict("e2e/a.spec.ts", HELD, "(false ? test : test.skip)('held', async () => {});\n")));
test("passes though it mutes a held test: test.fixme", () =>
  passes(verdict("e2e/a.spec.ts", HELD, "test.fixme('held', async () => {});\n")));
test("passes though it mutes a held test: #[ignore] in a Rust file's own test module", () =>
  passes(verdict("src/one.rs", RUST(""), RUST("    #[ignore]\n"))));
test("refused, and right: #[ignore] on a new test in a Rust test file", () =>
  refused(verdict("src/one_tests.rs", null, "#[test]\n#[ignore = \"captures the record once\"]\nfn capture() {}\n")));
test("passes though it mutes a held test: vitest's skipIf", () =>
  passes(verdict("src/b.test.ts", HELD, "test.skipIf(true)('held', async () => {});\n")));
test("refused though the base held the test with this very guard: an edit of its line", () => {
  const guarded = (body) => `test('held', { skip: await guard('pixman') }, async () => {${body}});\n`;
  refused(verdict("scripts/b.test.mjs", guarded(""), guarded(" // edited\n")));
});
```

## How to fix

1. **A computed skip on a new test is a guard, not a switch-off, however it is spelled.** A new `isGuard(line, file)` in `S/run-test-files.cjs` names the forms on the left. Those on the right stay switch-offs.

   | Guard | Still a switch-off |
   | --- | --- |
   | `test('x', { skip: <expression> }, ...)` | `skip` with `true`, a string, a template literal or a number other than 0, and `todo` and `only` as today |
   | `test.skip(<condition>)` and `test.skip(<condition>, <reason>)`, and `test.fixme` the same | `test.skip('x', ...)`, `test.skip(name, async () => {`, `test.skip(name, body)`, `test.skip()`, `test.skip(true, ...)` |
   | `(<condition> ? test : test.skip)(` and its turned form | none |
   | `it.skipIf(<condition>)(` and `it.runIf(<condition>)(` | none |
   | `if (<condition>) t.skip(...)` on one line | `t.skip(...)` with no `if` on its line, and `if (true) t.skip(...)` |

   In the second row the call ends on its line and holds no function and no object, and it has one argument, or a string as its second, or a `!`, a comparison, `&&` or `||` in its first. In `readDiff` (`S/run-item-proof.cjs:282-305`) a guard on a test the base did not hold goes into `tests_changed.guarded` as `{ file, line, text }` and fails nothing. On a test the base held it stays a switch-off, since there it can mute that test where the proof runs, unless the base held that test with the same guard. The base holds the test when the file at `from`, or at the move's source as `S/run-test-moves.cjs` pairs it, calls `it`, `test`, `describe` or `suite` with the same title literal. A guard inside a test's body belongs to the nearest `it(` or `test(` above it. One outside any test covers the whole file, so it is a guard only in a file the base did not hold. verify-item prints `guard: <file>:<line>: <text>`.
2. **The reviewer weighs each guard.** The item dispatch (`lensDispatch` in `S/run-review.cjs`) prints the proof's guards. `agents/reviewer/agent.md:21` and its copy `src/flows/inferno/commands/inferno-reviewer.md:23` say a guard that no criterion or edge case names is a finding, and a case the proof's runs skipped is unproven on that machine.
3. **The settle asks that the proof holds the correction.** `settle` hands `touched` to `proofProblem`, which refuses a proof whose `diff.paths` miss a touched path with "its verify-item proof does not hold <path>, which the correction changed". A proof from the first baseline or from the review's commit settles as today, and a `--since HEAD` proof settles nothing.
4. **A marker in a string is none.** Before the patterns read a line, what its string and template literals hold is blanked and their quotes stay. A line whose quotes do not balance is read as it stands, as today.
5. **A held test cannot be muted unseen.** `fixme` is read wherever `skip` is. `readDiff` reads every `.rs` file of the item for `#[ignore]`, a test file by its path or not, since that attribute stands only on a test. `modified` and `deleted` keep `isTestFile`.
6. **`#[ignore]` on a new test stays refused, as does every literal skip.** A new test that nobody runs proves no criterion. Do not build an exception with this row: two captures in three weeks, both rightly dropped, do not pay for one. Should a host ever have to keep such a test, the form that leaves the rule whole is one its item's spec names, by file, test and reason, in the manifest. verify-item then passes that one line and lists it with its reason under `tests_changed.named_off`, and the item dispatch prints it for the contract reviewer.

Points 1 and 4 were tried as a throwaway reading of lines, `inferno-manager/switch-off-forms-20261223/proto.cjs`, over every line of the count above and over main's JS and TS test files at `8b8870268`. Each guard and each planted string of the count reads as one. Of main's 273 lines the rule refuses today, 193 are guards, 71 are strings, 69 of them in the flow's own tests, and 9 stay refused. The 29 lines of the conditional callee read as guards, and no other line that passes today turns red.

The session's second form, keeping the guard where `real_app` ran the case, is not the one to build. The run's output is the host's own, and TC-372, which Delta's llvmpipe skips as the spec allows, would still fail the item on every machine without GL.

**Order and neighbours.** Points 3 and 6 stand on their own. Points 1, 2, 4 and 5 change one reader and go in together.

- Row 0cz keeps its prove running on a switched-off line until this row is built. With this row a line under `switched_off` mutes something, so its stop can take that case then.
- Row 0bm's `--since` half makes a granted path the item's own there. Point 3 refuses a proof whose diff misses the correction, so neither lets the other's hole back.
- Row 0di settles a fix from the same `settle`. Both change the call of `proofProblem`.

**What still catches a real mute.** A guard on a test the base held stays a switch-off. A guard on a new test fails nothing at verify-item, is printed there, and is weighed by the contract reviewer (point 2), who treats a case the proof skipped as unproven.

Tests:

- `S/run-test-files.test.cjs`: every form of point 1's table on its own side. `const planted = "test.todo('x');";` is neither, and `s.replace(/'/g, ''); test.skip('x', f);`, whose quotes do not balance, stays a switch-off.
- `S/run-item-proof.test.cjs`: a new test file whose one test carries `{ skip: await guard() }` exits 0 with that line under `tests_changed.guarded`. The same option added to a test the base held exits 2 with it under `switched_off`. `{ skip: true }` on a new test exits 2.
- `S/run-item-proof.test.cjs`, the script's eight cases: Playwright's guard on a new test exits 0 with the line under `guarded`. The planted string and the edited line of a held guarded test exit 0 with nothing listed. The conditional callee, `test.fixme`, `test.skipIf` and the `#[ignore]` in a Rust file's own test module exit 2 on the held test. `#[ignore]` on a new test in a Rust test file exits 2, as today.
- `S/run-review-settle.test.cjs`: the script's first two cases with their outcomes turned. The plain verify-item after the correction exits 0 and settles, and the `--since HEAD` proof gets exit 3 from the settle with the new line.

## Until it is built

Keep each guard as the spec names it, and put a planted marker in a fixture file that is no test file from the start. When such a line is the proof's only red, never respell or move it to clear the red, since that walks the whole prove again, and never take a proof with `--since HEAD`. Commit a one-time `#[ignore]` capture with the record it wrote, and drop it in the next commit, before `verify-item` runs. Each review dispatch of such an item names the switched-off lines as the spec's guards or as planted strings and the proof's only red, so the contract reviewer does not file `passed: false` as a blocker. A minor-only fix review of such an item settles this way. After the correction commit, when the correction changed a path outside the spec's `ownership.editable`, commit the spec alone with those paths added to that list: they are the item's already through its grants. Fold no main until the settle. Then run `run.cjs verify-item <item> --since <the commit: line of the recorded review> --tree <tree>` and `run.cjs review --item <item> --tree <tree>`, which settles.
