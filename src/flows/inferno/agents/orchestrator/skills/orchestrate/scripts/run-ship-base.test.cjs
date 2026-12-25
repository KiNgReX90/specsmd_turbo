/**
 * Ship and teardown of an intent whose base the primary checkout does not stand on: the merge is
 * made and pushed on origin's base in a tree of its own, and the primary checkout stays as it is.
 */
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { STATE, closed, git, opened, repo, run, write } = require("./run-fixture.cjs");
const { dispatchDirectory } = require("./run-snapshot.cjs");

const shown = (result) => result.out + result.err;
const at = (fixture, ref) => git(fixture.root, ["rev-parse", ref]).trim();
const listed = (fixture, branch) => git(fixture.root, ["branch", "--list", branch]).trim();

/** A host whose intent alpha is based on release, with one file only release holds, and the primary on main. */
function releaseLine() {
  const fixture = repo({ state: STATE.replace("base_branch: main", "base_branch: release") });
  const line = path.join(fixture.dir, "line");
  git(fixture.root, ["worktree", "add", "-q", "--detach", line]);
  write(line, "src/r.ts", "export const r = 1;\n");
  git(line, ["add", "-A"]);
  git(line, ["commit", "-qm", "only on release"]);
  git(line, ["push", "-q", "origin", "HEAD:refs/heads/release"]);
  git(fixture.root, ["worktree", "remove", line]);
  git(fixture.root, ["fetch", "-q", "origin"]);
  return fixture;
}

function gated(fixture) {
  const made = closed(fixture);
  const gate = run(fixture, ["gate", "--tree", made.tree]);
  assert.equal(gate.code, 0, shown(gate));
  return made;
}

/** What the primary checkout is: its branch, its commit, what is edited in it, and one file of it. */
const primary = (fixture) => [
  git(fixture.root, ["branch", "--show-current"]), at(fixture, "HEAD"), git(fixture.root, ["status", "--porcelain"]),
  fs.readFileSync(path.join(fixture.root, "docs/b.md"), "utf8"),
];

test("ship of an intent based on release merges into origin's release and leaves the primary on main as it was", () => {
  const fixture = releaseLine();
  const { tree, branch } = gated(fixture);
  write(fixture.root, "docs/b.md", "edited by another session\n");
  const [before, main] = [primary(fixture), at(fixture, "origin/main")];

  const result = run(fixture, ["ship", "alpha", "--tree", tree]);

  assert.equal(result.code, 0, shown(result));
  assert.match(result.out, /^release verified against origin\/release$/m);
  assert.match(git(fixture.root, ["log", "-1", "--format=%s", "origin/release"]), new RegExp(`Merge branch '${branch}'`));
  assert.match(git(fixture.root, ["show", "origin/release:src/a.ts"]), /a = 7/);
  assert.deepEqual(primary(fixture), before);
  assert.equal(at(fixture, "origin/main"), main);
  assert.equal(fs.existsSync(tree), false);
  assert.equal(listed(fixture, branch), "");
  assert.equal(git(fixture.root, ["worktree", "list"]).trim().split("\n").length, 1, "the tree of the merge is gone too");
  const { claimable, blocked } = JSON.parse(run(fixture, ["select", "--json"]).out);
  assert.deepEqual([claimable, blocked.map(({ id, unmet, base }) => [id, unmet, base])], [[], [["beta", ["alpha"], null]]],
    "beta is based on main, so it waits until alpha is there too, whatever release holds");
  assert.match(run(fixture, ["select"]).out, /^blocked beta {2}waiting on alpha$/m, "main is the config's own base, so the line names none");
});

test("ship of an intent on another base removes its dispatch records, which only that base's ledger calls closed", () => {
  const fixture = releaseLine();
  const { tree } = opened(fixture);
  const log = run(fixture, ["dispatch-log", "alpha", "--item", "a-one", "--tier", "strong", "--agent", "builder", "--dispatch-id", "d-1"], { cwd: tree });
  assert.equal(log.code, 0, shown(log));
  const folder = path.join(fixture.cache, "specsmd-inferno", path.basename(fixture.root), "dispatch", path.basename(dispatchDirectory(tree)));
  assert.equal(fs.existsSync(folder), true);
  gated(fixture);

  const result = run(fixture, ["ship", "alpha", "--tree", tree]);

  assert.equal(result.code, 0, shown(result));
  assert.ok(result.out.includes(`removed ${folder}, the dispatch records of ${tree}`), result.out);
  assert.equal(fs.existsSync(folder), false);
});

