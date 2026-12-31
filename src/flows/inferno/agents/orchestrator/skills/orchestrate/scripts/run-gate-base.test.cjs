/**
 * A gate stacked on the head of the intent ahead: `--base <ref>` folds that head, and the intent
 * review is read and recorded against it. The base decides what a review covers, so what a review
 * read on a base of its own counts for the intent's base only once that one holds it too.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const test = require("node:test");
const { CONFIG, INTENT_TREE, STATE, asPrinted, git, intentReviewed, nextReviewer, printed, repo, run, worktree, write } = require("./review-fixture.cjs");
const lib = require("./run-lib.cjs");

const GATED = CONFIG.replace("delivery:", "  finalize:\n    - echo gated\ndelivery:");
const OUTSIDE = GATED.replace("  model: model-review\n", '  model: model-review\n  outside: ["**"]\n');
const REVIEW = ".specs-inferno/intents/alpha/review.yaml";
const SPEC = ".specs-inferno/intents/alpha/work-items/a-one.md";
const shown = (result) => result.out + result.err;
/** The scanner role in the host's primary checkout, without which no scan is dispatched. */
const scanner = (fixture) => write(fixture.root, ".claude/agents/specsmd-inferno-scanner.md", "scan\n");
/** Every scanner of the dispatch `sent` answers with no line. */
const answers = (sent) => sent.groups.flat().forEach((entry) => write(path.dirname(entry.result), path.basename(entry.result), `question: ${entry.question}\nlines: []\n`));
const head = (tree) => git(tree, ["rev-parse", "HEAD"]);
const at = (fixture, tree, args) => run(fixture, [...args, "--tree", tree]);
const recorded = (tree) => fs.readFileSync(path.join(tree, REVIEW), "utf8");

function commits(tree, rel, body, message) {
  write(tree, rel, body);
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", message]);
  return head(tree);
}

/** The intent ahead: a branch off main with one commit to `rel`, a file the follower never touches by default. */
function ahead(fixture, rel = "docs/b.md", body = "the intent ahead\n") {
  const tree = path.join(path.dirname(fixture.root), "ahead");
  git(fixture.root, ["worktree", "add", "-q", "-b", "ahead", tree]);
  commits(tree, rel, body, "the intent ahead");
  return tree;
}

/** The follower: its own work on src/a.ts, and an empty scan collected. */
function follower(config = OUTSIDE, files = {}, spec = "", state = STATE) {
  const fixture = repo({ config, files, state });
  if (spec) commits(fixture.root, SPEC, `${fs.readFileSync(path.join(fixture.root, SPEC), "utf8")}\n${spec}`, "the plan");
  const tree = worktree(fixture, INTENT_TREE);
  write(tree, ".specs-inferno/intents/alpha/scan.yaml", "lines: []\n");
  const own = commits(tree, "src/a.ts", "export const a = 3;\n", "the work");
  return { fixture, tree, own };
}

const rangeOf = (tree, out) => /^ {2}range (\S+)$/m.exec(out)[1];
const inRange = (tree, range) => git(tree, ["rev-list", range]).split("\n");
/** The reviewer's file, recorded by the call `args` makes; `body` is its verdict. */
function records(fixture, tree, args = [], body = "verdict: clean\n") {
  write(tree, REVIEW, body);
  return at(fixture, tree, ["review", "--reviewer", nextReviewer(tree), ...args]);
}
const landsAhead = (fixture) => git(fixture.root, ["merge", "-q", "--no-ff", "--no-edit", "ahead"]);

test("gate --base on the head of the intent ahead keeps a review that head never touched, and the follower is green on it once that head landed", () => {
  const { fixture, tree } = follower();
  ahead(fixture);
  intentReviewed(tree, "alpha", "verdict: clean\n", lib.readConfig(tree));

  const stacked = at(fixture, tree, ["gate", "--base", "ahead"]);
  assert.equal(stacked.code, 0, shown(stacked));
  assert.match(stacked.out, /folded ahead into/);
  assert.doesNotMatch(stacked.out, /intent review owed/);
  assert.equal(at(fixture, tree, ["green", "--base", "ahead"]).code, 0);

  // Before that head is on main, main's own reading counts its files as the follower's: no ship on it yet.
  const early = at(fixture, tree, ["green"]);
  assert.equal(early.code, 3, shown(early));
  assert.match(early.out, /intent review owed/);

  const proved = head(tree);
  landsAhead(fixture);
  git(tree, ["merge", "-q", "--no-edit", "main"]);
  assert.equal(git(tree, ["diff", "--name-only", proved, "HEAD"]), "", "the fold of main changes no file");
  const green = at(fixture, tree, ["green"]);
  assert.equal(green.code, 0, shown(green));
});

