/**
 * A landing whose checks ran ahead keeps the base its branch holds where the fold would only void their greens, and
 * folds everywhere else. What it leaves out of the branch is the gate's to find, and the gate finds it.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");
const test = require("node:test");
const { CONFIG, STATE, git, item, lines, opened, repo, run, write } = require("./run-fixture.cjs");
const { intentReviewed, reviewed } = require("./review-fixture.cjs");
const proving = require("./run-real-app-prove-fixture.cjs");

const shown = (result) => result.out + result.err;
const sha = (tree, ref = "HEAD") => git(tree, ["rev-parse", ref]).trim();
const holds = (tree, commit) => lines(git(tree, ["rev-list", "HEAD"])).includes(commit);

/** Alpha with a-one alone, so one landing leaves it ready to close. */
const ONE = STATE.replace(/      - id: a-two[\s\S]*?depends_on: \[a-one\]\n/, "");
const LAND = ["--item", "a-one"];

/**
 * A repo whose commands note each run beside it: `src`, over src/ alone, red once two files there claim one name; `whole`, over the
 * whole tree; and `docs`, over docs/ alone, which the branch never touches. Each is an integrate and a finalize command, but for what `change` does to the config.
 */
function host({ change = (config) => config, state = STATE, items } = {}) {
  const config = (dir) => {
    const noting = (name, then = "true") => `echo ${name} >> ${dir}/ran && ${then}`;
    const [src, whole, docs] = [noting("src", 'test "$(grep -rl claimed src | wc -l)" -lt 2'), noting("whole"), noting("docs")];
    const listed = [src, whole, docs].map((command) => `    - ${JSON.stringify(command)}\n`).join("");
    return change(CONFIG.replace("    - echo always\n    - echo scoped\n", () => `${listed}  integrate:\n${listed}`)
      .replace('    "echo scoped": ["docs/**"]', () => `    ${JSON.stringify(src)}: ["src/**"]\n    ${JSON.stringify(docs)}: ["docs/**"]`), { src, whole, docs });
  };
  const fixture = repo({ state, items });
  fixture.commands = {};
  write(fixture.root, ".specs-inferno/config.yaml", change === undefined ? "" : config(fixture.dir));
  git(fixture.root, ["commit", "-qam", "the checks"]);
  git(fixture.root, ["push", "-q", "origin", "main"]);
  fixture.ran = () => {
    const file = path.join(fixture.dir, "ran");
    const names = fs.existsSync(file) ? lines(fs.readFileSync(file, "utf8")) : [];
    fs.rmSync(file, { force: true });
    return names.sort().join(" ");
  };
  return fixture;
}

function commit(tree, rel, body, message = `change ${rel}`) {
  write(tree, rel, body);
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", message]);
  return sha(tree);
}
/** Another intent lands on main and pushes. */
function lands(fixture, rel = "src/c.ts", body = "export const c = 1;\n") {
  const landed = commit(fixture.root, rel, body, `landed ${rel}`);
  git(fixture.root, ["push", "-q", "origin", "main"]);
  return landed;
}
/** The environment with a git first on the PATH that runs `line` before it does what it is asked. */
function gitThat(fixture, line) {
  const real = execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();
  write(fixture.dir, "bin/git", `#!/bin/sh\n${line}\nexec '${real}' "$@"\n`);
  fs.chmodSync(path.join(fixture.dir, "bin/git"), 0o755);
  return { PATH: `${path.join(fixture.dir, "bin")}:${process.env.PATH}` };
}
const integrate = (fixture, tree, ...args) => run(fixture, ["integrate", "--tree", tree, ...args]);

/** a-one built in the intent's tree, its checks run ahead beside a clean review. */
function ahead(options) {
  const fixture = host(options);
  const { tree, branch } = opened(fixture);
  commit(tree, "src/a.ts", "export const a = 'claimed';\n");
  const beside = integrate(fixture, tree);
  assert.equal(beside.code, 0, shown(beside));
  fixture.ran();
  reviewed(run, fixture, tree, ["a-one"]);
  return { fixture, tree, branch };
}

