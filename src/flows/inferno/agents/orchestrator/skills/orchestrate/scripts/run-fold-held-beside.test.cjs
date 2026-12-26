/**
 * A merge over an index another git process holds, beside what other sessions do meanwhile: a file they stage, a
 * commit of theirs, a merge of theirs that is only finishing. run-fold-held.test.cjs holds the merge alone.
 */
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { git, lines, opened, repo, run, write } = require("./run-fixture.cjs");
const {
  SHIP, STEPS, gated, gitPath, gitThat, hold, killedOnce, leaveOpen, moved, named, open, originMoves, putAside, script, shown, stash, text,
} = require("./run-fold-held-fixture.cjs");
const { forgetUnwritten, mergeAside, openMerge } = require("./run-dirt.cjs");
const { foldBase } = require("./run-gate.cjs");
const { refuseOpenFold } = require("./run-prove-fold.cjs");

// A `git add` that held the index ends right after the merge failed on it, so its file is staged beside the open merge.

test("a ship refused over another session's git add leaves that file staged and no merge its commit would close", () => {
  const { fixture, tree } = gated();
  write(fixture.root, "own.bin", "another session\n");
  hold(fixture.root);
  const refused = run(fixture, [...SHIP, "--tree", tree], gitThat(fixture, { old: true, gone: true, adds: "own.bin" }));
  assert.equal(refused.code, 2, shown(refused));
  assert.equal(open(fixture.root), false, "the next commit there records the intent as merged and drops it");
  assert.match(refused.err, /\. Nothing was merged there: put that right, then run ship again$/m);
  assert.equal(git(fixture.root, ["diff", "--cached", "--name-only"]), "own.bin\n");
  git(fixture.root, ["commit", "-qm", "its own file"]);
  run(fixture, [...SHIP, "--tree", tree]);
  assert.equal(git(tree, ["show", "HEAD:src/a.ts"]), "export const a = 7;\n");
  assert.equal(git(tree, ["show", "HEAD:own.bin"]), "another session\n");
});

/** An integrate in alpha's open tree, whose base moved in docs/b.md, over the `git add` of a sibling's `file`. */
function overAnAdd(file) {
  const fixture = repo();
  const { tree } = opened(fixture);
  write(tree, "src/a.ts", "export const a = 7;\n");
  git(tree, ["commit", "-qam", "the work"]);
  write(fixture.root, "docs/b.md", "main moved\n");
  git(fixture.root, ["commit", "-qam", "main moved"]);
  write(tree, file, "a sibling's\n");
  hold(tree);
  const integrate = (options) => run(fixture, ["integrate", "--tree", tree, "--base", "main"], options);
  const refused = integrate(gitThat(fixture, { old: true, gone: true, adds: file }));
  assert.equal(refused.code, 2, shown(refused));
  assert.equal(open(tree), false, "the sibling's commit records main as merged and drops it");
  assert.match(refused.err, /^ERROR \[FOLD_FAILED\]/m);
  assert.doesNotMatch(refused.err, /commit/i, "nothing here is to be committed");
  assert.equal(git(tree, ["diff", "--cached", "--name-only"]), `${file}\n`);
  git(tree, ["commit", "-qm", "the sibling's item"]);
  return { tree, again: integrate() };
}

test("a fold refused over a sibling's git add of a new file forgets its merge, and the next one brings main in", () => {
  const { tree, again } = overAnAdd("src/new.ts");
  assert.equal(git(tree, ["show", "HEAD:docs/b.md"]), "main moved\n", shown(again));
});

test("a fold refused over a sibling's git add of a file main changed forgets its merge too, and the next one shows the conflict", () => {
  const { again } = overAnAdd("docs/b.md");
  assert.match(again.err, /^ERROR \[FOLD_CONFLICT\] conflict folding main into \S+: docs\/b\.md\./m, shown(again));
});