test("a head ahead that changed one of the intent's own files owes the review, the refusal names that file alone, and its call names the base", () => {
  const { fixture, tree } = follower(OUTSIDE, { "src/two.ts": "1\n2\n3\n4\n5\n6\n7\n8\n9\n" });
  commits(tree, "src/two.ts", "one\n2\n3\n4\n5\n6\n7\n8\n9\n", "the follower's line");
  const other = ahead(fixture, "src/two.ts", "1\n2\n3\n4\n5\n6\n7\n8\nnine\n");
  commits(other, "docs/b.md", "beside it\n", "a file of its own");
  intentReviewed(tree, "alpha", "verdict: clean\n", lib.readConfig(tree));

  const owed = at(fixture, tree, ["gate", "--base", "ahead"]);
  assert.equal(owed.code, 3, shown(owed));
  assert.match(owed.out, /changed what the review binds: src\/two\.ts$/m);
  assert.deepEqual(printed(owed.out, "review"), [["review", "--tree", tree, "--base", "ahead"]]);

  // The delta it asks for reads that file's change, and none of the rest of the head ahead.
  const delta = at(fixture, tree, ["review", "--base", "ahead"]);
  assert.equal(delta.code, 3, shown(delta));
  assert.match(delta.out, /the base folded in since \S+ changed src\/two\.ts, which the review binds: .* -- src\/two\.ts\)/);
  assert.doesNotMatch(delta.out, /docs\/b\.md/);
});

test("a review given a base names it in the record call, and a record that names none binds the base its dispatch was given", () => {
  for (const named of [["--base", "ahead"], []]) {
    const { fixture, tree } = follower();
    ahead(fixture);
    const sent = at(fixture, tree, ["review", "--base", "ahead"]);
    assert.equal(sent.code, 3, shown(sent));
    const calls = printed(sent.out, "review");
    assert.deepEqual(calls.map((argv) => argv[1]), ["--green", "--reviewer", "--wait"], sent.out);
    assert.ok(calls.every((argv) => argv.join(" ").includes("--base ahead")), sent.out);

    const kept = records(fixture, tree, named);
    assert.equal(kept.code, 0, shown(kept));
    assert.match(recorded(tree), new RegExp(`^base_commit: ${git(fixture.root, ["rev-parse", "ahead"])}$`, "m"));
    const gated = at(fixture, tree, ["gate", "--base", "ahead"]);
    assert.equal(gated.code, 0, shown(gated));
    landsAhead(fixture);
    const green = at(fixture, tree, ["green"]);
    assert.equal(green.code, 0, shown(green));
  }
});

test("a review recorded on the head ahead holds once that head moved on in files of its own, for review and gate alike", () => {
  const { fixture, tree } = follower();
  const other = ahead(fixture);
  assert.equal(at(fixture, tree, ["review", "--base", "ahead"]).code, 3);
  assert.equal(records(fixture, tree).code, 0);
  commits(other, "docs/b.md", "moved on\n", "the head ahead moved on");
  for (const step of ["review", "gate"]) {
    const result = at(fixture, tree, [step, "--base", "ahead"]);
    assert.equal(result.code, 0, shown(result));
  }
  assert.equal(fs.readFileSync(path.join(tree, "docs/b.md"), "utf8"), "moved on\n");
});

