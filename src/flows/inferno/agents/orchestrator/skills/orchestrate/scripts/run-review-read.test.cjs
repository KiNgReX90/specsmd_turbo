const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

const { git, write } = require("./review-fixture.cjs");
const { writeFile } = require("./test-write.cjs");
const { CLEAN, QCLEAN, QUALITY, REVIEW, block, contractFix, host, ledger, qualityFix, shown } = require("./run-review-quality-fixture.cjs");

// The record stamps the commit its reviewer read, the end of the range the dispatch printed, never
// HEAD at record time. A correction committed between the dispatch and the record then lies after
// the stamp: the record says the change is read first, and the next review call owes the delta from
// the commit read, in every lens that was dispatched. The files hash is taken there too, so a review
// holds only for the bytes its reviewer read. A dispatch printed again stamps the end of the print each
// lens names under `read`, the older of the two, and for a lens that names none the oldest end printed
// since the last record. With no range noted the end a file names under `read` counts all the same, and
// with no such line the record stamps HEAD as before.

const head = (tree) => git(tree, ["rev-parse", "HEAD"]);
const read = (tree, rel) => fs.readFileSync(path.join(tree, rel), "utf8");
const commitOnly = (tree, rel, body, message) => {
  write(tree, rel, body);
  git(tree, ["add", "--", rel]);
  git(tree, ["commit", "-qm", message, "--", rel]);
  return head(tree);
};
/** The range a lens's dispatch block reads, from and to, and its paths. */
const rangeOf = (out, agent) => {
  const [, from, to, paths] = /^ {2}range ([0-9a-f]+)\.\.([0-9a-f]+) paths (.+)$/m.exec(block(out, agent).join("\n"));
  return { from, to, paths: paths.split(" ") };
};
const LENSES = ["specsmd-inferno-reviewer", "specsmd-inferno-reviewer-quality"];
const note = (h) => path.join(h.fixture.cache, "specsmd-inferno", "app", "review-lenses", "alpha", "a-one.json");

for (const severity of ["major", "minor"]) test(`a correction and another item's commit landing before the record of a ${severity} fix leave the stamp on the commit read, and the delta reads the correction in each lens`, () => {
  const h = host();
  assert.equal(h.review().code, 3);
  const readAt = head(h.tree);
  write(h.tree, REVIEW, contractFix(severity));
  write(h.tree, QUALITY, qualityFix(severity));
  const correction = commitOnly(h.tree, "src/a.ts", "export const a = 3;\n", "the correction");
  commitOnly(h.tree, "docs/b.md", "a-two's docs\n", "a-two's work");

  const recorded = h.review();

  assert.equal(recorded.code, 3, shown(recorded));
  assert.match(recorded.out, new RegExp(`^review a-one fix, recorded at ${readAt.slice(0, 7)}`, "m"));
  assert.match(recorded.out, /^FINDING AC1 the value reads two src\/a\.ts:1: /m);
  assert.doesNotMatch(recorded.out, /^next |dispatch-log/m, "no builder takes the findings before the correction is read");
  assert.match(recorded.out, new RegExp(`^then run\\.cjs review --item a-one --tree \\S+: the item changed after its reviewer read it at ` +
    `${readAt.slice(0, 7)}, and that change is read before a builder takes a finding$`, "m"));
  assert.match(ledger(h.tree), new RegExp(`review_commit: ${readAt}\\n`));
  for (const file of [REVIEW, QUALITY]) assert.match(read(h.tree, file), new RegExp(`^commit: ${readAt}$`, "m"));
  const landing = h.at(["integrate", "--item", "a-one"]);
  assert.notEqual(landing.code, 0, shown(landing));

  const delta = h.review();

  assert.equal(delta.code, 3, shown(delta));
  for (const agent of LENSES) {
    const range = rangeOf(delta.out, agent);
    assert.ok(readAt.startsWith(range.from), `${agent} reads from the commit read: ${range.from}`);
    assert.ok(git(h.tree, ["rev-list", `${range.from}..${range.to}`]).split("\n").includes(correction), `${agent}'s range holds the correction`);
    assert.deepEqual(range.paths, ["src/a.ts"]);
  }

  // The next record stamps the end of its own dispatch: the range of the round before is forgotten.
  const deltaAt = head(h.tree);
  write(h.tree, REVIEW, CLEAN);
  write(h.tree, QUALITY, QCLEAN);
  const clean = h.review();
  assert.equal(clean.code, 0, shown(clean));
  assert.match(ledger(h.tree), new RegExp(`review_commit: ${deltaAt}\\n`));
  assert.equal(h.at(["integrate", "--item", "a-one"]).code, 0, "and the clean delta lands the item");
});

