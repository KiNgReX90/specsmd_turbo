const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

const { CONFIG, repo, run, write } = require("./review-fixture.cjs");
const { READER_WORDS, planCuts } = require("./run-scan-slices.cjs");
const { CARDS, cards, intentEntry, ledgerOf, specsOf } = require("./state-holds-fixture.cjs");

// The plan-time cross-check: one reader takes the brief and every work item in one batch. A plan
// too large for one reader is cut along its dependency chains, one cross-checker per cut, all
// spawned in one message. It asks Turbo's five kinds of problem inside a budget of tool calls.

const CLAUDE_ROLE = ".claude/agents/specsmd-inferno-scanner.md";
const CODEX_ROLE = ".codex/agents/specsmd_inferno_scanner.toml";
const CODEX = ".specs-inferno/config.codex.yaml";
const INSTALLED = { [CLAUDE_ROLE]: "---\nname: specsmd-inferno-scanner\n---\n", [CODEX_ROLE]: 'name = "specsmd_inferno_scanner"\n' };
const PLAN = ".specs-inferno/intents/beta";
const KINDS = ["conflict", "gap", "misreading", "deviation", "wrong_assumption"];
/** The kinds an intent is asked besides, when it was planned under the new rules. */
const NEW_KINDS = ["open_promise", "overlap"];
const CROSS_ROLE = ".claude/agents/specsmd-inferno-cross-check.md";
/** The role as the installer puts it in a host, its pins included. */
const CROSS_TEXT = fs.readFileSync(path.resolve(__dirname, "../../../../cross-check/agent.md"), "utf8");

/** An item of `words` words, its frontmatter and title included, depending on the items it names. */
function item(id, words, depends = []) {
  const header = 16 + Math.max(depends.length - 1, 0);
  const body = Array.from({ length: Math.max(words - header, 0) }, (_, index) => `w${index}`).join(" ");
  return `---\nid: ${id}\ntitle: "${id}"\nintent: beta\nstatus: pending\ndepends_on: [${depends.join(", ")}]\n---\n\n# Work Item: ${id}\n\n${body}\n`;
}

/** A beta plan of the given items, each `[id, words, depends]`, under a brief of `brief` words. */
function plan(items, brief = 3, files = {}) {
  const all = { ...INSTALLED, ...files, [`${PLAN}/brief.md`]: Array.from({ length: brief }, () => "b").join(" ") };
  for (const [id, words, depends] of items) all[`${PLAN}/work-items/${id}.md`] = item(id, words, depends || []);
  return repo({ files: all });
}

const cuts = (fixture, budget) => planCuts(fixture.root, "beta", budget).map((cut) => cut.items);
const scan = (fixture, args) => run(fixture, ["scan", "--tree", fixture.root, ...args]);
const dispatchLines = (out) => [...out.matchAll(/^dispatch (\S+)(?: model \S+)? scan (\S+) brief (\S+)$/gm)];
const LINE = (claim, kind = "gap") =>
  `  - file: src/a.ts\n    line: 1\n    kind: ${kind}\n    claim: ${claim}\n    proof: "rg -n producer src"\n`;
const answer = (brief, lines = "") =>
  write(path.dirname(brief), path.basename(brief).replace(/\.md$/, ".yaml"), `question: cross-check\nlines:${lines ? `\n${lines}` : " []\n"}`);

test("a plan within one reader's budget, brief included, is one cut in dependency order", () => {
  const items = [["b-two", 30, ["b-one"]], ["b-one", 30]];
  assert.deepEqual(cuts(plan(items, 10), 80), [["b-one", "b-two"]]);
  assert.equal(cuts(plan(items, 30), 80).length, 2, "the brief counts against every reader's budget");
});

test("a plan within one reader's budget keeps each chain together, whatever the order of its files", () => {
  const items = [["x-1", 20], ["x-2", 20], ["x-3", 20, ["x-1"]], ["x-4", 20, ["x-2"]]];
  assert.deepEqual(cuts(plan(items, 3), 1000), [["x-1", "x-3", "x-2", "x-4"]]);
});