test("every commit of the intent is in the range of its stacked review, those before and after the fold of the head ahead", () => {
  const { fixture, tree, own } = follower();
  ahead(fixture);
  git(tree, ["merge", "-q", "--no-edit", "ahead"]);
  const later = commits(tree, "src/b.ts", "export const b = 9;\n", "more work past the fold");

  const sent = at(fixture, tree, ["review", "--base", "ahead"]);
  assert.equal(sent.code, 3, shown(sent));
  const read = inRange(tree, rangeOf(tree, sent.out));
  assert.ok(read.includes(own) && read.includes(later), "both commits of the intent");
  assert.ok(!read.includes(git(fixture.root, ["rev-parse", "ahead"])), "none of the head ahead");
  assert.equal(records(fixture, tree).code, 0);

  // A change to either file owes the review again, whichever side of the fold its commit stood on.
  for (const rel of ["src/a.ts", "src/b.ts"]) {
    commits(tree, rel, `export const changed = "${rel}";\n`, `another line of ${rel}`);
    const owed = at(fixture, tree, ["gate", "--base", "ahead"]);
    assert.equal(owed.code, 3, `${rel}: ${shown(owed)}`);
    git(tree, ["reset", "-q", "--hard", "HEAD~1"]);
  }
});

// Without review.outside the record binds the whole tree by content, which says nothing of the range its reviewer read.
for (const [name, config] of [["with review.outside", OUTSIDE], ["without it", GATED]]) {
  test(`a base that holds a commit of the intent leaves none out of the review: the merge owes the whole of it, ${name}`, () => {
    const { fixture, tree, own } = follower(config);
    git(fixture.root, ["branch", "pushed", own]);
    const later = commits(tree, "src/b.ts", "export const b = 9;\n", "work past the pushed branch");

    const short = at(fixture, tree, ["review", "--base", "pushed"]);
    assert.ok(!inRange(tree, rangeOf(tree, short.out)).includes(own), "the range starts past the first commit");
    assert.equal(records(fixture, tree).code, 0);
    assert.equal(at(fixture, tree, ["gate", "--base", "pushed"]).code, 0);

    for (const step of ["green", "gate"]) {
      const owed = at(fixture, tree, [step]);
      assert.equal(owed.code, 3, shown(owed));
      assert.match(owed.out, new RegExp(`the review was given another base and read from ${own.slice(0, 7)}, which main does not hold`));
    }

    const whole = at(fixture, tree, ["review"]);
    assert.equal(whole.code, 3, shown(whole));
    assert.doesNotMatch(whole.out, /previous/);
    const read = inRange(tree, rangeOf(tree, whole.out));
    assert.ok(read.includes(own) && read.includes(later), "the whole intent");
    // A whole review is no delta: a finding in a file unchanged since the short one is taken.
    const found = records(fixture, tree, [], "verdict: fix\nfindings:\n  - criterion: a-one AC1\n    file: src/a.ts\n    line: 1\n" +
      "    evidence: the value is never read\n    fix: read it\n    severity: minor\n    owner: a-one\n");
    assert.equal(found.code, 2, shown(found));
    assert.match(found.out, /FIX a-one: a-one AC1 src\/a\.ts:1/);
    assert.doesNotMatch(recorded(tree), /base_commit/);
  });
}

/** A host where nothing names a base, so the intent's own base is the branch it stands on, with its review `body` recorded on the head ahead. */
function unnamed(body = "verdict: clean\n", code = 0) {
  const made = follower(OUTSIDE.replace(/delivery:\n[^]*/, ""), {}, "", STATE.replace("    base_branch: main\n", ""));
  const other = ahead(made.fixture);
  const tip = head(other);
  assert.equal(at(made.fixture, made.tree, ["review", "--base", "ahead"]).code, 3);
  assert.equal(records(made.fixture, made.tree, [], body).code, code);
  assert.match(recorded(made.tree), new RegExp(`^base_commit: ${tip}$`, "m"));
  return { ...made, tip };
}

test("on a branch that is its own base, a review whose base commit a rebase rewrote is owed as the delta that reads what the rebase brought", () => {
  const { fixture, tree, tip } = unnamed();
  const read = head(tree);
  git(fixture.root, ["merge", "-q", "--squash", "ahead"]);
  git(fixture.root, ["commit", "-qm", "the intent ahead, squashed"]);
  commits(fixture.root, "src/b.ts", "export const b = 9;\n", "more on main");
  git(tree, ["rebase", "-q", "--onto", "main", tip]);

  const gated = at(fixture, tree, ["gate"]);
  assert.equal(gated.code, 3, shown(gated));
  const owed = at(fixture, tree, ["review"]);
  assert.equal(owed.code, 3, shown(owed));
  assert.match(owed.out, new RegExp(`the review was given another base and read from ${tip.slice(0, 7)}, which \\S+ does not hold`));
  assert.match(owed.out, /^ {2}previous /m);
  const range = rangeOf(tree, owed.out);
  assert.ok(git(tree, ["diff", "--name-only", range]).split("\n").includes("src/b.ts"), range);
  assert.notEqual(git(tree, ["rev-parse", range.split("..")[0]]), head(tree), `not over the empty range, but from what was read at ${read}`);
  assert.equal(records(fixture, tree, [], `verdict: clean\nread: ${range}\n`).code, 0);
  assert.equal(at(fixture, tree, ["gate"]).code, 0);
});

