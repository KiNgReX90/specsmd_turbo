const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

const { CONFIG, git, nextReviewer, run, write } = require("./review-fixture.cjs");
const { INTENT_REVIEW, proposal } = require("./run-review-mutants-fixture.cjs");
const { FIRST_AND_THIRD, MARKED, SPEC, UNMARKED, aOne, intentReview, itemReviewed, planned, shown } = require("./run-criterion-marks-fixture.cjs");
const lib = require("./run-lib.cjs");
const { gapRefusal, itemProofs } = require("./run-mutant-coverage.cjs");
const { mergeOwed } = require("./run-intent-owed.cjs");
const { bound, held, walkProblem } = require("./run-criterion-proofs.cjs");
const { deferFinding } = require("./state-transition.cjs");
const { parseYaml } = require("./run-yaml.cjs");
const { dump } = require("./run-mutant-runs.cjs");
const { tempDir } = require("./test-temp.cjs");
const { writeFile } = require("./test-write.cjs");

// An item criterion that only a walk no lane runs can prove ends in `(proof: external)`, and one
// that only a fact of the tree no mutant can turn red shows ends in `(proof: code)`. The intent
// review then names it `<item>:<n>` under `criteria` with that proof and a `where` the record runs
// green; an external one also names its evidence file under the intent's evidence folder and `at`,
// the commit it was taken on, and no file the host says it binds may have changed since. Every
// record holds every such entry, whatever its verdict and whether or not the criterion's mark counts.

const EXTERNAL = "the size cap holds on every file (proof: external)";
const CODE = "the size cap holds on every file (proof: code)";
const FOLDER = ".specs-inferno/intents/alpha/evidence";
const ITEMS = ["a-one", "a-two"];
const OWES = "a-one owes a caught mutant or a checked pin for criteria 2";
const EXTERNAL_CLAUSE = "(its line ends in (proof: external): record a-one:2 under criteria with proof: external, evidence, " +
  "a file under the intent's evidence folder, at, the commit it was taken on, and where, a check of that file the record runs green)";
const CLAUSE = ", or for a criterion whose line ends in (proof: external) or (proof: code) write the entry its line names under criteria";

/** The walk's evidence, taken on HEAD and committed under the intent's evidence folder alone. */
function evidenceAt(tree, text = "walk PASS\n") {
  const at = git(tree, ["rev-parse", "HEAD"]);
  const rel = `${FOLDER}/walk-${at.slice(0, 7)}.log`;
  write(tree, rel, text);
  git(tree, ["add", "--", rel]);
  git(tree, ["commit", "-qm", "the walk", "--", rel]);
  return { at, rel };
}

/** One entry under criteria, as the reviewer writes it. */
function entry({ criterion = "a-one:2", proof = "external", where, evidence, at }) {
  return `  - criterion: ${criterion}\n    proof: ${proof}\n    where: ${where}\n` +
    `${evidence ? `    evidence: ${evidence}\n` : ""}${at ? `    at: ${at}\n` : ""}`;
}

const external = ({ rel, at }, where = `grep -q PASS ${rel}`) => entry({ where, evidence: rel, at });
const reviewed = (...entries) => `${FIRST_AND_THIRD}criteria:\n${entries.join("")}`;
const record = (fixture, tree) => run(fixture, ["review", "--tree", tree, "--reviewer", nextReviewer(tree)]);
const withExternal = (scope, except) => CONFIG.replace("review:\n", `review:\n  external:\n    scope: ${JSON.stringify(scope)}\n` +
  `${except ? `    except: ${JSON.stringify(except)}\n` : ""}`);

/** The problem of a-one:2's entry, held to the tree under `config` with no check run. */
function problemOf(tree, config, one) {
  const found = held(tree, "alpha", config, itemProofs(tree, "alpha", ITEMS, config), [one]);
  assert.equal(found.length, 1, "the entry is held");
  return found[0].problem;
}

/** The intent worktree with a-one's criterion 2 marked external, its item reviewed and the walk's evidence committed. */
function walked(second = EXTERNAL) {
  const { fixture, tree } = planned(second);
  itemReviewed(fixture, tree);
  return { fixture, tree, ...evidenceAt(tree) };
}

