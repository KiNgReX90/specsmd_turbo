const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

const { CONFIG, STATE, asPrinted, git, repo, reviewed, run, write } = require("./review-fixture.cjs");
const { writeFile } = require("./test-write.cjs");

// The command beside integrate is another process: it loads the same helper by its path.
const HELPER = JSON.stringify(path.join(__dirname, "test-write.cjs"));

// The ledger commit takes the files the completion wrote and nothing beside them: a review
// another reviewer writes while integrate runs stays that reviewer's to record.

const SIBLINGS = STATE.replace("        depends_on: [a-one]", "        depends_on: []");
const REVIEW = ".specs-inferno/intents/alpha/reviews/a-two.yaml";
const HALT = ".specs-inferno/halt-notes/other.md";

/** A fixture whose integrate command runs `body` in the tree, standing in for work written beside it. */
function landing(body) {
  const fixture = repo({ state: SIBLINGS });
  const script = path.join(fixture.cache, "beside.cjs");
  fs.mkdirSync(fixture.cache, { recursive: true });
  writeFile(script, `const fs = require("fs"), cp = require("child_process"), { writeFile } = require(${HELPER});\n${body}\n`);
  fixture.config = CONFIG.replace("echo integrate ran", `node ${script}`);
  write(fixture.root, ".specs-inferno/config.yaml", fixture.config);
  git(fixture.root, ["commit", "-qam", "the config runs a command beside integrate"]);
  write(fixture.root, "src/a.ts", "export const a = 4;\n");
  git(fixture.root, ["commit", "-qam", "a-one landed"]);
  reviewed(run, fixture, fixture.root, ["a-one"]);
  return fixture;
}

const WRITES_REVIEW = `fs.mkdirSync(${JSON.stringify(path.dirname(REVIEW))}, { recursive: true });
writeFile(${JSON.stringify(REVIEW)}, "item: a-two\\nverdict: clean\\nfiles: [src/b.ts]\\n");`;
const STAGES_NOTE = `fs.mkdirSync(${JSON.stringify(path.dirname(HALT))}, { recursive: true });
writeFile(${JSON.stringify(HALT)}, "halted\\n");
cp.execFileSync("git", ["add", ${JSON.stringify(HALT)}]);`;

// Staged only when the command is run as `beside.cjs again`: a command's green proof is keyed on its string, so the second run needs another string to run it at all.
const STAGES_NOTE_ON_RERUN = `if (process.argv[2] === "again") {\n${STAGES_NOTE}\n}`;

const integrate = (fixture) => run(fixture, ["integrate", "--tree", fixture.root, "--item", "a-one"]);
const committed = (fixture) => git(fixture.root, ["show", "--name-only", "--format=", "HEAD"]).split("\n").sort();

test("a review file written while integrate runs stays out of the ledger commit", () => {
  const fixture = landing(WRITES_REVIEW);

  const result = integrate(fixture);

  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(committed(fixture), [".specs-inferno/intents/alpha/work-items/a-one.md", ".specs-inferno/state.yaml"]);
  assert.match(git(fixture.root, ["status", "--porcelain"]), /reviews\/a-two\.yaml/);
});

test("its review step then records it", () => {
  const fixture = landing(WRITES_REVIEW);
  assert.equal(integrate(fixture).code, 0);

  const result = run(fixture, ["review", "--item", "a-two", "--tree", fixture.root, "--reviewer", "rev-2"]);

  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /review a-two clean, recorded/);
  const text = git(fixture.root, ["show", `HEAD:${REVIEW}`]).trimEnd().split("\n");
  assert.match(text[text.length - 3], /^tree: /);
  assert.match(text[text.length - 2], /^commit: /);
  assert.equal(text[text.length - 1], "reviewer: rev-2");
  assert.equal(git(fixture.root, ["status", "--porcelain", "--", REVIEW]), "");
});

test("a file staged beside an integrate is not swept into the ledger commit", () => {
  const fixture = landing(STAGES_NOTE);

  const result = integrate(fixture);

  assert.equal(result.code, 0, result.out + result.err);
  assert.ok(git(fixture.root, ["diff", "--cached", "--name-only"]).split("\n").includes(HALT));
  assert.ok(!committed(fixture).includes(HALT));
});