const KEPT = (count) => new RegExp(`^kept the base this branch holds: main is ${count} ahead, .*the gate folds those commits in and reads each command on the folded tree$`, "m");
const VOIDS = (count) => new RegExp(`^main moved ${count} since this branch took it in: the fold voids the green of `, "m");

function kept(fixture, tree, moved, args = LAND, count = "1 commit") {
  const result = integrate(fixture, tree, ...args);
  assert.equal(result.code, 0, shown(result));
  assert.match(result.out, KEPT(count));
  assert.doesNotMatch(result.out, /^folded |voids/m);
  assert.match(result.out, /^completed a-one at /m);
  assert.equal(fixture.ran(), "", "no check ran a second time");
  assert.equal(holds(tree, moved), false, "the base is not folded");
  return result.out;
}

function folds(fixture, tree, moved, why, args = LAND) {
  const result = integrate(fixture, tree, ...args);
  assert.equal(result.code, 0, shown(result));
  assert.doesNotMatch(result.out, /^kept the base/m);
  assert.match(result.out, /^folded main into /m);
  if (why) assert.match(result.out, why);
  assert.equal(holds(tree, moved), true);
  return result.out;
}

test("a landing whose every check ran ahead keeps the base its branch holds, and says how far the base went", () => {
  const { fixture, tree } = ahead();
  lands(fixture);
  const out = kept(fixture, tree, lands(fixture, "docs/b.md", "docs moved\n"), LAND, "2 commits");
  assert.match(out, /^GREEN \d+s echo src /m);
  assert.match(out, /^GREEN \d+s echo whole /m);
  assert.match(out, /^SKIP echo docs /m);
  assert.match(git(tree, ["show", "HEAD:.specs-inferno/state.yaml"]), /id: a-one[\s\S]*?status: completed/);
});

test("the base is read from origin, and --base with its own name and --json change nothing", () => {
  const { fixture, tree } = ahead();
  const first = sha(fixture.root);
  const moved = lands(fixture);
  git(fixture.root, ["reset", "-q", "--hard", first]);
  git(fixture.root, ["update-ref", "refs/remotes/origin/main", first]);
  const result = integrate(fixture, tree, ...LAND, "--base", "main", "--json");
  assert.equal(result.code, 0, shown(result));
  const said = JSON.parse(result.out);
  assert.deepEqual([said.folded, said.held, said.items], [false, { base: "main", ahead: 1 }, ["a-one"]]);
  assert.equal(holds(tree, moved), false);
});

test("a check green on the held base and red on the folded tree stops at the gate, and no ship takes it before", () => {
  const { fixture, tree } = ahead({ state: ONE });
  const moved = lands(fixture, "src/c.ts", "export const c = 'claimed';\n");
  kept(fixture, tree, moved);
  const close = (command) => {
    const done = spawnSync(process.execPath, [path.join(__dirname, "state-transition.cjs"), command, "--intent", "alpha",
      "--file", path.join(tree, ".specs-inferno/state.yaml")], { cwd: tree, encoding: "utf8", env: { ...process.env, SPECSMD_INFERNO_JOURNAL: "off" } });
    assert.equal(done.status, 0, done.stderr);
  };
  intentReviewed(tree);
  ["close-intent", "archive-intent"].forEach(close);
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "close and archive"]);
  const ship = () => run(fixture, ["ship", "alpha", "--tree", tree]);

  const early = ship();
  assert.notEqual(early.code, 0, shown(early));
  assert.equal(sha(fixture.root, "main"), moved, "nothing merged");
  assert.equal(fixture.ran(), "", "and nothing of the ship stood in for the gate");

  const gate = run(fixture, ["gate", "--tree", tree]);
  assert.equal(gate.code, 2, shown(gate));
  assert.equal(holds(tree, moved), true);
  assert.match(gate.out, /^FAIL \d+s echo src /m);
  assert.equal(fixture.ran(), "src", "a gate ends at its first red");
  assert.notEqual(ship().code, 0);
  assert.equal(sha(fixture.root, "main"), moved);

  commit(tree, "src/a.ts", "export const a = 'named anew';\n");
  const after = run(fixture, ["gate", "--tree", tree]);
  assert.equal(after.code, 0, shown(after));
  const shipped = ship();
  assert.equal(shipped.code, 0, shown(shipped));
});

