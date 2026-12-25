const assert = require("node:assert/strict");
const test = require("node:test");

const { BRIEF, DEPENDS, ITEMS, assertOneFinding, findings, item, lint, plan, run, write } = require("./run-plan-lint-fixture.cjs");

// An edge under depends_on_intents holds the later intent through the earlier one's whole run, so
// plan-lint asks each edge what an item of the later intent reads that an item of the earlier one
// creates and the base lacks (run-plan-edges.cjs). Two intents of an Acme Shop: gift-cards, whose
// show-balance reads what ledger-store of the intent card-ledger creates.

const LEDGER = "src/ledger.ts";
const STORE = item({ id: "ledger-store", intent: "card-ledger", delivers: ["SC-1"], owns: LEDGER, adds: "`test/ledger.test.ts` :: keeps a balance" });
const storing = (...edits) => item({ id: "ledger-store", intent: "card-ledger", delivers: ["SC-1"], owns: LEDGER, adds: "`test/ledger.test.ts` :: keeps a balance", edits });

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

// --- what makes an edge real --------------------------------------------------------------------

test("an edge whose builds_on names a new path the item cites passes, in each place that can cite it", () => {
  assertClean(edged({ requires: [LEDGER], builds: [entry()] }));
  assertClean(edged({ edits: [LEDGER], builds: [entry()] }));
  const reads = show({ builds: [entry()] }).replace("\nbuilds_on:", `\nreads:\n    - path: ${LEDGER}\n      source: the card row\n      when: on every open\n      stale: the old balance stays\nbuilds_on:`);
  assertClean(plan({ items: { ...ITEMS, "show-balance": reads }, edges: ["card-ledger"], others: { "card-ledger": { status: "in_progress", items: { "ledger-store": {} }, specs: { "ledger-store": STORE } } } }));
});

test("an edge whose builds_on names a symbol the base lacks in a file it holds passes", () => {
  const files = { [LEDGER]: "export function saveBalances() {}\nconst band = 'card-balance-wide';\n" };
  // A symbol is a whole word, and a hyphen inside a name is part of it.
  for (const symbol of ["saveBalance", "Balances", "card-balance", "balance-wide"]) {
    assertClean(edged({ requires: [LEDGER], builds: [entry({ symbol })] }, { files }));
  }
});

test("an edge whose only evidence is a path both intents own and the base holds is refused", () => {
  const files = { [LEDGER]: "export function saveBalance() {}\n" };
  const tree = edged({ edits: [LEDGER], builds: [entry()] }, { files });
  assertOneFinding(tree, /^FINDING show-balance: builds_on src\/ledger\.ts, which the base already holds; name the symbol card-ledger\/ledger-store adds, or drop the edge$/);
});

test("a regenerated manifest the base holds is refused, with no symbol and with one it already holds", () => {
  const MANIFEST = "definitions/pack-manifest.json";
  const ledger = { specs: { "ledger-store": storing(MANIFEST) } };
  const files = { [MANIFEST]: '{ "sealed": "a1", "card.pack": 1 }\n' };
  for (const symbol of [undefined, "sealed", ".pack"]) {
    const builds = [entry({ path: MANIFEST, ...(symbol ? { symbol } : {}) })];
    assertOneFinding(edged({ edits: [MANIFEST], builds }, { ledger, files }), /^FINDING show-balance: builds_on definitions\/pack-manifest\.json(:\.?\w+)?, which the base already holds; name the symbol/);
  }
});

test("an edge no item names in builds_on is refused, and the finding says what to write", () => {
  assertOneFinding(edged(), /^FINDING brief: depends on card-ledger, but no item names it in builds_on \(entries of intent, item, path and symbol\); add the entry to the item that reads what card-ledger creates, or drop the edge: a shared file, list, pin or manifest is a fold, never an edge$/);
});

test("builds_on names an item of the prerequisite that holds the path", () => {
  const requires = [LEDGER];
  const cases = [
    [entry({ item: "ledger-page" }), /^FINDING show-balance: builds_on src\/ledger\.ts names card-ledger\/ledger-page, which is no item of card-ledger; name the item that creates it$/],
    [{ intent: "card-ledger", path: LEDGER }, /^FINDING show-balance: builds_on src\/ledger\.ts names no item of card-ledger; name the item that creates it$/],
  ];
  for (const [builds, pattern] of cases) assertOneFinding(edged({ requires, builds: [builds] }), pattern);
  const OTHER = "src/receipts.ts";
  assertOneFinding(edged({ requires: [OTHER], builds: [entry({ path: OTHER })] }),
    /^FINDING show-balance: builds_on src\/receipts\.ts names card-ledger\/ledger-store, whose ownership\.editable does not hold it; name the item that creates it, or drop the edge$/);
  assertOneFinding(edged({ requires, builds: [entry()] }, { ledger: { items: { "ledger-store": { status: "deferred" } } } }),
    /^FINDING show-balance: builds_on src\/ledger\.ts names card-ledger\/ledger-store, which is deferred, so nothing creates it; name the item that does, or drop the edge$/);
});