test("a plan with no work item yet gets one cross-checker for its brief", () => {
  const fixture = plan([]);
  const result = scan(fixture, ["--plan", "beta"]);
  assert.equal(result.code, 3, result.out + result.err);
  const lines = dispatchLines(result.out);
  assert.equal(lines.length, 1, result.out);
  assert.match(fs.readFileSync(lines[0][3], "utf8"), /^- cut: none: the plan has no work item yet, so check its brief\.md$/m);
});

test("a plan past the budget is cut along its dependency chains: a chain that fits stays whole, and small chains share a cut", () => {
  const fixture = plan([
    ["a-one", 32], ["a-two", 32, ["a-one"]],
    ["b-one", 20], ["b-two", 20, ["b-one"]], ["b-three", 24, ["b-two"]],
    ["c-one", 16], ["d-one", 16],
  ], 10);
  assert.deepEqual(cuts(fixture, 90), [["a-one", "a-two", "c-one"], ["b-one", "b-two", "b-three", "d-one"]]);
});

test("a chain too large for one reader is cut in its dependency order, and an item past the budget is a cut alone", () => {
  const fixture = plan([
    ["e-four", 30, ["e-three"]], ["e-one", 30], ["e-three", 30, ["e-two"]], ["e-two", 30, ["e-one"]],
    ["f-huge", 500],
  ], 10);
  assert.deepEqual(cuts(fixture, 80), [["e-one", "e-two"], ["e-three", "e-four"], ["f-huge"]]);
});

test("a plan within the budget gets one cross-checker for the brief and every item", () => {
  const fixture = plan([["b-one", 40], ["b-two", 40, ["b-one"]]]);
  const result = scan(fixture, ["--plan", "beta"]);
  assert.equal(result.code, 3, result.out + result.err);
  const lines = dispatchLines(result.out);
  assert.equal(lines.length, 1, result.out);
  assert.equal(lines[0][2], "cross-check");
  assert.match(result.out, /^spawn this one in one message$/m);
  const text = fs.readFileSync(lines[0][3], "utf8");
  assert.match(text, /^- cut: work-items\/b-one\.md, work-items\/b-two\.md$/m);
  assert.doesNotMatch(text, /other cuts/);
});

test("a plan past the budget dispatches a cross-checker per cut in one message, each told its cut, the others, the kinds and the budget", () => {
  const big = Math.floor(READER_WORDS / 2) + 100;
  const fixture = plan([["a-one", big], ["a-two", 50, ["a-one"]], ["b-one", big], ["b-two", 50, ["b-one"]]]);
  const result = scan(fixture, ["--plan", "beta"]);
  assert.equal(result.code, 3, result.out + result.err);
  const lines = dispatchLines(result.out);
  assert.equal(lines.length, 2, result.out);
  assert.match(result.out, /^spawn these 2 in one message$/m);
  assert.doesNotMatch(result.out, /once they return/);
  const owned = lines.map((line) => {
    const text = fs.readFileSync(line[3], "utf8");
    for (const kind of KINDS) assert.match(text, new RegExp(`^- ${kind}: `, "m"));
    assert.match(text, /at most 12 tool calls/);
    assert.match(text, /grep before you read/);
    assert.match(text, /line ranges only/);
    assert.match(text, /When the budget is spent, stop/);
    assert.doesNotMatch(text, /exhaustive|LEGAL|MAKER|BUILD/);
    assert.match(text, /^- other cuts, which other cross-checkers read: /m);
    assert.match(text, new RegExp(`^- result ${line[3].replace(/\.md$/, ".yaml").replace(/[.]/g, "\\.")}$`, "m"));
    return /^- cut: (.+)$/m.exec(text)[1].split(", ").map((rel) => path.basename(rel, ".md"));
  });
  assert.deepEqual(owned, [["a-one", "a-two"], ["b-one", "b-two"]]);
});

test("on Codex the cuts are spawned three to a message", () => {
  const big = READER_WORDS + 10;
  const fixture = plan([["a-one", big], ["b-one", big], ["c-one", big], ["d-one", big]], 3,
    { [CODEX]: "roles:\n  scanner:\n    model: model-codex-scan\n" });
  const result = scan(fixture, ["--plan", "beta", "--config", CODEX]);
  assert.equal(result.code, 3, result.out + result.err);
  assert.equal(dispatchLines(result.out).length, 4, result.out);
  assert.match(result.out, /^spawn these 3 in one message$/m);
  assert.match(result.out, /^once they return, spawn this one in one message$/m);
});