test("on a branch that is its own base, a review that says fix stays one after a rebase that changed no content, and asks no reader", () => {
  const fix = "verdict: fix\nfindings:\n  - criterion: a-one AC1\n    file: src/a.ts\n    line: 1\n    evidence: e\n    fix: f\n    severity: major\n    owner: a-one\n";
  const { fixture, tree, tip } = unnamed(fix, 2);
  const other = path.join(path.dirname(fixture.root), "ahead");
  git(other, ["commit", "-q", "--amend", "-m", "the intent ahead, in other words"]);
  git(tree, ["rebase", "-q", "--onto", "ahead", tip]);

  const asked = at(fixture, tree, ["review"]);
  assert.equal(asked.code, 2, shown(asked));
  assert.doesNotMatch(asked.out, /^ {2}range /m);
  assert.equal(at(fixture, tree, ["gate"]).code, 3);
});

test("a branch that is its own base holds no review of another base, whatever the tree reads, and neither does another base a call names", () => {
  const { fixture, tree } = unnamed();
  const other = path.join(path.dirname(fixture.root), "other");
  git(fixture.root, ["worktree", "add", "-q", "-b", "other", other]);
  commits(other, ".specs-inferno/other.md", "a ledger file only\n", "another base");
  const lost = at(fixture, tree, ["review", "--base", "other"]);
  assert.equal(lost.code, 3, shown(lost));
  assert.match(lost.out, /which other does not hold/);
  assert.doesNotMatch(lost.out, /^ {2}previous /m, "the whole intent on that base");

  // Main takes the tree as it was read in one commit of its own, so it never held the commit the review was read from.
  git(fixture.root, ["merge", "-q", "--squash", git(tree, ["symbolic-ref", "--short", "HEAD"])]);
  git(fixture.root, ["commit", "-qm", "the intent, squashed"]);
  const owed = at(fixture, fixture.root, ["review", "--intent", "alpha"]);
  assert.equal(owed.code, 3, shown(owed));
  assert.match(owed.out, /which main does not hold/);
});

test("of two prints with and without a base, the record keeps the shorter reading: its reviewer may have read either", () => {
  const { fixture, tree, own } = follower();
  git(fixture.root, ["branch", "pushed", own]);
  commits(tree, "src/b.ts", "export const b = 9;\n", "work past the pushed branch");
  assert.equal(at(fixture, tree, ["review"]).code, 3);
  assert.equal(at(fixture, tree, ["review", "--base", "pushed"]).code, 3);
  assert.equal(at(fixture, tree, ["review"]).code, 3);
  const kept = records(fixture, tree);
  assert.equal(kept.code, 0, shown(kept));
  assert.match(recorded(tree), new RegExp(`^base_commit: ${own}$`, "m"));
  assert.equal(at(fixture, tree, ["green"]).code, 3);
});

test("a base the intent's own base holds is no base of its own: the record carries no commit of it", () => {
  const { fixture, tree } = follower();
  assert.equal(at(fixture, tree, ["review", "--base", "main"]).code, 3);
  assert.equal(records(fixture, tree).code, 0);
  assert.doesNotMatch(recorded(tree), /base_commit/);
});

