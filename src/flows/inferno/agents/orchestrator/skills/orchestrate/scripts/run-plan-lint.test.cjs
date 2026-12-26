const assert = require("node:assert/strict");
const test = require("node:test");

const { BRIEF, DEPENDS, ITEMS, assertOneFinding, findings, item, lint, plan, run, withItem, write } = require("./run-plan-lint-fixture.cjs");

test("a clean plan in the new form exits 0 and prints no finding", () => {
  const result = lint(plan());
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(findings(result.out), []);
  assert.match(result.out, /^clean gift-cards: 2 open items, 2 criteria$/m);
});

test("a success criterion no item delivers is a finding", () => {
  const brief = BRIEF.replace("- SC-2:", "- SC-3: the card page loads in 200 ms\n- SC-2:")
    .replace("| SC-2 | show-balance |", "| SC-2 | show-balance |\n| SC-3 | |");
  assertOneFinding(plan({ brief }), /^FINDING brief: SC-3 is delivered by no item$/);
});

test("an item that names no success criterion is a finding", () => {
  const brief = BRIEF.replace("| SC-1 | card-store |", "| SC-1 | show-balance |");
  const items = { ...withItem("card-store", "delivers: [SC-1]", "delivers: []"), "show-balance": ITEMS["show-balance"].replace("delivers: [SC-2]", "delivers: [SC-1, SC-2]") };
  assertOneFinding(plan({ brief, items }), /^FINDING card-store: delivers: names no success criterion$/);
});

test("an item map that disagrees with delivers: is a finding on each side", () => {
  const brief = BRIEF.replace("| SC-2 | show-balance |", "| SC-2 | show-balance, card-store |");
  assertOneFinding(plan({ brief }), /^FINDING brief: the Item Map names card-store for SC-2, but its delivers: does not$/);
  const items = withItem("show-balance", "delivers: [SC-2]", "delivers: [SC-1, SC-2]");
  assertOneFinding(plan({ items }), /^FINDING brief: show-balance delivers SC-1, but the Item Map row of SC-1 does not name it$/);
});

test("an Item Map row that names an id the intent does not have is a finding", () => {
  const brief = BRIEF.replace("| SC-2 | show-balance |", "| SC-2 | show-balance, gift-box |");
  assertOneFinding(plan({ brief }), /^FINDING brief: the Item Map names gift-box for SC-2, which is no item of this intent$/);
});

test("an acceptance criterion that names no test, case id or command is a finding", () => {
  const items = withItem("card-store", "- [ ] A card of 25 shows 25 (`test/store.test.ts` :: saves a balance)", "- [ ] A card of 25 shows 25");
  assertOneFinding(plan({ items }), /^FINDING card-store: acceptance criterion 1 names no test file, case id or command in a code span; a one-time measurement goes to the brief, as a success criterion the intent review proves external with an evidence file, or its item criterion ends in \(proof: external\)$/);
});