test("1. an external proof of a planned mark, its evidence committed in the intent's evidence folder, records clean", () => {
  const { fixture, tree, rel, at } = walked();

  const result = intentReview(fixture, tree, reviewed(external({ rel, at })));

  assert.equal(result.code, 0, shown(result));
  assert.match(result.out, /intent review clean, recorded/);
});

test("2. the same mark with no entry is refused, and the owed line names the entry to write", () => {
  const { fixture, tree } = walked();

  const result = intentReview(fixture, tree);

  assert.equal(result.code, 2, shown(result));
  assert.ok(result.err.includes(`${OWES} "${EXTERNAL}" ${EXTERNAL_CLAUSE}. Propose one mutant`), shown(result));
});

test("3. an entry on a criterion with no mark owes it as before: a reviewer cannot grant itself the form", () => {
  const { fixture, tree, rel, at } = walked(UNMARKED);

  const result = intentReview(fixture, tree, reviewed(external({ rel, at })));

  assert.equal(result.code, 2, shown(result));
  assert.ok(result.err.includes(`${OWES} "${UNMARKED}". Propose one mutant`), shown(result));
});

test("4. a mark added after the first review beside other work is late; in a commit of its spec alone it counts", () => {
  const late = planned(UNMARKED);
  itemReviewed(late.fixture, late.tree);
  write(late.tree, SPEC, aOne(EXTERNAL));
  write(late.tree, "docs/b.md", "the notes moved too\n");
  git(late.tree, ["commit", "-qam", "a mark beside other work"]);
  const lateWalk = evidenceAt(late.tree);

  const refused = intentReview(late.fixture, late.tree, reviewed(external(lateWalk)));

  assert.equal(refused.code, 2, shown(refused));
  assert.ok(refused.err.includes(`${OWES} "${EXTERNAL}" (its proof mark came after the item's first review, outside a commit of its intent's specs alone).`),
    shown(refused));

  const alone = planned(UNMARKED);
  itemReviewed(alone.fixture, alone.tree);
  write(alone.tree, SPEC, aOne(EXTERNAL));
  git(alone.tree, ["commit", "-qm", "criterion 2 is proven by a walk", "--", SPEC]);
  const walk = evidenceAt(alone.tree);

  const counted = intentReview(alone.fixture, alone.tree, reviewed(external(walk)));
  assert.equal(counted.code, 0, shown(counted));
});

test("5. a file in scope changed after at refuses the entry by name; under except, outside scope or in the ledger it counts", () => {
  const { fixture, tree, rel, at } = walked();
  const one = { criterion: "a-one:2", proof: "external", where: `grep -q PASS ${rel}`, evidence: rel, at };
  write(tree, ".specs-inferno/intents/alpha/notes.md", "a note\n");
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "a note in the ledger alone"]);
  assert.equal(problemOf(tree, lib.readConfig(tree), one), null, "a commit of the ledger alone after at counts");

  write(tree, "src/b.ts", "export const b = 3;\n");
  git(tree, ["commit", "-qam", "b moves"]);
  const refused = intentReview(fixture, tree, reviewed(external({ rel, at })));

  assert.equal(refused.code, 2, shown(refused));
  assert.ok(refused.err.includes(`${OWES} "${EXTERNAL}" (src/b.ts changed since ${at.slice(0, 7)}, so its evidence is of an older build: ` +
    "take it again on the tree as it is)."), shown(refused));
  assert.equal(git(tree, ["status", "--porcelain", "--", INTENT_REVIEW]), `?? ${INTENT_REVIEW}`, "nothing is recorded");
  const moved = `src/b.ts changed since ${at.slice(0, 7)}, so its evidence is of an older build: take it again on the tree as it is`;
  assert.equal(problemOf(tree, { review: { external: { scope: ["src/**"] } } }, one), moved, "a set scope binds its file");
  assert.equal(problemOf(tree, { review: { external: { scope: ["src/**"], except: ["src/a.ts"] } } }, one), moved, "except lets only its own file through");
  assert.equal(problemOf(tree, { review: { external: { scope: ["docs/**"] } } }, one), null, "outside scope it counts");

  write(tree, ".specs-inferno/config.yaml", withExternal(["src/**"], ["src/b.ts"]));
  git(tree, ["commit", "-qm", "the binary's inputs", "--", ".specs-inferno/config.yaml"]);
  const counted = record(fixture, tree);
  assert.equal(counted.code, 0, shown(counted));
});

