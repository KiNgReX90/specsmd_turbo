const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

// What the code of an item judges (run-plan-lint-form.cjs): an item of an intent planned under the new rules says
// it in `input:`, and one that judges a text of somebody else, or the order of events, holds its closed form. And the
// brief of such an intent opens with a Goal of at most four sentences, the story its owner reads.

const { BRIEF, DEPENDS, ITEMS, NEW_ITEMS, assertOneFinding, findings, lint, plan, run, write } = require("./run-plan-lint-fixture.cjs");

const NEW = "0.1.86";
const FORM = {
  Input: "- card number: typed by a person on the card page",
  Out: "- balance page: `src/cards.ts`\n\n| Input | balance page |\n| --- | --- |\n| card number | balance |",
  Allowed: "- balance: the amount `src/store.ts` holds for that number",
  Else: "- balance line: reads `unknown`",
  Lost: "0 of 240 real cards.",
  Harm: "A shopper who sees the balance of another.",
  Finding: "An amount that no row of the store holds.",
  Proof: "`test/store.test.ts` :: a marker in every field never comes out",
};
const formText = (fields) => `## Closed form\n\n${Object.entries(fields).map(([name, text]) => `### ${name}\n\n${text}\n`).join("\n")}\n`;

/** An item of the fixture that says `input` in its front matter, and holds the closed form of `fields` behind its criteria. */
const said = (id, input, fields) => ITEMS[id].replace("complexity: low\n", `complexity: low\n${input}\n`)
  .replace("## Edge Cases\n", () => `${fields ? formText(fields) : ""}## Edge Cases\n`);
/** A plan whose item card-store says `input` and holds `fields`, beside one on our own text, planned under `flow`. */
const planOf = (input, fields, { flow = NEW, ...rest } = {}) =>
  plan({ items: { "card-store": said("card-store", input, fields), "show-balance": NEW_ITEMS["show-balance"] }, flow, ...rest });
const clean = (tree, why) => {
  const result = lint(tree);
  assert.deepEqual([result.code, result.out], [0, "clean gift-cards: 2 open items, 2 criteria\n"], `${why}: ${result.err}`);
};
const card = (finding) => new RegExp(`^FINDING card-store: ${finding.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);

test("an item without input: is refused, the field named, at plan-lint and at frontier", () => {
  const expected = card("input is missing: one or more of own, person, program, events");
  for (const none of ["mode: autopilot", "input:", "input: []"]) assertOneFinding(planOf(none), expected);
  const stopped = run(planOf("mode: autopilot"), ["frontier", "gift-cards"]);
  assert.deepEqual([stopped.code, stopped.err], [2, ""], stopped.out);
  assert.match(stopped.out.trim(), expected);
});

test("input: program and no closed form is refused, its eight fields named in one line", () => {
  for (const [input, value] of [["input: program", "program"], ["input: events", "events"], ["input: [person, program]", "person and program"]]) {
    assertOneFinding(planOf(input), card(`## Closed form has no Input, Out, Allowed, Else, Lost, Harm, Finding, Proof, which an input of ${value} owes`));
  }
});

test("input: program with an empty field is refused, the field named", () => {
  assertOneFinding(planOf("input: program", { ...FORM, Else: "" }), card("## Closed form has no Else, which an input of program owes"));
  for (const name of Object.keys(FORM)) {
    const { [name]: gone, ...rest } = FORM;
    assertOneFinding(planOf("input: program", rest), card(`## Closed form has no ${name}, which an input of program owes`));
    assert.ok(gone);
  }
});

test("a field that says nothing, and an entry that does, are findings, as an unfilled template leaves them", () => {
  for (const none of ["-", "?", "...", "n/a", "**None.**", "<!-- count the rows -->", "{{!-- lost: what a real user loses by it --}}\n{{closed_form.lost}}"]) {
    assertOneFinding(planOf("input: program", { ...FORM, Lost: none }), card("## Closed form has no Lost, which an input of program owes"));
    assertOneFinding(planOf("input: program", { ...FORM, Else: `${FORM.Else}\n- card line: ${none.split("\n").at(-1)}` }),
      card("## Closed form gives entry 2 under Else no name or no text: write each as - <name>: <text>"));
  }
});

