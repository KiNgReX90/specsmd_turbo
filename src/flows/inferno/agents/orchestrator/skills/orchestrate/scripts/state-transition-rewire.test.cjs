const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const { rewireItem } = require("./state-transition.cjs");
const { multisetDifference, NOW } = require("./state-transition-fixture.cjs");
const { LEDGER, SPECS, defer, itemField, planned, refusal, snapshot, specPath } = require("./state-defer-fixture.cjs");
const { INTENT_TREE, repo, run, worktree } = require("./review-fixture.cjs");

// --- rewire-item -----------------------------------------------------------
// A repair of a claimed intent can leave an item no reason to wait on another. No writer could
// drop that edge, so the item waited for the other's review and integrate. This gives a waiting
// item its whole new list of edges, in the ledger and its spec together.

const REASON = "the balance page reads the card store alone now # since the checkout moved";
const rewire = (box, item, edges, extra = {}) => rewireItem({ file: box.file, intent: "gift-cards", item, depends_on: edges, reason: REASON, now: NOW, ...extra });
const entryOf = (box, id) => new RegExp(`      - id: ${id}\\n(?: {8}.*\\n)*`).exec(fs.readFileSync(box.file, "utf8"))[0];

test("none leaves the item no edge, in the ledger and in its spec, and touches nothing else", () => {
  const box = planned();
  const [ledger, ...specs] = snapshot(box);
  const result = rewire(box, "card-balance", "none");
  assert.deepEqual([result.from, result.depends_on], [["card-checkout", "card-store"], []]);
  assert.equal(entryOf(box, "card-balance"), `      - id: card-balance\n        title: "Card balance"\n        status: pending\n        rewired_at: ${NOW}\n` +
    `        rewired_reason: ${JSON.stringify(REASON)}\n        depends_on: [] # both land first\n`);
  assert.equal(itemField(box.file, "gift-cards", "card-balance", "rewired_reason"), REASON);
  assert.match(fs.readFileSync(specPath(box, "card-balance"), "utf8"), /^depends_on: \[\]$/m);
  assert.equal(multisetDifference(ledger.split("\n"), fs.readFileSync(box.file, "utf8").split("\n")).length, 1);
  const at = Object.keys(SPECS).indexOf("card-balance");
  snapshot(box).slice(1).forEach((text, index) => assert.equal(text === specs[index], index !== at));
  assert.deepEqual(result.markdown.map((file) => path.basename(file)), ["card-balance.md"]);
});

