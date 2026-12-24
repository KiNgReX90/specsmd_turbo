const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

// A session may run on a machine where heavy work must not run. The host then names the checks that
// go to its test machine, with `exit: true` under `mutate.checks`. Such a check runs through
// `mutate.run`, or in the session it reaches, and its own exit stays its verdict. The check's shell
// prints that exit behind a word made for the run, so an exit of the wrapper alone is no verdict.

const { inPlace } = require("./run-check-exit.cjs");
const { hostWrapper } = require("./run-check-exit-fixture.cjs");
const { runEntries } = require("./run-mutant-runs.cjs");
const { batch } = require("./run-mutate-batch.cjs");
const { git } = require("./run-mutate-fixture.cjs");
const { calls, outsideConfig, readIn, sessionBatch, sessionBlock, sessionEnv, sessionTree } = require("./run-mutate-session-fixture.cjs");
const { verdictOf } = require("./run-mutate-verdict.cjs");
const { writeFile } = require("./test-write.cjs");

// It prints no line end before the marker, and ends in a comment that must not swallow what follows.
const GREP = "printf counted; test $(git grep -n FORBIDDEN -- src | wc -l) -eq 0 # none is left";
const ADDS = { criterion: "AC1", file: "src/m.txt", line: 2, find: "beta = 2", replace: "FORBIDDEN = 2", test: GREP, check: true };
const HARMLESS = { criterion: "AC2", file: "src/m.txt", line: 1, find: "alpha = 1", replace: "alpha = 7", test: GREP, check: true };
const LINES = "alpha = 1\nbeta = 2\ngamma = 3\n";

/** A session tree with the host's wrapper beside it, and `ran`, the calls it logged. */
function hostTree(t, files = {}) {
  const f = sessionTree(t, files);
  return { ...f, ...hostWrapper(f.dir) };
}

const NAMED = "  checks:\n    - match: 'git grep'\n      exit: true\n";
const hostConfig = (f, extra = "") => `mutate:\n  run: "sh ${f.wrap} {tree} {test}"\n${NAMED}${extra}`;
const REFUSES = "verification:\n  refused: '^wrapper: REFUSED '\n  refused_exit: 75\n";
const run = (f, entries, { env = {}, config = hostConfig(f) } = {}) =>
  sessionBatch(f, entries, { config: outsideConfig(f, config), json: true, env: { WRAP_LOG: f.log, ...env } });
const shown = (result) => result.out + result.err;
const rows = (result) => result.payload.entries.map((row) => [row.caught, row.why]);
/** The command of each run the runner journalled for a tree with its cache at `f.cache`. */
function journalled(f) {
  const files = fs.readdirSync(f.cache, { recursive: true }).filter((name) => /journal\/[^/]+\.jsonl$/.test(name));
  return files.flatMap((name) => fs.readFileSync(path.join(f.cache, name), "utf8").split("\n").filter(Boolean))
    .flatMap((line) => JSON.parse(line).checks || []).map((check) => check.command);
}

