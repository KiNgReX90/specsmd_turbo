const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

const { CONFIG, INTENT_TREE, git, killedMutate, repo, run, worktree, write } = require("./review-fixture.cjs");
const { CHECK, proposal } = require("./run-review-mutants-fixture.cjs");

// The intent review: one cold reviewer reads the whole intent against its brief before the
// gate. `run.cjs review` without --item dispatches it, then validates, records and commits
// the file it writes. A fix review whose finding names a spec or the brief is owed again once that
// file changed, though no hash holds the ledger, so its clean verdict reads the fix.

const REVIEW = ".specs-inferno/intents/alpha/review.yaml";

const SCAN = ".specs-inferno/intents/alpha/scan.yaml";

/** An intent with its work committed and, unless `scanned` is false, an empty scan collected. */
function started(options = {}) {
  const fixture = repo(options);
  const tree = worktree(fixture, INTENT_TREE);
  write(tree, "src/a.ts", "export const a = 3;\n");
  if (options.scanned !== false) write(tree, SCAN, "lines: []\n");
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "the work"]);
  return { fixture, tree };
}

function opened(options) {
  const { fixture, tree } = started(options);
  // The dispatch the reviewer answers: a record binds the tree it was dispatched on.
  run(fixture, ["review", "--tree", tree]);
  return { fixture, tree };
}

const review = (fixture, tree, args = []) => run(fixture, ["review", "--tree", tree, "--reviewer", "rev-1", ...args]);
const head = (tree) => git(tree, ["rev-parse", "HEAD"]);

test("review without --item dispatches the intent reviewer with the range, the brief and every item spec", () => {
  const { fixture, tree } = opened();
  const base = git(tree, ["merge-base", "HEAD", "main"]).slice(0, 7);
  const result = review(fixture, tree);
  assert.equal(result.code, 3, result.out + result.err);
  assert.match(result.out, /dispatch specsmd-inferno-reviewer model model-review intent alpha/);
  assert.match(result.out, new RegExp(`range ${base}[0-9a-f]*\\.\\.[0-9a-f]+`));
  assert.match(result.out, /brief \.specs-inferno\/intents\/alpha\/brief\.md/);
  assert.match(result.out, /a-one\.md/);
  assert.match(result.out, /a-two\.md/);
  assert.match(result.out, /^ {2}describe intent alpha reviewer$/m);
  assert.equal(JSON.parse(review(fixture, tree, ["--json"]).out).describe, "intent alpha reviewer");
  assert.ok(result.out.includes(`\n  write ${path.join(tree, ".specs-inferno/intents/alpha/review.yaml")}\n`), result.out);
});

test("the intent dispatch names each integrate command green on its tree, and after a fold not the one whose scope moved", () => {
  const scoped = '    - echo held\n    - echo moved\n  finalize_scopes:\n    "echo held": ["src/**"]\n    "echo moved": ["docs/**"]\n';
  const { fixture, tree } = started({ config: CONFIG.replace("    - echo integrate ran\n", scoped) });
  write(tree, "docs/gift-cards.md", "how a gift card is paid\n");
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "the guide"]);
  const integrated = run(fixture, ["integrate", "--tree", tree]);
  assert.equal(integrated.code, 0, integrated.out + integrated.err);
  const greens = (out) => [...out.matchAll(/^ {2}green (.+) (\/\S+\.log)$/gm)].map(([, command, log]) => ({ command, log }));
  const first = review(fixture, tree).out;
  assert.deepEqual(greens(first).map(({ command }) => command), ["echo held", "echo moved"], first);
  assert.equal(fs.readFileSync(greens(first)[0].log, "utf8"), "held\n");
  assert.ok(first.indexOf("\n  green ") < first.indexOf("\n  write "), first);
  assert.deepEqual(JSON.parse(review(fixture, tree, ["--json"]).out).green, greens(first));

  write(fixture.root, "docs/moved.md", "main moved\n");
  git(fixture.root, ["add", "-A"]);
  git(fixture.root, ["commit", "-qm", "main moved"]);
  const folded = run(fixture, ["review", "--fold", "--tree", tree]).out;
  assert.match(folded, /folded main into/);
  assert.deepEqual(greens(folded).map(({ command }) => command), ["echo held"], folded);
  const [, asked] = /^ {2}before you run a test: node \S+ review --green --tree (\S+) prints the green lines as they stand by then$/m.exec(folded) || [];
  assert.equal(asked, `${tree}-review-intent`, folded);
  // A commit after the dispatch is in no copy of it, so the lines stay those of the commit under review.
  write(tree, "src/a.ts", "export const a = 9;\n");
  git(tree, ["commit", "-qam", "a later commit"]);
  for (const from of [asked, tree]) assert.deepEqual(greens(run(fixture, ["review", "--green", "--tree", from]).out), greens(folded));
});

