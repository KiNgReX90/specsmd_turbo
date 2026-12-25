const assert = require("node:assert/strict");
const test = require("node:test");

// A criterion whose instrument is a count, "`git grep -n X -- src | wc -l` shows 1", may carry a gate
// mark whose gate never runs that count, and then nothing after the builder ever counts again. So the
// plan lint refuses the mark, the intent review takes it for nothing, and the proof is a check mutant,
// which may break a comment line, the very line a count of citations reads.

const { CONFIG, git, run, write } = require("./review-fixture.cjs");
const { INTENT_REVIEW } = require("./run-review-mutants-fixture.cjs");
const { FIRST_AND_THIRD, GATE, MARKED, SPEC, aOne, intentReview, itemReviewed, lint, planned, shown } = require("./run-criterion-marks-fixture.cjs");
const { countCheck, countSpans, unrunCount } = require("./run-criterion-count.cjs");

const SPAN = "git grep -n 'docs/b.md' -- src | wc -l";
const COUNT = `\`${SPAN}\` shows 1`;
const CHECK = `test "$(${SPAN})" -eq 1`;
const PROOF = `a check mutant whose test is test "$(${SPAN})" -eq <n>`;
const findings = (result) => result.out.split("\n").filter((line) => line.startsWith("FINDING "));

/** The plan with criterion 2 as given, and src/a.ts citing docs/b.md on a comment line or a code line. */
function cited(second, citation) {
  const { fixture, tree } = planned(second);
  write(tree, "src/a.ts", `export const a = 1;\nexport const a2 = 2;\n${citation}\n`);
  git(tree, ["commit", "-qam", "a-one cites the notes"]);
  return { fixture, tree };
}

/** The intent's config with a finalize command that runs the count itself. */
function counting(tree, command) {
  write(tree, ".specs-inferno/config.yaml", CONFIG.replace("verification:\n", `verification:\n  finalize:\n    - ${GATE}\n    - ${JSON.stringify(command)}\n`));
  git(tree, ["commit", "-qam", "the gate counts"]);
}

/** Record a pending intent review again, written anew after a refusal. */
function again(fixture, tree, body) {
  write(tree, INTENT_REVIEW, body);
  return run(fixture, ["review", "--tree", tree, "--reviewer", "rev-1"]);
}

const checkMutant = (line, { test: command = CHECK } = {}) =>
  `  - criterion: a-one:2\n    file: src/a.ts\n    line: ${line}\n    find: "docs/b.md"\n    replace: "docs/c.md"\n` +
  `    test: ${JSON.stringify(command)}\n    check: true\n`;

test("a gate mark on a count is a plan lint finding: no gate runs the count, beside a test the gate runs too", () => {
  for (const text of [COUNT, `${COUNT}, and \`node checks/has.cjs checks/two.expect\` passes`]) {
    const { fixture, tree } = planned(`${text} (gate: ${GATE})`);
    const result = lint(fixture, tree);
    assert.equal(result.code, 2, shown(result));
    assert.deepEqual(findings(result), [`FINDING a-one: acceptance criterion 2 counts with ${SPAN}, which (gate: ${GATE}) never runs: ` +
      `leave the mark off, and its review proves the count with ${PROOF}`]);
  }
});

test("a mark on a criterion the gate runs, a count with no mark, and a mark whose own command runs the count stay clean in the plan lint", () => {
  for (const text of [MARKED, COUNT]) {
    const { fixture, tree } = planned(text);
    const result = lint(fixture, tree);
    assert.equal(result.code, 0, shown(result));
  }
  const { fixture, tree } = planned(`${COUNT} (gate: ${CHECK})`);
  counting(tree, CHECK);
  const result = lint(fixture, tree);
  assert.equal(result.code, 0, shown(result));
});

test("a gate mark on a count proves nothing at the intent review, one added in a commit of its spec alone included", () => {
  const owed = `a-one owes a caught mutant or a checked pin for criteria 2 "${COUNT} (gate: ${GATE})" ` +
    `(its gate mark names ${GATE}, which never runs its count ${SPAN}: propose ${PROOF}, with check: true). Propose one mutant`;
  const marked = cited(`${COUNT} (gate: ${GATE})`, "export const notes = 'docs/b.md';");
  itemReviewed(marked.fixture, marked.tree);
  const refused = intentReview(marked.fixture, marked.tree, FIRST_AND_THIRD);
  assert.equal(refused.code, 2, shown(refused));
  assert.ok(refused.err.includes(owed), shown(refused));

  const later = cited(COUNT, "export const notes = 'docs/b.md';");
  itemReviewed(later.fixture, later.tree);
  write(later.tree, SPEC, aOne(`${COUNT} (gate: ${GATE})`));
  git(later.tree, ["commit", "-qam", "a mark on the count, in a commit of its spec alone"]);
  const alone = intentReview(later.fixture, later.tree, FIRST_AND_THIRD);
  assert.equal(alone.code, 2, shown(alone));
  assert.ok(alone.err.includes(owed), shown(alone));

  const proven = again(later.fixture, later.tree, `${FIRST_AND_THIRD}${checkMutant(3)}`);
  assert.equal(proven.code, 0, `its check mutant proves it, the mark left as it is: ${shown(proven)}`);
});

