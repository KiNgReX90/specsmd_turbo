/**
 * What a start of a landing stands for, and whose the commits it holds are: a name is read once, as the commit it names
 * when the call is made; what an item's own branch holds is this branch's work; and what the branch took over from
 * another one, by whichever way git records, is not.
 */
const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const { STATE, git, opened, repo, run } = require("./run-fixture.cjs");
const { reviewed } = require("./review-fixture.cjs");
const { landingRuns } = require("./run-integrate-start.cjs");
const { CHECKED, LAND, NONE_OF_MAIN, branchTree, build, commit, holding, integrate, online, read, refused, sha, short, shown, waited, working } = require("./run-integrate-start-fixture.cjs");

/** A landing on main that origin holds as well. */
function lands(fixture, rel = "docs/b.md", body = "another landing\n") {
  const landed = commit(fixture.root, rel, body, `landed ${rel}`);
  git(fixture.root, ["push", "-q", "origin", "main"]);
  return landed;
}

// --- a name that stands for one commit now and another one later ---------

const MOVING = {
  "FETCH_HEAD, once main moved": ["FETCH_HEAD", (fixture, tree) => { lands(fixture); git(tree, ["fetch", "-q", "origin", "main"]); }],
  "FETCH_HEAD of a main the branch holds": ["FETCH_HEAD", (fixture, tree) => git(tree, ["fetch", "-q", "origin", "main"])],
  "ORIG_HEAD at a commit of main": ["ORIG_HEAD", (fixture, tree) => git(tree, ["update-ref", "ORIG_HEAD", lands(fixture)])],
};
for (const [name, [base, names]] of Object.entries(MOVING)) {
  test(`a landing reads the commit its --base stood for as the call was made: ${name}`, () => {
    const here = working();
    names(here.fixture, here.tree);
    read(here.fixture, here.tree, ["--base", base]);

    const apart = working();
    names(apart.fixture, apart.tree);
    const out = waited(apart.fixture, apart.tree, ["--base", base]);
    assert.match(out, /^(PASS|GREEN) \d+s echo scoped/m, out);
  });
}

test("a --base that names no commit by itself is refused, and folds nothing", () => {
  const { fixture, tree, work } = working();
  lands(fixture);
  for (const name of [":/landed", ":/change src", "main..HEAD", "nosuch"]) {
    const result = integrate(fixture, tree, "--base", name);
    assert.equal(result.code, 2, `${name}: ${shown(result)}`);
    assert.match(result.err, /BAD_REF.*names no branch and no commit in /);
    assert.doesNotMatch(result.out, /echo scoped/);
    assert.equal(sha(tree), work, `${name} folded`);
  }
});

test("a --since is read before the base is fetched, so it names what it named to the caller", () => {
  const { fixture, tree } = working();
  git(tree, ["fetch", "-q", "origin", "main"]);
  read(fixture, tree, ["--base", "origin/main", "--since", "FETCH_HEAD"]);
});

test("the call a red landing prints names the commit its --base stood for", () => {
  for (const apart of [false, true]) {
    const { fixture, tree } = working({ config: CHECKED.replaceAll("echo scoped", "test ! -f src/bad.ts") });
    commit(tree, "src/bad.ts", "red\n");
    const landed = lands(fixture);
    git(tree, ["fetch", "-q", "origin", "main"]);
    const called = integrate(fixture, tree, "--base", "FETCH_HEAD", ...(apart ? ["--detach"] : []));
    const again = apart ? integrate(fixture, tree, "--wait", "--minutes", "2") : called;
    assert.equal(again.code, 2, shown(again));
    assert.match(shown(again), /FAIL \d+s test ! -f src\/bad\.ts/);
    assert.match(shown(again), new RegExp(`--base ${landed}`));
    assert.doesNotMatch(shown(again), /FETCH_HEAD/);
  }
});