test("review --fold folds the base in before it dispatches", () => {
  const { fixture, tree } = opened();
  write(fixture.root, "docs/moved.md", "main moved\n");
  git(fixture.root, ["add", "-A"]);
  git(fixture.root, ["commit", "-qm", "main moved"]);
  const result = run(fixture, ["review", "--fold", "--tree", tree]);
  assert.equal(result.code, 3, result.out + result.err);
  assert.match(result.out, /folded main into/);
  assert.ok(fs.existsSync(path.join(tree, "docs/moved.md")));
});

test("a tree on no intent branch is refused until --intent names the intent", () => {
  const fixture = repo();
  const refused = review(fixture, fixture.root);
  assert.equal(refused.code, 2, refused.out + refused.err);
  assert.match(refused.err, /--intent/);
  assert.equal(review(fixture, fixture.root, ["--intent", "alpha"]).code, 3);
});

test("the scan is owed first on any config, and the refusal prints the scan, the spawn and the collect", () => {
  const { fixture, tree } = opened({ scanned: false });
  const result = review(fixture, tree);
  assert.equal(result.code, 3, result.out + result.err);
  assert.match(result.out, new RegExp(`run run\\.cjs scan --tree ${tree}, spawn the dispatch lines it prints in one message`));
  assert.match(result.out, new RegExp(`run run\\.cjs scan --collect --tree ${tree}, then run\\.cjs review --tree ${tree} again`));
  assert.doesNotMatch(result.out, /dispatch specsmd-inferno-reviewer/);
});

test("a clean review is validated, recorded with its tree and commit, and committed alone", () => {
  const { fixture, tree } = opened();
  const before = head(tree);
  write(tree, REVIEW, "verdict: clean\ncriteria:\n  - criterion: a is three\n    proof: test\n    where: node --test src/a.test.ts\n");
  const result = review(fixture, tree);
  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /intent review clean/);
  assert.deepEqual(git(tree, ["show", "--name-only", "--format=", "HEAD"]).split("\n"), [REVIEW]);
  const recorded = fs.readFileSync(path.join(tree, REVIEW), "utf8");
  assert.match(recorded, /^tree: [0-9a-f]{64}$/m);
  assert.match(recorded, new RegExp(`^commit: ${before}$`, "m"));
  assert.equal(git(tree, ["status", "--porcelain"]), "");
  const again = review(fixture, tree);
  assert.equal(again.code, 0, again.out + again.err);
});

test("a fix review prints every finding under the item that owns it and exits 2", () => {
  const { fixture, tree } = opened();
  write(tree, REVIEW, [
    "verdict: fix",
    "findings:",
    "  - criterion: a is three",
    "    file: src/a.ts",
    "    line: \"1\"",
    "    evidence: read it",
    "    fix: make it four",
    "    severity: major",
    "    owner: a-one",
    "  - criterion: docs say so",
    "    file: docs/b.md",
    "    line: \"1\"",
    "    evidence: read it",
    "    fix: say so",
    "    severity: minor",
    "    owner: a-two",
    "",
  ].join("\n"));
  const result = review(fixture, tree);
  assert.equal(result.code, 2, result.out + result.err);
  assert.match(result.out, /FIX a-one: a is three src\/a\.ts:1/);
  assert.match(result.out, /FIX a-two: docs say so docs\/b\.md:1/);
  assert.match(result.out, /review --item/);
});

test("a change after the review makes it owed again, read from the recorded commit", () => {
  const { fixture, tree } = opened();
  write(tree, REVIEW, "verdict: clean\n");
  assert.equal(review(fixture, tree).code, 0);
  const recorded = head(tree);
  const read = /^commit: ([0-9a-f]+)$/m.exec(fs.readFileSync(path.join(tree, REVIEW), "utf8"))[1];
  write(tree, "src/a.ts", "export const a = 4;\n");
  git(tree, ["commit", "-qam", "a fix"]);
  const result = review(fixture, tree);
  assert.equal(result.code, 3, result.out + result.err);
  assert.notEqual(read, recorded);
  assert.match(result.out, new RegExp(`range ${read.slice(0, 7)}[0-9a-f]*\\.\\.`));
});

