const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

const { CONFIG, STATE, repo, run } = require("./run-fixture.cjs");
const { NEW, commit, finding, onRecord, parcel, say } = require("./run-review-decided-fixture.cjs");
const { currentRecords } = require("./run-dispatch.cjs");
const { nextLine } = require("./run-review.cjs");
const { oracleAsks, oracleRoute } = require("./run-oracle-route.cjs");
const { repoMark } = require("./run-state-dir.cjs");
const { tempDir } = require("./test-temp.cjs");
const { writeFile } = require("./test-write.cjs");

// --- the first ask runs on the pin, the same question once more at max --------------------------

test("the first ask runs at the model and effort of the config, with the defaults", () => {
  const agent = "specsmd-inferno-oracle";
  assert.deepEqual(oracleRoute({}), { agent, model: "claude-opus-5-6", effort: "xhigh" });
  assert.deepEqual(oracleRoute({ roles: { oracle: { model: "pinned", effort: "high" } } }), { agent, model: "pinned", effort: "high" });
  // models.oracle names the model ahead of the role's pin, as it does for every role.
  assert.equal(oracleRoute({ models: { oracle: "model-oracle" }, roles: { oracle: { model: "pinned" } } }).model, "model-oracle");
  assert.equal(oracleRoute({ models: { oracle: "  " } }).model, "claude-opus-5-6");
});

test("the second ask keeps the agent and the model and runs at max", () => {
  const config = { models: { oracle: "model-oracle" }, roles: { oracle: { effort: "high" } } };
  assert.deepEqual(oracleRoute(config, true), { agent: "specsmd-inferno-oracle", model: "model-oracle", effort: "max" });
});

test("on Codex the spawned agent's pin wins over a dispatch, so both asks run on it", () => {
  const codex = { host: "codex", models: { oracle: "unread" }, roles: { oracle: { model: "codex-top", reasoning_effort: "high" } } };
  for (const again of [false, true]) {
    assert.deepEqual(oracleRoute(codex, again), { agent: "specsmd_inferno_oracle", model: "codex-top", effort: "high" });
    assert.deepEqual(oracleRoute({ host: "codex" }, again), { agent: "specsmd_inferno_oracle", model: "gpt-6-astra", effort: "xhigh" });
  }
});

// --- run.cjs dispatch-log is where an ask is routed and logged -----------------------------------

const CODEX = ".specs-inferno/config.codex.yaml";
const PINNED = `${CONFIG}roles:\n  oracle: {model: model-oracle, effort: high}\n`;
const ask = (fixture, extra = [], item = "a-one") => run(fixture, ["dispatch-log", "alpha", "--tier", "oracle", ...(item ? ["--item", item] : []), ...extra]);
const asked = (fixture, extra, item) => {
  const result = ask(fixture, [...(extra || []), "--json"], item);
  assert.equal(result.code, 0, result.out + result.err);
  return JSON.parse(result.out);
};
const logLines = (file) => fs.readFileSync(file, "utf8").split("\n").filter(Boolean);
/** The mark every line of the log ends on (run-dispatch-log.cjs). */
const MARK = (fixture) => `repo=${repoMark(fixture.root)}`;
const refused = (result, code, pattern) => {
  assert.equal(result.code, code, result.out + result.err);
  assert.match(result.err, pattern);
};
const HELD = /goes with both answers to the user, or to the session the host puts above this one, and the item is held while the rest builds/;