// The plan lint leaves an item a builder took alone, so the intent review is what still holds these.
test("a count beside a gate mark and a look at a picture pass the lint once a builder took the item, and the intent review owes both a proof", () => {
  for (const text of [`${COUNT} (gate: ${GATE})`, "the notes read as `mockups/notes.png` draws them"]) {
    const { fixture, tree } = cited(text, "export const notes = 'docs/b.md';");
    assert.equal(findings(lint(fixture, tree)).length, 1, text);
    itemReviewed(fixture, tree);
    const passed = lint(fixture, tree);
    assert.equal(passed.code, 0, shown(passed));
    const refused = intentReview(fixture, tree, FIRST_AND_THIRD);
    assert.equal(refused.code, 2, shown(refused));
    assert.ok(refused.err.includes(`a-one owes a caught mutant or a checked pin for criteria 2 "${text}"`), shown(refused));
  }
});

test("a mark whose own command runs the count proves it at the intent review", () => {
  const { fixture, tree } = cited(`${COUNT} (gate: ${CHECK})`, "export const notes = 'docs/b.md';");
  counting(tree, CHECK);
  itemReviewed(fixture, tree);
  const result = intentReview(fixture, tree, FIRST_AND_THIRD);
  assert.equal(result.code, 0, shown(result));
});

test("a check mutant may break a comment line, since a check reads the text, and one whose test is a runner may not", () => {
  const { fixture, tree } = cited(COUNT, "// the notes live in docs/b.md");
  itemReviewed(fixture, tree);
  const runner = `${FIRST_AND_THIRD}${checkMutant(3, { test: "node --test checks/two.test.cjs" })}`;
  const scripted = `${FIRST_AND_THIRD}${checkMutant(3, { test: `${CHECK} && npm test` })}`;
  for (const refused of [intentReview(fixture, tree, runner), again(fixture, tree, scripted)]) {
    assert.equal(refused.code, 2, shown(refused));
    assert.match(refused.err, /mutants entry 3 breaks src\/a\.ts:3, a line that opens with the comment marker \/\/, so no test can tell; propose a mutant on a line that runs, or a plain check that reads the text, with check: true/);
  }
  const result = again(fixture, tree, `${FIRST_AND_THIRD}${checkMutant(3)}`);
  assert.equal(result.code, 0, shown(result));
});

test("a count is a pipe to wc -l, a grep's count and a rev-list's, and nothing that only looks like one", () => {
  for (const span of [
    SPAN, "ls test | wc -l", "ls test |wc --lines", "grep -c 'x' src/a.ts", "grep -rc x src", "grep -n -c x src/a.ts", "git grep -c x -- src",
    "git -C app grep --count x", "rg --count-matches x", "rg -c x src", "egrep -c x src/a.ts", "git rev-list --count main..HEAD",
    'test "$(grep -c "x" src/a.ts)" -eq 8', "grep -n 'a|b' src/a.ts | wc -l",
  ]) assert.deepEqual(countSpans(`\`${span}\` shows 1`), [span], span);
  for (const span of [
    "wc -l src/a.ts", "git ls-files | xargs wc -l", "git ls-files | wc -c", "grep -C 3 x src/a.ts", "grep --color=always x src/a.ts", "grep -n x src/a.ts",
    "grep -n ' -c ' src/a.ts", 'grep -n "piped | wc -l" docs/b.md', "node --test --count=2", "go test -count=1 ./...", "pgrep -c node", "test/count.test.ts",
    "git log --count", "grep -n x src/a.ts; node -c src/a.ts",
  ]) assert.deepEqual(countSpans(`\`${span}\` shows 1`), [], span);
  assert.deepEqual(countSpans("a grep -c of the names, piped to wc -l"), [], "a count outside a code span names no command");
});

test("a mark's own command runs a count only when it holds it whole, whatever its spaces, as a finalize, an integrate or a lane command", () => {
  const config = (command) => ({ verification: { finalize: ["npm run check"], integrate: [command], smoke: { command, scope: ["src/**"] } } });
  const text = (name) => `\`grep -c x src/a.ts\` shows 1 (gate: ${name})`;
  const own = 'test "$(grep -c  x src/a.ts)" -eq 1';
  assert.equal(unrunCount(text(own), config(own)), null);
  assert.equal(unrunCount(text("verification.smoke"), config(own)), null);
  assert.equal(unrunCount(text("npm run check"), config(own)), "grep -c x src/a.ts");
  const longer = 'test "$(grep -c x src/a.tsx)" -eq 1';
  assert.equal(unrunCount(text(longer), config(longer)), "grep -c x src/a.ts");
  assert.equal(unrunCount("`grep -c x src/a.ts` shows 1", config(own)), null, "a criterion with no mark");
  assert.equal(unrunCount(`\`grep -c x src/a.ts\` shows 1 and \`ls src | wc -l\` shows 2 (gate: ${own})`, config(own)), "ls src | wc -l", "the second count is one nobody runs");
});

test("the check it names is the count as an exit code, a check already written as one stays, and a grep's own count says how to count over files", () => {
  const PER_FILE = "; a git grep -c, and a grep -c over several files, prints a count per file: drop the -c and pipe that grep to wc -l";
  assert.equal(countCheck("ls test | wc -l"), 'a check mutant whose test is test "$(ls test | wc -l)" -eq <n>');
  assert.equal(countCheck("git grep -c x -- src"), `a check mutant whose test is test "$(git grep -c x -- src)" -eq <n>${PER_FILE}`);
  assert.equal(countCheck('test "$(ls test | wc -l)" -eq 6'), 'a check mutant whose test is test "$(ls test | wc -l)" -eq 6');
});
