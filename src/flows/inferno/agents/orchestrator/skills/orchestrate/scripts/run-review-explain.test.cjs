const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

const { git, run, write } = require("./review-fixture.cjs");
const { CLEAN, QCLEAN, QUALITY, REVIEW, block, contractFix, firstRound, host, ledger, qualityFix, shown } = require("./run-review-quality-fixture.cjs");
const { CAUGHT_ONE, SURVIVES_TWO, itemReview, mutantRepo, record, withMutants } = require("./run-review-mutants-fixture.cjs");
const { FOUND, HOST, RULES, TOLD, asking, asks, explain, found, read } = require("./run-review-explain-fixture.cjs");
const { withoutExplain } = require("./run-review-explain.cjs");
const lib = require("./run-lib.cjs");

// With review.explain in the host config a reviewer explains each new finding to the owner, and the
// record moves that text out of the review file into found/<item>.yaml beside it. The review file, and
// everything a host without the key sees, stays what it was.

const LENSES = ["specsmd-inferno-reviewer", "specsmd-inferno-reviewer-quality"];
const head = (tree) => git(tree, ["rev-parse", "HEAD"]);
const recordedAt = (tree) => /^commit: (\S+)$/m.exec(read(tree, REVIEW))[1];
const committed = (tree) => git(tree, ["show", "--name-only", "--format=", "HEAD"]).split("\n").sort();
const clean = (tree) => assert.equal(git(tree, ["status", "--porcelain"]), "");

test("a host without the key prints no line, writes no file, records the review as before and refuses explain as an unknown key", () => {
  const h = host();
  const owed = h.review();
  assert.equal(owed.code, 3, shown(owed));
  assert.deepEqual(asks(owed.out), []);
  const before = head(h.tree);
  write(h.tree, REVIEW, contractFix() + explain());
  write(h.tree, QUALITY, QCLEAN);
  const refused = h.review();
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, /reviews\/a-one\.yaml: unknown key explain in findings entry 1: it holds criterion, file, line, evidence, fix, severity, repeat, mutant only/);
  assert.equal(read(h.tree, REVIEW), contractFix() + explain());
  assert.equal(head(h.tree), before);

  write(h.tree, REVIEW, contractFix());
  const recorded = h.review();
  assert.equal(recorded.code, 2, shown(recorded));
  assert.match(recorded.out, /review a-one fix, recorded at/);
  assert.match(read(h.tree, REVIEW), new RegExp(`^${contractFix().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}tree: \\S+\\ncommit: ${before}\\nreviewer: rev-1\\n$`));
  assert.equal(fs.existsSync(path.join(h.tree, path.dirname(FOUND))), false);
  assert.deepEqual(committed(h.tree), [QUALITY, REVIEW, ".specs-inferno/state.yaml"].sort());
});

test("the dispatch of each lens asks once, in the reader's language and by the host's rules", () => {
  const h = host(HOST);
  const owed = h.review();
  assert.equal(owed.code, 3, shown(owed));
  for (const lens of LENSES) {
    const [line, ...more] = asks(block(owed.out, lens).join("\n"));
    assert.deepEqual(more, []);
    assert.match(line, /^ {2}explain in Dutch, by docs\/REVIEW-EXPLAINED\.md: write explain: under each new finding, /);
    for (const key of Object.keys(TOLD)) assert.match(line, new RegExp(`\\b${key} \\(`));
    assert.match(line, /Write these last, when the verdict, the findings and the mutants stand/);
  }
  assert.equal(asks(owed.out).length, 2);

  const plain = host({ config: asking("  explain:\n    language: Dutch\n") }).review();
  assert.match(asks(plain.out)[0], /^ {2}explain in Dutch: write explain: /);
});

test("writing rules the tree does not hold at HEAD are BAD_CONFIG, and no dispatch goes out", () => {
  const h = host(HOST);
  git(h.tree, ["rm", "-q", "--cached", RULES]);
  git(h.tree, ["commit", "-qm", "the rules left"]);
  write(h.tree, ".gitignore", `${RULES}\n`);
  git(h.tree, ["add", ".gitignore"]);
  git(h.tree, ["commit", "-qm", "and only this machine has them"]);
  const refused = h.review();
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, /BAD_CONFIG\] review\.explain\.rules names docs\/REVIEW-EXPLAINED\.md, which is no file the tree holds at HEAD/);
  assert.equal(refused.out, "");
  assert.equal(git(h.tree, ["worktree", "list"]).split("\n").length, 2, "no reviewer's copy was made");
});

