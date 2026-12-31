const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

// A criterion marked `(gate: verification.<lane>)` whose cases live only in a journey that lane never
// picks is owed to a walk that never comes. A host's `walks` command tells which cases a lane walks,
// and the plan lint holds each mark to its answer.

const { assertOneFinding, findings, lint, plan, run, withItem, write } = require("./run-plan-lint-fixture.cjs");
const { answer } = require("./run-plan-lint-walks.cjs");

const FIRST = "- [ ] A card of 25 shows 25 (`test/store.test.ts` :: saves a balance)";
const LANE = "    command: npm run smoke\n    scope: [\"src/**\"]\n";
const CASES = "cases:\n  files:\n    - path: docs/CASES.md\n      case: '^### (TC-\\d+)'\n";

/** The host's command: it logs its arguments and the folder it ran in, and `body` answers. */
const script = (body) => `const fs = require("fs");\nconst ids = process.argv.slice(2);\n` +
  `fs.appendFileSync("../walks.log", JSON.stringify([fs.realpathSync("."), ...ids]) + "\\n");\n${body}\n`;
/** A command that never walks the given cases. */
const never = (...cases) => script(`const no = ids.filter((id) => ${JSON.stringify(cases)}.includes(id));\nconsole.log(no.join("\\n"));\nprocess.exit(no.length > 0 ? 1 : 0);`);

/** The plan whose item card-store holds `criteria` beside its first, on a host whose smoke lane answers by `body`. */
function host(body, criteria, { config = CASES, walks = "node walks.cjs" } = {}) {
  const items = withItem("card-store", FIRST, () => [FIRST, ...criteria.map((text) => `- [ ] ${text}`)].join("\n"));
  const tree = plan({ items });
  if (body !== null) write(tree.root, "walks.cjs", body);
  write(tree.root, ".specs-inferno/config.yaml", `verification:\n  smoke:\n${LANE}${walks ? `    walks: ${walks}\n` : ""}  windows:\n${LANE}${config}`);
  return tree;
}

const calls = (tree) => {
  const log = path.join(tree.dir, "walks.log");
  return fs.existsSync(log) ? fs.readFileSync(log, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)) : [];
};
const SMOKE = "(gate: verification.smoke)";
const unwalked = (n, id, why = "") => `FINDING card-store: acceptance criterion ${n} marks (gate: verification.smoke), which never walks ${id}${why}: ` +
  "prove it in the item, or name the gate that walks it";

test("a criterion marked for a lane that never walks its case is a finding, at plan-lint and at frontier, and one of walked cases is clean", () => {
  const tree = host(never("TC-3", "TC-4"), [`The fleet loads, TC-1 and TC-2 ${SMOKE}`, `The scan holds, TC-1, TC-3 and (TC-4) ${SMOKE}`]);
  const result = lint(tree);
  assert.equal(result.code, 2, result.out + result.err);
  assert.deepEqual(findings(result.out), [unwalked(3, "TC-3"), unwalked(3, "TC-4")]);
  assert.deepEqual(calls(tree), [[fs.realpathSync(tree.root), "TC-1", "TC-2", "TC-3", "TC-4"]], "one run for the lane, at the tree's root, over each id once");
  const stopped = run(tree, ["frontier", "gift-cards"]);
  assert.equal(stopped.code, 2, stopped.out + stopped.err);
  assert.deepEqual(findings(stopped.out), [unwalked(3, "TC-3"), unwalked(3, "TC-4")]);

  const walked = host(never("TC-3"), [`The fleet loads, TC-1 and TC-2 ${SMOKE}`]);
  assert.equal(lint(walked).code, 0, lint(walked).out);
  assert.equal(run(walked, ["frontier", "gift-cards"]).code, 0);
});

/** The findings of a plan whose one criterion names TC-3 and TC-4, on a host that answers with `lines`. */
const told = (...lines) => findings(lint(host(script(`process.stdout.write(${JSON.stringify(`${lines.join("\n")}\n`)});\nprocess.exit(1);`), [`The scan holds, TC-3 and TC-4 ${SMOKE}`])).out);

test("the finding carries the host's line where it says more than the case, cut to 200 signs, and a bare id reads as it did", () => {
  assert.deepEqual(told("TC-3 lives in no journey of this lane", "TC-4"), [unwalked(2, "TC-3", " (TC-3 lives in no journey of this lane)"), unwalked(2, "TC-4")]);
  assert.deepEqual(told("reading the plan\r  \u001b[31mTC-4\u001b[0m: walked by \u001b[1mthe nightly lane\u001b[0m  "), [unwalked(2, "TC-4", " (TC-4: walked by the nightly lane)")]);
  const [long] = told(`TC-3 waits for ${"\u{1F6D2}".repeat(300)}`);
  assert.equal(long, unwalked(2, "TC-3", ` (TC-3 waits for ${"\u{1F6D2}".repeat(185)})`), "no sign is cut in half");
});

test("a line of ids alone is a bare one, however the host parts them, and the reason is taken from the line that has one", () => {
  const bare = [unwalked(2, "TC-3"), unwalked(2, "TC-4")];
  assert.deepEqual(told("TC-3, TC-4"), bare);
  assert.deepEqual(told("- TC-3", "* `TC-4`"), bare);
  // One it was not asked about is an id too.
  assert.deepEqual(told("[TC-3 TC-4 TC-30]"), bare);
  assert.deepEqual(told("TC-3", "TC-4", "TC-3 is in the journey refunds, which no lane picks"),
    [unwalked(2, "TC-3", " (TC-3 is in the journey refunds, which no lane picks)"), unwalked(2, "TC-4")]);
  // A line that names both says why of both.
  assert.deepEqual(told("TC-3 and TC-4 wait for the scanner"), ["TC-3", "TC-4"].map((id) => unwalked(2, id, " (TC-3 and TC-4 wait for the scanner)")));
});

