const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

const { CONFIG, INTENT_TREE, STATE, git, repo, run, worktree, write } = require("./review-fixture.cjs");
const { CLEAN, QCLEAN, QUALITY, REVIEW, block, contractFix, host, ledger, qualityFix, shown } = require("./run-review-quality-fixture.cjs");

// A dispatch the orchestrator forwards prints whole. A plain answer is cut at 30 lines, which is
// right for a list and wrong here: the cut takes the end of the quality dispatch, so the lens
// judges against a part of the rule files it was owed. Whatever shortens that list afterwards, a
// session or its script, the record sees it: the quality file names the rule files its reviewer
// read, and one that leaves out a file its dispatch printed is refused, naming that file.

const SPEC = ".specs-inferno/intents/alpha/work-items/a-one.md";
const RULES = ["copy", "dashes", "file-size", "suppressions", "testing", "tooling"];
const ruleFile = (name) => `.specs-inferno/standards/${name}.md`;

/** A host config whose rule files `names` all reach `src/**`, and those files. */
function ruled(names, extra = "") {
  const block = names.map((name) => `  - file: ${name}.md\n    paths: ["src/**"]\n`).join("");
  return {
    config: `${CONFIG}standards:\n${block}${extra}`,
    files: Object.fromEntries(names.map((name) => [ruleFile(name), `# ${name}\n\n## Rule\n\nPlain and short.\n`])),
  };
}

const named = (names) => `standards: [${names.map(ruleFile).join(", ")}]\n`;

/** The spec of a-one with `count` acceptance criteria, committed in the tree. */
function criteria(tree, count) {
  const list = Array.from({ length: count }, (_, at) => `- [ ] gift card rule ${at + 1} holds at the till`).join("\n");
  const text = fs.readFileSync(path.join(tree, SPEC), "utf8");
  write(tree, SPEC, text.replace("## Execution Manifest", `## Acceptance Criteria\n\n${list}\n\n## Execution Manifest`));
  git(tree, ["commit", "-qam", "the criteria"]);
}

const standardsOf = (lens) => lens.filter((line) => line.startsWith("  standards ")).map((line) => line.slice("  standards ".length));

// --- printed whole --------------------------------------------------------------------

test("the first review of an item with twenty criteria and six rule files prints both dispatches whole", () => {
  const h = host(ruled(RULES));
  criteria(h.tree, 20);

  const result = h.review();

  assert.equal(result.code, 3, shown(result));
  assert.doesNotMatch(result.out, /more lines/);
  const contract = block(result.out, "specsmd-inferno-reviewer");
  assert.equal(contract.at(-1), `  write ${path.join(h.tree, REVIEW)}`);
  const lens = block(result.out, "specsmd-inferno-reviewer-quality");
  assert.deepEqual(standardsOf(lens), RULES.map(ruleFile));
  assert.equal(lens.at(-1), `  write ${path.join(h.tree, QUALITY)}`);
  const lines = result.out.trimEnd().split("\n");
  assert.ok(lines.length > 30, "the answer is longer than a plain one may be");
  const after = lines.slice(lines.indexOf(lens.at(-1)) + 1);
  assert.match(after[0], /^send both dispatches in one message/);
  assert.match(after[1], /^record only once \S+ \S+run\.cjs integrate --wait /);
  assert.match(after[2], /^then run\.cjs review --item a-one --reviewer <agent-id> --quality-reviewer <quality-agent-id> --detach /);
});

test("the record prints a lens it still waits for whole, called in the foreground and through --detach and --wait", () => {
  const h = host(ruled(RULES));
  criteria(h.tree, 30);
  assert.equal(h.review().code, 3);
  write(h.tree, QUALITY, QCLEAN + named(RULES));
  const whole = (result) => {
    assert.equal(result.code, 3, shown(result));
    assert.doesNotMatch(result.out, /more lines/);
    const lens = block(result.out, "specsmd-inferno-reviewer");
    // A range printed again closes with what its reader writes about it.
    assert.equal(lens.at(-2), `  write ${path.join(h.tree, REVIEW)}`);
    assert.match(lens.at(-1), /^ {2}read \w+\.\.\w+: write read: /);
    assert.match(result.out.trimEnd().split("\n").at(-1), /^then run\.cjs review --item a-one --reviewer /);
  };
  whole(h.review());
  const started = h.review(["--detach"]);
  assert.equal(started.code, 0, shown(started));
  whole(h.at(["review", "--item", "a-one", "--wait", "--minutes", "1"]));
});

