const assert = require("node:assert/strict");
const test = require("node:test");
const { createHash } = require("node:crypto");

const { INTENT_TREE, git, nextReviewer, run, worktree, write } = require("./review-fixture.cjs");
const {
  CAUGHT_ONE, CONFIG, INTENT_REVIEW, REVIEW, mutantRepo, proposal, read, record, runs, withMutants,
} = require("./run-review-mutants-fixture.cjs");
const { parseItemReview } = require("./run-review-file.cjs");

// The runner reseals after a mutant lands in a sealed file, and so hides two mutants from their
// test. The seal's own check is green on every mutant in a file it seals, so a record refuses that
// pair before anything runs, in an item's first review, in an intent review and when a survivor
// takes another test. And a mutant in the seal beside its files is written away, so it reads no
// verdict and is nobody's miss. With an entry of its own the seal takes its own check.

const VALUE = "defs/value.txt";
const SEAL = "manifest.txt";
const sha = (text) => createHash("sha256").update(text).digest("hex");
const MANIFEST = `${sha("1\n")}  ${VALUE}\n`;
// The host's seal: with --write it seals the value, without it, it only holds the value against the manifest.
const SCRIPT = `'use strict';
const fs = require('fs');
const line = require('crypto').createHash('sha256').update(fs.readFileSync('${VALUE}')).digest('hex') + '  ${VALUE}\\n';
if (process.argv.includes('--write')) {
  fs.rmSync('${SEAL}');
  fs.appendFileSync('${SEAL}', line);
} else if (fs.readFileSync('${SEAL}', 'utf8') !== line) {
  console.log('${VALUE} does not match ${SEAL}');
  process.exit(1);
}
`;
const WRAPPER = '#!/bin/sh\ncd "$2" && exec bash -c "$3"\n';
const TOGETHER = `${CONFIG}mutate:\n  run: "sh wrap.sh auto {tree} {test}"\n  sealed:\n    - paths: ["defs/**", "${SEAL}"]\n      reseal: "node seal.cjs --write"\n`;
const APART = `${CONFIG}mutate:\n  sealed:\n    - paths: ["defs/**"]\n      reseal: "node seal.cjs --write"\n    - paths: ["${SEAL}"]\n      reseal: "true"\n`;
const FILES = {
  [VALUE]: "1\n", [SEAL]: MANIFEST, "seal.cjs": SCRIPT, "wrap.sh": WRAPPER,
  "checks/value.expect": `${VALUE} 1\n`, "checks/weak.expect": "src/a.ts export\n", "checks/seal.expect": `${SEAL} ${sha("1\n").slice(0, 8)}\n`,
  // The seal's check under another name, as an npm script gives it.
  "checks/other-name.cjs": "require('child_process').execFileSync('node', ['seal.cjs']);\nconsole.log('# pass 1');\n",
};
const digit = sha("1\n").slice(0, 8);
const broken = `${digit[0] === "0" ? "1" : "0"}${digit.slice(1)}`;

const CONTENT = "node checks/has.cjs checks/value.expect ../runs.log";
const onTest = (criterion, at, test, check = false) =>
  proposal(criterion, at).replace(/test: .*\n/, `test: ${JSON.stringify(test)}\n${check ? "    check: true\n" : ""}`);
const value = (test, check, criterion = 1) => onTest(criterion, { file: VALUE, find: "1", replace: "2" }, test, check);
const seal = (test, check, criterion = 1) => onTest(criterion, { file: SEAL, find: digit, replace: broken }, test, check);

const shown = (result) => result.out + result.err;
const sealedRepo = (config = TOGETHER) => mutantRepo({ config, files: { ...FILES, ".specs-inferno/config.sealed.yaml": TOGETHER } });
/** The seal a call selects, where the default config names none. */
const SELECTED = ["--config", ".specs-inferno/config.sealed.yaml"];
const misses = (tree) => (/review_misses: (\d)/.exec(read(tree, ".specs-inferno/state.yaml")) || [null, "0"])[1];
/** Record a first review of a-one that holds `entries`. */
function review(fixture, ...entries) {
  write(fixture.root, REVIEW, withMutants(...entries).replace("files: [", `files: [${VALUE}, ${SEAL}, `));
  return record(fixture, fixture.args);
}
const recorded = (tree) => parseItemReview(tree, REVIEW, "a-one", { recorded: true });
const untouched = (tree) => {
  assert.equal(read(tree, VALUE), "1\n");
  assert.equal(read(tree, SEAL), MANIFEST);
};