test("the key is a map of a language and at most one path, and a --config file inherits it", () => {
  const h = host(HOST);
  const at = (lines) => {
    write(h.tree, ".specs-inferno/config.yaml", asking(lines));
    return () => lib.readConfig(h.tree);
  };
  for (const lines of ["  explain: Dutch\n", "  explain:\n    rules: docs/x.md\n", "  explain:\n    language: [Dutch, French]\n",
    "  explain:\n    language: Dutch\n    rules: [docs/x.md]\n", "  explain:\n    language: Dutch\n    tone: dry\n"]) {
    assert.throws(at(lines), (error) => error.code === "BAD_CONFIG" && /^review\.explain in \S+config\.yaml must be a map of language/.test(error.message), lines);
  }
  at("  explain:\n    language: Dutch\n")();
  write(h.tree, ".specs-inferno/other.yaml", "verification:\n  integrate:\n    - echo other\n");
  assert.deepEqual(lib.readConfig(h.tree, ".specs-inferno/other.yaml").review, { explain: { language: "Dutch" } });
  write(h.tree, ".specs-inferno/other.yaml", "review:\n  explain:\n    language: French\n");
  assert.deepEqual(lib.readConfig(h.tree, ".specs-inferno/other.yaml").review.explain, { language: "French" });
});

