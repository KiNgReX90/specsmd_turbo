/**
 * A landing reads all its branch changed, or it is refused: no `--base` and no `--since` hides work of the branch it
 * lands, whatever the name stands for, and what hides nothing goes on as it did.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { CONFIG, STATE, git, opened, repo, run, write } = require("./run-fixture.cjs");
const { reviewed } = require("./review-fixture.cjs");

const CHECKED = CONFIG.replace(
  '  finalize_scopes:\n    "echo scoped": ["docs/**"]',
  '  integrate:\n    - echo scoped\n  finalize_scopes:\n    "echo scoped": ["src/**"]',
);
const LAND = ["--item", "a-one"];
const shown = (result) => result.out + result.err;
const sha = (tree, ref = "HEAD") => git(tree, ["rev-parse", ref]).trim();
const short = (tree, ref) => git(tree, ["rev-parse", "--short", ref]).trim();

function commit(tree, rel, body, message = `change ${rel}`) {
  write(tree, rel, body);
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", message]);
  return sha(tree);
}

/** An intent's worktree with one commit of its own to src/a.ts, in the scope of `echo scoped`. */
function working(options = {}, before = () => {}) {
  const fixture = repo({ config: CHECKED, ...options });
  before(fixture);
  const { tree, branch } = opened(fixture);
  return { fixture, tree, branch, work: commit(tree, "src/a.ts", "export const a = 4;\n") };
}
const integrate = (fixture, tree, ...args) => run(fixture, ["integrate", "--tree", tree, ...args]);

function refused(fixture, tree, args, line) {
  const before = sha(tree);
  const result = integrate(fixture, tree, ...args);
  assert.equal(result.code, 1, `${args.join(" ")}: ${shown(result)}`);
  assert.match(shown(result), line);
  assert.doesNotMatch(result.out, /echo scoped/);
  assert.equal(sha(tree), before, "refused before the fold");
  return shown(result);
}

function read(fixture, tree, args) {
  const result = integrate(fixture, tree, ...args);
  assert.equal(result.code, 0, `${args.join(" ")}: ${shown(result)}`);
  assert.match(result.out, /^(PASS|GREEN) \d+s echo scoped/m, `${args.join(" ")} hid the work: ${result.out}`);
  return result.out;
}

/** A tree of its own on a new branch `name` at `at`, where a sibling session works. */
function branchTree(fixture, name, at = "main") {
  const tree = path.join(fixture.dir, name);
  git(fixture.root, ["worktree", "add", "-q", "-b", name, tree, at]);
  return tree;
}

const NONE_OF_MAIN = /is no commit of main\. Read against it this branch changed nothing/;
const holding = (tree, commitSha) => new RegExp(`holds ${short(tree, commitSha)}, work of this branch that main lacks`);

test("no spelling of the branch itself is a base, in a clone whose origin names a HEAD too", () => {
  const { fixture, tree, branch, work } = working();
  git(tree, ["push", "-q", "origin", branch]);
  git(tree, ["remote", "set-head", "origin", "main"]);
  git(tree, ["tag", "mine"]);
  for (const own of ["HEAD", "@", branch, `refs/heads/${branch}`, `heads/${branch}`, `origin/${branch}`, work, short(tree, work), "HEAD~0", "mine"]) {
    refused(fixture, tree, ["--base", own], NONE_OF_MAIN);
  }
  read(fixture, tree, []);
});

test("a commit, a tag and a short sha the base holds are bases, one the local base has yet to fetch included", () => {
  const { fixture, tree } = working();
  const first = sha(fixture.root, "main");
  const landed = commit(fixture.root, "docs/b.md", "another landing\n");
  git(fixture.root, ["tag", "release"]);
  git(fixture.root, ["push", "-q", "origin", "main"]);
  git(fixture.root, ["reset", "-q", "--hard", first]);
  git(fixture.root, ["update-ref", "refs/remotes/origin/main", first]);
  for (const held of [first, short(tree, first), "main~0", "origin/main", "release", landed]) read(fixture, tree, ["--base", held]);
});

test("a branch at a commit of this one is no base, whoever made it and wherever it lives", () => {
  const { fixture, tree, work } = working();
  git(tree, ["branch", "backup"]);
  refused(fixture, tree, ["--base", "backup"], holding(tree, work));
  // A sibling session goes on from it, and pushes.
  const other = branchTree(fixture, "next", "backup");
  commit(other, "docs/next.md", "next\n");
  refused(fixture, tree, ["--base", "next"], holding(tree, work));
  git(other, ["push", "-q", "origin", "next"]);
  git(fixture.root, ["worktree", "remove", "--force", other]);
  git(fixture.root, ["branch", "-qD", "next"]);
  git(fixture.root, ["update-ref", "-d", "refs/remotes/origin/next"]);
  const said = refused(fixture, tree, ["--base", "next"], holding(tree, work));
  assert.match(said, /Leave --base out to read all this branch changed since main/);
  refused(fixture, tree, ["--detach", "--base", "backup"], holding(tree, work));
});