test("a prerequisite with no work item yet needs no item in the entry", () => {
  const ledger = { status: "on_hold", items: {}, specs: {} };
  assertClean(edged({ requires: [LEDGER], builds: [{ intent: "card-ledger", path: LEDGER }] }, { ledger }));
});

test("a builds_on path the item cites nowhere is refused", () => {
  assertOneFinding(edged({ builds: [entry()] }),
    /^FINDING show-balance: builds_on src\/ledger\.ts, which its context\.required, reads and ownership\.editable leave out; cite it in one of them, or drop the edge$/);
});

test("an entry out of form is refused: no list, no map, no intent, no path, a pattern, a folder the base holds", () => {
  const good = entry();
  const written = (text) => ({ ...ITEMS, "show-balance": show({ requires: [LEDGER], builds: [good] }).replace(/\nbuilds_on:\n(?: {4}.*\n)+/, `\nbuilds_on:${text}\n`) });
  const others = { "card-ledger": { status: "in_progress", items: { "ledger-store": {} }, specs: { "ledger-store": STORE } } };
  const said = (text) => findings(lint(plan({ items: written(text), edges: ["card-ledger"], others })).out).join("\n");
  assert.match(said(" card-ledger"), /^FINDING show-balance: builds_on is no list; write it as reads: is, one entry per piece with intent, item, path, and symbol where the base holds the file$/m);
  assert.match(said("\n    - card-ledger"), /^FINDING show-balance: builds_on entry 1 is no map; give it intent, item, path, and symbol where the base holds the file, one key a line$/m);
  const second = (parts) => edged({ requires: [LEDGER], builds: [good, parts] });
  assertOneFinding(second({ item: "ledger-store", path: LEDGER }), /^FINDING show-balance: builds_on entry 2 names no intent; give it intent, item, path/);
  assertOneFinding(second({ intent: "card-ledger", item: "ledger-store" }), /^FINDING show-balance: builds_on entry 2 names no path; give it intent, item, path/);
  assertOneFinding(edged({ requires: [LEDGER], builds: [good, entry({ symbol: "[saveBalance, readBalance]" })] }),
    /^FINDING show-balance: builds_on entry 2 gives symbol more than one value; write one entry per piece, each with intent, item, path/);
  assertOneFinding(edged({ builds: [entry({ path: "[src/ledger.ts, src/page.ts]" })] }, { ledger: { status: "completed" } }), /^FINDING show-balance: builds_on entry 1 gives path more than one value;/);
  assertOneFinding(second(entry({ keep: "[the seam, the order]" })), /^FINDING show-balance: builds_on entry 2 gives keep more than one value;/);
  assertOneFinding(second(entry({ path: "src/*.ts" })), /^FINDING show-balance: builds_on src\/\*\.ts is a pattern; name the one file card-ledger\/ledger-store creates or changes$/);
  assertOneFinding(edged({ requires: [LEDGER, "src/book"], builds: [good, entry({ path: "src/book", symbol: "page" })] }, { ledger: { specs: { "ledger-store": storing("src/book") } }, files: { "src/book/page.ts": "export {};\n" } }),
    /^FINDING show-balance: builds_on src\/book is a folder the base already holds; name the one file card-ledger\/ledger-store creates or changes$/);
});

// --- an edge and an entry go together -----------------------------------------------------------

test("a builds_on entry with no edge behind it is refused, since nothing would hold the intent for it", () => {
  assertOneFinding(edged({ requires: [LEDGER], builds: [entry()] }, { edges: [] }),
    /^FINDING show-balance: builds_on names card-ledger, which depends_on_intents does not hold; add the edge, or drop the entry$/);
  assertOneFinding(edged({ builds: [{ intent: "gift-cards", item: "card-store", path: "src/store.ts" }] }, { edges: [] }),
    /^FINDING show-balance: builds_on names gift-cards, its own intent; name the item under depends_on, and drop the entry$/);
});

