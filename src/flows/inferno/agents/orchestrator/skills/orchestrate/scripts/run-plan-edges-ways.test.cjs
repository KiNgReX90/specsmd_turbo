const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { BRIEF, DEPENDS, ITEMS, assertOneFinding, findings, item, lint, plan, run, write } = require("./run-plan-lint-fixture.cjs");
const { LEDGER, PAGE, STORE, assertClean, edged, entry, page, pair, reading, show, store } = require("./run-plan-edges-fixture.cjs");

// The way out a finding on an edge names has to be one that works (run-plan-edges.cjs): each test here follows
// one, or proves that no finding stands where none of its ways out would. gift-cards and card-ledger as in
// run-plan-edges.test.cjs.

const SPECS = ".specs-inferno/intents";
const added = (spec, text) => spec.replace("\n\n## Technical Notes", `\n${text}\n\n## Technical Notes`);
const said = (result) => (result.out + result.err).split("\n").filter((line) => /^(FINDING|INVALID|ERROR|EDGE)/.test(line));
const EXTRACT = /^FINDING brief: card-ledger\/ledger-store creates src\/ledger\.ts and reads nothing else of card-ledger;/;

// --- a new file two open intents plan -------------------------------------------------------------

const OWNS = "FINDING show-balance: owns src/ledger.ts, which the base lacks and card-ledger/ledger-store creates; ";
const EDGE = "name it in builds_on with an edge to card-ledger";
const BACK = "give card-ledger the edge to gift-cards and its ledger-store the builds_on entry";
const DROP = "take the file out of ownership";

test("a new file two intents plan names only the ways out their standing leaves open", () => {
  const owning = (mine, theirs, parts = {}) => edged({ edits: [LEDGER] }, { edges: [], status: mine, ledger: { status: theirs }, ...parts });
  for (const [mine, theirs, ways] of [
    ["pending", "pending", `${EDGE}, or, when gift-cards goes first, ${BACK}, or ${DROP}`],
    ["pending", "in_progress", `${EDGE}, or ${DROP}`],
    ["pending", "on_hold", `card-ledger is on_hold, so gift-cards goes first: ${BACK}, or ${DROP}`],
    ["pending", "blocked", `card-ledger is blocked, so gift-cards goes first: ${BACK}, or ${DROP}`],
    ["in_progress", "pending", `gift-cards is in progress, so it goes first: ${BACK}`],
    ["in_progress", "on_hold", `gift-cards is in progress, so it goes first: ${BACK}`],
    ["on_hold", "pending", `${EDGE}, or ${DROP}`],
    ["on_hold", "blocked", `card-ledger is blocked, so gift-cards goes first: ${BACK}, or ${DROP}`],
  ]) {
    const result = lint(owning(mine, theirs));
    assert.deepEqual([result.code, findings(result.out)], [2, [`${OWNS}${ways}`]], `${mine} beside ${theirs}`);
  }
  // Both run already: the second to land folds the file.
  assertClean(owning("in_progress", "in_progress"));
});

test("an intent that waits for the other one already is never told to give it the edge back, which would close a cycle", () => {
  const builds = [entry()];
  const first = item({ id: "card-store", delivers: ["SC-1"], owns: "src/store.ts", adds: "`test/store.test.ts` :: saves a balance", edits: [LEDGER] });
  const late = { "card-store": first, "show-balance": show({ requires: [LEDGER], builds }) };
  for (const [status, theirs] of [["pending", "pending"], ["in_progress", "pending"], ["pending", "on_hold"]]) {
    const tree = edged({}, { items: late, status, ledger: pair({ status: theirs, other: page({ edits: [LEDGER] }), pageFirst: false }) });
    const own = findings(lint(tree).out).filter((line) => line.includes("card-store: owns"));
    assert.deepEqual(own, [`FINDING card-store: owns src/ledger.ts, which the base lacks and card-ledger/ledger-store creates; ${EDGE}, or ${DROP}`], `${status} beside ${theirs}`);
  }
});