test("5b. an uncommitted edit and an untracked file in scope refuse the entry as a commit does", () => {
  const { tree, rel, at } = walked();
  const one = { criterion: "a-one:2", proof: "external", where: `grep -q PASS ${rel}`, evidence: rel, at };
  const config = { review: { external: { scope: ["src/**"] } } };
  const outside = { review: { ...config.review, outside: ["**"] }, delivery: { base_branch: "main" } };
  const older = (file) => `${file} changed since ${at.slice(0, 7)}, so its evidence is of an older build: take it again on the tree as it is`;
  assert.equal(problemOf(tree, config, one), null);

  write(tree, "src/b.ts", "export const b = 3;\n");
  assert.equal(problemOf(tree, config, one), older("src/b.ts"));
  assert.equal(problemOf(tree, outside, one), older("src/b.ts"), "under review.outside a dirty file is the intent's own");

  git(tree, ["checkout", "--", "src/b.ts"]);
  write(tree, "src/c.ts", "export const c = 1;\n");
  assert.equal(problemOf(tree, config, one), older("src/c.ts"));
  assert.equal(problemOf(tree, outside, one), older("src/c.ts"), "under review.outside an untracked file is the intent's own");
});

test("6. under review.outside a base-side change the intent never touched counts; the intent's own change refuses", () => {
  const outside = (text) => CONFIG.replace("review:\n", `review:\n  outside: ["**"]\n`) + text;
  const based = (fixture) => {
    write(fixture.root, ".specs-inferno/config.yaml", outside(""));
    git(fixture.root, ["commit", "-qam", "review.outside"]);
  };

  const base = planned(EXTERNAL);
  based(base.fixture);
  git(base.tree, ["merge", "-q", "--no-edit", "main"]);
  itemReviewed(base.fixture, base.tree);
  const walk = evidenceAt(base.tree);
  write(base.fixture.root, "src/b.ts", "export const b = 3;\n");
  git(base.fixture.root, ["commit", "-qam", "the base moves b"]);
  git(base.tree, ["merge", "-q", "--no-edit", "main"]);

  const counted = intentReview(base.fixture, base.tree, reviewed(external(walk)));
  assert.equal(counted.code, 0, shown(counted));

  const own = planned(EXTERNAL);
  based(own.fixture);
  git(own.tree, ["merge", "-q", "--no-edit", "main"]);
  itemReviewed(own.fixture, own.tree);
  const ownWalk = evidenceAt(own.tree);
  write(own.tree, "src/b.ts", "export const b = 3;\n");
  git(own.tree, ["commit", "-qam", "the intent moves b"]);

  const refused = intentReview(own.fixture, own.tree, reviewed(external(ownWalk)));
  assert.equal(refused.code, 2, shown(refused));
  assert.ok(refused.err.includes(`(src/b.ts changed since ${ownWalk.at.slice(0, 7)}, so its evidence is of an older build`), shown(refused));
});

test("7. each static problem of an external entry, verbatim", () => {
  const { tree, rel, at } = walked();
  const config = lib.readConfig(tree);
  const sha7 = at.slice(0, 7);
  const base = { criterion: "a-one:2", proof: "external", where: `grep -q PASS ${rel}`, evidence: rel, at };
  const other = `${FOLDER}/walk-other.log`;
  write(tree, other, "walk PASS on another build\n");
  git(tree, ["add", "--", other]);
  git(tree, ["commit", "-qm", "another walk", "--", other]);

  assert.equal(problemOf(tree, config, base), null);
  assert.equal(problemOf(tree, config, { ...base, evidence: "docs/b.md", where: "grep -q docs docs/b.md" }),
    "its evidence docs/b.md is no file under the intent's evidence folder");
  assert.equal(problemOf(tree, config, { ...base, evidence: `${FOLDER}/gone-${sha7}.log` }),
    `its evidence ${FOLDER}/gone-${sha7}.log is no file under the intent's evidence folder`);
  assert.equal(problemOf(tree, config, { ...base, at: undefined }), "it names no commit under at, the commit its evidence was taken on");
  assert.equal(problemOf(tree, config, { ...base, at: "deadbeef" }), "at names deadbeef, which is no commit of this repository");
  assert.equal(problemOf(tree, config, { ...base, evidence: other, where: `grep -q PASS ${other}` }),
    `its evidence names no ${sha7}, the commit at gives, in its path or its text`);
  assert.equal(problemOf(tree, config, { ...base, where: "true" }), `its where is no check of ${rel}`);
});

