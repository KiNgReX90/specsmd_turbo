const assert = require("node:assert/strict");
const test = require("node:test");

// The form of an item's acceptance criteria (run-plan-lint-criteria.cjs). A finding stops the plan of a
// host, so each rule has its refusal here and the nearest line it lets through.

const { assertOneFinding, findings, lint, plan, run, withItem, write } = require("./run-plan-lint-fixture.cjs");

const FIRST = "- [ ] A card of 25 shows 25 (`test/store.test.ts` :: saves a balance)";
/** The plan whose item card-store holds the given criteria and no other. */
const planOf = (...criteria) => plan({ items: withItem("card-store", FIRST, () => criteria.map((text) => `- [ ] ${text}`).join("\n")) });
const clean = (tree, why) => {
  const result = lint(tree);
  assert.equal(result.code, 0, `${why}: ${result.out}${result.err}`);
};
const HOLDS = "A card of 25 shows 25 (`test/store.test.ts` :: saves a balance)";

test("a criterion that ends in a colon, a lead-in of the lines under it, is a finding, at plan-lint and at frontier", () => {
  const expected = /^FINDING card-store: acceptance criterion 1 ends in a colon and claims nothing: write it as a sentence above the list, or give it the claim of the lines it leads$/m;
  for (const text of ["**Balances**, `node --test` in the item's tree:", "**The balances, by `node --test`:**", "The balances:"]) {
    const tree = planOf(text, HOLDS);
    assertOneFinding(tree, expected);
    const stopped = run(tree, ["frontier", "gift-cards"]);
    assert.equal(stopped.code, 2, stopped.out + stopped.err);
    assert.match(stopped.out, expected);
  }
});

test("a criterion with a colon inside its claim, or in the code span it ends on, is no lead-in", () => {
  for (const text of ["Balances: `node --test test/store.test.ts` shows 0 fail", "The store logs `balance:`", `**Balances**: ${HOLDS}`]) clean(planOf(text), text);
});

test("a criterion proven by an evidence file needs no code span, and one proven by a fact of the tree names its check", () => {
  clean(planOf("The card scans at the till (proof: external)"), "a walk");
  clean(planOf("`test ! -e src/old.ts` holds (proof: code)"), "a fact beside its check");
  assertOneFinding(planOf("The old store is gone (proof: code)"),
    /^FINDING card-store: acceptance criterion 1 names no test file, case id or command in a code span; .*, or its item criterion ends in \(proof: external\)$/);
});
