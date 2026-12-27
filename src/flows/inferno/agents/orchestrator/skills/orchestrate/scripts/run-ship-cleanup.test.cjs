const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { CONFIG, closed, git, opened, repo, run, write } = require("./run-fixture.cjs");
const lib = require("./run-lib.cjs");
const { dispatchDirectory } = require("./run-snapshot.cjs");
const gates = require("./run-config-gates.cjs");
const slot = require("./run-slot.cjs");

const COMMAND = "bash ship-cleanup.sh";
const withCleanup = (value) => CONFIG.replace("verification:\n", `verification:\n  ship_cleanup: ${value}\n`);

/** What the host script records, into the file CLEANUP_SEEN names, before it prints its own lines. */
const SEEN = `{
  echo "branch=$INFERNO_BRANCH"
  echo "tree=$INFERNO_TREE"
  if [ -e "$INFERNO_TREE" ]; then echo "tree_exists=yes"; else echo "tree_exists=no"; fi
  echo "branch_list=$(git branch --list "$INFERNO_BRANCH")"
  echo "cwd=$(pwd -P)"
} > "$CLEANUP_SEEN"
`;

/** A fixture whose main carries the host script and a config that runs it on ship. */
function hosted(body) {
  const fixture = repo({ config: withCleanup(`"${COMMAND}"`) });
  write(fixture.root, "ship-cleanup.sh", `${SEEN}${body}`);
  git(fixture.root, ["add", "-A"]);
  git(fixture.root, ["commit", "-qm", "host ship cleanup"]);
  const seen = path.join(fixture.dir, "seen.txt");
  return { fixture, seen, env: { CLEANUP_SEEN: seen } };
}

function readSeen(file) {
  const entries = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((line) => {
    const at = line.indexOf("=");
    return [line.slice(0, at), line.slice(at + 1)];
  });
  return Object.fromEntries(entries);
}

function gated(fixture, env) {
  const made = closed(fixture);
  const gate = run(fixture, ["gate", "--tree", made.tree], { env });
  assert.equal(gate.code, 0, gate.out + gate.err);
  return made;
}

test("ship runs ship_cleanup once the worktree and branch are gone, with the branch and the tree in its environment", () => {
  const { fixture, seen, env } = hosted('echo "first line"\necho "host cleaned up"\n');
  const { tree, branch } = gated(fixture, env);
  const result = run(fixture, ["ship", "alpha", "--tree", tree], { env });

  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /shipped/);
  const saw = readSeen(seen);
  assert.equal(saw.branch, branch);
  assert.equal(saw.tree, path.resolve(tree));
  assert.equal(saw.tree_exists, "no");
  assert.equal(saw.branch_list.trim(), "");
  assert.equal(saw.cwd, fs.realpathSync(fixture.root));
  assert.match(result.out, /^ship cleanup: host cleaned up$/m);
});

test("ship runs ship_cleanup after the delete of a run branch that was pushed before its last commit", () => {
  const { fixture, seen, env } = hosted('echo "host cleaned up"\n');
  const { tree, branch } = gated(fixture, env);
  git(tree, ["push", "-q", "origin", `HEAD~1:refs/heads/${branch}`]);
  git(tree, ["fetch", "-q", "origin"]);
  git(tree, ["branch", `--set-upstream-to=origin/${branch}`]);
  const result = run(fixture, ["ship", "alpha", "--tree", tree], { env });

  assert.equal(result.code, 0, result.out + result.err);
  assert.equal(readSeen(seen).branch_list.trim(), "");
  assert.match(result.out, /^ship cleanup: host cleaned up$/m);
});

const IN_TREE = ".cache/gate-config.yaml";

/** A config file inside the worktree, where git does not see it, as a host writes one per tree for its machines; returns its path. */
function ownConfig(fixture, tree) {
  write(fixture.root, ".git/info/exclude", ".cache/\n");
  write(tree, IN_TREE, fs.readFileSync(path.join(tree, ".specs-inferno/config.yaml"), "utf8"));
  return path.join(tree, IN_TREE);
}

/** A git hook of the fixture's repository that runs `line`. */
function hook(fixture, name, line) {
  const hooks = path.join(fixture.dir, "hooks");
  write(hooks, name, `#!/bin/sh\nunset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_PREFIX\n${line}\n`);
  fs.chmodSync(path.join(hooks, name), 0o755);
  git(fixture.root, ["config", "core.hooksPath", hooks]);
}

