const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

const { git, run, write } = require("./review-fixture.cjs");
const { CAUGHT_ONE, CONFIG, REVIEW, STRONG_TWO, itemSpec, mutantRepo, proposal, read, withMutants } = require("./run-review-mutants-fixture.cjs");
const { REMOTE, sessionBlock } = require("./run-mutate-session-fixture.cjs");
const { writeFile } = require("./test-write.cjs");
const { owner } = require("./run-mutate-journal.cjs");
const busy = require("./run-busy.cjs");
const jobs = require("./run-jobs.cjs");
const { closeOnce } = require("./run-mutate-session.cjs");
const { handOn, takeOver } = require("./run-record-turn.cjs");
const { reviewPath } = require("./run-review-file.cjs");

// A host session copies the tree and then waits in the machine's line, which can take hours for a
// batch of minutes. The records of two items of one tree take one such turn together: a record
// started while another item's record runs waits for it in the tree and runs next in the session
// that record leaves open, when nothing but the ledger moved since that session was opened.

const REVIEW_TWO = ".specs-inferno/intents/alpha/reviews/a-two.yaml";
const QUALITY_TWO = ".specs-inferno/intents/alpha/reviews/quality/a-two.yaml";
const HOST = `${CONFIG}mutate:\n${sessionBlock()}`;
const through = (entry) => entry.replace("test: node checks", "test: node remote.cjs direct node checks");
const TWO = "item: a-two\nverdict: clean\nfiles: [src/b.ts, checks/b.expect]\nmutants:\n" +
  through(proposal(1, { file: "src/b.ts", find: "b = 2", replace: "b = 9", expect: "checks/b.expect", says: "b reads two" }));
const ORIGINAL_A = "export const a = 1;\nexport const a2 = 2;\n";
const LEFT = /^closed the host session a record left open for the next one$/m;
const shown = (result) => result.out + result.err;
const beside = (fixture, name) => path.join(path.dirname(fixture.root), name);
const folder = (fixture) => path.join(fixture.cache, "specsmd-inferno", "app", "main");
const release = (fixture) => writeFile(beside(fixture, "release"), "");

