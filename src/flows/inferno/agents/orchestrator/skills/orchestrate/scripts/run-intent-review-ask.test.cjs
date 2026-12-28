/**
 * Asking for the intent review while the base has moved. The call says how the review stands and
 * changes nothing, whatever it answers: HEAD, the index and the tree stay as they were. A dispatch
 * is not printed until the caller says which tree it is of: the base folded in first (`--fold`), or
 * the head as it stands (`--base <merge base>`), which no later call names again.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const test = require("node:test");

const { CONFIG, INTENT_TREE, STATE, asPrinted, git, killedMutate, nextReviewer, printed, repo, run, worktree, write } = require("./review-fixture.cjs");
const { caughtTree, proposal } = require("./run-review-mutants-fixture.cjs");

const REVIEW = ".specs-inferno/intents/alpha/review.yaml";
const SCAN = ".specs-inferno/intents/alpha/scan.yaml";
const GATED = CONFIG.replace("delivery:", "  finalize:\n    - echo gated\ndelivery:");
const outside = (...globs) => GATED.replace("  model: model-review\n", `  model: model-review\n  outside: ${JSON.stringify(globs)}\n`);
const BOUND = outside("**");
const FIX = 'verdict: fix\nfindings:\n  - criterion: c\n    file: src/a.ts\n    line: "1"\n    evidence: e\n    fix: f\n    severity: major\n    owner: a-one\n';
const shown = (result) => result.out + result.err;
const head = (tree) => git(tree, ["rev-parse", "HEAD"]);

function commits(tree, files, message = "a commit") {
  for (const [rel, body] of Object.entries(files)) write(tree, rel, body);
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", message]);
  return head(tree);
}

/** An intent with its work on src/a.ts committed and, unless `scan` is false, an empty scan collected. */
function started({ config = BOUND, scan = true, state = STATE, files = {} } = {}) {
  const fixture = repo({ config, state, files });
  const tree = worktree(fixture, INTENT_TREE);
  commits(tree, { "src/a.ts": "export const a = 3;\n", ...(scan ? { [SCAN]: "lines: []\n" } : {}) }, "the work");
  return { fixture, tree };
}

const asks = (h, args = []) => run(h.fixture, ["review", "--tree", h.tree, ...args]);
function records(h, body = "verdict: clean\n", args = []) {
  write(h.tree, REVIEW, body);
  return asks(h, ["--reviewer", nextReviewer(h.tree), ...args]);
}
/** The intent's review on record, clean unless `body` says otherwise. */
function reviewed(h, body) {
  assert.equal(asks(h).code, 3);
  const result = records(h, body);
  assert.match(result.out, /^intent review (clean|fix), recorded at /m, shown(result));
  return h;
}
/** Everything a fold would change of `tree`. */
const stands = (tree) => ({
  head: head(tree), branch: git(tree, ["symbolic-ref", "HEAD"]), index: git(tree, ["ls-files", "-s"]), status: git(tree, ["status", "--porcelain"]),
  merging: fs.existsSync(git(tree, ["rev-parse", "--path-format=absolute", "--git-path", "MERGE_HEAD"])),
});
const PAGE = { "docs/page.md": "a page of main\n" };
const LINE = /^main has moved by 1 commit; the gate folds it$/m;

test("while the base has moved, asking changes nothing: a dispatch is not printed, and every other answer stands with one line on the base", () => {
  const rows = {
    "the first print": [started(), 3, /^main has moved by 1 commit, /m],
    "the scan is owed": [started({ scan: false }), 3, /^the scan of alpha is owed: /m, LINE],
    "a clean review that binds the intent's files": [reviewed(started()), 0, /^intent review clean for the current tree/m, LINE],
    "a clean review that binds the whole tree": [reviewed(started({ config: GATED })), 0, /^intent review clean for the current tree/m, LINE],
    "a fix review": [reviewed(started(), FIX), 2, /^FIX a-one: c src\/a\.ts:1/m, LINE],
    "a delta": [(() => {
      const h = reviewed(started());
      commits(h.tree, { "src/a.ts": "export const a = 5;\n" });
      return h;
    })(), 3, /^main has moved by 1 commit, /m],
  };
  for (const [name, [h, code, says, line]] of Object.entries(rows)) {
    commits(h.fixture.root, PAGE);
    const before = stands(h.tree);
    const asked = asks(h);
    assert.equal(asked.code, code, `${name}: ${shown(asked)}`);
    assert.match(asked.out, says, name);
    if (line) assert.match(asked.out, line, name);
    else assert.doesNotMatch(asked.out, /^dispatch /m, name);
    assert.doesNotMatch(shown(asked), /folded main into/, name);
    assert.deepEqual(stands(h.tree), before, name);
  }
});