const ONLY_SEAL = "a sealed file, and its test `%s` only checks the seal. The runner reseals before the test, so it stays green whatever the line says. " +
  "Name a test that reads the content of that file. For a criterion on the seal, break the seal itself";

test("a first review whose mutant in a sealed file takes the seal's own check is refused before anything runs, and counts no miss", () => {
  const fixture = sealedRepo();
  const head = git(fixture.root, ["rev-parse", "HEAD"]);
  for (const [command, check] of [
    ["node seal.cjs", true], ["node seal.cjs", false], ["node seal.cjs --write", false], ["node  seal.cjs --quiet", true],
    ["sh wrap.sh auto . 'node seal.cjs'", false], ["sh wrap.sh auto . node seal.cjs", false],
  ]) {
    const result = review(fixture, CAUGHT_ONE, value(command, check, 2));
    assert.equal(result.code, 2, `${command}: ${shown(result)}`);
    assert.match(result.err, /BAD_REVIEW/);
    assert.ok(result.err.includes(`mutants entry 2 breaks ${VALUE}, ${ONLY_SEAL.replace("%s", command)}`), result.err);
    assert.deepEqual(runs(fixture), [], "the entry beside it did not run either");
  }
  assert.equal(misses(fixture.root), "0");
  assert.equal(git(fixture.root, ["rev-parse", "HEAD"]), head, "nothing is recorded");
  untouched(fixture.root);

  const selected = review({ ...sealedRepo(CONFIG), args: SELECTED }, value("node seal.cjs", true));
  assert.match(selected.err, /BAD_REVIEW.*mutants entry 1 breaks defs\/value\.txt/, "the seal of the config the call selected counts");
});

test("the same mutant on a test that reads the content is caught, alone and behind the seal's check", () => {
  for (const command of [CONTENT, `node seal.cjs && ${CONTENT}`, `sh wrap.sh auto . 'node seal.cjs && ${CONTENT}'`]) {
    const fixture = sealedRepo();
    const result = review(fixture, value(command));
    assert.equal(result.code, 0, `${command}: ${shown(result)}`);
    assert.deepEqual(recorded(fixture.root).mutants.map((entry) => entry.caught), ["yes"], command);
    untouched(fixture.root);
  }
});

test("a survivor in a sealed file says that it was resealed before its test, and one anywhere else does not", () => {
  const fixture = sealedRepo();
  const result = review(fixture, value("node checks/other-name.cjs"), onTest(2, { line: 2, find: "a2 = 2", replace: "a2 = 8" }, "node checks/has.cjs checks/weak.expect"));
  assert.equal(result.code, 2, shown(result));
  const [sealed, plain] = recorded(fixture.root).findings;
  assert.match(sealed.evidence, /criterion 1 is not really covered; the file is sealed and was resealed before the test, so a test that only checks the seal stays green$/);
  assert.match(plain.evidence, /criterion 2 is not really covered$/);

  const apart = sealedRepo(APART);
  assert.equal(review(apart, seal("node checks/has.cjs checks/weak.expect")).code, 2);
  assert.match(recorded(apart.root).findings[0].evidence, /criterion 1 is not really covered$/, "a seal of its own is not resealed");
});

