/**
 * A merge over an index another git process holds. git 2.43 then leaves the merge open beside an index that
 * equals HEAD and says to commit it, and that commit records the other side as merged and none of its content.
 * Later gits leave nothing. Each case runs on the git of this machine and on a stand-in that answers as 2.43 does.
 */
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { closed, git, repo, run, write } = require("./run-fixture.cjs");
const {
  SHIP, STEPS, gated, gitPath, gitThat, heldOnceAside, hold, leaveOpen, letGo, moved, named, open, originMoves, putAside, script, shown, stash, text,
} = require("./run-fold-held-fixture.cjs");
const { forgetUnwritten, openMerge } = require("./run-dirt.cjs");
const { foldBase } = require("./run-gate.cjs");

for (const old of [false, true]) {
  const on = old ? "a git that leaves the merge open" : "this git";

  for (const step of STEPS) {
    test(`a fold ${step[0]} cannot write over a held index leaves no merge open, and its way out brings main in, on ${on}`, () => {
      const { fixture, tree } = moved();
      hold(tree);
      const refused = run(fixture, [...step, "--tree", tree], gitThat(fixture, { old }));
      assert.equal(refused.code, 2, shown(refused));
      assert.match(shown(refused), /failed with no conflicted file/);
      assert.equal(open(tree), false, `${step[0]} leaves a merge open that holds nothing of main`);
      assert.doesNotMatch(shown(refused), /git merge/, "nothing is open, and a merge by hand over the held index would leave one");
      letGo(refused, tree);
      run(fixture, [...step, "--tree", tree]);
      assert.equal(git(tree, ["show", "HEAD:docs/b.md"]), "main moved\n");
      assert.equal(git(tree, ["status", "--porcelain"]), "");
    });
  }

  test(`a ship that cannot write origin's commits or the intent into the primary leaves no merge open there, on ${on}`, () => {
    const { fixture, tree } = gated();
    originMoves(fixture);
    write(fixture.root, "docs/own.md", "not pushed yet\n");
    git(fixture.root, ["add", "-A"]);
    git(fixture.root, ["commit", "-qm", "not pushed yet"]);
    const refusedThenAgain = (what) => {
      const head = git(fixture.root, ["rev-parse", "HEAD"]);
      hold(fixture.root);
      const refused = run(fixture, [...SHIP, "--tree", tree], gitThat(fixture, { old }));
      assert.equal(refused.code, 2, shown(refused));
      assert.equal(open(fixture.root), false, `the primary keeps a merge open that holds nothing of ${what}`);
      assert.equal(git(fixture.root, ["rev-parse", "HEAD"]), head);
      assert.match(refused.err, /\. Nothing was merged there: another git process .*, then run ship again$/m);
      letGo(refused, fixture.root);
      return run(fixture, [...SHIP, "--tree", tree]);
    };
    const folded = refusedThenAgain("what origin brought");
    assert.equal(folded.code, 3, shown(folded));
    assert.equal(git(fixture.root, ["show", "main:docs/origin.md"]), "origin moved\n");
    assert.equal(run(fixture, ["gate", "--tree", tree]).code, 0);
    const shipped = refusedThenAgain("the intent");
    assert.equal(shipped.code, 0, shown(shipped));
    assert.equal(git(fixture.root, ["show", "origin/main:src/a.ts"]), "export const a = 7;\n");
    assert.equal(git(fixture.root, ["show", "origin/main:docs/origin.md"]), "origin moved\n");
  });

  for (const gone of [true, false]) {
    test(`edits a merge in the primary put aside are ${gone ? "back" : "named"} when its index is held ${gone ? "for a moment" : "on"}, on ${on}`, () => {
      const { fixture, tree } = gated();
      write(fixture.root, "docs/b.md", "edited by another session\n");
      if (!old) heldOnceAside(fixture.root);
      const refused = run(fixture, [...SHIP, "--tree", tree], gitThat(fixture, { old, gone }));
      assert.equal(refused.code, 2, shown(refused));
      assert.equal(open(fixture.root), false, "the primary keeps a merge open that holds nothing of the intent");
      assert.equal(fs.existsSync(gitPath(fixture.root, "MERGE_AUTOSTASH")), false);
      if (gone) {
        assert.match(refused.err, /\. Nothing was merged there: put that right, then run ship again$/m);
        assert.deepEqual(stash(fixture.root), []);
      } else {
        letGo(refused, fixture.root);
        const [, dir, kept] = refused.err.match(/\. The uncommitted edits git put aside for it are in the stash: git -C (\S+) stash apply ([0-9a-f]{40}) brings them back$/m);
        assert.deepEqual([dir, [kept]], [fixture.root, stash(fixture.root)]);
        git(dir, ["stash", "apply", kept]);
      }
      assert.equal(text(fixture.root, "docs/b.md"), "edited by another session\n");
      const shipped = run(fixture, [...SHIP, "--tree", tree]);
      assert.equal(shipped.code, 0, shown(shipped));
      assert.equal(git(fixture.root, ["show", "main:src/a.ts"]), "export const a = 7;\n");
      assert.equal(text(fixture.root, "docs/b.md"), "edited by another session\n");
    });
  }
}

