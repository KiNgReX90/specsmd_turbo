const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

// A host whose tests run through a wrapper that first syncs the tree to another machine and
// waits there for a slot paid that sync and that wait once per mutant. With `mutate.session`
// the mutants whose test goes through the wrapper share one session of it per batch: one open, then
// per mutant the changed file is sent, its test runs there, and the file is restored and sent back.
// A fake wrapper (run-mutate-session-fixture.cjs) logs every call and keeps a remote copy, so a
// test counts the opens and sees which copy each run was judged on.

const { spawnSync } = require("node:child_process");

const {
  LINES, calls, checks, journalOf, mutated, outsideConfig, readIn, sessionBatch, sessionBlock, sessionEnv, sessionTree, wrapped,
} = require("./run-mutate-session-fixture.cjs");
const { builds, fakeTest, git, runs } = require("./run-mutate-fixture.cjs");
const { recordsOf } = require("./run-check-session.cjs");
const { readConfig } = require("./run-lib.cjs");
const { batch } = require("./run-mutate-batch.cjs");
const { owner } = require("./run-mutate-journal.cjs");
const turn = require("./run-record-turn.cjs");
const { writeFile } = require("./test-write.cjs");

const CONFIG = `mutate:\n${sessionBlock()}`;
/** The shared test: green while lines 1 and 3 hold, so a mutant of line 2 survives it. */
const SHARED = wrapped(checks("alpha = 1", "gamma = 3"));
const THREE = [
  { criterion: "AC1", file: "src/m.txt", line: 1, find: "1", replace: "7", test: SHARED },
  { criterion: "AC2", file: "src/m.txt", line: 2, find: "2", replace: "8", test: SHARED },
  { criterion: "AC3", file: "src/m.txt", line: 3, find: "3", replace: "9", test: SHARED },
];
const HELD = [mutated(1, "1", "7"), mutated(2, "2", "8"), mutated(3, "3", "9")];

const count = (f, mode) => calls(f, mode).length;

/** The tree, the remote copy and the journal are as they were before the batch. */
function assertWhole(f) {
  assert.equal(readIn(f, "src/m.txt"), LINES);
  assert.equal(git(f.tree, "status", "--porcelain"), "");
  assert.equal(journalOf(f), null);
}

test("three mutants that share one test command pay for one session: one open, three runs, three verdicts in order", (t) => {
  const f = sessionTree(t);
  const result = sessionBatch(f, THREE, { config: outsideConfig(f, CONFIG), json: true });

  assert.equal(count(f, "open"), 1, "the tree is synced once");
  assert.equal(count(f, "direct"), 0, "no mutant pays the wrapper in full");
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(result.payload.entries.map((e) => [e.criterion, e.form, e.caught]),
    [["AC1", "session", true], ["AC2", "session", false], ["AC3", "session", true]]);
  assert.equal(result.payload.sessions, 1);
  const runs = calls(f, "run");
  assert.deepEqual(runs.map((run) => run.test), Array(3).fill(checks("alpha = 1", "gamma = 3")), "the session runs the test the match left");
  assert.deepEqual(runs.map((run) => run.held["src/m.txt"]), HELD, "each run is judged on a copy that holds its own mutant alone");
  assert.deepEqual(calls(f, "run", true).map((run) => run.held["src/m.txt"]), [LINES], "and the test they share once on the copy as it is, before the first");
  assert.deepEqual(calls(f, "send").map((send) => send.file), Array(6).fill("src/m.txt"), "only the changed file goes in, and back");
  assert.equal(count(f, "close"), 1);
  const session = calls(f, "open")[0].session;
  assert.ok(calls(f).every((call) => call.session === session && call.tree === f.tree), "every call names the one session and the tree");
  assert.ok(!session.startsWith(f.tree + path.sep), "the session's directory is outside the tree");
  assert.equal(fs.readFileSync(path.join(f.remote, "src/m.txt"), "utf8"), LINES, "the remote copy is whole again");
  assertWhole(f);
});