test("input: own and no section passes, and so does a judged text with a whole form", () => {
  clean(planOf("input: own"), "own");
  clean(planOf("input: own", { Allowed: "A note." }), "a section nobody asked for");
  for (const input of ["input: program", "input: person, events", "input: [person, program]"]) clean(planOf(input, FORM), input);
  assertOneFinding(planOf("input: person", { ...FORM, Out: "" }), card("## Closed form has no Out, which an input of person owes"));
  const table = "| State | Event | Outcome |\n| --- | --- | --- |\n| open | pay | paid |";
  clean(planOf("input: events", { ...FORM, Allowed: table }), "a table of state and event");
});

test("a value outside the four, and own beside another, are findings", () => {
  assertOneFinding(planOf("input: lockfile"), card("input holds lockfile, and its values are own, person, program, events"));
  assertOneFinding(planOf("input: [program, Cargo, stack]", FORM), card("input holds Cargo, stack, and its values are own, person, program, events"));
  assertOneFinding(planOf("input: [own, program]", FORM), card("input holds own beside program: own says the code judges no text of another and no order of events"));
  const [, owed] = findings(lint(planOf("input: [own, program, Cargo]")).out).slice(-2);
  assert.match(owed, card("## Closed form has no Input, Out, Allowed, Else, Lost, Harm, Finding, Proof, which an input of program owes"), "whatever stands beside it");
});

test("Input, Out, Allowed and Else are lists of a name and a text, since the dispatches and the reviews read them by name", () => {
  const LIST = "write each as - <name>: <text>";
  const EVENTS = `${LIST}, or as a row under | State | Event | Outcome |`;
  for (const field of ["Input", "Out", "Allowed", "Else"]) {
    assertOneFinding(planOf("input: program", { ...FORM, [field]: "Everything the page knows." }), card(`## Closed form lists no entry under ${field}: ${LIST}`));
    assertOneFinding(planOf("input: program", { ...FORM, [field]: `${FORM[field].split("\n")[0]}\n- a second one\n- : a third${FORM[field].slice(FORM[field].split("\n")[0].length)}` }),
      card(`## Closed form gives entry 2, 3 under ${field} no name or no text: ${LIST}`));
  }
  const grid = "| | pay | cancel |\n| --- | --- | --- |\n| open | paid | closed |";
  assertOneFinding(planOf("input: events", { ...FORM, Allowed: grid }), card(`## Closed form lists no entry under Allowed: ${EVENTS}`));
  assertOneFinding(planOf("input: events", { ...FORM, Else: "Nothing happens." }), card(`## Closed form lists no entry under Else: ${LIST}`));
});

// The way out nobody looked at is the one that leaks, and a planner that fills each cell has looked at each.
test("each way in has an outcome against each place its text can end up, else the finding names the pair", () => {
  const WAYS = { ...FORM, Input: "- card number: typed by a person\n- till slip: printed by the till" };
  const PLACES = ["- balance page: `src/cards.ts`", "- `mail`: `src/mail.ts`, outside the item"];
  const out = (...rows) => ({ ...WAYS, Out: [...PLACES, "", ...rows].join("\n") });
  const HEAD = ["| Input | balance page | mail |", "| --- | --- | --- |"];
  const FULL = ["| card number | balance | `balance line` |", "| till slip | balance line | balance, balance line |"];
  const TABLE = "fill the table under Out, a row per entry of Input and a column per place: | Input | <place> |";
  const none = (...pairs) => card(`## Closed form has no outcome for ${pairs.join(", ")}: ${TABLE}`);
  clean(planOf("input: program", out(...HEAD, ...FULL)), "a whole table");
  assertOneFinding(planOf("input: program", out(...HEAD, FULL[0])), none("till slip against balance page", "till slip against mail"));
  assertOneFinding(planOf("input: program", out("| Input | balance page |", "| --- | --- |", "| card number | balance |", "| till slip | balance |")),
    none("card number against mail", "till slip against mail"));
  for (const empty of ["", "-", "?"]) assertOneFinding(planOf("input: program", out(...HEAD, FULL[0], `| till slip | balance | ${empty} |`)), none("till slip against mail"));
  assertOneFinding(planOf("input: program", out("The mail shows no balance.")),
    none("card number against balance page", "card number against mail", "till slip against balance page", "till slip against mail"));
  assertOneFinding(planOf("input: events", out(...HEAD, FULL[0])), none("till slip against balance page", "till slip against mail"));
});