test("the scan of a stacked tree holds over a fold of the head ahead, and collects against the base it was given", () => {
  const { fixture, tree } = follower();
  scanner(fixture);
  const other = ahead(fixture);
  git(tree, ["rm", "-q", ".specs-inferno/intents/alpha/scan.yaml"]);
  git(tree, ["commit", "-qm", "no scan yet"]);
  git(tree, ["merge", "-q", "--no-edit", "ahead"]);
  const sent = JSON.parse(at(fixture, tree, ["scan", "--base", "ahead", "--json"]).out);
  assert.ok(!inRange(tree, sent.range).includes(git(other, ["rev-parse", "HEAD"])));
  commits(other, "docs/c.md", "moved on\n", "the head ahead moved on");
  git(tree, ["merge", "-q", "--no-edit", "ahead"]);
  answers(sent);
  const collected = at(fixture, tree, ["scan", "--collect"]);
  assert.equal(collected.code, 0, shown(collected));
});

test("an external proof taken before the fold of the head ahead stands in the stacked gate, whose files that head never touched", () => {
  const external = OUTSIDE.replace('  outside: ["**"]\n', '  outside: ["**"]\n  external:\n    scope: ["src/**", "docs/**"]\n');
  const { fixture, tree, own } = follower(external, {}, "## Acceptance Criteria\n\n- [ ] AC1 the walk passes (proof: external)\n");
  const evidence = `.specs-inferno/intents/alpha/evidence/walk-${own.slice(0, 7)}.md`;
  commits(tree, evidence, `walked at ${own.slice(0, 7)}\n`, "the evidence");
  ahead(fixture);
  assert.equal(at(fixture, tree, ["review"]).code, 3);
  const body = `verdict: clean\ncriteria:\n  - criterion: a-one:1\n    proof: external\n    where: "test -f ${evidence}"\n    evidence: ${evidence}\n    at: "${own.slice(0, 7)}"\n`;
  const kept = records(fixture, tree, [], body);
  assert.equal(kept.code, 0, shown(kept));
  const stacked = at(fixture, tree, ["gate", "--base", "ahead"]);
  assert.equal(stacked.code, 0, shown(stacked));
});

test("the gate and the record started as their own processes keep the base, and every call they print names it", () => {
  const { fixture, tree } = follower();
  ahead(fixture);
  const sent = at(fixture, tree, ["review", "--base", "ahead"]);
  write(tree, REVIEW, "verdict: clean\n");
  const [green, record, wait] = asPrinted(fixture, sent.out.replace("<agent-id>", "rev-1"), "review");
  assert.equal(green.code, 0, shown(green));
  assert.equal(record.code, 0, shown(record));
  assert.equal(wait.code, 0, shown(wait));
  const [started] = asPrinted(fixture, wait.out, "gate");
  assert.ok(started.argv.join(" ").endsWith("--base ahead"), started.argv.join(" "));
  assert.equal(started.code, 0, shown(started));
  const ended = at(fixture, tree, ["gate", "--wait"]);
  assert.equal(ended.code, 0, shown(ended));
  assert.match(fs.readFileSync(path.join(tree, "docs/b.md"), "utf8"), /the intent ahead/);
  assert.equal(at(fixture, tree, ["green", "--base", "ahead"]).code, 0);
});

test("an item's review reads its own range, so the call an integrate on another base prints for it names no base", () => {
  const { fixture, tree } = follower();
  ahead(fixture);
  const owed = at(fixture, tree, ["integrate", "--item", "a-one", "--base", "ahead"]);
  assert.equal(owed.code, 3, shown(owed));
  const [call] = printed(shown(owed), "review --item");
  assert.ok(!call.includes("--base"), call.join(" "));
});

test("of two bases a print was given the record keeps the one that covers less, in either order, and the read tree where neither holds the other", () => {
  for (const [bases, kept] of [[["first", "second"], "second"], [["second", "first"], "second"], [["first", "ahead"], "HEAD"]]) {
    const { fixture, tree, own } = follower();
    ahead(fixture);
    git(fixture.root, ["branch", "first", own]);
    commits(tree, "src/b.ts", "export const b = 9;\n", "the second commit");
    git(fixture.root, ["branch", "second", git(tree, ["rev-parse", "HEAD"])]);
    commits(tree, "src/b.ts", "export const b = 10;\n", "the third commit");
    git(tree, ["merge", "-q", "--no-edit", "ahead"]);
    const read = head(tree);
    for (const base of bases) assert.equal(at(fixture, tree, ["review", "--base", base]).code, 3);
    assert.equal(head(tree), read, "each base is in the tree already");
    const recordedNow = records(fixture, tree);
    assert.equal(recordedNow.code, 0, shown(recordedNow));
    const expected = kept === "HEAD" ? read : git(fixture.root, ["rev-parse", kept]);
    assert.match(recorded(tree), new RegExp(`^base_commit: ${expected}$`, "m"), bases.join(" then "));
  }
});

