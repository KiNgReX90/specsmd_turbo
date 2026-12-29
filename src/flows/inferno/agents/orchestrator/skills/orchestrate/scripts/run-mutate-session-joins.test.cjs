const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

// A test written behind the wrapper by hand runs by itself, and so does one the host lets run in place. Beside an entry of the
// session it ran after the close, and the record that waited behind the batch then joined the machine's line at its end. With
// `mutate.session.joins` it runs in the session the batch has for its other entries (run-mutate-session.cjs).

const {
  CONFIG, FROM, HELD, THREE, assertWhole, behind, calls, checks, count, outsideConfig, readIn, sessionBatch, sessionBlock, sessionTree, through, wrapped,
} = require("./run-mutate-session-fixture.cjs");
const { builds, fakeTest, runs } = require("./run-mutate-fixture.cjs");
const { readConfig } = require("./run-lib.cjs");
const { quote } = require("./run-mutate-host.cjs");
const { joinTests } = require("./run-mutate-session.cjs");
const turn = require("./run-record-turn.cjs");
const { writeFile } = require("./test-write.cjs");

const byHand = (inner) => `node ./remote.cjs direct ${inner}`;
const JOINS = "    joins: '^node \\./remote\\.cjs direct |^(?=node check\\.cjs )'\n";
const beta = (test) => ({ criterion: "AC2", file: "src/m.txt", line: 2, find: "2", replace: "8", test });
/** What ran where, in order, without the sends. */
const order = (f) => calls(f, null, null).map((call) => call.call).filter((call) => call !== "send");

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

test("a test match reaches is the session's own though joins marks it too, and one joins matches past its start or leaves no test of stays in place", (t) => {
  const both = JOINS.replace("'^node", "'^node remote\\.cjs direct |^node");
  const f = sessionTree(t);
  for (const [act, caught, opens] of [["", true, 1], ["open@2=fail", null, 2]]) {
    const own = sessionBatch(f, THREE.slice(0, 1), { config: outsideConfig(f, `${CONFIG}${both}`), act, json: true });
    assert.deepEqual(own.payload.entries.map((e) => [e.form, e.caught]), [["session", caught]]);
    assert.deepEqual([count(f, "open"), count(f, "direct")], [opens, 0], "it opens the session and waits for it as without the key");
  }
  // A session that ran the nothing a greedy regex leaves would end green, and read the mutant a survivor.
  for (const joins of ["check\\.cjs ", "^node check\\.cjs .*", '^node check\\.cjs "beta = 2"']) {
    const g = sessionTree(t);
    const result = sessionBatch(g, [beta(`${checks("beta = 2")} `), THREE[0]], { config: outsideConfig(g, `${CONFIG}    joins: '${joins}'\n`), json: true });
    assert.deepEqual(result.payload.entries.map((e) => [e.form, e.caught]), [["classic", true], ["session", true]], joins);
    assertWhole(g);
  }
});

test("a joined test the session never ran runs by itself behind it, as without the key, and reads the verdict it has there", (t) => {
  const light = beta(byHand(checks("beta = 2")));
  const last = { criterion: "AC3", file: "src/m.txt", line: 3, find: "3", replace: "9", test: checks("gamma = 3") };
  // The session's calls in order: per mutant a run as it is where its test had none, a send, a run and a send back.
  for (const [act, forms, ran] of [
    ["open@1=fail", ["classic", "session", "classic"], ["open", "close", "direct", "direct"]],
    ["send@1=fail", ["classic", "session", "session"], ["open", "run", "run", "run", "run", "run", "close", "direct", "direct"]],
    ["send@4=fail", ["session", "session", "classic"], ["open", "run", "run", "run", "run", "close"]],
  ]) {
    const f = sessionTree(t);
    const result = sessionBatch(f, [light, THREE[0], last], { config: outsideConfig(f, `${CONFIG}${JOINS}`), act, json: true });
    assert.equal(result.code, 0, result.out + result.err);
    const rows = result.payload.entries;
    assert.deepEqual(rows.map((e) => e.form), forms, act);
    assert.deepEqual(rows.map((e) => e.caught), [true, act.startsWith("open") ? null : true, true], act);
    assert.deepEqual(order(f), ran, act);
    assertWhole(f);
  }
});