test("review refuses to record over other uncommitted work", () => {
  const { fixture, tree } = opened();
  write(tree, REVIEW, "verdict: clean\n");
  write(tree, "src/b.ts", "export const b = 9;\n");
  const result = review(fixture, tree);
  assert.equal(result.code, 2, result.out + result.err);
  assert.match(result.err, /src\/b\.ts/);
});

test("review names a halt note it will not record over with the step that takes it out", () => {
  const { fixture, tree } = opened();
  write(tree, REVIEW, "verdict: clean\n");
  write(tree, ".specs-inferno/halt-notes/a-one.md", "half done\n");
  const result = review(fixture, tree);
  assert.equal(result.code, 2, result.out + result.err);
  assert.ok(result.err.includes(".specs-inferno/halt-notes/a-one.md is a halt note no resume has taken out: " +
    `run state-transition.cjs check --intent alpha --tree ${tree}, then this command again.`), result.err);
});

const FINDING = (owner) =>
  `findings:\n  - criterion: c\n    file: src/a.ts\n    line: "1"\n    evidence: e\n    fix: f\n    severity: blocker\n    owner: ${owner}\n`;

for (const [name, body, reason] of [
  ["an unknown key", "verdict: clean\nnotes: later\n", /unknown key notes/],
  ["a finding whose owner is no item of the intent", `verdict: fix\n${FINDING("zeta")}`, /owner zeta/],
  ["a finding without a severity", `verdict: fix\n${FINDING("a-one").replace("    severity: blocker\n", "")}`, /severity reads nothing; it must be blocker/],
  ["an external criterion without evidence", "verdict: clean\ncriteria:\n  - criterion: c\n    proof: external\n    where: by hand\n", /evidence/],
  ["evidence on a criterion a test proves", "verdict: clean\ncriteria:\n  - criterion: c\n    proof: test\n    where: t\n    evidence: x\n", /for an external proof only/],
  ["verdict clean with a finding", `verdict: clean\n${FINDING("a-one")}`, /verdict clean with 1 finding/],
  ["verdict clean with a surviving mutant", "verdict: clean\nmutants:\n  - criterion: c\n    test: t\n    caught: no\n", /caught: no/],
  ["a tree the reviewer wrote itself", "verdict: clean\ntree: abc\n", /is written when the review is recorded/],
  ["an answer to a scan line that does not exist", "verdict: clean\nscanner:\n  - id: s9\n    answer: struck\n    reason: r\n", /s9/],
]) {
  test(`review refuses ${name} and records nothing`, () => {
    const { fixture, tree } = opened();
    const before = head(tree);
    write(tree, REVIEW, body);
    const result = review(fixture, tree);
    assert.equal(result.code, 2, result.out + result.err);
    assert.match(result.err, reason);
    assert.equal(head(tree), before);
  });
}

test("review refuses a scan line nobody answered", () => {
  const { fixture, tree } = opened();
  write(tree, SCAN, "lines:\n  - id: s1\n    scanner: wiring\n    file: src/a.ts\n    line: \"1\"\n    claim: c\n    proof: p\n");
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "scan"]);
  write(tree, REVIEW, "verdict: clean\n");
  const refused = review(fixture, tree);
  assert.equal(refused.code, 2, refused.out + refused.err);
  assert.match(refused.err, /scan line s1/);
  write(tree, REVIEW, "verdict: clean\nscanner:\n  - id: s1\n    answer: struck\n    reason: the consumer exists\n");
  const answered = review(fixture, tree);
  assert.equal(answered.code, 0, answered.out + answered.err);
});

// --- mutant coverage ---------------------------------------------------------
// An item with any test path owes a caught mutant for every acceptance criterion, whatever
// language proves it. The batch mutate builds the Rust ones once, so Rust owes no less than
// JavaScript. The mutant sits in the item review, named by its text or its index, or here, where
// the reviewer proposes it as <item>:<n> and the runner runs it when it records the file.

function itemSpec(id, criteria, tests) {
  return `---\nid: ${id}\nintent: alpha\nstatus: pending\n---\n\n# Work Item: ${id}\n\n## Acceptance Criteria\n\n` +
    `${criteria.map((text) => `- [ ] ${text}`).join("\n")}\n\n## Execution Manifest\n\ncontext:\n  tests:\n` +
    `${tests.map((p) => `    - path: ${p}\n      reason: proof`).join("\n")}\nownership:\n  editable:\n    - src/a.ts\n`;
}