test("a missing section is a finding, and so is one left empty", () => {
  const missing = withItem("show-balance", "## Out of Scope\n\n- Topping a card up\n\n", "");
  assertOneFinding(plan({ items: missing }), /^FINDING show-balance: no ## Out of Scope section$/);
  const empty = withItem("show-balance", "## Out of Scope\n\n- Topping a card up\n", "## Out of Scope\n");
  assertOneFinding(plan({ items: empty }), /^FINDING show-balance: ## Out of Scope is empty, give its lines or the line None\.$/);
  assert.equal(lint(plan({ items: withItem("show-balance", "- Topping a card up", "None.") })).code, 0);
});

test("a TBD or a TODO in an item is a finding", () => {
  const items = withItem("card-store", "(none)\n\n## Dependencies", "TODO pick the store\n\n## Dependencies");
  assertOneFinding(plan({ items }), /^FINDING card-store: line \d+ holds TBD or TODO$/);
});

test("a breaking test outside the item's ownership.editable is a finding", () => {
  const items = withItem("show-balance", "- Breaks: none", "- Breaks: `test/receipt.test.ts` :: the receipt reads 25 where it read 25.00");
  assertOneFinding(plan({ items }), /^FINDING show-balance: breaking test test\/receipt\.test\.ts is outside its ownership\.editable$/);
  const owned = withItem("show-balance", "- Breaks: none", "- Breaks: `test/cards.test.ts` :: the line reads 25 where it read 25.00");
  assert.equal(lint(plan({ items: owned })).code, 0);
});

test("each fixed line holds its form: a table header, a decision, a test reference, a dependency", () => {
  const cases = [
    ["card-store", "| Case | Expected behaviour | Test |", "| Case | Result |", /^FINDING card-store: ## Edge Cases table header is not \| Case \| Expected behaviour \| Test \|$/],
    ["card-store", "| reuse |", "| maybe |", /^FINDING card-store: Reuse row 1 decides maybe, a decision is reuse or create$/],
    ["card-store", "`src/money.ts:1` formats", "the money module formats", /^FINDING card-store: Reuse row 1 carries no `file:line` evidence$/],
    ["card-store", "- Adds: `test/store.test.ts` :: saves a balance", "- Adds: a store test", /^FINDING card-store: Test Plan line 1 names no test as `<path>` :: <case>$/],
    ["card-store", "- Breaks: none", "- Breaks: none\n- Also: the e2e suite", /^FINDING card-store: Test Plan line 4 has none of the prefixes Adds:, Integration with <item-id>:, Integration: none, Breaks:$/],
    ["show-balance", /- Integration with card-store: [^\n]*/, "- Integration: none", /^FINDING show-balance: Test Plan has no Integration with card-store line for its dependency card-store$/],
  ];
  for (const [id, from, to, pattern] of cases) assertOneFinding(plan({ items: withItem(id, from, to) }), pattern);
});

test("two items with no depends_on path that share an editable file are printed, and the lint stays green", () => {
  const wrap = item({ id: "gift-wrap", delivers: ["SC-2"], owns: "src/cards.ts", adds: "`test/cards.test.ts` :: wraps a card" });
  const brief = BRIEF.replace("| SC-2 | show-balance |", "| SC-2 | show-balance, gift-wrap |");
  const tree = plan({ brief, items: { ...ITEMS, "gift-wrap": wrap }, state: { ...DEPENDS, "gift-wrap": {} } });
  const result = lint(tree);
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(findings(result.out), []);
  assert.match(result.out, /^overlap show-balance \+ gift-wrap \(shares src\/cards\.ts, test\/cards\.test\.ts\): no depends_on path between them, not a finding: order them on purpose or leave them to be serialized$/m);
  assert.doesNotMatch(result.out, /overlap card-store/, "an item ordered behind another is no overlap");
});

// The sign of the new form is a numbered success criterion in the brief. A plan without it
// was written before the lint and builds from its old items (section 7, "Rollout to a host").
test("a plan written before the lint is not refused: plan-lint says so in one line and frontier prints its ready set", () => {
  const OLD_ITEM = ITEMS["card-store"].split("## Edge Cases")[0] + ITEMS["card-store"].slice(ITEMS["card-store"].indexOf("## Execution Manifest"));
  const old = OLD_ITEM.replace("delivers: [SC-1]\n", "");
  const brief = BRIEF.replace("- SC-1: ", "- ").replace("- SC-2: ", "- ").split("## Item Map")[0] + "## Constraints\n\n(none)\n";
  for (const tree of [plan({ brief, items: { "card-store": old }, state: { "card-store": {} } }), plan({ brief: null, items: { "card-store": old }, state: { "card-store": {} } })]) {
    const result = lint(tree);
    assert.equal(result.code, 0, result.out + result.err);
    assert.deepEqual(result.out.trim().split("\n"), ["plan of gift-cards was written before the plan lint, so it is not linted"]);
    const frontier = run(tree, ["frontier", "gift-cards"]);
    assert.equal(frontier.code, 0, frontier.out + frontier.err);
    assert.match(frontier.out, /^ready card-store /m);
  }
});

test("a brief that numbers its criteria makes the whole plan new, so an item cannot escape by leaving its sections out", () => {
  const old = ITEMS["card-store"].split("## Edge Cases")[0] + ITEMS["card-store"].slice(ITEMS["card-store"].indexOf("## Execution Manifest"));
  const result = lint(plan({ items: { ...ITEMS, "card-store": old.replace("delivers: [SC-1]\n", "") } }));
  assert.equal(result.code, 2, result.out);
  for (const section of ["Edge Cases", "Out of Scope", "Test Plan", "Reuse"]) {
    assert.match(result.out, new RegExp(`^FINDING card-store: no ## ${section} section$`, "m"));
  }
  assert.match(result.out, /^FINDING card-store: delivers: names no success criterion$/m);
});

test("frontier stops on a plan finding before it prints a ready set, and never lints a completed item", () => {
  const items = withItem("card-store", "- [ ] A card of 25 shows 25 (`test/store.test.ts` :: saves a balance)", "- [ ] A card of 25 shows 25");
  const stopped = run(plan({ items }), ["frontier", "gift-cards"]);
  assert.equal(stopped.code, 2, stopped.out + stopped.err);
  assert.match(stopped.out, /^FINDING card-store: acceptance criterion 1 names no test file, case id or command in a code span; a one-time measurement goes to the brief, as a success criterion the intent review proves external with an evidence file, or its item criterion ends in \(proof: external\)$/m);
  assert.doesNotMatch(stopped.out, /^ready /m);

  const clean = run(plan(), ["frontier", "gift-cards"]);
  assert.equal(clean.code, 0, clean.out + clean.err);
  assert.match(clean.out, /^ready card-store /m);

  // A completed item keeps the form of the day it landed; the frontier reads only what it delivers.
  const done = { ...DEPENDS, "card-store": { status: "completed", extra: "\n        integrated_sha: abc1234\n        review: clean\n        completed_at: 2026-11-10T08:00:00Z" } };
  const landed = run(plan({ items: { ...items, "card-store": items["card-store"].replace("## Out of Scope\n\n- Topping a card up\n\n", "") }, state: done }), ["frontier", "gift-cards"]);
  assert.equal(landed.code, 0, landed.out + landed.err);
  assert.match(landed.out, /^ready show-balance /m);
});

test("a deferred item is never linted, and the criteria it delivers stay delivered", () => {
  // show-balance waits for a later plan: its spec lost a section, and it alone delivers SC-2.
  const items = { ...ITEMS, "show-balance": ITEMS["show-balance"].replace("## Out of Scope\n\n- Topping a card up\n\n", "") };
  assert.equal(lint(plan({ items })).code, 2);
  const deferred = { ...DEPENDS, "show-balance": { depends: ["card-store"], status: "deferred", extra: "\n        deferred_reason: later" } };
  const result = lint(plan({ items, state: deferred }));
  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /^clean gift-cards: 1 open items, 2 criteria$/m);
});

// A criterion no mutant can reach carries the command or lane that proves it at the gate. The
// lint holds the name to the verification block of the config the step runs with.
const MARK = "- [ ] A card of 25 shows 25 (`test/store.test.ts` :: saves a balance)";
const marked = (name) => withItem("card-store", MARK, `- [ ] Compiles on the Windows lane (gate: ${name})`);
const GATE_CONFIG = "verification:\n  finalize:\n    - npm run check\n  windows:\n    command: npm run test:windows\n    scope: [\"src/**\"]\n";

test("a gate mark names a finalize command or a lane of the selected config, at plan-lint and at frontier", () => {
  for (const name of ["npm run check", "verification.windows", "`npm run check`"]) {
    const tree = plan({ items: marked(name) });
    write(tree.root, ".specs-inferno/config.yaml", GATE_CONFIG);
    const result = lint(tree);
    assert.equal(result.code, 0, `${name}: ${result.out}${result.err}`);
  }
  const tree = plan({ items: marked("npm run windows-only") });
  write(tree.root, ".specs-inferno/config.yaml", GATE_CONFIG);
  write(tree.root, ".specs-inferno/config.lane.yaml", "verification:\n  finalize:\n    - npm run windows-only\n");
  const expected = /^FINDING card-store: acceptance criterion 1 is marked \(gate: npm run windows-only\), which the config's verification block does not hold/m;
  assertOneFinding(tree, expected);
  assert.equal(run(tree, ["plan-lint", "gift-cards", "--config", ".specs-inferno/config.lane.yaml"]).code, 0);
  const stopped = run(tree, ["frontier", "gift-cards"]);
  assert.equal(stopped.code, 2, stopped.out + stopped.err);
  assert.match(stopped.out, expected);
  const ready = run(tree, ["frontier", "gift-cards", "--config", ".specs-inferno/config.lane.yaml"]);
  assert.equal(ready.code, 0, ready.out + ready.err);
  assert.match(ready.out, /^ready card-store /m);
});

test("a lane the config does not set, or a command neither the gate nor integrate runs, is no gate name", () => {
  for (const name of ["verification.smoke", "verification.integrate", "npm run other", "windows"]) {
    const tree = plan({ items: marked(name) });
    write(tree.root, ".specs-inferno/config.yaml", `${GATE_CONFIG}  integrate:\n    - npm run quick\n`);
    assertOneFinding(tree, new RegExp(`^FINDING card-store: acceptance criterion 1 is marked \\(gate: ${name.replace(/\./g, "\\.")}\\), which`));
  }
  const integrated = plan({ items: marked("npm run quick") });
  write(integrated.root, ".specs-inferno/config.yaml", `${GATE_CONFIG}  integrate:\n    - npm run quick\n`);
  const result = lint(integrated);
  assert.equal(result.code, 0, `a command of verification.integrate is a gate name: ${result.out}${result.err}`);
});

test("a plan without a mark lints as before and never reads the config", () => {
  const tree = plan();
  write(tree.root, ".specs-inferno/config.yaml", "verification: [npm run check]\n");
  const result = lint(tree);
  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /^clean gift-cards: 2 open items, 2 criteria$/m);
});

// A later item may cite a file an earlier item it depends on creates; a path nobody creates is
// refused at plan time, as the frontier refuses it before a dispatch.
const STORE_OWNS = "ownership:\n  editable:\n    - src/store.ts";
const REQUIRED = "  required:\n    - path: src/cards.ts\n      reason: primary implementation target";
const NEEDS_BALANCE = `${REQUIRED}\n    - path: src/balance.ts\n      reason: the balance module card-store creates`;
const creates = { ...ITEMS, "card-store": ITEMS["card-store"].replace(STORE_OWNS, `${STORE_OWNS}\n    - src/balance.ts`) };
const needing = (body) => body.replace(REQUIRED, NEEDS_BALANCE);

test("a later item may cite a file the item it depends on owns and has not made yet", () => {
  const result = lint(plan({ items: { ...creates, "show-balance": needing(ITEMS["show-balance"]) } }));
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(findings(result.out), []);
});

test("a cited file no item it depends on owns is a finding", () => {
  const alone = item({ id: "show-balance", delivers: ["SC-2"], owns: "src/cards.ts", adds: "`test/cards.test.ts` :: shows the balance" });
  const tree = plan({ items: { ...creates, "show-balance": needing(alone) }, state: { "card-store": {}, "show-balance": {} } });
  assertOneFinding(tree, /^FINDING show-balance: context\.required path does not exist: src\/balance\.ts, and no item show-balance depends on owns it$/);
});

test("a cited file the dependency completed without making is a finding", () => {
  const done = { ...DEPENDS, "card-store": { status: "completed", extra: "\n        integrated_sha: abc1234\n        review: clean\n        completed_at: 2026-11-10T08:00:00Z" } };
  const tree = plan({ items: { ...creates, "show-balance": needing(ITEMS["show-balance"]) }, state: done });
  assertOneFinding(tree, /^FINDING show-balance: context\.required path does not exist: src\/balance\.ts, and card-store, which owns it, completed without creating it$/);
});

test("a dependency through a third item counts", () => {
  const wrap = item({
    id: "gift-wrap", depends: ["show-balance"], delivers: ["SC-2"], owns: "src/cards.ts", adds: "`test/cards.test.ts` :: wraps a card",
    integration: ["show-balance: `test/cards.test.ts` :: wraps the balance shown"],
  });
  const brief = BRIEF.replace("| SC-2 | show-balance |", "| SC-2 | show-balance, gift-wrap |");
  const tree = plan({ brief, items: { ...creates, "gift-wrap": needing(wrap) }, state: { ...DEPENDS, "gift-wrap": { depends: ["show-balance"] } } });
  const result = lint(tree);
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(findings(result.out), []);
});

// A success criterion whose instrument runs only after the landing ends in `(after ship)`; only the
// brief carries that mark, spelled so the intent review's recorder reads it.
test("a success criterion marked (after ship) lints clean, a misspelled mark and an item criterion marked so are findings", () => {
  assert.equal(lint(plan({ brief: BRIEF.replace("reports 0 fail\n- SC-2", "reports 0 fail (after ship)\n- SC-2") })).code, 0);
  assertOneFinding(plan({ brief: BRIEF.replace("reports 0 fail\n- SC-2", "reports 0 fail (after-ship)\n- SC-2") }),
    /^FINDING brief: SC-1 carries an after-ship mark the scripts do not read; end its line in \(after ship\)$/);
  const items = withItem("card-store", "- [ ] A card of 25 shows 25 (`test/store.test.ts` :: saves a balance)", "- [ ] A card of 25 shows 25 (`test/store.test.ts` :: saves a balance) (after ship)");
  assertOneFinding(plan({ items }), /^FINDING card-store: acceptance criterion 1 is marked \(after ship\), which only a success criterion of the brief carries/);
});

// The brief's Tester proves line names case ids alone, of the shape the host's case opener captures.
const CASES_CONFIG = "cases:\n  files:\n    - path: integration/TEST-CASES.md\n      case: '^### (TC-\\d+)'\n";
const proves = (line) => BRIEF.replace("## Users", `Tester proves: ${line}\n\n## Users`);

test("a Tester proves line that names anything but a case id is a finding, at plan-lint and at frontier", () => {
  const tree = plan({ brief: proves("TC-1, x.md:42") });
  write(tree.root, ".specs-inferno/config.yaml", CASES_CONFIG);
  const expected = /^FINDING brief: the Tester proves line names "x\.md:42", which is no case id of the shape \/\^\(\?:TC-\\d\+\)\$\/; it names case ids alone, or reads `None\.` when the intent has no tester case$/;
  assertOneFinding(tree, expected);
  const stopped = run(tree, ["frontier", "gift-cards"]);
  assert.equal(stopped.code, 2, stopped.out + stopped.err);
  assert.match(stopped.out, new RegExp(expected.source, "m"));
  for (const line of ["TC-1, TC-2", "None."]) {
    const clean = plan({ brief: proves(line) });
    write(clean.root, ".specs-inferno/config.yaml", CASES_CONFIG);
    assert.equal(lint(clean).code, 0, line);
  }
});

test("a plan written before the lint keeps its Tester proves line, and a host with no cases section is not held to a shape", () => {
  const old = plan({ brief: proves("x.md:42").replace("- SC-1: ", "- ").replace("- SC-2: ", "- ") });
  write(old.root, ".specs-inferno/config.yaml", CASES_CONFIG);
  const result = lint(old);
  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /written before the plan lint/);
  assert.equal(lint(plan({ brief: proves("x.md:42") })).code, 0);
});