test("a commit between the dispatch and the record that touches none of the item's paths owes nothing", () => {
  const h = host();
  assert.equal(h.review().code, 3);
  const readAt = head(h.tree);
  write(h.tree, REVIEW, contractFix("major"));
  write(h.tree, QUALITY, QCLEAN);
  commitOnly(h.tree, "docs/b.md", "a-two's docs\n", "a-two's work");

  const recorded = h.review();

  assert.equal(recorded.code, 2, shown(recorded));
  assert.match(recorded.out, /^next .*, then commit and run review again$/m, "the findings go to the builder the ladder names");
  assert.doesNotMatch(recorded.out, /changed after its reviewer read/);
  assert.match(ledger(h.tree), new RegExp(`review_commit: ${readAt}\\n`));
  const again = h.review();
  assert.equal(again.code, 2, shown(again));
  assert.match(again.out, new RegExp(`^review a-one fix for the current files \\(read at ${readAt.slice(0, 7)}\\)`, "m"));
});

test("a clean review whose listed file changed after its read is owed again and never lands", () => {
  const h = host();
  assert.equal(h.review().code, 3);
  const readAt = head(h.tree);
  write(h.tree, REVIEW, CLEAN);
  write(h.tree, QUALITY, QCLEAN);
  commitOnly(h.tree, "src/a.ts", "export const a = 5;\n", "a later change");

  const recorded = h.review(["--json"]);

  assert.equal(recorded.code, 3, shown(recorded));
  const payload = JSON.parse(recorded.out);
  assert.deepEqual([payload.ok, payload.verdict, payload.owed], [false, "clean", "review"]);
  const landing = h.at(["integrate", "--item", "a-one"]);
  assert.notEqual(landing.code, 0, shown(landing));
  assert.match(shown(landing), /a-one: a file it lists changed since its review/);
  const delta = h.review();
  assert.equal(delta.code, 3, shown(delta));
  assert.ok(readAt.startsWith(rangeOf(delta.out, LENSES[0]).from));
});

test("the record's line for a clean review read before a change says the change is read before the item lands", () => {
  const h = host();
  assert.equal(h.review().code, 3);
  const readAt = head(h.tree);
  write(h.tree, REVIEW, CLEAN);
  write(h.tree, QUALITY, QCLEAN);
  commitOnly(h.tree, "src/a.ts", "export const a = 5;\n", "a later change");
  const recorded = h.review();
  assert.equal(recorded.code, 3, shown(recorded));
  assert.match(recorded.out, new RegExp(`: the item changed after its reviewer read it at ${readAt.slice(0, 7)}, and that change is read before the item lands$`, "m"));
  assert.doesNotMatch(recorded.out, /integrate --item/);
});

test("a file of the item the review does not list, changed after the read, owes a fix review and a clean one its delta", () => {
  for (const [body, quality, before] of [[contractFix("major"), qualityFix("major"), "a builder takes a finding"], [CLEAN, QCLEAN, "the item lands"]]) {
    const h = host();
    assert.equal(h.review().code, 3);
    write(h.tree, REVIEW, body);
    write(h.tree, QUALITY, quality);
    // a-one owns src/a2.test.ts, which neither file lists: the usual answer to a criterion with no test.
    commitOnly(h.tree, "src/a2.test.ts", "// the missing test\n", "a new test of the item");

    const recorded = h.review();

    assert.equal(recorded.code, 3, shown(recorded));
    assert.match(recorded.out, new RegExp(`that change is read before ${before}$`, "m"));
    assert.doesNotMatch(recorded.out, /integrate --item/);
  }
});