const mutantList = (entries) =>
  `mutants:\n${entries.map(([criterion, test]) => `  - criterion: "${criterion}"\n    test: ${test}\n    caught: yes\n`).join("")}`;

/** Proposals the runner catches: each breaks a value its test reads. */
const A_THREE = { find: "a = 3", replace: "a = 4", expect: "checks/a.expect" };
const B_TWO = { file: "src/b.ts", find: "b = 2", replace: "b = 5", expect: "checks/b.expect" };

function covered(specs, itemReviews = {}) {
  const { fixture, tree } = started();
  for (const [id, [criteria, tests]] of Object.entries(specs)) {
    write(tree, `.specs-inferno/intents/alpha/work-items/${id}.md`, itemSpec(id, criteria, tests));
  }
  for (const [id, mutants] of Object.entries(itemReviews)) {
    write(tree, `.specs-inferno/intents/alpha/reviews/${id}.yaml`, `item: ${id}\nverdict: clean\nfiles: [src/a.ts]\n${mutantList(mutants)}`);
  }
  write(tree, "checks/has.cjs", CHECK);
  write(tree, "checks/a.expect", "src/a.ts a = 3\n");
  write(tree, "checks/b.expect", "src/b.ts b = 2\n");
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "specs, item reviews and the tests the proposals run"]);
  // The tests are code, so the reviewer is dispatched on the tree that holds them.
  assert.equal(run(fixture, ["review", "--tree", tree]).code, 3);
  return { fixture, tree };
}

test("a JS-proven item owes a caught mutant for every criterion, by text or by index", () => {
  const { fixture, tree } = covered(
    { "a-one": [["a is three", "a is exported"], ["src/a.test.ts"]], "a-two": [[], ["src/b.test.ts"]] },
    { "a-one": [["a is three", "node --test src/a.test.ts"]] },
  );
  write(tree, REVIEW, "verdict: clean\n");
  const refused = review(fixture, tree);
  assert.equal(refused.code, 2, refused.out + refused.err);
  assert.match(refused.err, /a-one/);
  assert.match(refused.err, /a is exported/);
  assert.doesNotMatch(refused.err, /a is three/);
  assert.match(refused.err, /Propose one mutant for each under mutants, its criterion written <item>:<n>/);
  write(tree, REVIEW, `verdict: clean\nmutants:\n${proposal("a-one:2", A_THREE)}`);
  const recorded = review(fixture, tree);
  assert.equal(recorded.code, 0, recorded.out + recorded.err);
});

test("a Rust-only item owes a caught mutant for every criterion, like a JavaScript one", () => {
  const specs = { "a-one": [[], ["src/a.test.ts"]], "a-two": [["b runs", "b stops"], ["src/b.rs"]] };
  const { fixture, tree } = covered(specs, { "a-two": [["b stops", "cargo test b_stops"]] });
  write(tree, REVIEW, "verdict: clean\n");
  const refused = review(fixture, tree);
  assert.equal(refused.code, 2, refused.out + refused.err);
  assert.match(refused.err, /a-two owes a caught mutant or a checked pin for criteria 1 "b runs"/);
  assert.doesNotMatch(refused.err, /b stops/);
  write(tree, REVIEW, `verdict: clean\nmutants:\n${proposal("a-two:1", B_TWO)}`);
  const recorded = review(fixture, tree);
  assert.equal(recorded.code, 0, recorded.out + recorded.err);
});

test("an item proven by any other kind of test owes every criterion too", () => {
  const { fixture, tree } = covered({ "a-one": [["the script exits 0"], ["scripts/check.sh"]] });
  write(tree, REVIEW, "verdict: clean\n");
  const refused = review(fixture, tree);
  assert.equal(refused.code, 2, refused.out + refused.err);
  assert.match(refused.err, /a-one owes a caught mutant or a checked pin for criteria 1 "the script exits 0"/);
});

test("a mixed item owes every criterion, and a cargo mutant that names one covers it", () => {
  const specs = { "a-one": [["a is three", "a crosses the bridge"], ["src/a.test.ts", "src/a.rs"]], "a-two": [[], []] };
  const { fixture, tree } = covered(specs, { "a-one": [["1", "node --test src/a.test.ts"]] });
  write(tree, REVIEW, "verdict: clean\n");
  const refused = review(fixture, tree);
  assert.equal(refused.code, 2, refused.out + refused.err);
  assert.match(refused.err, /a crosses the bridge/);
  write(tree, REVIEW, `verdict: clean\nmutants:\n${proposal("a-one:2", A_THREE)}`);
  const recorded = review(fixture, tree);
  assert.equal(recorded.code, 0, recorded.out + recorded.err);
});