test("a cut's brief lists the project's rule files that apply to its items, for a deviation to name", () => {
  const config = `${CONFIG}standards:\n  - file: code.md\n    paths: ["src/**"]\n  - file: docs.md\n    paths: ["docs/**"]\n`;
  const fixture = repo({
    config,
    files: { ...INSTALLED, ".specs-inferno/standards/code.md": "# Code\n", ".specs-inferno/standards/docs.md": "# Docs\n" },
  });
  const result = run(fixture, ["scan", "--tree", fixture.root, "--plan", "alpha"]);
  assert.equal(result.code, 3, result.out + result.err);
  const text = fs.readFileSync(dispatchLines(result.out)[0][3], "utf8");
  assert.match(text, /^- standards: \.specs-inferno\/standards\/code\.md, \.specs-inferno\/standards\/docs\.md$/m);
  const bare = repo({ files: INSTALLED });
  const plain = run(bare, ["scan", "--tree", bare.root, "--plan", "alpha"]);
  assert.match(fs.readFileSync(dispatchLines(plain.out)[0][3], "utf8"), /^- standards: none listed for these items$/m);
});

/** The plan dispatched and its one reader answered with `lines`; then the collect. */
function collected(lines) {
  const fixture = plan([["b-one", 40]]);
  const [first] = dispatchLines(scan(fixture, ["--plan", "beta"]).out);
  answer(first[3], lines);
  return scan(fixture, ["--collect", "--plan", "beta"]);
}

test("every one of the kinds reaches the planner as a GAP line, an open promise and an overlap too", () => {
  const all = [...KINDS, ...NEW_KINDS];
  const gaps = collected(all.map((kind) => LINE(`a ${kind}`, kind)).join(""));
  assert.equal(gaps.code, 2, gaps.out + gaps.err);
  assert.deepEqual([...gaps.out.matchAll(/^GAP (\S+) (\S+) /gm)].map((m) => [m[1], m[2]]),
    all.map((kind, index) => [`r1-${index + 1}`, kind]));
});

test("a claim written as the role shows it is read whole, also where it names a heading", () => {
  const [, shown] = /```yaml\nquestion: cross-check\nlines:\n([\s\S]*?)```/.exec(CROSS_TEXT);
  for (const claim of ["b-one names no export under Out of its ## Closed form, so nothing ends its promise", "## Closed form of b-one names no export under Out", "b-one: never has no end"]) {
    const gaps = collected(shown.replace(/^( {4}claim: "?)[^"\n]*/m, (_, open) => `${open}${claim}`));
    assert.equal(gaps.code, 2, gaps.out + gaps.err);
    assert.ok(gaps.out.includes(`: ${claim} (proof: `), gaps.out + gaps.err);
  }
});

test("a plan-time line without one of the kinds is refused", () => {
  for (const lines of [`  - file: src/a.ts\n    line: 1\n    claim: c\n    proof: "rg x"\n`, LINE("c", "MAKER"), LINE("c", "BUILD")]) {
    const refused = collected(lines);
    assert.equal(refused.code, 2, refused.out + refused.err);
    assert.match(refused.err, /conflict, gap, misreading, deviation, wrong_assumption, open_promise or overlap/);
  }
});

test("a result that answers another question than the cross-check is refused, naming that cut's cross-checker", () => {
  const big = Math.floor(READER_WORDS / 2) + 100;
  const fixture = plan([["a-one", big], ["b-one", big]]);
  const briefs = dispatchLines(scan(fixture, ["--plan", "beta"]).out).map((line) => line[3]);
  assert.equal(briefs.length, 2);
  for (const brief of briefs) answer(brief);
  write(path.dirname(briefs[1]), path.basename(briefs[1]).replace(/\.md$/, ".yaml"), "question: wiring\nlines: []\n");
  const wrong = scan(fixture, ["--collect", "--plan", "beta"]);
  assert.equal(wrong.code, 2, wrong.out + wrong.err);
  assert.match(wrong.err, /question must be cross-check/);
  assert.match(wrong.err, /the cross-check-2 scanner/);
});