test("a diff git cannot make selects every scoped command, never none", () => {
  const { fixture, tree } = working();
  const config = { verification: { finalize_scopes: { "echo scoped": ["src/**"] } } };
  assert.equal(landingRuns(tree, config, "nosuch", null).runs("echo scoped"), true);
  // One git makes and that holds nothing in scope selects none.
  assert.equal(landingRuns(fixture.root, config, "main", sha(fixture.root)).runs("echo scoped"), false);
});

// --- the branch of an item, merged into the intent's -----------------------

/** a-one, built and committed on its own branch as merge-request mode does it, and merged into the intent's branch by `merge`. */
function through({ message = "a one", merge = ["--no-ff", "-m", "Merge a-one"], rel = "src/a.ts", record = true, options = {}, before = () => {} } = {}) {
  const fixture = repo({ config: CHECKED, ...options });
  const { tree, branch } = opened(fixture);
  before(fixture, tree);
  const start = sha(tree);
  const item = "inferno-item/alpha/a-one";
  git(tree, ["checkout", "-qb", item]);
  if (record) {
    build(fixture, tree, "a-one", rel, "export const a = 4;\n", message);
  } else {
    commit(tree, rel, "export const a = 4;\n", message);
  }
  const work = sha(tree);
  git(tree, ["checkout", "-q", branch]);
  git(tree, ["merge", "-q", ...merge, item]);
  reviewed(run, fixture, tree, ["a-one"], [rel]);
  return { fixture, tree, branch, start, item, work };
}

test("a start at the item's own branch is refused, with an Item: trailer and without one, and the landing without it reads the work", () => {
  for (const message of ["a one\n\nItem: a-one", "a one"]) {
    const { fixture, tree, start, item, work } = through({ message });
    refused(fixture, tree, [...LAND, "--base", item], holding(tree, work));
    for (const since of [item, work]) {
      const said = refused(fixture, tree, [...LAND, "--since", since], new RegExp(`may hold work on a-one, whose first dispatch started at ${short(tree, start)}`));
      assert.match(said, new RegExp(`Give --since ${short(tree, start)}, or leave --since out`));
    }
    assert.match(read(fixture, tree, LAND), /^completed a-one at /m);
  }
});

test("an item's branch is known by what it holds: gone after its merge, on origin alone, ahead of origin, or merged by a fast-forward", () => {
  const gone = through();
  git(gone.tree, ["branch", "-qD", gone.item]);
  refused(gone.fixture, gone.tree, [...LAND, "--since", gone.work], /may hold work on a-one/);
  const named = through({ message: "a one\n\nItem: a-one", rel: "docs/b.md", record: false });
  git(named.tree, ["branch", "-qD", named.item]);
  refused(named.fixture, named.tree, [...LAND, "--since", named.work], /may hold work on a-one/);

  const pushed = through();
  git(pushed.tree, ["push", "-q", "origin", pushed.item]);
  git(pushed.tree, ["branch", "-qD", pushed.item]);
  refused(pushed.fixture, pushed.tree, [...LAND, "--base", pushed.item], holding(pushed.tree, pushed.work));

  // Its copy on origin lags behind it, and no reflog says what was made on it.
  const lagging = through();
  git(lagging.tree, ["push", "-q", "origin", `${lagging.start}:refs/heads/${lagging.item}`]);
  git(lagging.tree, ["fetch", "-q", "origin"]);
  git(lagging.tree, ["reflog", "expire", "--expire=now", "--expire-unreachable=now", lagging.item]);
  refused(lagging.fixture, lagging.tree, [...LAND, "--base", lagging.item], holding(lagging.tree, lagging.work));

  const fast = through({ merge: ["--ff-only"] });
  refused(fast.fixture, fast.tree, [...LAND, "--base", fast.item], holding(fast.tree, fast.work));
  git(fast.tree, ["push", "-q", "origin", fast.item, `${fast.item}:refs/heads/copy`]);
  git(fast.tree, ["branch", "-qD", fast.item]);
  refused(fast.fixture, fast.tree, [...LAND, "--base", "copy"], holding(fast.tree, fast.work));
});