test("an id neither the ledger nor the archive holds is refused, as an edge and as an entry", () => {
  assertOneFinding(edged({}, { edges: ["card-leger"] }),
    /^FINDING brief: depends on card-leger, which neither the ledger nor the archive holds; fix the name in depends_on_intents, or drop the edge$/);
  assertOneFinding(edged({ requires: [LEDGER], builds: [entry({ intent: "card-leger" })] }, { edges: [] }),
    /^FINDING show-balance: builds_on names card-leger, which neither the ledger nor the archive holds; fix the name, or drop the entry$/);
});

test("a cycle over depends_on_intents is refused, direct, through a third intent and to itself", () => {
  const builds = [entry()];
  const requires = [LEDGER];
  const says = (chain) => new RegExp(`^FINDING brief: depends_on_intents closes a cycle, ${chain}, so none of them can start; drop the edge whose items read nothing the other creates$`);
  assertOneFinding(edged({ requires, builds }, { ledger: { edges: ["gift-cards"] } }), says("gift-cards -> card-ledger -> gift-cards"));
  assertOneFinding(edged({ requires, builds }, { ledger: { edges: ["shop"] }, others: { shop: { edges: ["gift-cards"] } } }), says("gift-cards -> card-ledger -> shop -> gift-cards"));
  assertOneFinding(edged({}, { edges: ["gift-cards"] }), says("gift-cards -> gift-cards"));
  // An intent that completed waits on nothing, so the way through it is no cycle.
  assertClean(edged({ requires, builds }, { ledger: { edges: ["shop"] }, others: { shop: { edges: ["gift-cards"], status: "completed" } } }));
});

test("an edge to a completed or an archived prerequisite is history and gives no finding", () => {
  const files = { [LEDGER]: "export function saveBalance() {}\n" };
  assertClean(edged({}, { ledger: { status: "completed" }, files }));
  assertClean(edged({ requires: [LEDGER], builds: [entry()] }, { ledger: { status: "completed" }, files }));
  const archived = edged({ requires: [LEDGER], builds: [entry({ intent: "card-book" })] }, { edges: ["card-book"], files });
  write(archived.root, ".specs-inferno/archive/state.yaml", "intents:\n  - id: card-book\n    status: completed\n");
  assertClean(archived);
});

test("an item a builder took is not judged by the tree its own build changed, and its edge stays named", () => {
  const files = { [LEDGER]: "export function saveBalance() {}\n" };
  const state = { ...DEPENDS, "show-balance": { depends: ["card-store"], extra: "\n        review: fix" } };
  assertClean(edged({ requires: [LEDGER], builds: [entry({ symbol: "saveBalance" })] }, { files, state }));
});

test("a plan written before the lint keeps its edge, and a completed or deferred item is no evidence for one", () => {
  const brief = BRIEF.replace("- SC-1: ", "- ").replace("- SC-2: ", "- ");
  const old = lint(edged({}, { brief }));
  assert.equal(old.code, 0, old.out + old.err);
  assert.deepEqual(old.out.trim().split("\n"), ["plan of gift-cards was written before the plan lint, so it is not linted"]);
  const state = { ...DEPENDS, "show-balance": { depends: ["card-store"], status: "deferred" } };
  assertOneFinding(edged({ requires: [LEDGER], builds: [entry()] }, { state }), /no item names it in builds_on/);
});

// --- the edge a plan leaves out ------------------------------------------------------------------

const OWNS = /^FINDING show-balance: owns src\/ledger\.ts, which the base lacks and card-ledger\/ledger-store creates; name it in builds_on with an edge to card-ledger, or take it out of ownership$/;

test("an owned path the base lacks that an item of another open intent creates needs its edge", () => {
  const edits = [LEDGER];
  assertOneFinding(edged({ edits }, { edges: [] }), OWNS);
  assertClean(edged({ edits, builds: [entry()] }));
  assertClean(edged({ edits }, { edges: [], files: { [LEDGER]: "export {};\n" } }));
  assertClean(edged({ edits }, { edges: [], ledger: { edges: ["gift-cards"] } }));
  assertClean(edged({ edits }, { edges: [], ledger: { edges: ["shop"] }, others: { shop: { edges: ["gift-cards"] } } }));
  // An intent that shipped, an intent nobody will build and an item taken out of its intent create nothing more.
  for (const status of ["completed", "cancelled", "superseded", "abandoned"]) assertClean(edged({ edits }, { edges: [], ledger: { status } }));
  assertClean(edged({ edits }, { edges: [], ledger: { items: { "ledger-store": { status: "deferred" } } } }));
});

