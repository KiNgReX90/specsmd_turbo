/**
 * An intent review printed more than once before its record. Each print keeps the tree it was made
 * over, the file's `read` line says which one its reader read, and a file refused for an older print
 * leaves the print of the tree as it stands to its own reader. A file without the line answers for
 * the first print, the one that asked for no line, however many were refused since. One print that
 * another shares its range with never records more than both read.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { CONFIG, INTENT_TREE, git, nextReviewer, repo, run, worktree, write } = require("./review-fixture.cjs");
const { caughtTree, proposal } = require("./run-review-mutants-fixture.cjs");
const { writeFile } = require("./test-write.cjs");

const REVIEW = ".specs-inferno/intents/alpha/review.yaml";
const GATED = CONFIG.replace("delivery:", "  finalize:\n    - echo gated\ndelivery:");
const BOUND = GATED.replace("  model: model-review\n", '  model: model-review\n  outside: ["**"]\n');
const shown = (result) => result.out + result.err;
const head = (tree) => git(tree, ["rev-parse", "HEAD"]);
const kept = (tree) => fs.readFileSync(path.join(tree, REVIEW), "utf8");
const stamped = (tree) => /^commit: (\S+)$/m.exec(kept(tree))[1];
const rangeOf = (out) => /^ {2}range (\S+)$/m.exec(out)[1];

function commits(tree, rel, body, message) {
  write(tree, rel, body);
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", message]);
  return head(tree);
}

/** An intent with its work committed and an empty scan collected. */
function started(config = GATED) {
  const fixture = repo({ config });
  const tree = worktree(fixture, INTENT_TREE);
  write(tree, ".specs-inferno/intents/alpha/scan.yaml", "lines: []\n");
  commits(tree, "src/a.ts", "export const a = 3;\n", "the work");
  return { fixture, tree };
}

