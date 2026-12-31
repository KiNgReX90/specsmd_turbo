"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

// The journal says what each run.cjs call did and when each detached job started and ended, in one
// file a day under the cache and outside every branch folder, so it still stands after a ship removed
// the run's own logs. It costs no step anything: a journal that cannot be written changes neither an
// output nor an exit.

const journal = require("./run-journal.cjs");
const lib = require("./run-lib.cjs");
const session = require("./run-check-session-fixture.cjs");
const { CONFIG, git, opened, repo, run, write } = require("./run-fixture.cjs");
const { callsOf, entries, folderOf } = require("./run-journal-fixture.cjs");
const { RUN: MUTATE, batchTree, env: batchEnv, fakeTest } = require("./run-mutate-fixture.cjs");
const mutants = require("./run-mutate-session-fixture.cjs");
const { REVIEW, mutantRepo, record } = require("./run-review-mutants-fixture.cjs");
const { tempDir } = require("./test-temp.cjs");
const { writeFile } = require("./test-write.cjs");

const RUN = path.join(__dirname, "run.cjs");
const shown = (result) => result.out + result.err;

/** Resolve with the journal once `done` holds for it; a job writes its last line just before it exits. */
async function until(cache, done) {
  for (let i = 0; i < 800; i += 1) {
    const found = entries(cache);
    if (done(found)) return found;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return assert.fail(`the journal never held it: ${JSON.stringify(entries(cache))}`);
}

const ended = (job) => (found) => found.some((entry) => entry.event === "ended" && entry.job === job);

test("an unknown step, help and a refused plan-lint each write one line with their exit and refusal, also behind head -1", () => {
  const fixture = repo();
  const head = git(fixture.root, ["rev-parse", "HEAD"]).trim();
  const steps = [[["nosuchstep"], 1, null], [["help"], 0, null], [["plan-lint", "nosuchintent"], 2, "INTENT_NOT_FOUND"]];
  for (const [args, code] of steps) assert.equal(run(fixture, args).code, code, args[0]);
  for (const [args] of steps) {
    const piped = spawnSync("bash", ["-c", '"$0" "$@" 2>&1 | head -1', process.execPath, RUN, ...args],
      { cwd: fixture.root, encoding: "utf8", env: { ...process.env, XDG_CACHE_HOME: fixture.cache } });
    assert.equal(piped.status, 0, "the shell reports the reader's exit");
  }

  const found = entries(fixture.cache);
  assert.deepEqual(found.map((entry) => [entry.step, entry.exit, entry.code]), [...steps, ...steps].map(([args, code, refusal]) => [args[0], code, refusal]));
  for (const entry of found) {
    assert.equal(entry.event, "call");
    assert.match(entry.t, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
    assert.ok(Number.isInteger(entry.ms) && entry.ms >= 0, String(entry.ms));
    assert.deepEqual([entry.tree, entry.branch, entry.head, entry.job, entry.checks], [fs.realpathSync(fixture.root), "main", head, null, []]);
  }
  assert.deepEqual(found[2].argv, ["nosuchintent"]);
  assert.match(found[2].err, /^intent not found in the live ledger: nosuchintent/);
});

test("a line cuts a long argument and refusal, counts the paths of --changed-paths, and the file is the user's alone", () => {
  const fixture = repo();
  const paths = JSON.stringify(Array.from({ length: 60 }, (_, at) => `src/some/long/folder/file-${at}.ts`));
  assert.equal(run(fixture, ["accept-dispatch", "x".repeat(900), "--changed-paths", paths]).code, 2);
  const [entry] = entries(fixture.cache);
  assert.deepEqual(entry.argv, ["x".repeat(200), "--changed-paths", "60 path(s)"]);
  assert.ok(entry.err.length > 0 && entry.err.length <= 300, String(entry.err.length));
  const dir = folderOf(fixture.cache);
  const [file] = fs.readdirSync(dir);
  assert.match(file, /^\d{4}-\d\d-\d\d\.jsonl$/);
  assert.equal(fs.statSync(path.join(dir, file)).mode & 0o777, 0o600);
});

test("a refused call keeps the call its refusal names to run next", () => {
  const fixture = repo();
  const { tree } = opened(fixture);
  assert.equal(run(fixture, ["gate", "--wait", "--tree", tree]).code, 2);
  const [entry] = callsOf(fixture.cache, "gate");
  assert.equal(entry.code, "NO_GATE_JOB");
  assert.equal(entry.next, `run.cjs gate --detach --tree ${tree}`);
  assert.deepEqual([entry.tree, entry.branch], [fs.realpathSync(tree), git(tree, ["rev-parse", "--abbrev-ref", "HEAD"]).trim()]);
});

test("a crash is journalled with its exit and message, and still ends as a crash", () => {
  const fixture = repo();
  const state = path.join(fixture.root, ".specs-inferno/state.yaml");
  fs.rmSync(state);
  fs.mkdirSync(state);
  const result = run(fixture, ["select"]);
  assert.equal(result.code, 1, shown(result));
  assert.match(result.err, /EISDIR[\s\S]*at /);
  const [entry] = callsOf(fixture.cache, "select");
  assert.deepEqual([entry.exit, entry.code], [1, "EISDIR"]);
  assert.match(entry.err, /EISDIR/);
});

const WAITED = "  waited: '^wrapper waited '\n";

test("a gate's line holds each check with its start, end, seconds, exit, log and at most three wait lines", () => {
  const noisy = "for i in 1 2 3 4; do echo \"wrapper waited $i s\"; done; echo done; sleep 1.2";
  const fixture = repo();
  const { tree } = opened(fixture);
  // The config the call names is the one whose waits are read, not the project's own.
  const selected = path.join(fixture.dir, "selected.yaml");
  writeFile(selected, CONFIG.replace("    - echo always", `    - ${noisy}\n    - exit 3`).replace("worktree:", `${WAITED}worktree:`));
  assert.equal(run(fixture, ["gate", "--tree", tree, "--config", selected]).code, 2);
  const [entry] = callsOf(fixture.cache, "gate");
  assert.equal(entry.exit, 2);
  assert.deepEqual(entry.checks.map((check) => [check.command, check.exit]), [[noisy, 0], ["exit 3", 3]]);
  const [first, second] = entry.checks;
  assert.deepEqual(first.waited, ["wrapper waited 1 s", "wrapper waited 3 s", "wrapper waited 4 s"]);
  assert.equal(second.waited, undefined);
  assert.ok(fs.existsSync(first.log), first.log);
  assert.equal(first.seconds, Math.round((Date.parse(first.end) - Date.parse(first.start)) / 1000));
  assert.ok(first.seconds >= 1 && Date.parse(entry.t) <= Date.parse(first.start) && first.end <= second.start, JSON.stringify(entry));
  assert.ok(entry.ms >= Date.parse(second.end) - Date.parse(first.start), JSON.stringify(entry));
});

test("a long wait keeps its first line and its last two, so the line says how long it lasted", () => {
  const waits = "for i in 10 20 30 40 50; do echo \"wrapper waited $i min\"; done; echo done";
  const fixture = repo({ config: CONFIG.replace("    - echo always", `    - ${waits}`).replace("worktree:", `${WAITED}worktree:`) });
  const { tree } = opened(fixture);
  assert.equal(run(fixture, ["gate", "--tree", tree]).code, 0);
  const [{ checks: [check] }] = callsOf(fixture.cache, "gate");
  assert.deepEqual(check.waited, ["wrapper waited 10 min", "wrapper waited 40 min", "wrapper waited 50 min"]);
});

test("a check a host session ran is named as the config names it, and the waits are those of its own run", (t) => {
  const f = session.hostTree(t, session.configOf({ integrate: session.REMOTE_CHECKS.slice(0, 2) }) + "  waited: '^echo |^one$|^two$'\n");
  assert.equal(session.run(f, ["integrate", "--tree", f.tree]).code, 0);
  const [entry] = callsOf(f.cache, "integrate");
  const named = entry.checks.map((check) => check.command);
  assert.deepEqual(named.filter((command) => /direct/.test(command)), session.REMOTE_CHECKS.slice(0, 2));
  assert.ok(named.includes("node remote.cjs open") && named.includes("node remote.cjs close"), named.join("\n"));
  assert.deepEqual(entry.checks.filter((check) => /direct/.test(check.command)).map((check) => check.waited), [["one"], ["two"]]);
});

test("a check that ran twice into one log keeps the wait lines of each run apart", (t) => {
  const command = "echo wrapper waited 5 s; echo 'the wrapper refused'; exit 75";
  const f = session.hostTree(t, session.configOf({ integrate: [command], session: false, refused: session.REFUSED }) + WAITED);
  assert.equal(session.run(f, ["integrate", "--tree", f.tree]).code, 5);
  const [entry] = callsOf(f.cache, "integrate");
  assert.equal(entry.exit, 5);
  assert.equal(entry.checks[0].log, entry.checks[1].log);
  assert.deepEqual(entry.checks.map((check) => [check.command, check.exit, check.waited]), Array(2).fill([command, 75, ["wrapper waited 5 s"]]));
});

test("a mutant's test a host session ran is named as the reviewer wrote it", (t) => {
  const f = mutants.sessionTree(t);
  const command = mutants.wrapped(mutants.checks("alpha = 1"));
  const config = mutants.outsideConfig(f, `mutate:\n${mutants.sessionBlock()}`);
  const batch = mutants.sessionBatch(f, [{ criterion: "AC1", file: "src/m.txt", line: 1, find: "alpha = 1", replace: "alpha = 9", test: command }], { config });
  assert.equal(batch.code, 0, shown(batch));
  const [entry] = callsOf(f.cache, "mutate");
  assert.ok(entry.checks.some((check) => check.command === command), JSON.stringify(entry.checks.map((check) => check.command)));
});

test("a batch mutate, whose answer is a promise, writes its one line with the runs it made", (t) => {
  const f = batchTree(t, { "src/lib.rs": "pub fn alpha() -> usize { 1 }\n" });
  const file = path.join(f.dir, "batch.json");
  writeFile(file, JSON.stringify([{ criterion: "AC1", file: "src/lib.rs", line: 1, find: "1", replace: "2", test: fakeTest(f, "alpha", "{ 1 }") }]));
  const result = spawnSync(process.execPath, [MUTATE, "mutate", "--tree", f.root, "--batch", file], { cwd: f.root, encoding: "utf8", env: batchEnv(f) });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const [entry, ...more] = entries(f.cache);
  assert.deepEqual([entry.step, entry.exit, more.length], ["mutate", 0, 0]);
  assert.ok(entry.checks.length >= 2, JSON.stringify(entry.checks));
});

test("a detached gate writes when it started and ended with its exit, and both stand once the branch folder is gone", async () => {
  for (const [last, code] of [["echo ok", 0], ["exit 3", 2]]) {
    // The gate's own command calls the runner: that call is no job.
    const config = CONFIG.replace("    - echo always", `    - node ${RUN} help > /dev/null\n    - ${last}`);
    const fixture = repo({ config });
    const { tree, branch } = opened(fixture);
    const started = JSON.parse(run(fixture, ["gate", "--detach", "--tree", tree, "--json"]).out);
    await until(fixture.cache, ended("gate"));
    fs.rmSync(path.join(fixture.cache, "specsmd-inferno/app", branch), { recursive: true });

    const found = entries(fixture.cache);
    const events = found.filter((entry) => entry.event !== "call");
    const place = { job: "gate", pid: started.pid, tree: fs.realpathSync(tree), branch, head: started.head };
    const [start, end] = events;
    assert.equal(events.length, 2, JSON.stringify(events));
    assert.deepEqual(start, { event: "started", t: start.t, ...place });
    assert.deepEqual(end, { event: "ended", t: end.t, ...place, exit: code, ms: end.ms, result: started.result });
    assert.ok(Date.parse(end.t) >= Date.parse(start.t) && end.ms >= 0, JSON.stringify(events));
    const gates = found.filter((entry) => entry.event === "call" && entry.step === "gate");
    assert.deepEqual(gates.map((entry) => [entry.job, entry.exit]).sort(), [[null, 0], ["gate", code]].sort());
    assert.equal(gates.find((entry) => entry.job === null).next, `node ${RUN} gate --wait --tree ${tree}`);
    assert.deepEqual(found.filter((entry) => entry.step === "help").map((entry) => entry.job), [null]);
  }
});

test("each lane a detached gate starts writes its own two lines, with the lane's exit", async () => {
  const lane = "  smoke:\n    command: exit 10\n    scope: [\"src/**\"]\n";
  const fixture = repo({ config: CONFIG.replace("worktree:", `${lane}worktree:`) });
  const { tree } = opened(fixture);
  write(tree, "src/a.ts", "export const a = 9;\n");
  git(tree, ["commit", "-qam", "the work"]);
  const started = run(fixture, ["gate", "--detach", "--tree", tree]);
  assert.equal(started.code, 0, shown(started));
  const found = await until(fixture.cache, (all) => ended("gate")(all) && ended("lane-smoke")(all));
  const events = found.filter((entry) => entry.job === "lane-smoke" && entry.event !== "call");
  assert.deepEqual(events.map((entry) => entry.event), ["started", "ended"]);
  assert.equal(events[1].exit, 2);
  assert.match(events[1].result, /lane-smoke-job\.result\.json$/);
});

test("a record's job ends in the journal with the exit and the refusal the record itself would have given", async () => {
  const fixture = mutantRepo();
  write(fixture.root, REVIEW, "verdict: nonsense\n");
  const foreground = record(fixture);
  assert.equal(foreground.code, 2, shown(foreground));
  const code = /ERROR \[(\w+)\]/.exec(foreground.err)[1];
  const started = record(fixture, ["--detach"]);
  assert.equal(started.code, 0, shown(started));
  const found = await until(fixture.cache, ended("review-item-a-one"));
  const events = found.filter((entry) => entry.job === "review-item-a-one");
  assert.deepEqual(events.map((entry) => entry.event), ["started", "call", "ended"]);
  assert.deepEqual([events[1].exit, events[1].code, events[2].exit], [2, code, 2]);
  assert.ok(events[1].err.length > 0);

  // A refusal of the ledger's writer names no exit of its own: the runner ends on 2 for it.
  fs.rmSync(path.join(fixture.root, REVIEW));
  const dispatched = run(fixture, ["review", "--item", "a-one", "--tree", fixture.root]);
  assert.equal(dispatched.code, 3, shown(dispatched));
  const next = callsOf(fixture.cache, "review").pop().next;
  assert.match(next, /^run\.cjs review --item a-one --reviewer <agent-id> .*--detach /, "its then line, not the last line that names a call");
  write(fixture.root, REVIEW, "item: a-one\nverdict: clean\nfiles: [src/a.ts]\n");
  fs.rmSync(path.join(fixture.root, ".specs-inferno/state.yaml"));
  assert.equal(record(fixture, ["--detach"]).code, 0);
  const missing = await until(fixture.cache, (all) => all.filter((entry) => entry.event === "ended").length === 2);
  assert.deepEqual(missing.slice(-2).map((entry) => [entry.event, entry.exit]), [["call", 2], ["ended", 2]]);
  assert.equal(missing.at(-2).code, "STATE_MISSING");
});

test("a journal that cannot be written, or is turned off, changes no step's output or exit, and off writes nothing", () => {
  const steps = [["nosuchstep"], ["select"], ["plan-lint", "nosuchintent"]];
  const answers = (fixture, env) => steps.map((args) => run(fixture, args, { env }));
  const plain = repo();
  const wanted = answers(plain, {});
  assert.equal(entries(plain.cache).length, steps.length);

  const blocked = repo();
  // A file where the folder goes: no user, root included, can write a day file under it.
  fs.mkdirSync(path.dirname(folderOf(blocked.cache)), { recursive: true });
  writeFile(folderOf(blocked.cache), "");
  assert.deepEqual(answers(blocked, {}), wanted.map((answer) => ({ ...answer, err: answer.err.replaceAll(plain.dir, blocked.dir) })));

  const off = repo();
  assert.deepEqual(answers(off, { SPECSMD_INFERNO_JOURNAL: "off" }), wanted);
  assert.equal(fs.existsSync(folderOf(off.cache)), false);

  // A step that runs checks runs them the same with nothing to keep them in.
  const { tree } = opened(plain);
  const before = entries(plain.cache).length;
  const gate = run(plain, ["gate", "--tree", tree], { env: { SPECSMD_INFERNO_JOURNAL: "off" } });
  assert.equal(gate.code, 0, shown(gate));
  assert.equal(entries(plain.cache).length, before);
});

test("a call outside a repository prints what it prints and writes no line, and a tree that is none is journalled where the call was made", () => {
  const outside = tempDir("inferno-journal-outside-");
  const cache = path.join(outside, "cache");
  const env = { ...process.env, XDG_CACHE_HOME: cache, GIT_CEILING_DIRECTORIES: path.dirname(outside) };
  const help = spawnSync(process.execPath, [RUN, "help"], { cwd: outside, encoding: "utf8", env });
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /^INFERNO orchestrator runner/);
  assert.equal(help.stderr, "");
  assert.equal(fs.existsSync(cache), false);

  const fixture = repo();
  const gone = path.join(fixture.dir, "gone");
  const green = spawnSync(process.execPath, [RUN, "green", "--tree", gone],
    { cwd: fixture.root, encoding: "utf8", env: { ...process.env, XDG_CACHE_HOME: fixture.cache } });
  assert.notEqual(green.status, 0, green.stdout);
  const [entry] = entries(fixture.cache);
  assert.deepEqual([entry.tree, entry.argv], [fs.realpathSync(fixture.root), ["--tree", gone]]);
});

test("a day file that reached 8 MB takes one capped line and no more, and the next day starts a file of its own", () => {
  const dir = path.join(tempDir("inferno-journal-cap-"), "journal");
  const now = Date.parse("2026-03-15T23:59:00.000Z");
  const file = path.join(dir, "2026-03-15.jsonl");
  fs.mkdirSync(dir);
  writeFile(file, "");
  fs.truncateSync(file, journal.CAP_BYTES - 10);
  assert.equal(journal.CAP_BYTES, 8 * 1024 * 1024);
  journal.append(dir, { event: "call", step: "crosses" }, now);
  const size = fs.statSync(file).size;
  for (const step of ["a", "b"]) journal.append(dir, { event: "call", step }, now);
  assert.equal(fs.statSync(file).size, size, "nothing is written past the cap");
  const tail = fs.readFileSync(file).subarray(journal.CAP_BYTES - 10).toString("utf8");
  assert.equal(tail, `{"event":"call","step":"crosses"}\n{"event":"capped","t":"2026-03-15T23:59:00.000Z"}\n`);
  journal.append(dir, { event: "call", step: "c" }, now + 120000);
  assert.equal(fs.readFileSync(path.join(dir, "2026-03-16.jsonl"), "utf8"), `{"event":"call","step":"c"}\n`);
});

test("the first write of a day drops the day files older than 14 days and nothing else", () => {
  const dir = path.join(tempDir("inferno-journal-old-"), "journal");
  fs.mkdirSync(dir);
  const kept = ["2026-03-01.jsonl", "2026-03-14.jsonl", "notes.txt", "2026-02-01.txt"];
  const old = ["2026-02-28.jsonl", "2025-12-31.jsonl"];
  for (const name of [...kept, ...old]) writeFile(path.join(dir, name), "{}\n");
  const now = Date.parse("2026-03-15T08:00:00.000Z");
  journal.append(dir, { event: "call" }, now);
  assert.deepEqual(fs.readdirSync(dir).sort(), [...kept, "2026-03-15.jsonl"].sort());
  writeFile(path.join(dir, old[0]), "{}\n");
  journal.append(dir, { event: "call" }, now + 1000);
  assert.ok(fs.existsSync(path.join(dir, old[0])), "only the first write of a day looks for old files");
});

test("verification.waited is a regex no empty line matches, refused as BAD_CONFIG otherwise, and a --config file inherits it", () => {
  const config = (value) => CONFIG.replace("worktree:", `${value === null ? "" : `  waited: ${value}\n`}worktree:`);
  const fixture = repo({ config: config("'^wrapper: waited '") });
  const other = path.join(fixture.dir, "other.yaml");
  const read = (value) => {
    writeFile(other, config(value));
    return lib.readConfig(fixture.root, other).verification.waited;
  };
  assert.equal(read(null), "^wrapper: waited ");
  assert.equal(read("'^mine '"), "^mine ");
  for (const [value, why] of [["''", "a non-empty regex"], ["[a]", "a non-empty regex"], ["'('", "a regex \\("], ["'x*'", "a regex that an empty line does not match"]]) {
    writeFile(other, config(value));
    const result = run(fixture, ["gate", "--config", other]);
    assert.equal(result.code, 2, value + shown(result));
    assert.match(result.err, new RegExp(`^ERROR \\[BAD_CONFIG\\] verification\\.waited in ${other} must be ${why}`), value);
  }
});

test("the waited line the config example documents reads as the key this runner takes", () => {
  const example = fs.readFileSync(path.join(__dirname, "../../../config.example.yaml"), "utf8");
  const line = /^ {2}# (waited: '[^']+')/m.exec(example.slice(0, example.indexOf("\ndoubles:")));
  assert.ok(line, "the waited line sits in the verification block");
  const fixture = repo({ config: CONFIG.replace("worktree:", `  ${line[1]}\nworktree:`) });
  assert.match(lib.readConfig(fixture.root).verification.waited, /^\^/);
});
