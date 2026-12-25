const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

const { git, repo, write } = require("./review-fixture.cjs");
const { locate } = require("./run-mutant-runs.cjs");
const { runLines } = require("./run-mutant-line.cjs");

// The line a caught mutant ran on, carried to HEAD by the diff since the commit its run read it at (`at`).
// There it counts. Its find on any other line, whatever its text, is a place no run of it judged, which
// `locate` names under `strayed`, and a find that only a test file holds is no place at all.

const REVIEW = ".specs-inferno/intents/alpha/reviews/a-one.yaml";
const ROWS = ["const rows = [", "  { of: 'card', box: 'small' },", "  { of: 'plate', box: 'large' },", "  { of: 'board', box: 'small' },", "];"];
const CARD = { criterion: "1", file: "src/rows.ts", line: "2", find: "box: 'small'", replace: "box: 'none'", test: "node checks/card.cjs", caught: "yes" };
const text = (lines) => `${lines.join("\n")}\n`;

/** Commit `files` in `tree`, a null body removing one, and name the commit. */
function commit(tree, files, message = "a change") {
  for (const [rel, body] of Object.entries(files)) {
    if (body === null) fs.rmSync(path.join(tree, rel));
    else write(tree, rel, body);
  }
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", message]);
  return git(tree, ["rev-parse", "HEAD"]);
}

/** A host whose rows stand, a review of them on record, and the commit a mutant of them ran on. */
function rows() {
  const tree = repo().root;
  const at = commit(tree, { "src/rows.ts": text(ROWS) });
  commit(tree, { [REVIEW]: "item: a-one\nverdict: clean\n" }, "the review");
  return { tree, at, entry: { ...CARD, at } };
}

test("a line the diff since its run carries is the entry's place, whatever its old number holds", () => {
  const { tree, entry } = rows();
  assert.deepEqual(locate(tree, entry), { line: "2" });
  // Two lines above it: the row now at its old number holds nothing, the board's row two further holds the find too.
  commit(tree, { "src/rows.ts": text(["// the rows", "// of the shop", ...ROWS]) });
  assert.deepEqual(locate(tree, entry, () => assert.fail("its own line stands")), { line: "4" });
  // The board's row moves to the card's old number: the diff still names the card's own row.
  commit(tree, { "src/rows.ts": text([ROWS[0], ROWS[3], ROWS[1], ROWS[2], ROWS[4]]) });
  assert.deepEqual(locate(tree, entry), { line: "3" });
});

test("a line a fold of the base shifted is carried like any other", () => {
  const { tree, entry } = rows();
  const own = git(tree, ["rev-parse", "--abbrev-ref", "HEAD"]);
  git(tree, ["checkout", "-qb", "base", entry.at]);
  commit(tree, { "src/rows.ts": text(["// from the base", ...ROWS]) });
  git(tree, ["checkout", "-q", own]);
  commit(tree, { "docs/b.md": "beside it\n" });
  git(tree, ["merge", "-q", "--no-edit", "base"]);
  assert.deepEqual(locate(tree, entry), { line: "3" });
});

test("a find on a line the diff does not carry it to is where no run judged it: another row, its own number rewritten, another file", () => {
  const { tree, entry } = rows();
  commit(tree, { "src/rows.ts": text([ROWS[0], ROWS[2], ROWS[3], ROWS[4]]) }, "the card's row leaves");
  assert.deepEqual(locate(tree, entry), { line: "3", strayed: "src/rows.ts:3" });
  commit(tree, { "src/rows.ts": text([ROWS[0], "  { of: 'gift card', box: 'small' },", ROWS[2], ROWS[4]]) }, "the card's row rewritten in place");
  assert.deepEqual(locate(tree, entry), { line: "2", strayed: "src/rows.ts:2, rewritten since its run" });
  commit(tree, { "src/rows.ts": "export * from './card';\n", "src/card.ts": "const card = { box: 'small' };\n" }, "the row moves out");
  assert.deepEqual(locate(tree, entry, () => ["src/rows.ts", "src/card.ts"]), { file: "src/card.ts", line: "1", strayed: "src/card.ts:1" });
  // One still to run is placed the same way, and no run is behind it to stray from.
  assert.deepEqual(locate(tree, { ...entry, caught: undefined }, () => ["src/card.ts"]), { file: "src/card.ts", line: "1" });
});