test("the survivors of a fix review run again on the head as it stands while the base has moved", () => {
  const h = caughtTree();
  const strong = (body) => write(path.dirname(h.tree), "outside.expect", body);
  strong("src/a.ts export\n");
  const mutant = proposal("a-one:2", { line: 2, find: "a2 = 2", replace: "a2 = 8", expect: "../outside.expect" });
  assert.equal(asks(h).code, 3);
  assert.match(records(h, `verdict: clean\nmutants:\n${mutant}`).out, /^intent review fix, recorded at /m);
  strong("src/a.ts a2 = 2\n");
  commits(h.fixture.root, PAGE);
  const before = head(h.tree);

  const again = asks(h, ["--rerun", "survivors"]);

  assert.equal(again.code, 0, shown(again));
  assert.match(again.out, LINE);
  assert.match(again.out, /^intent review clean, recorded at /m);
  assert.equal(git(h.tree, ["rev-parse", "HEAD^"]), before, "the record alone");
});

test("green answers the same before and after a clean review was asked for on a base that moved", () => {
  const h = reviewed(started({ config: GATED }));
  assert.equal(run(h.fixture, ["gate", "--tree", h.tree]).code, 0);
  commits(h.fixture.root, PAGE);
  const green = () => run(h.fixture, ["green", "--tree", h.tree]);
  const before = green();
  assert.equal(before.code, 0, shown(before));
  assert.equal(asks(h).code, 0);
  assert.deepEqual(green(), before);
});