test("a dispatch printed again with a newer end stamps the oldest end printed since the last record", () => {
  const h = host();
  assert.equal(h.review().code, 3);
  const first = head(h.tree);
  const second = commitOnly(h.tree, "src/a.ts", "export const a = 6;\n", "the builder's last commit");
  const again = h.review();
  assert.equal(again.code, 3, shown(again));
  assert.ok(second.startsWith(rangeOf(again.out, LENSES[0]).to), "the second print ends at the newer commit");
  write(h.tree, REVIEW, CLEAN);
  write(h.tree, QUALITY, QCLEAN);

  const recorded = h.review();

  assert.equal(recorded.code, 3, shown(recorded));
  assert.match(ledger(h.tree), new RegExp(`review_commit: ${first}\\n`));
  const delta = h.review();
  for (const agent of LENSES) {
    const range = rangeOf(delta.out, agent);
    assert.ok(first.startsWith(range.from), `${agent} reads from the oldest end: ${range.from}`);
    assert.ok(git(h.tree, ["rev-list", `${range.from}..${range.to}`]).split("\n").includes(second), `${agent}'s range holds the newer commit`);
  }
});

test("a record with no range noted, as for a dispatch the released flow printed or a cache someone removed, stamps HEAD as before", () => {
  for (const kept of [null, { lenses: ["contract", "quality"] }]) {
    const h = host();
    assert.equal(h.review().code, 3);
    if (kept) writeFile(note(h), `${JSON.stringify(kept)}\n`);
    else fs.rmSync(note(h));
    write(h.tree, REVIEW, CLEAN);
    write(h.tree, QUALITY, QCLEAN);
    const at = commitOnly(h.tree, "src/a.ts", "export const a = 7;\n", "a later change");

    const recorded = h.review();

    assert.equal(recorded.code, 0, shown(recorded));
    assert.match(ledger(h.tree), new RegExp(`review_commit: ${at}\\n`));
    assert.match(read(h.tree, QUALITY), new RegExp(`^commit: ${at}$`, "m"));
  }
});

/**
 * a-one's first review printed and its note gone, as when the session wrote the brief itself or another machine
 * printed it: the ends of its range as printed, and the full commit read. `kept` is a note that names no range.
 */
function unnoted(kept = null) {
  const h = host();
  const first = h.review();
  assert.equal(first.code, 3, shown(first));
  const { from, to } = rangeOf(first.out, LENSES[0]);
  if (kept) writeFile(note(h), `${JSON.stringify(kept)}\n`);
  else fs.rmSync(note(h));
  return { h, from, to, readAt: head(h.tree) };
}
/** Both lens files as `[contract, quality]`, each with the `read` line given for it, none for null. */
const wrote = (h, lines, bodies = [CLEAN, QCLEAN]) => [REVIEW, QUALITY].forEach((file, at) =>
  write(h.tree, file, `${bodies[at]}${lines[at] === null ? "" : `read: ${lines[at]}\n`}`));
const stamped = (h) => /review_commit: ([0-9a-f]+)/.exec(ledger(h.tree))[1];