test("the gate after a landing on the held base runs every command the fold touched", () => {
  const { fixture, tree } = ahead();
  kept(fixture, tree, lands(fixture));
  const owed = run(fixture, ["gate", "--tree", tree]);
  assert.equal(owed.code, 3, shown(owed));
  assert.match(owed.out, /intent review owed/, "the fold owes the review of the intent first");
  const gate = run(fixture, ["gate", "--tree", tree]);
  assert.equal(gate.code, 0, shown(gate));
  // docs reads no path of either side, and no landing ever ran it.
  assert.equal(fixture.ran(), "docs src whole");
});

test("the integrate beside the next review, and one with no item, folds what a landing left", () => {
  const { fixture, tree } = ahead();
  const moved = lands(fixture);
  kept(fixture, tree, moved);
  const out = folds(fixture, tree, moved, VOIDS("1 commit"), []);
  assert.doesNotMatch(out, /folded all the same/);
  assert.equal(fixture.ran(), "src whole");
});

test("a landing that owes a run of its own folds first and names the command without a green", () => {
  const { fixture, tree } = ahead();
  const moved = lands(fixture);
  commit(tree, "docs/own.md", "the branch's own page\n");
  const out = folds(fixture, tree, moved, /^main moved 1 commit .*the green of "echo src .*; it is folded all the same, since "echo whole .*" has no green here and runs in any case$/m);
  assert.ok(out.indexOf("main moved") < out.indexOf("folded main into"), "said before the fold");
  assert.equal(fixture.ran(), "docs src whole");
});

test("a landing without a green, and a fold that voids none, go on without a word", () => {
  const cold = host();
  const { tree } = opened(cold);
  commit(tree, "src/a.ts", "export const a = 4;\n");
  reviewed(run, cold, tree, ["a-one"]);
  const moved = lands(cold);
  const calls = path.join(cold.dir, "calls");
  const landed = run(cold, ["integrate", "--tree", tree, ...LAND], { env: gitThat(cold, `echo "$1" >> '${calls}'`) });
  assert.equal(landed.code, 0, shown(landed));
  assert.match(landed.out, /^folded main into /m);
  assert.doesNotMatch(landed.out, /main moved/);
  assert.equal(holds(tree, moved), true);
  assert.equal(lines(fs.readFileSync(calls, "utf8")).filter((name) => name === "fetch").length, 1, "the fold's own fetch, and no other");

  // Only the command over the whole tree reads docs/, and it is none here.
  const scoped = ahead({ change: (config, { whole }) => config.replaceAll(`    - ${JSON.stringify(whole)}\n`, "") });
  assert.doesNotMatch(folds(scoped.fixture, scoped.tree, lands(scoped.fixture, "docs/b.md", "docs moved\n")), /main moved/);
  assert.equal(scoped.fixture.ran(), "");
});

test("an integrate command no gate runs is named, and the landing folds", () => {
  const { fixture, tree } = ahead({ change: (config, { whole }) => config.replace(`    - ${JSON.stringify(whole)}\n`, "") });
  folds(fixture, tree, lands(fixture), /since "echo whole .*" is no command of verification\.finalize, so no gate would run it on the folded tree: list it there as well/);
  assert.equal(fixture.ran(), "src whole");
});

test("a browser step of integrate alone folds first", () => {
  const { fixture, tree } = ahead({ change: (config) => config.replace("  integrate:", "  integrate_e2e:\n    command: echo ran\n    map:\n      \"src/a.ts\": [\"e2e/a.spec.ts\"]\n  integrate:") });
  folds(fixture, tree, lands(fixture), /since the browser step of verification\.integrate_e2e runs at integrate alone/);
});

test("a landing from a commit, on a base of another name or on a detached tree folds as it did", () => {
  const since = ahead();
  folds(since.fixture, since.tree, lands(since.fixture), VOIDS("1 commit"), [...LAND, "--since", sha(since.tree, "main")]);

  const named = ahead();
  const moved = lands(named.fixture);
  const other = integrate(named.fixture, named.tree, ...LAND, "--base", "origin/main");
  assert.equal(other.code, 0, shown(other));
  assert.equal(holds(named.tree, moved), true);

  const detached = ahead();
  git(detached.tree, ["checkout", "-q", "--detach"]);
  folds(detached.fixture, detached.tree, lands(detached.fixture), VOIDS("1 commit"));
});

test("a direct build on the base itself, which no gate follows, folds what origin holds", () => {
  const fixture = host();
  const { root } = fixture;
  commit(root, "src/a.ts", "export const a = 4;\n");
  assert.equal(integrate(fixture, root).code, 0);
  reviewed(run, fixture, root, ["a-one"]);
  const other = path.join(fixture.dir, "other");
  git(fixture.dir, ["clone", "-q", "-b", "main", fixture.remote, other]);
  for (const [key, value] of [["user.email", "test@example.com"], ["user.name", "Test"]]) git(other, ["config", key, value]);
  const moved = commit(other, "src/c.ts", "export const c = 1;\n");
  git(other, ["push", "-q", "origin", "main"]);
  folds(fixture, root, moved, VOIDS("1 commit"));
});

test("a fold that conflicts stops the landing at its item", () => {
  const { fixture, tree } = ahead();
  lands(fixture, "src/a.ts", "export const a = 'theirs';\n");
  const result = integrate(fixture, tree, ...LAND);
  assert.notEqual(result.code, 0);
  assert.match(shown(result), /FOLD_CONFLICT\] conflict folding main into .*src\/a\.ts/);
  assert.doesNotMatch(git(tree, ["show", "HEAD:.specs-inferno/state.yaml"]), /integrated_sha/);
});