test("a ship whose --config lies in the worktree ends clean once that worktree is gone, and so does a teardown", () => {
  const { fixture, seen, env } = hosted('echo "host cleaned up"\n');
  const { tree } = closed(fixture);
  const config = ownConfig(fixture, tree);
  const gate = run(fixture, ["gate", "--tree", tree, "--config", config], { env });
  assert.equal(gate.code, 0, gate.out + gate.err);

  const result = run(fixture, ["ship", "alpha", "--tree", tree, "--config", config], { env });

  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /^ship cleanup: host cleaned up$/m);
  assert.match(result.out, /^shipped$/m);
  assert.equal(readSeen(seen).tree_exists, "no");
  assert.equal(git(fixture.root, ["rev-parse", "main"]), git(fixture.root, ["rev-parse", "origin/main"]));

  const other = hosted('echo "host cleaned up"\n');
  const merged = closed(other.fixture);
  const its = ownConfig(other.fixture, merged.tree);
  git(other.fixture.root, ["merge", "-q", "--no-ff", "-m", "merged by hand", merged.branch]);
  git(other.fixture.root, ["push", "-q", "origin", "main"]);
  const torn = run(other.fixture, ["teardown", "--tree", merged.tree, "--config", its], { env: other.env });
  assert.equal(torn.code, 0, torn.out + torn.err);
  assert.match(torn.out, /^ship cleanup: host cleaned up$/m);
});

test("a --config named by its path in the worktree, on the call or in the branch's record, or by a link beside it, is the same file", () => {
  const link = (fixture, config) => {
    const beside = path.join(fixture.dir, "gate-config.yaml");
    fs.symlinkSync(config, beside);
    return beside;
  };
  for (const [name, given] of [["on the call", () => IN_TREE], ["in the record", () => null], ["a link", link]]) {
    const { fixture, seen, env } = hosted('echo "host cleaned up"\n');
    const { tree } = closed(fixture);
    const config = given(fixture, ownConfig(fixture, tree));
    const gate = run(fixture, ["gate", "--tree", tree, "--config", config || IN_TREE], { env });
    assert.equal(gate.code, 0, gate.out + gate.err);
    const result = run(fixture, ["ship", "alpha", "--tree", tree, ...(config ? ["--config", config] : [])], { env });
    assert.equal(result.code, 0, `${name}: ${result.out}${result.err}`);
    assert.match(result.out, /^shipped$/m);
    assert.equal(readSeen(seen).tree_exists, "no");
  }

  const { fixture, env } = hosted('echo "host cleaned up"\n');
  const { tree, branch } = closed(fixture);
  ownConfig(fixture, tree);
  git(fixture.root, ["merge", "-q", "--no-ff", "-m", "merged by hand", branch]);
  git(fixture.root, ["push", "-q", "origin", "main"]);
  const torn = run(fixture, ["teardown", "--tree", tree, "--config", IN_TREE], { env });
  assert.equal(torn.code, 0, torn.out + torn.err);
  assert.match(torn.out, /^ship cleanup: host cleaned up$/m);
});

test("a --config in the worktree frees the merge slot and clears the records and the rounds, at a ship whose push took the file away and at a teardown", () => {
  for (const step of ["ship", "teardown"]) {
    const { fixture, env } = hosted('echo "host cleaned up"\n');
    const { tree, folder } = dispatched(fixture);
    const { branch } = closed(fixture);
    const rounds = planned(fixture);
    write(tree, IN_TREE, fs.readFileSync(ownConfig(fixture, tree), "utf8").replace("verification:\n", "verification:\n  merge_slot: true\n"));
    const gate = run(fixture, ["gate", "--tree", tree, "--config", IN_TREE], { env });
    assert.equal(gate.code, 0, gate.out + gate.err);
    slot.take(tree);
    if (step === "ship") hook(fixture, "pre-push", `rm -rf "${tree}/.cache"`);
    else {
      git(fixture.root, ["merge", "-q", "--no-ff", "-m", "merged by hand", branch]);
      git(fixture.root, ["push", "-q", "origin", "main"]);
    }
    const result = run(fixture, [...(step === "ship" ? ["ship", "alpha"] : ["teardown"]), "--tree", tree, "--config", IN_TREE], { env });
    assert.equal(result.code, 0, result.out + result.err);
    assert.deepEqual(slot.queue(fixture.root).tickets, [], `${step} gives back the ticket the config's slot gave`);
    assert.deepEqual([folder, rounds].filter((one) => fs.existsSync(one)), []);
  }
});