test("without a dispatch on record the item's branch says what is its work, a path beyond its own included", () => {
  const { fixture, tree, branch, item, work } = through({ rel: "docs/b.md", record: false });
  const said = refused(fixture, tree, [...LAND, "--since", item], /may hold work on a-one, and no dispatch on record says where that began/);
  assert.doesNotMatch(said, /Give --since/);
  // What it held before an amend is its work as well.
  git(tree, ["checkout", "-q", item]);
  git(tree, ["commit", "-q", "--amend", "-m", "a one, said better"]);
  git(tree, ["checkout", "-q", branch]);
  git(tree, ["merge", "-q", "--no-ff", "--no-edit", item]);
  refused(fixture, tree, [...LAND, "--since", work], /may hold work on a-one/);
});

test("the branch of the item beside it is no start for an item dispatched before that one was merged", () => {
  const { fixture, tree, branch, start } = through();
  const beside = "inferno-item/alpha/a-two";
  git(tree, ["checkout", "-qb", beside, start]);
  commit(tree, "src/b.ts", "export const b = 4;\n");
  git(tree, ["checkout", "-q", branch]);
  git(tree, ["merge", "-q", "--no-ff", "--no-edit", beside]);
  refused(fixture, tree, [...LAND, "--since", beside], new RegExp(`may hold work on a-one, whose first dispatch started at ${short(tree, start)}`));
});

test("an item's branch over a stacked intent holds none of the branch below as its own", () => {
  const PUT = {
    reset: (tree) => git(tree, ["reset", "-q", "--hard", "ahead"]),
    merged: (tree) => git(tree, ["merge", "-q", "--ff-only", "ahead"]),
    "the item's alone": (tree) => { git(tree, ["checkout", "-qb", "inferno-item/alpha/a-two", "ahead"]); git(tree, ["checkout", "-q", "-"]); git(tree, ["merge", "-q", "--no-ff", "--no-edit", "inferno-item/alpha/a-two"]); },
  };
  for (const [name, put] of Object.entries(PUT)) {
    const { fixture, tree, item, work } = through({ before: (fixture, tree) => {
      commit(branchTree(fixture, "ahead"), "docs/ahead.md", "ahead\n");
      put(tree);
    } });
    read(fixture, tree, ["--base", "ahead"]);
    refused(fixture, tree, ["--base", item], holding(tree, work));
    if (name.includes("alone")) continue;
    git(tree, ["push", "-q", "origin", item]);
    git(tree, ["branch", "-qD", item]);
    read(fixture, tree, ["--base", "ahead"]);
  }
});

// --- a host that names no base branch ----------------------------------------

const UNNAMED = { config: CHECKED.replace("  base_branch: main\n", ""), state: STATE.replace("    base_branch: main\n", "") };
const NO_BASE = /^no config names a base branch and origin names no HEAD, so nothing tells what this branch changed: every scoped check runs\. Set delivery\.base_branch$/m;

test("where nothing names a base branch, a landing of a run branch runs every scoped check and says what to set, pushed or not", () => {
  assert.doesNotMatch(UNNAMED.config + UNNAMED.state, /base_branch: main/);
  const { fixture, tree, branch } = working(UNNAMED);
  assert.match(read(fixture, tree, []), NO_BASE);
  git(tree, ["push", "-q", "origin", branch]);
  reviewed(run, fixture, tree, ["a-one"]);
  assert.match(waited(fixture, tree, [], LAND), NO_BASE);
  // A named one is read against, as ever: nothing of docs/ is in scope of the check.
  assert.doesNotMatch(read(fixture, tree, ["--base", "main"]), NO_BASE);
  // The branch of an item is no base either.
  git(tree, ["checkout", "-qb", "inferno-item/alpha/a-one"]);
  git(tree, ["push", "-q", "origin", "inferno-item/alpha/a-one"]);
  assert.match(read(fixture, tree, []), NO_BASE);
  // On the base branch itself origin's copy goes on telling the landing.
  commit(fixture.root, "docs/b.md", "docs moved\n");
  const direct = integrate(fixture, fixture.root);
  assert.equal(direct.code, 0, shown(direct));
  assert.match(direct.out, /SKIP echo scoped/);
  assert.doesNotMatch(direct.out, NO_BASE);
});