test("a config the base changed, or one edited here, is no config to judge the gate by", () => {
  const theirs = ahead();
  const text = fs.readFileSync(path.join(theirs.fixture.root, ".specs-inferno/config.yaml"), "utf8");
  lands(theirs.fixture);
  const out = folds(theirs.fixture, theirs.tree, lands(theirs.fixture, ".specs-inferno/config.yaml", text.replace("  integrate:\n", "  integrate:\n    - echo new here\n")),
    /since the config is another one there or has edits here/);
  assert.match(out, /^PASS \d+s echo new here$/m, "the check no gate would run ran at the item");

  const own = ahead();
  write(own.tree, ".specs-inferno/config.yaml", `${text.replaceAll(theirs.fixture.dir, own.fixture.dir)}# an edit\n`);
  folds(own.fixture, own.tree, lands(own.fixture), /since the config is another one there or has edits here/);
});

test("a plan or a ledger entry of the intent the base changed is folded in with the landing", () => {
  const plan = ahead();
  const spec = ".specs-inferno/intents/alpha/work-items/a-two.md";
  lands(plan.fixture);
  folds(plan.fixture, plan.tree, lands(plan.fixture, spec, `${fs.readFileSync(path.join(plan.fixture.root, spec), "utf8")}\nMore to build.\n`),
    /since the base changed the plan or the ledger entry of alpha/);

  const entry = ahead();
  const state = fs.readFileSync(path.join(entry.fixture.root, ".specs-inferno/state.yaml"), "utf8");
  lands(entry.fixture);
  folds(entry.fixture, entry.tree, lands(entry.fixture, ".specs-inferno/state.yaml", state.replace('title: "A two"', 'title: "A two, renamed"')),
    /since the base changed the plan or the ledger entry of alpha/);
});