test("the reason a package manager's own line gives is none, and a longer id's line gives the shorter one nothing", () => {
  assert.deepEqual(told("> node walks.cjs TC-3 TC-4", "TC-3", "TC-30 lives in no journey"), [unwalked(2, "TC-3")]);
});

test("nothing runs for a config without the key, a mark of another gate, a criterion with no mark, or a mark that names no case", () => {
  const asks = [`The fleet loads, TC-3 ${SMOKE}`];
  const without = host(never("TC-3"), asks, { walks: null });
  assert.equal(lint(without).code, 0, lint(without).out);
  assert.deepEqual(calls(without), []);

  const others = host(never("TC-3"), ["It compiles, TC-3 (gate: verification.windows)", "The case `TC-3` shows 25", `The whole lane is green ${SMOKE}`]);
  const result = lint(others);
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(calls(others), []);
});

test("the ids are read by the host's case opener, each goes in as one quoted word, and a longer id is no mention of a shorter one", () => {
  const config = "cases:\n  files:\n    - path: docs/CASES.md\n      case: '^### (HC \\d+)'\n";
  const tree = host(script(`console.log("HC 10");\nprocess.exit(1);`), [`The walks HC 1 and HC 10, not TC-3 ${SMOKE}`], { config });
  assertOneFinding(tree, /^FINDING card-store: acceptance criterion 2 marks \(gate: verification\.smoke\), which never walks HC 10: /);
  assert.deepEqual(calls(tree).map((call) => call.slice(1)), [["HC 1", "HC 10"]]);
});

test("a command that fails and names none of its cases, is not found or is killed is a finding with its last line, never a pass", () => {
  const criterion = [`The fleet loads, TC-1 ${SMOKE}`];
  const broke = (said) => new RegExp(`^FINDING verification\\.smoke\\.walks gave no whole answer for TC-1: it ${said}; it exits 0 when the lane walks every case it is given, and else prints the ones the lane does not walk$`);
  assertOneFinding(host(script(`console.error("the plan has no lanes\\nreading the plan failed");\nprocess.exit(3);`), criterion), broke('exited 3, its last line "reading the plan failed"'));
  assertOneFinding(host(script("process.exit(1);"), criterion), broke("exited 1, its last line empty"));
  assertOneFinding(host(null, criterion, { walks: "no-such-command-0br" }), broke('exited 127, its last line ".*no-such-command-0br.*"'));

  // An answer cut short may leave out the next id, whether a shell or the signal itself tells of the end.
  for (const [end, said] of [["process.exit(137)", "exited 137"], ['process.kill(process.pid, "SIGKILL")', "ended on SIGKILL"]]) {
    const cut = lint(host(script(`console.log("TC-1");\n${end};`), criterion));
    assert.equal(cut.code, 2, cut.out + cut.err);
    assert.equal(findings(cut.out)[0], unwalked(2, "TC-1"));
    assert.match(findings(cut.out)[1], broke(`${said}, its last line ".*"`));
  }
});

test("a command that outlasts its limit is stopped and gave no answer", () => {
  const tree = host(script(`console.log("reading the plan");\nsetTimeout(() => {}, 20000);`), []);
  assert.deepEqual(answer(tree.root, { walks: "node walks.cjs" }, ["TC-1"], 1), { unwalked: [], broken: 'ran past 1 seconds, its last line "reading the plan"' });
});

test("a line on which a package manager repeats its command names no case", () => {
  const echo = `console.log("> acme@1.0.0 walks\\n> node walks.cjs TC-1 TC-2\\n\\nTC-2");\nconsole.error("npm error command sh -c node walks.cjs TC-1 TC-2");\nprocess.exit(1);`;
  assertOneFinding(host(script(echo), [`The fleet loads, TC-1 and TC-2 ${SMOKE}`]), /which never walks TC-2: /);
});

test("an item a builder took is never asked about", () => {
  const tree = host(never("TC-3"), [`The scan holds, TC-3 ${SMOKE}`]);
  assertOneFinding(tree, /which never walks TC-3: /);
  write(tree.root, ".specs-inferno/intents/gift-cards/reviews/card-store.yaml", "item: card-store\nverdict: fix\n");
  const result = lint(tree);
  assert.equal(result.code, 0, result.out + result.err);
  assert.equal(calls(tree).length, 1, "the one run before a builder took it");
});

test("a completed item is never asked about", () => {
  const tree = host(never("TC-3"), [`The fleet loads, TC-3 ${SMOKE}`]);
  const ledger = path.join(tree.root, ".specs-inferno/state.yaml");
  write(tree.root, ".specs-inferno/state.yaml", fs.readFileSync(ledger, "utf8").replace("status: pending\n        depends_on: []",
    "status: completed\n        integrated_sha: abc1234\n        review: clean\n        completed_at: 2026-11-10T08:00:00Z\n        depends_on: []"));
  assert.equal(lint(tree).code, 0, lint(tree).out);
  assert.deepEqual(calls(tree), []);
});