test("a commit landing between the dispatch and the record is not recorded as reviewed", () => {
  const { fixture, tree } = opened();
  write(tree, "src/a.ts", "export const a = 5;\n");
  git(tree, ["commit", "-qam", "landed after the dispatch"]);
  const before = head(tree);
  write(tree, REVIEW, "verdict: clean\n");
  const result = review(fixture, tree);
  assert.equal(result.code, 3, result.out + result.err);
  assert.match(result.out, /moved since the dispatch/);
  assert.equal(head(tree), before);
});

test("a review written with no dispatch on record is refused and nothing is recorded", () => {
  const { fixture, tree } = started();
  const before = head(tree);
  write(tree, REVIEW, "verdict: clean\n");
  const result = review(fixture, tree);
  assert.equal(result.code, 3, result.out + result.err);
  assert.match(result.out, /has no dispatch on record/);
  assert.equal(head(tree), before);
});

test("the record restores a mutant a killed mutate left behind, then records over the whole file", async () => {
  const { fixture, tree } = opened();
  await killedMutate(fixture, tree);
  write(tree, REVIEW, "verdict: clean\n");
  const result = review(fixture, tree);
  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /restored src\/a\.ts from an interrupted mutate/);
  assert.match(result.out, /intent review clean, recorded/);
  assert.equal(fs.readFileSync(path.join(tree, "src/a.ts"), "utf8"), "export const a = 3;\n");
  assert.equal(git(tree, ["status", "--porcelain"]), "");
});

test("in the intent review a number names a criterion only with its own item", () => {
  const { fixture, tree } = covered({ "a-one": [["a is three", "a is exported"], ["src/a.test.ts"]], "a-two": [["b"], []] });
  write(tree, REVIEW, `verdict: clean\nmutants:\n${proposal("a-two:1", B_TWO)}`);
  const other = review(fixture, tree);
  assert.equal(other.code, 2, other.out + other.err);
  assert.match(other.err, /a-one owes a caught mutant or a checked pin for criteria 1 "a is three", 2 "a is exported"/);
  write(tree, REVIEW, `verdict: clean\nmutants:\n${proposal("1", A_THREE)}`);
  const bare = review(fixture, tree);
  assert.equal(bare.code, 2, bare.out + bare.err);
  assert.match(bare.err, /criterion reads 1; name it <item>:<n>/);
});

test("an item with no test path owes no mutant", () => {
  const { fixture, tree } = covered({ "a-one": [["a is three", "a is exported"], []], "a-two": [[], []] });
  write(tree, REVIEW, "verdict: clean\n");
  const result = review(fixture, tree);
  assert.equal(result.code, 0, result.out + result.err);
});

// --- a finding on a spec or the brief ------------------------------------------------

const SPEC = ".specs-inferno/intents/alpha/work-items/a-two.md";
const on = (file, owner = "a-two") =>
  `  - criterion: c\n    file: ${file}\n    line: "1"\n    evidence: e\n    fix: f\n    severity: minor\n    owner: ${owner}\n`;
const rangeOf = (result) => /^ {2}range (\S+)/m.exec(result.out)[1];
const recordedAt = (tree) => /^commit: (\w+)/m.exec(fs.readFileSync(path.join(tree, REVIEW), "utf8"))[1];
/** The spec changed in one commit that changes no code. */
function specFixed(tree) {
  write(tree, SPEC, fs.readFileSync(path.join(tree, SPEC), "utf8").replace("# Work Item: a-two\n", "# Work Item: a-two\n\nThe fix.\n"));
  git(tree, ["commit", "-qam", "the spec line"]);
}
/** A tree whose intent review says fix with `findings`, and what its record printed. */
function fixRecorded(findings, options) {
  const { fixture, tree } = started(options);
  const range = rangeOf(run(fixture, ["review", "--tree", tree]));
  write(tree, REVIEW, `read: ${range}\nverdict: fix\nfindings:\n${findings}`);
  const recorded = review(fixture, tree);
  assert.equal(recorded.code, 2, recorded.out + recorded.err);
  return { fixture, tree, recorded, range };
}
/** The next round, recorded by a reviewer of its own. */
const second = (fixture, tree) => run(fixture, ["review", "--tree", tree, "--reviewer", "rev-2"]);