test("a cell names entries of Allowed or Else, but for events, whose Allowed is a table of its own", () => {
  const cell = (text) => ({ ...FORM, Out: FORM.Out.replace("| card number | balance |", `| card number | ${text} |`) });
  const strange = card("## Closed form gives card number against balance page an outcome that names no entry of Allowed or Else");
  for (const text of ["the amount", "balance or so", "balance, the amount"]) assertOneFinding(planOf("input: program", cell(text)), strange);
  clean(planOf("input: [program, events]", cell("the amount")), "events beside another");
  const comma = { ...cell("balance, if any"), Allowed: "- balance, if any: the amount of the store" };
  clean(planOf("input: program", comma), "a comma inside the name");
  for (const field of ["Allowed", "Else"]) {
    assertOneFinding(planOf("input: program", { ...cell("the amount"), [field]: "" }), card(`## Closed form has no ${field}, which an input of program owes`));
  }
});

test("a name is the same in capitals, in the lists, in the table under Out and in its cells", () => {
  const out = (place, head, way, text) => ({ ...FORM, Out: `- ${place}: \`src/cards.ts\`\n\n| Input | ${head} |\n| --- | --- |\n| ${way} | ${text} |` });
  for (const form of [out("balance page", "Balance page", "Card number", "Balance, BALANCE LINE"), out("Balance Page", "balance page", "card number", "balance"),
    { ...out("balance page", "balance page", "card number", "balance"), Input: "- Card Number: typed by a person", Allowed: "- Balance: the amount of the store" }]) {
    clean(planOf("input: program", form), form.Out);
  }
});

test("a way in that never reaches a place says so in its cell, in the word the template gives", () => {
  const template = fs.readFileSync(path.join(__dirname, "../../../../planner/templates/work-item.md.hbs"), "utf8");
  const [, word] = /\{\{!-- out: .*?, or ([a-z]+) where that way in cannot reach that place --\}\}/.exec(template) || [];
  assert.equal(word, "never");
  const cells = (card, slip) => ({ ...FORM, Input: `${FORM.Input}\n- till slip: printed by the till`,
    Out: `- balance page: \`src/cards.ts\`\n- mail: \`src/mail.ts\`\n\n| Input | balance page | mail |\n| --- | --- | --- |\n| card number | balance | ${card} |\n| till slip | balance | ${slip} |` });
  clean(planOf("input: program", cells(word, "`Never`")), "the whole cell");
  const strange = card("## Closed form gives card number against mail an outcome that names no entry of Allowed or Else");
  for (const text of ["balance, never", "never ever"]) assertOneFinding(planOf("input: program", cells(text, "balance")), strange);
});

test("a facts mark that names one fact is refused at plan-lint, and a whole one passes, as does either in an old intent", () => {
  const marked = (mark) => said("card-store", "input: own").replace(/^(- \[ \] .*)$/m, (line) => `${line} (facts: ${mark})`);
  const planWith = (mark, flow = NEW) => plan({ items: { "card-store": marked(mark), "show-balance": NEW_ITEMS["show-balance"] }, flow });
  const [whole, one] = ["paid = yes | no; card = open | lost", "paid = yes | no"];
  clean(planWith(whole), "a whole mark");
  assertOneFinding(planWith(one), card("the facts mark of criterion 1 names fewer than two facts, which is no combination: leave the mark out: (facts: <fact> = <value> | <value>; <fact> = <value> | <value>)"));
  clean(planWith(one, "0.1.85"), "an old intent");
  // A value in a code span is no test, and a criterion owes one as it did.
  const bare = said("card-store", "input: own").replace(/^- \[ \] .*$/m, "- [ ] The page says how a card stands (facts: paid = `yes` | `no`; card = `open` | `lost`)");
  assertOneFinding(plan({ items: { "card-store": bare, "show-balance": NEW_ITEMS["show-balance"] }, flow: NEW }), /^FINDING card-store: acceptance criterion 1 names no test file, case id or command in a code span/);
});

test("an old intent with neither passes as it did, and so does one that holds a broken form", () => {
  for (const flow of [null, "0.1.85"]) {
    clean(plan({ flow }), "neither");
    clean(planOf("input: lockfile", { Else: "" }, { flow }), "a broken form");
    clean(planOf("input: program", { ...FORM, Out: "- mail: `src/mail.ts`" }, { flow }), "a place without a column");
    const given = run(plan({ flow }), ["frontier", "gift-cards"]);
    assert.equal(given.code, 0, given.out + given.err);
    assert.match(given.out, /^ready card-store /m);
  }
});

