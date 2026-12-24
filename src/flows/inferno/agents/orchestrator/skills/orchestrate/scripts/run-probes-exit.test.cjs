const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { inPlace } = require("./run-check-exit.cjs");
const { hostWrapper } = require("./run-check-exit-fixture.cjs");
const { frontier } = require("./run-frontier.cjs");
const { fixture, item, run } = require("./run-frontier-fixture.cjs");
const { readConfig } = require("./run-lib.cjs");
const { probes, replayDiagnosis, replayErrors } = require("./run-probes.cjs");
const { tempDir } = require("./test-temp.cjs");
const { writeFile } = require("./test-write.cjs");

// A probe is a measurement, so what it printed decides it, not how it exited. `grep -c X file`
// prints 0 and exits 1 when nothing matches: a plan that says `shows: "0"` was reported as drift
// and the orchestrator read the drift by hand to tell it from a moved tree. A command that never
// answered still never reads as planned: it printed nothing, ran out of time (124), could not
// start (125 to 127), ended fatally or by a signal (128 and up). What it printed is both streams,
// as the log records them, so an error line on either one is output that differs from the plan.

const intent = (id, kind, items) => `  - id: ${id}
    title: "${id}"
    status: pending
    base_branch: main
    depends_on_intents: []
    work_items:
${items
  .map(
    (entry) => `      - id: ${entry}
        title: "${entry}"
        kind: ${kind}
        complexity: low
        status: pending
        depends_on: []`
  )
  .join("\n")}`;

const STATE = `project:
  name: demo
intents:
${intent("count", "behavior", ["c-zero", "c-plain", "c-ended", "c-silent", "c-moved", "c-long"])}
${intent("diag", "ui", ["d-count", "d-killed"])}
${intent("wrap", "ui", ["w-wrapped"])}
${intent("place", "ui", ["p-named", "p-own"])}
${intent("lone", "ui", ["l-stale"])}
`;

const ENDED = [124, 125, 126, 127, 128, 137];
const LONG = "0".repeat(300);
const CLIPPED = `${"0".repeat(120)}...`;
const COUNT = "grep -c absent src/board/tile.css";
const BUILD = "echo build ${WRAPPED:-bare}";

// Two lines on two streams, the last without a line end, as a browser probe may print.
const NAMED = "echo top 12 >&2; printf 'foot 104'";
const NAMED_SHOWS = "top 12\\nfoot 104";

const probe = (id, probes) => item({ id, intent: "count", editable: ["src/board/tile.css"], probes });
const corrective = (id, editable, diagnosis, extra = {}) =>
  item({
    id,
    intent: "diag",
    kind: "ui",
    description: "The board is broken at 960px because the shelf foot is too tall.",
    editable: [editable],
    diagnosis: { claim: "the shelf foot adds 104 px", ...diagnosis },
    ...extra,
  });

const ITEMS = {
  "count/c-zero": probe("c-zero", [
    { run: COUNT, shows: "0" },
    { run: "test -f src/board/tile.ts", shows: "" },
  ]),
  "count/c-plain": probe("c-plain", [
    { run: "echo src/board/tile.css | xargs grep -c absent", shows: "0" },
    { run: "echo 0; exit 2", shows: "0" },
    { run: "echo 0; exit 123", shows: "0" },
    { run: "printf %0300d 0; exit 1", shows: LONG },
  ]),
  "count/c-ended": probe(
    "c-ended",
    ENDED.map((code) => ({ run: `echo 0; exit ${code}`, shows: "0" }))
  ),
  "count/c-silent": probe("c-silent", [{ run: "grep -n absent src/board/tile.css", shows: "" }]),
  "count/c-moved": probe("c-moved", [
    { run: "grep -c radius src/board/tile.css", shows: "9" },
    { run: "echo 7; echo no such file >&2; exit 1", shows: "8" },
    { run: "echo 0; echo no such file >&2; exit 2", shows: "0" },
    { run: "echo 0; echo no such file; exit 1", shows: "0" },
    { run: "echo 0; echo no such file >&2", shows: "0" },
  ]),
  "count/c-long": probe("c-long", [
    { run: "printf %0300d 0", shows: "1" },
    { run: "printf %0300d 0; exit 1", shows: "1" },
  ]),
  "diag/d-count": corrective("d-count", "src/board/tile.css", { probe: COUNT, shows: "0" }),
  "diag/d-killed": corrective("d-killed", "src/board/tile.ts", { probe: "echo 9; kill -9 $$", shows: "9" }),
  "wrap/w-wrapped": corrective(
    "w-wrapped",
    "src/board/tile.css",
    { probe: BUILD, shows: "build wrapped" },
    { intent: "wrap", probes: [{ run: BUILD, shows: "build bare" }] }
  ),
  "place/p-named": corrective("p-named", "src/board/tile.css", { probe: NAMED, shows: NAMED_SHOWS },
    { intent: "place", probes: [{ run: "printf 'foot 104'", shows: "foot 104" }] }),
  "place/p-own": corrective("p-own", "src/board/tile.ts", { probe: "sleep 2; echo 104", shows: "104" }, { intent: "place" }),
  "lone/l-stale": corrective("l-stale", "src/board/tile.ts", { probe: "echo 9", shows: "8" }, { intent: "lone" }),
};