test("8. a code proof records while its check is green, and a red, a missing or a red external check refuses with nothing recorded", () => {
  const { fixture, tree } = planned(CODE);
  itemReviewed(fixture, tree);
  const pending = reviewed(entry({ proof: "code", where: "test -f src/gone.ts" }));

  const red = intentReview(fixture, tree, pending);

  assert.equal(red.code, 2, shown(red));
  assert.match(red.err, new RegExp(`${OWES} "${CODE.replace(/[()]/g, "\\$&")}" \\(its check is red on the tree as it is \\(exit 1 -> \\S+\\.log\\)\\)\\.`));
  assert.equal(fs.readFileSync(path.join(tree, INTENT_REVIEW), "utf8"), pending, "the pending file is as it was");
  assert.equal(git(tree, ["status", "--porcelain", "--", INTENT_REVIEW]), `?? ${INTENT_REVIEW}`, "nothing is committed");

  write(tree, INTENT_REVIEW, reviewed(entry({ proof: "code", where: "no-such-command-0de --version" })));
  const missing = record(fixture, tree);
  assert.equal(missing.code, 2, shown(missing));
  assert.match(missing.err, /\(the test's command was not found \(exit 127\)/);

  write(tree, INTENT_REVIEW, reviewed(entry({ proof: "code", where: "kill -TERM $$" })));
  const killed = record(fixture, tree);
  assert.equal(killed.code, 2, shown(killed));
  assert.match(killed.err, /\(its check was killed \(exit SIGTERM -> \S+\.log\): record again\)\./);
  write(tree, INTENT_REVIEW, reviewed(entry({ proof: "code", where: "bash -c 'kill -KILL $$'; exit $?" })));
  const child = record(fixture, tree);
  assert.equal(child.code, 2, shown(child));
  assert.match(child.err, /\(its check was killed \(exit 137 -> \S+\.log\): record again\)\./);

  write(tree, INTENT_REVIEW, reviewed(entry({ proof: "code", where: "test -f src/a.ts" })));
  const green = record(fixture, tree);
  assert.equal(green.code, 0, shown(green));

  const walk = walked();
  const failed = intentReview(walk.fixture, walk.tree, reviewed(external(walk, `grep -q FAIL ${walk.rel}`)));
  assert.equal(failed.code, 2, shown(failed));
  assert.match(failed.err, /\(its check is red on the tree as it is \(exit 1 -> \S+\.log\)\)\./);
});

test("9. a reader never runs the check: after a clean record green holds the review though the check would now be red", () => {
  const { fixture, tree } = planned(CODE);
  itemReviewed(fixture, tree);
  const marker = path.join(path.dirname(fixture.root), "marker-0de");

  const recorded = intentReview(fixture, tree, reviewed(entry({ proof: "code", where: `test ! -e ${marker}` })));
  assert.equal(recorded.code, 0, shown(recorded));
  writeFile(marker, "made after the record\n");

  const green = run(fixture, ["green", "--tree", tree]);
  assert.doesNotMatch(shown(green), /intent review owed/, shown(green));
});

test("10. at on a code or test entry is refused, and an SC external entry without at parses and the merge waits for its evidence", () => {
  const { fixture, tree } = planned(MARKED);
  itemReviewed(fixture, tree);

  const code = intentReview(fixture, tree, reviewed(entry({ proof: "code", where: "test -f src/a.ts", at: "HEAD" })));
  assert.equal(code.code, 2, shown(code));
  assert.match(code.err, /criteria entry 1 carries at, which is for an external proof only/);
  write(tree, INTENT_REVIEW, reviewed(entry({ criterion: "SC-1", proof: "test", where: "node checks/has.cjs", at: "HEAD" })));
  const tested = record(fixture, tree);
  assert.equal(tested.code, 2, shown(tested));
  assert.match(tested.err, /criteria entry 1 carries at, which is for an external proof only/);

  const evidence = `${FOLDER}/sc1.png`;
  write(tree, INTENT_REVIEW, reviewed(entry({ criterion: "SC-1", where: "a person reads the screen", evidence })));
  const recorded = record(fixture, tree);
  assert.equal(recorded.code, 0, shown(recorded));
  assert.deepEqual(mergeOwed(tree, lib.readConfig(tree), "alpha").out, [`evidence owed: ${evidence} for SC-1`]);
});

test("10b. an external proof of a success criterion that names at is held to its check and to the files changed since, at the record and at the merge", () => {
  const { fixture, tree } = planned(MARKED);
  itemReviewed(fixture, tree);
  const walk = evidenceAt(tree);
  const sc = (where, at = walk.at) => reviewed(entry({ criterion: "SC-1 the checks are green", where, evidence: walk.rel, at }));
  const green = `grep -q PASS ${walk.rel}`;

  const red = intentReview(fixture, tree, sc(`grep -q FAIL ${walk.rel}`));
  assert.equal(red.code, 2, shown(red));
  assert.match(red.err, /criteria entry 1 \(SC-1 the checks are green\): its check is red on the tree as it is \(exit 1 -> \S+\.log\)\. Correct each or leave it out/);
  write(tree, INTENT_REVIEW, sc(green));
  const recorded = record(fixture, tree);
  assert.equal(recorded.code, 0, shown(recorded));
  assert.deepEqual(mergeOwed(tree, lib.readConfig(tree), "alpha").out, []);

  write(tree, "docs/b.md", "the intent changed this after the walk\n");
  git(tree, ["commit", "-qam", "a change after the walk"]);
  const older = `docs/b.md changed since ${walk.at.slice(0, 7)}, so its evidence is of an older build: take it again on the tree as it is`;
  const merge = mergeOwed(tree, lib.readConfig(tree), "alpha");
  assert.ok(merge.owed.includes("evidence"));
  assert.ok(merge.out.includes(`evidence owed: ${walk.rel} for SC-1 the checks are green: ${older}`), merge.out.join("\n"));
  const free = { criterion: "the checks are green", proof: "external", where: green, evidence: walk.rel, at: walk.at };
  assert.equal(walkProblem(tree, "alpha", lib.readConfig(tree), free), null, "an entry that names no criterion of the brief reads as before");
  const refused = intentReview(fixture, tree, sc(green));
  assert.equal(refused.code, 2, shown(refused));
  assert.ok(refused.err.includes(`criteria entry 1 (SC-1 the checks are green): ${older}. Correct each or leave it out`), shown(refused));

  write(tree, INTENT_REVIEW, sc("a person reads the walk", null));
  const reading = record(fixture, tree);
  assert.equal(reading.code, 0, `an entry with no at names no commit to hold it to: ${shown(reading)}`);
  assert.deepEqual(mergeOwed(tree, lib.readConfig(tree), "alpha").out, []);
});

test("11. review.external of a wrong shape is BAD_CONFIG, and a --config file inherits it", () => {
  const root = tempDir("inferno-external-");
  const config = (text) => write(root, ".specs-inferno/config.yaml", CONFIG.replace("review:\n", `review:\n${text}`));
  const refused = (text) => {
    config(text);
    assert.throws(() => lib.readConfig(root), (error) => error.code === "BAD_CONFIG" && /review\.external/.test(error.message), text);
  };
  refused('  external: ["src/**"]\n');
  refused("  external:\n    except: [\"src/b.ts\"]\n");
  refused("  external:\n    scope: [\"src/**\"]\n    only: [\"src/a.ts\"]\n");
  refused("  external:\n    scope: [\"src/**\"]\n    except: \"src/b.ts\"\n");

  config('  external:\n    scope: ["src/**"]\n    except: ["src/b.ts"]\n');
  write(root, ".specs-inferno/config.host.yaml", CONFIG);
  assert.deepEqual(lib.readConfig(root, ".specs-inferno/config.host.yaml").review.external, { scope: ["src/**"], except: ["src/b.ts"] });
});

test("12. the refusal's last sentence names the entry a marked criterion takes", () => {
  const refusal = gapRefusal(["a-one owes a caught mutant or a checked pin for criteria 2 \"x\""]);
  const last = refusal.split(". ").pop();
  assert.ok(last.includes(CLAUSE), refusal);
  assert.ok(last.endsWith("; the runner runs or checks each when it records this file"), refusal);
});

const GONE = "test ! -e src/extra.ts";
const codeEntry = (where) => `criteria:\n${entry({ proof: "code", where })}`;
const ENTRY_IS_RED = /criteria entry 1 \(a-one:2\): its check is red on the tree as it is \(exit 1 -> \S+\.log\)/;

/**
 * A fix review whose one finding is the runner's survivor of criterion 3, and the commit that
 * strengthens its test and, with `extra`, brings back the file the code proof says is gone.
 */
function survivorFixed(extra) {
  const { fixture, tree } = planned(CODE);
  itemReviewed(fixture, tree);
  const weak = proposal("a-one:3", { line: 2, find: "a2 = 2", replace: "a2 = 8", expect: "checks/two.expect" });
  const first = intentReview(fixture, tree, `verdict: clean\nmutants:\n${proposal("a-one:1")}${weak}${codeEntry(GONE)}`);
  assert.equal(first.code, 2, shown(first));
  assert.match(first.out, /1 survived/);
  write(tree, "checks/two.expect", "src/a.ts a2 = 2\n");
  if (extra) write(tree, "src/extra.ts", "export const extra = 1;\n");
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "the fix"]);
  assert.equal(run(fixture, ["review", "--tree", tree]).code, 3);
  const recorded = parseYaml(git(tree, ["show", `HEAD:${INTENT_REVIEW}`]));
  write(tree, INTENT_REVIEW, dump({ verdict: "fix", criteria: recorded.criteria, findings: recorded.findings }));
  return { fixture, tree };
}