test("a record with no range noted stamps the end its files name under read, and owes the delta over what came after it until that is read", () => {
  for (const kept of [null, { lenses: ["contract", "quality"] }]) {
    const { h, from, to, readAt } = unnoted(kept);
    wrote(h, [`${from}..${to}`, `${from}..${to}`]);
    const late = commitOnly(h.tree, "src/a.ts", "export const a = 7;\n", "a later change");

    const recorded = h.review();

    assert.equal(recorded.code, 3, shown(recorded));
    assert.match(recorded.out, new RegExp(`the item changed after its reviewer read it at ${readAt.slice(0, 7)}, and that change is read before the item lands$`, "m"));
    assert.equal(stamped(h), readAt);
    for (const file of [REVIEW, QUALITY]) assert.match(read(h.tree, file), new RegExp(`^commit: ${readAt}$`, "m"));
    assert.notEqual(h.at(["integrate", "--item", "a-one"]).code, 0);
    const owed = h.review();
    assert.equal(owed.code, 3, shown(owed));
    const delta = rangeOf(owed.out, LENSES[0]);
    assert.ok(readAt.startsWith(delta.from), "the delta starts at the commit read");
    assert.ok(git(h.tree, ["rev-list", `${delta.from}..${delta.to}`]).split("\n").includes(late), "and holds the later change");

    // The delta's own files name its range, from the last stamp on. Its print noted or gone again, the record holds and owes nothing.
    const deltaAt = head(h.tree);
    if (kept) fs.rmSync(note(h));
    wrote(h, [0, 1].map(() => `${delta.from}..${delta.to}`));
    commitOnly(h.tree, "docs/b.md", "a-two's docs\n", "a-two's work");
    const clean = h.review();
    assert.equal(clean.code, 0, shown(clean));
    assert.equal(stamped(h), deltaAt);
    assert.equal(h.review().code, 0, "the same delta is not owed again");
    const landed = h.at(["integrate", "--item", "a-one"]);
    assert.equal(landed.code, 0, shown(landed));
  }
});

test("a delta recorded with no range noted that kept the read line of the round before is stamped there, and its delta is printed and held", () => {
  const { h, from, to, readAt } = unnoted();
  const line = `${from}..${to}`;
  wrote(h, [line, line], [contractFix("major"), qualityFix("major")]);
  assert.equal(h.review().code, 2);
  commitOnly(h.tree, "src/a.ts", "export const a = 3;\n", "the correction");
  wrote(h, [line, line]);

  const recorded = h.review();

  assert.equal(recorded.code, 3, shown(recorded));
  assert.equal(stamped(h), readAt);
  const owed = h.review();
  assert.equal(owed.code, 3, shown(owed));
  const delta = rangeOf(owed.out, LENSES[0]);
  const deltaAt = head(h.tree);
  wrote(h, [line, line]);
  const refused = h.review();
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, /its dispatch printed [0-9a-f.]+: write the range it printed/);
  wrote(h, [0, 1].map(() => `${delta.from}..${delta.to}`));
  assert.equal(h.review().code, 0);
  assert.equal(stamped(h), deltaAt);
});

test("with no range noted the older of the ends two lenses name is stamped, and a lens that names none this clone holds leaves it to the other", () => {
  for (const [contract, quality] of [["later", "first"], ["first", "later"], ["first", null], [null, "first"], ["unknown", "first"]]) {
    const { h, from, to, readAt } = unnoted();
    const later = commitOnly(h.tree, "src/a.ts", "export const a = 6;\n", "the builder's last commit");
    const lines = { first: `${from}..${to}`, later: `${from}..${later}`, unknown: `${from}..${"e".repeat(40)}` };
    wrote(h, [contract, quality].map((one) => (one ? lines[one] : null)), [contractFix("major"), qualityFix("major")]);

    const recorded = h.review();

    assert.equal(recorded.code, 3, shown(recorded));
    assert.match(recorded.out, /and that change is read before a builder takes a finding$/m);
    assert.equal(stamped(h), readAt, `contract names ${contract}, quality names ${quality}`);
  }
});

test("a lens whose own print is not noted names its end beside the noted print of the other, and the older one is stamped", () => {
  for (const named of ["first", "later"]) {
    const h = host();
    const { from, to } = rangeOf(h.review().out, LENSES[0]);
    const readAt = head(h.tree);
    if (named === "first") fs.rmSync(note(h));
    const later = commitOnly(h.tree, "src/a.ts", "export const a = 6;\n", "the builder's last commit");
    // The contract print noted ends at the later commit, or at the first one; the quality lens names the other.
    if (named === "first") assert.equal(h.review().code, 3);
    const noted = JSON.parse(fs.readFileSync(note(h), "utf8"));
    writeFile(note(h), `${JSON.stringify({ ...noted, ranges: noted.ranges.filter(({ lens }) => lens === "contract") })}\n`);
    wrote(h, [null, `${from}..${named === "first" ? to : later}`]);

    const recorded = h.review();

    assert.equal(recorded.code, 3, shown(recorded));
    assert.equal(stamped(h), readAt, `quality names the ${named} commit`);
  }
});