test("a start named there is read from as it is anywhere", () => {
  const fixture = repo(UNNAMED);
  const { tree } = opened(fixture);
  const start = build(fixture, tree, "a-one", "src/a.ts", "export const a = 4;\n");
  reviewed(run, fixture, tree, ["a-one"]);
  assert.doesNotMatch(read(fixture, tree, [...LAND, "--since", start]), NO_BASE);
});

test("an intent whose base is the run branch of another one is read against that", () => {
  const below = "inferno-intent/beta-20260902T000000Z";
  const { fixture, tree } = working({ state: STATE.replace("base_branch: main", `base_branch: ${below}`) },
    ({ root }) => git(root, ["push", "-q", "origin", `main:refs/heads/${below}`]));
  assert.doesNotMatch(read(fixture, tree, []), NO_BASE);
  refused(fixture, tree, ["--base", "HEAD"], new RegExp(`is no commit of ${below}\\.`));
});

test("the doubles of such a branch are counted against its copy on origin, and without one the line says why they are not", () => {
  const { fixture, tree, branch } = working({ ...UNNAMED, config: `${UNNAMED.config}doubles:\n  pattern: 'FAKE'\n  paths: ['src/**']\n` });
  const bare = read(fixture, tree, []);
  assert.match(bare, /^SKIP doubles \(no config names a base branch and origin names no HEAD: no landing to count\)$/m);
  git(tree, ["push", "-q", "origin", branch]);
  commit(tree, "src/fake.ts", "export const fake = 'FAKE';\n");
  const rose = integrate(fixture, tree);
  assert.equal(rose.code, 2, shown(rose));
  assert.match(rose.out, /FAIL doubles 0 -> 1 against /);
});

test("what such a host refuses says nothing of a base it has not", () => {
  const { fixture, tree, branch, work } = working(UNNAMED);
  git(tree, ["branch", "backup"]);
  const OWN = /--base \S+ holds [0-9a-f]+, work of this branch\. Read against it that work is no change, so its scoped checks would not run\. Leave --base out to run every scoped check, or name a branch without it\. No config names a base branch here: set delivery\.base_branch/;
  refused(fixture, tree, ["--base", "backup"], OWN);
  const itself = refused(fixture, tree, ["--base", "HEAD"], /--base HEAD is this branch itself, and nothing here names a base branch that holds it\. Read against it this branch changed nothing/);
  const bare = refused(fixture, tree, ["--base", work], /is a commit, and nothing here names a base branch that holds it\. Read against it this branch changed nothing/);
  for (const said of [itself, bare]) assert.equal(said.includes(`of ${branch}`), false, said);

  // Taken over from origin, neither its reflog nor the one of an item's branch says where main ends and its own work begins.
  git(tree, ["push", "-q", "origin", branch, `${branch}:refs/heads/inferno-item/alpha/a-one`]);
  git(fixture.root, ["worktree", "remove", "--force", tree]);
  git(fixture.root, ["branch", "-qD", branch]);
  git(fixture.root, ["fetch", "-q", "origin"]);
  git(fixture.root, ["worktree", "add", "-q", "-b", branch, tree, `origin/${branch}`]);
  refused(fixture, tree, ["--base", "main"], new RegExp(`holds ${short(tree, "main")}, a commit on this branch's own line, and no reflog here says that it came from another branch\\.`));
});