test("a stash entry another session makes meanwhile is never named as the merge's, though every worktree shares the stash", () => {
  const fixture = repo();
  const other = path.join(fixture.dir, "other");
  git(fixture.root, ["worktree", "add", "-q", "-b", "other", other]);
  const before = openMerge(fixture.root);
  putAside(other, "docs/b.md", "my own work");
  const quiet = { status: 1, stdout: "" };
  assert.equal(forgetUnwritten(fixture.root, before, quiet).aside, "", "a stash of its own on the same commit");
  git(other, ["commit", "-q", "--allow-empty", "-m", "its own commit"]);
  putAside(other, "docs/b.md", "autostash");
  assert.equal(forgetUnwritten(fixture.root, before, quiet).aside, "", "an autostash of another commit");
  const entry = putAside(fixture.root, "docs/b.md", "autostash");
  assert.equal(forgetUnwritten(fixture.root, before, quiet).aside, "", "an autostash of another merge here");
  assert.match(forgetUnwritten(fixture.root, before, named(entry)).aside, new RegExp(` stash apply ${entry} brings them back$`));
});

test("edits an earlier merge put aside and never gave back stay where they are when a merge of our own is forgotten", () => {
  const { root } = repo();
  const earlier = putAside(root, "docs/b.md", "earlier");
  git(root, ["stash", "drop", "-q"]);
  git(root, ["update-ref", "MERGE_AUTOSTASH", earlier]);
  const before = openMerge(root);
  leaveOpen(root, git(root, ["commit-tree", "HEAD^{tree}", "-p", "HEAD", "-m", "side"]).trim());
  forgetUnwritten(root, before, { status: 1, stdout: "" });
  assert.equal(open(root), false);
  assert.equal(git(root, ["rev-parse", "MERGE_AUTOSTASH"]).trim(), earlier);
  assert.equal(text(root, "docs/b.md"), "docs\n");
});

test("a fold of a step that shares its tree names a sibling's edits git put aside by the host's own merge.autoStash", () => {
  const { root } = repo();
  git(root, ["config", "merge.autoStash", "true"]);
  git(root, ["checkout", "-q", "-b", "intent"]);
  git(root, ["commit", "-q", "--allow-empty", "-m", "the work"]);
  git(root, ["checkout", "-q", "main"]);
  write(root, "src/b.ts", "main moved\n");
  git(root, ["commit", "-qam", "main moved"]);
  git(root, ["checkout", "-q", "intent"]);
  write(root, "docs/b.md", "a sibling's edit\n");
  heldOnceAside(root);
  let kept;
  assert.throws(() => foldBase(root, "main"), (error) => {
    [kept] = stash(root);
    assert.equal(error.code, "FOLD_FAILED");
    assert.ok(error.message.endsWith(`, then run the step again. The uncommitted edits git put aside for it are in the stash: git -C ${root} stash apply ${kept} brings them back.`), error.message);
    return true;
  });
  assert.equal(open(root), false);
  fs.rmSync(gitPath(root, "index.lock"));
  git(root, ["stash", "apply", kept]);
  assert.equal(text(root, "docs/b.md"), "a sibling's edit\n");
  foldBase(root, "main");
  assert.equal(git(root, ["show", "HEAD:src/b.ts"]), "main moved\n");
});