/** A repository on `intent`, which main has passed in docs/b.md and src/b.ts, with `ours` committed on the intent. */
function apart(ours = {}) {
  const { root } = repo();
  git(root, ["checkout", "-q", "-b", "intent"]);
  write(root, "src/a.ts", "export const a = 7;\n");
  for (const [file, body] of Object.entries(ours)) write(root, file, body);
  git(root, ["commit", "-qam", "the work"]);
  git(root, ["checkout", "-q", "main"]);
  write(root, "docs/b.md", "main moved\n");
  write(root, "src/b.ts", "main moved\n");
  git(root, ["commit", "-qam", "main moved"]);
  git(root, ["checkout", "-q", "intent"]);
  return root;
}

/** Stage `body` as `file`. */
function stage(root, file, body) {
  write(root, file, body);
  git(root, ["add", file]);
}

/** What a step is told of the merge open in `root`. */
function told(root) {
  try {
    refuseOpenFold(root, "run it again");
  } catch (error) {
    return error.message;
  }
  return "";
}

test("an open merge is called empty whatever a sibling staged beside it, and never once somebody resolved a part of it", () => {
  const empty = /is open in this tree, so .*: nothing of it stands in the index, .* git merge --quit /;
  const real = /is open in this tree, so .*: resolve it so both sides' goals survive, commit it, then run it again$/;
  for (const ours of [{}, { "docs/b.md": "the intent's\n" }]) {
    const clean = Object.keys(ours).length === 0;
    const root = apart(ours);
    leaveOpen(root, "main");
    stage(root, "src/new.ts", "a sibling's\n");
    assert.match(told(root), empty, `a sibling's new file, ${clean ? "clean" : "in conflict"}`);
    forgetUnwritten(root, { merge: null, aside: null }, { status: 1, stdout: "" });
    assert.equal(open(root), false, "and a merge of our own is forgotten");
    leaveOpen(root, "main");
    stage(root, "src/b.ts", "main moved\n");
    assert.match(told(root), real, "one file as main has it, the other as it was");
    forgetUnwritten(root, { merge: null, aside: null }, { status: 1, stdout: "" });
    assert.ok(open(root), "a merge that brought something in stays");
    stage(root, "src/b.ts", "main moved, and ours\n");
    assert.match(told(root), real, "resolved by hand to neither side");
    git(root, ["checkout", "-q", "HEAD", "--", "src/b.ts"]);
    git(root, ["rm", "-qf", "src/new.ts"]);
    assert.match(told(root), empty, "every file as it was");
    if (clean) continue;
    stage(root, "docs/b.md", "both\n");
    forgetUnwritten(root, { merge: null, aside: null }, { status: 1, stdout: "" });
    assert.ok(open(root), "git itself resolves a conflict it met before, as with rerere.autoUpdate");
  }
});