test("--only is refused, with the call that works printed", () => {
  const fixture = plan([["b-one", 40]]);
  for (const args of [["--only", "wiring", "--plan", "beta"], ["--only", "wiring"]]) {
    const refused = scan(fixture, args);
    assert.equal(refused.code, 1, refused.out + refused.err);
    assert.match(refused.err, /the scan takes no --only/);
  }
  assert.match(scan(fixture, ["--only", "wiring", "--plan", "beta"]).err, new RegExp(`run run\\.cjs scan --plan beta --tree ${fixture.root}$`, "m"));
});

test("a plan that builds on an unmerged intent is not cross-checked until that intent merges", () => {
  const state = "project:\n  name: demo\nintents:\n  - id: alpha\n    title: \"Alpha\"\n    status: in_progress\n" +
    "    depends_on_intents: []\n    work_items: []\n  - id: beta\n    title: \"Beta\"\n    status: pending\n" +
    "    depends_on_intents: [alpha]\n    work_items: []\n";
  const files = { ...INSTALLED, [`${PLAN}/brief.md`]: "# Intent: Beta\n", [`${PLAN}/work-items/b-one.md`]: item("b-one", 10) };
  const held = scan(repo({ files, state }), ["--plan", "beta"]);
  assert.equal(held.code, 3, held.out + held.err);
  assert.equal(dispatchLines(held.out).length, 0, held.out);
  assert.match(held.out, /builds on alpha, not merged/);
});

/** A host that holds the plan of `page`, whose `items` may read what `cards` makes. */
const page = (items, made) => repo({ files: { ...INSTALLED, ".specs-inferno/intents/page/brief.md": "# Intent: Page\n", ...specsOf(items) },
  state: ledgerOf([intentEntry("page", { after: ["cards"], items }), cards(made)]) });