test("a list keeps the edges it names, drops the others and adds the new ones, in the form the ledger had", () => {
  const box = planned();
  rewire(box, "card-balance", "card-store, gift-wrap,card-store");
  assert.match(entryOf(box, "card-balance"), /depends_on: \[card-store, gift-wrap\] # both land first\n$/);
  assert.match(fs.readFileSync(specPath(box, "card-balance"), "utf8"), /^depends_on: \[card-store, gift-wrap\]$/m);
  rewire(box, "card-mail", "card-checkout,card-store");
  assert.match(entryOf(box, "card-mail"), /depends_on:\n {10}- card-checkout # mails after checkout\n {10}- card-store\n$/);
  // A block list whose members all go becomes an inline one, and the next entry is still an entry.
  rewire(box, "card-mail", "card-store");
  rewire(box, "card-mail", "gift-wrap");
  assert.match(entryOf(box, "card-mail"), /depends_on: \[gift-wrap\]\n {10}# mails after checkout\n$/);
  assert.deepEqual(rewire(box, "card-receipt", "none").from, ["card-balance"]);
  assert.equal(entryOf(box, "card-mail").match(/rewired_at/g).length, 1);
});

test("the moment and the reason land under the item's status, also when the list above it grows", () => {
  const box = planned(LEDGER.replace("        status: pending\n        depends_on:\n          - card-checkout # mails after checkout\n",
    "        depends_on:\n          - card-checkout\n        status: pending\n"));
  for (const edges of ["card-checkout,card-store,gift-wrap", "card-store"]) rewire(box, "card-mail", edges);
  assert.equal(entryOf(box, "card-mail"), `      - id: card-mail\n        title: "Card mail"\n        depends_on:\n          - card-store\n` +
    `        status: pending\n        rewired_at: ${NOW}\n        rewired_reason: ${JSON.stringify(REASON)}\n`);
});

test("a list the item already has changes nothing, whatever its order", () => {
  const box = planned();
  const before = snapshot(box);
  assert.equal(rewire(box, "card-balance", "card-store,card-checkout").changed, false);
  assert.deepEqual(snapshot(box), before);
});

test("a spec that a stopped call left behind the ledger, or no spec at all, does not hold the other back", () => {
  const box = planned(LEDGER, { ...SPECS, "card-balance": [] });
  assert.deepEqual(rewire(box, "card-balance", "none").markdown, []);
  const ahead = planned(LEDGER.replace("depends_on: [card-balance]", "depends_on: []"));
  assert.equal(rewire(ahead, "card-receipt", "none").markdown.length, 1);
  assert.match(fs.readFileSync(specPath(ahead, "card-receipt"), "utf8"), /^depends_on: \[\]$/m);
  fs.rmSync(specPath(ahead, "card-mail"));
  assert.deepEqual(rewire(ahead, "card-mail", "none").markdown, []);
});

const REFUSALS = [
  ["a completed item", "card-store", "none", "ITEM_COMPLETE"],
  ["an item of no such name", "card-wallet", "none", "ITEM_NOT_FOUND"],
  ["an edge on an id outside the intent", "card-balance", "card-store,card-wallet", "REWIRE_UNKNOWN"],
  ["an edge that closes a cycle", "card-checkout", "card-receipt", "REWIRE_CYCLE"],
  ["an edge on the item itself", "gift-wrap", "gift-wrap", "REWIRE_CYCLE"],
  ["none beside an id", "card-balance", "none,card-store", "REWIRE_UNKNOWN"],
  ["a list with no id in it", "card-balance", " , ", "REWIRE_FORM"],
];

for (const [label, item, edges, code] of REFUSALS) {
  test(`${label} is refused and nothing is written`, () => {
    const box = planned();
    const before = snapshot(box);
    refusal(() => rewire(box, item, edges), code);
    assert.deepEqual(snapshot(box), before);
  });
}

test("a blank reason, an item a run has in hand, a deferred one and an edge on it are refused", () => {
  const box = planned(LEDGER.replace('Card receipt"\n        status: pending', 'Card receipt"\n        status: in_progress'));
  refusal(() => rewire(box, "card-balance", "none", { reason: "  " }), "NO_REASON");
  refusal(() => rewire(box, "card-receipt", "none"), "NOT_PENDING");
  defer(box, "gift-wrap");
  refusal(() => rewire(box, "gift-wrap", "card-store"), "NOT_PENDING");
  refusal(() => rewire(box, "card-balance", "gift-wrap"), "REWIRE_DEFERRED");
});

test("a ledger another writer changed meanwhile is refused, and the spec is put back", () => {
  const box = planned();
  const before = snapshot(box);
  refusal(() => rewire(box, "card-balance", "none", { afterRead: () => fs.appendFileSync(box.file, "# another writer\n") }), "STATE_GENERATION");
  assert.deepEqual(snapshot(box), [`${before[0]}# another writer\n`, ...before.slice(1)]);
});

test("the cycle refusal names the loop", () => {
  assert.throws(() => rewire(planned(), "card-checkout", "card-store,card-receipt"),
    (error) => /card-checkout -> card-receipt -> card-balance -> card-checkout/.test(error.message));
});

/** The writer as the orchestrator runs it, in the intent worktree, on the fixture's cache. */
function rewireCall(fixture, tree, args) {
  const result = spawnSync(process.execPath, [path.join(__dirname, "state-transition.cjs"), "rewire-item", "--intent", "alpha", "--item", "a-two", ...args], {
    cwd: tree, encoding: "utf8", env: { ...process.env, XDG_CACHE_HOME: fixture.cache },
  });
  return { code: result.status, out: result.stdout || "", err: result.stderr || "" };
}
const DROP = ["--depends-on", "none", "--reason", "it reads no file of a-one"];

test("the frontier offers the item once its edge is gone, and the call says what it wrote", () => {
  const fixture = repo();
  const tree = worktree(fixture, INTENT_TREE);
  assert.match(run(fixture, ["frontier", "alpha", "--tree", tree]).out, /^waiting a-two on a-one$/m);
  const result = rewireCall(fixture, tree, DROP);
  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /^rewired a-two at \S+: it waited on a-one and waits on nothing now: it reads no file of a-one$/m);
  assert.match(result.out, /^ {2}wrote \.specs-inferno\/state\.yaml, \.specs-inferno\/intents\/alpha\/work-items\/a-two\.md: commit them$/m);
  assert.match(run(fixture, ["frontier", "alpha", "--tree", tree]).out, /^ready a-two /m);
  assert.match(rewireCall(fixture, tree, DROP).out, /^a-two already waits on exactly those\. no change$/m);
});

test("an item a builder was dispatched on keeps its edges", () => {
  const fixture = repo();
  const tree = worktree(fixture, INTENT_TREE);
  const logged = run(fixture, ["dispatch-log", "alpha", "--items", "a-one,a-two", "--tier", "strong", "--agent", "specsmd-inferno-builder", "--tree", tree]);
  assert.equal(logged.code, 0, logged.out + logged.err);
  const result = rewireCall(fixture, tree, DROP);
  assert.equal(result.code, 2, result.out + result.err);
  assert.match(result.err, /ITEM_IN_FLIGHT.*a builder was dispatched on it/);
});

for (const flag of ["--depends-on", "--reason"]) {
  test(`the call without ${flag} says so`, () => {
    const fixture = repo();
    const at = DROP.indexOf(flag);
    const result = rewireCall(fixture, fixture.root, DROP.filter((_, index) => index !== at && index !== at + 1));
    assert.equal(result.code, 2);
    assert.match(result.err, new RegExp(`BAD_ARGS\\] rewire-item requires ${flag}`));
  });
}