test("a merge resolved to what main did with a file it deleted is not called empty", () => {
  const { root } = repo();
  git(root, ["checkout", "-q", "-b", "intent"]);
  stage(root, "docs/b.md", "the intent's\n");
  git(root, ["commit", "-qm", "the work"]);
  git(root, ["checkout", "-q", "main"]);
  git(root, ["rm", "-q", "docs/b.md"]);
  git(root, ["commit", "-qm", "gone"]);
  git(root, ["checkout", "-q", "intent"]);
  assert.throws(() => git(root, ["merge", "-q", "main"]));
  git(root, ["rm", "-q", "docs/b.md"]);
  assert.match(told(root), /resolve it so both sides' goals survive/);
});

test("a git that cannot merge two commits on its own still tells a sibling's file from a resolved one, and calls nothing empty it cannot read", () => {
  const root = apart();
  const bin = path.join(path.dirname(root), "bin-no-merge-tree");
  script(bin, "git", `[ "$1" = merge-tree ] && exit 129\nexec '${execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim()}' "$@"\n`);
  const before = process.env.PATH;
  process.env.PATH = `${bin}${path.delimiter}${before}`;
  try {
    leaveOpen(root, "main");
    stage(root, "src/new.ts", "a sibling's\n");
    assert.match(told(root), /nothing of it stands in the index/);
    stage(root, "src/b.ts", "main moved\n");
    assert.match(told(root), /resolve it so both sides' goals survive/);
    fs.rmSync(gitPath(root, "MERGE_HEAD"));
    // No commit both sides hold.
    const [tree] = lines(git(root, ["rev-parse", "main^{tree}"]));
    git(root, ["update-ref", "refs/heads/main", git(root, ["commit-tree", tree, "-m", "a history of its own"]).trim()]);
    leaveOpen(root, "main");
    assert.match(told(root), /resolve it so both sides' goals survive/);
  } finally {
    process.env.PATH = before;
  }
});

test("a merge that went into a file the intent moved is not called empty", () => {
  const { root } = repo();
  const long = (first) => `${first}\n${"a line of the catalogue\n".repeat(20)}`;
  stage(root, "docs/list.md", long("the list"));
  git(root, ["commit", "-qm", "a list"]);
  git(root, ["checkout", "-q", "-b", "intent"]);
  git(root, ["mv", "docs/list.md", "docs/moved.md"]);
  git(root, ["commit", "-qm", "moved"]);
  git(root, ["checkout", "-q", "main"]);
  stage(root, "docs/list.md", long("main's"));
  git(root, ["commit", "-qm", "main moved"]);
  git(root, ["checkout", "-q", "intent"]);
  git(root, ["merge", "-q", "--no-commit", "main"]);
  assert.equal(git(root, ["diff", "--cached", "--name-only"]), "docs/moved.md\n");
  assert.match(told(root), /resolve it so both sides' goals survive/);
});

test("a merge HEAD holds already is still finishing, and each step says to wait before it says how to close one that was killed", () => {
  const { fixture, tree } = moved();
  const finishing = /HEAD holds it already, and git or a hook of the merge still runs there, or was killed\. Wait until that has ended, or, once neither runs there, run git -C \S+ merge --quit, then run /;
  // Git removes MERGE_HEAD last, after its post-merge hook.
  git(tree, ["merge", "-q", "--no-edit", "main"]);
  const ended = openMerge(tree);
  leaveOpen(tree, "main");
  assert.match(told(tree), new RegExp(`is still finishing in this tree, so .*: ${finishing.source}it again$`));
  forgetUnwritten(tree, ended, { status: 1, stdout: "" });
  assert.ok(open(tree), "it is not forgotten either");
  const calls = [run(fixture, [...SHIP, "--tree", tree])];
  assert.throws(() => foldBase(tree, "main"), (error) => {
    assert.equal(error.code, "TREE_BUSY");
    calls.push({ code: 2, out: "", err: error.message });
    return true;
  });
  git(fixture.root, ["commit", "-q", "--allow-empty", "-m", "side"]);
  leaveOpen(fixture.root, "main");
  assert.throws(() => mergeAside(fixture.root, ["--no-ff", "-m", "land", git(tree, ["rev-parse", "HEAD"]).trim()]), (error) => {
    calls.push({ code: 2, out: "", err: error.message });
    return true;
  });
  for (const refused of calls) {
    assert.equal(refused.code, 2, shown(refused));
    assert.match(shown(refused).replace(/\nput that right in the worktree/, ""), finishing);
    assert.match(shown(refused), /still finishing/);
    assert.doesNotMatch(shown(refused), /Nothing was merged|stash apply/, "nothing was put aside");
  }
});

/** Run the way out of a merge whose git was killed as `refused` prints it; it brings back `body` in src/b.ts. */
function closeKilled(refused, root, body) {
  const said = shown(refused).match(/, or, once neither runs there, run (git -C .+ merge --quit), which keeps the uncommitted edits it put aside in the stash, and (git -C .+ stash apply [0-9a-f]{40}), which brings them back(?:, then run |$)/m);
  assert.ok(said, shown(refused));
  assert.ok(open(root), "it is not the step's to close: a hook of it may still run");
  assert.equal(text(root, "src/b.ts"), "export const b = 2;\n");
  for (const call of said.slice(1)) execFileSync("sh", ["-c", call], { stdio: "pipe" });
  assert.equal(open(root), false);
  assert.equal(text(root, "src/b.ts"), body);
}

for (const step of STEPS) {
  test(`a fold of ${step[0]} whose git was killed over the host's post-merge hook is closed the way it prints, and the next one goes on`, () => {
    const { fixture, tree } = moved();
    git(fixture.root, ["config", "merge.autoStash", "true"]);
    killedOnce(fixture.root);
    const refused = run(fixture, [...step, "--tree", tree], gitThat(fixture, { late: "src/b.ts" }));
    assert.equal(refused.code, 2, shown(refused));
    assert.equal(git(tree, ["show", "HEAD:docs/b.md"]), "main moved\n");
    const again = run(fixture, [...SHIP, "--tree", tree]);
    assert.equal(again.code, 2, shown(again));
    assert.match(shown(refused), /, or was killed\. Wait until that has ended, or, once neither runs there, run /);
    closeKilled(again, tree, "a late edit\n");
    git(tree, ["commit", "-qam", "the other session's"]);
    const gate = run(fixture, ["gate", "--tree", tree]);
    assert.equal(gate.code, 0, shown(gate));
    const shipped = run(fixture, [...SHIP, "--tree", tree]);
    assert.equal(shipped.code, 0, shown(shipped));
    assert.equal(git(fixture.root, ["show", "main:src/b.ts"]), "a late edit\n");
  });
}

test("a merge of a ship killed in the primary is closed the way every later ship prints, and the edits of another session are found again", () => {
  const { fixture, tree } = gated();
  originMoves(fixture);
  git(fixture.root, ["commit", "-q", "--allow-empty", "-m", "not pushed yet"]);
  write(fixture.root, "src/b.ts", "edited by another session\n");
  killedOnce(fixture.root);
  const ship = () => run(fixture, [...SHIP, "--tree", tree]);
  const killed = ship();
  assert.equal(killed.code, 2, shown(killed));
  assert.match(killed.err, /SIGKILL\. A merge there is still finishing: /);
  // The intent folds what the primary now holds, and is gated again before the ship comes back to the primary.
  assert.equal(ship().code, 3);
  assert.equal(run(fixture, ["gate", "--tree", tree]).code, 0);
  const refused = ship();
  assert.equal(refused.code, 2, shown(refused));
  assert.equal(refused.err.split(" still finishing: ")[1], killed.err.split(" still finishing: ")[1]);
  closeKilled(refused, fixture.root, "edited by another session\n");
  const shipped = ship();
  assert.equal(shipped.code, 0, shown(shipped));
  assert.equal(git(fixture.root, ["show", "origin/main:src/a.ts"]), "export const a = 7;\n");
  assert.equal(git(fixture.root, ["show", "origin/main:docs/origin.md"]), "origin moved\n");
  assert.equal(text(fixture.root, "src/b.ts"), "edited by another session\n");
});

for (const old of [false, true]) {
  test(`a ship leaves the edits another session's merge put aside to that merge, on ${old ? "a git that leaves the merge open" : "this git"}`, () => {
    const { fixture, tree } = gated();
    write(fixture.root, "docs/b.md", "edited by another session\n");
    const refused = run(fixture, [...SHIP, "--tree", tree], gitThat(fixture, { old, theirs: true }));
    assert.equal(refused.code, 2, shown(refused));
    assert.match(refused.err, /\. Nothing was merged there: another git process holds .*, then run ship again$/m);
    assert.equal(git(fixture.root, ["show", "MERGE_AUTOSTASH:docs/b.md"]), "edited by another session\n");
    assert.deepEqual(stash(fixture.root), [], "that merge ends without them");
    for (const left of ["MERGE_HEAD", "MERGE_MSG", "MERGE_MODE"]) assert.equal(fs.existsSync(gitPath(fixture.root, left)), false, left);
  });
}

test("edits put aside are a merge's own by the commit its git names in any language, or where it was killed before it could", () => {
  const { root } = repo();
  const before = openMerge(root);
  write(root, "docs/b.md", "of another session\n");
  const aside = git(root, ["stash", "create", "autostash"]).trim();
  const after = (run, standing = before) => {
    git(root, ["reset", "-q", "--hard"]);
    git(root, ["update-ref", "MERGE_AUTOSTASH", aside]);
    forgetUnwritten(root, standing, run);
    return [text(root, "docs/b.md"), fs.existsSync(gitPath(root, "MERGE_AUTOSTASH"))];
  };
  const [given, left] = [["of another session\n", false], ["docs\n", true]];
  const short = git(root, ["rev-parse", "--short", aside]).trim();
  assert.deepEqual(after({ status: 1, stdout: `Automatischen Stash erzeugt: ${short}\n` }), given);
  assert.deepEqual(after({ status: 1, stdout: `创建了自动储藏：${aside}\n` }), given, "core.abbrev=no");
  assert.deepEqual(after({ status: null, signal: "SIGKILL", stdout: "" }), given);
  assert.deepEqual(after({ status: 1, stdout: "" }), left);
  assert.deepEqual(after({ status: 1, stdout: `Auto-merging ${aside.slice(0, 3)}\n` }), left, "too short for a commit");
  assert.deepEqual(after({ status: 1, stdout: `Created autostash: ${short.replace(/./g, (c) => (c === "0" ? "1" : "0"))}\n` }), left);
  assert.deepEqual(after({ status: null, signal: "SIGKILL", stdout: "" }, { ...before, aside }), left, "they stood there before");
});

test("the printed call that brings edits back runs as it stands in a checkout whose path holds a space", () => {
  const fixture = repo();
  const root = path.join(fixture.dir, "my app");
  fs.renameSync(fixture.root, root);
  const before = openMerge(root);
  const entry = putAside(root, "docs/b.md", "autostash");
  const call = forgetUnwritten(root, before, named(entry)).aside.match(/: (git -C .* stash apply [0-9a-f]{40}) brings them back$/)[1];
  execFileSync("sh", ["-c", call], { stdio: "pipe" });
  assert.equal(text(root, "docs/b.md"), "of another session\n");
});

test("a fast forward that wrote its files and could not move the branch is not called nothing", () => {
  const { root } = repo();
  git(root, ["checkout", "-q", "-b", "side"]);
  stage(root, "docs/b.md", "origin moved\n");
  git(root, ["commit", "-qm", "side"]);
  git(root, ["checkout", "-q", "main"]);
  write(root, ".git/refs/heads/main.lock", "");
  const land = () => mergeAside(root, ["--no-edit", "side"]);
  assert.throws(land, (error) => {
    assert.match(error.message, /: put that right, then run ship again$/);
    assert.doesNotMatch(error.message, /Nothing was merged|\.[.:] /);
    return true;
  });
  assert.equal(git(root, ["diff", "--cached", "--name-only"]), "docs/b.md\n");
  fs.rmSync(path.join(root, ".git/refs/heads/main.lock"));
  land();
  assert.equal(git(root, ["show", "main:docs/b.md"]), "origin moved\n");
});

for (const how of ["a commit", "a held index"]) {
  test(`edits a merge put aside are named by their own commit where ${how} of another session came in between`, () => {
    const { root } = repo();
    const before = openMerge(root);
    if (how !== "a commit") git(root, ["commit", "-q", "--allow-empty", "-m", "meanwhile"]);
    write(root, "docs/b.md", "of another session\n");
    const aside = git(root, ["stash", "create", "autostash"]).trim();
    git(root, ["reset", "-q", "--hard"]);
    git(root, ["update-ref", "MERGE_AUTOSTASH", aside]);
    if (how === "a commit") {
      // Git gives the edits back at that commit, and stashes them where they conflict with it.
      write(root, "docs/b.md", "committed meanwhile\n");
      git(root, ["commit", "-qam", "committed meanwhile"]);
    } else {
      hold(root);
    }
    assert.match(forgetUnwritten(root, before, named(aside)).aside, new RegExp(` stash apply ${aside} brings them back$`));
    assert.deepEqual(stash(root), [aside]);
  });
}

test("a ship names an edit made in the worktree after its own check, which the host's merge.autoStash put aside", () => {
  const { fixture, tree } = moved();
  git(fixture.root, ["config", "merge.autoStash", "true"]);
  const refused = run(fixture, [...SHIP, "--tree", tree], gitThat(fixture, { old: true, late: "src/b.ts" }));
  assert.equal(refused.code, 2, shown(refused));
  const [kept] = stash(tree);
  assert.ok(lines(refused.out).includes(`The uncommitted edits git put aside for it are in the stash: git -C ${tree} stash apply ${kept} brings them back`), refused.out);
  assert.equal(open(tree), false);
});
