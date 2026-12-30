const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const { INTENT_TREE, git, markReviewed, nextReviewer, run, worktree, write } = require("./review-fixture.cjs");
const { CAUGHT_ONE, INTENT_REVIEW, REVIEW, mutantRepo, proposal, record, withMutants } = require("./run-review-mutants-fixture.cjs");
const { HOST, RULES, TOLD, asks, explain, found, read } = require("./run-review-explain-fixture.cjs");
const lib = require("./run-lib.cjs");

// The intent review explains its findings to the owner the way an item's does (run-review-explain.test.cjs),
// in found/intent.yaml. What puts a recorded file back, runs its survivors again, takes a finding out of
// the verdict or moves the intent into the archive leaves that file as it is.

const WRITER = path.join(__dirname, "state-transition.cjs");
const BRIEF = ".specs-inferno/intents/alpha/brief.md";
const FOUND = ".specs-inferno/intents/alpha/found/intent.yaml";
const shown = (result) => result.out + result.err;
const clean = (tree) => assert.equal(git(tree, ["status", "--porcelain"]), "");

/** The intent worktree with its scan collected and criterion 1 of a-one caught by its item review. */
function intentTree(options = HOST) {
  const fixture = mutantRepo(options);
  const tree = worktree(fixture, INTENT_TREE);
  write(tree, ".specs-inferno/intents/alpha/scan.yaml", "lines: []\n");
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "scan"]);
  write(tree, REVIEW, withMutants(CAUGHT_ONE));
  assert.equal(record(fixture, [], tree).code, 0);
  return { fixture, tree };
}

const at = ({ fixture, tree }, ...args) => run(fixture, ["review", "--tree", tree, ...args]);
const recorded = (h) => at(h, "--reviewer", nextReviewer(h.tree));
/** Dispatch the intent review, write what its reviewer wrote, and record it. */
function intentReview(h, body) {
  assert.equal(at(h).code, 3);
  write(h.tree, INTENT_REVIEW, body);
  return recorded(h);
}

/** A finding on the brief, which a round on an unmoved tree may add too. */
const finding = (evidence, severity = "major") => `  - criterion: SC-1\n    file: ${BRIEF}\n    line: 1\n    evidence: ${evidence}\n    fix: say it\n` +
  `    severity: ${severity}\n    owner: a-one\n`;
const fix = (...findings) => `verdict: fix\nfindings:\n${findings.join("")}`;
const titled = (title) => explain({ ...TOLD, kind: "docs", title });
const titles = (tree) => found(tree, FOUND).found.map((entry) => entry.title);
const SURVIVOR = proposal("a-one:2", { line: 2, find: "a2 = 2", replace: "a2 = 8", expect: "checks/two.expect" });

test("the intent review asks once and records its explanations beside the review, whose file stays as it is without them", () => {
  const without = intentTree({});
  assert.deepEqual(asks(at(without).out), []);
  assert.equal(intentReview(without, fix(finding("the brief names no amount"))).code, 2);
  assert.equal(fs.existsSync(path.join(without.tree, FOUND)), false);

  const h = intentTree();
  const owed = at(h);
  assert.equal(owed.code, 3, shown(owed));
  assert.equal(asks(owed.out).length, 1);
  assert.match(asks(owed.out)[0], /^ {2}explain in Dutch, by docs\/REVIEW-EXPLAINED\.md: write explain: under each new finding, /);
  const refused = intentReview(h, fix(finding("the brief names no amount")));
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, /review\.yaml: findings entry 1 explain reads nothing/);

  write(h.tree, INTENT_REVIEW, fix(finding("the brief names no amount") + titled("The brief names no amount")));
  const result = recorded(h);
  assert.equal(result.code, 2, shown(result));
  assert.match(result.out, /intent review fix, recorded at/);
  const same = (tree) => read(tree, INTENT_REVIEW).replace(/^(commit|tree): .*$/gm, "$1:");
  assert.equal(same(h.tree), same(without.tree));
  const { intent, found: [{ at: when, ...entry }] } = found(h.tree, FOUND);
  assert.equal(intent, "alpha");
  assert.match(when, /Z$/);
  assert.deepEqual(entry, {
    lens: "intent", commit: /^commit: (\S+)$/m.exec(read(h.tree, INTENT_REVIEW))[1], criterion: "SC-1", file: BRIEF, line: "1", severity: "major",
    owner: "a-one", evidence: "the brief names no amount", fix: "say it", ...TOLD, kind: "docs", title: "The brief names no amount",
  });
  assert.deepEqual(git(h.tree, ["show", "--name-only", "--format=", "HEAD"]).split("\n").sort(), [FOUND, INTENT_REVIEW].sort());
  clean(h.tree);
  assert.match(at(h).out, /intent review fix for the current tree/, "the found file owes no review");
});