test("without mutate.session the batch is as today, byte for byte, and each test pays its wrapper in full", (t) => {
  const f = sessionTree(t);
  const result = sessionBatch(f, THREE);
  assert.equal(result.code, 0, result.out + result.err);
  const paste = THREE.flatMap((e, i) => [`  - criterion: "${e.criterion}"`, `    test: ${JSON.stringify(SHARED)}`, `    caught: ${i === 1 ? "no" : "yes"}`]);
  assert.equal(result.out, [
    "caught yes | src/m.txt:1 | AC1",
    "caught no | src/m.txt:2 | AC2",
    "caught yes | src/m.txt:3 | AC3",
    "0 builds for 0 Rust entries (0 switched, 0 on a build of their own); 3 other entries ran a test once in place",
    "paste under mutants:",
    ...paste,
    "",
  ].join("\n"));
  assert.equal(count(f, "direct"), 3);
  assert.equal(count(f, "open"), 0);
  const json = sessionBatch(f, THREE, { json: true });
  assert.deepEqual(Object.keys(json.payload), ["builds", "rust", "switched", "entries", "paste", "restored"]);
  assert.deepEqual(json.payload.entries.map((e) => e.form), ["classic", "classic", "classic"]);
  assertWhole(f);
});

test("a test command the match does not reach runs in place beside the session, which serves two test commands, rows in the order given", (t) => {
  const f = sessionTree(t);
  const other = wrapped(checks("beta = 2"));
  const result = sessionBatch(f, [
    THREE[0],
    { criterion: "AC2", file: "src/m.txt", line: 2, find: "2", replace: "8", test: checks("beta = 2") },
    THREE[2],
    { criterion: "AC4", file: "src/m.txt", line: 1, find: "1", replace: "5", test: other },
  ], { config: outsideConfig(f, CONFIG) });
  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /^caught yes \| src\/m\.txt:1 \| AC1\ncaught yes \| src\/m\.txt:2 \| AC2\ncaught yes \| src\/m\.txt:3 \| AC3\ncaught no \| src\/m\.txt:1 \| AC4\n/);
  assert.match(result.out, /^0 builds for 0 Rust entries \(0 switched, 0 on a build of their own\); 1 other entry ran a test once in place; 3 other entries shared 1 session of the host's wrapper$/m);
  assert.equal(count(f, "open"), 1);
  assert.equal(count(f, "close"), 1);
  assert.deepEqual(calls(f, "run").map((run) => run.held["src/m.txt"]), [HELD[0], HELD[2], mutated(1, "1", "5")]);
  assertWhole(f);
});

test("no entry runs in place while the session is open: its own entries go first, a Rust one on a build of its own among them, and it closes behind them", (t) => {
  const lib = "pub fn beta() -> usize { 2 }\n";
  const f = sessionTree(t, { "src/lib.rs": lib, "reads.cjs": READS_SOURCE });
  // An entry in place says when it ran, in the log the wrapper's calls stand in.
  const said = (word) => `echo '{"call":"${word}"}' >> ../calls.log; `;
  const result = sessionBatch(f, [
    { criterion: "AC1", file: "src/m.txt", line: 1, find: "1", replace: "7", test: `${said("check")}grep -q 'alpha = 1' src/m.txt`, check: true },
    { criterion: "AC2", file: "src/lib.rs", line: 1, find: "2", replace: "8", test: wrapped("node reads.cjs '{ 2 }'") },
    { criterion: "AC3", file: "src/m.txt", line: 2, find: "2", replace: "8", test: `${said("here")}${checks("beta = 2")}` },
    { ...THREE[2], criterion: "AC4" },
  ], { config: outsideConfig(f, CONFIG), json: true });
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(result.payload.entries.map((e) => [e.criterion, e.form, e.caught]),
    [["AC1", "classic", true], ["AC2", "classic", true], ["AC3", "classic", true], ["AC4", "session", true]], "rows in the order given");
  const order = calls(f, null, null).map((call) => call.call).filter((call) => call !== "send");
  assert.deepEqual(order, ["open", "run", "run", "run", "run", "close", "check", "check", "here", "here"]);
  assertWhole(f);
});

test("a match that reaches a test command only past its start leaves that command in place", (t) => {
  const f = sessionTree(t);
  const config = outsideConfig(f, `mutate:\n${sessionBlock({ match: "remote\\.cjs direct " })}`);
  const result = sessionBatch(f, THREE, { config, json: true });
  assert.equal(result.code, 0, result.out + result.err);
  assert.equal(count(f, "open"), 0);
  assert.equal(count(f, "direct"), 3);
  assert.deepEqual(result.payload.entries.map((e) => [e.form, e.caught]), [["classic", true], ["classic", false], ["classic", true]]);
});

test("a session that does not open reads no verdict for its mutants, runs none of them, and still closes", (t) => {
  const f = sessionTree(t);
  const result = sessionBatch(f, THREE, { config: outsideConfig(f, CONFIG), act: "open@1=fail" });
  assert.equal(result.code, 0, result.out + result.err);
  for (const n of [1, 2, 3]) {
    assert.match(result.out, new RegExp(`^no verdict: the session did not open \\(exit 3 -> \\S+\\.log\\) \\| src/m\\.txt:${n} \\| AC${n}$`, "m"));
  }
  assert.doesNotMatch(result.out, /caught (yes|no)|paste under mutants/);
  assert.equal(count(f, "run"), 0);
  assert.equal(count(f, "send"), 0);
  assert.equal(count(f, "close"), 1, "a failed open may hold the slot, so the close runs");
  assertWhole(f);
});