test("what another intent's ledger entry became stays out of the landing and comes in with the next fold", () => {
  const { fixture, tree } = ahead();
  const state = path.join(fixture.root, ".specs-inferno/state.yaml");
  lands(fixture);
  const moved = lands(fixture, ".specs-inferno/state.yaml", fs.readFileSync(state, "utf8").replace('title: "Beta"', 'title: "Beta, renamed"'));
  kept(fixture, tree, moved, LAND, "2 commits");
  const out = integrate(fixture, tree);
  assert.equal(out.code, 0, shown(out));
  const ledger = fs.readFileSync(path.join(tree, ".specs-inferno/state.yaml"), "utf8");
  assert.match(ledger, /Beta, renamed/);
  assert.match(ledger, /id: a-one[\s\S]*?status: completed[\s\S]*?id: a-two/);
});

test("a base that brings the piece an open item waits for is folded in, so the frontier lets that item go", () => {
  const spec = item({ id: "a-two", intent: "alpha", complexity: "medium", depends_on: ["a-one"], editable: ["src/b.ts"] })
    .replace("ownership:", "builds_on:\n  - intent: gamma\n    path: src/g.ts\nownership:");
  const items = { "alpha/a-one": item({ id: "a-one", intent: "alpha", editable: ["src/a.ts"] }), "alpha/a-two": spec,
    "beta/b-one": item({ id: "b-one", intent: "beta" }), "gamma/g-one": item({ id: "g-one", intent: "gamma", editable: ["src/g.ts"] }) };
  const { fixture, tree } = ahead({ items });
  const state = fs.readFileSync(path.join(fixture.root, ".specs-inferno/state.yaml"), "utf8");
  lands(fixture, "src/g.ts", "export const g = 1;\n");
  folds(fixture, tree, lands(fixture, ".specs-inferno/state.yaml", state.replace(/(id: gamma[\s\S]*?status: )in_progress/, "$1completed")),
    /since a-two waits for the piece of gamma the base now holds/);

  // One that shipped before the branch was cut holds nobody back.
  const shipped = ahead({ items, state: STATE.replace(/(id: gamma[\s\S]*?status: )in_progress/, "$1completed") });
  kept(shipped.fixture, shipped.tree, lands(shipped.fixture));
});

test("a fold that leaves more test doubles than its base holds is told at the item, since no gate counts them", () => {
  const doubles = "doubles:\n  pattern: 'FAKE'\n  paths: ['src/**']\n";
  const { fixture, tree } = (() => {
    const fixture = host({ change: (config) => `${config}${doubles}` });
    commit(fixture.root, "src/old.ts", "export const old = 'FAKE';\n");
    commit(fixture.root, "src/older.ts", "export const older = 'FAKE';\n");
    git(fixture.root, ["push", "-q", "origin", "main"]);
    const { tree } = opened(fixture);
    git(tree, ["rm", "-q", "src/old.ts"]);
    commit(tree, "src/a.ts", "export const a = 'FAKE claimed';\n");
    const beside = integrate(fixture, tree);
    assert.equal(beside.code, 0, shown(beside));
    fixture.ran();
    reviewed(run, fixture, tree, ["a-one"]);
    return { fixture, tree };
  })();
  git(fixture.root, ["rm", "-q", "src/old.ts"]);
  lands(fixture);
  const result = integrate(fixture, tree, ...LAND);
  assert.equal(result.code, 2, shown(result));
  assert.match(result.out, /since it leaves 2 files that match doubles\.pattern where main holds 1$/m);
  assert.match(result.out, /^FAIL doubles 1 -> 2 against main/m);
});

test("a host with a doubles ratchet the fold does not raise keeps its base too", () => {
  const { fixture, tree } = ahead({ change: (config) => `${config}doubles:\n  pattern: 'FAKE'\n  paths: ['src/**']\n` });
  kept(fixture, tree, lands(fixture, "src/fake.ts", "export const fake = 'FAKE';\n"));
});