test("writing rules the tree does not hold stop the intent dispatch before it is noted", () => {
  const h = intentTree();
  git(h.tree, ["rm", "-q", RULES]);
  git(h.tree, ["commit", "-qm", "the rules left"]);
  const refused = at(h);
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, /BAD_CONFIG\] review\.explain\.rules names docs\/REVIEW-EXPLAINED\.md/);
  write(h.tree, INTENT_REVIEW, "verdict: clean\n");
  assert.match(recorded(h).out, /has no dispatch on record/);
});

test("a recorded review sent back and recorded again adds nothing twice, also a finding that left and came back", () => {
  const h = intentTree();
  const [one, two] = [finding("the brief names no amount"), finding("the brief names no shop")];
  assert.equal(intentReview(h, fix(one + titled("No amount"))).code, 2);
  const first = read(h.tree, FOUND);

  write(h.tree, INTENT_REVIEW, `# read again\n${read(h.tree, INTENT_REVIEW)}`);
  const again = recorded(h);
  assert.match(again.out, /recorded at/, shown(again));
  assert.equal(read(h.tree, FOUND), first);
  clean(h.tree);

  write(h.tree, INTENT_REVIEW, fix(two + titled("No shop")));
  assert.match(recorded(h).out, /recorded at/);
  write(h.tree, INTENT_REVIEW, fix(one + titled("No amount, told anew"), two));
  const back = recorded(h);
  assert.match(back.out, /recorded at/, shown(back));
  assert.deepEqual(titles(h.tree), ["No amount", "No shop"]);
  clean(h.tree);
});

test("a rerun of the survivors adds nothing, and a deferred finding keeps its entry through the next record", () => {
  const h = intentTree();
  const survived = intentReview(h, `${fix(finding("the brief names no amount", "minor") + titled("No amount"))}mutants:\n${SURVIVOR}`);
  assert.equal(survived.code, 2, shown(survived));
  const first = read(h.tree, FOUND);
  assert.deepEqual(found(h.tree, FOUND).found.map(({ lens, title }) => [lens, title]), [["intent", "No amount"], ["runner", undefined]]);

  const rerun = at(h, "--rerun", "survivors");
  assert.equal(rerun.code, 2, shown(rerun));
  assert.match(rerun.out, /intent review fix, recorded at/);
  assert.equal(read(h.tree, FOUND), first);
  write(h.tree, INTENT_REVIEW, `# read again\n${read(h.tree, INTENT_REVIEW)}`);
  const back = recorded(h);
  assert.match(back.out, /recorded at/, `the runner's own finding owes no text: ${shown(back)}`);
  assert.equal(read(h.tree, FOUND), first);

  const LATER = ".specs-inferno/intents/alpha/first-update.md";
  write(h.tree, LATER, `- ${BRIEF}:1 names no amount\n`);
  execFileSync(process.execPath, [WRITER, "defer-finding", "--intent", "alpha", "--entry", "1", "--to", "first-update.md", "--reason", "after the release",
    "--file", path.join(h.tree, ".specs-inferno/state.yaml")], { env: { ...process.env, SPECSMD_INFERNO_JOURNAL: "off" } });
  write(h.tree, "docs/b.md", "the docs moved\n");
  git(h.tree, ["add", "-A"]);
  git(h.tree, ["commit", "-qm", "a deferral, and code after it"]);
  assert.equal(read(h.tree, FOUND), first);
  // The record writes the deferred list into the file before it refuses the mutant: what the reviewer explained is kept.
  const late = finding("the brief names no shop") + titled("No shop");
  const refused = intentReview(h, `${fix(late)}mutants:\n${proposal("a-nine:1")}`);
  assert.match(refused.err, /names a-nine, which is no work item of this intent/, shown(refused));
  write(h.tree, INTENT_REVIEW, fix(finding("the brief names no shop")));
  const next = recorded(h);
  assert.match(next.out, /recorded at/, shown(next));
  assert.match(read(h.tree, INTENT_REVIEW), /^deferred:$/m);
  assert.ok(read(h.tree, FOUND).startsWith(first));
  assert.deepEqual(titles(h.tree), ["No amount", undefined, "No shop"]);
  clean(h.tree);
});

test("archive-intent takes the found folder along", () => {
  const h = intentTree();
  assert.equal(intentReview(h, fix(finding("the brief names no amount") + titled("No amount"))).code, 2);
  const text = read(h.tree, FOUND);
  const state = path.join(h.tree, ".specs-inferno/state.yaml");
  markReviewed(state, ["a-two"]);
  const writer = (...args) => execFileSync(process.execPath, [WRITER, ...args, "--intent", "alpha", "--file", state], { cwd: h.tree, env: { ...process.env, SPECSMD_INFERNO_JOURNAL: "off" } });
  for (const id of ["a-one", "a-two"]) writer("complete-item", "--item", id, "--proof", git(h.tree, ["rev-parse", "--short", "HEAD"]));
  writer("close-intent");
  writer("archive-intent");
  assert.equal(fs.existsSync(path.join(h.tree, FOUND)), false);
  assert.equal(read(h.tree, `${lib.SPECS_DIR}/archive/intents/alpha/found/intent.yaml`), text);
});