test("a copy of the branch from before it was rewritten is no base either", () => {
  const { fixture, tree, work } = working();
  git(tree, ["branch", "backup"]);
  git(tree, ["commit", "-q", "--amend", "-m", "the work, said better"]);
  refused(fixture, tree, ["--base", "backup"], holding(tree, work));
  read(fixture, tree, []);
});

test("a copy is known by the items its commits name where no reflog tells whose they are", () => {
  const { fixture, tree, branch } = working();
  const named = commit(tree, "src/a.ts", "export const a = 5;\n", "a one\n\nItem: a-one");
  git(tree, ["branch", "backup"]);
  git(tree, ["commit", "-q", "--amend", "-m", "a one again\n\nItem: a-one"]);
  git(tree, ["rebase", "-q", "--force-rebase", "main"]);
  fs.rmSync(path.join(fixture.root, ".git/logs/refs/heads", branch));
  refused(fixture, tree, ["--base", "backup"], holding(tree, named));
});

test("a branch taken over from origin says nothing of what it was born with, so a copy of that is no base", () => {
  const { fixture, tree, branch, work } = working();
  git(tree, ["push", "-q", "origin", branch, `${branch}:refs/heads/copy`]);
  git(fixture.root, ["worktree", "remove", "--force", tree]);
  git(fixture.root, ["branch", "-qD", branch]);
  git(fixture.root, ["fetch", "-q", "origin"]);
  git(fixture.root, ["worktree", "add", "-q", "-b", branch, tree, `origin/${branch}`]);
  refused(fixture, tree, ["--base", "copy"], holding(tree, work));
  read(fixture, tree, []);
});

test("a detached tree reads against a base, and against no branch or commit that holds its own", () => {
  const { fixture, tree, branch, work } = working();
  git(tree, ["checkout", "-q", "--detach"]);
  git(tree, ["remote", "set-head", "origin", "main"]);
  refused(fixture, tree, ["--base", "HEAD"], NONE_OF_MAIN);
  refused(fixture, tree, ["--base", work], NONE_OF_MAIN);
  refused(fixture, tree, ["--base", branch], holding(tree, work));
  read(fixture, tree, ["--base", "main"]);
});

test("the branch of an intent ahead is a base, before and after its fold, in the job of a detach and once this one was cut from it", () => {
  const { fixture, tree } = working();
  const ahead = branchTree(fixture, "ahead");
  commit(ahead, "docs/ahead.md", "ahead\n", "the intent ahead\n\nItem: b-one");
  assert.match(read(fixture, tree, ["--base", "ahead"]), /^folded ahead into /m);
  commit(ahead, "docs/ahead.md", "ahead again\n");
  assert.match(read(fixture, tree, ["--base", "ahead"]), /^folded ahead into /m);
  const started = integrate(fixture, tree, "--base", "ahead", "--detach");
  assert.equal(started.code, 0, shown(started));
  const waited = integrate(fixture, tree, "--wait", "--minutes", "2");
  assert.equal(waited.code, 0, shown(waited));
  git(ahead, ["push", "-q", "origin", "ahead"]);
  read(fixture, tree, ["--base", "origin/ahead"]);

  const cut = branchTree(fixture, "follower", "ahead");
  commit(cut, "src/b.ts", "export const b = 5;\n");
  read(fixture, cut, ["--base", "ahead"]);

  // A branch with nothing of its own takes the one ahead by a fast-forward, and one rebased onto it holds its commits on its own line.
  const fast = branchTree(fixture, "fast");
  assert.equal(integrate(fixture, fast, "--base", "ahead").code, 0);
  assert.equal(sha(fast), sha(ahead));
  commit(fast, "src/b.ts", "export const b = 6;\n");
  read(fixture, fast, ["--base", "ahead"]);
  const rebased = branchTree(fixture, "rebased");
  commit(rebased, "src/b.ts", "export const b = 7;\n");
  git(rebased, ["rebase", "-q", "ahead"]);
  read(fixture, rebased, ["--base", "ahead"]);
  const empty = branchTree(fixture, "empty");
  git(empty, ["rebase", "-q", "--force-rebase", "ahead"]);
  commit(empty, "src/b.ts", "export const b = 8;\n");
  read(fixture, empty, ["--base", "ahead"]);
});

