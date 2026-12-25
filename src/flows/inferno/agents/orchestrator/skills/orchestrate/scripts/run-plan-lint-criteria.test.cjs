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

test("the criteria of an item a builder took are its review's to hold, and stop neither the lint nor the items beside it", () => {
  const tree = planOf(HOLDS, LOOK, "The balances:", "The card shows 25 (gate: npm run nowhere)");
  assert.equal(findings(lint(tree).out).length, 3);
  write(tree.root, ".specs-inferno/intents/gift-cards/reviews/card-store.yaml", "item: card-store\nverdict: fix\n");
  clean(tree, "a review of it is written");
  const given = run(tree, ["frontier", "gift-cards"]);
  assert.equal(given.code, 0, given.out + given.err);
  const other = withItem("show-balance", /^- \[ \] .*$/m, () => `- [ ] ${LOOK}`)["show-balance"];
  write(tree.root, ".specs-inferno/intents/gift-cards/work-items/show-balance.md", other);
  assertOneFinding(tree, /^FINDING show-balance: acceptance criterion 1 names the picture /);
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

// A criterion only a look at a picture can decide: no mutant breaks a reader's eye, no pin holds a
// still and no gate reads one, so it reaches the intent review with a proof nobody can give.
const LOOK = "The still `mockups/stills/card-1440x900.jpg` shows the balance under the name, read at 1440x900 against `node mockups/build.mjs`";
const looks = (picture) => new RegExp(`^FINDING card-store: acceptance criterion 2 names the picture ${picture.replace(/[.*]/g, "\\$&")} and no test of the item: ` +
  "name the test that measures what it must show, end it in \\(proof: external\\) when an evidence file will show it, " +
  "or move a look only a person can judge to Technical Notes; a one-time measurement goes to the brief, .*$", "m");

test("a criterion that names a picture and no test of its item is a finding, at plan-lint and at frontier", () => {
  const tree = planOf(HOLDS, LOOK);
  assertOneFinding(tree, looks("mockups/stills/card-1440x900.jpg"));
  const stopped = run(tree, ["frontier", "gift-cards"]);
  assert.equal(stopped.code, 2, stopped.out + stopped.err);
  assert.match(stopped.out, looks("mockups/stills/card-1440x900.jpg"));

  for (const [text, picture] of [
    ["The card reads as `reference/F19.PNG` draws it", "reference/F19.PNG"],
    ["Every state reads as `stills/*.webp` draws it", "stills/*.webp"],
    ["`node shot.mjs --out=out/card.tiff` draws the card", "out/card.tiff"],
    ["The card reads as `reference/F19.png`, beside `test/cards.test.ts`", "reference/F19.png"],
    ["The card reads as `reference/F19.png` draws it, for ATC-12 and TC-x", "reference/F19.png"],
    ["The card reads as `reference/TC-12.png` draws it", "reference/TC-12.png"],
  ]) assertOneFinding(planOf(HOLDS, text), looks(picture));
});

test("a criterion that names a picture beside a test of its item, a case id or a mark is no look", () => {
  const still = "The card reads as `reference/F19.png` draws it";
  for (const text of [
    `${still} (\`test/store.test.ts\` :: matches the source)`,
    `${still}, measured by \`node --test ./test/store.test.ts:12\``,
    `${still}, as test/store.test.ts.`,
    `${still}, walked by TC-12`,
    `${still} (proof: external)`,
    `${still} (proof: code)`,
    "No `.png` is left, `git ls-files '*.png' | wc -l` shows 0",
    "The export writes `card.png.json`",
    "The logo.png file loads, `node --test` shows 0 fail",
  ]) clean(planOf(HOLDS, text), text);

  const gated = planOf(HOLDS, `${still} (gate: npm run check)`);
  write(gated.root, ".specs-inferno/config.yaml", "verification:\n  finalize:\n    - npm run check\n");
  clean(gated, "a gate mark the config holds");
});

test("a case id beside a picture is what the host's case opener captures, and nothing else there", () => {
  const cases = "cases:\n  files:\n    - path: docs/CASES.md\n      case: '^## (HAND-[a-z]+)'\n";
  const still = (id) => {
    const tree = planOf(HOLDS, `The card reads as \`reference/F19.png\` draws it, walked by ${id}`);
    write(tree.root, ".specs-inferno/config.yaml", cases);
    return tree;
  };
  clean(still("HAND-card"), "the host's own shape");
  assertOneFinding(still("TC-12"), looks("reference/F19.png"));

  // An opener that reads any capitalised word makes no case of the words of a sentence, nor does one of a file that opens none.
  const loose = "cases:\n  files:\n    - path: docs/CASES.md\n      case: '^### (TC-\\d+)'\n    - path: docs/RUNBOOK.md\n      case: '^- ([A-Z][\\w-]+)'\n";
  for (const [config, by] of [[`${loose}      rules: [stale]\n`, "Hand-check"], [loose, "Somebody"]]) {
    const tree = still(by);
    write(tree.root, ".specs-inferno/config.yaml", config);
    assertOneFinding(tree, looks("reference/F19.png"));
  }
});

test("a test path the manifest names as a folder or a glob holds every test under it, and a picture it names is no test", () => {
  const under = (tests, named = "test/cards/look.test.ts") => {
    const items = withItem("card-store", FIRST, `${FIRST}\n- [ ] The card reads as \`reference/F19.png\` draws it (\`${named}\` :: matches it)`);
    items["card-store"] = items["card-store"].replace("    - path: test/store.test.ts\n      reason: verification", `    - path: ${tests}\n      reason: verification`);
    const tree = plan({ items });
    return tree;
  };
  clean(under("test/cards"), "a folder");
  clean(under("test/cards/*.test.ts"), "a glob");
  clean(under("test/cards/[id].test.ts", "test/cards/[id].test.ts"), "a path a glob would read as a pattern");
  for (const other of ["test/store.test.ts", "test/card", "reference"]) assertOneFinding(under(other), looks("reference/F19.png"));
});