test("with no range noted the end counts in any spelling git reads and whatever the start says; a line that names no commit HEAD shares a history with stamps HEAD", () => {
  const unknown = "e".repeat(40);
  const orphan = (h) => git(h.tree, ["commit-tree", "-m", "no history of ours", "HEAD^{tree}"]);
  for (const [name, spelled, counts] of [
    ["both ends in full", ({ h, from, readAt }) => `${git(h.tree, ["rev-parse", from])}..${readAt}`, true],
    ["a start this clone does not hold", ({ to }) => `${unknown}..${to}`, true],
    ["a start after its end", ({ late, to }) => `${late}..${to}`, true],
    ["an end this clone does not hold", ({ from }) => `${from}..${unknown}`, false],
    ["an end of another history", ({ h, from }) => `${from}..${orphan(h)}`, false],
    ["a start that is no commit id", ({ to }) => `zzzzzzz..${to}`, false],
    ["a name that moves with HEAD", ({ from }) => `${from}..HEAD~1`, false],
  ]) {
    const made = unnoted();
    const { h, readAt } = made;
    const late = commitOnly(h.tree, "src/a.ts", "export const a = 7;\n", "a later change");
    const line = spelled({ ...made, late });
    wrote(h, [line, line]);

    const recorded = h.review();

    assert.equal(recorded.code, counts ? 3 : 0, `${name}: ${shown(recorded)}`);
    assert.equal(stamped(h), counts ? readAt : late, name);
  }
});

test("with no range noted an end an amend took out of HEAD's history stamps the newest commit both hold, and the review holds only for the bytes read", () => {
  for (const [bytes, both, holds] of [["export const a = 8;\n", true, false], [null, true, true], ["export const a = 8;\n", false, false]]) {
    const { h, from, to } = unnoted();
    const parent = git(h.tree, ["rev-parse", "HEAD~1"]);
    if (bytes) write(h.tree, "src/a.ts", bytes);
    git(h.tree, ["add", "--", "src/a.ts"]);
    git(h.tree, ["commit", "-q", "--amend", "-m", "a-one built, amended"]);
    // The quality lens read the amended commit where `both` is false: neither end holds the other.
    wrote(h, [`${from}..${to}`, `${from}..${both ? to : head(h.tree)}`]);

    const recorded = h.review();

    assert.equal(recorded.code, holds ? 0 : 3, shown(recorded));
    assert.equal(stamped(h), parent);
    const next = h.review();
    assert.equal(next.code, holds ? 0 : 3, shown(next));
    if (!holds) assert.ok(parent.startsWith(rangeOf(next.out, LENSES[0]).from), "the delta reads every change since");
  }
});

test("a read commit that HEAD's history no longer holds stamps the newest commit both hold, and the review holds only for the bytes read", () => {
  for (const [bytes, holds] of [["export const a = 8;\n", false], [null, true]]) {
    const h = host();
    assert.equal(h.review().code, 3);
    const parent = git(h.tree, ["rev-parse", "HEAD~1"]);
    // History rewritten since the dispatch: the item's commit amended, its bytes changed or kept.
    if (bytes) write(h.tree, "src/a.ts", bytes);
    git(h.tree, ["add", "--", "src/a.ts"]);
    git(h.tree, ["commit", "-q", "--amend", "-m", "a-one built, amended"]);
    write(h.tree, REVIEW, CLEAN);
    write(h.tree, QUALITY, QCLEAN);

    const recorded = h.review();

    assert.equal(recorded.code, holds ? 0 : 3, shown(recorded));
    assert.match(ledger(h.tree), new RegExp(`review_commit: ${parent}\\n`));
    const next = h.review();
    if (holds) {
      assert.equal(next.code, 0, shown(next));
      continue;
    }
    assert.equal(next.code, 3, shown(next));
    assert.ok(parent.startsWith(rangeOf(next.out, LENSES[0]).from), "the delta reads every change since the commit both histories hold");
  }
});