// Every check that holds a file against `ownership.editable` reads each entry, and one that cannot be read stopped the
// command at the first file held against it, in words that named neither the item nor the entry.
const owning = (entry) => withItem("show-balance", "    - src/cards.ts\n    - test", `    - src/cards.ts\n    - ${entry}\n    - test`);
const unread = (entry, why) => `show-balance: ownership.editable lists ${entry}, which cannot be read: ${why}; write it as a path or a glob, each [ with its ]`;
const OPEN = unread("src/routes/[id", "Unclosed ownership character class: [id");

test("an editable path that cannot be read is a finding that names the item and the path, at plan-lint and at frontier", () => {
  for (const [entry, why] of [
    ["src/routes/[id", "Unclosed ownership character class: [id"],
    ["src/**/[id/**", "Unclosed ownership character class: [id"],
  ]) {
    const tree = plan({ items: owning(entry) });
    for (const command of ["plan-lint", "frontier"]) {
      const result = run(tree, [command, "gift-cards"]);
      assert.deepEqual([result.code, result.out, result.err], [2, `FINDING ${unread(entry, why)}\n`, ""], `${command} ${entry}`);
    }
  }
  // The second is src/cards.ts once its folders are resolved, as a file is held against it; the last two are folders a web framework names so.
  for (const entry of ["src/routes/[id].ts", "src/[id/../cards.ts", "src/routes/[user-id]/page.ts", "src/routes/[...product-id]/page.ts"]) {
    const tree = plan({ items: owning(entry) });
    for (const command of ["plan-lint", "frontier"]) {
      const read = run(tree, [command, "gift-cards"]);
      assert.equal(read.code, 0, `${command} ${entry}: ${read.out}${read.err}`);
    }
  }
});

