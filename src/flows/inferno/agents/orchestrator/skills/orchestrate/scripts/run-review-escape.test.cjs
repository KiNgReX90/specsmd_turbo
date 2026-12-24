const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

// A host whose commit hook refuses a character cannot commit a review file that holds it raw, and a
// criterion that only that character can break owes a mutant that writes it. So the reviewer writes
// it as a code point escape, the mutant puts the character itself in the file it breaks, and every
// review file the runner writes back is ASCII.

const { git, run, write } = require("./review-fixture.cjs");
const { INTENT_REVIEW, REVIEW, STRONG_TWO, caughtTree, mutantRepo, proposal, read, record, withMutants } = require("./run-review-mutants-fixture.cjs");
const { sessionBatch, sessionTree } = require("./run-mutate-session-fixture.cjs");
const { dump } = require("./run-mutant-runs.cjs");
const { parseYaml } = require("./run-yaml.cjs");

const DASH = "\u2014";
const shown = (result) => result.out + result.err;
const isAscii = (text) => /^[\n -~]*$/.test(text);

/** A check that logs which file of the tree holds the character, and is red while one does. */
const FORBIDS = `"node checks/forbids.cjs"`;
const FORBIDS_SCRIPT = String.raw`'use strict';
const fs = require('fs');
const { execFileSync } = require('child_process');
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\n').filter(Boolean);
const held = files.filter((file) => fs.readFileSync(file, 'utf8').includes(String.fromCharCode(0x2014)));
fs.appendFileSync('../forbids.log', JSON.stringify(held) + '\n');
process.exit(held.length > 0 ? 1 : 0);
`;

/** Criterion 1 broken by the character the check forbids, `replace` as the reviewer writes it. */
const breaksOne = (replace) =>
  `  - criterion: 1\n    says: a reads one\n    file: src/a.ts\n    line: 1\n    find: "a = 1"\n    replace: "${replace}"\n    test: ${FORBIDS}\n    check: true\n`;

function host() {
  const fixture = mutantRepo({ files: { "checks/forbids.cjs": FORBIDS_SCRIPT } });
  const seen = () => fs.readFileSync(path.join(fixture.root, "../forbids.log"), "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
  return { fixture, seen };
}

test("dump writes a value outside ASCII as an escape, and it reads back as the same text", () => {
  const doc = { verdict: "fix", files: [`docs/${DASH}.md`], mutants: [{ find: "arc", replace: `a${DASH}b`, test: "npm test" }], findings: [{ evidence: `to \`${DASH}\` \u{1F600}\ttab` }] };
  const text = dump(doc);
  assert.match(text, /^ {4}replace: "a\\u2014b"$/m);
  assert.match(text, /^ {4}test: npm test$/m, "a plain value stays plain");
  assert.ok(isAscii(text), text);
  assert.deepEqual(parseYaml(text), doc);
});

test("a mutant that writes a character the host refuses is written as an escape, placed raw, caught, and recorded as an escape", () => {
  const { fixture, seen } = host();
  write(fixture.root, REVIEW, withMutants(breaksOne("a = 1; // \\u2014"), STRONG_TWO));

  const result = record(fixture);

  assert.equal(result.code, 0, shown(result));
  assert.match(result.out, /mutants: 2 ran, 2 caught, 0 survived, 0 without a verdict/);
  assert.deepEqual(seen(), [[], ["src/a.ts"]], "green on the tree as it is, red on the raw character in the broken file alone");
  const text = read(fixture.root, REVIEW);
  assert.ok(isAscii(text), text);
  assert.match(text, /^ {4}replace: "a = 1; \/\/ \\u2014"$/m);
  assert.equal(parseYaml(text).mutants[0].caught, "yes");
  assert.equal(read(fixture.root, "src/a.ts"), "export const a = 1;\nexport const a2 = 2;\n", "the line is put back");
  assert.equal(git(fixture.root, ["status", "--porcelain"]), "");
});

test("a mutant that survives repeats the character in its finding as an escape too", () => {
  const fixture = mutantRepo();
  write(fixture.root, REVIEW, withMutants(proposal(1), proposal(2, { line: 2, find: "a2 = 2", replace: "a2 = 2; // \\u2014", expect: "checks/two.expect" })));

  const result = record(fixture);

  assert.equal(result.code, 2, shown(result));
  const text = read(fixture.root, REVIEW);
  assert.ok(isAscii(text), text);
  assert.ok(parseYaml(text).findings[0].evidence.includes(`to \`a2 = 2; // ${DASH}\``), text);
});

test("a review the released flow recorded with the raw character reads as before, and its mutants still count", () => {
  const { fixture, tree } = caughtTree({}, withMutants(proposal(1, { replace: `a = '${DASH}'` }), STRONG_TWO));
  const recorded = read(tree, REVIEW).replaceAll("\\u2014", DASH);
  assert.ok(recorded.includes(DASH));
  write(tree, REVIEW, recorded);
  git(tree, ["commit", "-qam", "as the released flow recorded it"]);

  assert.equal(run(fixture, ["review", "--tree", tree]).code, 3);
  write(tree, INTENT_REVIEW, "verdict: clean\n");
  const intent = run(fixture, ["review", "--tree", tree, "--reviewer", "rev-2"]);

  assert.equal(intent.code, 0, shown(intent));
  assert.equal(parseYaml(read(tree, REVIEW)).mutants[0].replace, `a = '${DASH}'`);
});

test("the entries a batch prints to paste carry the character as an escape", (t) => {
  const f = sessionTree(t);
  const test = `test $(git grep -n '${DASH}' -- src | wc -l) -eq 0`;
  const result = sessionBatch(f, [{ criterion: `no ${DASH} is left`, file: "src/m.txt", line: 2, find: "beta = 2", replace: DASH, test, check: true }]);

  assert.equal(result.code, 0, shown(result));
  const pasted = result.out.slice(result.out.indexOf("  - criterion"));
  assert.ok(isAscii(pasted), pasted);
  assert.deepEqual(parseYaml(`mutants:\n${pasted}`).mutants, [{ criterion: `no ${DASH} is left`, test, caught: "yes" }]);
});