test("the refusal of a commit says what of the branch it would hide", () => {
  const { fixture, tree, work } = working();
  commit(tree, "src/b.ts", "export const b = 4;\n");
  refused(fixture, tree, ["--base", work], /is no commit of main\. Read against it what it holds beyond main is no change, so the scoped checks of that would not run\. Name main, another branch, or a commit main holds$/m);
  // The commit it named to the caller, whatever a fetch left in that name since.
  const branch = git(tree, ["branch", "--show-current"]).trim();
  git(tree, ["push", "-q", "origin", branch]);
  git(tree, ["fetch", "-q", "origin", branch]);
  refused(fixture, tree, ["--base", "FETCH_HEAD"], NONE_OF_MAIN);
});

// --- what the branch took over from another one ----------------------------

/** A branch `other` two commits ahead of main, here and on origin. */
function stacked(options = {}) {
  const fixture = repo({ config: CHECKED, ...options });
  const other = branchTree(fixture, "other");
  commit(other, "docs/one.md", "1\n");
  const tip = commit(other, "docs/two.md", "2\n");
  git(other, ["push", "-q", "origin", "other"]);
  return { fixture, other, tip };
}

test("a branch put on another one by a reset, a checkout -B or a switch -C reads against that one", () => {
  const { fixture } = stacked();
  const PUT = {
    "reset-local": ["reset", "-q", "--hard", "other"],
    "reset-origin": ["reset", "-q", "--hard", "origin/other"],
    "reset-ref": ["reset", "-q", "--hard", "refs/heads/other"],
    "checkout-force": ["checkout", "-qB", "checkout-force", "other"],
    "switch-force": ["switch", "-qC", "switch-force", "origin/other"],
  };
  for (const [name, put] of Object.entries(PUT)) {
    const tree = branchTree(fixture, name);
    git(tree, put);
    commit(tree, "src/b.ts", `// ${name}\n`);
    read(fixture, tree, ["--base", "other"]);
  }
});

test("a reset to another branch says so where the log holds no entry before it", () => {
  const { fixture } = stacked();
  const tree = branchTree(fixture, "cut-log");
  git(tree, ["reset", "-q", "--hard", "other"]);
  git(tree, ["reflog", "delete", "cut-log@{1}"]);
  assert.equal(git(tree, ["log", "-g", "--format=%gs", "cut-log"]).trim(), "reset: moving to other");
  commit(tree, "src/b.ts", "export const b = 4;\n");
  read(fixture, tree, ["--base", "other"]);
});

test("a run branch reset to main reads against main where no config names it", () => {
  const fixture = repo({ config: UNNAMED.config, state: UNNAMED.state });
  git(fixture.root, ["remote", "remove", "origin"]);
  commit(fixture.root, "docs/b.md", "newer\n");
  const tree = branchTree(fixture, "inferno-intent/alpha-20260902T000000Z", "main~1");
  git(tree, ["reset", "-q", "--hard", "main"]);
  commit(tree, "src/b.ts", "export const b = 4;\n");
  read(fixture, tree, ["--base", "main"]);
});

test("a reset to a commit, to an earlier one of its own or to its own copy takes nothing over, nor does a fast-forward to that copy", () => {
  const { fixture, tip } = stacked();
  const at = {
    "by-sha": () => tip,
    "by-count": (tree) => { git(tree, ["reset", "-q", "--hard", tip]); commit(tree, "src/b.ts", "// first\n"); return "HEAD~1"; },
    "by-ref": (tree) => { git(tree, ["update-ref", "HEAD", tip]); return "HEAD"; },
    "own-copy": (tree) => { git(tree, ["push", "-q", "origin", `${tip}:refs/heads/own-copy`]); git(tree, ["fetch", "-q", "origin"]); return "origin/own-copy"; },
    "own-forward": (tree) => { git(tree, ["push", "-q", "origin", `${tip}:refs/heads/own-forward`]); git(tree, ["fetch", "-q", "origin"]); git(tree, ["merge", "-q", "--ff-only", "origin/own-forward"]); return "HEAD"; },
  };
  for (const [name, target] of Object.entries(at)) {
    const tree = branchTree(fixture, name);
    git(tree, ["reset", "-q", "--hard", target(tree)]);
    commit(tree, "src/b.ts", `// ${name}\n`);
    const said = refused(fixture, tree, ["--base", "other"], online(tree, tip));
    assert.match(said, /Leave --base out to read all this branch holds beyond main, or name a branch without it$/m);
  }
});