test("a path that cannot be read stands beside the findings on the brief, and no file of the plan is held against it", () => {
  // The list of card-store prints a file beside it, and show-balance breaks a test there.
  const items = { ...owning("src/routes/[id"), "card-store": ITEMS["card-store"].replace(MARK, `${MARK}\n- [ ] \`git grep -l balance\` prints \`src/routes/new.ts\``) };
  items["show-balance"] = items["show-balance"].replace("- Breaks: none", "- Breaks: `src/routes/new.test.ts` :: reads 25");
  const result = lint(plan({ items, brief: BRIEF.replace("| SC-2 | show-balance |\n", "") }));
  assert.deepEqual([result.code, result.out, result.err], [2, `FINDING brief: SC-2 has no row in the Item Map\nFINDING ${OPEN}\n`, ""]);
});

test("an item that is completed, deferred or without a spec is not read for it", () => {
  const completed = { status: "completed", extra: "\n        integrated_sha: abc1234\n        review: clean\n        completed_at: 2026-11-10T08:00:00Z" };
  for (const closed of [completed, { status: "deferred", extra: "\n        deferred_reason: later" }]) {
    const result = lint(plan({ items: owning("src/routes/[id"), state: { ...DEPENDS, "show-balance": { depends: ["card-store"], ...closed } } }));
    assert.equal(result.code, 0, result.out + result.err);
  }
  const gone = lint(plan({ items: { "card-store": ITEMS["card-store"] } }));
  assert.match(gone.out, /^FINDING show-balance: no work-item spec on disk for this ledger item$/m, gone.err);
});