test("the journal keeps the wait lines of a cleanup that ran once the worktree was gone", () => {
  const { fixture, env } = hosted('echo "waits for the machine"\necho "host cleaned up"\n');
  write(fixture.root, ".specs-inferno/config.yaml", withCleanup(`"${COMMAND}"\n  waited: "^waits for"`));
  git(fixture.root, ["commit", "-qam", "the wrapper's wait line"]);
  const { tree } = gated(fixture, env);
  const result = run(fixture, ["ship", "alpha", "--tree", tree], { env });
  assert.equal(result.code, 0, result.out + result.err);
  const journal = path.join(fixture.cache, "specsmd-inferno", path.basename(fixture.root), "journal");
  const calls = fs.readdirSync(journal).flatMap((day) => lines(fs.readFileSync(path.join(journal, day), "utf8")).filter(Boolean).map((line) => JSON.parse(line)));
  const { checks } = calls.find((call) => call.step === "ship");
  assert.deepEqual(checks.map((check) => [check.command, check.waited]), [[COMMAND, ["waits for the machine"]]]);
});

test("a step that fails after the push still ends with exit 2 and names all that is left, the cleanup among it", () => {
  const locks = (fixture, tree) => git(fixture.root, ["worktree", "lock", tree]);
  const breaks = (fixture) => hook(fixture, "pre-push", `echo "verification: none" > "${fixture.root}/.specs-inferno/config.yaml"`);
  for (const [fails, own, said] of [[locks, true, /worktree remove .* failed/], [breaks, false, /^verification in .* must be a map/m]]) {
    const { fixture, seen, env } = hosted("echo cleaned\n");
    const { tree, branch } = closed(fixture);
    const named = own ? ["--config", ownConfig(fixture, tree)] : [];
    const gate = run(fixture, ["gate", "--tree", tree, ...named], { env });
    assert.equal(gate.code, 0, gate.out + gate.err);
    fails(fixture, tree);
    const result = run(fixture, ["ship", "alpha", "--tree", tree, ...named], { env });

    assert.equal(result.code, 2, result.out + result.err);
    assert.match(result.out, /^main verified against origin\/main$/m);
    assert.match(result.out, said);
    assert.doesNotMatch(result.out, /^shipped$/m);
    const at = `git -C ${fixture.root}`;
    assert.ok(lines(result.out).includes(`left to do: ${at} worktree remove ${tree}; ` +
      `${at} branch --set-upstream-to=origin/main ${branch} && ${at} branch -d ${branch}; INFERNO_BRANCH=${branch} INFERNO_TREE=${tree} ${COMMAND} (in ${fixture.root})`), result.out);
    assert.deepEqual([fs.existsSync(tree), fs.existsSync(seen)], [true, false]);
  }
});

test("a failing ship_cleanup prints its line and the ship stands", () => {
  const { fixture, env } = hosted('echo "refused here"\nexit 1\n');
  const { tree } = gated(fixture, env);
  const result = run(fixture, ["ship", "alpha", "--tree", tree], { env });

  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /shipped/);
  assert.match(result.out, /^ship cleanup exited 1: refused here$/m);
  assert.match(result.out, /^log .*ship-cleanup.*\.log$/m);
  assert.equal(git(fixture.root, ["rev-parse", "main"]), git(fixture.root, ["rev-parse", "origin/main"]));
  assert.equal(fs.existsSync(tree), false);
});

test("the cleanup's log outlives the branch's cache folder", () => {
  const { fixture, env } = hosted('rm -rf "$XDG_CACHE_HOME/specsmd-inferno/$(basename "$PWD")/$INFERNO_BRANCH"\necho cleaned\n');
  const { tree, branch } = gated(fixture, env);
  const result = run(fixture, ["ship", "alpha", "--tree", tree], { env });

  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /^ship cleanup: cleaned$/m);
  assert.equal(fs.existsSync(path.join(fixture.cache, "specsmd-inferno", path.basename(fixture.root), branch)), false);
});

test("teardown runs ship_cleanup after removing a merged worktree", () => {
  const { fixture, seen, env } = hosted("echo torn\n");
  const { tree, branch } = closed(fixture);
  git(fixture.root, ["merge", "-q", "--no-ff", "-m", `Merge branch '${branch}'`, branch]);
  git(fixture.root, ["push", "-q", "origin", "main"]);
  const result = run(fixture, ["teardown", "--tree", tree], { env });

  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /^removed /m);
  assert.match(result.out, /^deleted /m);
  assert.match(result.out, /^ship cleanup: torn$/m);
  const saw = readSeen(seen);
  assert.equal(saw.branch, branch);
  assert.equal(saw.tree, path.resolve(tree));
  assert.equal(saw.tree_exists, "no");
});

/** The branch's own cache folder, where the gate, lane, verify and mutate logs of the run sit. */
const branchCache = (fixture, branch) => path.join(fixture.cache, "specsmd-inferno", path.basename(fixture.root), branch);
const LEFT = (folder) => `left ${folder}: set verification.ship_cleanup to remove it`;
const lines = (out) => out.split("\n");

