"use strict";

/**
 * Fixtures for the edges between two intents (run-plan-edges.cjs), on the plan of the lint's own fixture: an
 * Acme Shop whose intent gift-cards has an item show-balance that reads what ledger-store of the intent
 * card-ledger creates.
 */

const assert = require("node:assert/strict");
const { ITEMS, findings, item, lint, plan, write } = require("./run-plan-lint-fixture.cjs");

const LEDGER = "src/ledger.ts";
/** The spec of ledger-store, with what it reads, owns and builds on beside its own file. */
const store = (parts = {}) => item({ id: "ledger-store", intent: "card-ledger", delivers: ["SC-1"], owns: LEDGER, adds: "`test/ledger.test.ts` :: keeps a balance", ...parts });
const STORE = store();

/** show-balance in the clean plan of the fixture, with what it reads, owns and builds on. */
const show = (parts = {}) => item({
  id: "show-balance", depends: ["card-store"], delivers: ["SC-2"], owns: "src/cards.ts", adds: "`test/cards.test.ts` :: shows the balance",
  integration: ["card-store: `test/cards.test.ts` :: reads the balance the real store saved"], ...parts,
});
const entry = (parts = {}) => ({ intent: "card-ledger", item: "ledger-store", path: LEDGER, ...parts });

/**
 * The plan of gift-cards with an edge to card-ledger; `ledger` is what differs in card-ledger. That one is
 * claimed unless a test says otherwise, so no test but those of the way out meets the finding on it.
 */
function edged(parts, { edges = ["card-ledger"], ledger = {}, others = {}, files = {}, ...own } = {}) {
  const tree = plan({
    items: { ...ITEMS, "show-balance": show(parts) }, edges, ...own,
    others: { "card-ledger": { status: "in_progress", items: { "ledger-store": {} }, specs: { "ledger-store": STORE }, ...ledger }, ...others },
  });
  for (const [file, body] of Object.entries(files)) write(tree.root, file, body);
  return tree;
}

function assertClean(tree) {
  const result = lint(tree);
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(findings(result.out), []);
}

const PAGE = "src/page.ts";
const page = (parts = {}) => item({ id: "ledger-page", intent: "card-ledger", delivers: ["SC-2"], owns: PAGE, adds: "`test/page.test.ts` :: shows the page", ...parts });
/** card-ledger, pending, with ledger-page as a second item before or after ledger-store. */
const pair = ({ store = STORE, other = page(), pageFirst = true, ...own } = {}) => ({
  status: "pending", specs: { "ledger-store": store, "ledger-page": other },
  items: pageFirst ? { "ledger-page": {}, "ledger-store": { depends: ["ledger-page"] } } : { "ledger-store": {}, "ledger-page": { depends: ["ledger-store"] } },
  ...own,
});
const reading = (parts) => ({ requires: [LEDGER], builds: [entry(parts)] });

module.exports = { LEDGER, PAGE, STORE, assertClean, edged, entry, page, pair, reading, show, store };
