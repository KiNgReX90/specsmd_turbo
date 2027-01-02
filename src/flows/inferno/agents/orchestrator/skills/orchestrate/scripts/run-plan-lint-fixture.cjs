'use strict';

/**
 * Fixtures for the plan lint (run-plan-lint.cjs): a plan of two items in the form the planner's
 * templates render, a tree that holds it, and the one-finding assertion its tests share.
 */

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { tempDir } = require("./test-temp.cjs");
const { writeFile } = require("./test-write.cjs");

const RUN = path.join(__dirname, "run.cjs");

// A plan in the form the planner's templates render: an Acme Shop that sells gift cards.
const BRIEF = `---
id: gift-cards
title: "Gift cards"
status: pending
created: 2026-11-10
---

# Intent: Gift cards

## Goal

A shopper sees the balance of a gift card.

## Users

Shoppers of the Acme Shop.

## Problem

The card page shows no balance.

## Success Criteria

- SC-1: \`node --test test/store.test.ts\` reports 0 fail
- SC-2: \`node --test test/cards.test.ts\` reports 0 fail

## Item Map

| Criterion | Items |
| --- | --- |
| SC-1 | card-store |
| SC-2 | show-balance |

## Constraints

- Node stdlib only

## Notes

(none)
`;

/** An item's builds_on block, one entry per map of intent, item, path, symbol and keep, or nothing. */
const buildsRows = (entries) => (entries.length === 0 ? "" : `\nbuilds_on:\n${entries
  .map((entry) => `    - ${Object.entries(entry).map(([key, value]) => `${key}: ${value}`).join("\n      ")}`).join("\n")}`);

/**
 * One open item in the new form, rendered the way work-item.md.hbs renders it. `requires` and `edits` are
 * further paths of context.required and ownership.editable, `builds` the entries of builds_on.
 */
function item({ id, intent = "gift-cards", depends = [], delivers, owns, adds, integration = [], requires = [], edits = [], builds = [] }) {
  const tests = adds.split(" :: ")[0].replace(/`/g, "");
  return `---
id: ${id}
title: "${id}"
intent: ${intent}
kind: behavior
complexity: low
mode: autopilot
status: pending
depends_on: [${depends.join(", ")}]
delivers: [${delivers.join(", ")}]
created: 2026-11-10
---

# Work Item: ${id}

## Description

The card page shows the balance, so a shopper knows what is left.

## Acceptance Criteria

- [ ] A card of 25 shows 25 (${adds})

## Edge Cases

| Case | Expected behaviour | Test |
| --- | --- | --- |
| A card number with spaces | The balance of the card without them | ${adds} |

## Out of Scope

- Topping a card up

## Test Plan

- Adds: ${adds}
${integration.length ? integration.map((line) => `- Integration with ${line}`).join("\n") : "- Integration: none"}
- Breaks: none

## Reuse

| Structure | Decision | Evidence |
| --- | --- | --- |
| module balance formatter | reuse | \`src/money.ts:1\` formats every amount |

## Execution Manifest

context:
  required:
    - path: ${owns}
      reason: primary implementation target${requires.map((entry) => `\n    - path: ${entry}\n      reason: read by the item`).join("")}
  patterns:
    - path: src/money.ts
      reason: pattern to follow
  tests:
    - path: ${tests}
      reason: verification target
ownership:
  editable:
    - ${owns}
    - ${tests}${edits.map((entry) => `\n    - ${entry}`).join("")}${buildsRows(builds)}

## Technical Notes

(none)

## Dependencies

${depends.length ? depends.map((dep) => `- ${dep}`).join("\n") : "(none)"}
`;
}

const ITEMS = {
  "card-store": item({
    id: "card-store",
    delivers: ["SC-1"],
    owns: "src/store.ts",
    adds: "`test/store.test.ts` :: saves a balance",
  }),
  "show-balance": item({
    id: "show-balance",
    depends: ["card-store"],
    delivers: ["SC-2"],
    owns: "src/cards.ts",
    adds: "`test/cards.test.ts` :: shows the balance",
    integration: ["card-store: `test/cards.test.ts` :: reads the balance the real store saved"],
  }),
};

/** The same items as an intent planned under the new rules holds them: each says its code judges our own text alone. */
const NEW_ITEMS = Object.fromEntries(Object.entries(ITEMS).map(([id, body]) => [id, body.replace("complexity: low\n", "complexity: low\ninput: own\n")]));

/** One intent of the ledger; `items` maps each item id to its status, depends and extra fields. `flow` is the version it was planned under. */
function intentEntry(id, title, items, { status = "pending", edges = [], flow }) {
  const rows = Object.entries(items).map(([itemId, entry]) => `      - id: ${itemId}
        title: "${itemId}"
        kind: behavior
        complexity: low
        status: ${entry.status || "pending"}
        depends_on: [${(entry.depends || []).join(", ")}]${entry.extra || ""}`);
  return `  - id: ${id}
    title: "${title}"
    status: ${status}${flow ? `\n    flow: ${flow}` : ""}
    base_branch: main
    depends_on_intents: [${edges.join(", ")}]
    work_items:
${rows.join("\n")}
`;
}

/** The ledger of gift-cards, with its own `status`, `edges` and `flow`, and of the `others`, each by its id. */
function ledger(items, { others = {}, ...own } = {}) {
  return `project:
  name: demo
intents:
${intentEntry("gift-cards", "Gift cards", items, own)}${Object.entries(others)
    .map(([id, other]) => intentEntry(id, id, other.items || {}, other)).join("")}`;
}

const DEPENDS = { "card-store": {}, "show-balance": { depends: ["card-store"] } };

function write(root, rel, body) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  writeFile(path.join(root, rel), body, "utf8");
}