test("a branch resumed from origin takes nothing over by a reset to a copy of what it was born with, and all that is new to it by one to another branch", () => {
  const { fixture, other, tip } = stacked();
  const first = branchTree(fixture, "resumed");
  const work = commit(first, "src/a.ts", "export const a = 4;\n");
  git(first, ["push", "-q", "origin", "resumed"]);
  git(fixture.root, ["worktree", "remove", "--force", first]);
  git(fixture.root, ["branch", "-qD", "resumed"]);
  git(fixture.root, ["worktree", "add", "-q", "-b", "resumed", first, "origin/resumed"]);
  git(first, ["branch", "backup"]);
  commit(first, "docs/b.md", "later\n");
  git(first, ["reset", "-q", "--hard", "backup"]);
  refused(fixture, first, ["--base", "backup"], online(first, work));
  // The one it goes to now holds commits it never had.
  git(first, ["reset", "-q", "--hard", "other"]);
  commit(first, "src/b.ts", "export const b = 4;\n");
  assert.notEqual(sha(other), work);
  assert.equal(sha(first, "other"), tip);
  read(fixture, first, ["--base", "other"]);
});

test("another run branch of the same intent is no other branch, whichever way this one was put on it", () => {
  const old = "inferno-intent/alpha-20260901T000000Z";
  for (const at of [`origin/${old}`, "main"]) {
    const fixture = repo({ config: CHECKED });
    const work = commit(branchTree(fixture, old), "src/a.ts", "export const a = 4;\n");
    git(fixture.root, ["push", "-q", "origin", old]);
    const tree = branchTree(fixture, "inferno-intent/alpha-20260902T000000Z", at);
    if (at === "main") git(tree, ["reset", "-q", "--hard", old]);
    refused(fixture, tree, ["--base", old], online(tree, work));
  }
});

test("a pull of the branch's own copy takes nothing over from another branch", () => {
  const PULLED = {
    named: (tree, branch) => git(tree, ["pull", "-q", "origin", branch]),
    merged: (tree, branch) => { git(tree, ["fetch", "-q", "origin", branch]); git(tree, ["merge", "-q", "--ff-only", `origin/${branch}`]); },
    bare: (tree, branch) => { git(tree, ["fetch", "-q", "origin"]); git(tree, ["branch", "-q", "--set-upstream-to", `origin/${branch}`]); git(tree, ["pull", "-q"]); },
    unset: (tree, branch) => { git(tree, ["fetch", "-q", "origin"]); git(tree, ["branch", "-q", "--set-upstream-to", `origin/${branch}`]); git(tree, ["pull", "-q"]); git(tree, ["branch", "--unset-upstream"]); },
    remote: (tree, branch) => { commit(tree, "docs/b.md", "beside it\n"); git(tree, ["fetch", "-q", "origin"]); git(tree, ["branch", "-q", "--set-upstream-to", `origin/${branch}`]); git(tree, ["pull", "-q", "--rebase", "origin"]); },
    rebased: (tree, branch) => { commit(tree, "docs/b.md", "beside it\n"); git(tree, ["pull", "-q", "--rebase", "origin", branch]); },
  };
  for (const pull of Object.values(PULLED)) {
    const fixture = repo({ config: CHECKED });
    const { tree, branch } = opened(fixture);
    // Another clone built on the same branch.
    const clone = path.join(fixture.dir, "clone");
    git(tree, ["push", "-q", "origin", branch]);
    git(fixture.dir, ["clone", "-q", "--branch", branch, `file://${fixture.remote}`, clone]);
    for (const [key, value] of [["user.email", "test@example.com"], ["user.name", "Test"]]) git(clone, ["config", key, value]);
    const work = commit(clone, "src/a.ts", "export const a = 4;\n");
    git(clone, ["push", "-q", "origin", branch, "HEAD:refs/heads/copy"]);
    pull(tree, branch);
    refused(fixture, tree, ["--base", "copy"], online(tree, work));
    read(fixture, tree, []);
  }
});

