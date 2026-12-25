/**
 * An intent whose own base is a release line, on a host that pins its default base and keeps the
 * primary checkout on it: claim, unclaim, select and worktree work on origin's release branch and
 * read the ledger there, and the primary checkout stays as it is (run-base.cjs).
 */
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { CONFIG, STATE, git, repo, run, write } = require("./run-fixture.cjs");
const { resolveBase } = require("./run-base.cjs");

const shown = (result) => result.out + result.err;
const LEDGER = ".specs-inferno/state.yaml";
/** A run id of its own for a second claim: the default one names the second it was made in. */
const OTHER_RUN = "inferno-intent/alpha-20260902T000000Z";
const RELEASED = STATE.replace("base_branch: main", "base_branch: release");
const UNPINNED = CONFIG.replace(/\n[ \t]*base_branch: main[^\n]*/, "");
const at = (fixture, ref) => git(fixture.root, ["rev-parse", ref]).trim();
const select = (fixture) => JSON.parse(run(fixture, ["select", "--json"]).out);
const ids = (entries) => entries.map((entry) => entry.id);

/** A host whose intent alpha is based on release, which origin holds and the primary, on main, does not. */
function releaseLine({ config = CONFIG } = {}) {
  const fixture = repo({ state: RELEASED, config });
  git(fixture.root, ["push", "-q", "origin", "main:refs/heads/release"]);
  git(fixture.root, ["fetch", "-q", "origin"]);
  return fixture;
}

/** A commit another session lands on origin's `branch`, through a clone of its own. */
function lands(fixture, branch, rel, body, name = "other") {
  const clone = path.join(fixture.dir, name);
  if (!fs.existsSync(clone)) {
    git(fixture.dir, ["clone", "-q", "-b", branch, fixture.remote, clone]);
    git(clone, ["config", "user.email", "other@example.com"]);
    git(clone, ["config", "user.name", "Other"]);
  }
  write(clone, rel, body);
  git(clone, ["add", "-A"]);
  git(clone, ["commit", "-qm", `another session changed ${rel}`]);
  git(clone, ["push", "-q", "origin", `HEAD:${branch}`]);
}

for (const [name, config] of [["config pin and all", CONFIG], ["with no pin in the config", UNPINNED]]) {
  test(`an intent based on release claims onto release while the primary stays on main, ${name}`, () => {
    const fixture = releaseLine({ config });
    write(fixture.root, "docs/b.md", "edited by another session\n");
    const [main, worktrees] = [at(fixture, "main"), git(fixture.root, ["worktree", "list"])];

    const result = run(fixture, ["claim", "alpha"]);

    assert.equal(result.code, 0, shown(result));
    assert.match(result.out, /^claimed alpha on release as inferno-intent\/alpha-/m);
    git(fixture.root, ["fetch", "-q", "origin"]);
    assert.match(git(fixture.root, ["log", "-1", "--format=%s", "origin/release"]), /claim intent for run/);
    assert.match(git(fixture.root, ["show", `origin/release:${LEDGER}`]), /status: in_progress\n\s+claimed_at: .*\n\s+claimed_by: inferno-intent\/alpha-/);
    // The primary checkout: its branch, its commit, its files and its worktrees are as they were.
    assert.equal(git(fixture.root, ["branch", "--show-current"]).trim(), "main");
    assert.equal(at(fixture, "main"), main);
    assert.equal(git(fixture.root, ["status", "--porcelain"]), " M docs/b.md\n");
    assert.equal(git(fixture.root, ["worktree", "list"]), worktrees);
    assert.equal(git(fixture.root, ["branch", "--list", "release"]), "");
  });
}

test("select in a repository without a commit lists its intents as its own ledger holds them", () => {
  const fixture = repo({ state: STATE.replace("    base_branch: main\n", ""), config: UNPINNED });
  git(fixture.root, ["checkout", "-q", "--orphan", "first"]);
  const listed = run(fixture, ["select", "--json"]);
  assert.equal(listed.code, 0, shown(listed));
  assert.deepEqual(ids(JSON.parse(listed.out).claimable), ["alpha"]);
});

test("an intent that names no base runs on the config's, and one that names its own wins over it", () => {
  const fixture = repo({ state: STATE.replace("    base_branch: main\n", "") });
  assert.equal(run(fixture, ["claim", "alpha"]).code, 0);
  assert.match(git(fixture.root, ["log", "-1", "--format=%s", "main"]), /claim intent for run/);

  const { root } = releaseLine();
  const config = { delivery: { base_branch: "main" } };
  assert.equal(resolveBase(config, { id: "alpha", base_branch: "release" }, root), "release");
  assert.equal(resolveBase(config, { id: "beta" }, root), "main");
  assert.equal(resolveBase(config, "alpha", root), "release", "an id is read from the ledger");
  assert.equal(resolveBase(config, null, root), "main", "main is no run branch");
  git(root, ["checkout", "-q", "-b", "inferno-intent/alpha-20260901T000000Z"]);
  assert.equal(resolveBase(config, null, root), "release", "a run branch stands for its intent");
  // Closed and archived, the intent is in no live ledger, and its base is still its own.
  write(root, ".specs-inferno/archive/state.yaml", "intents:\n  - id: alpha\n    status: completed\n    base_branch: release\n");
  write(root, LEDGER, "project:\n  name: demo\nintents:\n");
  assert.equal(resolveBase(config, null, root), "release");
});