test("a fix review whose finding names a spec is owed again after the commit that fixes it, and its clean verdict is stamped there", () => {
  const { fixture, tree, recorded, range } = fixRecorded(on(SPEC), { config: CONFIG.replace("delivery:", "  finalize:\n    - echo gated\ndelivery:") });
  assert.ok(recorded.out.includes(`FIX orchestrator: c ${SPEC}:1: e. fix: f\nno builder may edit the ledger: commit the orchestrator's fixes yourself, ` +
    `in one commit that changes no code, then run.cjs review --tree ${tree} again\n`), recorded.out);
  assert.doesNotMatch(recorded.out, /review --item|dispatch-log|warm builder/);
  assert.match(run(fixture, ["gate", "--tree", tree]).out, /^intent review owed: the review says fix and its findings are not fixed$/m);
  const readAt = recordedAt(tree);
  specFixed(tree);

  const owed = run(fixture, ["review", "--tree", tree]);

  assert.equal(owed.code, 3, owed.out + owed.err);
  assert.ok(owed.out.includes(`intent review owed for alpha: ${SPEC}, which a finding names, changed since the review read it at ${readAt.slice(0, 7)}\n`), owed.out);
  const delta = rangeOf(owed);
  assert.ok(readAt.startsWith(delta.split("..")[0]), delta);
  assert.match(run(fixture, ["gate", "--tree", tree]).out, /^intent review owed: \S+a-two\.md, which a finding names, changed since/m);
  // The first round's range no longer passes for this one.
  write(tree, REVIEW, `read: ${range}\nverdict: clean\n`);
  assert.match(second(fixture, tree).err, /BAD_REVIEW.*its dispatch printed/);
  write(tree, REVIEW, `read: ${delta}\nverdict: clean\n`);
  const clean = second(fixture, tree);
  assert.equal(clean.code, 0, clean.out + clean.err);
  assert.match(git(tree, ["show", `${recordedAt(tree)}:${SPEC}`]), /^The fix\.$/m);
  const gate = run(fixture, ["gate", "--tree", tree]);
  assert.equal(gate.code, 0, gate.out + gate.err);
});

test("the brief a finding names owes the delta the same way, and a new finding of that round may sit on a spec the range left alone", () => {
  const { fixture, tree } = fixRecorded(on(".specs-inferno/intents/alpha/brief.md"));
  write(tree, ".specs-inferno/intents/alpha/brief.md", "# Intent: Alpha\n\nThe fix.\n");
  git(tree, ["commit", "-qam", "the brief"]);
  const owed = run(fixture, ["review", "--tree", tree]);
  assert.equal(owed.code, 3, owed.out + owed.err);
  write(tree, REVIEW, `read: ${rangeOf(owed)}\nverdict: fix\nfindings:\n${on(SPEC).replace("minor", "major")}`);
  const recorded = second(fixture, tree);
  assert.equal(recorded.code, 2, recorded.out + recorded.err);
  assert.match(recorded.out, /^FIX orchestrator: c \S+a-two\.md:1: /m);
});

test("a fix review whose findings name code alone reprints after a commit of a spec, and one with both kinds prints both", () => {
  const code = fixRecorded(on("src/a.ts", "a-one"));
  assert.doesNotMatch(code.recorded.out, /orchestrator/);
  specFixed(code.tree);
  const again = run(code.fixture, ["review", "--tree", code.tree]);
  assert.equal(again.code, 2, again.out + again.err);
  assert.match(again.out, /^intent review fix for the current tree /m);

  const { recorded } = fixRecorded(`${on("src/a.ts", "a-one")}${on(SPEC)}`);
  assert.match(recorded.out, /^FIX a-one: c src\/a\.ts:1: e\. fix: f\nfirst, right before /m);
  assert.match(recorded.out, /^FIX orchestrator: c \S+a-two\.md:1: e\. fix: f\nsend each item its findings as one correction .*\nno builder may edit the ledger: /m);
  assert.doesNotMatch(recorded.out, /^FIX a-two: /m);
});

test("a finding on the review file itself is not answered by the record that wrote it", () => {
  const { fixture, tree } = fixRecorded(on(REVIEW));
  const again = run(fixture, ["review", "--tree", tree]);
  assert.equal(again.code, 2, again.out + again.err);
  assert.match(again.out, /^intent review fix for the current tree /m);
});
