"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

// A red check's log goes with its branch, or the next run writes over it, and the reason went with it: the journal
// held the exit and the path of a file that was gone. So a check that did not end 0 keeps under `said` the lines
// that name what failed, but for the steps a red is the wanted answer of.

const journal = require("./run-journal.cjs");
const { kept, linesOf } = require("./run-journal-log.cjs");
const groups = require("./run-check-groups-fixture.cjs");
const session = require("./run-check-session-fixture.cjs");
const { CONFIG, opened, repo, run, write } = require("./run-fixture.cjs");
const { callsOf } = require("./run-journal-fixture.cjs");
const { RUN: MUTATE, batchTree, env: batchEnv, fakeTest } = require("./run-mutate-fixture.cjs");
const { CAUGHT_ONE, STRONG_TWO, REVIEW, mutantRepo, record, withMutants } = require("./run-review-mutants-fixture.cjs");
const { tempDir } = require("./test-temp.cjs");
const { writeFile } = require("./test-write.cjs");
const { spawnSync } = require("node:child_process");

const shown = (result) => result.out + result.err;

/** A file beside `dir` that prints `lines` and ends with `code`, as the command that runs it. */
function prints(dir, name, lines, code = 1) {
  const file = path.join(dir, name);
  writeFile(file, `process.stdout.write(${JSON.stringify(`${lines.join("\n")}\n`)});\nprocess.exitCode = ${code};\n`);
  return `node ${file}`;
}

/** What integrate's journal line holds for each of `checks`, `[lines, code]`, run one after the other. */
function integrated(t, checks, extra = "") {
  const f = session.hostTree(t, "");
  const commands = checks.map(([lines, code], at) => prints(f.dir, `check-${at}.cjs`, lines, code));
  session.write(f.tree, ".specs-inferno/config.yaml", session.configOf({ integrate: commands, session: false }) + extra);
  session.commit(f.tree, "the checks");
  const result = session.run(f, ["integrate", "--tree", f.tree]);
  assert.equal(result.code, checks.some(([, code]) => code !== 0) ? 2 : 0, shown(result));
  const [entry] = callsOf(f.cache, "integrate");
  assert.deepEqual(entry.checks.map((check) => check.command), commands);
  return entry.checks;
}

const PASSED = Array.from({ length: 12 }, (_, at) => `ok ${at + 1}`);

test("a red gate check whose failing test stands far above its last lines keeps that test, and the green one before it nothing", () => {
  const fixture = repo();
  const red = prints(fixture.dir, "red.cjs", ["\u001b[31m✖ a card of 25 shows 25 (1.2ms)\u001b[39m", ...PASSED, "ℹ duration_ms 42"], 3);
  const green = prints(fixture.dir, "green.cjs", ["✖ a line a fixture prints"], 0);
  const selected = path.join(fixture.dir, "selected.yaml");
  writeFile(selected, CONFIG.replace("    - echo always", `    - ${green}\n    - ${red}`));
  const { tree } = opened(fixture);
  assert.equal(run(fixture, ["gate", "--tree", tree, "--config", selected]).code, 2);
  const [{ checks }] = callsOf(fixture.cache, "gate");
  assert.deepEqual(checks.map((check) => [check.exit, check.said]), [[0, undefined], [3, ["✖ a card of 25 shows 25 (1.2ms)"]]]);
});

test("the first three lines a runner marks a failed test with are kept, each once, whatever runner it is", (t) => {
  const end = [...PASSED, "Test Files  2 failed (9)", "Duration  1.2s"];
  const cases = [
    // Vitest, a file it could not load included.
    [" FAIL  src/card.test.ts > the store > shows 25", " FAIL  src/broken.test.ts [ src/broken.test.ts ]"],
    // Cargo.
    ["test store::tests::shows_25 ... FAILED"],
    // Node, its spec and its TAP reporter.
    ["  ✖ keeps a balance (1ms)", "✖ the store (2ms)"],
    ["    not ok 1 - keeps a balance", "not ok 3 - the store"],
    // Playwright.
    ["  1) [chromium] › e2e/card.spec.ts:3:1 › shows 25 ────"],
  ];
  const noise = ["✔ not this one (1ms)", "test store::tests::adds ... ok", "ok 2 - fine", "not ok 2 - waits # TODO", "FAIL 3s npm test -> /logs/0.log", "2) a list"];
  const found = integrated(t, cases.map((lines) => [[...noise, ...lines, ...end], 1]));
  assert.deepEqual(found.map((check) => check.said), cases);

  const many = ["one", "two", "three", "four"].map((name) => `✖ ${name} (1ms)`);
  const [once, first] = integrated(t, [
    [["  ✖ one (1ms)", "✖ failing tests:", "", "✖ one (1ms)", ...end], 1],
    [[...many, ...end], 1],
  ]);
  assert.deepEqual(once.said, ["  ✖ one (1ms)"], "Node names each failed test again under a heading at its end");
  assert.deepEqual(first.said, many.slice(0, 3));
});