/**
 * A project tree outside git holding the plan; every part can be swapped. `status`, `edges` and `flow` are
 * gift-cards' own, and `others` the intents beside it: each its status, edges, ledger `items` and `specs` by item id.
 */
function plan({ brief = BRIEF, items = ITEMS, state = DEPENDS, status, edges, flow, others = {} } = {}) {
  const dir = tempDir("inferno-plan-lint-");
  const root = path.join(dir, "app");
  for (const file of ["src/store.ts", "src/cards.ts", "src/money.ts", "test/store.test.ts", "test/cards.test.ts"]) {
    write(root, file, "export {};\n");
  }
  write(root, ".specs-inferno/state.yaml", ledger(state, { status, edges, flow, others }));
  if (brief !== null) write(root, ".specs-inferno/intents/gift-cards/brief.md", brief);
  for (const [id, body] of Object.entries(items)) write(root, `.specs-inferno/intents/gift-cards/work-items/${id}.md`, body);
  for (const [intent, { specs = {} }] of Object.entries(others)) {
    for (const [id, body] of Object.entries(specs)) write(root, `.specs-inferno/intents/${intent}/work-items/${id}.md`, body);
  }
  return { dir, root };
}

function run(tree, args) {
  const result = spawnSync(process.execPath, [RUN, ...args, "--tree", tree.root], {
    cwd: tree.root,
    encoding: "utf8",
    env: { ...process.env, XDG_CACHE_HOME: path.join(tree.dir, "cache") },
  });
  return { code: result.status, out: result.stdout || "", err: result.stderr || "" };
}

const lint = (tree) => run(tree, ["plan-lint", "gift-cards"]);
const findings = (out) => out.split("\n").filter((line) => line.startsWith("FINDING "));
const withItem = (id, from, to) => ({ ...ITEMS, [id]: ITEMS[id].replace(from, to) });

/** A plan with exactly one defect: plan-lint exits 2 and prints the one finding that names it. */
function assertOneFinding(tree, pattern) {
  const result = lint(tree);
  assert.equal(result.code, 2, result.out + result.err);
  assert.deepEqual(findings(result.out).length, 1, result.out);
  assert.match(findings(result.out)[0], pattern);
}

module.exports = { BRIEF, DEPENDS, ITEMS, NEW_ITEMS, assertOneFinding, findings, item, lint, plan, run, withItem, write };