test("select on the primary reads such an intent from its base's ledger: free, then claimed, then shipped", () => {
  const fixture = releaseLine();
  assert.deepEqual(ids(select(fixture).claimable), ["alpha"]);

  // Claimed on another machine: only origin's release holds it.
  const claimed = RELEASED.replace("status: pending", "status: in_progress\n    claimed_by: inferno-intent/alpha-20260901T000000Z");
  lands(fixture, "release", LEDGER, claimed);
  const taken = select(fixture);
  assert.deepEqual(ids(taken.claimable), []);
  assert.deepEqual(ids(taken.recovery), ["alpha", "gamma"]);
  assert.match(fs.readFileSync(path.join(fixture.root, LEDGER), "utf8"), /status: pending/, "main's ledger still lists it pending");

  // Shipped there: archived on release, and still pending in main's ledger until the forward merge.
  const [head, rest] = RELEASED.split("  - id: alpha\n");
  const [entry, others] = rest.split("  - id: beta\n");
  write(path.join(fixture.dir, "other"), ".specs-inferno/archive/state.yaml",
    `intents:\n  - id: gone-to-archive\n    status: completed\n  - id: alpha\n${entry.replace("status: pending", "status: completed")}`);
  lands(fixture, "release", LEDGER, `${head}  - id: beta\n${others}`);
  const shipped = select(fixture);
  assert.deepEqual(ids(shipped.recovery), ["gamma"]);
  // beta, based on main, waits until alpha is there too: its claim and its tree read main's ledger.
  assert.deepEqual([ids(shipped.claimable), ids(shipped.blocked)], [[], ["beta"]]);
  assert.match(run(fixture, ["claim", "beta"]).err, /\[DEPENDS_UNMET\]/);
});

test("the run branch of a claim on release is cut from origin's release, claim and all, with no upstream", () => {
  const fixture = releaseLine();
  lands(fixture, "release", "src/r.ts", "export const r = 1;\n");
  const { run: branch } = JSON.parse(run(fixture, ["claim", "alpha", "--json"]).out);

  const made = run(fixture, ["worktree", "alpha", "--json"]);

  assert.equal(made.code, 0, shown(made));
  const { path: tree, branch: cut } = JSON.parse(made.out);
  assert.equal(cut, branch, "the branch the claim on release names");
  assert.equal(git(tree, ["rev-parse", "HEAD"]).trim(), at(fixture, "origin/release"));
  assert.ok(fs.existsSync(path.join(tree, "src/r.ts")));
  assert.throws(() => git(tree, ["rev-parse", "--abbrev-ref", "@{upstream}"]), /no upstream/);
  assert.deepEqual(ids(select(fixture).claimable), []);
});

test("a worktree call takes the config the claim on release was made with", () => {
  const fixture = releaseLine();
  const config = ".specs-inferno/config.codex.yaml";
  write(fixture.root, config, CONFIG.replace("echo ran > node_modules/marker", "echo codex > node_modules/marker"));
  assert.equal(run(fixture, ["claim", "alpha", "--config", config]).code, 0);
  const made = JSON.parse(run(fixture, ["worktree", "alpha", "--json"]).out);
  assert.equal(fs.readFileSync(path.join(made.path, "node_modules/marker"), "utf8"), "codex\n");
});

test("unclaim gives a claim on release back there, and refuses over work on its branch", () => {
  const fixture = releaseLine();
  assert.equal(run(fixture, ["claim", "alpha"]).code, 0);
  const { path: tree } = JSON.parse(run(fixture, ["worktree", "alpha", "--json"]).out);
  write(tree, "src/a.ts", "export const a = 4;\n");
  git(tree, ["commit", "-qam", "the work"]);

  const refused = run(fixture, ["unclaim", "alpha"]);
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, /BRANCH_HAS_WORK.*carries 1 commit/);

  git(tree, ["reset", "-q", "--hard", "HEAD~1"]);
  const given = run(fixture, ["unclaim", "alpha"]);
  assert.equal(given.code, 0, shown(given));
  assert.match(git(fixture.root, ["log", "-1", "--format=%s", "origin/release"]), /release intent claim/);
  assert.deepEqual(ids(select(fixture).claimable), ["alpha"]);
  assert.equal(git(fixture.root, ["branch", "--show-current"]).trim(), "main");
});