test("a finding put aside keeps the commit the stacked review read from", () => {
  const { fixture, tree } = follower();
  ahead(fixture);
  assert.equal(at(fixture, tree, ["review", "--base", "ahead"]).code, 3);
  const found = records(fixture, tree, [], "verdict: fix\nfindings:\n  - criterion: a-one AC1\n    file: src/a.ts\n    line: 1\n" +
    "    evidence: the value is never read\n    fix: read it\n    severity: minor\n    owner: a-one\n");
  assert.equal(found.code, 2, shown(found));
  write(tree, ".specs-inferno/intents/alpha/first-update.md", "src/a.ts:1 the value is named after the release\n");
  const line = /^base_commit: \w+$/m.exec(recorded(tree))[0];
  execFileSync(process.execPath, [path.join(__dirname, "state-transition.cjs"), "defer-finding", "--intent", "alpha", "--entry", "1",
    "--to", "first-update.md", "--reason", "after the release", "--file", path.join(tree, ".specs-inferno/state.yaml")], { cwd: tree, env: { ...process.env, SPECSMD_INFERNO_JOURNAL: "off" } });
  assert.match(recorded(tree), new RegExp(`^${line}$`, "m"));
});

/** Alpha, based on release, built on a branch that does not name it; main holds its commit already, so a step that read main finds nothing. */
function shelf(config) {
  const fixture = repo({ config, state: STATE.replace("base_branch: main", "base_branch: release") });
  git(fixture.root, ["branch", "release"]);
  const [tree, line] = ["feature", "line"].map((name) => path.join(path.dirname(fixture.root), name));
  git(fixture.root, ["worktree", "add", "-q", "-b", "feature/shelf", tree]);
  const own = commits(tree, "src/a.ts", "export const a = 3;\n", "the work");
  git(fixture.root, ["merge", "-q", "--ff-only", "feature/shelf"]);
  scanner(fixture);
  git(fixture.root, ["worktree", "add", "-q", line, "release"]);
  return { fixture, tree, line, own };
}

test("--intent on a branch of another name reads that intent's own base in every step", () => {
  const { fixture, tree, line, own } = shelf(GATED);
  const scan = JSON.parse(at(fixture, tree, ["scan", "--intent", "alpha", "--json"]).out);
  assert.ok(inRange(tree, scan.range).includes(own), scan.range);
  write(tree, ".specs-inferno/intents/alpha/scan.yaml", "lines: []\n");
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "scan"]);
  const sent = at(fixture, tree, ["review", "--intent", "alpha"]);
  assert.ok(inRange(tree, rangeOf(tree, sent.out)).includes(own), sent.out);

  for (const step of [["integrate"], ["gate"], ["gate", "--detach"]]) {
    commits(line, "docs/line.md", `${step.join(" ")}\n`, "the release line moved");
    const result = at(fixture, tree, [...step, "--intent", "alpha"]);
    assert.match(shown(result), /folded release into feature\/shelf/, step.join(" "));
  }
});

test("--intent on a branch of another name keeps the scan and the review of that intent over a fold of its own base", () => {
  const { fixture, tree, line } = shelf(OUTSIDE);
  const named = ["--intent", "alpha"];
  const folds = (body) => {
    commits(line, "docs/line.md", body, "the release line moved");
    git(tree, ["merge", "-q", "--no-edit", "release"]);
  };
  const sent = JSON.parse(at(fixture, tree, ["scan", ...named, "--json"]).out);
  folds("one\n");
  answers(sent);
  const collected = at(fixture, tree, ["scan", "--collect", ...named]);
  assert.equal(collected.code, 0, shown(collected));

  assert.equal(at(fixture, tree, ["review", ...named]).code, 3);
  assert.equal(records(fixture, tree, named).code, 0);
  folds("two\n");
  for (const step of ["gate", "green"]) {
    const result = at(fixture, tree, [step, ...named]);
    assert.equal(result.code, 0, `${step}: ${shown(result)}`);
  }
});