test("a new folder the other item owns creates the file too, and a folder the base holds or a pattern says nothing", () => {
  const owning = (entries) => ({ ledger: { specs: { "ledger-store": STORE.replaceAll(LEDGER, entries) } }, edges: [] });
  const edits = ["src/book/page.ts"];
  assertOneFinding(edged({ edits }, owning("src/book/")), /^FINDING show-balance: owns src\/book\/page\.ts, which the base lacks and card-ledger\/ledger-store creates;/);
  for (const broad of ["src/", "src/**", "src/book/*.ts"]) assertClean(edged({ edits }, owning(broad)));
  // The item's own folder or pattern names no one file either.
  for (const broad of ["src/book/", "src/book/*.ts"]) {
    for (const theirs of ["src/book/page.ts", "src/book/"]) assertClean(edged({ edits: [broad] }, owning(theirs)));
  }
});

test("a chain of items that share the new path gives one finding, and its first item's entry covers the rest", () => {
  const first = (builds) => item({ id: "card-store", delivers: ["SC-1"], owns: "src/store.ts", adds: "`test/store.test.ts` :: saves a balance", edits: [LEDGER], builds });
  const others = { "card-ledger": { status: "in_progress", items: { "ledger-store": {} }, specs: { "ledger-store": STORE } } };
  const chain = (builds, edges) => plan({ items: { "card-store": first(builds), "show-balance": show({ edits: [LEDGER] }) }, edges, others });
  assertOneFinding(chain([], []), /^FINDING card-store: owns src\/ledger\.ts, which the base lacks/);
  assertClean(chain([entry()], ["card-ledger"]));
  // The entry of an item that comes after it holds the first one back not at all.
  const late = { "card-store": first([]), "show-balance": show({ requires: [LEDGER], builds: [entry()] }) };
  assertOneFinding(plan({ items: late, edges: ["card-ledger"], others }), /^FINDING card-store: owns src\/ledger\.ts, which the base lacks/);
  // An item before it that only reads the piece holds this one back as well.
  const reader = item({ id: "card-store", delivers: ["SC-1"], owns: "src/store.ts", adds: "`test/store.test.ts` :: saves a balance", requires: [LEDGER], builds: [entry()] });
  assertClean(plan({ items: { "card-store": reader, "show-balance": show({ edits: [LEDGER] }) }, edges: ["card-ledger"], others }));
});

test("no spec of another intent is read for an owned file the base holds", () => {
  const { edgeFindings } = require("./run-plan-edges.cjs");
  const lib = require("./run-lib.cjs");
  const { root } = edged({}, { edges: [] });
  const ledger = lib.readLedger(root);
  const other = { ...lib.findIntent(ledger, "card-ledger"), get items() { throw new Error("the items of card-ledger were read"); } };
  const asked = { ...ledger, intents: [lib.findIntent(ledger, "gift-cards"), other] };
  const owning = (file) => new Map([["show-balance", { ownership: { editable: [file] } }]]);
  assert.deepEqual(edgeFindings(root, asked, asked.intents[0], owning("src/cards.ts")), []);
  assert.throws(() => edgeFindings(root, asked, asked.intents[0], owning(LEDGER)), /were read/);
});

test("a spec of another intent that cannot be read stops no lint", () => {
  const broken = STORE.replace(`    - ${LEDGER}\n    - test`, "    - note: what it owns\n    - test");
  assertClean(edged({ edits: [LEDGER] }, { edges: [], ledger: { specs: { "ledger-store": broken } } }));
  assertClean(edged({ edits: [LEDGER] }, { edges: [], ledger: { specs: {} } }));
});

// --- what an edge waits for ----------------------------------------------------------------------

// An edge waits for the earlier intent's every item, its review, its gate and its ship, and never for
// the piece alone. ledger-page is a second item of card-ledger, before or after ledger-store.
const PAGE = "src/page.ts";
const page = (parts = {}) => item({ id: "ledger-page", intent: "card-ledger", delivers: ["SC-2"], owns: PAGE, adds: "`test/page.test.ts` :: shows the page", ...parts });
const pair = ({ store = STORE, other = page(), pageFirst = true, ...own } = {}) => ({
  status: "pending", specs: { "ledger-store": store, "ledger-page": other },
  items: pageFirst ? { "ledger-page": {}, "ledger-store": { depends: ["ledger-page"] } } : { "ledger-store": {}, "ledger-page": { depends: ["ledger-store"] } },
  ...own,
});
const reading = (parts) => ({ requires: [LEDGER], builds: [entry(parts)] });
const edges = (out) => out.split("\n").filter((line) => line.startsWith("EDGE "));
const EDGE = (place, open, piece = LEDGER) =>
  [`EDGE gift-cards on card-ledger for ${piece}: card-ledger/ledger-store is item ${place} of 2; the edge waits for ${open} open items of card-ledger, its intent review, its gate and its ship`];