test("a mutant in the seal that its reseal writes away reads no verdict, writes no finding and counts no miss", () => {
  const fixture = sealedRepo();
  const result = review(fixture, seal("node checks/has.cjs checks/seal.expect ../runs.log"));
  assert.equal(result.code, 0, shown(result));
  assert.match(result.out, /mutants: 1 ran, 0 caught, 0 survived, 1 without a verdict/);
  assert.match(result.out, /MUTANT 1 no verdict: the reseal wrote manifest\.txt whole again, so the mutant was gone before its test: give the seal an entry of its own under mutate\.sealed; /);
  assert.deepEqual(runs(fixture), [], "its test never ran");
  assert.deepEqual(recorded(fixture.root).findings, []);
  assert.deepEqual(recorded(fixture.root).mutants.map((entry) => entry.caught), ["none"]);
  assert.equal(misses(fixture.root), "0");
  untouched(fixture.root);
});

test("a seal under an entry of its own takes its own check, and its files are still held to the rule", () => {
  const fixture = sealedRepo(APART);
  const refused = review(fixture, value("node seal.cjs", true));
  assert.match(refused.err, /BAD_REVIEW.*mutants entry 1 breaks defs\/value\.txt/);
  const result = review(fixture, seal("node seal.cjs", true), value(CONTENT, false, 2));
  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(recorded(fixture.root).mutants.map((entry) => entry.caught), ["yes", "yes"]);
  untouched(fixture.root);
});

/** The intent worktree, its scan collected, with a-one's first review of `entries` recorded. */
function intentTree(entries, config = TOGETHER) {
  const fixture = sealedRepo(config);
  const tree = worktree(fixture, INTENT_TREE);
  write(tree, ".specs-inferno/intents/alpha/scan.yaml", "lines: []\n");
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "scan"]);
  write(tree, REVIEW, withMutants(...entries));
  assert.equal(record(fixture, [], tree).code, 0);
  runs(fixture);
  return { fixture, tree };
}

/** Dispatch the intent review, write `body` as its reviewer, and record it. */
function intentReview(fixture, tree, body, args = []) {
  assert.equal(run(fixture, ["review", "--tree", tree, ...args]).code, 3);
  write(tree, INTENT_REVIEW, body);
  return run(fixture, ["review", "--tree", tree, "--reviewer", nextReviewer(tree), ...args]);
}