test("edits a fast forward of the primary put aside are named too, where git keeps them in the stash", () => {
  const fixture = repo();
  const { tree } = closed(fixture);
  originMoves(fixture);
  const before = putAside(fixture.root, "src/b.ts", "autostash");
  hold(fixture.root);
  const early = run(fixture, [...SHIP, "--tree", tree]);
  assert.equal(early.code, 2, shown(early));
  assert.doesNotMatch(early.err, /put aside/, "an entry that stood before is not this merge's");
  letGo(early, fixture.root);
  write(fixture.root, "docs/b.md", "edited by another session\n");
  heldOnceAside(fixture.root);
  const refused = run(fixture, [...SHIP, "--tree", tree]);
  assert.equal(refused.code, 2, shown(refused));
  letGo(refused, fixture.root);
  const [kept, rest] = stash(fixture.root);
  assert.equal(rest, before);
  assert.ok(refused.err.includes(`git -C ${fixture.root} stash apply ${kept} brings them back`), refused.err);
  git(fixture.root, ["stash", "apply", kept]);
  assert.equal(text(fixture.root, "docs/b.md"), "edited by another session\n");
});

for (const step of STEPS) {
  test(`${step[0]} names a merge left open by hand that holds nothing of main, with a way out that brings main in`, () => {
    const { fixture, tree } = moved();
    leaveOpen(tree, "main");
    const refused = run(fixture, [...step, "--tree", tree]);
    assert.equal(refused.code, 2, shown(refused));
    assert.ok(open(tree), "it is not this call's to forget");
    assert.match(shown(refused), /nothing of it stands in the index, and a commit records it as merged all the same\. Run git merge --quit and fold again, or, /);
    git(tree, ["merge", "--quit"]);
    run(fixture, [...step, "--tree", tree]);
    assert.equal(git(tree, ["show", "HEAD:docs/b.md"]), "main moved\n");
  });

  test(`a merge ${step[0]} opened whose content is staged stays open, as after a commit hook that refused`, () => {
    const { fixture, tree } = moved();
    script(path.join(fixture.root, ".git"), "hooks/pre-merge-commit", "echo 'no merge today' >&2\nexit 1\n");
    const refused = run(fixture, [...step, "--tree", tree]);
    assert.equal(refused.code, 2, shown(refused));
    assert.ok(open(tree));
    assert.equal(git(tree, ["diff", "--cached", "--name-only"]), "docs/b.md\n");
    assert.doesNotMatch(shown(refused), /git merge --quit|another git process/);
  });
}

test("a fold over a merge left open by hand that holds nothing never says to commit a sibling's edit, which would close it", () => {
  const { tree } = moved();
  leaveOpen(tree, "main");
  write(tree, "docs/b.md", "a sibling's edit\n");
  assert.throws(() => foldBase(tree, "main"), { code: "TREE_BUSY", message: /is open in this tree, so git folds nothing over it: nothing of it stands in the index/ });
  git(tree, ["merge", "--quit"]);
  assert.throws(() => foldBase(tree, "main"), { code: "DIRTY", message: /docs\/b\.md\. Commit or discard them/ });
});

test("a ship names an empty merge that stood open in the primary, and leaves it", () => {
  const { fixture, tree, branch } = gated();
  leaveOpen(fixture.root, branch);
  const refused = run(fixture, [...SHIP, "--tree", tree]);
  assert.equal(refused.code, 2, shown(refused));
  assert.ok(open(fixture.root));
  assert.match(refused.err, /\. A merge stood open there already: nothing of it .* Run git merge --quit and .*, then run ship again$/m);
  git(fixture.root, ["merge", "--quit"]);
  const shipped = run(fixture, [...SHIP, "--tree", tree]);
  assert.equal(shipped.code, 0, shown(shipped));
  assert.equal(git(fixture.root, ["show", "main:src/a.ts"]), "export const a = 7;\n");
});

test("a merge in the primary that conflicts stays open, and nothing says it was not merged", () => {
  const fixture = repo();
  const { tree } = closed(fixture);
  originMoves(fixture, "docs/b.md");
  write(fixture.root, "docs/b.md", "not pushed yet\n");
  git(fixture.root, ["commit", "-qam", "not pushed yet"]);
  write(fixture.root, "src/b.ts", "edited by another session\n");
  const refused = run(fixture, [...SHIP, "--tree", tree]);
  assert.equal(refused.code, 2, shown(refused));
  assert.ok(open(fixture.root));
  assert.equal(git(fixture.root, ["diff", "--name-only", "--diff-filter=U"]), "docs/b.md\n");
  assert.ok(fs.existsSync(gitPath(fixture.root, "MERGE_AUTOSTASH")), "git brings the edits back when the merge is committed");
  assert.doesNotMatch(refused.err, /Nothing was merged|nothing of it stands/);
});
