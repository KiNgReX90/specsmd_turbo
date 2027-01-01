const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const SCRIPTS = "../../orchestrator/skills/orchestrate/scripts";
const { validateWorkItem } = require(`${SCRIPTS}/team-scheduler.cjs`);
const { readItemSpec } = require(`${SCRIPTS}/run-lib.cjs`);
const { acceptanceCriteria } = require(`${SCRIPTS}/run-mutant-coverage.cjs`);
const { tempDir } = require(`${SCRIPTS}/test-temp.cjs`);
const { writeFile } = require(`${SCRIPTS}/test-write.cjs`);
const { codexSkillFile } = require(`${SCRIPTS}/test-codex-text.cjs`);
const { FIELDS, readForm } = require(`${SCRIPTS}/run-closed-form.cjs`);

const templatePath = path.resolve(__dirname, "../templates/work-item.md.hbs");
const briefPath = path.resolve(__dirname, "../templates/brief.md.hbs");
const agentPath = path.resolve(__dirname, "../agent.md");
const AGENTS = path.resolve(__dirname, "../..");
const headings = (text) => text.split("\n").filter((line) => /^## /.test(line));

test("planner body tells the planner to list the tests the change reaches", () => {
  const agent = fs.readFileSync(agentPath, "utf8");
  const template = fs.readFileSync(templatePath, "utf8");

  assert.match(agent, /blast-radius grep/);
  assert.match(agent, /git grep -n/);
  const manifest = template.split("## Execution Manifest")[1].split("## Technical Notes")[0];
  assert.doesNotMatch(manifest, /^#/m, "the manifest carries no comment lines; the rule lives in the planner body");
});

test("planner body carries the blast radius rule and the per-surface test count", () => {
  const agent = fs.readFileSync(agentPath, "utf8");

  assert.match(agent, /\*\*Blast radius is measured\.\*\*/);
  assert.match(agent, /one test per surface/);
});

// A surface with its own text to fetch or module to read costs its builder as much context as an item of its own.
test("every planner text splits an item past three surfaces that each have their own sources to read", () => {
  for (const file of [agentPath, codexSkillFile("specsmd-inferno-planner", "references/procedure.md")]) {
    const text = fs.readFileSync(file, "utf8");
    assert.match(text, /past three surfaces that each have their own sources to read/, path.basename(file));
    assert.match(text, /what they share goes in the first item and the others wait on it/, path.basename(file));
    assert.match(text, /each surface's own sources (?:as files|counted)/, path.basename(file));
  }
});

// The ledger grows with every intent, so its outline is what a planner reads first and one entry's lines after it.
test("no planner text reads the whole ledger in its first batch, and each reads its outline there", () => {
  const first = [
    [agentPath, /^First round, batched: .*$/m],
    [codexSkillFile("specsmd-inferno-planner", "SKILL.md"), /^2\. Read applicable `AGENTS\.md` files.*$/m],
    [codexSkillFile("specsmd-inferno-planner", "references/procedure.md"), /^2\. Read config.*$/m],
  ];
  for (const [file, line] of first) {
    const batch = line.exec(fs.readFileSync(file, "utf8"));
    assert.ok(batch, `${path.basename(file)} names its first reads`);
    assert.match(batch[0], /`run\.cjs intents`/, path.basename(file));
    assert.doesNotMatch(batch[0], /state\.yaml|\bstate\b/, path.basename(file));
  }
  for (const file of [agentPath, codexSkillFile("specsmd-inferno-planner", "references/procedure.md")]) {
    assert.match(fs.readFileSync(file, "utf8"), /every non-completed intent (?:by its )?`run\.cjs intents`/, path.basename(file));
  }
});

test("work item template exposes the execution contract", () => {
  const template = fs.readFileSync(templatePath, "utf8");

  for (const token of [
    "depends_on:",
    "kind:",
    "context:",
    "required:",
    "patterns:",
    "tests:",
    "ownership:",
    "editable:",
  ]) {
    assert.match(template, new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }
});

test("work item contract accepts overlapping ownership", () => {
  const first = {
    id: "item-1",
    kind: "behavior",
    context: {
      required: [{ path: "src/feature.js", reason: "primary implementation" }],
      patterns: [{ path: "src/existing.js", reason: "local pattern" }],
      tests: [{ path: "test/feature.test.js", reason: "coverage target" }],
    },
    ownership: {
      editable: ["src/feature.js"],
    },
  };
  const second = {
    id: "item-2",
    kind: "behavior",
    context: {
      required: [{ path: "src/feature.js", reason: "shared implementation" }],
      patterns: [{ path: "src/existing.js", reason: "local pattern" }],
      tests: [{ path: "test/feature.test.js", reason: "coverage target" }],
    },
    ownership: {
      editable: ["src/feature.js"],
    },
  };

  assert.equal(validateWorkItem(first).valid, true);
  assert.equal(validateWorkItem(second).valid, true);
});

test("work item contract rejects missing required context", () => {
  const invalid = {
    id: "item-3",
    kind: "behavior",
    context: {
      required: [],
      patterns: [{ path: "src/existing.js", reason: "local pattern" }],
      tests: [{ path: "test/feature.test.js", reason: "coverage target" }],
    },
    ownership: {
      editable: ["src/feature.js"],
    },
  };

  assert.deepEqual(validateWorkItem(invalid), {
    valid: false,
    errors: ["item-3: context.required must contain at least one path"],
  });
});

test("work item template and planner body carry the wiring blocks", () => {
  const template = fs.readFileSync(templatePath, "utf8");
  const agent = fs.readFileSync(agentPath, "utf8");

  for (const token of ["provides:", "consumes:", "seam:"]) {
    assert.match(template, new RegExp(token));
    assert.match(agent, new RegExp(token));
  }
});

// frontier prints the callers of what an item writes through, so every planner text and the
// template carry the same optional `writes:` line, and the template renders one name per dash.
test("work item template and every planner text carry the optional writes list", () => {
  const texts = [agentPath, codexSkillFile("specsmd-inferno-planner", "references/procedure.md")];
  const lines = texts.map((file) => fs.readFileSync(file, "utf8").split("\n").find((line) => line.startsWith("writes:")));
  for (const [index, line] of lines.entries()) {
    assert.ok(line, `${path.basename(texts[index])} carries a writes: line`);
    assert.equal(line.replace(/\s+/g, " "), "writes: [save_item] # optional, functions written through");
  }
  const template = fs.readFileSync(templatePath, "utf8");
  assert.match(template, /\{\{#if writes\}\}\nwrites:\n\{\{#each writes\}\}\n {4}- \{\{this\}\}\n\{\{\/each\}\}\n\{\{\/if\}\}/);
});

// An edge to another intent holds this one through that intent's whole run, so the planner text asks
// it for the piece an item reads there, and the template renders that piece one key a line.
test("the planner text asks an edge for its builds_on entry, and the template renders one", () => {
  const agent = fs.readFileSync(agentPath, "utf8");
  const ownership = agent.split("\n").find((line) => line.startsWith("**Ownership is recorded truthfully.**"));
  assert.match(ownership, /A `depends_on_intents` edge needs an item whose `builds_on:` names a file, symbol, field or migration that an item of the prerequisite creates and the base lacks/);
  assert.match(ownership, /shared files, lists, pins and regenerated manifests are folds the second to land resolves, never edges, and a sweep goes last/);
  assert.match(agent, /- \*\*depend\*\*: a distinct deliverable that reads what another creates\./);

  const template = fs.readFileSync(templatePath, "utf8");
  const block = template.split("{{#if builds_on}}\n")[1].split("## Technical Notes")[0];
  assert.match(block, /^builds_on:\n\{\{#each builds_on\}\}\n {4}- intent: \{\{this\.intent\}\}\n/);
  for (const key of ["item", "path", "symbol", "keep"]) assert.ok(block.split("\n").includes(`      ${key}: {{this.${key}}}`), key);
  const comment = template.split("\n").find((line) => line.startsWith("{{!-- builds_on:"));
  for (const key of ["intent", "item", "path", "symbol", "keep"]) assert.match(comment, new RegExp(`\\b${key}\\b`), key);
});

// Taking a small piece out of another intent is the one repair that edits that intent's entry.
test("the planner text leaves another intent's entry alone unless a plan-lint finding names it", () => {
  assert.match(fs.readFileSync(agentPath, "utf8"), /never overwrite blind, nor another intent's entry unless a plan-lint finding names it\./);
});

function wired(wiring) {
  return {
    id: "item-4",
    kind: "behavior",
    context: {
      required: [{ path: "src/feature.js", reason: "primary implementation" }],
      patterns: [{ path: "src/existing.js", reason: "local pattern" }],
      tests: [{ path: "test/feature.test.js", reason: "coverage target" }],
    },
    ownership: { editable: ["src/feature.js"] },
    ...wiring,
  };
}

test("work item contract accepts well-formed provides and consumes", () => {
  const item = wired({
    provides: [{ kind: "table", name: "dossiers" }],
    consumes: [
      { kind: "command", name: "save_dossier", seam: "e2e/save.spec.ts" },
      { kind: "table", name: "dossiers" },
    ],
  });

  assert.deepEqual(validateWorkItem(item), { valid: true, errors: [] });
});

test("work item contract rejects a consumed command or event with no seam", () => {
  const item = wired({
    consumes: [
      { kind: "command", name: "save_dossier" },
      { kind: "event", name: "scan_done", seam: " " },
    ],
  });

  assert.deepEqual(validateWorkItem(item).errors, [
    "item-4: consumes[0].seam must name the test that crosses the bridge for command save_dossier",
    "item-4: consumes[1].seam must name the test that crosses the bridge for event scan_done",
  ]);
});

test("work item contract rejects a wiring entry with an unknown kind or no name", () => {
  const item = wired({ provides: [{ kind: "query", name: "x" }, { kind: "event" }], consumes: [] });

  assert.deepEqual(validateWorkItem(item).errors, [
    "item-4: provides[0].kind must be command, table or event",
    "item-4: provides[1].name must be a non-empty string",
    "item-4: consumes must list at least one entry when the item declares it",
  ]);
});

// The spec says more before the build starts: four sections a script can read without guessing.
test("work item template carries the four sections in fixed headings and a fixed shape", () => {
  const template = fs.readFileSync(templatePath, "utf8");

  assert.deepEqual(headings(template), [
    "## Description",
    "## Acceptance Criteria",
    "## Closed form",
    "## Edge Cases",
    "## Out of Scope",
    "## Test Plan",
    "## Reuse",
    "## Execution Manifest",
    "## Technical Notes",
    "## Dependencies",
  ]);
  assert.match(template, /^delivers: \[\{\{#each delivers\}\}/m, "the item names the brief's success criteria it delivers");
  for (const line of [
    "| Case | Expected behaviour | Test |",
    "| {{this.case}} | {{this.expected}} | {{this.test}} |",
    "- Adds: {{this}}",
    "- Integration with {{this.item}}: {{this.test}}",
    "- Integration: none",
    "- Breaks: {{this}}",
    "- Breaks: none",
    "| Structure | Decision | Evidence |",
    "| {{this.structure}} | {{this.decision}} | {{this.evidence}} |",
    "None.",
  ]) {
    assert.ok(template.split("\n").includes(line), `template line: ${line}`);
  }
});

// Plan lint, the dispatches and the reviews all read `input:` and the section by run-closed-form.cjs, so what the template
// renders has to be what that reader takes.
test("work item template renders input: under the grade, and a closed form its reader takes as whole, only when it is given", () => {
  const template = fs.readFileSync(templatePath, "utf8");
  assert.match(template, /^complexity: .*\ninput: \[\{\{#each input\}\}\{\{this\}\}\{\{#unless @last\}\}, \{\{\/unless\}\}\{\{\/each\}\}\]\n/m);

  const [before, rest] = template.split("{{#if closed_form}}\n");
  const [block, after] = rest.split("{{/if}}\n");
  assert.match(block, /^## Closed form\n/);
  assert.match(after, /^## Edge Cases\n/);
  const asked = [...block.matchAll(/^### (.+)\n\n\{\{!-- (\w+): /gm)].map((match) => [match[1], match[2]]);
  assert.deepEqual(asked, FIELDS.map((name) => [name, name.toLowerCase()]), "each field says under its heading what it holds");

  const rendered = block.replace(/^\{\{(?:!--.*--|#each .*|\/each)\}\}\n/gm, "")
    .replace(/\{\{this\.(\w+)\}\}/g, "a $1").replace(/\{\{closed_form\.(\w+)\}\}/g, "a word on $1")
    .replace(/\{\{[#/]each[^}]*\}\}/g, "").replace(/\{\{this\}\}/g, "an outcome");
  const form = readForm(`---\ninput: [program]\n---\n\n${rendered}`);
  assert.deepEqual([form.complete, form.missing], [true, []]);
  for (const entries of Object.values(form.entries)) assert.deepEqual(entries, [{ name: "a name", text: "a text" }]);
  assert.deepEqual(form.cells, [{ input: "a input", out: "a name", outcome: "an outcome" }], "the table of ways in against places");
  assert.deepEqual([form.fields.Lost, form.fields.Proof], ["a word on lost", "a word on proof"]);
  const says = (name) => new RegExp(`^\\{\\{!-- ${name}: (.*) --\\}\\}$`, "m").exec(block)[1];
  assert.match(says("input"), /every stored column such a text can stand in, from the schema, so that a row an earlier version wrote is a way in too/);
  assert.match(says("out"), /every place the text can end up, also where code outside the item writes it/);
  assert.match(says("proof"), /the item's first test, which walks the table of input against out end to end and is seen red before any other line/);
  assert.match(says("proof"), /a marker in every field of every input form and in every stored column input names, and searches every place out names/);

  const comment = before.split("\n").find((line) => line.startsWith("{{!-- closed_form: "));
  assert.match(comment, /Each entry of allowed, and else, has an acceptance criterion of its own/);
  assert.match(comment, /No other sentence of the item, the description included, promises more than this section/);
});

test("the planner text says what owes a closed form, beside the acceptance criteria", () => {
  const agent = fs.readFileSync(agentPath, "utf8").split("\n\n");
  const at = agent.findIndex((paragraph) => paragraph.startsWith("**A promise without an end gets a closed form.**"));
  assert.ok(agent[at - 1].startsWith("**Acceptance criteria and test placement.**"));
  for (const token of ["`input:`", "`own`", "`person`", "`program`", "`events`", "`## Closed form`"]) assert.ok(agent[at].includes(token), token);
  assert.match(agent[at], /only stores or shows is `own`/);
  assert.match(agent[at], /\. Input names the doors into the app and every stored column such a text can stand in, from the schema\. Out names every place that text can end up, also where code outside the item writes it\. /);
  assert.match(agent[at], /Each line of Allowed, and Else, has its own criterion, and no other sentence promises more\.$/);
});

test("brief template numbers its success criteria and carries the item map", () => {
  const brief = fs.readFileSync(briefPath, "utf8");

  assert.deepEqual(headings(brief), [
    "## Goal",
    "## Users",
    "## Problem",
    "## Success Criteria",
    "## Item Map",
    "## Constraints",
    "## Notes",
  ]);
  assert.ok(brief.split("\n").includes("- {{this.id}}: {{this.text}}{{#if this.after_ship}} (after ship){{/if}}"), "a success criterion line carries its SC-<n> id, and its after-ship mark");
  assert.match(brief, /\{\{!-- after_ship: a criterion whose instrument runs only once the intent landed on the base branch/, "the template says when a criterion is marked after ship");
  assert.ok(brief.split("\n").includes("| Criterion | Items |"), "the item map is a table of criterion and items");
});

test("every planner text tells the planner to fill the four sections and number the criteria", () => {
  const texts = [agentPath, codexSkillFile("specsmd-inferno-planner", "references/procedure.md")];

  for (const file of texts) {
    const text = fs.readFileSync(file, "utf8");
    for (const token of ["`delivers:`", "Edge Cases", "Out of Scope", "Test Plan", "Reuse", "`SC-<n>`", "Item Map", "`None.`"]) {
      assert.ok(text.includes(token), `${path.basename(file)} names ${token}`);
    }
    assert.match(text, /a breaking test belongs to the item that breaks it/, path.basename(file));
    assert.match(text, /Technical Notes the settled decisions, one line each, and neither what the code does/, path.basename(file));
  }
});

// A builder opens every manifest path before it edits, so an item that also explains that code
// is read twice: the template says what the two prose sections hold, and a note is one line.
test("work item template keeps the description and the technical notes to what a builder cannot read in the code", () => {
  const template = fs.readFileSync(templatePath, "utf8");
  const slot = (heading) => template.split(`## ${heading}\n\n`)[1].split("\n## ")[0];

  assert.match(slot("Description"), /^\{\{!-- description: what changes and why, .*Never what the code does: the builder opens every manifest path before it edits/);
  assert.match(slot("Technical Notes"), /^\{\{!-- technical_notes: one line per settled decision \(the decision, the choice, the reason\).*a high item always carries its decisions\. Never what the code does --\}\}\n/);
  assert.match(slot("Technical Notes"), /\{\{#each technical_notes\}\}\n- \{\{this\}\}\n\{\{\/each\}\}/, "one dash line per note");
});

test("the contract reviewer checks each edge-case row and every builder builds the rows and the test plan", () => {
  const reviewer = fs.readFileSync(path.join(AGENTS, "reviewer/agent.md"), "utf8");
  const check = reviewer.split("\n").find((line) => line.startsWith("1. **Every criterion is proven.**"));

  assert.match(check, /each row of its Edge Cases/);
  const builders = [
    path.join(AGENTS, "builder/agent.md"),
    codexSkillFile("specsmd-inferno-builder", "references/procedure.md"),
  ];
  for (const file of builders) {
    assert.match(fs.readFileSync(file, "utf8"), /each Edge Cases row and each Test Plan line/, path.relative(AGENTS, file));
  }
});

const MANIFEST = `## Execution Manifest

context:
  required:
    - path: src/cards.ts
      reason: primary implementation target
  patterns:
    - path: src/orders.ts
      reason: pattern to follow
  tests:
    - path: test/cards.test.ts
      reason: verification target
ownership:
  editable:
    - src/cards.ts
    - test/cards.test.ts
    - test/balance.test.ts
`;

const CRITERIA = `## Acceptance Criteria

- [ ] A gift card of 25 shows a balance of 25 (\`test/cards.test.ts\` :: shows the balance)
- [ ] A spent card shows 0 (\`test/cards.test.ts\` :: shows a spent card)
`;

// What an item written before the four sections looks like, and one written after.
const OLD_ITEM = `---
id: show-balance
intent: gift-cards
kind: behavior
depends_on: []
---

# Work Item: Show the balance

## Description

The card page shows the balance.

${CRITERIA}
${MANIFEST}
## Technical Notes

(none)
`;

const NEW_ITEM = `---
id: show-balance
intent: gift-cards
kind: behavior
depends_on: [card-store]
delivers: [SC-1, SC-2]
---

# Work Item: Show the balance

## Description

The card page shows the balance.

${CRITERIA}
## Edge Cases

| Case | Expected behaviour | Test |
| --- | --- | --- |
| A card number with spaces | The balance of the card without them | \`test/cards.test.ts\` :: strips spaces |

## Out of Scope

- Topping a card up

## Test Plan

- Adds: \`test/cards.test.ts\` :: the balance and a spent card
- Integration with card-store: \`test/cards.test.ts\` :: reads the balance the real store saved
- Breaks: \`test/balance.test.ts\` :: the balance line reads 25 where it read 25.00

## Reuse

| Structure | Decision | Evidence |
| --- | --- | --- |
| module balance formatter | reuse | \`src/money.ts:12\` formats every amount on the site |

${MANIFEST}
## Technical Notes

(none)
`;

test("every reader of an item reads one with the four sections and one without them alike", () => {
  const root = tempDir("inferno-contract-");
  const dir = (name) => path.join(root, name, ".specs-inferno/intents/gift-cards/work-items");
  for (const [name, body] of [["old", OLD_ITEM], ["new", NEW_ITEM]]) {
    fs.mkdirSync(dir(name), { recursive: true });
    writeFile(path.join(dir(name), "show-balance.md"), body);
  }
  const old = readItemSpec(path.join(root, "old"), "gift-cards", "show-balance");
  const now = readItemSpec(path.join(root, "new"), "gift-cards", "show-balance");

  assert.deepEqual(now.manifest, old.manifest);
  assert.equal(now.description, old.description);
  assert.deepEqual(now.frontmatter.delivers, ["SC-1", "SC-2"]);
  assert.equal(validateWorkItem({ id: "show-balance", kind: "behavior", ...now.manifest }).valid, true);
  assert.deepEqual(acceptanceCriteria(NEW_ITEM), acceptanceCriteria(OLD_ITEM));
  assert.equal(acceptanceCriteria(NEW_ITEM).length, 2, "an out-of-scope or test-plan line is never read as a criterion");
});