test("the edge given back lints clean on both sides", () => {
  const back = store({ builds: [{ intent: "gift-cards", item: "show-balance", path: LEDGER }] });
  const tree = edged({ edits: [LEDGER] }, { edges: [], status: "in_progress", ledger: { status: "pending", edges: ["gift-cards"], specs: { "ledger-store": back } } });
  write(tree.root, `${SPECS}/card-ledger/brief.md`, BRIEF.replace(/- SC-2: .*\n/, "").replace("| SC-2 | show-balance |\n", "").replace("card-store", "ledger-store"));
  assertClean(tree);
  const other = run(tree, ["plan-lint", "card-ledger"]);
  assert.equal(other.code, 0, other.out + other.err);
});

test("a new file is found through a linked folder, and brackets in a name match as ownership matches them", () => {
  const beside = (mine, theirs) => edged({ edits: [mine] }, { edges: [], ledger: { specs: { "ledger-store": STORE.replaceAll(LEDGER, theirs) } } });
  // The folder is linked in this plan's own path, then in the other's.
  for (const [mine, theirs] of [["src/shown/page.ts", "src/book/page.ts"], ["src/book/page.ts", "src/shown/page.ts"]]) {
    const linked = beside(mine, theirs);
    write(linked.root, "src/book/index.ts", "export {};\n");
    assertClean(linked);
    fs.symlinkSync("book", path.join(linked.root, "src/shown"));
    assertOneFinding(linked, new RegExp(`^FINDING show-balance: owns ${mine}, which the base lacks and card-ledger/ledger-store creates;`));
  }
  const IN_BRACKETS = "src/[id]/page.ts";
  assertOneFinding(beside(IN_BRACKETS, IN_BRACKETS), /^FINDING show-balance: owns src\/\[id\]\/page\.ts, which the base lacks/);
  assertOneFinding(beside("src/a.ts", "src/[ab].ts"), /^FINDING show-balance: owns src\/a\.ts, which the base lacks/);
  for (const broad of ["src/[id]/", "src/**"]) assertClean(beside(IN_BRACKETS, broad));
  // A name that only starts the same is another file.
  assertClean(beside("src/ledger.tsx", LEDGER));
});

test("a path that leaves the tree is no new file of either plan, and hides none of the others beside it", () => {
  const theirs = (edits) => ({ edges: [], ledger: { specs: { "ledger-store": store({ edits }) } } });
  assertClean(edged({ edits: ["../notes.ts"] }, theirs(["../notes.ts"])));
  assertOneFinding(edged({ edits: ["../notes.ts", LEDGER] }, theirs(["../notes.ts"])), /^FINDING show-balance: owns src\/ledger\.ts, which the base lacks/);
});

test("each spec of another intent is read once, and its plain paths are held against a new file as text", () => {
  const { edgeFindings } = require("./run-plan-edges.cjs");
  const lib = require("./run-lib.cjs");
  const { root } = edged({}, { edges: [], ledger: pair() });
  const ledger = lib.readLedger(root);
  const intent = lib.findIntent(ledger, "gift-cards");
  const manifests = new Map(intent.items.map(({ id }) => [id, { ownership: { editable: [`src/new/${id}.ts`, `src/new/${id}-2.ts`] } }]));
  const real = { readItemSpec: lib.readItemSpec, ownedBy: lib.ownedBy };
  const calls = { readItemSpec: 0, ownedBy: 0 };
  for (const name of Object.keys(real)) lib[name] = (...args) => { calls[name] += 1; return real[name](...args); };
  try {
    assert.deepEqual(edgeFindings(root, ledger, intent, manifests), []);
  } finally {
    Object.assign(lib, real);
  }
  assert.deepEqual(calls, { readItemSpec: 2, ownedBy: 0 });
});

// --- a piece that cannot land first ----------------------------------------------------------------

test("a piece whose reader consumes what it provides keeps its edge, since the wiring check asks for it", () => {
  const provides = "provides:\n    - kind: command\n      name: save_balance";
  const consumes = (name) => `consumes:\n    - kind: command\n      name: ${name}\n      seam: test/cards.test.ts`;
  const wired = (reader, creator) => plan({
    items: { ...ITEMS, "show-balance": added(show(reading()), reader) }, edges: ["card-ledger"],
    others: { "card-ledger": pair({ store: added(STORE, creator) }) },
  });
  assertClean(wired(consumes("save_balance"), provides));
  for (const [reader, creator] of [[consumes("read_balance"), provides], [consumes("save_balance"), provides.replace("command", "event")]]) {
    assertOneFinding(wired(reader, creator), EXTRACT);
  }
});