test("frontier says it of a plan written before the lint, before it holds a path against the entry", () => {
  const items = { "card-store": ITEMS["card-store"].replace("    - src/store.ts\n    - test", "    - src/store.ts\n    - src/routes/[id\n    - test"),
    "show-balance": ITEMS["show-balance"].replace("  required:\n", "  required:\n    - path: src/routes/new.ts\n      reason: what card-store creates\n") };
  const old = plan({ items, brief: null });
  assert.equal(lint(old).code, 0);
  const stopped = run(old, ["frontier", "gift-cards"]);
  assert.deepEqual([stopped.code, stopped.out, stopped.err], [2, `INVALID ${OPEN.replace("show-balance", "card-store")}\n`, ""]);

  const text = ITEMS["show-balance"].replace(/editable:\n(?: {4}- .*\n)+/, "editable: src/cards.ts\n");
  const listless = run(plan({ items: { ...ITEMS, "show-balance": text }, brief: null }), ["frontier", "gift-cards"]);
  assert.match(listless.out, /^INVALID show-balance: ownership\.editable must contain at least one path$/m, listless.err);
});

test("an editable path of another intent that cannot be read is that intent's own finding, and stops this plan nowhere", () => {
  const wrap = item({ id: "gift-wrap", intent: "gift-boxes", delivers: ["SC-1"], owns: "src/box.ts", adds: "`test/box.test.ts` :: wraps it", edits: ["src/routes/[id", "src/routes/new.ts"] });
  const others = { "gift-boxes": { items: { "gift-wrap": {} }, specs: { "gift-wrap": wrap } } };
  assertOneFinding(plan({ items: owning("src/routes/new.ts"), others }), /^FINDING show-balance: owns src\/routes\/new\.ts, which the base lacks and gift-boxes\/gift-wrap creates; /);
});