test("13. a file that reads fix and would end clean, its survivor now caught, runs each check all the same", () => {
  const red = survivorFixed(true);
  const pending = fs.readFileSync(path.join(red.tree, INTENT_REVIEW), "utf8");
  const refused = record(red.fixture, red.tree);
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, ENTRY_IS_RED);
  assert.equal(fs.readFileSync(path.join(red.tree, INTENT_REVIEW), "utf8"), pending, "the pending file is as it was");

  const green = survivorFixed(false);
  const recorded = record(green.fixture, green.tree);
  assert.equal(recorded.code, 0, shown(recorded));
  assert.match(recorded.out, /intent review clean, recorded/);
});

const MINOR = "findings:\n  - criterion: a-one:1\n    file: src/a.ts\n    line: 1\n    evidence: the name reads short\n    fix: rename it\n" +
  "    severity: minor\n    owner: a-one\n";

/** The record of a fix review with one minor finding and the given criteria, on a tree that holds the list a deferral names. */
function fixRecorded(criteria) {
  const { fixture, tree } = planned(CODE);
  itemReviewed(fixture, tree);
  write(tree, ".specs-inferno/intents/alpha/first-update.md", "- src/a.ts:1 later\n");
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "the list the next plan reads"]);
  const result = intentReview(fixture, tree, FIRST_AND_THIRD.replace("verdict: clean\n", `verdict: fix\n${MINOR}`) + criteria);
  return { fixture, tree, result };
}