// A wrapper that takes its command as one word gets it in quotes, the only way to hand it a `&&` or a pipe. Those are the shell's
// that calls the wrapper, and a session that got the word with them on looked for a command of that whole name.
test("a joined test that is one quoted word runs in the session out of its quotes, and one the shell here would fill in stays as written", (t) => {
  const joined = (test) => (joinTests({ joins: /^w \. |^(?="\.)/ }, [{ k: 1, test: "x" }, { k: 2, test }], new Map([[1, "x"]]))[0] || {}).test;
  for (const [test, runs] of [
    ["w . 'cd a && b | c'", "cd a && b | c"], ['w .  "cd a && b" ', "cd a && b"], [`w . ${quote("grep 'x y' f")}`, "grep 'x y' f"],
    ['w . "grep \\"x\\.y\\" \\$F"', 'grep "x\\.y" $F'], ["w . 'cd a '\"&& b 'c'\"", "cd a && b 'c'"], ["w . ''", undefined],
    ['w . "cd $PWD && b"', '"cd $PWD && b"'], ['w . "cd `pwd`"', '"cd `pwd`"'], ["w . 'a b' c", "'a b' c"], ["w . 'a b' 'c d'", "'a b' 'c d'"],
    ["w . npx vitest run 'y'", "npx vitest run 'y'"], ['"./my check"', '"./my check"'],
  ]) assert.equal(joined(test), runs, test);
  const f = sessionTree(t);
  const shell = (word) => `node ./remote.cjs direct bash -c ${word}`;
  const said = quote(`cd src && cd .. && ${checks("beta = 2")}`);
  const entries = [beta(shell(said)), { ...beta(shell(said)), criterion: "AC3" }, { ...beta(shell("'node check.cjs alpha'")), criterion: "AC4" }, THREE[0]];
  const result = sessionBatch(f, entries, { config: outsideConfig(f, CONFIG + JOINS.replace("direct |", "direct bash -c |")), json: true });
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(result.payload.entries.map((e) => [e.form, e.caught]), [["session", true], ["session", true], ["session", false], ["session", true]]);
  assert.deepEqual([count(f, "open"), calls(f, "direct", null).length, count(f, "close")], [1, 0, 1]);
  assertWhole(f);
});

test("a joined test whose command the session does not find runs by itself behind it, and one match reaches keeps what it read there", async (t) => {
  // A command of this machine alone: the copy the session runs on holds no .git.
  const only = './.git/only "beta = 2"';
  const joins = JOINS.replace("(?=node", "(?=\\./\\.git/only |node");
  const expands = byHand("bash -c \"cd $PWD && node check.cjs 'beta = 2'\"");
  for (const [test, joinsOf, ran, hands] of [
    [only, joins, ["open", "run", "run", "run", "run"], 1],
    [expands, JOINS.replace("direct |", "direct bash -c |"), ["open", "run", "run", "run", "run", "close", "direct", "direct", "direct"], 0],
  ]) {
    const f = sessionTree(t);
    writeFile(path.join(f.tree, ".git", "only"), '#!/bin/sh\nexec node check.cjs "$@"\n', { mode: 0o755 });
    const handed = t.mock.method(turn, "handOn", () => true);
    const more = [wrapped(only), test, test, wrapped(only)].map((one, i) => ({ ...beta(one), criterion: `B${i + 1}` }));
    const { result } = await behind(t, f, { more, body: `${FROM}${joinsOf}` });
    assert.equal(result.exit, 0, result.out.join("\n"));
    const rows = result.payload.entries;
    assert.deepEqual(rows.map((e) => [e.form, e.caught]), [["session", null], ["classic", true], ["classic", true], ["session", null], ["session", true]], test);
    assert.match(rows[0].why, /^the test's command was not found \(exit 127\)/);
    assert.deepEqual([rows[3].why, rows[3].skipped], ["not run, as the test of criterion B1 found no command", 1]);
    assert.deepEqual([order(f), handed.mock.callCount()], [ran, hands], test);
    assert.deepEqual(calls(f, "direct").map((run) => run.held["src/m.txt"]), hands ? [] : [HELD[1], HELD[1]]);
    t.mock.restoreAll();
    assertWhole(f);
  }
});

test("a joined test the session ran as it is, before it was lost, runs so by itself too before its mutant", (t) => {
  const f = sessionTree(t, { "here.cjs": "process.exit(require('fs').existsSync('../remote/here.cjs') && !process.cwd().endsWith('remote') ? 1 : 0);\n" });
  // Green in the session and red in place: its red there is no catch.
  const test = `${checks("beta = 2")} && node here.cjs || { echo '# fail 1'; exit 1; }`;
  const result = sessionBatch(f, [beta(test), THREE[0]], { config: outsideConfig(f, `${CONFIG}${JOINS}`), act: "send@1=fail", json: true });
  const [row] = result.payload.entries;
  assert.equal(row.caught, null, "a red that was there before the mistake");
  assert.match(row.why, /^the test is red on the tree as it is /);
  assertWhole(f);
});

test("a joined test reads in the session what it reads by itself: a kill, a filter that selects nothing and a refusal are no catch", (t) => {
  const more = "  no_tests:\n    - '^none ran$'\nverification:\n  refused: '^no slot'\n";
  const reads = [
    ["exit 137", "killed (exit 137)"], ["echo none ran; exit 0", "its test selects no test"],
    ["echo no slot; exit 3", "refused by the host's wrapper (exit 3): no slot"], ["exit 1", "no test summary reports a failure (exit 1)"],
  ];
  for (const [end, why] of reads) {
    const test = byHand(`bash -c ${JSON.stringify(`grep -q 'beta = 2' src/m.txt && echo '# pass 1' || { ${end}; }`)}`);
    const [joined, alone] = [JOINS, ""].map((joins) => {
      const f = sessionTree(t);
      const result = sessionBatch(f, [beta(test), THREE[0]], { config: outsideConfig(f, `${CONFIG}${joins}${more}`), json: true });
      assert.equal(result.code, 0, result.out + result.err);
      assertWhole(f);
      return result.payload.entries.map((e) => [e.caught, String(e.why).replace(/ -> \S+?\.log/g, "")]);
    });
    assert.deepEqual(joined, alone, end);
    assert.equal(joined[0][0], null);
    assert.ok(joined[0][1].startsWith(why), joined[0][1]);
  }
});

test("a signal that ends a joined test in the session stops the batch, which closes the session and hands it to nobody", async (t) => {
  const f = sessionTree(t);
  const handed = t.mock.method(turn, "handOn", () => true);
  const { result } = await behind(t, f, { more: [beta(byHand(checks("beta = 2")))], body: `${FROM}${JOINS}`, act: "run@2=signal" });
  assert.equal(result.exit, 2);
  assert.match(result.payload.stopped, /^the test of entry 1 ended on SIGTERM, so the batch stopped$/);
  assert.deepEqual([order(f), handed.mock.callCount()], [["open", "run", "run", "close"], 0]);
  assertWhole(f);
});

const LIB = "pub fn alpha() -> usize { ONE + TEN }\npub fn beta() -> usize { 2 }\npub fn gamma() -> usize { 3 }\n";

test("joined Rust tests share the session's one build where a switch can hold them, and one by hand has a build of its own there", (t) => {
  const f = sessionTree(t, { "src/lib.rs": LIB });
  const rust = (criterion, line, find, replace, test) => ({ criterion, file: "src/lib.rs", line, find, replace, test });
  const entries = [
    rust("AC2", 2, "2", "8", fakeTest(f, "beta", "{ 2 }")), rust("AC3", 3, "3", "9", byHand(fakeTest(f, "gamma", "{ 3 }"))),
    rust("AC1", 1, "ONE", "TWO", wrapped(fakeTest(f, "alpha", "ONE + TEN"))),
  ];
  const joins = JOINS.replace("|^(?=node", '|^(?="\\S*cargo" |node');
  const result = sessionBatch(f, entries, { config: outsideConfig(f, `${CONFIG}${joins}`), json: true });
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(result.payload.entries.map((e) => [e.form, e.caught]), [["switch", true], ["classic", true], ["switch", true]]);
  assert.deepEqual([count(f, "open"), calls(f, "direct", null).length, count(f, "close")], [1, 0, 1]);
  assert.equal(result.payload.builds, 3, "the shared one, and the two of the one by hand: on the tree as it is and on its mutant");
  assert.equal(builds(f), 3);
  assert.deepEqual(runs(f).map((run) => [run.name, run.on]), [["beta", null], ["alpha", null], ["beta", "1"], ["alpha", "3"], ["gamma", null], ["gamma", null]]);
  assert.deepEqual([readIn(f, "src/lib.rs"), fs.readFileSync(path.join(f.remote, "src/lib.rs"), "utf8")], [LIB, LIB]);
  // Where the shared build's send fails, only the joined one of them runs by itself.
  const lost = sessionBatch(f, entries, { config: outsideConfig(f, `${CONFIG}${joins}`), act: `send@${calls(f, "send", null).length + 1}=fail`, json: true });
  assert.deepEqual(lost.payload.entries.map((e) => [e.form, e.caught]), [["switch", true], ["classic", true], ["switch", null]]);
  assert.equal(readIn(f, "src/lib.rs"), LIB);
  assertWhole(f);
});

test("a joined Rust test whose command the session does not find shares a build in place, and stops the batch where that finds none either, as one match reaches does", (t) => {
  const f = sessionTree(t, { "src/lib.rs": LIB });
  writeFile(path.join(f.tree, ".git", "cargo"), fs.readFileSync(f.cargo, "utf8"), { mode: 0o755 });
  const mine = fakeTest({ cargo: "./.git/cargo" }, "beta", "{ 2 }");
  const both = (test) => sessionBatch(f, [
    { criterion: "AC2", file: "src/lib.rs", line: 2, find: "2", replace: "8", test },
    { criterion: "AC1", file: "src/lib.rs", line: 1, find: "ONE", replace: "TWO", test: wrapped(fakeTest(f, "alpha", "ONE + TEN")) },
  ], { config: outsideConfig(f, CONFIG + JOINS.replace("|^(?=node", '|^(?="\\S*cargo" |node')), json: true });
  const result = both(mine);
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(result.payload.entries.map((e) => [e.form, e.caught]), [["switch", true], ["switch", true]]);
  assert.deepEqual(order(f), ["open", "run", "run", "run", "close"]);
  const missing = /has no verdict, the test's command was not found \(exit 127\)/;
  for (const [test, why] of [
    [wrapped(mine), missing], [fakeTest({ cargo: "./.git/none/cargo" }, "beta", "{ 2 }"), missing],
    [fakeTest(f, "beta", "{ 7 }"), /is red with every switch off/],
  ]) {
    const stopped = both(test);
    assert.equal(stopped.code, 2, test);
    assert.match(stopped.payload.stopped, why);
  }
  assert.equal(readIn(f, "src/lib.rs"), LIB);
  assertWhole(f);
});

test("a joined check whose exit is its verdict runs in the session, a plain one stays in place, and one the runner refuses opens no session for a joined test", (t) => {
  const f = sessionTree(t);
  const exits = "  checks:\n    - match: '^(?:node \\./remote\\.cjs direct )?grep |^node --test '\n      exit: true\n";
  // The session's match leaves a check by its name, so only `joins` can bring one in.
  const body = `${through(1, exits).replace("bash -c '", "bash -c (?!.(?:node \\./remote\\.cjs direct )?grep )'")}${JOINS.replace("(?=node", "(?=grep |node")}`;
  const config = outsideConfig(f, body);
  const own = { ...THREE[0], test: checks("alpha = 1") };
  const check = (test) => ({ ...beta(test), check: true });
  for (const test of ["grep -q 'beta = 2' src/m.txt", byHand("grep -q 'beta = 2' src/m.txt")]) {
    const both = sessionBatch(f, [check(test), own], { config, json: true });
    assert.deepEqual(both.payload.entries.map((e) => [e.form, e.caught]), [["session", true], ["session", true]], both.out);
    assert.deepEqual(order(f), ["open", "run", "run", "run", "run", "close"], "never the wrapper inside its own session");
    fs.rmSync(f.calls);
  }
  // Only the wrapper by itself sets what its command is named by, so it is proven on the tree as it is there.
  writeFile(path.join(f.tree, ".git", "only"), '#!/bin/sh\nexec node check.cjs "$@"\n', { mode: 0o755 });
  const shells = outsideConfig(f, body.replace(/grep /g, () => '(?:grep |"\\$TREE)'), "shells.yaml");
  const alone = sessionBatch(f, [check('"$TREE/.git/only" "beta = 2"'), own], { config: shells, json: true });
  assert.deepEqual(alone.payload.entries.map((e) => [e.form, e.caught]), [["classic", true], ["session", true]], alone.out);
  assert.deepEqual(order(f), ["open", "run", "run", "run", "close", "direct", "direct"]);
  fs.rmSync(f.calls);
  const plain = sessionBatch(f, [check(checks("beta = 2")), own], { config, json: true });
  assert.deepEqual(plain.payload.entries.map((e) => [e.form, e.caught]), [["classic", true], ["session", true]], plain.out);
  fs.rmSync(f.calls);
  const refused = sessionBatch(f, [{ ...own, test: "node --test check.cjs", check: true }, check("grep -q 'beta = 2' src/m.txt")], { config, json: true });
  assert.deepEqual(refused.payload.entries.map((e) => e.caught), [null, true], refused.out);
  assert.deepEqual(order(f), ["direct", "direct"]);
  assertWhole(f);
});

test("a session goes to nobody while a test in place runs behind the wrapper by hand in the words joins knows, and goes on past a bare one", async (t) => {
  for (const [entry, handed, body = `${FROM}${JOINS}`] of [
    [{ ...beta(byHand("grep -q 'beta = 2' src/m.txt")), check: true }, 0], [beta(`CI=1 ${byHand(checks("beta = 2"))}`), 0],
    [{ ...beta("node check.cjs 'beta = 2'"), check: true }, 1], [beta(`CI=1 ${checks("beta = 2")}`), 1],
    [{ ...beta(byHand("grep -q 'beta = 2' src/m.txt")), check: true }, 1, FROM],
  ]) {
    const f = sessionTree(t);
    const hands = t.mock.method(turn, "handOn", () => true);
    const { result } = await behind(t, f, { more: [entry], body });
    assert.deepEqual(result.payload.entries.map((e) => [e.form, e.caught]), [["classic", true], ["session", true]], result.out.join("\n"));
    assert.equal(hands.mock.callCount(), handed, entry.test);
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
  // A --config file with a mutate section of its own has none of this one's keys.
  assert.equal(readConfig(f.tree, outsideConfig(f, CONFIG, "own.yaml")).mutate.session.joins, undefined);
  for (const [joins, what] of [["''", "a non-empty regex"], ["' '", "a non-empty regex"], ["", "a non-empty regex"],
    ["[a]", "a non-empty regex"], ["\n      a: b", "a non-empty regex"],
    ["'('", "a regex \\(.+\\)"], ["'^(?:bare )?'", "a regex that an empty test does not match, .+"]]) {
    assert.throws(() => reads(joins), { code: "BAD_CONFIG", message: new RegExp(`^mutate\\.session\\.joins in \\S+ must be ${what}\\.$`) }, joins);
  }
});