/** Resolve once `done()` holds, within half a minute. */
async function until(done, what) {
  for (let i = 0; i < 1200; i += 1) {
    if (done()) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail(what);
}

/** Signal the process group a record job leads. */
function signal(pid, name) {
  try {
    process.kill(-pid, name);
  } catch (error) {
    assert.equal(error.code, "ESRCH");
  }
}

/** End every record job of the fixture that still runs, each by the pid its own job file names. */
function endJobs(fixture) {
  release(fixture);
  const names = fs.existsSync(folder(fixture)) ? fs.readdirSync(folder(fixture)).filter((name) => /^review-.+-job\.json$/.test(name)) : [];
  for (const job of names.map((name) => jobs.readJson(path.join(folder(fixture), name)))) if (jobs.alive(job)) signal(job.pid, "SIGKILL");
}

/** The host with a session and a pending first review of each of its two items; `act` makes the fake wrapper's calls misbehave. */
function twoReviews(t, { act = "open@1=hold", config = HOST, files = {}, two = TWO } = {}) {
  process.env.FAKE_ACT = act;
  process.env.FAKE_WATCH = "src/a.ts,src/b.ts,.specs-inferno/state.yaml";
  const fixture = mutantRepo({ config, files: { "remote.cjs": REMOTE, "checks/b.expect": "src/b.ts b = 2\n", ...files } });
  t.after(() => endJobs(fixture));
  write(fixture.root, ".specs-inferno/intents/alpha/work-items/a-two.md", itemSpec("a-two", ["b reads two"], ["src/b.ts", "checks/b.expect"]));
  git(fixture.root, ["commit", "-qam", "a-two's criterion"]);
  write(fixture.root, REVIEW, withMutants(through(CAUGHT_ONE), through(STRONG_TWO)));
  write(fixture.root, REVIEW_TWO, two);
  // The one file of its folder, which git status names without the file.
  write(fixture.root, QUALITY_TWO, "item: a-two\nverdict: clean\nfiles: [src/b.ts]\n");
  return fixture;
}

/** The wrapper's calls of `mode`, the runs of a test on the tree as it is left out. */
const calls = (fixture, mode) => (fs.existsSync(beside(fixture, "calls.log")) ? fs.readFileSync(beside(fixture, "calls.log"), "utf8") : "")
  .split("\n").filter(Boolean).map((line) => JSON.parse(line)).filter((call) => call.call === mode && !call.asIs);
const sessions = (fixture) => [calls(fixture, "open").length, calls(fixture, "close").length];
const start = (fixture, item, args = []) => run(fixture, ["review", "--item", item, "--tree", fixture.root, "--reviewer", `rev-${item}`,
  ...(item === "a-two" ? ["--quality-reviewer", "rev-q"] : []), "--detach", ...args]);
const wait = (fixture, item, minutes = "2", args = []) => run(fixture, ["review", "--item", item, "--tree", fixture.root, "--wait", "--minutes", minutes, ...args]);

/** The pid a started record names. */
function pidOf(started) {
  assert.equal(started.code, 0, shown(started));
  return Number(/^record of item \S+ started pid (\d+)$/m.exec(started.out)[1]);
}

/** Start both records, the second with `args` while the first stands in the machine's line, run `then`, and let the line move. */
async function both(fixture, then = () => {}, args = []) {
  const one = start(fixture, "a-one");
  assert.equal(one.code, 0, shown(one));
  await until(() => calls(fixture, "open").length === 1, "the first record never asked for its session");
  const two = start(fixture, "a-two", args);
  try {
    await then(two, one);
  } finally {
    release(fixture);
  }
  return two;
}

test("two records of one tree take one session of the host between them", async (t) => {
  const fixture = twoReviews(t);
  const two = await both(fixture);
  const first = wait(fixture, "a-one");
  assert.equal(first.code, 0, shown(first));
  // A record refused while the other ran is started again once it ended, as its refusal says.
  if (two.code !== 0) start(fixture, "a-two");
  const second = wait(fixture, "a-two");
  assert.equal(second.code, 0, shown(second));
  assert.match(first.out, /^mutants: 2 ran, 2 caught, 0 survived/m);
  assert.match(second.out, /^mutants: 1 ran, 1 caught, 0 survived/m);
  assert.deepEqual(sessions(fixture), [1, 1], `the second start said: ${shown(two)}`);
  assert.doesNotMatch(second.out, LEFT);
});

test("a record started while another item's record runs waits for it, runs next, and keeps out what a running record keeps out", async (t) => {
  const fixture = twoReviews(t);
  const tree = fixture.root;
  const two = await both(fixture, (started, one) => {
    const [first, second] = [pidOf(one), pidOf(started)];
    assert.match(started.out, /^it runs after the record of item a-one, in the same host session when only the ledger moves meanwhile$/m);
    const waitFor = (item) => `node \\S+/run\\.cjs review --item ${item} --wait --tree ${tree}`;
    // It reads as a running one to its wait, which names what it waits for.
    const early = wait(fixture, "a-two", "0");
    assert.equal(early.code, 4, shown(early));
    assert.match(early.out, new RegExp(`^record of item a-two still running pid ${second}, 0 min so far\nit waits its turn behind the record of item a-one\nlog `, "m"));
    assert.match(early.out, new RegExp(`^call ${waitFor("a-two")} again$`, "m"));
    assert.deepEqual(JSON.parse(wait(fixture, "a-two", "0", ["--json"]).out).waits_for, ["a-one"]);
    const head = wait(fixture, "a-one", "0");
    assert.equal(head.code, 4, shown(head));
    assert.doesNotMatch(head.out, /turn/);

    const own = `a record of item a-two is running in this tree \\(pid ${second}, started \\S+\\), waiting its turn behind the record of item a-one; wait for it: ${waitFor("a-two")}`;
    const any = `a record of item a-one is running in this tree \\(pid ${first}, started \\S+\\), with the record of item a-two behind it; wait for the last: ${waitFor("a-two")}`;
    const raced = [
      [own, "review", "--item", "a-two", "--reviewer", "rev-3", "--detach"], [any, "review", "--item", "a-two", "--reviewer", "rev-3"],
      [any, "review", "--reviewer", "rev-i", "--detach"], [any, "verify-item", "a-two"], [any, "integrate", "--item", "a-one"], [any, "gate"],
      [any, "gate", "--detach", "--supersede"],
    ];
    for (const [said, ...args] of raced) {
      const refused = run(fixture, [...args, "--tree", tree]);
      assert.equal(refused.code, 2, `${args.join(" ")}\n${shown(refused)}`);
      assert.match(refused.err, new RegExp(`^ERROR \\[RECORD_RUNNING\\] ${said}$`, "m"), args.join(" "));
    }
    // Its review file is read when its turn comes, not when it was started.
    write(tree, REVIEW_TWO, TWO.replace("b = 9", "b = 8"));
  });
  assert.equal(two.code, 0);
  assert.equal(wait(fixture, "a-one").code, 0);
  const done = wait(fixture, "a-two");
  assert.equal(done.code, 0, shown(done));
  const [first, second, third] = calls(fixture, "run");
  assert.ok(second.session === first.session && third.session === first.session, "one session served all three mutants");
  // The second record's mutant ran on the tree as it stood then: no mutant of the first in it, and the ledger its record wrote.
  assert.deepEqual([third.held["src/a.ts"], third.held["src/b.ts"]], [ORIGINAL_A, "export const b = 8;\n"]);
  assert.match(third.held[".specs-inferno/state.yaml"], /id: a-one\n(?:.*\n)*?\s*review: clean\n/);
  assert.ok(calls(fixture, "send").some((call) => call.file === QUALITY_TWO), "a new file went in by its own name");
  assert.match(read(tree, ".specs-inferno/state.yaml"), /id: a-two\n(?:.*\n)*?\s*review: clean\n/);
  assert.equal(git(tree, ["status", "--porcelain"]), "");
  assert.deepEqual(fs.readdirSync(fixture.cache, { recursive: true }).filter((rel) => /check-sessions\/.+\.json$|mutate-journal\.json$/.test(String(rel))), []);
});

test("a commit outside the ledger since the open ends the session, and the next record opens its own on the tree as it stands", async (t) => {
  const fixture = twoReviews(t);
  await both(fixture, () => {
    write(fixture.root, "docs/b.md", "landed beside the record\n");
    git(fixture.root, ["commit", "-qm", "another item's own file", "--", "docs/b.md"]);
  });
  assert.equal(wait(fixture, "a-one").code, 0);
  const second = wait(fixture, "a-two");
  assert.equal(second.code, 0, shown(second));
  assert.match(second.out, /^mutants: 1 ran, 1 caught, 0 survived/m);
  assert.deepEqual(sessions(fixture), [2, 2]);
  assert.equal(fs.readFileSync(beside(fixture, "remote/docs/b.md"), "utf8"), "landed beside the record\n");
});

test("a session that may still hold a mutant, whose host left an entry unrun, or whose batch stopped, is closed and never handed on", async (t) => {
  // The first record's fourth send puts its second file back, so the copy may keep that mutant; its first one takes the first mutant in.
  for (const [act, code, says] of [
    ["send@4=fail", 0, /^mutants: 2 ran, 2 caught/m],
    ["send@1=fail", 0, /^MUTANT 1 the send of src\/a\.ts into the session failed .* so it stays owed/m],
    ["send@2=exit143", 2, /^ERROR \[MUTATE_STOPPED\] the runner's mutants stopped: the send of src\/a\.ts ended on SIGTERM/m],
  ]) {
    const fixture = twoReviews(t, { act: `open@1=hold,${act}` });
    await both(fixture);
    const first = wait(fixture, "a-one");
    assert.equal(first.code, code, shown(first));
    assert.match(shown(first), says);
    const second = wait(fixture, "a-two");
    assert.equal(second.code, 0, shown(second));
    assert.deepEqual(sessions(fixture), [2, 2], act);
    assert.equal(calls(fixture, "run").at(-1).held["src/a.ts"], ORIGINAL_A);
  }
});

test("a send into the session it was left that fails closes it, and the record opens its own", async (t) => {
  // The first record sends four times, so the fifth send is the second record's first path of the ledger.
  const fixture = twoReviews(t, { act: "open@1=hold,send@5=fail" });
  await both(fixture);
  assert.equal(wait(fixture, "a-one").code, 0);
  const second = wait(fixture, "a-two");
  assert.equal(second.code, 0, shown(second));
  assert.match(second.out, /^mutants: 1 ran, 1 caught, 0 survived/m);
  const [one, two] = calls(fixture, "open").map((call) => call.session);
  assert.deepEqual(calls(fixture, "close").map((call) => call.session), [one, two]);
  assert.equal(calls(fixture, "run").at(-1).session, two);
});

test("a record whose config names other session commands never runs in the session it was left, and closes it by the command that belongs to it", async (t) => {
  const other = ".specs-inferno/other.yaml";
  const fixture = twoReviews(t, { files: { [other]: HOST.replace("remote.cjs close", "remote.cjs shut") } });
  await both(fixture, () => {}, ["--config", other]);
  assert.equal(wait(fixture, "a-one").code, 0);
  const second = wait(fixture, "a-two");
  assert.equal(second.code, 0, shown(second));
  const [one, two] = calls(fixture, "open").map((call) => call.session);
  assert.deepEqual([calls(fixture, "close"), calls(fixture, "shut")].map((shut) => shut.map((call) => call.session)), [[one], [two]]);
});

test("a check the host names with exit: true runs in the session the record was left, its run on the tree as it is included", async (t) => {
  const named = '  run: "node remote.cjs direct {tree} {test}"\n  checks:\n    - match: "grep -q"\n      exit: true\n';
  const check = TWO.replace(/test: .*\n/, "test: \"grep -q 'b = 2' src/b.ts\"\n    check: true\n");
  const fixture = twoReviews(t, { config: HOST.replace("mutate:\n", `mutate:\n${named}`), two: check });
  await both(fixture);
  assert.equal(wait(fixture, "a-one").code, 0);
  const second = wait(fixture, "a-two");
  assert.equal(second.code, 0, shown(second));
  assert.match(second.out, /^mutants: 1 ran, 1 caught, 0 survived/m);
  assert.deepEqual(sessions(fixture), [1, 1]);
  assert.match(calls(fixture, "run").at(-1).test, /grep -q/);
});

test("a record with no use for the session is left none, and one refused before its mutants closes the one it was left and says so", async (t) => {
  for (const [two, code, left] of [[TWO.replace("node remote.cjs direct ", ""), 0, false], [TWO.replace('find: "b = 2"', 'find: "b = 5"'), 2, true]]) {
    const fixture = twoReviews(t, { two });
    await both(fixture);
    assert.equal(wait(fixture, "a-one").code, 0);
    const second = wait(fixture, "a-two");
    assert.equal(second.code, code, shown(second));
    assert.equal(LEFT.test(shown(second)), left, shown(second));
    assert.deepEqual(sessions(fixture), [1, 1]);
  }
});

test("a waiting record that is stopped ends at once, and the one before it closes its own session", async (t) => {
  const fixture = twoReviews(t);
  await both(fixture, async (started) => {
    const pid = pidOf(started);
    signal(pid, "SIGTERM");
    await until(() => !jobs.alive({ pid }), "the waiting record never ended");
  });
  const first = wait(fixture, "a-one");
  assert.equal(first.code, 0, shown(first));
  assert.deepEqual(sessions(fixture), [1, 1]);
  const second = wait(fixture, "a-two");
  assert.equal(second.code, 2, shown(second));
  assert.match(second.out, /^record of item a-two ended without a result, so it did not finish: /m);
  assert.doesNotMatch(read(fixture.root, ".specs-inferno/state.yaml"), /id: a-two\n(?:.*\n)*?\s*review: /);
});

test("a session left to a record that was killed before it took it is closed by the next record, which opens its own", async (t) => {
  const fixture = twoReviews(t);
  let pid = 0;
  await both(fixture, (started) => {
    pid = pidOf(started);
    signal(pid, "SIGSTOP");
  });
  assert.equal(wait(fixture, "a-one").code, 0);
  assert.deepEqual(sessions(fixture), [1, 0], "the first record left its session open");
  signal(pid, "SIGKILL");
  await until(() => !jobs.alive({ pid }), "the second record never ended");
  assert.equal(start(fixture, "a-two").code, 0);
  const second = wait(fixture, "a-two");
  assert.equal(second.code, 0, shown(second));
  assert.match(second.out, LEFT);
  assert.deepEqual(sessions(fixture), [2, 2]);
});

test("a record killed in its turn leaves the next one its turn: that one closes the session, and runs on a tree that is whole", async (t) => {
  const fixture = twoReviews(t);
  await both(fixture, async (started, one) => {
    signal(pidOf(one), "SIGKILL");
    await until(() => calls(fixture, "open").length === 2, "the second record never took its turn");
  });
  const second = wait(fixture, "a-two");
  assert.equal(second.code, 0, shown(second));
  assert.match(second.out, /^closed the host session an interrupted mutate left open$/m);
  assert.match(second.out, /^mutants: 1 ran, 1 caught, 0 survived/m);
  assert.deepEqual(sessions(fixture), [2, 2]);
});

/** This process's cache is the fixture's until the test ends. */
function inCache(t, fixture) {
  const cache = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = fixture.cache;
  t.after(() => {
    if (cache === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = cache;
  });
  fs.mkdirSync(folder(fixture), { recursive: true });
}

test("the records of a tree stand in the order they started, each names those before it, and only one of another item may queue behind them", async (t) => {
  const fixture = mutantRepo();
  const tree = fixture.root;
  inCache(t, fixture);
  const started = async (name, fields) => {
    const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)", "run.cjs"], { stdio: "ignore" });
    t.after(() => child.kill("SIGKILL"));
    await until(() => jobs.alive({ pid: child.pid }), "the process never started");
    writeFile(path.join(folder(fixture), `${name}-job.json`), JSON.stringify({ pid: child.pid, started: `at ${name}`, ...fields }));
    // A start time counts in hundredths of a second.
    await new Promise((resolve) => setTimeout(resolve, 50));
    return child.pid;
  };
  const queued = (item) => () => busy.refuseRacing(tree, item);
  const pids = [await started("review-item-c", { item: "c" }), await started("review-item-b", { item: "b" }), await started("review-item-a", { item: "a" })];
  assert.deepEqual(busy.records(tree).map((entry) => [entry.pid, entry.items, entry.ahead.map((one) => one.item)]),
    [[pids[0], ["c"], []], [pids[1], ["b"], ["c"]], [pids[2], ["a"], ["c", "b"]]]);
  assert.deepEqual(busy.running(tree).map(busy.say), [
    `a record of c (pid ${pids[0]}, started at review-item-c)`,
    `a record of b (pid ${pids[1]}, started at review-item-b), waiting its turn behind the record of item c`,
    `a record of a (pid ${pids[2]}, started at review-item-a), waiting its turn behind the records of item c and item b`,
  ]);
  assert.throws(queued(), { message: /^a record of item c is .*, with the records of item b and item a behind it; wait for the last: .* --item a --wait / });
  assert.throws(queued("b"), { message: /^a record of item b is .*, waiting its turn behind the record of item c; wait for it: .* --item b --wait / });
  assert.doesNotThrow(queued("d"));
  assert.doesNotThrow(() => busy.refuseBusy(tree, "record", "d"));
  // A record in the foreground, of any item, is no part of the queue.
  assert.throws(() => busy.refuseBusy(tree, "record"), { code: "TREE_BUSY" });
  assert.equal(handOn(tree, { close: "c" }, { dir: "there", head: "h" }), false, "none of them waits for this process");
  // The queue and a step that reads the tree each refuse the other at its start, so neither waits on the other. The
  // refusal names the step alone: the records ahead are what the new one would wait for.
  assert.throws(() => busy.begin(tree, "integrate", { items: ["x"] }), { code: "RECORD_RUNNING" });
  busy.end(tree, "integrate");
  const reader = await started("integrate-item-x", { step: "integrate", items: ["x"] });
  assert.throws(() => busy.refuseBusy(tree, "record", "d"), {
    code: "TREE_BUSY", message: new RegExp(`^an integrate of x \\(pid ${reader}, started at integrate-item-x\\) reads this tree now, .*: wait for it with [^,]* --item x --wait [^,]*, then run this again$`),
  });
  const intent = await started("review-intent", {});
  assert.throws(queued("d"), { message: new RegExp(`^a record of the intent review is running in this tree \\(pid ${intent}, started at review-intent\\); wait for it: `) });
});

test("a record in its turn is not kept out by those that wait behind it, and leaves its session to the oldest of them", async (t) => {
  const fixture = mutantRepo();
  const tree = fixture.root;
  inCache(t, fixture);
  // This process is the record in its turn: it started before the two it starts now.
  const { alive } = jobs;
  t.mock.method(jobs, "alive", (job) => (job && job.pid === process.pid) || alive(job));
  const pids = [];
  for (const item of ["b", "a"]) {
    const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)", "run.cjs"], { stdio: "ignore" });
    t.after(() => child.kill("SIGKILL"));
    await until(() => alive({ pid: child.pid }), "the process never started");
    writeFile(path.join(folder(fixture), `review-item-${item}-job.json`), JSON.stringify({ pid: child.pid, item, started: "then" }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    pids.push(child.pid);
  }
  assert.throws(() => busy.refuseRacing(tree), { code: "RECORD_RUNNING" }, "a record of no job races them");
  writeFile(path.join(folder(fixture), "review-item-z-job.json"), JSON.stringify({ pid: process.pid, item: "z", started: "before" }));
  assert.doesNotThrow(() => busy.refuseRacing(tree));
  assert.doesNotThrow(() => busy.refuseBusy(tree, "record"));
  assert.equal(handOn(tree, { close: "c" }, { dir: "there", head: "h" }), true);
  assert.deepEqual(fs.readdirSync(path.join(folder(fixture), "check-sessions")), [`record-${pids[0]}.json`]);
});

test("a session goes only to a record that has a run for it, and to one whose review nobody can read yet", async (t) => {
  const fixture = mutantRepo();
  const tree = fixture.root;
  inCache(t, fixture);
  const { alive } = jobs;
  t.mock.method(jobs, "alive", (job) => (job && job.pid === process.pid) || alive(job));
  const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)", "run.cjs"], { stdio: "ignore" });
  t.after(() => child.kill("SIGKILL"));
  await until(() => alive({ pid: child.pid }), "the process never started");
  writeFile(path.join(folder(fixture), "review-item-a-one-job.json"), JSON.stringify({ pid: child.pid, item: "a-one", started: "then" }));
  writeFile(path.join(folder(fixture), "review-item-z-job.json"), JSON.stringify({ pid: process.pid, item: "z", started: "before" }));
  const review = path.join(tree, reviewPath("alpha", "a-one"));
  const handed = (match) => handOn(tree, { close: "c", match }, { dir: "there", head: "h" });
  assert.equal(handed(/^npm /), true, "its review is not written yet");
  fs.mkdirSync(path.dirname(review), { recursive: true });
  writeFile(review, `verdict: clean\nmutants:\n${proposal(1)}`);
  assert.equal(handed(/^npm /), false, "none of its tests runs in the session");
  assert.equal(handed(/^node checks\//), true);
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "recorded"]);
  writeFile(review, "verdict: clean\nmutants: []\n");
  assert.equal(handed(/^node checks\//), true, "an entry that never ran runs again");
  writeFile(review, `verdict: clean\nmutants:\n${proposal(1)}    caught: yes\n`);
  git(tree, ["commit", "-qam", "caught"]);
  writeFile(review, "verdict: clean\nmutants: []\n");
  assert.equal(handed(/^node checks\//), false, "what is caught and stands does not run again");
});

test("a record takes over the session left to it alone, with the ledger's moved paths, and never one whose copy is not the tree", (t) => {
  const fixture = mutantRepo();
  const tree = fixture.root;
  inCache(t, fixture);
  const commands = { open: "o", send: "s", run: "r", close: "c" };
  const file = path.join(folder(fixture), "check-sessions", `record-${process.pid}.json`);
  const held = [];
  const taken = (change = () => {}, hosted = commands, left = owner()) => {
    const head = git(tree, ["rev-parse", "HEAD"]);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    writeFile(file, JSON.stringify({ ...left, dir: "there", head, commands, close: "c" }));
    change();
    const got = takeOver(tree, hosted, (record) => held.push([record, fs.existsSync(file)]));
    git(tree, ["add", "-A"]);
    git(tree, ["commit", "-q", "--allow-empty", "-m", "next"]);
    return got && [got.paths, got.stale];
  };
  assert.deepEqual(taken(), [[], false]);
  assert.deepEqual(held, [[{ close: "c", dir: "there" }, true]], "the batch's journal holds it before its file goes");
  assert.equal(fs.existsSync(file), false);
  assert.deepEqual(taken(() => write(tree, ".specs-inferno/new/one.md", "x\n")), [[".specs-inferno/new/one.md"], false]);
  assert.deepEqual(taken(() => write(tree, "src/new/a b.ts", "x\n")), [["src/new/a b.ts"], true]);
  assert.deepEqual(taken(() => write(tree, "src/a.ts", "x\n")), [["src/a.ts"], true]);
  // A move names both its paths, so a file that left the code for the ledger is seen.
  assert.deepEqual(taken(() => {
    write(tree, "src/moved.ts", "one\ntwo\nthree\nfour\nfive\n");
    git(tree, ["add", "-A"]);
    git(tree, ["commit", "-qm", "to move"]);
    writeFile(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), head: git(tree, ["rev-parse", "HEAD"]) }));
    git(tree, ["mv", "src/moved.ts", ".specs-inferno/moved.ts"]);
  }), [[".specs-inferno/moved.ts", "src/moved.ts"], true]);
  for (const key of Object.keys(commands)) assert.deepEqual(taken(undefined, { ...commands, [key]: "other" }), [[], true], key);
  // The file of a process that is gone, whose pid this one has now, is no session of this one.
  assert.equal(taken(undefined, commands, { pid: process.pid, start: "1" }), null);
  fs.rmSync(file);
  assert.equal(takeOver(tree, commands, () => assert.fail("nothing to hold")), null);
});

test("a session handed on is no longer the batch's to close, in its journal either", () => {
  const held = [];
  const hs = { started: true, lost: null, verdicts: new Map([[1, { caught: true }]]), env: { INFERNO_SESSION: "there" }, head: "h", hosted: {},
    session: { tree: "tree", hold: (record) => held.push(record) }, turn: { handOn: (...args) => held.push(args) > 0 } };
  assert.deepEqual(closeOnce(hs, true), {});
  assert.deepEqual(held, [["tree", {}, { dir: "there", head: "h" }], null]);
});
