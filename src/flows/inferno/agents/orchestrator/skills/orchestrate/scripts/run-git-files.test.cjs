/**
 * The branch and the primary checkout of a tree, read from its files, held to what git says of the same tree. Where the
 * files settle it no git may start, and where they do not the answer is git's.
 */
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const { tempDir } = require("./test-temp.cjs");
const { writeFile } = require("./test-write.cjs");
const lib = require("./run-lib.cjs");
const { gitFiles } = require("./run-git-files.cjs");
const { resolveBase } = require("./run-base.cjs");
const { SIDE_NOTE, homeOf, proofTree } = require("./run-state-dir.cjs");

const ask = (cwd, ...args) => {
  const run = spawnSync("git", ["-C", cwd, "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "protocol.file.allow=always", ...args], { encoding: "utf8" });
  return { ok: run.status === 0, out: run.stdout.replace(/\n$/, ""), err: run.stderr };
};
const at = (cwd, ...args) => {
  const { ok, out, err } = ask(cwd, ...args);
  assert.ok(ok, `git ${args.join(" ")}: ${err}`);
  return out;
};

const RUN = "inferno-intent/alpha-20260101T000000Z";

/** A repository with one commit and, beside it, a linked worktree on a run branch and a detached one. */
function trees() {
  const dir = fs.realpathSync(tempDir("inferno-git-files-"));
  const [root, linked, detached] = ["primary", "linked", "detached"].map((name) => path.join(dir, name));
  fs.mkdirSync(path.join(root, "folder"), { recursive: true });
  at(root, "init", "-q", "-b", "main");
  writeFile(path.join(root, "folder", "a.txt"), "a\n");
  at(root, "add", "-A");
  at(root, "commit", "-qm", "base");
  at(root, "worktree", "add", "-q", "-b", RUN, linked);
  at(root, "worktree", "add", "-q", "--detach", detached);
  return { dir, root, linked, detached };
}

/** One more commit on `file` of `tree`. */
function commit(tree, file, text) {
  writeFile(path.join(tree, file), text);
  at(tree, "add", "-A");
  at(tree, "commit", "-qm", text.trim());
}

/** What git says of `tree`, each answer or the refusal. */
function said(tree) {
  const branch = ask(tree, "rev-parse", "--abbrev-ref", "HEAD");
  const common = ask(tree, "rev-parse", "--git-common-dir");
  return [branch.ok ? branch.out : "refused", common.ok ? path.dirname(path.resolve(tree, common.out)) : "refused"];
}

const answer = (question, tree) => {
  try {
    return question(tree);
  } catch (error) {
    assert.ok(error instanceof lib.RunError, String(error.stack));
    return "refused";
  }
};
const answers = (tree) => [answer(lib.currentBranch, tree), answer(lib.primaryRoot, tree)];

/** `run` with `name` set to `value` in the environment, as it was afterwards. */
function withEnv(name, value, run) {
  const kept = process.env[name];
  process.env[name] = value;
  try {
    return run();
  } finally {
    if (kept === undefined) delete process.env[name];
    else process.env[name] = kept;
  }
}

const EMPTY = tempDir("inferno-git-files-no-git-");

/** The files of `tree` give `expected` with no git to start, and git says the same. */
function settled(tree, expected, note) {
  assert.deepEqual(withEnv("PATH", EMPTY, () => answers(tree)), expected, `${note}: from the files`);
  assert.deepEqual(said(tree), expected, `${note}: git's own`);
  assert.equal(fs.realpathSync(gitFiles(tree).own), fs.realpathSync(path.resolve(tree, at(tree, "rev-parse", "--git-dir"))), `${note}: its own git folder`);
}

/** Both answers of `tree` are git's own, whoever gives them. */
const same = (tree, note) => assert.deepEqual(answers(tree), said(tree), note);

test("a tree on a branch and a detached one are read without git, and as git says it", () => {
  const f = trees();
  settled(f.root, ["main", f.root], "the primary checkout");
  settled(f.linked, [RUN, f.root], "a linked worktree on a branch with a slash");
  settled(f.detached, ["HEAD", f.root], "a detached worktree");
  for (const name of ["fix/größe-日本", "release-1.2.x"]) {
    at(f.linked, "checkout", "-q", "-b", name);
    settled(f.linked, [name, f.root], "a tree that took another branch since the last question");
  }
  at(f.linked, "checkout", "-q", "--detach");
  settled(f.linked, ["HEAD", f.root], "a tree that left its branch");
});

test("the intent tree of a side tree and the tree a commit is proven in are read without git", () => {
  const f = trees();
  writeFile(path.join(at(f.detached, "rev-parse", "--absolute-git-dir"), SIDE_NOTE), JSON.stringify({ tree: f.linked }));
  fs.mkdirSync(path.join(f.linked, lib.SPECS_DIR));
  writeFile(path.join(f.linked, lib.SPECS_DIR, "config.yaml"), "worktree:\n  bootstrap: []\n");
  const read = () => [homeOf(f.detached), proofTree(f.linked), proofTree(f.detached), proofTree(f.root)];
  assert.deepEqual(withEnv("PATH", EMPTY, read), [f.linked, `${f.linked}.proof`, f.detached, f.root]);
  assert.deepEqual(read(), [f.linked, `${f.linked}.proof`, f.detached, f.root]);
  // A side tree is on no branch, so the intent whose base it answers for is the one its intent tree runs.
  fs.mkdirSync(path.join(f.detached, lib.SPECS_DIR));
  writeFile(lib.statePath(f.detached), "intents:\n  - id: alpha\n    status: in_progress\n    base_branch: release\n");
  assert.equal(withEnv("PATH", EMPTY, () => resolveBase({ delivery: { base_branch: "main" } }, null, f.detached)), "release");
});

test("a linked worktree is found by a relative path, over a symlink, after a move and with CRLF in git's files", () => {
  const f = trees();
  const file = path.join(f.linked, ".git");
  const own = path.join(f.root, ".git", "worktrees", "linked");
  writeFile(file, `gitdir: ${path.relative(f.linked, own)}\n`);
  settled(f.linked, [RUN, f.root], "a relative gitdir");
  // The path starts at the folder the symlink points to, so one read from the symlink's own folder leads nowhere.
  fs.mkdirSync(path.join(f.dir, "a", "b"), { recursive: true });
  const link = path.join(f.dir, "a", "b", "link");
  fs.symlinkSync(f.linked, link);
  settled(link, [RUN, f.root], "a relative gitdir over a symlink");
  const other = path.join(f.dir, "other");
  fs.symlinkSync(f.root, other);
  settled(other, ["main", other], "the primary checkout over a symlink");
  writeFile(file, `gitdir: ${own}\r\n`);
  writeFile(path.join(own, "commondir"), "../..\r\n");
  writeFile(path.join(own, "HEAD"), `ref: refs/heads/${RUN}\r\n`);
  settled(f.linked, [RUN, f.root], "CRLF in .git, commondir and HEAD");

  const [moved, renamed] = [path.join(f.dir, "moved"), path.join(f.dir, "renamed")];
  fs.renameSync(f.linked, moved);
  at(f.root, "worktree", "repair", moved);
  settled(moved, [RUN, f.root], "a worktree that was moved and repaired");
  // The primary checkout under a new name with the old one left as a symlink: the cache folder is named by the real one.
  fs.renameSync(f.root, renamed);
  fs.symlinkSync(renamed, f.root);
  settled(moved, [RUN, renamed], "a primary checkout that a symlink of another name leads to");
  fs.unlinkSync(f.root);
  same(moved, "a primary checkout that is gone");
});

test("a tree in the middle of a rebase, a merge or a bisect reads as git says it", () => {
  const f = trees();
  commit(f.linked, "folder/a.txt", "ours\n");
  commit(f.root, "folder/a.txt", "theirs\n");
  assert.equal(ask(f.linked, "merge", "main").ok, false);
  settled(f.linked, [RUN, f.root], "a merge that stands open");
  at(f.linked, "merge", "--abort");
  assert.equal(ask(f.linked, "rebase", "main").ok, false);
  settled(f.linked, ["HEAD", f.root], "a rebase that stands open");
  at(f.linked, "rebase", "--abort");
  settled(f.linked, [RUN, f.root], "a rebase that was given up");
  commit(f.linked, "folder/b.txt", "b\n");
  at(f.linked, "bisect", "start", "HEAD", "HEAD~2");
  settled(f.linked, ["HEAD", f.root], "a bisect");
});

test("a config of a worktree's own, a work tree elsewhere and a bare repository change neither answer", () => {
  const f = trees();
  at(f.root, "config", "extensions.worktreeConfig", "true");
  at(f.linked, "config", "--worktree", "core.sparseCheckout", "false");
  settled(f.linked, [RUN, f.root], "extensions.worktreeConfig");
  fs.mkdirSync(path.join(f.dir, "elsewhere"));
  for (const where of [path.join(f.dir, "elsewhere"), f.dir]) {
    at(f.root, "config", "core.worktree", where);
    settled(f.root, ["main", f.root], `core.worktree ${path.basename(where)}`);
  }

  const bare = path.join(f.dir, "store", "bare.git");
  const tree = path.join(f.dir, "of-bare");
  at(f.dir, "clone", "-q", "--bare", f.linked, bare);
  at(bare, "worktree", "add", "-q", "-b", "work", tree);
  settled(tree, ["work", path.dirname(bare)], "a worktree of a bare repository");
  same(bare, "the bare repository itself");
});

test("a submodule is git's to answer, and a worktree of one reads as git says it", () => {
  const f = trees();
  at(f.root, "submodule", "add", "-q", f.linked, "sub");
  const sub = path.join(f.root, "sub");
  same(sub, "a submodule");
  const tree = path.join(f.dir, "of-sub");
  at(sub, "worktree", "add", "-q", "-b", "work", tree);
  settled(tree, ["work", path.join(f.root, ".git", "modules")], "a worktree of a submodule");
});

test("where the files do not settle it the answer is git's", () => {
  const f = trees();
  same(path.join(f.root, "folder"), "a folder of a tree");
  same(f.dir, "a folder outside git");
  at(f.root, "pack-refs", "--all");
  same(f.linked, "a branch that is packed");
  const own = at(f.detached, "rev-parse", "--absolute-git-dir");
  fs.rmSync(path.join(f.detached, ".git"));
  fs.symlinkSync(own, path.join(f.detached, ".git"));
  assert.equal(said(f.detached)[1], f.root);
  same(f.detached, "a worktree whose .git is a symlink to its git folder");

  at(f.root, "symbolic-ref", "refs/heads/alias", "refs/heads/main");
  at(f.root, "symbolic-ref", "HEAD", "refs/heads/alias");
  assert.equal(said(f.root)[0], "main");
  same(f.root, "a branch that stands for another");
  at(f.root, "update-ref", "refs/topic/one", "main");
  at(f.root, "symbolic-ref", "HEAD", "refs/topic/one");
  same(f.root, "a HEAD on no branch and no commit");

  at(f.root, "update-ref", "refs/heads/group/one", "refs/heads/main");
  for (const name of ["empty", "group"]) {
    at(f.root, "symbolic-ref", "HEAD", `refs/heads/${name}`);
    assert.equal(said(f.root)[0], "refused");
    same(f.root, `a branch with no commit yet: ${name}`);
  }
  assert.throws(() => lib.currentBranch(f.root), (error) => error.code === "GIT");
});

test("a HEAD that is a symlink to its branch is on that branch, not on its commit", () => {
  const f = trees();
  const head = path.join(f.root, ".git", "HEAD");
  fs.rmSync(head);
  fs.symlinkSync("refs/heads/main", head);
  assert.equal(said(f.root)[0], "main");
  same(f.root, "HEAD as a symlink");
});

test("a git folder git itself refuses is refused here too", () => {
  const f = trees();
  const git = path.join(f.root, ".git");
  for (const name of ["objects", "refs", "HEAD"]) {
    fs.renameSync(path.join(git, name), path.join(f.dir, name));
    assert.deepEqual(answers(f.root), ["refused", "refused"], `no ${name}`);
    same(f.root, `no ${name}`);
    fs.renameSync(path.join(f.dir, name), path.join(git, name));
  }
  writeFile(path.join(git, "HEAD"), "");
  same(f.root, "an empty HEAD");
  writeFile(path.join(git, "worktrees", "linked", "HEAD"), `ref: refs/heads/${RUN}\n`);
  writeFile(path.join(git, "HEAD"), "ref: refs/heads/main\n");
  writeFile(path.join(git, "refs", "heads", ...RUN.split("/")), "");
  assert.equal(said(f.linked)[0], "refused");
  same(f.linked, "a branch whose file a crash left empty");
});

test("refs that stand in another storage are git's to answer", () => {
  const f = trees();
  const table = path.join(f.dir, "table");
  // A git without reftable or a storage elsewhere refuses the repository, and then so do the answers.
  if (ask(f.dir, "init", "-q", "-b", "main", "--ref-format=reftable", table).ok) {
    commit(table, "a.txt", "a\n");
    at(table, "worktree", "add", "-q", "-b", RUN, path.join(f.dir, "of-table"));
    same(table, "a reftable repository");
    same(path.join(f.dir, "of-table"), "a worktree of one");
  }
  const store = path.join(f.dir, "store");
  fs.mkdirSync(store);
  for (const name of ["refs", "HEAD"]) fs.cpSync(path.join(f.root, ".git", name), path.join(store, name), { recursive: true });
  writeFile(path.join(store, "HEAD"), `ref: refs/heads/${RUN}\n`);
  withEnv("GIT_REFERENCE_BACKEND", `files://${store}`, () => same(f.root, "a storage the environment names"));
  at(f.root, "config", "core.repositoryFormatVersion", "1");
  at(f.root, "config", "extensions.refStorage", `files://${store}`);
  assert.notEqual(said(f.root)[0], "main", "the HEAD in .git is not the one that counts");
  assert.equal(answer(lib.currentBranch, f.root), said(f.root)[0], "a storage the config names");
});

test("a call git was told the repository of, as inside a hook, answers for that one", () => {
  const [f, other] = [trees(), trees()];
  at(other.root, "checkout", "-q", "-b", "elsewhere");
  withEnv("GIT_DIR", path.join(other.root, ".git"), () => {
    assert.deepEqual(said(f.linked), ["elsewhere", other.root]);
    same(f.linked, "GIT_DIR of another repository");
  });
  withEnv("GIT_DIR", path.join(f.root, ".git", "worktrees", "linked"), () => {
    withEnv("GIT_COMMON_DIR", path.join(other.root, ".git"), () => same(f.linked, "GIT_COMMON_DIR beside it"));
    same(f.linked, "GIT_DIR of the tree itself");
  });
  withEnv("GIT_COMMON_DIR", path.join(other.root, ".git"), () => same(f.linked, "GIT_COMMON_DIR alone"));
});

test("a tag or a remote with the branch's name does not rename the branch, loose or packed", () => {
  const f = trees();
  at(f.root, "tag", RUN);
  at(f.root, "update-ref", "refs/remotes/main/HEAD", "main");
  const named = () => [f.root, f.linked, path.join(f.root, "folder")].map((tree) => lib.currentBranch(tree));
  assert.deepEqual([said(f.root)[0], said(f.linked)[0]], ["heads/main", `heads/${RUN}`]);
  assert.deepEqual(named(), ["main", RUN, "main"]);
  at(f.root, "pack-refs", "--all");
  assert.deepEqual(named(), ["main", RUN, "main"], "a packed branch keeps its name, and its records their folder");
});
