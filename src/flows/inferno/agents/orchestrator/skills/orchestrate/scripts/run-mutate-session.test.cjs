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

const {
  LINES, calls, checks, journalOf, mutated, outsideConfig, readIn, sessionBatch, sessionBlock, sessionTree, wrapped,
} = require("./run-mutate-session-fixture.cjs");
const { fakeTest, git } = require("./run-mutate-fixture.cjs");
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
