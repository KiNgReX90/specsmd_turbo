"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

// A claim, a close or a refusal of the ledger that was called at the writer itself stood in no journal, while
// each call of run.cjs has its line. So the writer journals its call when it is the program (run-journal.cjs).
// A script that calls its functions has a line of its own, and the writer adds none.

const { git, opened, repo, run } = require("./run-fixture.cjs");
const { entries, folderOf } = require("./run-journal-fixture.cjs");
const { tempDir } = require("./test-temp.cjs");
const { writeFile } = require("./test-write.cjs");

const WRITER = path.join(__dirname, "state-transition.cjs");
const LEDGER = ".specs-inferno/state.yaml";

/** Run the ledger's writer as a program at `cwd`, its journal in the fixture's cache. */
function writer(fixture, args, { cwd = fixture.root, env = {} } = {}) {
  const result = spawnSync(process.execPath, [WRITER, ...args], { cwd, encoding: "utf8", env: { ...process.env, XDG_CACHE_HOME: fixture.cache, ...env } });
  return { code: result.status, out: result.stdout, err: result.stderr };
}

const claimed = (fixture) => /id: alpha[\s\S]*?status: (\w+)/.exec(fs.readFileSync(path.join(fixture.root, LEDGER), "utf8"))[1];

test("a claim and a refused close called at the writer leave one line each, with their exit and refusal, marked as the writer's", () => {
  const fixture = repo();
  const head = git(fixture.root, ["rev-parse", "HEAD"]).trim();
  assert.equal(writer(fixture, ["claim-intent", "--intent", "alpha", "--run", "inferno-intent/alpha-1"]).code, 0);
  assert.equal(claimed(fixture), "in_progress");
  const refused = writer(fixture, ["close-intent", "--intent", "alpha"]);
  assert.equal(refused.code, 2, refused.out + refused.err);

  const [claim, close, ...more] = entries(fixture.cache);
  assert.deepEqual(more, []);
  const place = { script: "state-transition.cjs", tree: fs.realpathSync(fixture.root), branch: "main", head, checks: [], job: null };
  assert.deepEqual(claim, { event: "call", t: claim.t, step: "claim-intent", argv: ["--intent", "alpha", "--run", "inferno-intent/alpha-1"],
    exit: 0, ms: claim.ms, code: null, err: null, next: null, ...place });
  assert.match(claim.t, /^\d{4}-\d\d-\d\dT/);
  assert.ok(Number.isInteger(claim.ms) && claim.ms >= 0);
  assert.deepEqual([close.step, close.exit, close.code, close.script], ["close-intent", 2, "ITEMS_OUTSTANDING", place.script]);
  assert.match(close.err, /^refusing to close alpha: 2 work item\(s\) not completed/);
  assert.match(close.next, /^run\.cjs integrate --item <id> --detach /, "the call the refusal prints");
});

test("the same claim through run.cjs, and one by a script that calls the function, leave no line of the writer", () => {
  const fixture = repo();
  assert.equal(run(fixture, ["claim", "alpha"]).code, 0);
  const found = entries(fixture.cache);
  assert.deepEqual(found.map((entry) => [entry.step, "script" in entry]), [["claim", false]]);

  const other = repo();
  const script = `require(${JSON.stringify(WRITER)}).claimIntent({ file: ${JSON.stringify(LEDGER)}, intent: "alpha" })`;
  const called = spawnSync(process.execPath, ["-e", script], { cwd: other.root, encoding: "utf8", env: { ...process.env, XDG_CACHE_HOME: other.cache } });
  assert.equal(called.status, 0, called.stderr);
  assert.equal(claimed(other), "in_progress");
  assert.deepEqual(entries(other.cache), []);
});

test("each way out ends the line: help, a misuse, a drift and a crash", () => {
  const fixture = repo();
  const drift = writer(fixture, ["check", "--intent", "alpha"]);
  assert.equal(drift.code, 1, "the fixture's intent names no criterion");
  assert.match(drift.out, /^DRIFT alpha: /m);
  assert.equal(writer(fixture, ["--help"]).code, 0);
  assert.equal(writer(fixture, []).code, 0);
  // Typed as run.cjs names it: the line says whose command it was.
  assert.equal(writer(fixture, ["claim", "--intent", "alpha"]).code, 2);
  assert.equal(writer(fixture, ["claim-intent", "alpha"]).code, 2);
  fs.rmSync(path.join(fixture.root, LEDGER));
  fs.mkdirSync(path.join(fixture.root, LEDGER));
  const crashed = writer(fixture, ["close-intent", "--intent", "alpha"]);
  assert.equal(crashed.code, 1, crashed.err);
  assert.match(crashed.err, /EISDIR[\s\S]*at /, "still a crash");

  const found = entries(fixture.cache);
  assert.deepEqual(found.map((entry) => [entry.step, entry.exit, entry.code]), [
    ["check", 1, null], ["--help", 0, null], [null, 0, null], ["claim", 2, "BAD_ARGS"], ["claim-intent", 2, "BAD_ARGS"], ["close-intent", 1, "EISDIR"],
  ]);
  assert.deepEqual([...new Set(found.map((entry) => entry.script))], ["state-transition.cjs"]);
});