test("a plan only some of whose items wait on an unmerged intent is cross-checked now, and every brief says which pieces may be missing", () => {
  const LEDGER = { intent: "cards", item: "card-store", path: "src/ledger.ts" };
  const items = { frame: {}, balance: { builds: [CARDS, LEDGER] }, history: { after: ["balance"] } };
  const fixture = page(items);
  const sent = scan(fixture, ["--plan", "page"]);
  assert.equal(sent.code, 3, sent.out + sent.err);
  const [first] = dispatchLines(sent.out);
  const held = /^- held: work-items\/balance\.md waits for intent cards, which has not shipped, and reads src\/cards\.ts \(balanceOf\) and src\/ledger\.ts of it\. That one of these is missing from the tree is no finding\.$/m;
  assert.match(fs.readFileSync(first[3], "utf8"), held);
  assert.equal(fs.readFileSync(first[3], "utf8").match(/^- held: /gm).length, 1, "an item behind it reads nothing the plan does not make");

  // The fix round reads the repair against the same tree, so it is told the same.
  answer(first[3], LINE("a gap"));
  assert.equal(scan(fixture, ["--collect", "--plan", "page"]).code, 2);
  const [fix] = dispatchLines(scan(fixture, ["--plan", "page"]).out);
  assert.match(fs.readFileSync(fix[3], "utf8"), /^# INFERNO cross-check: fix round 1 of 2/);
  assert.match(fs.readFileSync(fix[3], "utf8"), held);

  const shipped = dispatchLines(scan(page(items, "completed"), ["--plan", "page"]).out);
  assert.doesNotMatch(fs.readFileSync(shipped[0][3], "utf8"), /^- held: /m, "the piece is on the base, so a path that is missing is a finding");
});

// Plan lint holds the form of `input:` and of a closed form alone. Whether the code bears the one out, and the criteria the
// other, only a reader can say, and it is asked that of an intent planned under the new rules.
test("the cross-check of a new intent is asked about input: and the closed form, and for two kinds more, in every round, and an old one reads as it did", () => {
  const asked = (flow) => {
    const state = `project:\n  name: demo\nintents:\n  - id: beta\n    title: "Beta"\n    status: pending\n${flow}    depends_on_intents: []\n    work_items:\n` +
      "      - id: b-one\n        title: \"One\"\n        status: pending\n        depends_on: []\n";
    const fixture = repo({ files: { ...INSTALLED, [CROSS_ROLE]: CROSS_TEXT, [`${PLAN}/brief.md`]: "# Intent: Beta\n", [`${PLAN}/work-items/b-one.md`]: item("b-one", 40) }, state });
    const texts = [];
    for (const round of [1, 2]) {
      const [line] = dispatchLines(scan(fixture, ["--plan", "beta"]).out);
      texts.push(fs.readFileSync(line[3], "utf8"));
      answer(line[3], LINE(`a gap of round ${round}`));
      if (round === 1) assert.equal(scan(fixture, ["--collect", "--plan", "beta"]).code, 2);
    }
    // The kinds as the brief lists them: between its question and what is no finding.
    return texts.map((text) => text.split("tagged with its kind:\n")[1].split("\n- not a finding: ")[0].split("\n"));
  };
  const [old, oldFix] = asked("");
  assert.deepEqual(old.map((line) => line.split(":")[0]), KINDS.map((kind) => `- ${kind}`));
  assert.deepEqual(oldFix, old);
  const [now, nowFix] = asked("    flow: 0.1.86\n");
  assert.deepEqual(nowFix, now);
  const plain = now.filter((line) => !line.includes(", also: "));
  assert.deepEqual(plain.slice(0, old.length), old);
  const [promise, overlap, ...more] = plain.slice(old.length);
  assert.deepEqual(more, []);
  // Every way a promise can lack an end: no form, a sentence beside it, a place out and a way in it does not name.
  assert.match(promise, /^- open_promise: an item whose input: is not only own without a complete ## Closed form; /);
  assert.match(promise, /; a sentence outside that section with never, nothing or always over a text somebody else writes; /);
  assert.match(promise, /; a place the code writes such a text to that the form's Out does not name; /);
  assert.match(promise, /; a stored column that can hold such a text that its Input does not name\.$/);
  assert.match(overlap, /^- overlap: a file an item owns that an item of another open intent owns or reads, and that goes wrong when the two land in either order: /);
  // The plan lint refuses an edge over a file two intents only share, and a planner writes no other intent's plan: what is asked for is what it can do.
  assert.match(overlap, /: say what this plan's item has to be written for, in its own text, when the other lands first, or what it has to leave when the other waits for this plan\. /);
  assert.match(overlap, /\. Name a depends_on_intents edge, with its builds_on entry, only where an item reads a file or symbol the other creates and the base lacks: a shared file alone is a fold, never an edge\.$/);
  const also = now.filter((line) => line.includes(", also: "));
  assert.deepEqual(also.map((line) => line.split(":")[0]), ["- conflict, also", "- gap, also", "- gap, also", "- gap, also", "- gap, also", "- gap, also", "- gap, also", "- gap, also", "- gap, also", "- deviation, also", "- open_promise, also", "- open_promise, also"]);
  assert.match(also[0], /promises more than its ## Closed form\.$/);
  assert.match(also[1], /under Allowed or Else .* no acceptance criterion of its own holds\.$/);
  // The open part is an item of its own, and so is the split of a file at the cap: a merged chain reads as one item that does both.
  assert.match(also[10], /an item whose input: is not only own that holds a part which does not need that input: name the split, and each item that depends on it for that part alone\.$/);
  assert.match(also[11], /an item that adds to a file at the host's line cap with no split item before it, or that splits it and adds to it in one: read the cap from the host's rule files or its check\.$/);
  // The reviewer and the builder read the facts from the mark alone, so a criterion without it is as it was.
  assert.match(also[2], /two or more facts the code combines without its \(facts: .*\) mark, or whose mark lacks an input the code reads for it, .*, or a value .* gives one, the absent and the failed one among them\.$/);
  // No script sees which sources answer a fact, nor what a sentence of the plan forbids.
  assert.match(also[3], /a fact the plan names that two sources can answer, with no one sentence that says which of them wins and what the fact reads when that one is absent or fails\.$/);
  assert.match(also[4], /a guard on what the code reads or shows that the plan words as a list of what may not, where it owes the closed list of what may\.$/);
  // Nor does one see that a sentence promises its value later, or whether a column that is named is ever filled.
  assert.match(also[5], /a criterion that promises a value or a sentence at a later moment .* says it again after a second import, a retry, a restart, .* with no line Kept: under it that names the table and column that keep it, or the sum .*\. One that says the value is absent then, and what shows instead, owes none\.$/);
  assert.match(also[6], /a Kept: line that names a column no item writes and the code of today does not fill, or a sum over anything but stored rows\.$/);
  // Nor whether a set mirrors the code or was decided, nor what its command prints.
  assert.match(also[7], /a closed set in a criterion whose entries all name code or schema, .* with no line Derived: under it that gives the command that prints the set from them\. A set that is a decision, .* is typed with the source of each entry, and owes none\.$/);
  assert.match(also[8], /a Derived: line whose command prints another set than its criterion means, or stops at a name that leads to more members\.$/);
  assert.match(also[9], /an item whose input: the code contradicts\. .*Storing or showing such a text as it is counts as own\.$/);
});

test("a new plan is held to what earlier reviews left, on a host that keeps the file, in every cut and not in a fix round", () => {
  const LATER = "docs/FOLLOW-UPS.md";
  const brief = (config, files, flow = "    flow: 0.1.86\n") => {
    const state = `project:\n  name: demo\nintents:\n  - id: beta\n    title: "Beta"\n    status: pending\n${flow}    depends_on_intents: []\n    work_items:\n` +
      "      - id: b-one\n        title: \"One\"\n        status: pending\n        depends_on: []\n";
    const fixture = repo({ files: { ...INSTALLED, [CROSS_ROLE]: CROSS_TEXT, [`${PLAN}/brief.md`]: "# Intent: Beta\n", [`${PLAN}/work-items/b-one.md`]: item("b-one", 40), ...files }, state, config: `${CONFIG}${config}` });
    const [line] = dispatchLines(scan(fixture, ["--plan", "beta"]).out);
    return fs.readFileSync(line[3], "utf8").split("\n").filter((one) => one.startsWith("- follow-ups "));
  };
  const KEY = `review:\n  follow_ups: ${LATER}\n`;
  const FILE = { [LATER]: "- alpha a-one:N1 src/a.ts:1: the list misses the courier. the page reads nothing but parcels.courier\n" };
  assert.deepEqual(brief(KEY, FILE), [`- follow-ups ${LATER}: what reviews of earlier intents left for the next item on the same facts. Grep it for the files, columns and calls of your cut. A line that asks for a stronger guard on what an item of it touches is a gap where neither a criterion nor the code of today takes it up.`]);
  assert.deepEqual(brief(KEY, {}), [], "no review left anything yet");
  assert.deepEqual(brief("", FILE), [], "a host without the key");
  assert.deepEqual(brief(KEY, FILE, ""), [], "an old intent");
});

test("a plan every open item of which waits on an unmerged intent is cross-checked after that merge", () => {
  const held = scan(page({ balance: { builds: [CARDS] }, history: { after: ["balance"] } }), ["--plan", "page"]);
  assert.equal(held.code, 3, held.out + held.err);
  assert.equal(dispatchLines(held.out).length, 0, held.out);
  assert.match(held.out, /builds on cards, not merged yet/);
});

test("a plan that waits on an intent nobody will build goes back to the planner, never into a wait for a merge", () => {
  const stuck = scan(page({ frame: {}, balance: { builds: [CARDS] } }, "superseded"), ["--plan", "page"]);
  assert.equal(stuck.code, 2, stuck.out + stuck.err);
  assert.equal(dispatchLines(stuck.out).length, 0, stuck.out);
  assert.match(stuck.out, /^the plan of page waits for what never comes: cards is superseded, so nobody builds it: have the planner drop the edge to cards /);
  assert.doesNotMatch(stuck.out, /merge/);
});

test("collect refuses results when the plan's items changed since the dispatch", () => {
  const fixture = plan([["b-one", 40]]);
  const [first] = dispatchLines(scan(fixture, ["--plan", "beta"]).out);
  answer(first[3]);
  write(fixture.root, `${PLAN}/work-items/b-seven.md`, item("b-seven", 10, ["b-one"]));
  const moved = scan(fixture, ["--collect", "--plan", "beta"]);
  assert.equal(moved.code, 3, moved.out + moved.err);
  assert.match(moved.out, /b-seven/);
  assert.match(moved.out, /run\.cjs scan --plan beta/);
});

test("the scanner role checks a plan once inside a budget, for the five kinds, and stays exhaustive over a diff", () => {
  const role = fs.readFileSync(path.resolve(__dirname, "../../../../scanner/agent.md"), "utf8");
  const diff = role.slice(0, role.indexOf("## At plan time"));
  const planned = role.slice(role.indexOf("## At plan time"), role.indexOf("## The result file"));
  assert.match(diff, /Be exhaustive within your range/);
  assert.match(diff, /no cap on lines/);
  for (const kind of KINDS) assert.match(planned, new RegExp(`\`${kind}\``));
  assert.match(planned, /budget/);
  assert.match(planned, /grep before you read/);
  assert.match(planned, /line ranges only/);
  assert.match(planned, /in one batch/);
  assert.match(planned, /each earlier finding and only the parts the repair changed/);
  assert.doesNotMatch(role, /LEGAL|MAKER|BUILD|exhaustive within your range or slice/);
});

/** A plan of `items`, each `[id, complexity]`, whose intent is planned under `flow`, on a host with both roles. */
function graded(items, { flow = "0.1.86", config = CONFIG, files = {} } = {}) {
  const state = `project:\n  name: demo\nintents:\n  - id: beta\n    title: "Beta"\n    status: pending\n${flow ? `    flow: ${flow}\n` : ""}    depends_on_intents: []\n    work_items:\n` +
    items.map(([id]) => `      - id: ${id}\n        title: "${id}"\n        status: pending\n        depends_on: []\n`).join("");
  const specs = Object.fromEntries(items.map(([id, complexity]) =>
    [`${PLAN}/work-items/${id}.md`, item(id, 30).replace("status: pending\n", `complexity: ${complexity}\nstatus: pending\n`)]));
  return repo({ files: { ...INSTALLED, [CROSS_ROLE]: CROSS_TEXT, [`${PLAN}/brief.md`]: "# Intent: Beta\n", ...specs, ...files }, state, config });
}
const three = (complexity) => ["b-one", "b-two", "b-three"].map((id) => [id, complexity]);

test("the printed dispatch names claude-opus-5-5 and xhigh for the cross-check of a plan, by the pin of its own role", () => {
  const sent = scan(graded(three("low")), ["--plan", "beta"]);
  assert.equal(sent.code, 3, sent.out + sent.err);
  assert.match(sent.out, /^dispatch specsmd-inferno-cross-check scan cross-check brief \S+\n {2}describe intent beta cross-check\n {2}runs on claude-opus-5-5 effort xhigh, the pins of its agent \(cross-check\): name no model in the call$/m);
});

test("the model of the cross-check is its own role entry's, never scan.model, and the line says so until the agent is pinned to it", () => {
  const sent = (config) => scan(graded(three("low"), { config: `${CONFIG}${config}` }), ["--plan", "beta"]).out;
  assert.match(sent("scan:\n  model: model-scan\n"), /^dispatch specsmd-inferno-cross-check scan cross-check brief /m);
  const moved = sent("roles:\n  cross-check: {model: model-own, effort: high}\n");
  assert.match(moved, /^dispatch specsmd-inferno-cross-check model model-own scan cross-check brief /m);
  assert.doesNotMatch(moved, /runs on/);
  assert.match(moved, /^ {2}describe intent beta cross-check\n {2}roles\.cross-check names model-own, and the agent installed here is pinned to claude-opus-5-5: reinstall the flow on this host to pin it$/m);
  const same = sent("roles:\n  cross-check: {model: claude-opus-5-5, effort: xhigh}\n"); // cross-check, as its agent is pinned
  assert.match(same, /^dispatch specsmd-inferno-cross-check scan cross-check brief /m);
  assert.doesNotMatch(same, /reinstall/);
});

test("a host without the role is told to reinstall before a new plan is checked, and Codex sends its scanner", () => {
  const fixture = graded(three("low"), { files: { [CODEX]: "host: codex\n" } });
  fs.rmSync(path.join(fixture.root, CROSS_ROLE));
  const refused = scan(fixture, ["--plan", "beta"]);
  assert.equal(refused.code, 2, refused.out);
  assert.match(refused.err, /\[NO_SCANNER\] the cross-check role is not installed on this host: \.claude\/agents\/specsmd-inferno-cross-check\.md is missing\. reinstall the flow/);
  const codex = scan(fixture, ["--plan", "beta", "--config", CODEX]);
  assert.match(codex.out, /^dispatch specsmd_inferno_scanner scan cross-check brief /m);
  assert.doesNotMatch(codex.out, /runs on/);
});

test("the budget of a cut grows with the grades of its items: three high get more than three low, which keep 12 and 6", () => {
  const calls = (items, options) => {
    const [line] = dispatchLines(scan(graded(items, options), ["--plan", "beta"]).out);
    return /at most (\d+) tool calls on the code to check the plan's claims, and (\d+) more for the reuse/.exec(fs.readFileSync(line[3], "utf8")).slice(1).map(Number);
  };
  assert.deepEqual(calls(three("low")), [12, 6]);
  assert.deepEqual(calls(three("medium")), [18, 6]);
  assert.deepEqual(calls(three("high")), [30, 6]);
  assert.deepEqual(calls(Array.from({ length: 9 }, (_, at) => [`b-${at}`, "high"])), [48, 6]);
  assert.deepEqual(calls(three("high"), { flow: null }), [12, 6], "an intent planned before it keeps its budget");
});

test("each cut has the budget of its own items", () => {
  const big = Math.floor(READER_WORDS / 2) + 100;
  const fixture = graded([["b-one", "high"], ["b-two", "low"]]);
  for (const id of ["b-one", "b-two"]) fs.appendFileSync(path.join(fixture.root, `${PLAN}/work-items/${id}.md`), "w ".repeat(big));
  const texts = dispatchLines(scan(fixture, ["--plan", "beta"]).out).map((line) => fs.readFileSync(line[3], "utf8"));
  assert.deepEqual(texts.map((text) => /at most (\d+) tool calls/.exec(text)[1]), ["18", "12"]);
});

test("an intent planned before it is checked by the scanner, on the line it always had", () => {
  const scanner = fs.readFileSync(path.resolve(__dirname, "../../../../scanner/agent.md"), "utf8");
  const sent = scan(graded(three("high"), { flow: null, files: { ".claude/agents/specsmd-inferno-scanner.md": scanner } }), ["--plan", "beta"]);
  assert.equal(sent.code, 3, sent.out + sent.err);
  assert.match(sent.out, /^cross-check of beta: the pass over its whole plan, 1 cross-checker\nspawn this one in one message\ndispatch specsmd-inferno-scanner scan cross-check brief \S+\n {2}describe intent beta scanner\nthen run\.cjs scan --collect --plan beta --tree \S+ collects them\n/);
});

test("the cross-check role asks every kind inside a budget, in one pass and two fix rounds, and holds nothing of a scan over a diff", () => {
  for (const kind of [...KINDS, ...NEW_KINDS]) assert.match(CROSS_TEXT, new RegExp(`^- \`${kind}\`: `, "m"));
  for (const rule of [/in one batch/, /grep before you read/, /line ranges only/, /When the budget is spent, stop/, /each earlier finding and only the parts the repair changed/,
    /at most two fix rounds/]) assert.match(CROSS_TEXT, rule);
  assert.doesNotMatch(CROSS_TEXT, /live-path|git diff|exhaustive|slice check/);
  // An overlap asks for what the plan lint takes and the planner can write.
  for (const rule of [/A shared file alone is a fold, never a `depends_on_intents` edge, and the plan lint refuses one/,
    /only where an item reads a file or symbol the other creates and the base lacks, with the `builds_on` entry it needs/,
    /say what that item's own text has to be written for/]) assert.match(CROSS_TEXT, rule);
  assert.match(CROSS_TEXT, /Put the claim and the proof in double quotes/);
});
