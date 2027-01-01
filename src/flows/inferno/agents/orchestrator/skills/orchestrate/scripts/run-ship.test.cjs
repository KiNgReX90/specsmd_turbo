const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { CONFIG, STATE, closed, git, lines, opened, repo, run, write } = require("./run-fixture.cjs");

test("ship asks for the gate when the folded tree has no green marker", () => {
  const fixture = repo();
  const { tree } = closed(fixture);
  const result = run(fixture, ["ship", "alpha", "--tree", tree]);
  assert.equal(result.code, 3);
  assert.match(result.out, /run gate first/);
});

test("ship merges, pushes, and tears the worktree and branch down", () => {
  const fixture = repo();
  const { tree, branch } = closed(fixture);
  assert.equal(run(fixture, ["gate", "--tree", tree]).code, 0);
  const result = run(fixture, ["ship", "alpha", "--tree", tree]);

  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /shipped/);
  assert.match(git(fixture.root, ["log", "-1", "--pretty=%s"]), new RegExp(`Merge branch '${branch}'`));
  assert.equal(git(fixture.root, ["rev-parse", "main"]), git(fixture.root, ["rev-parse", "origin/main"]));
  assert.equal(fs.existsSync(tree), false);
  assert.equal(git(fixture.root, ["branch", "--list", branch]).trim(), "");
});

test("ship prints one line per cause of its own intent, which goes with the merge", () => {
  const fixture = repo();
  const { tree } = closed(fixture);
  const log = ".specs-inferno/causes.log";
  write(tree, log, "2026-10-01\talpha\ta-one\t4\tflow\tladder\tthe way round\n2026-10-01\tbeta\tb-one\t4\tplan\tplanner\tanother promise\n");
  git(tree, ["add", log]);
  git(tree, ["commit", "-qm", "two causes"]);
  assert.equal(run(fixture, ["gate", "--tree", tree]).code, 0);
  const result = run(fixture, ["ship", "alpha", "--tree", tree]);
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(lines(result.out).filter((line) => line.startsWith("cause ")), ["cause a-one: 4 misses, flow: the way round"]);
  assert.equal(fs.existsSync(path.join(fixture.root, log)), true);
});

test("ship merges with a dirty primary checkout and keeps its edits", () => {
  const fixture = repo();
  const { tree, branch } = closed(fixture);
  assert.equal(run(fixture, ["gate", "--tree", tree]).code, 0);
  // Another session's edit to a file the intent never touched, plus an untracked note.
  write(fixture.root, "docs/b.md", "docs, edited by another session\n");
  write(fixture.root, "HANDOFF.md", "another session's note\n");
  const result = run(fixture, ["ship", "alpha", "--tree", tree]);

  assert.equal(result.code, 0, result.out + result.err);
  assert.match(git(fixture.root, ["log", "-1", "--pretty=%s"]), new RegExp(`Merge branch '${branch}'`));
  assert.equal(fs.readFileSync(path.join(fixture.root, "docs/b.md"), "utf8"), "docs, edited by another session\n");
  assert.equal(fs.existsSync(path.join(fixture.root, "HANDOFF.md")), true);
});

test("a fold git refuses with no conflicted file prints what git said, and a real conflict its files", () => {
  const fixture = repo();
  const { tree, branch } = closed(fixture);
  write(fixture.root, "src/a.ts", "export const a = 9;\n");
  git(fixture.root, ["commit", "-qam", "main moved"]);
  git(fixture.root, ["push", "-q", "origin", "main"]);
  // A merge already open: every git refuses it in the same words, where the words over a held index differ (run-fold-held.test.cjs).
  const open = path.resolve(tree, git(tree, ["rev-parse", "--git-path", "MERGE_HEAD"]).trim());
  write(path.dirname(open), "MERGE_HEAD", git(tree, ["rev-parse", "main"]));
  const refused = run(fixture, ["ship", "alpha", "--tree", tree]);
  assert.equal(refused.code, 2, refused.out + refused.err);
  const said = lines(refused.out);
  assert.equal(said[0], `merging main into ${branch} failed with no conflicted file, and git said:`);
  assert.match(said[1], /MERGE_HEAD/);
  assert.ok(said.length > 4, `what git says past its first line, before the two lines of ship's own: ${refused.out}`);
  assert.equal(said[said.length - 1], "put that right in the worktree, then run ship again. Nothing else was done.");
  assert.doesNotMatch(refused.out, /conflict folding/);

  fs.rmSync(open);
  const conflict = run(fixture, ["ship", "alpha", "--tree", tree]);
  assert.equal(conflict.code, 2, conflict.out + conflict.err);
  assert.deepEqual(lines(conflict.out), [
    `conflict folding main into ${branch}:`, "src/a.ts", "resolve them in the worktree, commit, then run ship again. Nothing else was done.",
  ]);
});