test("ship of an intent on another base clears its plan's cross-check rounds, which only that base's ledger calls closed", () => {
  const fixture = releaseLine();
  const { tree } = gated(fixture);
  const plan = path.join(fixture.cache, "specsmd-inferno", path.basename(fixture.root), ".plans", "alpha");
  write(plan, "plan-rounds.json", "{}\n");

  const result = run(fixture, ["ship", "alpha", "--tree", tree]);

  assert.equal(result.code, 0, shown(result));
  assert.equal(fs.existsSync(plan), false);
});

test("a ship whose push origin refuses merged nothing, and the same call ships it later", () => {
  const fixture = releaseLine();
  const { tree, branch } = gated(fixture);
  const hook = path.join(fixture.remote, "hooks", "pre-receive");
  write(path.dirname(hook), "pre-receive", "#!/bin/sh\nexit 1\n");
  fs.chmodSync(hook, 0o755);
  const release = at(fixture, "origin/release");

  const refused = run(fixture, ["ship", "alpha", "--tree", tree]);

  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, /PUSH_REFUSED/);
  assert.equal(at(fixture, "origin/release"), release);
  assert.equal(fs.existsSync(tree), true);
  assert.notEqual(listed(fixture, branch), "");
  fs.rmSync(hook);
  const shipped = run(fixture, ["ship", "alpha", "--tree", tree]);
  assert.equal(shipped.code, 0, shown(shipped));
});

test("teardown reads the base of the branch's intent, and refuses a branch only another base holds", () => {
  const fixture = releaseLine();
  const { tree, branch } = closed(fixture);
  git(tree, ["push", "-q", "origin", "HEAD:release"]);
  assert.match(run(fixture, ["select"]).out, new RegExp(`leftover alpha  ${tree}  merged into release; run `));
  // A later commit that origin's main holds and origin's release does not.
  write(tree, "src/a.ts", "export const a = 9;\n");
  git(tree, ["commit", "-qam", "work after the merge"]);
  git(tree, ["push", "-q", "origin", "HEAD:main"]);
  const refused = run(fixture, ["teardown", "--tree", tree]);
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, /NOT_MERGED.*origin\/release does not hold/);

  git(tree, ["reset", "-q", "--hard", "HEAD~1"]);
  const removed = run(fixture, ["teardown", "--tree", tree]);
  assert.equal(removed.code, 0, shown(removed));
  assert.equal(listed(fixture, branch), "");
});

test("teardown refuses the tree of an intent only its own base's ledger has in progress", () => {
  const fixture = releaseLine();
  const { tree } = opened(fixture);
  const result = run(fixture, ["teardown", "--tree", tree]);
  assert.equal(result.code, 2, shown(result));
  assert.match(result.err, /LIVE_RUN/);
  assert.equal(fs.existsSync(tree), true);
});

test("a gate in the tree of such an intent folds what origin's release took since, never main", () => {
  const fixture = releaseLine();
  const { tree } = closed(fixture);
  write(fixture.root, "docs/main-only.md", "main moved\n");
  git(fixture.root, ["add", "-A"]);
  git(fixture.root, ["commit", "-qm", "only on main"]);
  const line = path.join(fixture.dir, "later");
  git(fixture.root, ["worktree", "add", "-q", "--detach", line, "origin/release"]);
  write(line, "docs/release-only.md", "release moved\n");
  git(line, ["add", "-A"]);
  git(line, ["commit", "-qm", "later on release"]);
  git(line, ["push", "-q", "origin", "HEAD:release"]);

  const result = run(fixture, ["gate", "--tree", tree]);

  assert.match(result.out, /^folded release into inferno-intent\/alpha-/m, shown(result));
  assert.equal(fs.existsSync(path.join(tree, "docs/release-only.md")), true);
  assert.equal(fs.existsSync(path.join(tree, "docs/main-only.md")), false);
});