test("a commit ahead that names an item of its own intent is no work of this one, though both intents call an item alike", () => {
  const { fixture, tree } = working({ state: STATE.replace("id: b-one", "id: a-one") });
  commit(branchTree(fixture, "ahead"), "docs/ahead.md", "ahead\n", "beta's own\n\nItem: a-one");
  read(fixture, tree, ["--base", "ahead"]);
});

test("on the base branch itself either flag names the landing of a direct build as it did", () => {
  const fixture = repo({ config: CHECKED });
  commit(fixture.root, "src/a.ts", "export const a = 4;\n");
  reviewed(run, fixture, fixture.root, ["a-one"]);
  assert.equal(integrate(fixture, fixture.root, "--base", "HEAD").code, 0);
  read(fixture, fixture.root, ["--base", sha(fixture.root, "origin/main")]);
  assert.match(read(fixture, fixture.root, [...LAND, "--since", "origin/main"]), /^completed a-one at /m);
});

test("the job of a detach that took the branch ahead by a fast-forward reads what its call read, where no reflog is kept", () => {
  const fixture = repo({ config: CHECKED });
  git(fixture.root, ["config", "core.logAllRefUpdates", "false"]);
  commit(branchTree(fixture, "ahead"), "src/b.ts", "export const b = 5;\n");
  const fast = branchTree(fixture, "fast");
  const started = integrate(fixture, fast, "--base", "ahead", "--detach");
  assert.equal(started.code, 0, shown(started));
  const waited = integrate(fixture, fast, "--wait", "--minutes", "2");
  assert.equal(waited.code, 0, shown(waited));
});

test("an intent with a base branch of its own is held to that one", () => {
  const { fixture, tree, work } = working({ state: STATE.replace("base_branch: main", "base_branch: release") },
    ({ root }) => git(root, ["push", "-q", "origin", "main:refs/heads/release"]));
  const onMain = commit(fixture.root, "docs/b.md", "on main alone\n");
  refused(fixture, tree, ["--base", onMain], /is no commit of release\./);
  refused(fixture, tree, ["--base", work], /is no commit of release\./);
  read(fixture, tree, ["--base", sha(tree, "origin/release")]);
  read(fixture, tree, ["--base", "main"]);
});

test("a base no ref here stands for says so, and a name git does not know is left to git", () => {
  const { fixture, tree } = working();
  for (const file of ["config.yaml", "state.yaml"]) {
    const held = fs.readFileSync(path.join(tree, ".specs-inferno", file), "utf8");
    commit(tree, `.specs-inferno/${file}`, held.replace("base_branch: main", "base_branch: trunk"));
  }
  refused(fixture, tree, ["--base", sha(tree, "main")], /is no commit of trunk\..*This tree knows no trunk: git fetch origin trunk/s);
  const wrong = integrate(fixture, tree, "--base", "nosuch");
  assert.notEqual(wrong.code, 0);
  assert.doesNotMatch(shown(wrong), /is no commit of/);
});

test("a shallow clone that lacks the commits between says that it may hold too little of the base", () => {
  const { fixture, tree, branch } = working();
  const first = sha(tree, "main");
  commit(fixture.root, "docs/b.md", "another landing\n");
  git(fixture.root, ["push", "-q", "origin", "main", branch, `${first}:refs/heads/first`]);
  const clone = path.join(fixture.dir, "clone");
  git(fixture.dir, ["clone", "-q", "--depth", "1", "--no-single-branch", "--branch", branch, `file://${fixture.remote}`, clone]);
  refused(fixture, clone, ["--base", sha(clone, "origin/first")], /is no commit of main\..*This clone is shallow/s);
});

// --- --since -------------------------------------------------------------

/** One build of `item` in `tree`: its dispatch, a commit to `rel`, and the accept. Returns where the dispatch started. */
function build(fixture, tree, item, rel, body, message) {
  const start = sha(tree);
  const sent = run(fixture, ["dispatch-log", "alpha", "--item", item, "--tier", "strong", "--agent", "builder", "--tree", tree, "--json"]);
  assert.equal(sent.code, 0, shown(sent));
  write(tree, rel, body);
  const accepted = run(fixture, ["accept-dispatch", JSON.parse(sent.out).dispatch_id, "--changed-paths", JSON.stringify([rel]), "--tree", tree]);
  assert.equal(accepted.code, 0, shown(accepted));
  git(tree, ["commit", "-qm", message || `build ${item}`, "--", rel]);
  return start;
}