test("a find is never followed into a test file, unless its own file is one", () => {
  const { tree, entry } = rows();
  commit(tree, { "src/rows.ts": "export * from './card';\n", "src/rows.test.ts": "ok(html, \"box: 'small'\");\n", "src/card.ts": "const card = {};\n" });
  const files = () => ["src/rows.test.ts", "src/card.ts"];
  assert.deepEqual(locate(tree, entry, files), {
    why: "src/rows.ts:2 changed, and find no longer marks one line of it; src/rows.test.ts:1 of a test file holds it, where a run breaks the test and not the code",
  });
  commit(tree, { "src/card.ts": "const card = { box: 'small' };\n" });
  assert.deepEqual(locate(tree, entry, files), { file: "src/card.ts", line: "1", strayed: "src/card.ts:1" }, "the test's line is no second place");
  const inTest = { ...entry, file: "src/shop.test.ts", line: "1", at: commit(tree, { "src/shop.test.ts": "ok(\"box: 'small'\");\n" }) };
  commit(tree, { "src/shop.test.ts": "ok(1);\n", "src/card.ts": "const card = {};\n" });
  assert.deepEqual(locate(tree, inTest, files), { file: "src/rows.test.ts", line: "1", strayed: "src/rows.test.ts:1" });
});

test("an entry recorded before at takes the newest commit of its review file that holds its find on its line, and keeps one it has", () => {
  const { tree, entry } = rows();
  const old = { ...entry, at: undefined };
  const reviewed = git(tree, ["rev-parse", "HEAD"]);
  assert.equal(runLines(tree, REVIEW).based(old).at, reviewed);
  assert.equal(runLines(tree, REVIEW).based(entry).at, entry.at, "its own stays");
  commit(tree, { "src/rows.ts": text(["", "// a line above", ...ROWS]) });
  commit(tree, { [REVIEW]: "item: a-one\nverdict: clean\nfiles: []\n" }, "the next review");
  assert.equal(runLines(tree, REVIEW).based(old).at, reviewed, "the last record's tree holds it on another line");
  assert.deepEqual(locate(tree, runLines(tree, REVIEW).based(old)), { line: "4" });
  // A commit this clone does not hold tells nothing.
  assert.equal(runLines(tree, REVIEW).based({ ...entry, at: "0".repeat(40) }).at, reviewed);
  // Two records hold it on its line, the first on the card's row and the second on the one that took its place.
  const twice = rows().tree;
  commit(twice, { "src/rows.ts": text([ROWS[0], "  { of: 'gift card', box: 'small' },", ...ROWS.slice(2)]) });
  const last = commit(twice, { [REVIEW]: "item: a-one\nverdict: clean\nfiles: []\n" }, "the next review");
  assert.equal(runLines(twice, REVIEW).based(old).at, last);
});

test("an entry recorded before at on a file that opens with a blank line is read at its own number", () => {
  const { tree, entry } = rows();
  commit(tree, { "src/rows.ts": text(["", ...ROWS]) });
  const last = commit(tree, { [REVIEW]: "item: a-one\nverdict: clean\nfiles: []\n" }, "the next review");
  assert.equal(runLines(tree, REVIEW).based({ ...entry, line: "3", at: undefined }).at, last);
});

test("an entry whose line no record of its review held has no commit, so it stands nowhere without a run", () => {
  const { tree, entry } = rows();
  const wrong = { ...entry, line: "3", find: "of: 'card'", at: undefined };
  assert.equal(runLines(tree, REVIEW).based(wrong).at, undefined);
  assert.deepEqual(locate(tree, runLines(tree, REVIEW).based(wrong)), { line: "2", strayed: "src/rows.ts:2" });
  for (const unread of [{ ...entry, at: undefined, caught: undefined }, { criterion: "1", test: "npm test", caught: "yes" }]) {
    assert.deepEqual(runLines(tree, REVIEW).based(unread), unread, "one that never ran, and one that names no line, are left as they are");
  }
});