test("an item a builder took, a completed one and a deferred one are left as they are", () => {
  const took = planOf("input: program");
  write(took.root, ".specs-inferno/intents/gift-cards/reviews/card-store.yaml", "item: card-store\nverdict: fix\n");
  clean(took, "a builder took it");
  for (const closed of [{ status: "completed", extra: "\n        integrated_sha: abc1234\n        review: clean\n        completed_at: 2026-11-10T08:00:00Z" },
    { status: "deferred", extra: "\n        deferred_reason: later" }]) {
    const result = lint(planOf("mode: autopilot", undefined, { state: { ...DEPENDS, "card-store": closed } }));
    assert.deepEqual([result.code, findings(result.out)], [0, []], closed.status + result.err);
  }
});

// A brief without a numbered criterion is how a plan from before the lint is known. One the planner writes
// today would pass it unread that way, every item with it.
test("a new intent whose brief numbers no criterion, or that has no brief, is refused, and an old one passes unlinted", () => {
  const unnumbered = BRIEF.replace("- SC-1: ", "- ").replace("- SC-2: ", "- ");
  for (const [brief, finding] of [[unnumbered, "brief: no success criterion is numbered SC-<n>"], [null, "brief: the intent has no brief.md"]]) {
    const tree = plan({ brief, flow: NEW });
    for (const command of ["plan-lint", "frontier"]) {
      const result = run(tree, [command, "gift-cards"]);
      assert.deepEqual([result.code, result.out, result.err], [2, `FINDING ${finding}\n`, ""], command);
    }
    const old = lint(plan({ brief }));
    assert.deepEqual([old.code, old.out], [0, "plan of gift-cards was written before the plan lint, so it is not linted\n"], old.err);
  }
});

const GOAL = "A shopper sees the balance of a gift card.";
const told = (goal, flow = NEW) => plan({ brief: BRIEF.replace(`${GOAL}\n`, () => goal), items: flow ? NEW_ITEMS : ITEMS, flow });
const STORY = "A shopper holds a gift card. They type its number and see what is left! Is it empty? " +
  "When the page is wrong, they stand at the till with a card that `src/cards.ts` calls full.";

test("a new brief whose Goal is empty, or is left out, is refused at plan-lint and at frontier", () => {
  const empty = /^FINDING brief: ## Goal is empty$/;
  for (const none of ["", "(none)\n", "None.\n", "<!-- who it is,\nwhat they do -->\n", "{{!-- goal: a story --}}\n{{goal}}\n", "`src/cards.ts`\n"]) assertOneFinding(told(none), empty);
  assertOneFinding(plan({ brief: BRIEF.replace(`## Goal\n\n${GOAL}\n\n`, ""), items: NEW_ITEMS, flow: NEW }), empty);
  const stopped = run(told(""), ["frontier", "gift-cards"]);
  assert.deepEqual([stopped.code, stopped.out, stopped.err], [2, "FINDING brief: ## Goal is empty\n", ""]);
});

test("a new brief whose Goal is longer than four sentences is refused, and one of four passes", () => {
  const long = (count) => new RegExp(`^FINDING brief: ## Goal has ${count} sentences, at most 4$`);
  clean(told(`${STORY}\n`), "four");
  clean(told(`${STORY.replaceAll(" ", "\n")}\n`), "four, a word a line");
  clean(told(`${STORY.replace("full.", "full")}\n`), "the last one without its period");
  clean(told("Version 2.5 of the page reads `a. b. c. d. e.` and card.ts of shop.example... and says so.\n"), "a period inside a word or a code span ends nothing");
  assertOneFinding(told(`${STORY} It is over.\n`), long(5));
  assertOneFinding(told(`${STORY} It is over\n`), long(5));
  assertOneFinding(told(`${STORY.replace("gift card.", 'gift \"card.\"')} (It is over.) **It is.**\n`), long(6));
  assertOneFinding(told("- a card\n- a number\n- a balance\n- a till\n- a shopper\n"), long(5));
  assertOneFinding(told("A card\n\nA number\n\nA balance\n\nA till\n\nA shopper\n"), long(5));
});

test("the Goal of an old intent is its own, empty or long", () => {
  for (const goal of ["", `${STORY} It is over. So it is.\n`]) clean(told(goal, null), "an old intent");
  clean(plan({ brief: BRIEF.replace(`${GOAL}\n`, ""), flow: "0.1.85" }), "an intent of the version before");
});