/** An intent's worktree with a commit of its own, then a build of a-one in two commits, reviewed. */
function built() {
  const fixture = repo({ config: CHECKED, state: STATE.replace("depends_on: [a-one]", "depends_on: []") });
  const { tree } = opened(fixture);
  commit(tree, "docs/plan.md", "the plan\n");
  const start = build(fixture, tree, "a-one", "src/a.ts", "export const a = 4;\n");
  const late = sha(tree);
  build(fixture, tree, "a-one", "src/a.ts", "export const a = 5;\n");
  reviewed(run, fixture, tree, ["a-one"]);
  return { fixture, tree, start, late };
}

test("a landing from after the first dispatch of its item is refused, and names the commit to start from", () => {
  const { fixture, tree, start, late } = built();
  for (const since of ["HEAD", late, short(tree, late)]) {
    const said = refused(fixture, tree, [...LAND, "--since", since], new RegExp(`may hold work on a-one, whose first dispatch started at ${short(tree, start)}`));
    assert.match(said, new RegExp(`Give --since ${short(tree, start)}, or leave --since out: .*integrate --item a-one`));
  }
  refused(fixture, tree, [...LAND, "--detach", "--since", late], /may hold work on a-one/);
  assert.match(read(fixture, tree, [...LAND, "--since", short(tree, start)]), /^completed a-one at /m);
});

test("a landing from a commit the base holds, before or after the fork, reads all of its branch", () => {
  for (const at of ["main~1", "main"]) {
    const { fixture, tree } = built();
    commit(fixture.root, "docs/b.md", "another landing\n");
    assert.match(read(fixture, tree, [...LAND, "--since", at]), /^completed a-one at /m);
  }
});

test("a batch starts before the first dispatch of each of its items", () => {
  const { fixture, tree, start } = built();
  const second = build(fixture, tree, "a-two", "src/b.ts", "export const b = 4;\n");
  reviewed(run, fixture, tree, ["a-two"], ["src/b.ts"]);
  const BATCH = ["--items", "a-one,a-two"];
  const said = refused(fixture, tree, [...BATCH, "--since", second], /may hold work on a-one/);
  assert.match(said, new RegExp(`Give --since ${short(tree, start)}, or leave`));
  // The later item alone: what came before its own dispatch is another landing's.
  assert.match(read(fixture, tree, [...BATCH, "--since", start]), /^completed a-one at /m);
});

test("without a record of its dispatch an item lands from no commit that holds a change to a path of it", () => {
  const { fixture, tree } = working();
  reviewed(run, fixture, tree, ["a-one"]);
  const said = refused(fixture, tree, [...LAND, "--since", "HEAD"], /may hold work on a-one, and no dispatch on record says where that began/);
  assert.match(said, /Leave --since out: /);
  assert.doesNotMatch(said, /Give --since/);
  assert.match(read(fixture, tree, [...LAND, "--since", "main"]), /^completed a-one at /m);

  // A sibling's commit before it is another landing's to read.
  const beside = repo({ config: CHECKED });
  const { tree: own } = opened(beside);
  const sibling = commit(own, "src/b.ts", "export const b = 4;\n");
  commit(own, "src/a.ts", "export const a = 4;\n");
  reviewed(run, beside, own, ["a-one"]);
  assert.match(read(beside, own, [...LAND, "--since", sibling]), /^completed a-one at /m);
});

test("a dispatch whose first record left the cache tells no start, so the item is held to its paths", () => {
  const { fixture, tree, late } = built();
  const records = fs.readdirSync(fixture.cache, { recursive: true }).filter((file) => file.endsWith(".json")).map((file) => path.join(fixture.cache, file))
    .map((file) => ({ file, held: JSON.parse(fs.readFileSync(file, "utf8")) })).filter(({ held }) => held.dispatchId && held.beforeSnapshot);
  const first = records.filter(({ held }) => (held.previous || []).length === 0);
  assert.deepEqual([records.length, first.length], [2, 1]);
  fs.rmSync(first[0].file);
  refused(fixture, tree, [...LAND, "--since", late], /may hold work on a-one, and no dispatch on record says where that began/);
});