test("a local base and an origin that went apart are folded, both of them", () => {
  const { fixture, tree } = ahead();
  const first = sha(fixture.root);
  const pushed = lands(fixture);
  git(fixture.root, ["reset", "-q", "--hard", first]);
  const local = commit(fixture.root, "src/d.ts", "export const d = 1;\n");
  folds(fixture, tree, local, /^main moved 2 commits .*since main and origin\/main went apart$/m);
  assert.equal(holds(tree, pushed), true);
});

test("a command bound to the merge base loses its green to any move, and the landing keeps it", () => {
  const { fixture, tree } = ahead({ change: (config, { src }) => config.replace("  integrate:\n", () => `  base_scoped:\n    - ${JSON.stringify(src)}\n  integrate:\n`)
    .replace(/    - "echo whole[^\n]*\n/g, "") });
  kept(fixture, tree, lands(fixture, "docs/b.md", "docs moved\n"));
  const moved = sha(fixture.root);
  folds(fixture, tree, moved, /the fold voids the green of "echo src/, []);
  assert.equal(fixture.ran(), "src");
});

test("a host whose checks run in the tree itself keeps its base as well", () => {
  const { fixture, tree } = ahead({ change: (config) => config.replace(/worktree:\n(?:  .*\n)+/, "") });
  kept(fixture, tree, lands(fixture));
});

test("a detached landing keeps the base in its job too, whatever lands meanwhile, and its wait says so", () => {
  const { fixture, tree } = ahead();
  const moved = lands(fixture);
  const started = integrate(fixture, tree, ...LAND, "--detach");
  assert.equal(started.code, 0, shown(started));
  assert.match(started.out, KEPT("1 commit"));
  lands(fixture, "src/d.ts", "export const d = 1;\n");
  const waited = integrate(fixture, tree, ...LAND, "--wait", "--minutes", "2");
  assert.equal(waited.code, 0, shown(waited));
  assert.match(waited.out, KEPT("1 commit"));
  assert.match(waited.out, /^completed a-one at /m);
  assert.doesNotMatch(waited.out, /^folded /m);
  assert.equal(holds(tree, moved), false);
  assert.equal(fixture.ran(), "");

  const next = integrate(fixture, tree, "--detach");
  assert.match(next.out, VOIDS("2 commits"));
  assert.equal(integrate(fixture, tree, "--wait", "--minutes", "2").code, 0);
  assert.equal(holds(tree, moved), true);
});

test("a git that does not tell what a fold leaves folds, and says which greens that may take", () => {
  const { fixture, tree } = ahead();
  const moved = lands(fixture);
  const result = run(fixture, ["integrate", "--tree", tree, ...LAND], { env: gitThat(fixture, '[ "$1" = merge-tree ] && exit 129') });
  assert.equal(result.code, 0, shown(result));
  assert.match(result.out, /the fold may void the green of .*since this git does not tell what a fold leaves/);
  assert.equal(holds(tree, moved), true);
});

test("the folded tree is listed once, however many greens the fold is held against", () => {
  const listed = (more) => {
    const { fixture, tree } = ahead({ change: (config) => config.replaceAll('    - "echo whole', `${more}    - "echo whole`) });
    lands(fixture);
    const calls = path.join(fixture.dir, "calls");
    const landed = run(fixture, ["integrate", "--tree", tree, ...LAND], { env: gitThat(fixture, `case "$*" in *"ls-tree -rz "[0-9a-f]*) echo "$*" >> '${calls}';; esac`) });
    assert.match(landed.out, KEPT("1 commit"), shown(landed));
    return lines(fs.readFileSync(calls, "utf8")).length;
  };
  assert.equal(listed(["one", "two", "three", "four"].map((name) => `    - echo ${name}\n`).join("")), listed(""));
});

test("the slowest five greens are named with their time, and the rest counted", () => {
  const more = ["one", "two", "three", "four"].map((name) => `    - echo ${name}\n`).join("");
  const { fixture, tree } = ahead({ change: (config) => config.replace("  integrate:\n", `  integrate:\n${more}`) });
  const dir = path.join(fixture.cache, "specsmd-inferno", "app", "green-commands");
  for (const name of fs.readdirSync(dir).filter((file) => /^[0-9a-f]+$/.test(file))) {
    const record = JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"));
    const seconds = { "echo two": 3840, "echo four": 90 }[record.command];
    if (seconds) write(dir, name, `${JSON.stringify({ ...record, seconds })}\n`);
  }
  folds(fixture, tree, lands(fixture), /the green of "echo two" \(64 min\), "echo four" \(2 min\), (?:"[^\n]*?" \(\d+s\), ){2}"[^\n]*?" \(\d+s\) and 1 more; it is folded/);
});

test("the next item is built, verified, reviewed and landed on a branch that kept its base", () => {
  const { fixture, tree } = ahead();
  const moved = lands(fixture);
  kept(fixture, tree, moved);
  const sent = run(fixture, ["dispatch-log", "alpha", "--item", "a-two", "--tier", "strong", "--agent", "builder", "--tree", tree, "--json"]);
  assert.equal(sent.code, 0, shown(sent));
  write(tree, "src/b.ts", "export const b = 9;\n");
  const accepted = run(fixture, ["accept-dispatch", JSON.parse(sent.out).dispatch_id, "--changed-paths", '["src/b.ts"]', "--tree", tree]);
  assert.equal(accepted.code, 0, shown(accepted));
  git(tree, ["commit", "-qam", "a two\n\nItem: a-two"]);
  const verified = run(fixture, ["verify-item", "a-two", "--tree", tree]);
  assert.equal(verified.code, 0, shown(verified));
  // The checks beside its review fold what the landing left, and what the builder claimed is still its own after that.
  folds(fixture, tree, moved, null, []);
  const again = run(fixture, ["verify-item", "a-two", "--tree", tree]);
  assert.equal(again.code, 0, shown(again));
  assert.doesNotMatch(shown(again), /src\/c\.ts/, "a file the fold brought is none of the item's");
  reviewed(run, fixture, tree, ["a-two"], ["src/b.ts"]);
  const landed = integrate(fixture, tree, "--item", "a-two");
  assert.equal(landed.code, 0, shown(landed));
  assert.match(landed.out, /^completed a-two at /m);
});

test("a fold that changes what an item's own walk read shows at the item, and one beside it leaves the walk and the greens", (t) => {
  const FIVE = ["one", "two", "three", "four", "five"].map((word) => `// ${word}\n`).join("");
  const walked = () => {
    const f = proving.setup(t, proving.HOST);
    proving.configure(f, `${proving.HOST}${proving.PATHS}  ${f.prove(0)}verification:\n  integrate:\n    - echo checked\n  finalize:\n    - echo checked\n`);
    for (const file of ["a.cjs", "integration/a.journey.mjs"]) f.moveBase(file, FIVE);
    assert.equal(f.human("integrate", "--tree", f.root).code, 0);
    proving.work(f, { "a.cjs": `${FIVE}// six\n`, "integration/a.journey.mjs": `${FIVE}// six\n` });
    assert.equal(f.human("integrate", "--tree", f.root).code, 0);
    assert.equal(f.human("verify-item", "a", "--tree", f.root).code, 0);
    proving.lensFiles(f, proving.owedReview(f), "clean");
    assert.equal(proving.record(f).code, 0);
    return f;
  };
  const beside = walked();
  beside.moveBase("other.cjs", "moved\n");
  const kept = beside.human("integrate", "--item", "a", "--tree", beside.root);
  assert.equal(kept.code, 0, kept.out);
  assert.match(kept.out, KEPT("1 commit"));

  const over = walked();
  over.moveBase("a.cjs", FIVE.replace("one", "first"));
  const owed = over.human("integrate", "--item", "a", "--tree", over.root);
  assert.equal(owed.code, 3, owed.out);
  assert.match(owed.out, /\[ITEM_PROOF_OWED\] folded main into intent/);
});