test("a send of the mutant that fails reads no verdict for it, the file still goes back, and the next mutant is judged on a whole copy", (t) => {
  const f = sessionTree(t);
  const result = sessionBatch(f, THREE, { config: outsideConfig(f, CONFIG), act: "send@1=fail", json: true });
  assert.equal(result.code, 0, result.out + result.err);
  const rows = result.payload.entries;
  assert.equal(rows[0].caught, null);
  assert.match(rows[0].why, /^the send of src\/m\.txt into the session failed \(exit 3 -> \S+\.log\)$/);
  assert.deepEqual(rows.map((e) => e.unrun), [true, undefined, undefined], "its test never ran, so the record leaves it owed");
  assert.deepEqual(rows.slice(1).map((e) => e.caught), [false, true]);
  assert.deepEqual(calls(f, "run").map((run) => run.held["src/m.txt"]), [HELD[1], HELD[2]]);
  assert.equal(count(f, "send"), 6, "the failed send, its send back, and two of each for the others");
  assertWhole(f);
});

test("a send back that fails stops the session: the mutant it held keeps its verdict, no later one is judged on that copy, whatever its test", (t) => {
  const f = sessionTree(t);
  const result = sessionBatch(f, [...THREE, { criterion: "AC4", file: "src/m.txt", line: 2, find: "2", replace: "6", test: wrapped(checks("beta = 2")) }],
    { config: outsideConfig(f, CONFIG), act: "send@2=fail", json: true });
  assert.equal(result.code, 0, result.out + result.err);
  const rows = result.payload.entries;
  assert.equal(rows[0].caught, true);
  for (const row of rows.slice(1)) {
    assert.equal(row.caught, null);
    assert.match(row.why, /^the send of src\/m\.txt back into the session failed \(exit 3 -> \S+\.log\), so the session may still hold the mutant of entry 1 and the rest of the session stopped$/);
  }
  assert.deepEqual(calls(f, "run").map((run) => run.held["src/m.txt"]), [HELD[0]]);
  assert.equal(count(f, "open"), 1);
  assert.equal(count(f, "close"), 1);
  assertWhole(f);
});