const EXTRACT = /^FINDING brief: card-ledger\/ledger-store creates src\/ledger\.ts and reads nothing else of card-ledger; plan it as a direct: block on the base ahead of both and drop the edge, or name why the edge stays in its builds_on keep: line\. /;

/** What plan-lint printed of the edge, on a plan it finds nothing wrong with. */
function costOf(tree) {
  const result = lint(tree);
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(findings(result.out), []);
  return edges(result.out);
}

test("a piece whose item reads nothing else of its pending intent is the one finding, beside the line that says what the edge waits for", () => {
  const tree = edged(reading(), { ledger: pair() });
  assertOneFinding(tree, EXTRACT);
  assert.deepEqual(edges(lint(tree).out), EDGE(2, 2));
  // The way out stands in the finding, since no role text has it.
  const [said] = findings(lint(tree).out);
  for (const step of [
    "take the item out of card-ledger: its spec, its state entry, its id in the depends_on of the item after it, which takes the item's own depends_on,",
    "the success criterion and Item Map row that it alone delivers, which go into the block",
    "In gift-cards, drop the edge and the builds_on entry, and give show-balance a probes: line on the piece",
    "until it has, cite the folder of src/ledger.ts in place of the file",
  ]) assert.ok(said.includes(step), step);
  // A symbol in a file the base holds is named with its file, and the file can stay cited.
  const symbol = edged(reading({ symbol: "saveBalance" }), { ledger: pair(), files: { [LEDGER]: "export {};\n" } });
  assertOneFinding(symbol, /^FINDING brief: card-ledger\/ledger-store creates src\/ledger\.ts:saveBalance and reads nothing else of card-ledger; (?!.*cite the folder)/);
  assert.deepEqual(edges(lint(symbol).out), EDGE(2, 2, `${LEDGER}:saveBalance`));
});

test("an item that comes after the piece creates nothing the piece reads, also when it owns the same file", () => {
  assertOneFinding(edged(reading(), { ledger: pair({ pageFirst: false, other: page({ edits: [LEDGER] }) }) }), EXTRACT);
});

test("a keep: reason lets the edge stand, and its line still says what it costs", () => {
  assert.deepEqual(costOf(edged(reading({ keep: "ledger-page adds the seam it draws through" }), { ledger: pair() })), EDGE(2, 2));
});

test("a creating item that reads a path another item of its intent creates gives the line and no finding", () => {
  const storeOf = (parts) => item({ id: "ledger-store", intent: "card-ledger", delivers: ["SC-1"], owns: LEDGER, adds: "`test/ledger.test.ts` :: keeps a balance", ...parts });
  const block = (text) => STORE.replace("\n\n## Technical Notes", `\n${text}\n\n## Technical Notes`);
  const stores = {
    required: storeOf({ requires: [PAGE] }),
    patterns: STORE.replace("- path: src/money.ts", `- path: ${PAGE}`),
    tests: storeOf({ adds: "`test/page.test.ts` :: keeps a balance" }),
    reads: block(`reads:\n    - path: ${PAGE}\n      source: the card row\n      when: on every open\n      stale: the old balance stays`),
    builds_on: storeOf({ builds: [{ intent: "shop", item: "shop-page", path: PAGE }] }),
  };
  for (const [field, store] of Object.entries(stores)) assert.deepEqual(costOf(edged(reading(), { ledger: pair({ store }) })), EDGE(2, 2), field);
  // Once the base holds that path, the piece can land first.
  assertOneFinding(edged(reading(), { ledger: pair({ store: stores.required }), files: { [PAGE]: "export {};\n" } }), EXTRACT);
});

test("a spec beside the creating item that cannot be read leaves the edge its line and stops no lint", () => {
  const broken = page().replace(`    - ${PAGE}\n    - test`, "    - note: what it owns\n    - test");
  assert.deepEqual(costOf(edged(reading(), { ledger: pair({ other: broken }) })), EDGE(2, 2));
});