const tree = () => fixture({ state: STATE, items: ITEMS });
const lines = (out) => out.split("\n").filter(Boolean);
const json = (fixtureTree, id) => JSON.parse(run(fixtureTree, ["probes", id, "--json"]).out);

test("a count probe that prints what it shows and exits 1 is no drift", () => {
  const fixtureTree = tree();
  const result = run(fixtureTree, ["probes", "c-zero"]);
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(lines(result.out), [`probe ok c-zero ${COUNT}`, "probe ok c-zero test -f src/board/tile.ts"]);
  const payload = json(fixtureTree, "c-zero");
  assert.equal(payload.ok, true);
  assert.deepEqual(payload.probes, [
    { run: COUNT, shows: "0", got: "0", ok: true },
    { run: "test -f src/board/tile.ts", shows: "", got: "", ok: true },
  ]);
});

test("a plain non-zero exit up to 123 counts when the output is what the plan shows", () => {
  const fixtureTree = tree();
  const result = run(fixtureTree, ["probes", "c-plain"]);
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(lines(result.out), [
    "probe ok c-plain echo src/board/tile.css | xargs grep -c absent",
    "probe ok c-plain echo 0; exit 2",
    "probe ok c-plain echo 0; exit 123",
    "probe ok c-plain printf %0300d 0; exit 1",
  ]);
  assert.equal(json(fixtureTree, "c-plain").probes[3].got, CLIPPED);
});

test("a command that timed out, never started, ended fatally or by a signal is drift though it printed the plan", () => {
  const fixtureTree = tree();
  const result = run(fixtureTree, ["probes", "c-ended"]);
  assert.equal(result.code, 2, result.out + result.err);
  assert.deepEqual(
    lines(result.out),
    ENDED.map((code) => `drift c-ended echo 0; exit ${code} expected 0 got exit ${code}, printed 0`)
  );
  const payload = json(fixtureTree, "c-ended");
  assert.equal(payload.ok, false);
  assert.deepEqual(payload.probes[0], { run: "echo 0; exit 124", shows: "0", got: "exit 124, printed 0", ok: false });
});

test("a failed command that printed nothing is drift, even against a plan that shows nothing", () => {
  const fixtureTree = tree();
  const result = run(fixtureTree, ["probes", "c-silent"]);
  assert.equal(result.code, 2, result.out + result.err);
  assert.deepEqual(lines(result.out), [
    "drift c-silent grep -n absent src/board/tile.css expected  got exit 1, printed nothing",
  ]);
  assert.equal(json(fixtureTree, "c-silent").probes[0].got, "exit 1, printed nothing");
});