test("the intent review's dispatch prints whole past thirty lines", () => {
  const put = Array.from({ length: 31 }, (_, at) => `      - id: later-${at + 1}
        title: "Later ${at + 1}"
        kind: behavior
        status: deferred
        deferred_reason: "waits for the gift card plan"
        depends_on: []
`).join("");
  const fixture = repo({ state: STATE + put });
  const tree = worktree(fixture, INTENT_TREE);
  write(tree, ".specs-inferno/intents/alpha/scan.yaml", "lines: []\n");
  write(tree, "src/a.ts", "export const a = 2;\n");
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "built"]);

  const result = run(fixture, ["review", "--tree", tree]);

  assert.equal(result.code, 3, shown(result));
  assert.doesNotMatch(result.out, /more lines/);
  const lens = block(result.out, "specsmd-inferno-reviewer");
  assert.equal(lens.filter((line) => line.startsWith("  deferred ")).length, 31);
  assert.equal(lens.at(-1), `  write ${path.join(tree, ".specs-inferno/intents/alpha/review.yaml")}`);
  assert.match(result.out.trimEnd().split("\n").at(-1), /^then run\.cjs review --reviewer <agent-id> --detach /);
});

// --- the rule files a quality review read ------------------------------------------------

const THREE = ["copy", "dashes", "testing"];

test("a quality file that leaves out a rule file its dispatch printed is refused by name, and nothing is recorded", () => {
  const h = host(ruled(THREE));
  const owed = h.review();
  assert.match(block(owed.out, "specsmd-inferno-reviewer-quality").join("\n"), /^ {2}name under standards: in the file each rule file above /m);
  write(h.tree, REVIEW, CLEAN);
  const before = git(h.tree, ["rev-parse", "HEAD"]);
  for (const [body, missing] of [[QCLEAN + named(["copy", "dashes"]), ["testing"]], [QCLEAN, THREE], [`${QCLEAN}standards: []\n`, THREE]]) {
    write(h.tree, QUALITY, body);
    const refused = h.review();
    assert.equal(refused.code, 2, shown(refused));
    const files = missing.map((name) => ruleFile(name).replace(/\./g, "\\.")).join(", ");
    assert.match(refused.err, new RegExp(`BAD_REVIEW.*quality/a-one\\.yaml: standards leaves out ${files}, which `));
    assert.doesNotMatch(ledger(h.tree), /review:/);
    assert.equal(git(h.tree, ["rev-parse", "HEAD"]), before);
  }

  write(h.tree, QUALITY, QCLEAN + named(THREE));
  const recorded = h.review();
  assert.equal(recorded.code, 0, shown(recorded));
  assert.match(fs.readFileSync(path.join(h.tree, QUALITY), "utf8"), /^standards: \[\.specs-inferno\/standards\/copy\.md, /m);
  const integrated = h.at(["integrate", "--item", "a-one"]);
  assert.equal(integrated.code, 0, `a recorded file with the key reads on: ${shown(integrated)}`);
});

test("standards is a list of paths, and one that is not is refused", () => {
  const h = host(ruled(THREE));
  assert.equal(h.review().code, 3);
  write(h.tree, REVIEW, CLEAN);
  for (const body of [`standards: ${ruleFile("copy")}\n`, "standards:\n  - file: copy.md\n"]) {
    write(h.tree, QUALITY, QCLEAN + body);
    const refused = h.review();
    assert.equal(refused.code, 2, shown(refused));
    assert.match(refused.err, /BAD_REVIEW.*quality\/a-one\.yaml: standards (must be a list|holds the paths of rule files only)/);
  }
});

test("a delta round is held to the rule files of its own dispatch", () => {
  const docs = `  - file: docs.md\n    paths: ["docs/**"]\n`;
  const options = ruled(["copy"], docs);
  options.files[ruleFile("docs")] = "# docs\n";
  const h = host({ ...options, change: { "src/a.ts": "export const a = 2;\n", "docs/a.md": "how a reads\n" }, editable: ["src/a.ts", "docs/a.md"] });
  assert.deepEqual(standardsOf(block(h.review().out, "specsmd-inferno-reviewer-quality")), ["copy", "docs"].map(ruleFile));
  write(h.tree, REVIEW, contractFix("major"));
  write(h.tree, QUALITY, qualityFix("major") + named(["copy", "docs"]));
  assert.equal(h.review().code, 2);
  assert.match(ledger(h.tree), /review: fix/);
  write(h.tree, "src/a.ts", "export const a = 4;\n");
  git(h.tree, ["commit", "-qam", "the fix"]);

  const delta = block(h.review().out, "specsmd-inferno-reviewer-quality");
  assert.deepEqual(standardsOf(delta), [ruleFile("copy")]);
  const range = /^ {2}range (\S+)/m.exec(delta.join("\n"))[1];
  write(h.tree, REVIEW, `${CLEAN}read: ${range}\n`);
  write(h.tree, QUALITY, `${QCLEAN}read: ${range}\n`);
  const refused = h.review();
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, /standards leaves out \.specs-inferno\/standards\/copy\.md, which /);
  write(h.tree, QUALITY, `${QCLEAN}${named(["copy"])}read: ${range}\n`);
  assert.equal(h.review().code, 0, "the first round's docs.md is not owed again");
});