test("a prerequisite in progress gives the line and no finding, and an item that landed or was deferred is no wait", () => {
  assert.deepEqual(costOf(edged(reading(), { ledger: pair({ status: "in_progress" }) })), EDGE(2, 2));
  for (const status of ["completed", "deferred"]) {
    const items = { "ledger-page": { status }, "ledger-store": { depends: ["ledger-page"] } };
    assert.deepEqual(costOf(edged(reading(), { ledger: pair({ status: "in_progress", items }) })), EDGE(2, 1), status);
  }
});

test("a builds_on that names two items of the prerequisite prints a line for each and no finding", () => {
  const tree = edged({ requires: [LEDGER, PAGE], builds: [entry(), entry({ item: "ledger-page", path: PAGE })] }, { ledger: pair() });
  assert.deepEqual(costOf(tree).map((line) => line.split(";")[0]), [
    "EDGE gift-cards on card-ledger for src/ledger.ts: card-ledger/ledger-store is item 2 of 2",
    "EDGE gift-cards on card-ledger for src/page.ts: card-ledger/ledger-page is item 1 of 2",
  ]);
});

test("a prerequisite with no item yet says so, and a met edge prints no line", () => {
  const unplanned = { status: "on_hold", items: {}, specs: {} };
  assert.deepEqual(costOf(edged({ requires: [LEDGER], builds: [{ intent: "card-ledger", path: LEDGER }] }, { ledger: unplanned })),
    ["EDGE gift-cards on card-ledger for src/ledger.ts: card-ledger has no work item yet; the edge waits for its plan, its items, its intent review, its gate and its ship"]);
  assert.deepEqual(costOf(edged(reading(), { ledger: { status: "completed" }, files: { [LEDGER]: "export {};\n" } })), []);
});

test("an entry that is wrong gives its own finding alone: whether the piece can land first is asked once it holds", () => {
  assertOneFinding(edged(reading(), { ledger: pair(), files: { [LEDGER]: "export {};\n" } }), /which the base already holds; name the symbol/);
});

test("the way out lints clean on both sides, and a criterion left behind is delivered by no item", () => {
  const only = BRIEF.replace(/- SC-1: .*\n/, "").replace("| SC-1 | card-store |\n", "").replace("| SC-2 | show-balance |", "| SC-2 | ledger-page |");
  const probe = "\nprobes:\n    - run: \"grep -c saveBalance src/ledger.ts\"\n      shows: \"1\"\n\n## Technical Notes";
  const after = (brief) => {
    const tree = plan({
      items: { ...ITEMS, "show-balance": show({ requires: ["src/"] }).replace("\n\n## Technical Notes", probe) }, edges: [],
      others: { "card-ledger": { items: { "ledger-page": {} }, specs: { "ledger-page": page() } } },
    });
    write(tree.root, ".specs-inferno/intents/card-ledger/brief.md", brief);
    write(tree.root, PAGE, "export {};\n");
    return tree;
  };
  assert.deepEqual(costOf(after(only)), []);
  const ready = run(after(only), ["frontier", "gift-cards"]);
  assert.equal(ready.code, 0, ready.out + ready.err);
  const prerequisite = run(after(only), ["plan-lint", "card-ledger"]);
  assert.equal(prerequisite.code, 0, prerequisite.out + prerequisite.err);
  const stayed = run(after(only.replace("- SC-2: ", "- SC-1: the ledger keeps a balance\n- SC-2: ")), ["plan-lint", "card-ledger"]);
  assert.equal(stayed.code, 2, stayed.out + stayed.err);
  assert.match(stayed.out, /^FINDING brief: SC-1 is delivered by no item$/m);
});

// --- the place of a waiting item in its chain -----------------------------------------------------

const holds = (out) => out.split("\n").filter((line) => line.startsWith("hold "));
const LAST = "put it last in its chain unless";

/** gift-cards with show-balance, which reads the ledger, before the items of `after`: each its depends, status, `extra` and what it `builds` on. */
function chain(after, { builds = [entry()], state = {}, ...own } = {}) {
  const items = Object.fromEntries(Object.entries(after).map(([id, one]) =>
    [id, item({ id, delivers: ["SC-1"], owns: `src/${id}.ts`, adds: `\`test/${id}.test.ts\` :: works`, ...one })]));
  return edged({}, {
    items: { ...items, "show-balance": show({ requires: [LEDGER], depends: [], integration: [], builds }) },
    state: { "show-balance": state, ...after }, ...own,
  });
}