test("the drift line names the exit beside what a failed command printed, and keeps its shape for a plain drift", () => {
  const fixtureTree = tree();
  const result = run(fixtureTree, ["probes", "c-moved"]);
  assert.equal(result.code, 2, result.out + result.err);
  assert.deepEqual(result.out.trim().split("\n"), [
    "drift c-moved grep -c radius src/board/tile.css expected 9 got 2",
    "drift c-moved echo 7; echo no such file >&2; exit 1 expected 8 got exit 1, printed 7",
    "no such file",
    "drift c-moved echo 0; echo no such file >&2; exit 2 expected 0 got exit 2, printed 0",
    "no such file",
    "drift c-moved echo 0; echo no such file; exit 1 expected 0 got exit 1, printed 0",
    "no such file",
    "drift c-moved echo 0; echo no such file >&2 expected 0 got 0",
    "no such file",
  ]);
  assert.deepEqual(
    json(fixtureTree, "c-moved").probes.map((entry) => entry.got),
    ["2", "exit 1, printed 7\nno such file", "exit 2, printed 0\nno such file", "exit 1, printed 0\nno such file", "0\nno such file"]
  );
});

test("what a probe printed is clipped, whether it exited 0 or failed", () => {
  const fixtureTree = tree();
  const result = run(fixtureTree, ["probes", "c-long"]);
  assert.equal(result.code, 2, result.out + result.err);
  assert.deepEqual(lines(result.out), [
    `drift c-long printf %0300d 0 expected 1 got ${CLIPPED}`,
    `drift c-long printf %0300d 0; exit 1 expected 1 got exit 1, printed ${CLIPPED}`,
  ]);
});

test("a diagnosis whose count prints what it shows and exits 1 holds, in probes and in the frontier", () => {
  const fixtureTree = tree();
  const probes = run(fixtureTree, ["probes", "d-count"]);
  assert.equal(probes.code, 0, probes.out + probes.err);
  assert.deepEqual(lines(probes.out), [`diagnosis ok d-count ${COUNT}`]);
  assert.deepEqual(json(fixtureTree, "d-count").diagnosis, { command: COUNT, shows: "0", got: "0", ok: true });
  const frontier = run(fixtureTree, ["frontier", "diag"]);
  assert.equal(frontier.code, 0, frontier.out + frontier.err);
  assert.match(frontier.out, /^ready d-count /m);
});

test("a diagnosis killed by a signal is drift though it printed what it shows, and the line names the signal", () => {
  const fixtureTree = tree();
  const probes = run(fixtureTree, ["probes", "d-killed"]);
  assert.equal(probes.code, 2, probes.out + probes.err);
  assert.deepEqual(lines(probes.out), ["drift d-killed diagnosis echo 9; kill -9 $$ expected 9 got signal SIGKILL, printed 9"]);
  assert.deepEqual(json(fixtureTree, "d-killed").diagnosis, {
    command: "echo 9; kill -9 $$",
    shows: "9",
    got: "signal SIGKILL, printed 9",
    ok: false,
  });
  const frontier = run(fixtureTree, ["frontier", "diag"]);
  const invalid = lines(frontier.out).filter((line) => line.startsWith("INVALID"));
  assert.deepEqual(invalid, [
    "INVALID d-killed: diagnosis probe echo 9; kill -9 $$ expected 9 got signal SIGKILL, printed 9. " +
      "Measure the cause again on this tree and plan the fix at what it shows.",
  ]);
  assert.doesNotMatch(frontier.out, /^ready d-killed /m);
});

const CACHE_HOME = process.env.XDG_CACHE_HOME;