test("a close that fails is told after the rows, and the verdicts stand", (t) => {
  const f = sessionTree(t);
  const result = sessionBatch(f, THREE, { config: outsideConfig(f, CONFIG), act: "close@1=fail", json: true });
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(result.payload.entries.map((e) => e.caught), [true, false, true]);
  assert.equal(result.payload.notes.length, 1);
  assert.match(result.payload.notes[0], /^the close of the host session failed \(exit 3 -> \S+\.log\); close it on the host$/);
  const human = sessionBatch(f, THREE, { config: outsideConfig(f, CONFIG), act: "close@2=fail" });
  assert.match(human.out, /shared 1 session of the host's wrapper\nthe close of the host session failed \(exit 3 -> \S+\.log\); close it on the host\npaste under mutants:/);
  assertWhole(f);
});

// A session command, or the test the session runs, that a signal ended stops the batch: no run
// starts after it, every entry still to run reads not run, the session closes and the tree is whole.
for (const [act, stop, ran] of [
  ["open@1=exit143", /^the session's open ended on SIGTERM, so the batch stopped$/m, 0],
  ["send@1=signal", /^the send of src\/m\.txt ended on SIGTERM, so the batch stopped$/m, 0],
  ["send@2=exit143", /^the send of src\/m\.txt ended on SIGTERM, so the batch stopped$/m, 1],
  ["run@1=signal", /^the run of node remote\.cjs direct .* on the tree as it is ended on SIGTERM, so the batch stopped$/m, 0],
  ["run@2=signal", /^the test of entry 1 ended on SIGTERM, so the batch stopped$/m, 1],
]) {
  test(`a session whose ${act.replace(/@(.*)=/, " call $1 ends on ")} stops the batch, closes, and restores the tree`, (t) => {
    const f = sessionTree(t);
    const result = sessionBatch(f, THREE, { config: outsideConfig(f, CONFIG), act });
    assert.equal(result.code, 2, result.out + result.err);
    assert.match(result.out, stop);
    assert.match(result.out, /^no verdict: not run \| src\/m\.txt:2 \| AC2$/m);
    assert.match(result.out, /^no verdict: not run \| src\/m\.txt:3 \| AC3$/m);
    assert.equal(count(f, "run"), ran);
    assert.equal(count(f, "close"), 1);
    assertWhole(f);
  });
}

test("a close that a signal ended stops the batch after the verdicts it read", (t) => {
  const f = sessionTree(t);
  const result = sessionBatch(f, THREE, { config: outsideConfig(f, CONFIG), act: "close@1=signal", json: true });
  assert.equal(result.code, 2, result.out + result.err);
  assert.deepEqual(result.payload.entries.map((e) => e.caught), [true, false, true]);
  assert.equal(result.payload.stopped, "the session's close ended on SIGTERM, so the batch stopped");
  assertWhole(f);
});

// The host's wrapper queues the test on the machine it runs on. A seat on this machine for a run
// that only carries it there made a test wait behind its own caller, where both are one machine.
test("the session's open, send, run and close all run bare: none takes a seat on this machine's build wrapper", (t) => {
  const f = sessionTree(t);
  const bin = path.join(f.dir, "bin");
  fs.mkdirSync(bin);
  writeFile(path.join(bin, "claude-build"), `#!/bin/sh\necho "$*" >> ${path.join(f.dir, "seats")}\nshift\nexec "$@"\n`);
  fs.chmodSync(path.join(bin, "claude-build"), 0o755);
  // Each command names a build, which the machine's wrapper would queue.
  const config = outsideConfig(f, `mutate:\n${sessionBlock()}`.replace(/(node remote\.cjs (?:open|send|run|close))$/gm, "$1 build"));
  const result = sessionBatch(f, THREE, { config, json: true, env: { PATH: `${bin}${path.delimiter}${process.env.PATH}` } });
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(result.payload.entries.map((e) => e.caught), [true, false, true]);
  assert.equal(count(f, "run"), 3);
  assert.equal(fs.existsSync(path.join(f.dir, "seats")), false, "no session command went through the machine's build wrapper");
  assertWhole(f);
});

// A Rust entry whose test reaches cargo through the wrapper is switched, so the batch builds once, in
// the session. One whose wrapped command only reads the source is a mutant of its own there.
const READS_SOURCE = "'use strict';\nconst ok = require('fs').readFileSync('src/lib.rs', 'utf8').includes(process.argv[2]);\n" +
  "console.log(ok ? '# pass 1' : '# fail 1');\nprocess.exit(ok ? 0 : 1);\n";

test("a Rust entry whose test reaches cargo through the wrapper is switched, and one whose wrapped test reads the source runs on its own, both in the session", (t) => {
  const lib = "pub fn alpha() -> usize { ONE + TEN }\npub fn beta() -> usize { 2 }\n";
  const f = sessionTree(t, { "src/lib.rs": lib, "reads.cjs": READS_SOURCE });
  const result = sessionBatch(f, [
    { criterion: "AC1", file: "src/lib.rs", line: 1, find: "ONE", replace: "TWO", test: wrapped(fakeTest(f, "alpha", "ONE + TEN")) },
    { criterion: "AC2", file: "src/lib.rs", line: 2, find: "2", replace: "8", test: wrapped("node reads.cjs '{ 2 }'") },
  ], { config: outsideConfig(f, CONFIG), json: true, env: { FAKE_WATCH: "src/lib.rs" } });
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(result.payload.entries.map((e) => [e.form, e.caught]), [["switch", true], ["classic", true]]);
  assert.equal(result.payload.switched, 1);
  assert.equal(result.payload.entries[1].own, "its test starts no cargo run, so it reads the source in place");
  assert.deepEqual([calls(f, "open").length, calls(f, "close").length, calls(f, "direct").length], [1, 1, 0]);
  const held = calls(f, "run").map((run) => run.held["src/lib.rs"]);
  assert.equal(held.length, 3, "the control, the switched run, and the source reader");
  assert.ok(held.slice(0, 2).every((text) => text.includes("INFERNO_MUTANT")), "the control and the switched run read the switches the build sent");
  assert.equal(held[2], lib.replace("{ 2 }", "{ 8 }"), "the source reader reads its own mutant alone");
  assert.equal(readIn(f, "src/lib.rs"), lib);
  assert.equal(git(f.tree, "status", "--porcelain"), "");
});

// A session waits in the machine's line for its slot and says nothing of its length, so one break waited there behind
// every long run. Under `mutate.session.from` entries a batch opens none, and each goes through the wrapper by itself.
const FROM = `${CONFIG}    from: 4\n`;

test("a batch of fewer entries than mutate.session.from opens no session and reads as without the key, and one of as many opens one", (t) => {
  const f = sessionTree(t);
  const config = outsideConfig(f, FROM);
  const few = sessionBatch(f, THREE, { config });
  assert.equal(few.code, 0, few.out + few.err);
  assert.deepEqual([count(f, "open"), count(f, "run"), count(f, "direct"), count(f, "close")], [0, 0, 3, 0]);
  assert.deepEqual(calls(f, "direct").map((run) => run.held["src/m.txt"]), HELD, "each run holds its own mutant alone");
  assert.deepEqual(calls(f, "direct", true).map((run) => run.held["src/m.txt"]), [LINES], "and the test they share once on the tree as it is");
  assert.equal(few.out, sessionBatch(f, THREE).out, "byte for byte what a host without a session reads");
  // An entry the match does not reach is none the wrapper serves.
  const bare = { criterion: "AC4", file: "src/m.txt", line: 1, find: "1", replace: "5", test: checks("alpha = 1") };
  assert.equal(sessionBatch(f, [...THREE, bare], { config }).code, 0);
  assert.equal(count(f, "open"), 0);
  const enough = sessionBatch(f, [...THREE, { ...bare, test: SHARED }], { config, json: true });
  assert.equal(enough.code, 0, enough.out + enough.err);
  assert.deepEqual(enough.payload.entries.map((e) => [e.form, e.caught]), [["session", true], ["session", false], ["session", true], ["session", true]]);
  assert.deepEqual([count(f, "open"), count(f, "run"), count(f, "close")], [1, 4, 1]);
  assertWhole(f);
});

test("without mutate.session.from a batch of one opens a session, as it always did", (t) => {
  const f = sessionTree(t);
  const result = sessionBatch(f, THREE.slice(0, 1), { config: outsideConfig(f, CONFIG), json: true });
  assert.deepEqual(result.payload.entries.map((e) => [e.form, e.caught]), [["session", true]]);
  assert.deepEqual([count(f, "open"), count(f, "run"), count(f, "direct"), count(f, "close")], [1, 1, 0, 1]);
});

/** A host whose tests go through `mutate.run`, with a session from `from` entries, and `more` lines under `mutate`. */
const through = (from, more = "") => 'mutate:\n  run: "node remote.cjs direct env TREE={tree} bash -c {test}"\n' +
  `${more}${sessionBlock({ match: "^node remote\\.cjs direct env \\S+ bash -c " })}    from: ${from}\n`;

test("a check the host sends through its wrapper is counted, and under mutate.session.from its run on the tree as it is opens no session either", (t) => {
  const f = sessionTree(t);
  const check = { criterion: "AC1", file: "src/m.txt", line: 1, find: "1", replace: "7", test: "grep -q 'alpha = 1' src/m.txt", check: true };
  const named = "  checks:\n    - match: '^grep '\n      exit: true\n";
  for (const [from, form, opens, direct] of [[2, "classic", 0, [1, 1]], [1, "session", 1, [0, 0]]]) {
    fs.rmSync(f.calls, { force: true });
    const result = sessionBatch(f, [check], { config: outsideConfig(f, through(from, named)), json: true });
    assert.equal(result.code, 0, result.out + result.err);
    assert.deepEqual(result.payload.entries.map((e) => [e.form, e.caught]), [[form, true]]);
    assert.deepEqual([count(f, "open"), [calls(f, "direct", true).length, count(f, "direct")]], [opens, direct]);
  }
  assertWhole(f);
});

test("under mutate.session.from the shared Rust build stays one build, its control and its switched runs each through the wrapper", (t) => {
  const lib = "pub fn alpha() -> usize { ONE + TEN }\npub fn beta() -> usize { 2 }\n";
  for (const [body, place] of [[FROM, wrapped], [through(4), (inner) => inner]]) {
    const f = sessionTree(t, { "src/lib.rs": lib });
    const result = sessionBatch(f, [
      { criterion: "AC1", file: "src/lib.rs", line: 1, find: "ONE", replace: "TWO", test: place(fakeTest(f, "alpha", "ONE + TEN")) },
      { criterion: "AC2", file: "src/lib.rs", line: 2, find: "2", replace: "8", test: place(fakeTest(f, "beta", "usize")) },
      { criterion: "AC3", file: "src/m.txt", line: 1, find: "1", replace: "7", test: place(checks("alpha = 1")) },
    ], { config: outsideConfig(f, body), json: true });
    assert.equal(result.code, 0, result.out + result.err);
    assert.deepEqual(result.payload.entries.map((e) => [e.form, e.caught]), [["switch", true], ["switch", false], ["classic", true]]);
    assert.deepEqual([builds(f), result.payload.builds, count(f, "open"), count(f, "run"), count(f, "send")], [1, 1, 0, 0, 0]);
    assert.deepEqual(runs(f).map((run) => [run.name, run.on]), [["alpha", null], ["beta", null], ["alpha", "1"], ["beta", "2"]]);
    assert.equal(readIn(f, "src/lib.rs"), lib);
    assertWhole(f);
  }
});

/**
 * Run a batch of one entry under `from: 4` in this process, as the record that waited behind another in the tree: that
 * one left it the session `left`, opened on the tree as it stood before `moved` changed it. `act` counts from there.
 */
async function behind(t, f, { moved = () => {}, act = "", more = [], own = THREE[0], body = FROM } = {}) {
  const before = { ...process.env };
  t.after(() => {
    for (const key of Object.keys(process.env)) if (!(key in before)) delete process.env[key];
    Object.assign(process.env, before);
  });
  Object.assign(process.env, sessionEnv(f, { FAKE_ACT: act }));
  const left = path.join(f.dir, "left");
  fs.mkdirSync(left);
  const config = outsideConfig(f, body);
  const { session } = readConfig(f.tree, config).mutate;
  assert.equal(spawnSync("bash", ["-c", session.open], { cwd: f.tree, env: { ...process.env, INFERNO_TREE: f.tree, INFERNO_SESSION: left } }).status, 0);
  const head = git(f.tree, "rev-parse", "HEAD");
  fs.mkdirSync(recordsOf(f.tree), { recursive: true });
  const commands = { open: session.open, send: session.send, run: session.run, close: session.close };
  writeFile(path.join(recordsOf(f.tree), `record-${process.pid}.json`), JSON.stringify({ ...owner(), dir: left, head, commands, close: session.close }));
  moved();
  const file = path.join(f.dir, "one.json");
  writeFile(file, JSON.stringify([...more, own]));
  const result = await batch({ tree: f.tree, batch: file, config });
  assert.deepEqual(fs.readdirSync(recordsOf(f.tree)), [], "the session waits for nobody any more");
  return { left, head, result };
}

/** Commit `rel` to the tree, as a record before this one or another item does. */
const lands = (f, rel) => () => {
  fs.mkdirSync(path.dirname(path.join(f.tree, rel)), { recursive: true });
  writeFile(path.join(f.tree, rel), "landed\n");
  git(f.tree, "add", "-A");
  git(f.tree, "commit", "-qm", "landed");
};

test("a session the record before left open serves a batch under mutate.session.from too, and is closed after it", async (t) => {
  const f = sessionTree(t);
  const { left, result } = await behind(t, f);
  assert.equal(result.exit, 0, result.out.join("\n"));
  assert.deepEqual(result.payload.entries.map((e) => [e.form, e.caught]), [["session", true]]);
  assert.equal(result.payload.sessions, 1);
  assert.deepEqual([count(f, "open"), count(f, "run"), count(f, "direct"), count(f, "close")], [1, 1, 0, 1], "the one open is the record's before");
  assert.deepEqual(["run", "close"].map((mode) => calls(f, mode).map((call) => call.session)), [[left], [left]]);
  assertWhole(f);
});

test("a session taken over under mutate.session.from goes on to the next record that waits, with the commit its copy is of", async (t) => {
  const f = sessionTree(t);
  const handed = [];
  t.mock.method(turn, "handOn", (...args) => handed.push(args) > 0);
  const { left, head, result } = await behind(t, f);
  assert.equal(result.exit, 0, result.out.join("\n"));
  assert.deepEqual(handed.map(([tree, , session]) => [tree, session]), [[f.tree, { dir: left, head }]]);
  assert.equal(count(f, "close"), 0);
});

test("a session taken over serves its entries before the batch runs one in place", async (t) => {
  const f = sessionTree(t);
  const here = { criterion: "AC2", file: "src/m.txt", line: 2, find: "2", replace: "8", test: `echo '{"call":"here"}' >> ../calls.log; ${checks("beta = 2")}` };
  const { result } = await behind(t, f, { more: [here] });
  assert.deepEqual(result.payload.entries.map((e) => [e.form, e.caught]), [["classic", true], ["session", true]]);
  assert.deepEqual(calls(f, null, null).map((call) => call.call).filter((call) => call !== "send"), ["open", "run", "run", "close", "here", "here"]);
  assertWhole(f);
});

test("a session goes to nobody while an entry in place goes through the wrapper, which may wait for the machine that session holds", async (t) => {
  const named = "  wrapped: '^node remote\\.cjs direct bash '\n";
  const exits = through(4, `${named}  checks:\n    - match: '^grep '\n      exit: true\n`).replace("bash -c '", "bash -c (?!.grep )'");
  const own = { ...THREE[0], test: checks("alpha = 1") };
  const second = { criterion: "AC2", file: "src/m.txt", line: 2, find: "2", replace: "8" };
  for (const [here, ran, goes, body = through(4, named)] of [
    [{ ...second, test: `node remote.cjs direct bash -c ${JSON.stringify("node check.cjs 'beta = 2'")}` }, ["open", "run", "run", "close", "direct", "direct"], 0],
    [{ ...second, test: "grep -q 'beta = 2' src/m.txt", check: true }, ["open", "run", "run"], 1],
    [{ ...second, test: "grep -q 'beta = 2' src/m.txt", check: true }, ["open", "run", "run", "close", "direct", "direct"], 0, exits],
  ]) {
    const f = sessionTree(t);
    const handed = [];
    t.mock.method(turn, "handOn", (...args) => handed.push(args) > 0);
    const { result } = await behind(t, f, { more: [here], own, body });
    assert.deepEqual(result.payload.entries.map((e) => [e.form, e.caught]), [["classic", true], ["session", true]], result.out.join("\n"));
    assert.deepEqual(calls(f, null, null).map((call) => call.call).filter((call) => call !== "send"), ran);
    assert.equal(handed.length, goes);
    t.mock.restoreAll();
    assertWhole(f);
  }
});

// A test written behind the wrapper by hand runs by itself, and so does one the host lets run in place. Beside an entry of the
// session it ran after the close, and the record that waited behind the batch then joined the machine's line at its end.
const byHand = (inner) => `node ./remote.cjs direct ${inner}`;
const JOINS = "    joins: '^node \\./remote\\.cjs direct |^(?=node check\\.cjs )'\n";
const beta = (test) => ({ criterion: "AC2", file: "src/m.txt", line: 2, find: "2", replace: "8", test });

test("a test mutate.session.joins marks runs in the session another entry opens, and by itself in a batch that opens none", (t) => {
  for (const test of [byHand(checks("beta = 2")), checks("beta = 2")]) {
    const f = sessionTree(t);
    const config = outsideConfig(f, `${CONFIG}${JOINS}`);
    const both = sessionBatch(f, [beta(test), THREE[0]], { config, json: true });
    assert.equal(both.code, 0, both.out + both.err);
    assert.deepEqual(both.payload.entries.map((e) => [e.criterion, e.form, e.caught]), [["AC2", "session", true], ["AC1", "session", true]]);
    assert.deepEqual([count(f, "open"), count(f, "run"), count(f, "direct"), count(f, "close")], [1, 2, 0, 1]);
    const alone = sessionBatch(f, [beta(test)], { config, json: true });
    assert.deepEqual(alone.payload.entries.map((e) => [e.form, e.caught]), [["classic", true]]);
    assert.equal(count(f, "open"), 1, "the light one opens none");
    // Three that may join make no batch of four: they wait in no line, so they are no reason to open one.
    const few = sessionBatch(f, [THREE[0], beta(test), { ...beta(test), criterion: "AC3" }, { ...beta(test), criterion: "AC4" }],
      { config: outsideConfig(f, `${FROM}${JOINS}`), json: true });
    assert.deepEqual(few.payload.entries.map((e) => e.form), ["classic", "classic", "classic", "classic"]);
    assert.equal(count(f, "open"), 1);
    assertWhole(f);
  }
});

test("a session goes on to the next record from a batch whose other tests joined it, one it was left too", async (t) => {
  const named = "  wrapped: '^node \\./remote\\.cjs direct |^node check\\.cjs beta'\n";
  for (const [joins, ran, goes] of [[JOINS, ["open", "run", "run", "run", "run"], 1], ["", ["open", "run", "run", "close", "direct", "direct"], 0]]) {
    const f = sessionTree(t);
    const handed = [];
    t.mock.method(turn, "handOn", (...args) => handed.push(args) > 0);
    const { result } = await behind(t, f, { more: [beta(byHand(checks("beta = 2")))], own: { ...THREE[0], test: checks("alpha = 1") }, body: `${through(4, named)}${joins}` });
    assert.deepEqual(result.payload.entries.map((e) => e.caught), [true, true], result.out.join("\n"));
    assert.deepEqual(calls(f, null, null).map((call) => call.call).filter((call) => call !== "send"), ran);
    assert.equal(handed.length, goes);
    t.mock.restoreAll();
    assertWhole(f);
  }
});

test("mutate.session.joins is a regex no empty test matches, refused by name otherwise, and a --config file inherits it", (t) => {
  const f = sessionTree(t);
  const own = path.join(f.tree, ".specs-inferno", "config.yaml");
  fs.mkdirSync(path.dirname(own), { recursive: true });
  const selected = outsideConfig(f, "worker:\n  model: x\n", "selected.yaml");
  const reads = (joins) => {
    writeFile(own, `${CONFIG}    joins: ${joins}\n`);
    return readConfig(f.tree, selected);
  };
  assert.equal(reads("'^bare '").mutate.session.joins, "^bare ");
  for (const [joins, what] of [["''", "a non-empty regex"], ["'('", "a regex \\(.+\\)"], ["'^(?:bare )?'", "a regex that an empty test does not match, .+"]]) {
    assert.throws(() => reads(joins), { code: "BAD_CONFIG", message: new RegExp(`^mutate\\.session\\.joins in \\S+ must be ${what}\\.$`) }, joins);
  }
});

for (const [why, act, rel] of [
  ["whose copy is not the tree", "", "src/other.txt"],
  ["that refuses the ledger's paths", "send@1=fail", ".specs-inferno/note.md"],
]) {
  test(`a session left open ${why} is closed, and a batch under mutate.session.from opens none of its own`, async (t) => {
    const f = sessionTree(t);
    const { left, result } = await behind(t, f, { moved: lands(f, rel), act });
    assert.equal(result.exit, 0, result.out.join("\n"));
    assert.deepEqual(result.payload.entries.map((e) => [e.form, e.caught]), [["classic", true]]);
    assert.equal(result.payload.sessions, undefined);
    assert.deepEqual([count(f, "open"), count(f, "run"), count(f, "direct"), count(f, "close")], [1, 0, 1, 1]);
    assert.equal(calls(f, "close")[0].session, left);
    assert.deepEqual(calls(f).map((call) => call.call).slice(-2), ["close", "direct"], "it gives its slot up before a run waits for one");
    assertWhole(f);
  });
}

test("a signal that ends the send into a session left open stops a batch under mutate.session.from before any run", async (t) => {
  const f = sessionTree(t);
  const { result } = await behind(t, f, { moved: lands(f, ".specs-inferno/note.md"), act: "send@1=exit143" });
  assert.equal(result.exit, 2, result.out.join("\n"));
  assert.equal(result.payload.stopped, "the send of .specs-inferno/note.md ended on SIGTERM, so the batch stopped");
  assert.deepEqual([calls(f, "direct", null).length, calls(f, "run", null).length, count(f, "close")], [0, 0, 1]);
  assertWhole(f);
});

test("mutate.session.from is a whole number of 1 or more, refused by name otherwise, and a --config file inherits it", (t) => {
  const f = sessionTree(t);
  const own = path.join(f.tree, ".specs-inferno", "config.yaml");
  fs.mkdirSync(path.dirname(own), { recursive: true });
  const selected = outsideConfig(f, "worker:\n  model: x\n", "selected.yaml");
  const reads = (body) => {
    writeFile(own, body);
    return readConfig(f.tree, selected);
  };
  // The reader hands on a quoted number as a bare one, for this key as for every other.
  for (const value of ["1", "4", '"4"', "12"]) assert.equal(reads(`${CONFIG}    from: ${value}\n`).mutate.session.from, value.replace(/"/g, ""));
  for (const value of ["0", "1.5", "-1", "04", "four", '""', "", "[4]"]) {
    assert.throws(() => reads(`${CONFIG}    from: ${value}\n`), { code: "BAD_CONFIG", message: `mutate.session.from in ${own} must be a whole number of 1 or more.` }, value);
  }
  // Beside it the other keys are held to what they were, and the checks' own session has no such key.
  assert.throws(() => reads(`${FROM}    wait: on\n`), { code: "BAD_CONFIG", message: /^mutate\.session in \S+ must be a map of match, open, send, run, close only, not wait\.$/ });
  assert.throws(() => reads(FROM.replace(/ {4}close: .*\n/, "")), { code: "BAD_CONFIG", message: /^mutate\.session\.close in \S+ must be a non-empty string\.$/ });
  assert.throws(() => reads(FROM.replace("mutate:", "verification:").replace(/ {4}send: .*\n/, "")),
    { code: "BAD_CONFIG", message: /^verification\.session in \S+ must be a map of match, open, run, close only, not from\.$/ });
});