test("the record keeps both lenses' explanations in the found file, in its own commit, and the review files as they are without them", () => {
  const lint = "\n# what the lint said\nlint: []\n";
  const without = host();
  firstRound(without, contractFix(), qualityFix("minor", { extra: lint }));
  const h = host(HOST);
  const texts = { ...TOLD, kind: "code", title: 'The café card: "déjà vu" is charged twice, it\'s 5 € too much' };
  const recorded = firstRound(h, contractFix() + explain(), qualityFix("minor", { extra: `${explain(texts)}${lint}` }));

  assert.equal(recorded.code, 2, shown(recorded));
  for (const rel of [REVIEW, QUALITY]) {
    const same = (tree) => read(tree, rel).replace(/^commit: .*$/m, "commit:");
    assert.equal(same(h.tree), same(without.tree));
  }
  const { item, found: entries } = found(h.tree);
  const [{ at }] = entries;
  assert.match(at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  const round = { at, commit: recordedAt(h.tree), file: "src/a.ts", line: "1" };
  assert.equal(item, "a-one");
  assert.deepEqual(entries, [
    { lens: "contract", ...round, criterion: "AC1 the value reads two", severity: "major", evidence: "read src/a.ts, it exports the unchecked value",
      fix: "export the checked value", ...TOLD },
    { lens: "quality", ...round, id: "Q1", check: "security", severity: "minor", evidence: "read src/a.ts, the gift card amount is never checked",
      fix: "check the amount before it is used", ...texts },
  ]);
  assert.match(read(h.tree, FOUND), /^[\n -~]*$/, "printable ASCII alone, and the reader gives every character back");
  assert.deepEqual(committed(h.tree), [FOUND, QUALITY, REVIEW, ".specs-inferno/state.yaml"].sort());
  clean(h.tree);
  const open = h.review();
  assert.match(open.out, /review a-one fix, read at [0-9a-f]+: no correction of its findings since|review a-one fix for the current files/, "the found file owes no review");
});

test("a new finding without its explanation, or with one that is not whole, is refused in either lens and nothing reaches the ledger", () => {
  const h = host(HOST);
  assert.equal(h.review().code, 3);
  const before = head(h.tree);
  const { effect, ...short } = TOLD;
  const good = contractFix() + explain();
  for (const [contract, quality, refusal] of [
    [contractFix(), QCLEAN, /reviews\/a-one\.yaml: findings entry 1 explain reads nothing; under a new finding it must be a map of five texts in Dutch, by docs\/REVIEW-EXPLAINED\.md: kind \(app when/],
    [`${contractFix()}    explain: it is broken\n`, QCLEAN, /findings entry 1 explain reads it is broken; under a new finding it must be a map/],
    [contractFix() + explain(short), QCLEAN, /findings entry 1 explain effect reads nothing; it must be one sentence: what a user or the team notices, in Dutch/],
    [contractFix() + explain({ ...TOLD, solution: " " }), QCLEAN, /findings entry 1 explain solution reads .*; it must be one sentence: the repair, in Dutch/],
    [contractFix() + explain({ ...TOLD, kind: "bug" }), QCLEAN, /findings entry 1 explain kind reads bug; it must be app when the product misbehaves, test when /],
    [contractFix() + explain({ ...TOLD, tone: "dry" }), QCLEAN, /unknown key tone in findings entry 1 explain: it holds kind, title, wrong, effect, solution only/],
    [good, qualityFix(), /reviews\/quality\/a-one\.yaml: findings entry 1 explain reads nothing/],
  ]) {
    write(h.tree, REVIEW, contract);
    write(h.tree, QUALITY, quality);
    const refused = h.review();
    assert.equal(refused.code, 2, shown(refused));
    assert.match(refused.err, refusal);
    assert.match(refused.err, /BAD_REVIEW.*send this back to the reviewer that wrote the file/);
    assert.deepEqual([read(h.tree, REVIEW), read(h.tree, QUALITY)], [contract, quality], "each file is as its reviewer wrote it");
    assert.equal(head(h.tree), before);
    assert.doesNotMatch(ledger(h.tree), /review:/);
    assert.equal(fs.existsSync(path.join(h.tree, FOUND)), false);
  }
  write(h.tree, QUALITY, QCLEAN);
  const recorded = h.review();
  assert.equal(recorded.code, 2, shown(recorded));
  assert.match(recorded.out, /recorded at/, "the same reviewers mend their files");
  assert.deepEqual(found(h.tree).found.map((entry) => entry.title), [TOLD.title]);
});

test("a record refused for another reason keeps the explanations it took, and a finding reworded since owes a new one", () => {
  const h = host(HOST);
  const broken = qualityFix().replace("check: security", "check: style") + explain();
  const refused = firstRound(h, contractFix() + explain(), broken);
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, /check reads style/);
  assert.doesNotMatch(read(h.tree, REVIEW) + read(h.tree, QUALITY), /explain:/);

  // A record of its own process may be reading the file, so a call with nothing to take off leaves it alone.
  const long = new Date("2026-01-01T00:00:00Z");
  fs.utimesSync(path.join(h.tree, REVIEW), long, long);
  assert.match(h.review().err, /check reads style/);
  assert.equal(fs.statSync(path.join(h.tree, REVIEW)).mtimeMs, long.getTime());

  write(h.tree, QUALITY, read(h.tree, QUALITY).replace("check: style", "check: security").replace("never checked", "checked too late"));
  const reworded = h.review();
  assert.equal(reworded.code, 2, shown(reworded));
  assert.match(reworded.err, /reviews\/quality\/a-one\.yaml: findings entry 1 explain reads nothing/);

  write(h.tree, QUALITY, qualityFix() + explain({ ...TOLD, title: "Told anew" }));
  const recorded = h.review();
  assert.equal(recorded.code, 2, shown(recorded));
  assert.deepEqual(found(h.tree).found.map(({ lens, title }) => [lens, title]), [["contract", TOLD.title], ["quality", "Told anew"]]);
  clean(h.tree);
});

test("a later round adds its new finding alone: one still open owes nothing and keeps its first entry", () => {
  const h = host(HOST);
  assert.equal(firstRound(h, contractFix() + explain(), QCLEAN).code, 2);
  const first = read(h.tree, FOUND);
  write(h.tree, "src/a.ts", "// checked\nexport const a = 3;\n");
  git(h.tree, ["commit", "-qam", "a correction"]);
  const owed = h.review();
  assert.equal(owed.code, 3, shown(owed));
  assert.equal(asks(owed.out).length, 2, "a delta asks too");

  const second = contractFix("major", "src/a.ts", 2).split("findings:\n")[1].replace("the unchecked value", "a value nobody reads");
  write(h.tree, REVIEW, contractFix() + second + explain({ ...TOLD, title: "Nobody reads the value" }));
  write(h.tree, QUALITY, `# read again\n${QCLEAN}`);
  const recorded = h.review();

  assert.equal(recorded.code, 2, shown(recorded));
  assert.ok(read(h.tree, FOUND).startsWith(first), "the first round's bytes stand");
  const { found: entries } = found(h.tree);
  assert.deepEqual(entries.map(({ line, title }) => [line, title]), [["1", TOLD.title], ["2", "Nobody reads the value"]]);
  assert.equal(entries[1].commit, recordedAt(h.tree));
  assert.notEqual(entries[0].commit, entries[1].commit);
  clean(h.tree);
});

test("a host that sets the key after a round owes nothing for the finding still open, and gets no entry of it", () => {
  const h = host();
  assert.equal(firstRound(h, contractFix(), QCLEAN).code, 2);
  write(h.tree, ".specs-inferno/config.yaml", asking("  explain:\n    language: Dutch\n"));
  write(h.tree, "src/a.ts", "// checked\nexport const a = 3;\n");
  git(h.tree, ["commit", "-qam", "a correction, and the key"]);
  assert.equal(asks(h.review().out).length, 2);

  const second = contractFix("major", "src/a.ts", 2).split("findings:\n")[1].replace("the unchecked value", "a value nobody reads");
  write(h.tree, REVIEW, contractFix() + second + explain());
  write(h.tree, QUALITY, `# read again\n${QCLEAN}`);
  const recorded = h.review();
  assert.match(recorded.out, /recorded at/, shown(recorded));
  assert.deepEqual(found(h.tree).found.map((entry) => entry.line), ["2"]);
});

test("a review file committed by hand is no file to take from, and reads as it does without the key", () => {
  const [without, h] = [host(), host(HOST)];
  const [plain, asked] = [without, h].map(({ tree, review }) => {
    write(tree, REVIEW, contractFix());
    git(tree, ["add", "-A"]);
    git(tree, ["commit", "-qm", "a review by hand"]);
    return review();
  });
  assert.equal(asked.code, plain.code, shown(asked));
  assert.doesNotMatch(asked.err, /explain/);
});

test("an entry of another lens is no entry of this one", () => {
  const h = host(HOST);
  const [, one] = contractFix().split("findings:\n  - ");
  write(h.tree, FOUND, `item: a-one\nfound:\n  - lens: intent\n    ${one}`);
  git(h.tree, ["add", "-A"]);
  git(h.tree, ["commit", "-qm", "an entry of another lens"]);
  const recorded = firstRound(h, contractFix() + explain(), QCLEAN);
  assert.match(recorded.out, /recorded at/, shown(recorded));
  assert.deepEqual(found(h.tree).found.map((entry) => entry.lens), ["intent", "contract"]);
});

test("a survivor of the runner goes in once under lens runner with no text, also when its line moved by the next round", () => {
  const fixture = mutantRepo(HOST);
  const tree = fixture.root;
  write(tree, REVIEW, withMutants(CAUGHT_ONE, SURVIVES_TWO));
  const survived = record(fixture);
  assert.equal(survived.code, 2, shown(survived));
  const [entry, ...more] = found(tree).found;
  assert.deepEqual(more, []);
  assert.deepEqual(Object.keys(entry), ["lens", "at", "commit", "criterion", "file", "line", "severity", "evidence", "fix"]);
  assert.deepEqual([entry.lens, entry.criterion, entry.line], ["runner", "2", "2"]);
  assert.match(entry.evidence, /^the runner broke src\/a\.ts:2 from /);

  const first = read(tree, FOUND);
  write(tree, "src/a.ts", `// gift cards\n${read(tree, "src/a.ts")}`);
  git(tree, ["commit", "-qam", "a line above"]);
  write(tree, REVIEW, itemReview(""));
  const again = record(fixture);
  assert.equal(again.code, 2, shown(again));
  assert.match(read(tree, REVIEW), /the runner broke src\/a\.ts:3 from /);
  assert.equal(read(tree, FOUND), first);
  clean(tree);
});

test("a record in a job of its own keeps the explanations the same way", () => {
  const fixture = mutantRepo(HOST);
  const tree = fixture.root;
  write(tree, REVIEW, itemReview(`findings:\n${contractFix().split("findings:\n")[1]}${explain()}`, "fix"));
  const started = run(fixture, ["review", "--item", "a-one", "--tree", tree, "--reviewer", "rev-1", "--detach"]);
  assert.equal(started.code, 0, shown(started));
  const waited = run(fixture, ["review", "--item", "a-one", "--tree", tree, "--wait", "--minutes", "1"]);
  assert.match(waited.out, /review a-one fix, recorded at/, shown(waited));
  assert.deepEqual(found(tree).found.map((entry) => entry.title), [TOLD.title]);
  assert.ok(committed(tree).includes(FOUND));
  clean(tree);
});

test("a clean review writes no found file", () => {
  const h = host(HOST);
  const recorded = firstRound(h, CLEAN, QCLEAN);
  assert.equal(recorded.code, 0, shown(recorded));
  assert.equal(fs.existsSync(path.join(h.tree, FOUND)), false);
});

test("a found file nobody can read stops no record and loses nothing", () => {
  const h = host(HOST);
  const torn = "item: a-one\n   - a line of a hand edit";
  write(h.tree, FOUND, torn);
  git(h.tree, ["add", "-A"]);
  git(h.tree, ["commit", "-qm", "a hand edit"]);
  const recorded = firstRound(h, contractFix() + explain(), QCLEAN);
  assert.match(recorded.out, /recorded at/, shown(recorded));
  assert.ok(read(h.tree, FOUND).startsWith(`${torn}\n  - lens: contract\n`));
  assert.match(read(h.tree, FOUND), /title: A gift card can hold any amount/);
  clean(h.tree);
});

test("a found file a failed commit left behind goes into the commit of the next record, each entry once", () => {
  const h = host(HOST);
  const hook = path.join(git(h.tree, ["rev-parse", "--path-format=absolute", "--git-common-dir"]), "hooks/pre-commit");
  write(path.dirname(hook), "pre-commit", "#!/bin/sh\nexit 1\n");
  fs.chmodSync(hook, 0o755);
  const failed = firstRound(h, contractFix() + explain(), QCLEAN);
  assert.equal(failed.code, 2, shown(failed));
  assert.match(git(h.tree, ["status", "--porcelain", "--untracked-files=all"]), /found\/a-one\.yaml/);

  fs.rmSync(hook);
  write(h.tree, REVIEW, contractFix());
  write(h.tree, QUALITY, QCLEAN);
  const recorded = h.review();
  assert.match(recorded.out, /recorded at/, shown(recorded));
  assert.deepEqual(found(h.tree).found.map((entry) => entry.title), [TOLD.title]);
  clean(h.tree);
});

test("taking an explanation off leaves every other byte, wherever it stands in its finding", () => {
  const rest = "note: |\n  findings:\n    - criterion: 9\n      explain: this\nverdict: fix\nfindings:\n  # the first\n  - criterion: 1\n    evidence: |\n      it reads\n      explain: nothing\n\n    fix: f\n  - criterion: 2\n    fix: g\n\nmutants:\n  - criterion: 1\n    explain: 3\n";
  const told = "    explain:   # for the owner\n      kind: app\n\n# a note\n      wrong: >\n        it says\n\n        # so\n";
  const spots = [
    rest.replace("    fix: f\n", `    fix: f\n${told}`), rest.replace("    fix: g\n", `    fix: g\n${told}`), rest.replace("    evidence: |", `${told}    evidence: |`),
    rest.replace("  - criterion: 1\n", `${told.replace("    explain:", "  - explain:")}    criterion: 1\n`),
    rest.replace("    fix: f\n", `${told.replace("explain:", '"explain" :')}    fix: f\n`),
  ];
  for (const text of spots) assert.equal(withoutExplain(text), rest);
  for (const text of [rest, "", "verdict: clean\n", "verdict: clean\nfindings: []\nmutants:\n  explain:\n    kind: app\n",
    "findings:\n  - explain:\n      kind: app\n  - criterion: 2\n"]) assert.equal(withoutExplain(text), text);
});