/** This process keeps its state beside the fixture for one test, as a call of its own process does; the receipts of `probes` in it. */
function cacheBeside(t, root) {
  const cache = path.join(path.dirname(root), "cache");
  process.env.XDG_CACHE_HOME = cache;
  t.after(() => {
    if (CACHE_HOME === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = CACHE_HOME;
  });
  return () => (fs.existsSync(cache) ? fs.readdirSync(cache, { recursive: true }).filter((name) => /probes\/[^/]+\.txt$/.test(name)) : []);
}

test("a diagnosis goes bare through the build wrapper, while a probe keeps its own cap and never queues", (t) => {
  const fixtureTree = tree();
  const bin = tempDir("inferno-probe-wrapper-");
  const wrapper = path.join(bin, "claude-build");
  writeFile(wrapper, '#!/bin/sh\n[ "$1" = "--" ] && shift\nWRAPPED=wrapped exec "$@"\n');
  fs.chmodSync(wrapper, 0o755);
  const original = process.env.PATH;
  process.env.PATH = `${bin}${path.delimiter}${original}`;
  t.after(() => {
    process.env.PATH = original;
  });
  cacheBeside(t, fixtureTree.root);
  const result = probes("w-wrapped", { tree: fixtureTree.root });
  assert.deepEqual(result.out, [`probe ok w-wrapped ${BUILD}`, `diagnosis ok w-wrapped ${BUILD}`]);
  assert.equal(result.exit, 0);
});

// A host whose sessions run where heavy work must not run names its heavy probes under
// `mutate.checks` with exit: true. Such a diagnosis probe goes through the host's wrapper, which
// prints lines of its own, so what the probe printed is the text between the two markers.

/** The fixture tree with the host's wrapper beside it and \`body\` as its config; \`set\` holds for one test. */
function placed(t, body, set = {}) {
  const fixtureTree = tree();
  const host = hostWrapper(path.dirname(fixtureTree.root));
  const config = path.join(path.dirname(fixtureTree.root), "host.yaml");
  writeFile(config, body(host));
  const saved = { ...process.env };
  t.after(() => {
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
  });
  Object.assign(process.env, { WRAP_LOG: host.log, ...set });
  return { tree: fixtureTree.root, config, host, receipts: cacheBeside(t, fixtureTree.root) };
}

const CHECKS = "  checks:\n    - match: 'foot 104'\n      exit: true\n";
const verified = ({ wrap }) => `mutate:\n  run: "WRAP_AS=mutate sh ${wrap} {tree} {test}"\n${CHECKS}verification:\n  run: "WRAP_AS=verify sh ${wrap} {tree} {test}"\n`;
const mutated = ({ wrap }) => `mutate:\n  run: "WRAP_AS=mutate sh ${wrap} {tree} {test}"\n${CHECKS}`;

test("a named diagnosis probe goes through the host's wrapper and still equals what it shows, while a probes entry stays here", (t) => {
  for (const [body, by] of [[verified, "verify"], [mutated, "mutate"]]) {
    const f = placed(t, body);
    const result = probes("p-named", { tree: f.tree, config: f.config });
    assert.equal(result.exit, 0, result.out.join("\n"));
    assert.deepEqual(result.out, ["probe ok p-named printf 'foot 104'", `diagnosis ok p-named ${NAMED}`]);
    assert.deepEqual(f.host.ran(), [`${by} ${f.tree}`], "the diagnosis alone, through verification.run first");
    assert.equal(f.receipts().length, 1);
    const given = frontier("place", { tree: f.tree, config: f.config });
    assert.deepEqual(given.payload.ready.map((entry) => entry.id), ["p-named", "p-own"], given.out.join("\n"));
    assert.equal(f.host.ran().length, 2);
  }
});

test("the journal names a placed probe by the command the host runs, never by the lines around it", (t) => {
  const f = placed(t, mutated);
  const dir = path.dirname(f.tree);
  const result = run({ root: f.tree, dir }, ["probes", "p-named", "--config", f.config]);
  assert.equal(result.code, 0, result.out + result.err);
  const [journal] = fs.readdirSync(path.join(dir, "cache"), { recursive: true }).filter((name) => /journal\/[^/]+\.jsonl$/.test(name));
  const commands = JSON.parse(fs.readFileSync(path.join(dir, "cache", journal), "utf8").trim().split("\n").pop()).checks.map((check) => check.command);
  const [diagnosis] = commands.filter((command) => command.includes(f.host.wrap));
  assert.match(diagnosis, /foot 104/);
  assert.deepEqual(commands.filter((command) => command.includes("inferno-check")), []);
});

test("a named probe whose wrapper failed or refused never answered, whatever the wrapper printed or ended with", (t) => {
  const ended = (code, said) => `no answer, the host's wrapper ended before the command did (exit ${code}), printed wrapper: syncing the tree\n${said}`;
  const refused = "wrapper: REFUSED no machine is free";
  for (const [set, got] of [
    [{ WRAP_FAILS: "255" }, ended(255, "connection lost")],
    [{ WRAP_FAILS: "0", WRAP_SAYS: "foot 104" }, ended(0, "foot 104")],
    [{ WRAP_FAILS: "75", WRAP_SAYS: refused }, `no answer, refused by the host's wrapper (exit 75): ${refused}, printed wrapper: syncing the tree\n${refused}`],
  ]) {
    const f = placed(t, (host) => `${mutated(host)}verification:\n  refused: '^wrapper: REFUSED '\n`, set);
    const result = probes("p-named", { tree: f.tree, config: f.config });
    assert.equal(result.exit, 2, result.out.join("\n"));
    assert.equal(result.payload.diagnosis.ok, false);
    assert.equal(result.payload.diagnosis.got, got);
    assert.deepEqual(f.receipts(), [], "nothing was measured, so dispatch-log asks for the probes again");
    const errors = replayErrors(f.tree, [{ id: "p-named", diagnosis: { claim: "the foot is 104 px", probe: NAMED, shows: "top 12\nfoot 104" } }], { config: readConfig(f.tree, f.config) });
    assert.equal(errors.length, 1);
    assert.match(errors[0], /got no answer, .*Nothing was measured: run the same command again once that machine answers\.$/s);
    assert.doesNotMatch(errors[0], /Measure the cause again/);
  }
});

test("a named probe written behind the wrapper by hand runs as written, and one a kill ended there is named by its exit", (t) => {
  const f = placed(t, mutated);
  const config = readConfig(f.tree, f.config);
  const notes = [];
  const replay = (probe, shows) => replayDiagnosis(f.tree, { id: "p-named", diagnosis: { claim: "x", probe, shows } }, { config, notes });
  const limit = inPlace.seconds;
  t.after(() => {
    inPlace.seconds = limit;
  });
  inPlace.seconds = -1;
  const byHand = `WRAP_AS=mutate sh ${f.host.wrap} . 'echo foot 104'`;
  assert.deepEqual(replay(byHand, "wrapper: syncing the tree\nfoot 104\nwrapper: the run ended"),
    { command: byHand, shows: "wrapper: syncing the tree\nfoot 104\nwrapper: the run ended", got: "wrapper: syncing the tree\nfoot 104\nwrapper: the run ended", ok: true });
  assert.deepEqual(f.host.ran(), ["mutate ."], "one call of the wrapper, as written");
  assert.deepEqual(notes, [], "it ran on the host's machine, however long it took");
  assert.equal(replay("echo here", "here").ok, true);
  assert.equal(notes.length, 1, "a probe that ran here is held to the limit");
  process.env.WRAP_FAILS = "137";
  assert.equal(replay("echo foot 104", "foot 104").got, "exit 137, printed wrapper: syncing the tree\nconnection lost");
});

test("a diagnosis probe that ran here past the limit is named, by probes and by the frontier, and its item is dispatched all the same", (t) => {
  const f = placed(t, mutated);
  const limit = inPlace.seconds;
  t.after(() => {
    inPlace.seconds = limit;
  });
  const slow = /^sleep 2; echo 104 ran \d+ s on this machine: name it under mutate\.checks with exit: true$/;
  const named = (out) => out.filter((line) => / on this machine: /.test(line));
  assert.deepEqual(named(probes("p-own", { tree: f.tree, config: f.config }).out), [], "two seconds are under the minute");
  inPlace.seconds = 1;
  const result = probes("p-own", { tree: f.tree, config: f.config });
  assert.equal(result.exit, 0, result.out.join("\n"));
  assert.equal(result.out[0], "diagnosis ok p-own sleep 2; echo 104");
  assert.match(result.out[1], slow);
  const given = frontier("place", { tree: f.tree, config: f.config });
  assert.ok(given.payload.dispatch.includes("p-own"), given.out.join("\n"));
  assert.equal(named(given.out).length, 1, "the named probe ran elsewhere");
  assert.match(named(given.out)[0], slow);
  inPlace.seconds = -1;
  const held = frontier("lone", { tree: f.tree, config: f.config });
  assert.equal(held.exit, 2, "its only item's probe is stale");
  assert.match(held.out.join("\n"), /^INVALID l-stale: [^\n]*\necho 9 ran \d+ s on this machine: /, "the line stands beside the refusal");
});