test("unclaim on main reads a claim the local main holds and origin lacks as no work, though the two diverged", () => {
  const fixture = repo();
  lands(fixture, "main", "docs/c.md", "landed elsewhere\n");
  assert.equal(run(fixture, ["claim", "alpha"]).code, 0);
  assert.equal(run(fixture, ["worktree", "alpha"]).code, 0);
  git(fixture.root, ["fetch", "-q", "origin"]);
  const result = run(fixture, ["unclaim", "alpha"]);
  assert.equal(result.code, 0, shown(result));
});

test("a push origin refuses claims nothing, leaves no tree behind, and the same call then claims", () => {
  const fixture = releaseLine();
  const hook = path.join(fixture.remote, "hooks", "pre-receive");
  write(path.dirname(hook), "pre-receive", "#!/bin/sh\nexit 1\n");
  fs.chmodSync(hook, 0o755);
  const [release, worktrees] = [at(fixture, "origin/release"), git(fixture.root, ["worktree", "list"])];

  const refused = run(fixture, ["claim", "alpha"]);
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, /PUSH_REFUSED.*origin\/release took nothing/);
  git(fixture.root, ["fetch", "-q", "origin"]);
  assert.equal(at(fixture, "origin/release"), release);
  assert.equal(git(fixture.root, ["worktree", "list"]), worktrees);

  fs.rmSync(hook);
  assert.equal(run(fixture, ["claim", "alpha"]).code, 0);
  const second = run(fixture, ["claim", "alpha", "--run", OTHER_RUN]);
  assert.equal(second.code, 2, shown(second));
  assert.match(second.err, /NOT_PENDING/);
});

test("a base this checkout holds commits of that origin lacks is not claimed on: one may be the claim", () => {
  const fixture = repo();
  // Claimed on main and not pushed, as a claim there is; then the primary moves off main.
  assert.equal(run(fixture, ["claim", "alpha"]).code, 0);
  git(fixture.root, ["checkout", "-q", "-b", "sidetrack", "HEAD~1"]);

  assert.deepEqual(ids(select(fixture).claimable), [], "select reads the newer local main");
  const result = run(fixture, ["claim", "alpha"]);
  assert.equal(result.code, 2, shown(result));
  assert.match(result.err, /BASE_NOT_PUSHED.*the local main holds 1 commit\(s\) origin\/main does not/);

  git(fixture.root, ["push", "-q", "origin", "main"]);
  const again = run(fixture, ["claim", "alpha", "--run", OTHER_RUN]);
  assert.match(again.err, /NOT_PENDING/, shown(again));
});

test("with no remote, or no such branch on it, a claim off the base is refused", () => {
  const gone = releaseLine();
  git(gone.root, ["push", "-q", "origin", ":release"]);
  git(gone.root, ["fetch", "-q", "--prune", "origin"]);
  const alone = releaseLine();
  git(alone.root, ["remote", "remove", "origin"]);
  for (const fixture of [gone, alone]) {
    const result = run(fixture, ["claim", "alpha"]);
    assert.equal(result.code, 2, shown(result));
    assert.match(result.err, /NOT_ON_BASE.*the primary checkout is on main, not the base branch release/);
  }
});

test("a release line whose ledger does not hold the intent yet says so", () => {
  const fixture = releaseLine();
  const [head, rest] = RELEASED.split("  - id: alpha\n");
  lands(fixture, "release", LEDGER, `${head}  - id: beta\n${rest.split("  - id: beta\n")[1]}`);
  const result = run(fixture, ["claim", "alpha"]);
  assert.equal(result.code, 2, shown(result));
  assert.match(result.err, /INTENT_NOT_FOUND.*the ledger on origin\/release holds no intent alpha: land its plan on release first/);
});

const TAKEN = RELEASED.replace("status: pending", "status: in_progress\n    claimed_by: inferno-intent/alpha-20260901T000000Z");

test("a claim another machine pushed to release is seen by a claim here with no fetch in between", () => {
  const fixture = releaseLine();
  lands(fixture, "release", LEDGER, TAKEN);
  const result = run(fixture, ["claim", "alpha"]);
  assert.equal(result.code, 2, shown(result));
  assert.match(result.err, /NOT_PENDING/);
});

test("where the local release and origin's went apart, an intent either one holds taken is taken", () => {
  const fixture = releaseLine();
  // A commit on the local release alone, while another machine claims on origin's.
  const own = git(fixture.root, ["commit-tree", "origin/release^{tree}", "-p", "origin/release", "-m", "only here"]).trim();
  git(fixture.root, ["update-ref", "refs/heads/release", own]);
  lands(fixture, "release", LEDGER, TAKEN);
  const seen = select(fixture);
  assert.deepEqual(ids(seen.claimable), []);
  assert.ok(ids(seen.recovery).includes("alpha"));
});