test("an item that waits on another intent before others is named with how many it holds, and that is no finding", () => {
  const store = item({ id: "card-store", depends: ["show-balance"], delivers: ["SC-1"], owns: "src/store.ts", adds: "`test/store.test.ts` :: saves a balance",
    integration: ["show-balance: `test/store.test.ts` :: saves the balance the page shows"] });
  const first = show({ requires: [LEDGER], depends: [], integration: [], builds: [entry()] });
  const tree = edged({}, { items: { "card-store": store, "show-balance": first }, state: { "show-balance": {}, "card-store": { depends: ["show-balance"] } } });
  assertClean(tree);
  const one = `hold show-balance waits for card-ledger, and 1 item waits behind it: ${LAST} that item reads what it makes`;
  assert.deepEqual(holds(lint(tree).out), [one]);
  assert.deepEqual(JSON.parse(run(tree, ["plan-lint", "gift-cards", "--json"]).out).holds, [one]);

  const more = chain({ history: { depends: ["show-balance"] }, receipt: { depends: ["history"] }, "card-store": {} });
  assert.deepEqual(holds(lint(more).out), [`hold show-balance waits for card-ledger, and 2 items wait behind it: ${LAST} they read what it makes`]);
});

test("an item that waits last in its chain, or on an intent that shipped, holds nothing", () => {
  assert.deepEqual(holds(lint(edged({ requires: [LEDGER], builds: [entry()] })).out), []);
  const history = { history: { depends: ["show-balance"] } };
  assert.deepEqual(holds(lint(chain(history, { ledger: { status: "completed" }, files: { [LEDGER]: "export {};\n" } })).out), []);
  // An entry on its own intent is a finding, and nothing waits by it.
  assert.deepEqual(holds(lint(chain(history, { builds: [{ intent: "gift-cards", item: "history", path: "src/history.ts" }] })).out), []);
  // A builder took the item, so it waits for nothing any more.
  assert.deepEqual(holds(lint(chain(history, { state: { extra: "\n        review: fix" } })).out), []);
  for (const status of ["completed", "deferred"]) assert.deepEqual(holds(lint(chain({ history: { depends: ["show-balance"], status } })).out), [], status);
});

test("an item behind it that waits on the same intent of its own is not held by it, and one that waits on another intent is", () => {
  const others = { shop: { status: "in_progress", items: { "shop-page": {} } } };
  const shop = { intent: "shop", item: "shop-page", path: PAGE };
  const behind = (builds) => holds(lint(chain({ history: { depends: ["show-balance"], builds } }, { others })).out);
  assert.deepEqual(behind([entry()]), []);
  assert.deepEqual(behind([shop]).map((line) => line.split(":")[0]), ["hold show-balance waits for card-ledger, and 1 item waits behind it"]);
  assert.deepEqual(behind([entry(), shop]), []);
  const both = chain({ history: { depends: ["show-balance"], builds: [entry()] } }, { others, builds: [entry(), entry({ symbol: "saveBalance" }), shop] });
  assert.deepEqual(holds(lint(both).out).map((line) => line.split(",")[0]), ["hold show-balance waits for card-ledger and shop"]);
});

// --- the frontier --------------------------------------------------------------------------------

test("frontier on a claimed intent prints no edge finding, whatever plan-lint says of its edge", () => {
  const files = { [LEDGER]: "export function saveBalance() {}\n" };
  for (const parts of [{}, { edits: [LEDGER], builds: [entry()] }]) {
    const tree = edged(parts, { status: "in_progress", files });
    assert.equal(lint(tree).code, 2);
    const result = run(tree, ["frontier", "gift-cards"]);
    assert.equal(result.code, 0, result.out + result.err);
    assert.match(result.out, /^ready card-store /m);
    assert.doesNotMatch(result.out, /FINDING|INVALID/);
  }
});

test("frontier lets a path builds_on names be missing while its intent is open, and refuses it once that completed", () => {
  const parts = { requires: [LEDGER], builds: [entry()] };
  const open = run(edged(parts, { status: "in_progress" }), ["frontier", "gift-cards"]);
  assert.equal(open.code, 0, open.out + open.err);
  assert.doesNotMatch(open.out, /FINDING|INVALID/);
  const never = "INVALID|FINDING";
  for (const where of [parts, { edits: [LEDGER], builds: [entry()] }]) {
    const done = run(edged(where, { status: "in_progress", ledger: { status: "completed" } }), ["frontier", "gift-cards"]);
    assert.equal(done.code, 2, done.out + done.err);
    const said = done.out.split("\n").filter((line) => new RegExp(never).test(line));
    assert.deepEqual(said, ["FINDING show-balance: builds_on path does not exist: src/ledger.ts, and card-ledger, which was to create it, completed without it; name the path it landed at, or plan the piece in an item of this intent"]);
  }
});