function deferred(tree) {
  const result = deferFinding({
    file: path.join(tree, ".specs-inferno/state.yaml"), intent: "alpha", entry: "1", to: "first-update.md", reason: "after the release",
  });
  git(tree, ["commit", "-qam", "defer the finding"]);
  return result;
}

test("14. a fix record holds each entry too, so a deferral reads clean only on a check that ran green", () => {
  const red = fixRecorded(codeEntry("test -f src/gone.ts"));
  assert.equal(red.result.code, 2, shown(red.result));
  assert.match(red.result.err, ENTRY_IS_RED);
  assert.equal(git(red.tree, ["status", "--porcelain", "--", INTENT_REVIEW]), `?? ${INTENT_REVIEW}`, "nothing is recorded");

  const green = fixRecorded(codeEntry("test -f src/a.ts"));
  assert.match(green.result.out, /intent review fix, recorded/, shown(green.result));
  const clean = deferred(green.tree);
  assert.equal(clean.verdict, "clean");
  assert.deepEqual(clean.gaps, []);
  const next = run(green.fixture, ["review", "--tree", green.tree]);
  assert.equal(next.code, 0, shown(next));

  const none = fixRecorded("");
  const owed = deferred(none.tree);
  assert.equal(owed.verdict, "fix");
  assert.match(owed.gaps.join("; "), /^a-one owes a caught mutant or a checked pin for criteria 2 /);
});