/** `read` run on the fixture's own cache, as a script of its host reads it. */
function onCache(fixture, read) {
  const old = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = fixture.cache;
  try {
    return read();
  } finally {
    if (old === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = old;
  }
}

test("a first ask prints the pin, and the same question once more prints max and logs the ask it repeats", () => {
  const fixture = repo({ config: PINNED });
  const printed = ask(fixture);
  assert.match(printed.out, /^oracle first ask: dispatch specsmd-inferno-oracle model model-oracle effort high$/m);
  const id = /^dispatch (\S+)$/m.exec(printed.out)[1];
  assert.match(printed.out, /^describe a-one - oracle$/m, "no builder took the item yet");
  const second = ask(fixture, ["--again", id]);
  assert.equal(second.code, 0, second.out + second.err);
  assert.match(second.out, /^oracle second ask: dispatch specsmd-inferno-oracle model model-oracle effort max$/m);
  const [first, again] = logLines(/-> (\S+\.log)$/m.exec(second.out)[1]).map((line) => line.split("\t"));
  assert.deepEqual(first.slice(1, 7), ["alpha", "a-one", "oracle", "specsmd-inferno-oracle", "", id]);
  assert.deepEqual(again.slice(1, 6), ["alpha", "a-one", "oracle", "specsmd-inferno-oracle", ""]);
  assert.deepEqual([first.slice(7), again.slice(7)], [[MARK(fixture)], [`again=${id}`, MARK(fixture)]]);
});

test("a pin reads the same as an inline map and as a block, comment and quotes included", () => {
  for (const oracle of ['{model: "model-oracle", effort: high,}  # the pin', "\n    model: model-oracle\n    effort: high"]) {
    const { model, effort } = asked(repo({ config: `${CONFIG}roles:\n  oracle: ${oracle}\n` }));
    assert.deepEqual([model, effort], ["model-oracle", "high"], oracle);
  }
  assert.equal(asked(repo({ config: `${CONFIG}roles:\n  oracle: {high}\n` })).effort, "xhigh", "a value that is no map pins nothing");
});

test("on Codex an inline entry that names another role's agent is refused like a block one", () => {
  const fixture = repo();
  writeFile(path.join(fixture.root, CODEX), "host: codex\nroles:\n  oracle: {agent: specsmd_inferno_planner, model: codex-top}\n");
  refused(ask(fixture, ["--config", CODEX]), 2, /BAD_CONFIG.*roles\.oracle\.agent/);
});

test("a third ask of one question is refused with the words about the user, whichever of the two asks it names", () => {
  const fixture = repo();
  const first = asked(fixture);
  const second = asked(fixture, ["--again", first.dispatch_id]);
  assert.equal(second.effort, "max");
  refused(ask(fixture, ["--again", first.dispatch_id]), 2, HELD);
  refused(ask(fixture, ["--again", second.dispatch_id]), 2, HELD);
  assert.equal(logLines(first.log).length, 2, "a refused ask leaves no line");
});

test("an item with an ask on record gets no other one until the call says what it is", () => {
  const fixture = repo();
  const first = asked(fixture);
  refused(ask(fixture), 2, new RegExp(`the oracle was asked about a-one already, so say what this ask is: pass --again ${first.dispatch_id} when the same question came back, --new "<what differs>" when it is another`));
  refused(ask(fixture, ["--new", " "]), 2, /was asked about a-one already/);
  assert.equal(asked(fixture, [], "a-two").effort, "xhigh", "another item is another question");
  const other = asked(fixture, ["--new", "the rounding,\n not the label"]);
  assert.equal(other.effort, "xhigh", "another question is a first ask");
  assert.deepEqual(other.line.split("\t").slice(7), ["new=the rounding, not the label", MARK(fixture)]);
  const again = asked(fixture, ["--again", other.dispatch_id]);
  assert.equal(again.effort, "max");
  const spent = ask(fixture);
  refused(spent, 2, HELD);
  assert.match(spent.err, /pass --new "<what differs>" when it is another; the same question once more goes/);
  assert.doesNotMatch(spent.err, /--again/, "a call that is refused is never the one named");
});

test("an ask at plan time names no item, so only --again tells a second ask from a first", () => {
  const fixture = repo();
  const first = asked(fixture, [], null);
  assert.equal(first.describe, "intent alpha oracle");
  assert.equal(asked(fixture, [], null).effort, "xhigh");
  assert.equal(asked(fixture, ["--again", first.dispatch_id], null).effort, "max");
  refused(ask(fixture, ["--again", first.dispatch_id], null), 2, HELD);
});

test("a second ask that names no item is logged for the item of the first", () => {
  const fixture = repo();
  const second = asked(fixture, ["--again", asked(fixture).dispatch_id], null);
  assert.equal(second.line.split("\t")[2], "a-one");
});

test("--again names an oracle ask on record, and never goes with --new", () => {
  const fixture = repo();
  const builder = JSON.parse(run(fixture, ["dispatch-log", "alpha", "--item", "a-one", "--tier", "cheap", "--agent", "builder", "--json"]).out);
  refused(ask(fixture, ["--again", "no-such-dispatch"]), 2, /no oracle dispatch no-such-dispatch in \S+alpha\.log/);
  refused(ask(fixture, ["--again", builder.dispatch_id]), 2, /no oracle dispatch /);
  refused(ask(fixture, ["--again", ""], null), 1, /BAD_ARGS.*--again names the dispatch id/);
  const first = asked(fixture);
  refused(ask(fixture, ["--again", first.dispatch_id, "--new", "the rounding"]), 1, /BAD_ARGS.*never both/);
  refused(ask(fixture, [], "a-nine"), 2, /ITEM_NOT_FOUND/);
  assert.equal(logLines(first.log).length, 2);
});

test("on Codex the second ask runs on the pin, once", () => {
  const fixture = repo();
  writeFile(path.join(fixture.root, CODEX), "host: codex\nroles:\n  oracle: {model: codex-top, reasoning_effort: high}\n");
  const first = asked(fixture, ["--config", CODEX]);
  const second = asked(fixture, ["--config", CODEX, "--again", first.dispatch_id]);
  for (const one of [first, second]) assert.deepEqual([one.agent, one.model, one.effort], ["specsmd_inferno_oracle", "codex-top", "high"]);
  refused(ask(fixture, ["--config", CODEX, "--again", second.dispatch_id]), 2, HELD);
});

test("a dispatch is an oracle ask by its tier or by its agent", () => {
  const fixture = repo();
  const args = ["dispatch-log", "alpha", "--item", "a-one", "--tier", "escalate", "--agent", "specsmd_inferno_oracle", "--json"];
  assert.equal(JSON.parse(run(fixture, args).out).line.split("\t")[3], "oracle");
  refused(run(fixture, args), 2, /was asked about a-one already/);
});

test("a log line the graded routes wrote still counts as the ask it was, a retry as the second", () => {
  const fixture = repo();
  const { log } = asked(fixture, [], "a-two");
  const old = (id, ...fields) => writeFile(log, `${fs.readFileSync(log, "utf8")}${["2026-12-01T00:00:00Z", "alpha", "a-one", "oracle", "specsmd-inferno-oracle", "", id, ...fields].join("\t")}\n`);
  old("d-old", "route=normal", "impact=low", "complexity=low", "impact_rubric=one item", "complexity_rubric=one reading");
  const one = (id) => onCache(fixture, () => oracleAsks(fixture.root, "alpha")).find((entry) => entry.id === id);
  assert.deepEqual(one("d-old"), { time: "2026-12-01T00:00:00Z", id: "d-old", item: "a-one", again: null, spent: false });
  refused(ask(fixture), 2, /pass --again d-old when/);
  old("d-retry", "route=hard", "impact=low", "complexity=high", "retry=d-old");
  assert.deepEqual([one("d-old").spent, one("d-retry").again, one("d-retry").spent], [true, "d-old", true]);
  refused(ask(fixture, ["--again", "d-old"]), 2, HELD);
});

test("an ask about an old intent refuses --sweep before anything is logged, and one about a new intent goes out", () => {
  const sweep = ["--sweep", "name"];
  const fixture = repo({ config: PINNED });
  for (const item of ["a-one", null]) {
    refused(ask(fixture, sweep, item), 2, /\[OLD_RULES\] dispatch-log alpha --tier oracle takes no --sweep: alpha runs rules: old, .* Nothing is recorded: run the call again without/);
  }
  assert.deepEqual(onCache(fixture, () => oracleAsks(fixture.root, "alpha")), []);
  assert.equal(logLines(asked(fixture).log).length, 1);
  asked(repo({ config: PINNED, state: NEW }), sweep);
});

test("an oracle ask takes no baseline, so the builder's dispatch record stays current", () => {
  const fixture = repo();
  const builder = JSON.parse(run(fixture, ["dispatch-log", "alpha", "--item", "a-one", "--tier", "cheap", "--agent", "builder", "--json"]).out);
  const oracle = asked(fixture);
  assert.notEqual(oracle.dispatch_id, builder.dispatch_id);
  assert.equal(oracle.describe, `a-one ${builder.dispatch_id.slice(0, 8)} oracle`, "its handle names the dispatch the item is built under");
  assert.deepEqual(onCache(fixture, () => currentRecords(fixture.root).map((record) => record.dispatchId)), [builder.dispatch_id]);
});

// --- the review ladder's line names the call the log takes ----------------------------------------

const REPEATED = STATE.replace(
  "        complexity: low\n        status: pending\n",
  "        complexity: low\n        status: pending\n        review: fix\n        review_commit: abc1234\n" +
    "        review_tier: strong\n        review_rejections: 1\n        review_weight: repeat\n",
);

test("the ladder's oracle line says how to ask again once the log holds an ask for the item", () => {
  const fixture = repo({ state: REPEATED });
  const line = () => run(fixture, ["frontier", "alpha"]).out.split("\n").find((one) => one.startsWith("next oracle "));
  assert.match(line(), /ask it about a-one with every finding so far, for the rule .* proves it; a clause/, "a first ask needs no flag");
  asked(fixture, [], "a-two");
  assert.doesNotMatch(line(), /--again|--new/, "an ask about another item is none about this one");
  const first = asked(fixture);
  assert.ok(line().includes(`, with --again ${first.dispatch_id} when the same question came back, --new "<what differs>" when it is another; a clause`), line());
  asked(fixture, ["--again", first.dispatch_id]);
  assert.match(line(), HELD);
  assert.doesNotMatch(line(), /--again/);
});

test("the ladder's line reads no log where it is given no tree, nor in a tree outside git", () => {
  const item = { complexity: "low", review: "fix", review_tier: "strong", review_misses: 1, review_weight: "repeat" };
  assert.equal(nextLine("a-one", item, {}, { tree: tempDir("inferno-oracle-"), intent: "alpha" }), nextLine("a-one", item, {}));
});

// --- an intent planned under the new rules: an answer that leaves the decision out is the same ask --------------

test("an ask about an item whose decision is owed, and that was asked about since its review, is the same ask and spends none", () => {
  for (const [flow, same] of [["0.1.86", true], ["0.1.85", false]]) {
    const h = parcel({ state: NEW.replace("0.1.86", flow), spec: { input: "program", form: {} } });
    const first = h.ask();
    assert.equal(first.code, 0, first.all);
    const ids = () => onCache(h.fixture, () => oracleAsks(h.tree, "alpha").map((ask) => ask.id));
    onRecord(h.tree, { weight: "repeat", findings: [finding({ repeat: "true" })], at: new Date().toISOString() });
    const later = h.ask("--new", "the repeat of round 2");
    assert.equal(later.code, 0, `the first ask of a later round: ${later.all}`);
    const [, id] = ids();
    if (!same) {
      assert.equal(h.ask("--new", "the same once more").code, 0, "an old intent asks as it did");
      refused(h.ask(), 2, /the oracle was asked about a-one already, so say what this ask is: pass --again/);
      continue;
    }
    for (const extra of [["--new", "the same once more"], []]) {
      const sent = h.ask(...extra);
      refused(sent, 2, /\[ORACLE_ROUTE\] this is the same ask: send the answer back to the same oracle as a message, or pass --again \S+ when it gave none\. /);
      assert.ok(sent.err.includes(`--again ${id} `) && sent.err.includes("its decision does not stand in the item: commit what may come out into ## Closed form"), sent.err);
    }
    assert.equal(ids().length, 2, "a refused ask leaves no line");
    assert.equal(h.ask("--again", id).code, 0, "one that gave no answer may still be asked once more");
    refused(h.ask("--new", "a third"), 2, /this is the same ask: send the answer back to the same oracle as a message\. Since the review of a-one it was asked/);
    say(h.tree, { input: "program", form: { Allowed: "- nothing: a fixed word" } });
    commit(h.tree, "the decision stands in the item");
    assert.equal(h.ask("--new", "what the decision leaves open").code, 0, "the decision stands, so this is another question");
  }
});