test("without ship_cleanup a ship names the cache folder it leaves and the key that would remove it, and stands", () => {
  const fixture = repo();
  const { tree, branch } = gated(fixture, {});
  const folder = branchCache(fixture, branch);
  assert.equal(fs.existsSync(folder), true, "the gate writes its logs into the branch's cache folder");
  const result = run(fixture, ["ship", "alpha", "--tree", tree]);

  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /shipped/);
  assert.equal(lines(result.out).filter((line) => line === LEFT(folder)).length, 1);
  assert.equal(lines(result.out).filter((line) => line.startsWith("left ")).length, 1);
  assert.doesNotMatch(result.out, /ship cleanup/);
  assert.equal(fs.existsSync(folder), true);
});

test("without ship_cleanup a teardown names the cache folder it leaves", () => {
  const fixture = repo();
  const { tree, branch } = gated(fixture, {});
  git(fixture.root, ["merge", "-q", "--no-ff", "-m", `Merge branch '${branch}'`, branch]);
  git(fixture.root, ["push", "-q", "origin", "main"]);
  const result = run(fixture, ["teardown", "--tree", tree]);

  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /^removed /m);
  assert.ok(lines(result.out).includes(LEFT(branchCache(fixture, branch))), result.out);
});

test("without ship_cleanup and without a cache folder for the branch, a teardown says nothing about one", () => {
  const fixture = repo();
  const { tree, branch } = closed(fixture);
  git(fixture.root, ["merge", "-q", "--no-ff", "-m", `Merge branch '${branch}'`, branch]);
  git(fixture.root, ["push", "-q", "origin", "main"]);
  fs.rmSync(branchCache(fixture, branch), { recursive: true, force: true });
  const result = run(fixture, ["teardown", "--tree", tree]);

  assert.equal(result.code, 0, result.out + result.err);
  assert.doesNotMatch(result.out, /^left /m);
});

test("with ship_cleanup a ship prints the cleanup's last line and no left folder line", () => {
  const { fixture, env } = hosted('echo "kept the logs"\n');
  const { tree, branch } = gated(fixture, env);
  const result = run(fixture, ["ship", "alpha", "--tree", tree], { env });

  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /^ship cleanup: kept the logs$/m);
  assert.equal(fs.existsSync(branchCache(fixture, branch)), true);
  assert.doesNotMatch(result.out, /^left /m);
});

/** A dispatch of a-one logged in alpha's own tree, with the folder its record sits in. */
function dispatched(fixture) {
  const { tree } = opened(fixture);
  const log = run(fixture, ["dispatch-log", "alpha", "--item", "a-one", "--tier", "strong", "--agent", "builder", "--dispatch-id", "d-1"], { cwd: tree });
  assert.equal(log.code, 0, log.out + log.err);
  const folder = path.join(fixture.cache, "specsmd-inferno", path.basename(fixture.root), "dispatch", path.basename(dispatchDirectory(tree)));
  assert.equal(fs.existsSync(folder), true, "dispatch-log writes the record into the tree's folder");
  return { tree, folder, log: path.join(path.dirname(folder), "alpha.log") };
}

test("ship and teardown remove the tree's dispatch folder and keep its intent's log", () => {
  for (const [step, config] of [["ship", CONFIG], ["teardown", CONFIG], ["ship", withCleanup('"echo cleaned"')]]) {
    const fixture = repo({ config });
    const { tree, folder, log } = dispatched(fixture);
    // The folder of a tree that stands, whose record is of the same intent.
    const second = path.join(fixture.dir, "second");
    git(fixture.root, ["worktree", "add", "-q", "--detach", second]);
    const other = path.join(path.dirname(folder), path.basename(dispatchDirectory(second)));
    fs.cpSync(folder, other, { recursive: true });
    const { branch } = gated(fixture, {});
    if (step === "teardown") {
      git(fixture.root, ["merge", "-q", "--no-ff", "-m", `Merge branch '${branch}'`, branch]);
      git(fixture.root, ["push", "-q", "origin", "main"]);
    }
    const result = run(fixture, step === "ship" ? ["ship", "alpha", "--tree", tree] : ["teardown", "--tree", tree]);

    assert.equal(result.code, 0, result.out + result.err);
    assert.equal(fs.existsSync(tree), false);
    assert.equal(fs.existsSync(folder), false, `${step} removes the records of the tree it removed`);
    assert.ok(lines(result.out).includes(`removed ${folder}, the dispatch records of ${tree}`), result.out);
    assert.match(fs.readFileSync(log, "utf8"), /\ta-one\t.*\td-1\trepo=[0-9a-f]{12}$/m);
    assert.equal(fs.existsSync(other), true, "another tree's records stay");
    assert.equal(fs.existsSync(path.join(path.dirname(path.dirname(folder)), "proof-key")), true);
  }
});