test("of a dispatch printed twice, the print the lens names under read counts, else the first one", () => {
  for (const [reads, missing] of [[false, null], [true, "dashes"]]) {
    const options = ruled(["copy"]);
    options.files[ruleFile("dashes")] = "# dashes\n";
    const h = host(options);
    assert.equal(h.review().code, 3);
    write(h.tree, ".specs-inferno/config.yaml", ruled(["copy", "dashes"]).config);
    git(h.tree, ["commit", "-qam", "the host adds a rule file"]);
    const second = block(h.review().out, "specsmd-inferno-reviewer-quality");
    assert.deepEqual(standardsOf(second), ["copy", "dashes"].map(ruleFile));
    const range = /^ {2}range (\S+)/m.exec(second.join("\n"))[1];
    write(h.tree, REVIEW, CLEAN);
    write(h.tree, QUALITY, `${QCLEAN}${named(["copy"])}${reads ? `read: ${range}\n` : ""}`);
    const result = h.review();
    assert.equal(result.code, missing ? 2 : 0, shown(result));
    if (missing) assert.match(result.err, /standards leaves out \.specs-inferno\/standards\/dashes\.md, which /);
  }
});

test("a lens the waiting record sends again is held to the rule files of that print when it names it", () => {
  const options = ruled(["copy"]);
  options.files[ruleFile("dashes")] = "# dashes\n";
  const h = host(options);
  assert.equal(h.review().code, 3);
  write(h.tree, ".specs-inferno/config.yaml", ruled(["copy", "dashes"]).config);
  git(h.tree, ["commit", "-qam", "the host adds a rule file"]);
  write(h.tree, REVIEW, CLEAN);
  const again = block(h.review().out, "specsmd-inferno-reviewer-quality");
  assert.deepEqual(standardsOf(again), ["copy", "dashes"].map(ruleFile));
  write(h.tree, QUALITY, `${QCLEAN}${named(["copy"])}read: ${/^ {2}range (\S+)/m.exec(again.join("\n"))[1]}\n`);
  const refused = h.review();
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, /standards leaves out \.specs-inferno\/standards\/dashes\.md, which /);
});

test("a dispatch noted before the notes held rule files asks its quality file for none", () => {
  const h = host(ruled(THREE));
  assert.equal(h.review().code, 3);
  const cache = path.join(h.fixture.cache, "specsmd-inferno", path.basename(h.fixture.root));
  const file = path.join(cache, "review-lenses", "alpha", "a-one.json");
  const note = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.deepEqual(note.ranges.map((one) => one.standards), [undefined, THREE.map(ruleFile)]);
  write(cache, "review-lenses/alpha/a-one.json", JSON.stringify({ ...note, ranges: note.ranges.map(({ standards, ...one }) => one) }));
  write(h.tree, REVIEW, CLEAN);
  write(h.tree, QUALITY, QCLEAN);
  const recorded = h.review();
  assert.equal(recorded.code, 0, shown(recorded));
});