test("15. an entry whose criterion bears no mark yet is held at the record, so a later mark never counts one that never ran", () => {
  const { fixture, tree } = planned(MARKED);
  itemReviewed(fixture, tree);

  const red = intentReview(fixture, tree, `${FIRST_AND_THIRD}${codeEntry("test -f src/gone.ts")}`);
  assert.equal(red.code, 2, shown(red));
  assert.match(red.err, ENTRY_IS_RED);
  assert.equal(git(tree, ["status", "--porcelain", "--", INTENT_REVIEW]), `?? ${INTENT_REVIEW}`, "nothing is recorded");

  // An external entry is held to its static problems the same way, and a criterion the item does not hold is no way past.
  write(tree, INTENT_REVIEW, reviewed(entry({ criterion: "a-one:9", where: "true", evidence: `${FOLDER}/gone.log`, at: "HEAD" })));
  const external9 = record(fixture, tree);
  assert.equal(external9.code, 2, shown(external9));
  assert.ok(external9.err.includes(`criteria entry 1 (a-one:9): its evidence ${FOLDER}/gone.log is no file under the intent's evidence folder`), shown(external9));

  write(tree, INTENT_REVIEW, reviewed(entry({ proof: "code", where: "test -f src/a.ts" })));
  const recorded = record(fixture, tree);
  assert.equal(recorded.code, 0, shown(recorded));
  write(tree, SPEC, aOne(CODE));
  git(tree, ["commit", "-qm", "criterion 2 is proven by the code", "--", SPEC]);
  const next = run(fixture, ["review", "--tree", tree]);
  assert.equal(next.code, 0, shown(next));
});

test("16. more changed names than Node's default buffer holds bind as fewer do", () => {
  const { fixture, tree, rel, at } = walked();
  const long = "x".repeat(180);
  for (let i = 0; i < 7000; i += 1) write(tree, `src/gen/${long}-${i}.ts`, `export const v${i} = ${i};\n`);
  write(tree, "src/b.ts", "export const b = 3;\n");
  const one = { criterion: "a-one:2", proof: "external", where: `grep -q PASS ${rel}`, evidence: rel, at };
  const outside = { review: { outside: ["**"] }, delivery: { base_branch: "main" } };
  const older = `src/b.ts changed since ${at.slice(0, 7)} and 7000 more, so its evidence is of an older build: take it again on the tree as it is`;
  assert.equal(problemOf(tree, outside, one), older, "under review.outside, while they are uncommitted");
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "the intent rewrites src"]);
  assert.equal(problemOf(tree, outside, one), older, "under review.outside, once they are committed");

  const refused = intentReview(fixture, tree, reviewed(external({ rel, at })));

  assert.equal(refused.code, 2, shown(refused));
  assert.ok(refused.err.includes(`(${older})`), shown(refused));
});

test("17. a read of the changed files that fails refuses the entry and never reads as no file changed", () => {
  const unread = (at) => `the files changed since ${at.slice(0, 7)} cannot be read, so its evidence is not held to the tree`;
  const read = ({ tree, rel, at }, spoil) => {
    const config = lib.readConfig(tree);
    const items = itemProofs(tree, "alpha", ITEMS, config);
    const one = { criterion: "a-one:2", proof: "external", where: `grep -q PASS ${rel}`, evidence: rel, at };
    assert.equal(held(tree, "alpha", config, items, [one])[0].problem, null);
    spoil(tree, at);
    assert.equal(bound(tree, config, at), null);
    assert.equal(held(tree, "alpha", config, items, [one])[0].problem, unread(at));
  };
  // The tree object of `at` is gone, as in a pruned or a partial clone: the diff from it fails, the other reads stand.
  read(walked(), (tree, at) => {
    const id = git(tree, ["rev-parse", `${at}^{tree}`]);
    fs.rmSync(path.join(git(tree, ["rev-parse", "--path-format=absolute", "--git-common-dir"]), "objects", id.slice(0, 2), id.slice(2)));
  });
  // The index cannot be read: the diff between the commits stands, the dirty and the untracked files do not.
  read(walked(), (tree) => writeFile(git(tree, ["rev-parse", "--path-format=absolute", "--git-path", "index"]), "no index\n"));
});
