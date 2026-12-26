/**
 * Ship's and teardown's delete of the run branch: it asks the base that holds the merge, never the
 * branch's own upstream or the branch the primary checkout is on.
 */
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { closed, git, repo, run, write } = require("./run-fixture.cjs");

const shown = (result) => result.out + result.err;
const listed = (fixture, branch) => git(fixture.root, ["branch", "--list", branch]).trim();

/** The intent closed and its branch pushed with an upstream one commit before its tip, as a push at READY leaves it. */
function readyPushed(fixture) {
  const made = closed(fixture);
  git(made.tree, ["push", "-q", "origin", `HEAD~1:refs/heads/${made.branch}`]);
  git(made.tree, ["fetch", "-q", "origin"]);
  git(made.tree, ["branch", `--set-upstream-to=origin/${made.branch}`]);
  return made;
}

function gated(fixture, tree) {
  const gate = run(fixture, ["gate", "--tree", tree]);
  assert.equal(gate.code, 0, shown(gate));
}

/** A run branch made by hand off release, with one commit of its own, in a worktree beside the primary on main. */
function onRelease(fixture) {
  const branch = "inferno-intent/alpha-20260901T000000Z";
  const tree = path.join(fixture.dir, "release-run");
  git(fixture.root, ["push", "-q", "origin", "main:refs/heads/release"]);
  git(fixture.root, ["fetch", "-q", "origin"]);
  git(fixture.root, ["worktree", "add", "-q", "--no-track", "-b", branch, tree, "origin/release"]);
  write(tree, "src/a.ts", "export const a = 5;\n");
  git(tree, ["commit", "-qam", "the work"]);
  return { tree, branch };
}

test("ship deletes a merged run branch whose upstream lags its tip, and exits 0", () => {
  const fixture = repo();
  const { tree, branch } = readyPushed(fixture);
  gated(fixture, tree);

  const result = run(fixture, ["ship", "alpha", "--tree", tree]);

  assert.equal(result.code, 0, shown(result));
  assert.match(result.out, /shipped/);
  assert.equal(listed(fixture, branch), "");
});

test("a tag with the run branch's name neither ships in its place nor keeps the branch", () => {
  const fixture = repo();
  const { tree, branch } = closed(fixture);
  gated(fixture, tree);
  git(tree, ["tag", branch, "HEAD~1"]);
  const tip = git(tree, ["rev-parse", "HEAD"]).trim();

  const result = run(fixture, ["ship", "alpha", "--tree", tree]);

  assert.equal(result.code, 0, shown(result));
  assert.equal(git(fixture.root, ["rev-parse", "main^2"]).trim(), tip, "the branch is what was merged");
  assert.equal(listed(fixture, branch), "");
});

test("teardown deletes a branch merged into a base the primary checkout is not on", () => {
  const fixture = repo();
  const { tree, branch } = onRelease(fixture);
  git(tree, ["push", "-q", "origin", "HEAD:release"]);

  const result = run(fixture, ["teardown", "--tree", tree, "--base", "release"]);

  assert.equal(result.code, 0, shown(result));
  assert.equal(fs.existsSync(tree), false);
  assert.equal(listed(fixture, branch), "");
  assert.equal(git(fixture.root, ["branch", "--show-current"]).trim(), "main");
});

test("in a repository with no remote ship deletes a merged branch, with an upstream or without one", () => {
  for (const upstream of [false, true]) {
    const fixture = repo();
    git(fixture.root, ["remote", "remove", "origin"]);
    const { tree, branch } = closed(fixture);
    if (upstream) {
      git(tree, ["branch", "behind", "HEAD~1"]);
      git(tree, ["branch", "--set-upstream-to=behind"]);
    }
    gated(fixture, tree);

    const result = run(fixture, ["ship", "alpha", "--tree", tree]);

    assert.equal(result.code, 0, `upstream ${upstream}: ${shown(result)}`);
    assert.equal(listed(fixture, branch), "", `upstream ${upstream}`);
  }
});

test("a run branch that took a commit after the merge is kept, and the line ship leaves is the delete against the base", () => {
  const fixture = repo();
  const { tree, branch } = readyPushed(fixture);
  gated(fixture, tree);
  // The commit lands between the merge and the delete: ship pushes the base in between, and the hook of that push makes it.
  const hooks = path.join(fixture.dir, "hooks");
  write(hooks, "pre-push", `#!/bin/sh\nunset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_PREFIX\ngit -C "${tree}" commit -q --allow-empty -m "late work"\n`);
  fs.chmodSync(path.join(hooks, "pre-push"), 0o755);
  git(fixture.root, ["config", "core.hooksPath", hooks]);

  const result = run(fixture, ["ship", "alpha", "--tree", tree]);

  assert.equal(result.code, 2, shown(result));
  assert.match(result.out, /main verified against origin\/main/);
  assert.notEqual(listed(fixture, branch), "");
  const left = `git -C ${fixture.root} branch --set-upstream-to=origin/main ${branch} && git -C ${fixture.root} branch -d ${branch}`;
  assert.ok(result.out.split("\n").includes(`left to do: ${left}`), result.out);
});