test("a check the host names with exit: true runs through mutate.run, and its own exit is its verdict whatever the wrapper ends with", (t) => {
  for (const ends of ["", "0", "9"]) {
    const f = hostTree(t);
    const result = run(f, [ADDS, HARMLESS], { env: ends ? { WRAP_ENDS: ends } : {} });
    assert.equal(result.code, 0, shown(result));
    assert.deepEqual(rows(result), [[true, undefined], [false, undefined]], `a wrapper that ends with ${ends || "the check's exit"}`);
    assert.equal(f.ran().length, 3, "one run on the tree as it is, then one per mutant");
    const commands = journalled(f);
    assert.equal(commands.length, 3);
    for (const command of commands) assert.match(command, /wrap\.sh .* 'printf counted; test /, "the journal names the check, never the lines around it");
    assert.equal(readIn(f, "src/m.txt"), LINES);
  }
});

test("a named check that is red on the tree as it is reads no verdict, and its mutant never runs", (t) => {
  const f = hostTree(t, { "src/m.txt": "alpha = 1\nbeta = 2\nFORBIDDEN = 3\n" });
  const result = run(f, [ADDS], { env: { WRAP_ENDS: "0" } });
  assert.equal(result.payload.entries[0].caught, null, shown(result));
  assert.match(result.payload.entries[0].why, /^the check is red on the tree as it is \(exit 1 -> /);
  assert.equal(result.payload.entries[0].unrun, undefined, "it ran, so the reviewer answers it");
  assert.equal(f.ran().length, 1);
});

test("a wrapper that ends before the check ran gives no verdict, on the tree as it is or on the mutant, and the entry reads unrun", (t) => {
  for (const code of ["2", "255", "0"]) {
    const f = hostTree(t);
    const first = run(f, [ADDS], { env: { WRAP_FAILS: code } });
    assert.equal(first.payload.entries[0].caught, null, shown(first));
    assert.match(first.payload.entries[0].why, new RegExp(`^the host's wrapper ended before the command did \\(exit ${code} -> .*unmutated-1\\.log\\)$`));
    assert.equal(first.payload.entries[0].unrun, true);
    assert.equal(f.ran().length, 1, "its mutant never ran");

    const later = hostTree(t);
    const second = run(later, [ADDS], { env: { WRAP_FAILS: code, WRAP_FROM: "2" } });
    assert.equal(second.payload.entries[0].caught, null, shown(second));
    assert.match(second.payload.entries[0].why, new RegExp(`^the host's wrapper ended before the command did \\(exit ${code} -> .*own-1\\.log\\)$`));
    assert.equal(second.payload.entries[0].unrun, true);
    assert.equal(readIn(later, "src/m.txt"), LINES);
  }
});

test("a wrapper that refused or lost the run on the tree as it is, or a kill there, is asked again for the next entry, and its answer holds for all", (t) => {
  for (const env of [{ WRAP_FAILS: "75", WRAP_SAYS: "wrapper: REFUSED no machine is free" }, { WRAP_FAILS: "255" }, { WRAP_FAILS: "137" }]) {
    const f = hostTree(t);
    const entries = [ADDS, HARMLESS, { ...HARMLESS, criterion: "AC3", test: "git grep -n ABSENT -- src" }];
    const result = run(f, entries, { env: { ...env, WRAP_UNTIL: "1" }, config: hostConfig(f, REFUSES) });
    assert.deepEqual(rows(result).slice(0, 2), [[true, undefined], [false, undefined]], `${env.WRAP_FAILS}: ${shown(result)}`);
    assert.match(result.payload.entries[2].why, /^the check is red on the tree as it is .*unmutated-3\.log\)/, "each run there has a log of its own");
    assert.equal(f.ran().length, 5, "the lost run, the run asked again, the other check's, then one per mutant");
  }
  const red = hostTree(t, { "src/m.txt": "alpha = 1\nbeta = 2\nFORBIDDEN = 3\n" });
  run(red, [ADDS, HARMLESS]);
  assert.equal(red.ran().length, 1, "a red there is an answer, and nobody asks again");
});

test("a package script named test stays refused as a check, also where an entry names it with exit: true", (t) => {
  const f = hostTree(t);
  const config = `mutate:\n  run: "sh ${f.wrap} {tree} {test}"\n  checks:\n    - match: '^npm '\n      exit: true\n`;
  const result = run(f, [{ ...ADDS, test: "npm run test:wire" }, { ...HARMLESS, test: "npm run test:wire && npx vitest run a.test.ts" }], { config });
  const [script, runner] = result.payload.entries;
  assert.deepEqual([script.caught, runner.caught], [null, null], shown(result));
  assert.match(script.why, /^a package script named test may start a test runner, .*write the bare command it runs in its place/);
  assert.match(runner.why, /^this test starts a test runner/);
  assert.deepEqual(f.ran(), [], "neither ran anywhere");
});

test("a wrapper that refuses a named check gives no verdict and names its line, and one a kill ended reads killed", (t) => {
  const refusing = { WRAP_FAILS: "75", WRAP_SAYS: "wrapper: REFUSED no machine is free" };
  for (const from of ["1", "2"]) {
    const f = hostTree(t);
    const result = run(f, [ADDS], { env: { ...refusing, WRAP_FROM: from }, config: hostConfig(f, REFUSES) });
    assert.equal(result.payload.entries[0].caught, null, shown(result));
    assert.equal(result.payload.entries[0].why, "refused by the host's wrapper (exit 75): wrapper: REFUSED no machine is free");
    assert.equal(result.payload.entries[0].unrun, true);
  }
  const killed = run(hostTree(t), [ADDS], { env: { WRAP_FAILS: "137", WRAP_FROM: "2" } });
  assert.deepEqual(rows(killed), [[null, "killed (exit 137)"]]);
  assert.equal(killed.payload.entries[0].unrun, undefined);
  const before = run(hostTree(t), [ADDS], { env: { WRAP_FAILS: "137" } });
  assert.match(before.payload.entries[0].why, /^the unmutated run of the check was killed \(exit 137 -> /);
});

test("the red of a check whose wrapper took it back with a refusal is no catch", (t) => {
  const f = hostTree(t);
  writeFile(f.wrap, `#!/bin/sh\necho call >> "$WRAP_LOG"\ncd "$1" && bash -c "$2" && exit 0\necho 'wrapper: REFUSED the lock ended under the run'\nexit 75\n`, { mode: 0o755 });
  const result = run(f, [ADDS], { config: hostConfig(f, REFUSES) });
  assert.equal(result.payload.entries[0].caught, null, shown(result));
  assert.match(result.payload.entries[0].why, /^refused by the host's wrapper \(exit 75\)/);
});

test("a check no entry names with exit: true, and one written behind the wrapper by hand, are placed as before", (t) => {
  const f = hostTree(t);
  const other = { ...ADDS, test: "! grep -q FORBIDDEN src/m.txt" };
  // An entry with a finding line reaches the first one, and that names no check that goes by its exit.
  const config = hostConfig(f, "    - match: 'grep -q'\n      finding: '^FOUND '\n");
  const result = run(f, [other, { ...HARMLESS, test: `sh ${f.wrap} . '${GREP}'` }], { config });
  assert.equal(result.code, 0, shown(result));
  assert.equal(result.payload.entries[0].caught, true);
  assert.match(result.payload.entries[1].why, /^a check runs as written in the tree, never through the host's wrapper/);
  assert.deepEqual(f.ran(), [], "neither reached the wrapper");
});

test("an entry a named check matches that does not say check: true is still read by a test runner's summary, never by its exit", (t) => {
  const f = hostTree(t);
  const result = run(f, [{ ...ADDS, check: undefined }]);
  assert.equal(result.code, 0, shown(result));
  assert.equal(result.payload.entries[0].caught, null, "red with no summary proves nothing for a test");
  assert.equal(f.ran().length, 2, "one on the tree as it is, before its first mutant as any test has, then its mutant");
});

test("a named check whose placed command the session reaches runs there, on the tree as it is and on its mutant", (t) => {
  const f = sessionTree(t);
  // The session's copy holds no repository, so this check reads the file.
  const reads = { ...ADDS, test: "! grep -q FORBIDDEN src/m.txt" };
  const config = `mutate:\n  run: "node remote.cjs direct {tree} {test}"\n  checks:\n    - match: 'FORBIDDEN'\n      exit: true\n${sessionBlock({ match: "^node remote\\.cjs direct \\S+ " })}`;
  const result = sessionBatch(f, [reads, { ...HARMLESS, test: reads.test }], { config: outsideConfig(f, config), json: true });
  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(result.payload.entries.map((row) => [row.form, row.caught]), [["session", true], ["session", false]]);
  assert.deepEqual(["open", "run", "close", "direct"].map((mode) => calls(f, mode, null).length), [1, 3, 1, 0], "one session holds all three runs");
  assert.deepEqual(calls(f, "run", true).map((call) => call.held["src/m.txt"]), [LINES], "and the first is on the tree as it is");
  assert.equal(journalled(f).filter((command) => command.startsWith("node remote.cjs direct ")).length, 3, "the journal names each run by the check as the host places it");
  assert.deepEqual(journalled(f).filter((command) => command.includes("inferno-check")), []);

  const unsent = sessionBatch(f, [reads], { config: outsideConfig(f, config), json: true, act: `send@${calls(f, "send").length + 1}=fail` });
  assert.equal(unsent.payload.entries[0].caught, null, shown(unsent));
  assert.match(unsent.payload.entries[0].why, /^the send of src\/m\.txt into the session failed \(exit 3 -> /);
  assert.equal(unsent.payload.entries[0].unrun, true, "the check never ran on the mutant");

  const lost = sessionBatch(f, [reads], { config: outsideConfig(f, config), json: true, act: `open@${calls(f, "open").length + 1}=fail` });
  assert.equal(lost.payload.entries[0].caught, null, shown(lost));
  assert.match(lost.payload.entries[0].why, /^the session did not open \(exit 3 -> /);
  assert.equal(lost.payload.entries[0].unrun, true);

  const stopped = sessionBatch(f, [reads], { config: outsideConfig(f, config), json: true, act: `open@${calls(f, "open").length + 1}=exit143` });
  assert.equal(stopped.code, 2, shown(stopped));
  assert.match(stopped.payload.stopped, /^the session's open ended on SIGTERM/);
  assert.equal(git(f.tree, "status", "--porcelain"), "");
});

test("a named check that is red on the tree as it is opens its session and runs no mutant in it", (t) => {
  const f = sessionTree(t, { "src/m.txt": "alpha = 1\nbeta = 2\nFORBIDDEN = 3\n" });
  const config = `mutate:\n  run: "node remote.cjs direct {tree} {test}"\n  checks:\n    - match: 'FORBIDDEN'\n      exit: true\n${sessionBlock({ match: "^node remote\\.cjs direct \\S+ " })}`;
  const result = sessionBatch(f, [{ ...ADDS, test: "! grep -q FORBIDDEN src/m.txt" }], { config: outsideConfig(f, config), json: true });
  assert.match(result.payload.entries[0].why, /^the check is red on the tree as it is \(exit 1 -> /, shown(result));
  assert.equal(calls(f, "run", null).length, 1);
  assert.deepEqual(calls(f, "send"), [], "the mutant never reached the session");
});

test("a Rust mutant on a named check takes a build of its own, and its row says the host places the check", (t) => {
  const f = hostTree(t, { "src/lib.rs": "pub fn beta() -> usize { 2 }\n" });
  const result = run(f, [{ criterion: "AC1", file: "src/lib.rs", line: 1, find: "2", replace: "FORBIDDEN", test: GREP, check: true }]);
  assert.deepEqual(result.payload.entries.map((row) => [row.form, row.own, row.caught]), [["classic", "a check runs as written, where the host places it", true]], shown(result));
});

test("a named entry gives a test that is no check no verdict of its own, and never hides one with a finding line", () => {
  const named = { match: /^npm run check:wire/, finding: null, exit: true };
  const lists = { match: /check:wire/, finding: /^WIRE MISMATCH/m };
  const red = { code: 1, signal: null, log: "" };
  assert.match(verdictOf(red, "WIRE MISMATCH: x\n", null, { test: "npm run check:wire", checks: [named] }).why, /says check: true/);
  assert.deepEqual(verdictOf(red, "WIRE MISMATCH: x\n", null, { test: "npm run check:wire", checks: [named, lists] }), { caught: true });
});

// A check that no entry names runs on the session's machine. Past the limit the batch names it once,
// and a record prints that line. The limit is set low here, so no test waits a minute.
test("a check in place that ran past the limit is named once, in the batch and in the record, and one under it is not", async (t) => {
  const f = hostTree(t);
  const saved = { ...process.env };
  const limit = inPlace.seconds;
  t.after(() => {
    inPlace.seconds = limit;
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
  });
  Object.assign(process.env, sessionEnv(f, { WRAP_LOG: f.log }));
  const slow = "sleep 2; ! grep -q FORBIDDEN src/m.txt";
  const entries = [{ ...ADDS, test: slow }, { ...HARMLESS, test: "! grep -q FORBIDDEN src/m.txt" }, { ...HARMLESS, criterion: "AC3", test: `sleep 2; ${GREP}` }];
  const said = (notes, tail) => {
    assert.equal(notes.length, 1, notes.join("\n"));
    assert.match(notes[0], tail);
    assert.ok(notes[0].startsWith(`${slow} ran `), notes[0]);
  };
  inPlace.seconds = 1;
  const file = path.join(f.dir, "batch.json");
  writeFile(file, JSON.stringify(entries));
  const { payload } = await batch({ tree: f.tree, batch: file, config: outsideConfig(f, hostConfig(f)) });
  assert.deepEqual(payload.entries.map((row) => row.caught), [true, false, false]);
  said(payload.notes, / ran \d+ s on this machine: name it under mutate\.checks with exit: true$/);
  const record = await runEntries(f.tree, [{ ...entries[0], line: "2", check: true }], { rel: ".specs-inferno/review.yaml" });
  said(record.warned, / ran \d+ s on this machine: name it under mutate\.checks with exit: true, beside mutate\.run$/);
  inPlace.seconds = limit;
  assert.equal(limit, 60);
  const quiet = await batch({ tree: f.tree, batch: file, config: outsideConfig(f, hostConfig(f)) });
  assert.equal(quiet.payload.notes, undefined);
});

test("a check that ran past the limit here is named also when the kernel ended a process under it, and then reads killed, on a host whose wrapper carries every test", async (t) => {
  const f = hostTree(t);
  const saved = { ...process.env };
  const [limit, readFile] = [inPlace.seconds, fs.readFileSync];
  t.after(() => {
    inPlace.seconds = limit;
    fs.readFileSync = readFile;
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
  });
  Object.assign(process.env, sessionEnv(f, { WRAP_LOG: f.log }));
  let kills = 0;
  fs.readFileSync = (file, ...rest) => (file === "/proc/vmstat" ? `oom_kill ${kills += 1}\n` : readFile(file, ...rest));
  inPlace.seconds = -1;
  const file = path.join(f.dir, "batch.json");
  const here = "! grep -q FORBIDDEN src/m.txt";
  writeFile(file, JSON.stringify([{ ...ADDS, test: here }]));
  const { payload } = await batch({ tree: f.tree, batch: file, config: outsideConfig(f, hostConfig(f)) });
  assert.match(payload.entries[0].why, /^killed \(the kernel ended 1 process of this machine /);
  assert.equal(payload.notes.length, 1);
  assert.ok(payload.notes[0].startsWith(`${here} ran `), payload.notes[0]);
});