test("the branch ahead a landing folds, or folded before, is a start that hides nothing of this one", () => {
  const { fixture, tree } = built();
  const other = branchTree(fixture, "ahead");
  commit(other, "docs/ahead.md", "ahead\n");
  assert.match(read(fixture, tree, [...LAND, "--base", "ahead", "--since", "ahead"]), /^completed a-one at /m);

  const folded = built();
  const before = branchTree(folded.fixture, "ahead");
  commit(before, "docs/ahead.md", "ahead\n");
  assert.equal(integrate(folded.fixture, folded.tree, "--base", "ahead").code, 0);
  assert.match(read(folded.fixture, folded.tree, [...LAND, "--since", "ahead"]), /^completed a-one at /m);
});

test("a host that names no base branch has no commit to start from but the ones its branch was cut from", () => {
  // What main holds of the intent already landed, and its commits name the items they built.
  const { fixture, tree, work } = working({}, ({ root }) => {
    commit(root, "docs/b.md", "landed before\n", "a part of a-one\n\nItem: a-one");
    git(root, ["push", "-q", "origin", "main"]);
  });
  for (const file of ["config.yaml", "state.yaml"]) {
    const held = fs.readFileSync(path.join(tree, ".specs-inferno", file), "utf8");
    commit(tree, `.specs-inferno/${file}`, held.replace(/ *base_branch: main\n/, ""));
  }
  refused(fixture, tree, ["--base", work], /No config names a base branch here: set delivery\.base_branch/);
  refused(fixture, tree, ["--base", "HEAD"], /Read against it this branch changed nothing/);
  read(fixture, tree, ["--base", "main"]);
  reviewed(run, fixture, tree, ["a-one"]);
  refused(fixture, tree, [...LAND, "--since", work], /may hold work on a-one/);
});

test("a branch whose tip on origin took this one's work meanwhile is refused before the fold brings it", () => {
  const { fixture, tree, work, branch } = working();
  const other = branchTree(fixture, "next");
  commit(other, "docs/next.md", "next\n");
  git(other, ["push", "-q", "origin", "next"]);
  git(fixture.root, ["fetch", "-q", "origin"]);
  const known = sha(tree, "origin/next");
  git(other, ["merge", "-q", "--no-edit", branch]);
  git(other, ["push", "-q", "origin", "next"]);
  git(other, ["checkout", "-q", "--detach"]);
  git(fixture.root, ["branch", "-qf", "next", known]);
  git(fixture.root, ["update-ref", "refs/remotes/origin/next", known]);
  refused(fixture, tree, ["--base", "next"], holding(tree, work));
});

test("a tree that lost its base fetches it before it judges a branch, and one without any says how", () => {
  const { fixture, tree, branch, work } = working();
  commit(branchTree(fixture, "ahead"), "docs/ahead.md", "ahead\n");
  git(fixture.root, ["push", "-q", "origin", "main", "ahead", branch, `${work}:refs/heads/copy`]);
  const clone = path.join(fixture.dir, "clone");
  git(fixture.dir, ["clone", "-q", "--branch", branch, `file://${fixture.remote}`, clone]);
  for (const ref of ["origin/HEAD", "origin/main"]) git(clone, ["update-ref", "--no-deref", "-d", `refs/remotes/${ref}`]);
  read(fixture, clone, ["--base", "ahead"]);
  refused(fixture, clone, ["--base", "copy"], holding(tree, work));

  const single = path.join(fixture.dir, "single");
  git(fixture.dir, ["clone", "-q", "--single-branch", "--branch", branch, `file://${fixture.remote}`, single]);
  git(single, ["fetch", "-q", "origin", "copy:copy"]);
  refused(fixture, single, ["--base", "copy"], /work of this branch that main lacks.*This tree knows no main: git fetch origin main:refs\/remotes\/origin\/main/s);
});

test("a commit that names the item before the first dispatch on record is work of it all the same", () => {
  const fixture = repo({ config: CHECKED });
  const { tree } = opened(fixture);
  commit(tree, "src/a.ts", "export const a = 3;\n", "by hand\n\nItem: a-one");
  const start = build(fixture, tree, "a-one", "src/a.ts", "export const a = 4;\n");
  reviewed(run, fixture, tree, ["a-one"]);
  const said = refused(fixture, tree, [...LAND, "--since", start], /may hold work on a-one/);
  assert.doesNotMatch(said, /Give --since/);
});

test("a commit of another branch is no start, and with no item to land any start goes on as it did", () => {
  const { fixture, tree, late } = built();
  const other = branchTree(fixture, "other");
  commit(other, "src/a.ts", "export const a = 5;\n");
  refused(fixture, tree, [...LAND, "--since", "other"], /may hold work on a-one/);
  const bare = integrate(fixture, tree, "--since", late);
  assert.equal(bare.code, 0, shown(bare));
});