test("a red without such a line keeps its last three lines that hold text, each cut, and one that printed nothing keeps none", (t) => {
  const found = integrated(t, [
    [["starting", "one", "", "  ", "two\rthree", "x".repeat(900), ""], 75],
    [["only one"], 2],
    [[], 4],
  ]);
  assert.deepEqual(found.map((check) => check.said), [["two", "three", "x".repeat(300)], ["only one"], undefined].map((lines) => lines || undefined));
  assert.equal("said" in found[2], false);
});

test("a line verification.waited matches is no word of what failed, and stands under waited alone", (t) => {
  const wait = (minutes) => `✖ machine busy ${minutes} min`;
  const [marked, last, passed] = integrated(t, [
    [[wait(10), wait(20), "✖ shows 25 (1ms)", "end"], 1],
    [["the build broke", wait(10), wait(20), wait(30)], 1],
    [[wait(10), "✖ a line a fixture prints"], 0],
  ], "  waited: '^✖ machine busy '\n");
  assert.deepEqual([marked.waited, marked.said], [[wait(10), wait(20)], ["✖ shows 25 (1ms)"]]);
  assert.deepEqual([last.waited, last.said], [[wait(10), wait(20), wait(30)], ["the build broke"]]);
  assert.deepEqual([passed.waited, passed.said], [[wait(10)], undefined], "a green one waited and said nothing");
});

test("a check that ran twice into one log keeps what each run said apart", (t) => {
  const f = session.hostTree(t, "");
  const count = path.join(f.dir, "count");
  const command = `echo x >> ${count}; echo "✖ run $(grep -c x ${count})"; echo 'the wrapper refused'; exit 75`;
  session.write(f.tree, ".specs-inferno/config.yaml", session.configOf({ integrate: [command], session: false, refused: session.REFUSED }));
  session.commit(f.tree, "the check");
  assert.equal(session.run(f, ["integrate", "--tree", f.tree]).code, 5);
  const [{ checks }] = callsOf(f.cache, "integrate");
  assert.equal(checks[0].log, checks[1].log);
  assert.deepEqual(checks.map((check) => check.said), [["✖ run 1"], ["✖ run 2"]]);
});

test("a red check of a group, which runs in a process of its own, keeps what it said on the line of the call", (t) => {
  const red = "node ../red.cjs";
  const f = groups.host(t, { integrate: [red, groups.step("two")], groups: { rust: [red], node: [groups.step("two")] }, extra: "  waited: '^busy '\n" });
  prints(f.dir, "red.cjs", ["busy 10 min", "✖ shows 25 (1ms)", ...PASSED]);
  assert.equal(groups.run(f, "integrate").code, 2);
  const [{ checks }] = callsOf(f.cache, "integrate");
  assert.deepEqual(checks.map((check) => [check.command, check.waited, check.said]), [[red, ["busy 10 min"], ["✖ shows 25 (1ms)"]], [groups.step("two"), undefined, undefined]]);
});

test("a session the host's wrapper refused to open keeps the line the wrapper printed", (t) => {
  const f = session.hostTree(t, session.configOf({ integrate: session.REMOTE_CHECKS.slice(0, 1), refused: session.REFUSED }));
  assert.equal(session.run(f, ["integrate", "--tree", f.tree], { act: "open@1=fail,open@2=fail" }).code, 5);
  const [{ checks }] = callsOf(f.cache, "integrate");
  const opens = checks.filter((check) => / open$/.test(check.command));
  assert.equal(opens.length, 2);
  for (const open of opens) assert.equal(open.said.at(-1), "the wrapper refused");
});

test("a log that cannot be read leaves said out, and the step ends as it did", () => {
  const fixture = repo();
  const gone = "find \"$XDG_CACHE_HOME\" -name '*.log' -delete; echo gone; exit 3";
  const selected = path.join(fixture.dir, "selected.yaml");
  writeFile(selected, CONFIG.replace("    - echo always", `    - ${gone}`));
  const { tree } = opened(fixture);
  const result = run(fixture, ["gate", "--tree", tree, "--config", selected]);
  assert.equal(result.code, 2, shown(result));
  assert.match(result.out, /^FAIL \d+s find /m);
  const [{ exit, checks: [check] }] = callsOf(fixture.cache, "gate");
  assert.deepEqual([exit, check.exit, "said" in check, "waited" in check], [2, 3, false, false]);
});