test("a stack reads against its base however that one reached it, and once it was rebased since", () => {
  const { fixture, other } = stacked();
  const TAKEN = {
    cut: () => branchTree(fixture, "cut", "other"),
    fast: () => { const tree = branchTree(fixture, "fast"); git(tree, ["merge", "-q", "--ff-only", "other"]); return tree; },
    pulled: () => { const tree = branchTree(fixture, "pulled"); git(tree, ["pull", "-q", "origin", "other"]); return tree; },
    upstream: () => { const tree = branchTree(fixture, "upstream", "origin/other~1"); git(tree, ["branch", "-q", "--set-upstream-to", "origin/other"]); git(tree, ["pull", "-q"]); return tree; },
    reset: () => { const tree = branchTree(fixture, "reset"); git(tree, ["reset", "-q", "--hard", "other"]); return tree; },
  };
  const trees = Object.values(TAKEN).map((take) => take());
  for (const tree of trees) {
    commit(tree, "src/b.ts", "export const b = 4;\n");
    read(fixture, tree, ["--base", "other"]);
  }
  lands(fixture);
  git(other, ["rebase", "-q", "main"]);
  git(other, ["push", "-qf", "origin", "other"]);
  for (const tree of trees) read(fixture, tree, ["--base", "other"]);
});

// --- the same work under another sha ------------------------------------------

test("a branch that holds this one's work under another sha is refused, whichever branch it was made on", () => {
  const { fixture, tree, work } = working();
  lands(fixture);
  const pick = branchTree(fixture, "pick");
  git(pick, ["cherry-pick", work]);
  assert.notEqual(sha(pick), work);
  refused(fixture, tree, ["--base", "pick"], new RegExp(`--base pick holds a copy of ${short(tree, work)}, work of this branch that main lacks\\. Read against it that work is no change`));
  git(pick, ["push", "-q", "origin", "pick"]);
  git(pick, ["reset", "-q", "--hard", "main"]);
  refused(fixture, tree, ["--base", "pick"], /holds a copy of /);
  read(fixture, tree, []);

  const item = through();
  lands(item.fixture);
  git(branchTree(item.fixture, "pick"), ["cherry-pick", item.work]);
  refused(item.fixture, item.tree, ["--base", "pick"], new RegExp(`holds a copy of ${short(item.tree, item.work)}`));
});

test("what this branch picked from the one ahead is that one's, and two empty commits are no copy", () => {
  const { fixture, tree } = working();
  const ahead = branchTree(fixture, "ahead");
  const fix = commit(ahead, "docs/fix.md", "a fix\n");
  git(ahead, ["commit", "-q", "--allow-empty", "-m", "start the pipeline"]);
  git(tree, ["cherry-pick", fix]);
  git(tree, ["commit", "-q", "--allow-empty", "-m", "start it here"]);
  assert.notEqual(sha(tree, "HEAD~1"), fix);
  read(fixture, tree, ["--base", "ahead"]);
});

test("a branch over a main that holds the work already is a base like main is", () => {
  const { fixture, tree, work } = working();
  lands(fixture);
  git(fixture.root, ["cherry-pick", work]);
  git(fixture.root, ["push", "-q", "origin", "main"]);
  commit(branchTree(fixture, "ahead"), "docs/ahead.md", "ahead\n");
  const result = integrate(fixture, tree, "--base", "ahead");
  assert.equal(result.code, 0, shown(result));
});