test("integrating a completed item again writes nothing and leaves a file staged beside it staged", () => {
  const fixture = landing(STAGES_NOTE_ON_RERUN);
  assert.equal(integrate(fixture).code, 0);
  write(fixture.root, ".specs-inferno/config.yaml", fixture.config.replace(/(node \S+beside\.cjs)/, "$1 again"));
  git(fixture.root, ["commit", "-qam", "the command now stages a note"]);
  const head = git(fixture.root, ["rev-parse", "HEAD"]);

  const result = integrate(fixture);

  assert.equal(result.code, 0, result.out + result.err);
  assert.equal(git(fixture.root, ["rev-parse", "HEAD"]), head, "no ledger commit for a completion that wrote nothing");
  assert.ok(git(fixture.root, ["diff", "--cached", "--name-only"]).split("\n").includes(HALT));
});

// A second landing beside this one folds the base, and its conflict stands open in the tree both use. The
// completion's commit names its files, which git refuses while a merge is open, after the ledger was written.
test("a merge left open beside an integrate completes nothing, and the printed call lands the item once it is resolved", () => {
  for (const [body, args, unmerged] of [["the base\n", "", true], ["the base\n", ', "-s", "ours"', false]]) {
    const fixture = landing(`cp.spawnSync("git", ["merge", "--no-commit", "--no-ff"${args}, "side"]);`);
    const { root } = fixture;
    write(root, ".specs-inferno/config.yaml", fixture.config.replace(/^( +- )(node \S+)$/m, '$1$2\n  finalize_scopes:\n    "$2": ["src/a.ts"]'));
    git(root, ["commit", "-qam", "the command reads one file"]);
    const run0 = git(root, ["rev-parse", "--abbrev-ref", "HEAD"]);
    git(root, ["checkout", "-q", "-b", "side", "HEAD~1"]);
    write(root, "docs/b.md", body);
    git(root, ["add", "-A"]);
    git(root, ["commit", "-qm", "the base moved"]);
    git(root, ["checkout", "-q", run0]);
    write(root, "docs/b.md", "the item\n");
    git(root, ["add", "-A"]);
    git(root, ["commit", "-qm", "b here"]);
    const [head, ledger, spec] = [git(root, ["rev-parse", "HEAD"]), ...[".specs-inferno/state.yaml", ".specs-inferno/intents/alpha/work-items/a-one.md"]
      .map((file) => fs.readFileSync(path.join(root, file), "utf8"))];

    const refused = integrate(fixture);

    assert.equal(refused.code, 2, refused.out + refused.err);
    assert.match(refused.err, new RegExp(`^ERROR \\[TREE_BUSY\\] the fold of ${git(root, ["rev-parse", "--short", "side"])} is open in this tree${unmerged ? ", unmerged in docs/b\\.md" : ""}, ` +
      `so nothing was completed, and each check that passed keeps its proof: ${unmerged ? "resolve it so both sides' goals survive, commit it"
        : "nothing of it stands in the index, and a commit records it as merged all the same\\. Run git merge --quit and fold again, or, where you chose your own side of every change, commit it"}` +
      ", then run\\.cjs integrate --item a-one --detach --tree "));
    assert.equal(git(root, ["rev-parse", "HEAD"]), head);
    assert.equal(fs.readFileSync(path.join(root, ".specs-inferno/state.yaml"), "utf8"), ledger);
    assert.equal(fs.readFileSync(path.join(root, ".specs-inferno/intents/alpha/work-items/a-one.md"), "utf8"), spec);

    write(root, "docs/b.md", "both\n");
    git(root, ["add", "docs/b.md"]);
    git(root, ["commit", "-qm", "the fold, resolved"]);
    const calls = asPrinted(fixture, refused.err, "integrate --item");
    for (const call of calls) assert.equal(call.code, 0, call.out + call.err);
    const landed = calls.pop();
    assert.match(landed.out, /^GREEN \d+s node \S+beside\.cjs \(unchanged since /m, "its proof stood");
    assert.deepEqual(committed(fixture), [".specs-inferno/intents/alpha/work-items/a-one.md", ".specs-inferno/state.yaml"]);
  }
});