test("a piece whose item waits for a third intent keeps its edge until that intent shipped", () => {
  const CENTS = "src/cents.ts";
  const waiting = (status, files = {}) => edged(reading(), {
    ledger: pair({ store: store({ requires: [CENTS], builds: [{ intent: "shop", item: "shop-money", path: CENTS }] }) }), files,
    others: { shop: { status, items: { "shop-money": {} }, specs: { "shop-money": item({ id: "shop-money", intent: "shop", delivers: ["SC-1"], owns: CENTS, adds: "`test/cents.test.ts` :: counts cents" }) } } },
  });
  for (const status of ["pending", "in_progress", "superseded"]) assertClean(waiting(status));
  assertOneFinding(waiting("completed", { [CENTS]: "export {};\n" }), EXTRACT);
});

test("the one item of its intent takes the intent with it, and the plan without that intent lints clean", () => {
  const tree = edged(reading(), { ledger: { status: "pending" } });
  assertOneFinding(tree, EXTRACT);
  const [finding] = findings(lint(tree).out);
  assert.ok(finding.includes("plan it as a direct: block on the base ahead of gift-cards and drop the edge, or name why the edge stays in its builds_on keep: line. " +
    "It is the one item of card-ledger, so for the block the intent itself goes: its state entry and its folder, and its success criteria go into the block. In gift-cards, drop the edge"), finding);
  assert.doesNotMatch(finding, /take the item out|ahead of both/);
  const after = plan({ items: { ...ITEMS, "show-balance": show({ requires: ["src/"] }) }, edges: [] });
  assertClean(after);
  assert.equal(run(after, ["frontier", "gift-cards"]).code, 0);
});

// --- an intent nobody will build --------------------------------------------------------------------

test("an edge and an entry on an intent nobody will build are refused, each with its way out", () => {
  const instead = "or plan the piece in an item of this intent";
  for (const status of ["superseded", "cancelled", "abandoned"]) {
    const dropEntry = `FINDING show-balance: builds_on names card-ledger, which is ${status}, so nothing creates src/ledger.ts; drop the entry, ${instead}`;
    const dropEdge = `FINDING brief: depends on card-ledger, which is ${status}, so nobody builds it; drop the edge, ${instead}`;
    const both = lint(edged(reading(), { ledger: { status } }));
    assert.deepEqual([both.code, said(both)], [2, [dropEntry, dropEdge]]);
    assert.deepEqual(said(lint(edged({}, { ledger: { status } }))), [dropEdge]);
    // Nothing excuses the missing path once the edge is gone, and a path that stands ends no wait.
    for (const files of [{}, { [LEDGER]: "export {};\n" }]) {
      const entryOnly = edged(reading(), { edges: [], status: "in_progress", ledger: { status }, files });
      assert.deepEqual(said(lint(entryOnly)), [dropEntry]);
      const stopped = run(entryOnly, ["frontier", "gift-cards"]);
      assert.deepEqual([stopped.code, said(stopped)], [2, [dropEntry]]);
    }
  }
  // A parked one is built once it is taken up again.
  assertClean(edged(reading(), { ledger: { status: "on_hold" } }));
});

// --- a piece an item of this intent has in hand ------------------------------------------------------