test("a caught mutant keeps no word of its red, in a mutate or a review's record", (t) => {
  const f = batchTree(t, { "src/lib.rs": "pub fn alpha() -> usize { 1 }\n" });
  const file = path.join(f.dir, "batch.json");
  writeFile(file, JSON.stringify([{ criterion: "AC1", file: "src/lib.rs", line: 1, find: "1", replace: "2", test: fakeTest(f, "alpha", "{ 1 }") }]));
  const result = spawnSync(process.execPath, [MUTATE, "mutate", "--tree", f.root, "--batch", file], { cwd: f.root, encoding: "utf8", env: batchEnv(f) });
  assert.equal(result.status, 0, result.stdout + result.stderr);

  const fixture = mutantRepo();
  write(fixture.root, REVIEW, withMutants(CAUGHT_ONE, STRONG_TWO));
  const recorded = record(fixture);
  assert.equal(recorded.code, 0, shown(recorded));

  for (const [cache, step] of [[f.cache, "mutate"], [fixture.cache, "review"]]) {
    const reds = callsOf(cache, step).flatMap((entry) => entry.checks).filter((check) => check.exit !== 0);
    assert.ok(reds.length > 0, `${step} ran a mutant that went red`);
    assert.deepEqual(reds.filter((check) => "said" in check), [], step);
  }
});

test("the same red is kept under every other step, and under mutate, probes and review it is the answer that was asked for", (t) => {
  const fixture = repo();
  const log = path.join(fixture.dir, "check.log");
  const cache = process.env.XDG_CACHE_HOME;
  const cwd = process.cwd();
  process.env.XDG_CACHE_HOME = fixture.cache;
  process.chdir(fixture.root);
  t.after(() => {
    process.chdir(cwd);
    if (cache === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = cache;
  });
  const said = (step) => {
    journal.begin([step]);
    const run = journal.watch("npm test", log);
    fs.appendFileSync(log, "✖ shows 25 (1ms)\n");
    run.done({ code: 1, seconds: 0 });
    journal.end(2);
    return callsOf(fixture.cache, step).at(-1).checks[0].said;
  };
  for (const step of ["gate", "integrate", "verify-item", "ship", "frontier"]) assert.deepEqual(said(step), ["✖ shows 25 (1ms)"], step);
  for (const step of ["mutate", "probes", "review"]) assert.equal(said(step), undefined, step);
  write(fixture.root, ".specs-inferno/config.yaml", "verification:\n  waited: '('\n");
  assert.deepEqual(said("gate"), ["✖ shows 25 (1ms)"], "a config that reads no longer costs the wait lines alone");
});

test("a log of hundreds of MB is read at its start and its end alone, and a line cut at either edge is no line", () => {
  const log = path.join(tempDir("inferno-journal-big-"), "check.log");
  writeFile(log, "of an earlier run\nwrapper waited 10 min\n");
  // Longer than any text a read could hand over whole, and a hole on disk.
  fs.truncateSync(log, 700 * 1024 * 1024);
  fs.appendFileSync(log, "\nwrapper waited 20 min\nwrapper waited 30 min\n✖ shows 25 (1ms)\nend\n");
  const found = kept(log, "of an earlier run\n".length, { wait: /^wrapper waited /, red: true });
  assert.deepEqual(found, { waited: ["wrapper waited 10 min", "wrapper waited 20 min", "wrapper waited 30 min"], said: ["✖ shows 25 (1ms)"] });

  const small = path.join(path.dirname(log), "small.log");
  writeFile(small, "one\ntwo two\n✖ three\nfour\n");
  assert.deepEqual(linesOf(small, 4, 100).filter(Boolean), ["two two", "✖ three", "four"], "all of it while it fits");
  assert.deepEqual(linesOf(small, 0, 8).filter(Boolean), ["one", "four"], "the line each edge cuts is left out");
  assert.deepEqual(linesOf(small, 400, 6).filter(Boolean), [], "a log that was cut back below where the run began");
});

test("a log that is a pipe is not opened, since that waits for a writer that never comes", () => {
  const log = path.join(tempDir("inferno-journal-pipe-"), "check.log");
  assert.equal(spawnSync("mkfifo", [log]).status, 0);
  const script = `console.log(JSON.stringify(require(${JSON.stringify(require.resolve("./run-journal-log.cjs"))}).kept(${JSON.stringify(log)}, 0, { wait: /^busy /, red: true })))`;
  const read = spawnSync(process.execPath, ["-e", script], { encoding: "utf8", timeout: 10_000 });
  assert.deepEqual([read.status, read.stdout], [0, "{}\n"], read.stderr);
});