test("no command of the writer is a step of run.cjs, so a line's step alone tells the two apart", () => {
  const usage = writer(repo(), ["--help"], { env: { SPECSMD_INFERNO_JOURNAL: "off" } }).out;
  const commands = [...new Set([...usage.matchAll(/^ {2}node state-transition\.cjs (\S+)/gm)].map((match) => match[1]))];
  assert.ok(commands.length >= 12, commands.join(", "));
  const text = fs.readFileSync(path.join(__dirname, "run.cjs"), "utf8");
  const steps = [...text.slice(text.indexOf("const COMMANDS = {")).split("\n};")[0].matchAll(/^ {2}'?([a-z-]+)'?: \(args, options\)/gm)].map((match) => match[1]);
  assert.ok(steps.includes("claim") && steps.includes("verify-item") && steps.length > 20, steps.join(", "));
  assert.deepEqual(commands.filter((command) => steps.includes(command)), []);
});

test("the line is that of the ledger --file names, wherever the call was made, and of the folder it was made in where there is none", () => {
  const fixture = repo();
  const { tree, branch } = opened(fixture);
  const before = entries(fixture.cache).length;
  const outside = tempDir("inferno-writer-outside-");
  assert.equal(writer(fixture, ["unclaim-intent", "--intent", "alpha", "--file", path.join(tree, LEDGER)], { cwd: outside }).code, 0);
  assert.equal(writer(fixture, ["check", "--tree", tree]).code, 1, "--tree names one more tree, not the ledger's");
  assert.equal(writer(fixture, ["check", "--file", path.join(outside, "gone/state.yaml")]).code, 2);
  assert.deepEqual(entries(fixture.cache).slice(before).map((entry) => [entry.step, entry.tree, entry.branch]), [
    ["unclaim-intent", fs.realpathSync(tree), branch], ["check", fs.realpathSync(fixture.root), "main"], ["check", fs.realpathSync(fixture.root), "main"],
  ]);
});

test("a writer called from a folder that is gone, as after the teardown of its worktree, still writes the ledger --file names", () => {
  const fixture = repo();
  const gone = tempDir("inferno-writer-gone-");
  const result = spawnSync("bash", ["-c", 'cd "$1" && rmdir "$1" && "$2" "$3" claim-intent --intent alpha --file "$4"', "-", gone, process.execPath, WRITER, path.join(fixture.root, LEDGER)],
    { encoding: "utf8", env: { ...process.env, XDG_CACHE_HOME: fixture.cache } });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(claimed(fixture), "in_progress");
  assert.equal(entries(fixture.cache).length, 1);
});

test("a ledger outside a repository, a journal that cannot be written and one that is off change no answer and no exit", () => {
  const steps = [["claim-intent", "--intent", "alpha", "--now", "2026-03-15T08:00:00Z"], ["close-intent", "--intent", "alpha"], ["help"]];
  const answers = (fixture, options) => steps.map((args) => writer(fixture, args, options));
  const wanted = answers(repo());
  assert.deepEqual(wanted.map((answer) => answer.code), [0, 2, 0]);

  const blocked = repo();
  fs.mkdirSync(path.dirname(folderOf(blocked.cache)), { recursive: true });
  writeFile(folderOf(blocked.cache), "");
  assert.deepEqual(answers(blocked), wanted);

  const off = repo();
  assert.deepEqual(answers(off, { env: { SPECSMD_INFERNO_JOURNAL: "off" } }), wanted);
  assert.equal(fs.existsSync(folderOf(off.cache)), false);

  const bare = { root: tempDir("inferno-writer-bare-"), cache: path.join(tempDir("inferno-writer-cache-"), "cache") };
  fs.cpSync(path.join(repo().root, ".specs-inferno"), path.join(bare.root, ".specs-inferno"), { recursive: true });
  assert.deepEqual(answers(bare, { env: { GIT_CEILING_DIRECTORIES: path.dirname(bare.root) } }), wanted);
  assert.equal(fs.existsSync(bare.cache), false);
});