test("an intent review's proposal on the seal's own check is refused, and one the reseal writes away leaves its criterion open", () => {
  const { fixture, tree } = intentTree([CAUGHT_ONE]);
  const refused = intentReview(fixture, tree, `verdict: clean\nmutants:\n${value("node seal.cjs", true, "a-one:2")}`);
  assert.equal(refused.code, 2, shown(refused));
  assert.ok(refused.err.includes(`mutants entry 1 breaks ${VALUE}, ${ONLY_SEAL.replace("%s", "node seal.cjs")}`), refused.err);

  const gone = `mutants:\n${seal("node checks/has.cjs checks/seal.expect ../runs.log", false, "a-one:2")}`;
  const again = (body) => {
    write(tree, INTENT_REVIEW, body);
    return run(fixture, ["review", "--tree", tree, "--reviewer", nextReviewer(tree)]);
  };
  const clean = again(`verdict: clean\n${gone}`);
  assert.equal(clean.code, 2, shown(clean));
  assert.match(clean.err, /a-one owes a caught mutant or a checked pin for criteria 2/);
  const finding = "findings:\n  - criterion: a-one:1\n    file: src/a.ts\n    line: 1\n    evidence: read it\n    fix: name it\n    severity: minor\n    owner: a-one\n";
  const fix = again(`verdict: fix\n${finding}${gone}`);
  assert.equal(fix.code, 2, shown(fix));
  assert.match(fix.out, /1 ran, 0 caught, 0 survived, 1 without a verdict/);
  const kept = read(tree, INTENT_REVIEW);
  assert.equal(kept.match(/severity:/g).length, 1, "its own finding alone");
  assert.match(kept, /caught: none\n    why: "the reseal wrote manifest\.txt whole again/);
  assert.deepEqual(runs(fixture), []);

  const other = intentTree([CAUGHT_ONE], CONFIG);
  const selected = intentReview(other.fixture, other.tree, `verdict: clean\nmutants:\n${value("node seal.cjs", true, "a-one:2")}`, SELECTED);
  assert.match(selected.err, /BAD_REVIEW.*mutants entry 1 breaks defs\/value\.txt/, "the seal of the config the call selected counts");
});

test("a survivor in a sealed file given the seal's own check as its other test is refused, and nothing is recorded", () => {
  const { fixture, tree } = intentTree([CAUGHT_ONE]);
  const first = intentReview(fixture, tree, `verdict: clean\nmutants:\n${value("node checks/other-name.cjs", false, "a-one:2")}`);
  assert.equal(first.code, 2, shown(first));
  assert.match(first.out, /1 ran, 0 caught, 1 survived/);
  git(tree, ["commit", "-q", "--allow-empty", "-m", "the builder's answer"]);
  write(tree, "src/a.ts", `${read(tree, "src/a.ts")}export const a3 = 3;\n`);
  git(tree, ["commit", "-qam", "a line more"]);
  const head = git(tree, ["rev-parse", "HEAD"]);

  const refused = intentReview(fixture, tree, `verdict: clean\nmutants:\n${value("node seal.cjs", true, "a-one:2")}`);
  assert.equal(refused.code, 2, shown(refused));
  assert.ok(refused.err.includes(`mutants entry for a-one:2, given another test, breaks ${VALUE}, ${ONLY_SEAL.replace("%s", "node seal.cjs")}`), refused.err);
  assert.equal(git(tree, ["rev-parse", "HEAD"]), head);

  write(tree, INTENT_REVIEW, `verdict: clean\nmutants:\n${value(CONTENT, false, "a-one:2")}`);
  const taken = run(fixture, ["review", "--tree", tree, "--reviewer", nextReviewer(tree)]);
  assert.equal(taken.code, 0, shown(taken));
  assert.match(taken.out, /1 ran, 1 caught/);
});

test("a delta review's answer to an entry without a verdict is held to the seal of the config the call selected", () => {
  const { fixture, tree } = intentTree([onTest(1, {}, "node checks/none.cjs")], CONFIG);
  assert.deepEqual(recorded(tree).mutants.map((entry) => entry.caught), ["none"]);
  const answer = (command, check) => {
    write(tree, REVIEW, withMutants(value(command, check)).replace("files: [", `files: [${VALUE}, `));
    return record(fixture, SELECTED, tree);
  };
  const refused = answer("node seal.cjs", true);
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, /BAD_REVIEW.*mutants entry 1 breaks defs\/value\.txt, a sealed file/);
  const taken = answer(CONTENT);
  assert.match(taken.out, /mutants: 1 ran, 1 caught/, shown(taken));
});

test("a delta review's new entry on a line its correction changed is held to the seal of the config the call selected", () => {
  const { fixture, tree } = intentTree([CAUGHT_ONE], CONFIG);
  write(tree, VALUE, "3\n");
  write(tree, SEAL, MANIFEST.replace(sha("1\n"), sha("3\n")));
  write(tree, "checks/value.expect", `${VALUE} 3\n`);
  git(tree, ["commit", "-qam", "the correction"]);
  const head = git(tree, ["rev-parse", "HEAD"]);
  const entry = (command, check) => {
    write(tree, REVIEW, withMutants(onTest(2, { file: VALUE, find: "3", replace: "2" }, command, check)).replace("files: [", `files: [${VALUE}, `));
    return record(fixture, SELECTED, tree);
  };
  const refused = entry("node seal.cjs", true);
  assert.equal(refused.code, 2, shown(refused));
  assert.ok(refused.err.includes(`mutants entry 1 breaks ${VALUE}, ${ONLY_SEAL.replace("%s", "node seal.cjs")}`), refused.err);
  assert.equal(git(tree, ["rev-parse", "HEAD"]), head, "nothing is recorded");
  const taken = entry(CONTENT);
  assert.equal(taken.code, 0, shown(taken));
  assert.match(taken.out, /mutants: 1 ran, 1 caught/);
  assert.deepEqual(recorded(tree).mutants.map((one) => [one.criterion, one.caught]), [["1", "yes"], ["2", "yes"]]);
});