test("a shipped piece an earlier item of the same intent changes is that item's, and no other excuses it", () => {
  const symbol = "saveBalance";
  /** card-store owns the shipped file, and show-balance after it names the same piece; `first` is card-store in the ledger. */
  const chain = (first, { builds = [entry({ symbol })], depends = ["card-store"], requires = [LEDGER] } = {}) => edged({}, {
    items: {
      "card-store": item({ id: "card-store", delivers: ["SC-1"], owns: "src/store.ts", adds: "`test/store.test.ts` :: saves a balance", edits: [LEDGER] }),
      "show-balance": show({ requires, builds, depends, ...(depends.length > 0 ? {} : { integration: [] }) }),
    },
    state: { "card-store": first, "show-balance": { depends } },
    status: "in_progress", ledger: { status: "completed", items: { "ledger-store": { status: "completed" } } },
  });
  const LACKS = /^FINDING show-balance: builds_on src\/ledger\.ts lacks saveBalance, and card-ledger, which was to add it, completed without it;/;
  const frontier = (tree, body = "export * from './balance';\n") => {
    if (body !== null) write(tree.root, LEDGER, body);
    return said(run(tree, ["frontier", "gift-cards"]));
  };
  for (const first of [{}, { status: "completed" }]) assert.deepEqual(frontier(chain(first)), [], JSON.stringify(first));
  const stops = (lines, pattern) => { assert.equal(lines.length, 1, lines.join("\n")); assert.match(lines[0], pattern); };
  stops(frontier(chain({ status: "deferred" })), LACKS);
  stops(frontier(chain({}, { depends: [] })), LACKS);
  // The file the earlier item was to leave there is still asked of it.
  const gone = /^FINDING show-balance: context\.required path does not exist: src\/ledger\.ts, and card-store, which owns it, completed without creating it$/;
  stops(frontier(chain({ status: "completed" }), null), gone);
  stops(frontier(chain({ status: "completed" }, { builds: [entry()] }), null), gone);
});

// --- a folder and a spec nobody can read -------------------------------------------------------------

test("a symbol in a folder is refused when the plan is written, and the finding asks for the one file", () => {
  const owning = (...edits) => ({ ledger: { specs: { "ledger-store": store({ edits }) } } });
  const symbol = "BookPage";
  const asked = (target) => new RegExp(`^FINDING show-balance: builds_on ${target} is a folder, and BookPage stands in one file of it; name the one file card-ledger/ledger-store creates or changes$`);
  assertOneFinding(edged({ requires: ["src/book/"], builds: [entry({ path: "src/book/", symbol })] }, owning("src/book")), asked("src/book/"));
  for (const owned of ["src/book/", "./src/book/", "src/book/**"]) {
    assertOneFinding(edged({ requires: ["src/book"], builds: [entry({ path: "src/book", symbol })] }, owning(owned)), asked("src/book"));
  }
  assertClean(edged({ requires: ["src/book/page.ts"], builds: [entry({ path: "src/book/page.ts", symbol })] }, owning("src/book/")));
  assertClean(edged({ requires: ["src/book/"], builds: [entry({ path: "src/book/" })] }, owning("src/book/")));
});

test("a spec of the named item that cannot be read is one finding, beside those of the plan itself", () => {
  const broken = STORE.replace(`    - ${LEDGER}\n    - test`, "    - note: what it owns\n    - test");
  const gone = "FINDING show-balance: context.required path does not exist: src/gone.ts, and no item show-balance depends on owns it";
  for (const [spec, why] of [
    [broken, /^FINDING show-balance: builds_on src\/ledger\.ts names card-ledger\/ledger-store, whose ownership\.editable cannot be read; repair that spec: Ownership requires a path: item ledger-store lists `- note: what it owns` under ownership\.editable at \S+ledger-store\.md:\d+\. Write each entry as a path or a glob;/],
    [STORE.replaceAll(LEDGER, "../ledger.ts"), /whose ownership\.editable cannot be read; repair that spec: Ownership escapes the tree: \.\.\/ledger\.ts$/],
  ]) {
    for (const status of ["pending", "in_progress"]) {
      const result = lint(edged({ requires: [LEDGER, "src/gone.ts"], builds: [entry()] }, { ledger: { status, specs: { "ledger-store": spec } } }));
      assert.equal(result.code, 2, result.out + result.err);
      const [first, second, ...rest] = said(result).filter((line) => !line.startsWith("EDGE"));
      assert.deepEqual([first, rest], [gone, []]);
      assert.match(second, why);
    }
  }
  // A builder took the reader, so its entries are judged no more, and the spec is still no error of this lint.
  const state = { ...DEPENDS, "show-balance": { depends: ["card-store"], extra: "\n        review: fix" } };
  assertClean(edged(reading(), { state, ledger: { status: "pending", specs: { "ledger-store": broken } } }));
});