test("the dispatch owed on a base that moved names how far, the files the review binds, and both calls, which run as printed", () => {
  const h = started({ files: { "src/two.ts": "1\n2\n3\n4\n5\n6\n7\n8\n9\n" } });
  commits(h.tree, { "src/two.ts": "one\n2\n3\n4\n5\n6\n7\n8\n9\n" });
  const fork = git(h.tree, ["merge-base", "HEAD", "main"]);
  commits(h.fixture.root, PAGE);
  commits(h.fixture.root, { "src/two.ts": "1\n2\n3\n4\n5\n6\n7\n8\nnine\n" });
  const asked = asks(h);
  assert.equal(asked.code, 3, shown(asked));
  assert.deepEqual(asked.out.split("\n").slice(0, 2), ["intent review owed for alpha: no intent review yet",
    "main has moved by 2 commits, which change 1 file the review binds: src/two.ts. No dispatch is printed until you choose the tree it is of:"]);
  assert.deepEqual(printed(asked.out, "review"), [["review", "--fold", "--tree", h.tree], ["review", "--base", fork, "--tree", h.tree]]);
  assert.match(asked.out, / prints it for the head as it stands, and the gate's fold then owes a delta review$/m);
  const { owed, commits: count, files, base } = JSON.parse(asks(h, ["--json"]).out);
  assert.deepEqual({ owed, count, files, base }, { owed: "fold", count: 2, files: ["src/two.ts"], base: "main" });

  const before = stands(h.tree);
  const [folds, stays] = printed(asked.out, "review");
  const kept = run(h.fixture, stays);
  assert.equal(kept.code, 3, shown(kept));
  assert.match(kept.out, /^dispatch specsmd-inferno-reviewer /m);
  assert.deepEqual(stands(h.tree), before);
  const folded = run(h.fixture, folds);
  assert.equal(folded.code, 3, shown(folded));
  assert.match(folded.out, /^folded main into /m);
  assert.match(folded.out, /^dispatch specsmd-inferno-reviewer /m);
  assert.equal(git(h.tree, ["merge-base", "HEAD", "main"]), head(h.fixture.root));
});

test("the number of files is what the review binds: with none the read of the head as it stands outlives the gate's fold, with any it owes a delta", () => {
  const own = { "src/two.ts": "1\n2\n3\n4\n5\n6\n7\n8\nnine\n" };
  const rows = [
    [BOUND, PAGE, []],
    [BOUND, { ...PAGE, ...own }, ["src/two.ts"]],
    [outside("docs/**"), PAGE, []],
    [outside("docs/**"), { ...PAGE, "src/b.ts": "export const b = 9;\n" }, ["src/b.ts"]],
    [GATED, { ".specs-inferno/intents/beta/brief.md": "# Intent: Beta\n" }, []],
    [GATED, { ...PAGE, ".specs-inferno/standards/words.md": "# Words\n" }, [".specs-inferno/standards/words.md", "docs/page.md"]],
  ];
  for (const [config, main, files] of rows) {
    const h = started({ config, files: { "src/two.ts": "1\n2\n3\n4\n5\n6\n7\n8\n9\n" } });
    commits(h.tree, { "src/two.ts": "one\n2\n3\n4\n5\n6\n7\n8\n9\n" });
    commits(h.fixture.root, main);
    const asked = asks(h);
    assert.deepEqual(JSON.parse(asks(h, ["--json"]).out).files, files);
    const said = files.length === 0 ? "which changes no file the review binds. " : `which changes ${files.length} file${files.length > 1 ? "s" : ""} the review binds: ${files.join(", ")}. `;
    assert.ok(asked.out.includes(`main has moved by 1 commit, ${said}`), asked.out);
    assert.equal(/ prints it for the head as it stands, and that read outlives the gate's fold of these commits$/m.test(asked.out), files.length === 0);
    const stays = printed(asked.out, "review").find((argv) => argv.includes("--base"));
    assert.equal(run(h.fixture, stays).code, 3);
    assert.equal(records(h).code, 0);
    const gated = run(h.fixture, ["gate", "--tree", h.tree]);
    assert.match(gated.out, /^folded main into /m);
    assert.equal(gated.code, files.length === 0 ? 0 : 3, `${JSON.stringify(files)}: ${shown(gated)}`);
  }
});

test("after a print with the merge base no call names a base, through a fix round, a delta, the record and the gate, which folds what main brought", () => {
  const h = started();
  const fork = git(h.tree, ["merge-base", "HEAD", "main"]);
  const brought = commits(h.fixture.root, PAGE);
  const base = ["--base", fork];
  const named = (result) => assert.doesNotMatch(result.out, /--base/, shown(result));

  const first = asks(h, base);
  assert.equal(first.code, 3, shown(first));
  named(first);
  named(records(h, FIX, base));
  commits(h.tree, { "src/a.ts": "export const a = 5;\n" }, "the fix");
  const delta = asks(h, base);
  assert.equal(delta.code, 3, shown(delta));
  named(delta);
  const range = /^ {2}range (\S+)$/m.exec(delta.out)[1];
  const recorded = records(h, `verdict: clean\nread: ${range}\n`);
  assert.equal(recorded.code, 0, shown(recorded));
  named(recorded);
  assert.doesNotMatch(fs.readFileSync(path.join(h.tree, REVIEW), "utf8"), /^base_commit/m);
  assert.equal(git(h.tree, ["merge-base", "HEAD", "main"]), fork, "the head stands until the gate");

  const [gated] = asPrinted(h.fixture, recorded.out.replace(" --detach", ""), "gate");
  assert.equal(gated.code, 0, gated.out + gated.err);
  assert.match(gated.out, /^folded main into /m);
  assert.equal(git(h.tree, ["merge-base", "HEAD", "main"]), brought);
});

test("a fold of the base while the reader reads the head as it stands voids no dispatch that binds none of it", () => {
  const h = started();
  const fork = git(h.tree, ["merge-base", "HEAD", "main"]);
  commits(h.fixture.root, PAGE);
  assert.equal(asks(h, ["--base", fork]).code, 3);
  git(h.tree, ["merge", "-q", "--no-edit", "main"]);
  const recorded = records(h);
  assert.equal(recorded.code, 0, shown(recorded));
  assert.match(asks(h).out, /^intent review clean for the current tree/m);
});

test("a base named by its branch stays in the calls, also where the intent's own base holds it, and so does a commit it does not hold", () => {
  const h = started();
  git(h.fixture.root, ["branch", "release"]);
  commits(h.fixture.root, PAGE);
  const other = path.join(path.dirname(h.fixture.root), "ahead");
  git(h.fixture.root, ["worktree", "add", "-q", "-b", "ahead", other]);
  const tip = commits(other, { "docs/b.md": "the intent ahead\n" });
  for (const base of ["release", tip]) {
    const sent = asks(h, ["--base", base]);
    assert.equal(sent.code, 3, shown(sent));
    const calls = printed(sent.out, "review");
    assert.ok(calls.length === 3 && calls.every((argv) => argv.join(" ").includes(`--base ${base}`)), sent.out);
  }
  assert.equal(git(h.tree, ["merge-base", "HEAD", "ahead"]), tip, "a named base keeps its fold");
});

/** A host where nothing names a base: no config key, no ledger, no `origin/HEAD`. So the intent's own base is the branch it stands on. */
const unnamed = (config = BOUND) => started({ config: config.replace(/delivery:\n[^]*/, ""), state: STATE.replace("    base_branch: main\n", "") });

test("where nothing names a base, the commit a stacked call names stays in every call and in the record, and its gate walks the lane of the intent's own change", () => {
  const h = unnamed(BOUND.replace("delivery:", '  smoke:\n    command: "echo walked > ../walked"\n    scope: ["src/**"]\ndelivery:'));
  const other = path.join(path.dirname(h.fixture.root), "ahead");
  git(h.fixture.root, ["worktree", "add", "-q", "-b", "ahead", other]);
  const tip = commits(other, { "docs/b.md": "the intent ahead\n" });
  const named = (argv) => assert.equal(argv[argv.indexOf("--base") + 1], tip, argv.join(" "));

  const sent = asks(h, ["--base", tip]);
  assert.equal(sent.code, 3, shown(sent));
  printed(sent.out, "review").forEach(named);
  const recorded = records(h, "verdict: clean\n", ["--base", tip]);
  assert.equal(recorded.code, 0, shown(recorded));
  assert.match(fs.readFileSync(path.join(h.tree, REVIEW), "utf8"), new RegExp(`^base_commit: ${tip}$`, "m"));

  const [gate] = asPrinted(h.fixture, recorded.out, "gate");
  named(gate.argv);
  assert.equal(gate.code, 0, shown(gate));
  const [ended] = asPrinted(h.fixture, gate.out, "gate");
  assert.equal(ended.code, 0, shown(ended));
  assert.match(ended.out, /^GREEN lane smoke /m);
  assert.ok(fs.existsSync(path.join(path.dirname(h.tree), "walked")));
});

test("--fold takes no flag beside it that names another review, another base, a record or a wait", () => {
  const h = started();
  commits(h.fixture.root, PAGE);
  const before = stands(h.tree);
  for (const beside of [["--item", "a-one"], ["--items", "a-one,a-two"], ["--base", "main"], ["--reviewer", "rev-1"], ["--quality-reviewer", "rev-1"],
    ["--rerun", "survivors"], ["--green"], ["--wait"], ["--detach"], ["--job"]]) {
    const refused = asks(h, ["--fold", ...beside]);
    assert.equal(refused.code, 1, `${beside}: ${shown(refused)}`);
    assert.ok(refused.err.startsWith(`ERROR [BAD_ARGS] review takes --fold without ${beside[0]}: `), refused.err);
    assert.deepEqual(stands(h.tree), before, String(beside));
  }
});

/** The fixture's main on a remote of its own, with the intent's tree. */
function remoted(h = started()) {
  const bare = path.join(path.dirname(h.fixture.root), "origin.git");
  git(path.dirname(h.fixture.root), ["init", "-q", "--bare", "-b", "main", bare]);
  git(h.fixture.root, ["remote", "add", "origin", bare]);
  git(h.fixture.root, ["push", "-q", "origin", "main"]);
  return { ...h, bare };
}

test("a base that moved on origin alone counts once it is fetched, and an origin nobody reaches leaves what the last fetch brought", () => {
  const h = remoted();
  const local = head(h.fixture.root);
  commits(h.fixture.root, PAGE);
  git(h.fixture.root, ["push", "-q", "origin", "main"]);
  git(h.fixture.root, ["reset", "-q", "--hard", local]);
  git(h.fixture.root, ["update-ref", "refs/remotes/origin/main", local]);
  const gone = `${h.bare}.away`;
  fs.renameSync(h.bare, gone);
  const offline = asks(h);
  assert.match(offline.out, /^dispatch /m, "nothing it knows of has moved");

  fs.renameSync(gone, h.bare);
  const asked = asks(h);
  assert.match(asked.out, /^main has moved by 1 commit, which changes no file the review binds\. /m, shown(asked));
  fs.renameSync(h.bare, gone);
  assert.match(asks(h).out, /^main has moved by 1 commit, /m, "the last fetch brought it");
});

test("a local base that shares nothing with the branch is counted by what differs, beside an origin's that does", () => {
  const h = remoted();
  const orphan = git(h.fixture.root, ["commit-tree", "main^{tree}", "-m", "another history"]);
  git(h.fixture.root, ["update-ref", "refs/heads/main", orphan]);
  const asked = asks(h);
  assert.equal(asked.code, 3, shown(asked));
  assert.match(asked.out, /^main has moved by 1 commit, which changes 1 file the review binds: src\/a\.ts\. /m);
});

test("a base that moved here and on origin alike is counted once, and past ten files a line names ten and counts the rest", () => {
  const h = remoted(started({ config: GATED }));
  commits(h.fixture.root, Object.fromEntries(Array.from({ length: 12 }, (_, at) => [`docs/p${String(at).padStart(2, "0")}.md`, `page ${at}\n`])));
  git(h.fixture.root, ["push", "-q", "origin", "main"]);
  const asked = asks(h);
  assert.match(asked.out, /^main has moved by 1 commit, which changes 12 files the review binds: docs\/p00\.md, .*, docs\/p09\.md and 2 more\. /m, shown(asked));
  assert.equal(JSON.parse(asks(h, ["--json"]).out).files.length, 12);
});

test("on a branch that is its own base, where no diff tells the intent's files, every file origin's copy changed counts and the fold alone is offered", () => {
  for (const [h, branch] of [[remoted(), "main"], [remoted(unnamed()), `inferno-intent/${INTENT_TREE}`]]) {
    const tree = branch === "main" ? h.fixture.root : h.tree;
    if (branch === "main") commits(tree, { [SCAN]: "lines: []\n" });
    const local = head(tree);
    const pushed = commits(tree, PAGE);
    git(tree, ["push", "-q", "origin", branch]);
    git(tree, ["reset", "-q", "--hard", local]);
    const asked = run(h.fixture, ["review", "--tree", tree, "--intent", "alpha"]);
    assert.equal(asked.code, 3, shown(asked));
    assert.ok(asked.out.includes(`\n${branch} has moved by 1 commit, which changes 1 file the review binds: docs/page.md. `), asked.out);
    assert.deepEqual(printed(asked.out, "review").map((argv) => argv[1]), ["--fold"], "a gate that is handed the head it stands on folds nothing");
    const [folded] = asPrinted(h.fixture, asked.out, "review");
    assert.match(folded.out, /^dispatch /m, shown(folded));
    assert.equal(head(tree), pushed);
  }
});

test("a mutant a killed run left is put back and named, also where no dispatch is printed", async () => {
  const h = started();
  commits(h.fixture.root, PAGE);
  const before = stands(h.tree);
  await killedMutate(h.fixture, h.tree, "src/a.ts", "export const a = 99;");
  const asked = asks(h);
  assert.equal(asked.code, 3, shown(asked));
  assert.match(asked.out, /src\/a\.ts/);
  assert.match(asked.out, /^main has moved by 1 commit, /m);
  assert.deepEqual(stands(h.tree), before);
});

test("a commit the base held before the merge base starts the range where it was named", () => {
  const h = started();
  const older = head(h.fixture.root);
  commits(h.fixture.root, PAGE);
  git(h.tree, ["merge", "-q", "--no-edit", "main"]);
  const sent = asks(h, ["--base", older]);
  assert.equal(sent.code, 3, shown(sent));
  assert.equal(/^ {2}range (\S+)\.\./m.exec(sent.out)[1], git(h.tree, ["rev-parse", "--short", older]));
  assert.doesNotMatch(sent.out, /--base/);
});

test("a base that is gone is refused as the fold refuses it, whatever the review would answer", () => {
  for (const h of [started({ scan: false }), reviewed(started())]) {
    git(h.fixture.root, ["checkout", "-q", "-b", "trunk"]);
    git(h.fixture.root, ["branch", "-D", "main"]);
    const before = stands(h.tree);
    const refused = asks(h);
    assert.equal(refused.code, 2, shown(refused));
    assert.match(refused.err, /ERROR \[FOLD_FAILED\] merging main into /);
    assert.deepEqual(stands(h.tree), before);
  }
});

test("a shallow clone that lost where its branch starts offers the fold alone, and one that holds it answers as any other", () => {
  for (const depth of [1, 50]) {
    const h = remoted();
    const branch = git(h.tree, ["branch", "--show-current"]);
    commits(h.fixture.root, PAGE);
    git(h.fixture.root, ["push", "-q", "origin", "main", branch]);
    const clone = path.join(path.dirname(h.fixture.root), "clone");
    git(path.dirname(h.fixture.root), ["clone", "-q", "--no-single-branch", `--depth=${depth}`, "--branch", branch, `file://${h.bare}`, clone]);
    const cloned = { ...h, tree: clone };
    const before = stands(clone);
    const asked = asks(cloned);
    assert.equal(asked.code, 3, shown(asked));
    assert.match(asked.out, /^main has moved by \d+ commits?, /m);
    assert.deepEqual(printed(asked.out, "review").map((argv) => argv[1]), depth === 1 ? ["--fold"] : ["--fold", "--base"]);
    assert.equal(/holds no commit the branch shares with it\. This clone is shallow .* run git fetch --unshallow/.test(asked.out), depth === 1, asked.out);
    assert.deepEqual(stands(clone), before);
  }
});

test("an intent whose own base is another intent's branch is asked about that branch", () => {
  const h = started({ state: STATE.replace("base_branch: main", "base_branch: ahead") });
  const other = path.join(path.dirname(h.fixture.root), "ahead");
  git(h.fixture.root, ["worktree", "add", "-q", "-b", "ahead", other]);
  commits(other, PAGE);
  const asked = asks(h);
  assert.equal(asked.code, 3, shown(asked));
  assert.match(asked.out, /^ahead has moved by 1 commit, /m);
  const [folds] = printed(asked.out, "review");
  assert.match(run(h.fixture, folds).out, /^folded ahead into /m);
});

test("a branch with no commit of its own is not moved along its base, and an open merge is refused before any answer", () => {
  const fixture = repo({ config: BOUND, files: { [SCAN]: "lines: []\n" } });
  const h = { fixture, tree: worktree(fixture, INTENT_TREE) };
  commits(fixture.root, PAGE);
  const before = stands(h.tree);
  const asked = asks(h);
  assert.equal(asked.code, 3, shown(asked));
  assert.match(asked.out, /^main has moved by 1 commit, /m);
  assert.deepEqual(stands(h.tree), before);

  const open = started();
  commits(open.fixture.root, PAGE);
  git(open.tree, ["merge", "-q", "--no-commit", "--no-ff", "-s", "ours", "main"]);
  assert.equal(git(open.tree, ["status", "--porcelain"]), "");
  const refused = asks(open);
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, /ERROR \[TREE_BUSY\] the fold of \S+ is open in this tree/);
});

test("two calls at once both answer and move nothing", async () => {
  const h = remoted();
  commits(h.fixture.root, PAGE);
  git(h.fixture.root, ["push", "-q", "origin", "main"]);
  const before = stands(h.tree);
  const call = () => new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(__dirname, "run.cjs"), "review", "--tree", h.tree],
      { cwd: h.fixture.root, env: { ...process.env, XDG_CACHE_HOME: h.fixture.cache } });
    let out = "";
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => { out += chunk; });
    child.on("close", (code) => resolve({ code, out }));
  });
  for (const { code, out } of await Promise.all([call(), call()])) {
    assert.equal(code, 3, out);
    assert.match(out, /^main has moved by 1 commit, /m);
  }
  assert.deepEqual(stands(h.tree), before);
});