test("a teardown of an intent that is still open keeps its dispatch records and says so", () => {
  const fixture = repo();
  const { tree, folder } = dispatched(fixture);
  assert.equal(run(fixture, ["unclaim", "alpha"]).code, 0);
  git(fixture.root, ["push", "-q", "origin", "main"]);
  const result = run(fixture, ["teardown", "--tree", tree]);

  assert.equal(result.code, 0, result.out + result.err);
  assert.equal(fs.existsSync(tree), false);
  assert.equal(fs.readdirSync(folder).filter((name) => /^[a-f0-9]{64}\.json$/.test(name)).length, 1);
  assert.ok(lines(result.out).includes(`left ${folder}, the dispatch records of ${tree}: it holds records of alpha, which is not closed`), result.out);
});

test("a --config file inherits ship_cleanup, and a blank or non-string value is refused", () => {
  const set = repo({ config: withCleanup(`"  ${COMMAND}  "`) });
  write(set.root, ".specs-inferno/config.codex.yaml", "delivery:\n  base_branch: main\n");
  assert.equal(gates.shipCleanup(lib.readConfig(set.root, ".specs-inferno/config.codex.yaml")), COMMAND);
  assert.equal(gates.shipCleanup(lib.readConfig(set.root)), COMMAND);
  assert.equal(gates.shipCleanup(lib.readConfig(repo().root)), null);

  for (const value of ['""', '["a"]']) {
    const bad = repo({ config: withCleanup(value) });
    assert.throws(
      () => lib.readConfig(bad.root),
      (error) => error.code === "BAD_CONFIG" &&
        error.message.includes("verification.ship_cleanup in ") &&
        error.message.includes('must be one shell command: "ship_cleanup: \\"<command>\\"" under verification:.'),
    );
  }
});

/** The folder of a plan's cross-check, as a round on record leaves it. */
function planned(fixture, intent = "alpha") {
  const folder = path.join(fixture.cache, "specsmd-inferno", path.basename(fixture.root), ".plans", intent);
  write(folder, "plan-rounds.json", `${JSON.stringify({ intent, rounds: [{ round: 1, findings: [] }] })}\n`);
  return folder;
}

test("a ship clears the cross-check rounds of its completed intent, without ship_cleanup too, and of no other", () => {
  const fixture = repo();
  const { tree } = gated(fixture, {});
  const [own, other] = [planned(fixture), planned(fixture, "beta")];
  const result = run(fixture, ["ship", "alpha", "--tree", tree]);

  assert.equal(result.code, 0, result.out + result.err);
  assert.equal(fs.existsSync(own), false, "the shipped plan is never checked again");
  assert.equal(fs.existsSync(other), true);
});

test("a teardown clears the rounds of an intent the ledger dropped or completed, and keeps those of one given back as pending", () => {
  for (const [status, kept] of [[null, false], ["completed", false], ["pending", true]]) {
    const fixture = repo();
    const { tree, branch } = closed(fixture);
    const folder = planned(fixture);
    git(fixture.root, ["merge", "-q", "--no-ff", "-m", `Merge branch '${branch}'`, branch]);
    if (status) {
      const state = path.join(fixture.root, ".specs-inferno/state.yaml");
      write(fixture.root, ".specs-inferno/state.yaml", `${fs.readFileSync(state, "utf8").trimEnd()}\n  - id: alpha\n    title: "Alpha"\n    status: ${status}\n    work_items: []\n`);
      git(fixture.root, ["commit", "-qam", "the ledger holds alpha again"]);
    }
    git(fixture.root, ["push", "-q", "origin", "main"]);
    const result = run(fixture, ["teardown", "--tree", tree]);

    assert.equal(result.code, 0, result.out + result.err);
    assert.equal(fs.existsSync(folder), kept, String(status));
  }
});

test("a teardown of a branch that is no intent's clears no plan and still ends clean", () => {
  const fixture = repo();
  const folder = planned(fixture, "beta");
  const tree = path.join(fixture.dir, "side");
  git(fixture.root, ["worktree", "add", "-q", "-b", "fix/side", tree]);
  const result = run(fixture, ["teardown", "--tree", tree]);

  assert.equal(result.code, 0, result.out + result.err);
  assert.equal(fs.existsSync(folder), true);
});