test("a symbol the file still lacks once its intent completed is refused, and the finding names that intent", () => {
  const parts = { requires: [LEDGER], builds: [entry({ symbol: "saveBalance" })] };
  const files = { [LEDGER]: "export function saveBalances() {}\n" };
  const missing = edged(parts, { status: "in_progress", ledger: { status: "completed" }, files });
  const expected = /^FINDING show-balance: builds_on src\/ledger\.ts lacks saveBalance, and card-ledger, which was to add it, completed without it; name the symbol it landed as, or plan the piece in an item of this intent$/m;
  assertOneFinding(missing, expected);
  const stopped = run(missing, ["frontier", "gift-cards"]);
  assert.equal(stopped.code, 2, stopped.out + stopped.err);
  assert.match(stopped.out, expected);
  const folder = edged({ builds: [entry({ path: "src/book", symbol: "page" })] }, { ledger: { status: "completed" }, files: { "src/book/page.ts": "export {};\n" } });
  assertOneFinding(folder, /^FINDING show-balance: builds_on src\/book lacks page, and card-ledger, which was to add it, completed without it;/);
  write(missing.root, LEDGER, "export function saveBalance() {}\n");
  assert.equal(run(missing, ["frontier", "gift-cards"]).code, 0);
});

test("builds_on names a folder's files and a file's folder, until its intent completed", () => {
  const book = (status, files) => edged({ requires: ["src/book/page.ts"], builds: [entry({ path: "src/book/" })] },
    { ledger: { status, specs: { "ledger-store": storing("src/book/") } }, files });
  assertClean(book("in_progress"));
  assertClean(edged({ requires: ["src/book/"], builds: [entry({ path: "src/book/page.ts" })] }, { ledger: { specs: { "ledger-store": storing("src/book/page.ts") } } }));
  assertOneFinding(book("completed", { "src/book/index.ts": "export {};\n" }),
    /^FINDING show-balance: context\.required path does not exist: src\/book\/page\.ts, and no item show-balance depends on owns it$/);
});

test("a missing path that builds_on does not name is refused as before", () => {
  assertOneFinding(edged({ requires: [LEDGER, "src/receipts.ts"], builds: [entry()] }),
    /^FINDING show-balance: context\.required path does not exist: src\/receipts\.ts, and no item show-balance depends on owns it$/);
});

test("frontier hands each item's builds_on on, an empty list when the spec has none", () => {
  const { loadItems } = require("./run-frontier.cjs");
  const lib = require("./run-lib.cjs");
  const tree = edged({ requires: [LEDGER], builds: [entry({ symbol: "saveBalance" })] });
  const items = loadItems(tree.root, lib.findIntent(lib.readLedger(tree.root), "gift-cards"));
  assert.deepEqual(items.map((one) => [one.id, one.builds_on]), [["card-store", []], ["show-balance", [entry({ symbol: "saveBalance" })]]]);
});

test("frontier refuses a builds_on out of form with the words of plan-lint, whatever stands there", () => {
  const SPEC = ".specs-inferno/intents/gift-cards/work-items/show-balance.md";
  const spec = show({ builds: [entry()] });
  const block = spec.slice(spec.indexOf("\nbuilds_on:\n"), spec.indexOf("\n", spec.indexOf(`      path: ${LEDGER}`)));
  for (const [form, words] of Object.entries({
    "\nbuilds_on: card-ledger": "is no list; write it as reads: is",
    "\nbuilds_on:\n    intent: card-ledger\n    path: src/ledger.ts": "is no list; write it as reads: is",
    [block.replace("\nbuilds_on:\n", "\nbuilds_on:\n    - card-ledger\n")]: "entry 1 is no map",
    [block.replace(`      path: ${LEDGER}`, "      symbol: saveBalance")]: "entry 1 names no path",
  })) {
    const tree = edged({ builds: [entry()] });
    write(tree.root, SPEC, spec.replace(block, form));
    for (const [command, prefix] of [["frontier", "INVALID"], ["plan-lint", "FINDING"]]) {
      const result = run(tree, [command, "gift-cards"]);
      assert.equal(result.code, 2, result.out + result.err);
      assert.ok(result.out.includes(`${prefix} show-balance: builds_on ${words}`), `${command} ${form}: ${result.out}${result.err}`);
    }
  }
});