/** Commit 2,200 generated files with long names in `root`, each holding `body`: git names every one, in more than 1 MiB. */
function generated(root, body) {
  const dir = `vendor/${"gift-card-".repeat(23)}`;
  for (let at = 0; at < 2200; at += 1) write(root, `${dir}/${"catalogue-".repeat(22)}${at}.ts`, body);
  git(root, ["add", "-A"]);
  git(root, ["commit", "-qm", "generated files"]);
}

test("a fold git says more than 1 MiB about ends as git ended it: a merge is in and closed, and a conflict names its files", () => {
  const fixture = repo();
  const { tree, branch } = closed(fixture);
  generated(fixture.root, "of the base\n");
  git(fixture.root, ["push", "-q", "origin", "main"]);
  const folded = run(fixture, ["ship", "alpha", "--tree", tree]);
  assert.equal(folded.code, 3, folded.out + folded.err);
  assert.equal(lines(folded.out)[0], `${branch} is not green after folding main in`);
  assert.equal(git(tree, ["rev-parse", "HEAD^2"]), git(fixture.root, ["rev-parse", "main"]));
  assert.equal(fs.existsSync(path.resolve(tree, git(tree, ["rev-parse", "--git-path", "MERGE_HEAD"]).trim())), false, "the merge is closed");

  const other = repo();
  const { tree: apart, branch: own } = closed(other);
  generated(other.root, "of the base\n");
  git(other.root, ["push", "-q", "origin", "main"]);
  generated(apart, "of the intent\n");
  const conflict = run(other, ["ship", "alpha", "--tree", apart]);
  assert.equal(conflict.code, 2, conflict.out + conflict.err);
  const said = lines(conflict.out);
  assert.equal(said[0], `conflict folding main into ${own}:`);
  assert.match(said[1], /^vendor\//);
  assert.equal(said[said.length - 1], "resolve them in the worktree, commit, then run ship again. Nothing else was done.");
  assert.equal(git(apart, ["diff", "--name-only", "--diff-filter=U"]).trim().split("\n").length, 2200);
});

test("ship refuses an intent that is not closed", () => {
  const fixture = repo();
  const { tree } = opened(fixture);
  const result = run(fixture, ["ship", "alpha", "--tree", tree]);
  assert.equal(result.code, 2);
  assert.match(result.out + result.err, /completed/);
});

test("with no remote ship refuses when the primary checkout is not on the base branch, and with one it ships on origin's", () => {
  for (const remote of [false, true]) {
    const fixture = repo();
    if (!remote) git(fixture.root, ["remote", "remove", "origin"]);
    const { tree } = closed(fixture);
    const gate = run(fixture, ["gate", "--tree", tree]);
    assert.equal(gate.code, 0, gate.out + gate.err);
    git(fixture.root, ["checkout", "-q", "-b", "sidetrack"]);
    const head = git(fixture.root, ["rev-parse", "HEAD"]);
    const result = run(fixture, ["ship", "alpha", "--tree", tree]);
    assert.equal(result.code, remote ? 0 : 2, result.out + result.err);
    if (remote) assert.match(git(fixture.root, ["show", "origin/main:src/a.ts"]), /a = 7/);
    else assert.match(result.err, /NOT_ON_BASE.*the primary checkout is on sidetrack, not the base branch main/);
    assert.equal(git(fixture.root, ["branch", "--show-current"]).trim(), "sidetrack");
    assert.equal(git(fixture.root, ["rev-parse", "HEAD"]), head);
  }
});

// --- teardown ------------------------------------------------------------
/** Merge alpha by hand from the primary checkout, the way a host without the gate does. */
function mergedByHand(fixture) {
  const { tree, branch } = closed(fixture);
  git(fixture.root, ["merge", "-q", "--no-ff", "-m", `Merge branch '${branch}'`, branch]);
  git(fixture.root, ["push", "-q", "origin", "main"]);
  return { tree, branch };
}

test("teardown removes a merged worktree and its branch", () => {
  const fixture = repo();
  const { tree, branch } = mergedByHand(fixture);
  const result = run(fixture, ["teardown", "--tree", tree]);

  assert.equal(result.code, 0, result.out + result.err);
  assert.equal(fs.existsSync(tree), false);
  assert.equal(git(fixture.root, ["branch", "--list", branch]).trim(), "");
});

test("teardown resolves the base of an intent that names none from the selected host config", () => {
  const fixture = repo({ state: STATE.replace("    base_branch: main\n", "") });
  const { tree } = mergedByHand(fixture);
  write(fixture.root, ".specs-inferno/config.yaml", CONFIG.replace("base_branch: main", "base_branch: missing-base"));
  write(fixture.root, ".specs-inferno/config.codex.yaml", "delivery:\n  base_branch: main\n");
  const result = run(fixture, ["teardown", "--tree", tree, "--config", ".specs-inferno/config.codex.yaml"]);
  assert.equal(result.code, 0, result.out + result.err);
  assert.equal(fs.existsSync(tree), false);
});

test("teardown refuses a worktree whose commits the base does not hold", () => {
  const fixture = repo();
  const { tree, branch } = mergedByHand(fixture);
  write(tree, "src/a.ts", "export const a = 9;\n");
  git(tree, ["commit", "-qam", "work after the merge"]);
  const result = run(fixture, ["teardown", "--tree", tree]);

  assert.equal(result.code, 2);
  assert.match(result.out + result.err, /Ship it first/);
  assert.equal(fs.existsSync(tree), true);
  assert.notEqual(git(fixture.root, ["branch", "--list", branch]).trim(), "");
});

test("teardown refuses the worktree of an intent still in progress", () => {
  const fixture = repo();
  const { tree } = opened(fixture);
  const result = run(fixture, ["teardown", "--tree", tree]);

  assert.equal(result.code, 2);
  assert.match(result.out + result.err, /in progress/);
  assert.equal(fs.existsSync(tree), true);
});

test("select names a merged worktree its intent no longer needs as a leftover", () => {
  const fixture = repo();
  const { tree, branch } = mergedByHand(fixture);
  const result = JSON.parse(run(fixture, ["select", "--json"]).out);
  assert.deepEqual(result.leftovers, [{ id: "alpha", path: tree, branch }]);
  assert.match(run(fixture, ["select"]).out, new RegExp(`leftover alpha  ${tree}`));
});

test("select never calls a claimed intent's worktree a leftover", () => {
  const fixture = repo();
  opened(fixture);
  const result = JSON.parse(run(fixture, ["select", "--json"]).out);
  assert.deepEqual(result.leftovers, []);
});


test("ship checks the proofs from its selected host config", () => {
  const fixture = repo();
  const { tree } = closed(fixture);
  const config = ".specs-inferno/config.codex.yaml";
  write(tree, config, CONFIG.replace("echo always", "echo codex always"));
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "Codex gate configuration"]);
  const gated = run(fixture, ["gate", "--tree", tree, "--config", config]);
  assert.equal(gated.code, 0, gated.out + gated.err);
  assert.equal(run(fixture, ["green", "--tree", tree, "--config", ".specs-inferno/config.yaml"]).code, 3);
  const shipped = run(fixture, ["ship", "alpha", "--tree", tree, "--config", config]);
  assert.equal(shipped.code, 0, shipped.out + shipped.err);
  assert.match(shipped.out, /shipped/);
  assert.equal(fs.existsSync(tree), false);
});

test("ship sends a refused intent review back and names the record call that comes next", () => {
  const fixture = repo();
  const { tree } = closed(fixture);
  assert.equal(run(fixture, ["gate", "--tree", tree]).code, 0);
  const rel = ".specs-inferno/archive/intents/alpha/review.yaml";
  write(tree, rel, `${fs.readFileSync(path.join(tree, rel), "utf8")}notes: kept for later\n`);
  git(tree, ["commit", "-qam", "a note in the review"]);

  const result = run(fixture, ["ship", "alpha", "--tree", tree]);

  assert.equal(result.code, 3, result.out + result.err);
  const { intentRecordCall } = require("./run-call.cjs");
  const owed = result.out.split("\n").find((line) => line.startsWith("intent review owed: "));
  assert.ok(owed, result.out);
  assert.ok(owed.endsWith(`send this back to the reviewer that wrote the file, then run ${intentRecordCall(tree)} to record it.`), owed);
  assert.doesNotMatch(result.out, /the same command/);
});