const asks = (h, args = []) => run(h.fixture, ["review", "--tree", h.tree, ...args]);
/** The range one more print names, over the tree as it stands. */
function prints(h, args = []) {
  const sent = asks(h, args);
  assert.equal(sent.code, 3, shown(sent));
  return rangeOf(sent.out);
}
/** The record of a file whose body is `body`, and that names `range` where one is given. */
function records(h, range = null, body = "verdict: clean\n") {
  write(h.tree, REVIEW, `${body}${range ? `read: ${range}\n` : ""}`);
  return asks(h, ["--reviewer", nextReviewer(h.tree)]);
}
const discards = (h) => fs.rmSync(path.join(h.tree, REVIEW));
const moves = (h, value) => commits(h.tree, "src/a.ts", `export const a = ${value};\n`, `a is ${value}`);
/** What `body` answers in this process with the cache the host's calls write to. */
function cached(h, body) {
  const saved = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = h.fixture.cache;
  try {
    return body();
  } finally {
    if (saved === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = saved;
  }
}
/** The file that keeps the prints, as `change` leaves it. */
function noted(h, change) {
  const file = cached(h, () => require("./run-slot.cjs").reviewDispatchPath(h.tree));
  const note = JSON.parse(fs.readFileSync(file, "utf8"));
  if (change) writeFile(file, `${JSON.stringify(change(note))}\n`);
  return note;
}
/** Refused since the code moved after the print at `commit`, with nothing recorded. */
function moved(h, result, commit) {
  assert.equal(result.code, 3, shown(result));
  assert.match(result.out, new RegExp(`the code moved since the dispatch at ${commit.slice(0, 7)}, so \\S+ reads another tree; nothing recorded`));
}

test("of three prints each file is held to the one it names, and an older one refused leaves the last to its own reader", () => {
  const h = started();
  const ranges = [];
  const commit = [];
  for (const value of [3, 5, 7]) {
    if (value > 3) moves(h, value);
    commit.push(head(h.tree));
    ranges.push(prints(h));
  }
  for (const older of [0, 1]) {
    const refused = records(h, ranges[older]);
    moved(h, refused, commit[older]);
    assert.ok(refused.out.includes(`the dispatch over ${ranges[2]} reads the tree as it stands: its reader's file says read: ${ranges[2]}`), refused.out);
    assert.equal(head(h.tree), commit[2], "nothing recorded");
    discards(h);
  }

  const recorded = records(h, ranges[2]);
  assert.equal(recorded.code, 0, shown(recorded));
  assert.equal(stamped(h.tree), commit[2]);
  assert.match(asks(h).out, /^intent review clean for the current tree/m);
});

test("a file that names no print answers the first one, also after a refusal and a fresh dispatch, so the first reader's late file is no read of the later tree", () => {
  const h = started();
  const first = head(h.tree);
  prints(h);
  const later = moves(h, 5);
  const range = prints(h);
  moved(h, records(h), first);
  moved(h, records(h), first);
  discards(h);
  assert.equal(prints(h), range);
  moved(h, records(h), first);
  assert.equal(head(h.tree), later, "nothing recorded");

  const mended = records(h, range);
  assert.equal(mended.code, 0, shown(mended));
  assert.equal(stamped(h.tree), later);
});

test("a print alone that is refused is dropped, so the fresh dispatch asks for no line and a file without one answers it", () => {
  const h = started();
  const first = head(h.tree);
  prints(h);
  const later = moves(h, 5);
  moved(h, records(h), first);
  discards(h);
  const fresh = asks(h);
  assert.doesNotMatch(fresh.out, /^ {2}read /m);
  const recorded = records(h);
  assert.equal(recorded.code, 0, shown(recorded));
  assert.equal(stamped(h.tree), later);
});

test("a refusal beside a later print leaves the note as the prints wrote it, with the commit the flow before reads from it", () => {
  for (const holds of [true, false]) {
    const h = started();
    const first = head(h.tree);
    prints(h);
    moves(h, 5);
    prints(h);
    if (!holds) moves(h, 7);
    const before = noted(h);
    moved(h, records(h), first);
    assert.deepEqual(noted(h), before);
    assert.equal(before.head, first);
  }
});

test("the merge slot holds the ticket of a refused file's tree as an open review's only while another print of that tree is read", () => {
  for (const [holds, answered] of [[true, false], [false, false], [true, true]]) {
    const h = started(GATED.replace("  finalize:", "  merge_slot: true\n  finalize:"));
    const slot = require("./run-slot.cjs");
    slot.take(h.tree);
    prints(h);
    moves(h, 5);
    const range = prints(h);
    if (!holds) moves(h, 7);
    if (answered) assert.equal(records(h, range).code, 0);
    const refused = records(h);
    assert.equal(refused.code, 3);
    assert.equal(/reads the tree as it stands/.test(refused.out), holds && !answered, "no reader is waited for that answered already");
    const tickets = cached(h, () => slot.queue(h.tree, Date.now() + 31 * 60 * 1000).tickets);
    assert.equal(tickets.length, holds && !answered ? 1 : 0);
  }
});

test("however many prints are open, a refusal hashes the tree once, and what lies outside review.outside once for each base they were given", () => {
  const h = started(BOUND);
  ahead(h);
  for (const value of [3, 5, 7, 9]) {
    if (value > 3) moves(h, value);
    prints(h, value > 5 ? ["--base", "ahead"] : []);
  }
  moves(h, 11);
  const proofs = require("./run-proofs.cjs");
  const lib = require("./run-lib.cjs");
  const { dropMoved, holdsOn, printRead } = require("./run-intent-read.cjs");
  const owed = require("./run-intent-owed.cjs");
  const { scopeHash } = proofs;
  const { outsideHash } = owed;
  const hashed = { whole: 0, outside: 0 };
  proofs.scopeHash = (...args) => {
    hashed.whole += 1;
    return scopeHash(...args);
  };
  owed.outsideHash = (...args) => {
    hashed.outside += 1;
    return outsideHash(...args);
  };
  try {
    write(h.tree, REVIEW, "verdict: clean\n");
    const note = noted(h);
    const holds = holdsOn(h.tree, lib.readConfig(h.tree));
    assert.equal(holds(printRead(h.tree, REVIEW, note, holds)), false);
    assert.deepEqual(cached(h, () => dropMoved(h.tree, REVIEW, note, holds)), []);
  } finally {
    proofs.scopeHash = scopeHash;
    owed.outsideHash = outsideHash;
  }
  assert.deepEqual(hashed, { whole: 3, outside: 2 }, "the tree, and its rest for no base and for the one given");
});

test("a fresh dispatch beside the print a refusal left asks for its range, and either reader's file is recorded at its own commit", () => {
  for (const older of [true, false]) {
    const h = started();
    prints(h);
    const commit = [moves(h, 5)];
    const ranges = [prints(h)];
    assert.equal(records(h).code, 3);
    discards(h);
    commit.push(commits(h.tree, ".specs-inferno/intents/alpha/notes.md", "the orchestrator's notes\n", "a ledger file only"));
    const fresh = asks(h);
    ranges.push(rangeOf(fresh.out));
    assert.ok(fresh.out.includes(`\n  read ${ranges[1]}: write read: ${ranges[1]} into the file`), fresh.out);
    const recorded = records(h, ranges[older ? 0 : 1]);
    assert.equal(recorded.code, 0, shown(recorded));
    assert.equal(stamped(h.tree), commit[older ? 0 : 1]);
  }
});

test("the second print named after the code moved again is refused at that print's commit, and the fresh dispatch asks for its range beside both", () => {
  const h = started();
  const first = head(h.tree);
  prints(h);
  const second = moves(h, 5);
  const range = prints(h);
  const third = moves(h, 7);

  const refused = records(h, range);

  moved(h, refused, second);
  assert.equal(JSON.parse(run(h.fixture, ["review", "--tree", h.tree, "--reviewer", nextReviewer(h.tree), "--json"]).out).dispatched, second);
  assert.doesNotMatch(refused.out, /reads the tree as it stands/);
  discards(h);
  const fresh = asks(h);
  const asked = rangeOf(fresh.out);
  assert.ok(fresh.out.includes(`\n  read ${asked}: write read: ${asked} into the file`), fresh.out);
  moved(h, records(h), first);
  const recorded = records(h, asked);
  assert.equal(recorded.code, 0, shown(recorded));
  assert.equal(stamped(h.tree), third);
});

test("a commit of the ledger alone between two prints: the file is stamped at the print it names, and at the first when it names none", () => {
  for (const named of [0, 1, null]) {
    const h = started();
    const commit = [head(h.tree)];
    const ranges = [prints(h)];
    commit.push(commits(h.tree, ".specs-inferno/intents/alpha/notes.md", "the orchestrator's notes\n", "a ledger file only"));
    ranges.push(prints(h));
    const recorded = records(h, ranges[named]);
    assert.equal(recorded.code, 0, shown(recorded));
    assert.equal(stamped(h.tree), commit[named || 0], `named ${named}`);
  }
});

test("a note of the flow before, whose prints kept no tree, binds its first print, and the print made since binds its own", () => {
  const sent = (base = null) => {
    const h = started();
    const held = base && ahead(h);
    const range = prints(h, base ? ["--base", base] : []);
    const first = head(h.tree);
    // As that flow wrote it: the first print's tree beside every range, and a range without one.
    noted(h, (note) => ({ ...note, ranges: note.ranges.map((one) => ({ range: one.range, printed: one.printed })) }));
    return { ...h, first, range, held };
  };
  const alone = sent();
  assert.equal(records(alone, alone.range).code, 0);
  assert.equal(stamped(alone.tree), alone.first);
  const stacked = sent("ahead");
  assert.equal(records(stacked, stacked.range).code, 0);
  assert.match(kept(stacked.tree), new RegExp(`^base_commit: ${stacked.held}$`, "m"));

  const old = sent();
  const later = moves(old, 5);
  const range = prints(old);
  moved(old, records(old, old.range), old.first);
  const recorded = records(old, range);
  assert.equal(recorded.code, 0, shown(recorded));
  assert.equal(stamped(old.tree), later);
});

test("a read line that names a range nobody printed is refused with every range that was, and drops no print", () => {
  const h = started();
  const first = prints(h);
  moves(h, 5);
  const second = prints(h);
  const refused = records(h, `${first.split("..")[0]}..${first.split("..")[0]}`);
  assert.equal(refused.code, 2, shown(refused));
  assert.ok(refused.err.includes(`its dispatch printed ${first} or ${second}: write the range it printed`), refused.err);
  assert.equal(records(h, second).code, 0);
});

/** The intent ahead: a branch off main with one commit of its own, and that commit. */
function ahead(h) {
  const tree = path.join(path.dirname(h.fixture.root), "ahead");
  git(h.fixture.root, ["worktree", "add", "-q", "-b", "ahead", tree]);
  return commits(tree, "docs/b.md", "the intent ahead\n", "the intent ahead");
}

test("beside a print that was given a base, the file that names the other print is recorded on the intent's own, and the reverse", () => {
  for (const base of [true, false]) {
    const h = started();
    const other = ahead(h);
    // The first folds that base in, so each print has a commit of its own.
    const plain = prints(h);
    const given = prints(h, ["--base", "ahead"]);
    assert.notEqual(plain, given);
    const again = prints(h);
    const recorded = records(h, base ? given : again);
    assert.equal(recorded.code, 0, shown(recorded));
    assert.equal(/^base_commit: (\S+)$/m.exec(kept(h.tree))?.[1], base ? other : undefined);
  }
});

test("two prints over one range, one of them given a base, record no more than the one that left that base's change out", () => {
  for (const order of [[["--base", "ahead"], []], [[], ["--base", "ahead"]]]) {
    const h = started();
    prints(h);
    assert.equal(records(h).code, 0);
    const other = ahead(h);
    git(h.tree, ["merge", "-q", "--no-edit", "ahead"]);
    const [one, two] = order.map((args) => prints(h, args));
    assert.equal(one, two, "a delta starts at the recorded review, whatever base it is given");
    const recorded = records(h, one);
    assert.equal(recorded.code, 0, shown(recorded));
    assert.match(kept(h.tree), new RegExp(`^base_commit: ${other}$`, "m"), JSON.stringify(order));
    const gated = run(h.fixture, ["gate", "--tree", h.tree]);
    assert.equal(gated.code, 3, shown(gated));
    assert.match(gated.out, /the review was given another base/);
  }
});

test("of two prints over one range the file is held to the one that still stands once the base it was given came in further", () => {
  const h = started(BOUND);
  prints(h);
  assert.equal(records(h).code, 0);
  ahead(h);
  git(h.tree, ["merge", "-q", "--no-edit", "ahead"]);
  moves(h, 5);
  const range = prints(h);
  assert.equal(prints(h, ["--base", "ahead"]), range);
  commits(path.join(path.dirname(h.fixture.root), "ahead"), "docs/b.md", "moved on\n", "the intent ahead moved on");
  git(h.tree, ["merge", "-q", "--no-edit", "ahead"]);

  const recorded = records(h, range);

  assert.equal(recorded.code, 0, shown(recorded));
  assert.equal(stamped(h.tree), git(h.tree, ["rev-parse", range.split("..")[1]]));
});

test("a delta print beside a whole one bounds the findings of the file that names it, and the whole one's bounds none", () => {
  const body = 'verdict: fix\nfindings:\n  - criterion: c\n    file: src/b.ts\n    line: "1"\n    evidence: e\n    fix: f\n    severity: major\n    owner: a-one\n';
  for (const whole of [true, false]) {
    const h = started();
    const other = ahead(h);
    prints(h, ["--base", "ahead"]);
    assert.equal(records(h).code, 0);
    assert.match(kept(h.tree), new RegExp(`^base_commit: ${other}$`, "m"));
    moves(h, 5);
    // On its own base the recorded review does not count, so that print reads the intent whole.
    const ranges = { delta: prints(h, ["--base", "ahead"]), whole: prints(h) };
    assert.notEqual(ranges.delta, ranges.whole);
    const result = records(h, whole ? ranges.whole : ranges.delta, body);
    assert.equal(result.code, 2, shown(result));
    if (whole) assert.match(result.out, /FIX a-one: c src\/b\.ts:1/);
    else assert.match(result.err, /BAD_REVIEW.*src\/b\.ts/);
  }
});

test("a fix review recorded by the second print runs its survivors again, and the print after its fix is a first one", () => {
  // Criterion 2 has a weak test: its mutant survives until that test is made strong, outside the tree.
  const h = caughtTree();
  const strong = (body) => write(path.dirname(h.tree), "outside.expect", body);
  strong("src/a.ts export\n");
  prints(h);
  const later = commits(h.tree, "docs/b.md", "more\n", "more work");
  const range = prints(h);
  const mutant = proposal("a-one:2", { line: 2, find: "a2 = 2", replace: "a2 = 8", expect: "../outside.expect" });
  const fixed = records(h, range, `verdict: clean\nmutants:\n${mutant}`);
  assert.match(fixed.out, /^intent review fix, recorded at /m, shown(fixed));
  assert.equal(stamped(h.tree), later);

  strong("src/a.ts a2 = 2\n");
  const again = asks(h, ["--rerun", "survivors"]);
  assert.equal(again.code, 0, shown(again));
  moves(h, 5);
  prints(h);
  assert.equal(noted(h).ranges.length, 1, "no print before the record is open beside it");
});
