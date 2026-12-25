const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");

const { claimIntent, unclaimIntent, main } = require("./state-transition.cjs");
const { FIXTURE, multisetDifference, sandbox, NOW, withArchive, CLAIMABLE, RUN } = require("./state-transition-fixture.cjs");
const { CARDS, cards, intentEntry, shelf } = require("./state-holds-fixture.cjs");

// --- claim-intent / unclaim-intent ---------------------------------------


test("claim-intent moves a pending intent to in_progress and records the run", () => {
  const { file } = withArchive(sandbox(CLAIMABLE));
  const result = claimIntent({ file, intent: "ready-one", run: RUN, now: NOW });

  assert.equal(result.changed, true);
  assert.equal(result.previous, "pending");
  const out = fs.readFileSync(file, "utf8");
  assert.match(
    out,
    /- id: ready-one\n {4}title: "Ready one"\n {4}status: in_progress\n {4}claimed_at: 2026-07-14T12:00:00Z\n {4}claimed_by: inferno-intent\/ready-one-20260714T120000Z\n/
  );
});

test("claim-intent leaves the rest of the ledger untouched", () => {
  const { file } = withArchive(sandbox(CLAIMABLE));
  const before = fs.readFileSync(file, "utf8").split("\n");
  claimIntent({ file, intent: "ready-one", run: RUN, now: NOW });
  const after = fs.readFileSync(file, "utf8").split("\n");

  // One status line replaced, two claim lines added. Anything more is a rewrite.
  assert.deepEqual(multisetDifference(before, after), ["    status: pending"]);
  assert.equal(multisetDifference(after, before).length, 3);
  assert.match(fs.readFileSync(file, "utf8"), /# Capture rationale that must survive the claim\./);
});

test("claim-intent refuses an intent another run already holds", () => {
  const { file } = sandbox(CLAIMABLE);
  assert.throws(
    () => claimIntent({ file, intent: "taken", run: RUN, now: NOW }),
    (error) => error.code === "NOT_PENDING" && /in_progress/.test(error.message)
  );
});

test("claim-intent is idempotent for the run that already holds the intent", () => {
  const { file } = sandbox(CLAIMABLE);
  const result = claimIntent({
    file,
    intent: "taken",
    run: "inferno-intent/taken-20260711T090000Z",
    now: NOW,
  });

  assert.equal(result.changed, false);
  assert.match(result.note, /already claimed/);
});

test("claim-intent refuses while a prerequisite intent is still open", () => {
  const { file } = sandbox(CLAIMABLE);
  assert.throws(
    () => claimIntent({ file, intent: "waiting", run: RUN, now: NOW }),
    (error) => error.code === "DEPENDS_UNMET" && /blocker/.test(error.message)
  );
});

const claimPage = (file) => claimIntent({ file, intent: "page", run: "inferno-intent/page-20260714T120000Z", now: NOW });

test("claim-intent takes an intent while a prerequisite is open when only some of its items wait on it, and names each that does", () => {
  const { file } = shelf({ items: { frame: {}, balance: { builds: [CARDS] }, history: { after: ["balance"] } } });
  const result = claimPage(file);

  assert.equal(result.changed, true);
  assert.deepEqual(result.held, [{ item: "balance", on: ["cards"] }, { item: "history", on: ["cards"] }]);
  assert.match(fs.readFileSync(file, "utf8"), /- id: page\n {4}title: "page"\n {4}status: in_progress\n/);

  const shipped = shelf({ items: { frame: {}, balance: { builds: [CARDS] } }, entries: [cards("completed")] });
  assert.deepEqual(claimPage(shipped.file).held, [], "a shipped prerequisite holds nothing");
});

test("claim-intent holds the whole intent while nothing says which of its items waits, or none is free", () => {
  const other = intentEntry("prices", { items: { "price-list": {} } });
  const cases = {
    "no item names the edge, as in a plan from before builds_on": { items: { frame: {}, balance: {} } },
    "one of two edges is named by no item": { items: { frame: {}, balance: { builds: [CARDS] } }, after: ["cards", "prices"], entries: [cards(), other] },
    "a spec is gone": { items: { frame: { spec: null }, balance: { builds: [CARDS] } } },
    "a spec cannot be read": { items: { frame: { editable: '""' }, balance: { builds: [CARDS] } } },
    "every open item waits": { items: { frame: { builds: [CARDS] }, balance: { after: ["frame"] } } },
    "the free item is completed already": { items: { frame: { status: "completed" }, balance: { builds: [CARDS] } } },
    "the item that names the edge is deferred": { items: { frame: {}, balance: { builds: [CARDS], status: "deferred" } } },
    "an entry names no intent": { items: { frame: { builds: [{ path: "src/cards.ts" }] }, balance: { builds: [CARDS] }, total: {} } },
    "an entry names an intent nobody planned": { items: { frame: { builds: [{ ...CARDS, intent: "crads" }] }, balance: { builds: [CARDS] }, total: {} } },
  };
  for (const [when, options] of Object.entries(cases)) {
    const { file } = shelf(options);
    const before = fs.readFileSync(file, "utf8");
    assert.throws(() => claimPage(file), (error) => error.code === "DEPENDS_UNMET" && /not completed: cards/.test(error.message), when);
    assert.equal(fs.readFileSync(file, "utf8"), before, `${when}: a refusal writes nothing`);
  }
});

test("claim-intent refuses a wait on an intent nobody will build, also beside a free item, and says what ends it", () => {
  for (const status of ["superseded", "cancelled", "abandoned"]) {
    const { file } = shelf({ items: { frame: {}, balance: { builds: [CARDS] } }, entries: [cards(status)] });
    const before = fs.readFileSync(file, "utf8");
    assert.throws(() => claimPage(file), (error) => error.code === "DEPENDS_NEVER" &&
      error.message === `refusing to claim page: cards is ${status}, so nobody builds it: have the planner drop the edge to cards and each builds_on entry on it, or plan the piece in an item of page.`);
    assert.equal(fs.readFileSync(file, "utf8"), before);
  }
  // One that is parked is taken up again, so a free item is built meanwhile, and one this intent does not name is no matter.
  const entries = [cards("on_hold"), intentEntry("old-page", { status: "superseded", items: { "old-frame": {} } })];
  assert.equal(claimPage(shelf({ items: { frame: {}, balance: { builds: [CARDS] } }, entries }).file).changed, true);
});

// Each took its free items and then waited for the other's ship for good.
test("claim-intent refuses an intent that waits on one that waits on it, also over a third, and names the way round", () => {
  const items = { frame: {}, balance: { builds: [CARDS] } };
  const on = (after, status) => intentEntry("cards", { after, status, items: { "card-store": {} } });
  const prices = (after) => intentEntry("prices", { after, items: { "price-list": {} } });
  for (const [entries, way] of [
    [[on(["page"])], "page -> cards -> page"],
    [[on(["page"], "in_progress")], "page -> cards -> page"],
    [[on(["prices"]), prices(["old", "page"]), intentEntry("old", { status: "completed", after: ["page"] })], "page -> cards -> prices -> page"],
  ]) {
    const { file } = shelf({ items, entries });
    const before = fs.readFileSync(file, "utf8");
    assert.throws(() => claimPage(file), (error) => error.code === "DEPENDS_NEVER" &&
      error.message === `refusing to claim page: ${way} wait on each other, so none of them ever ships: have the planner drop the edge ` +
        "whose items read nothing the other makes, or plan what both need in an intent ahead of them.", way);
    assert.equal(fs.readFileSync(file, "utf8"), before);
  }
  // A loop behind the other intent is that one's own, and one through an intent that shipped is none.
  for (const entries of [[on(["prices"]), prices(["cards"])], [on(["prices"]), intentEntry("prices", { status: "completed", after: ["page"] })]]) {
    assert.equal(claimPage(shelf({ items, entries }).file).changed, true);
  }
});

test("claim-intent refuses an intent with no edge whose every item reads what an open intent makes", () => {
  const { file } = shelf({ items: { balance: { builds: [CARDS] } }, after: [] });
  assert.throws(() => claimPage(file), (error) => error.code === "DEPENDS_UNMET" && /cards/.test(error.message));
});

test("claim-intent accepts a prerequisite the archive holds", () => {
  // An archived intent is gone from the live ledger by design, so the archive is where a
  // shipped prerequisite answers from.
  const { file } = withArchive(sandbox(CLAIMABLE));

  assert.equal(claimIntent({ file, intent: "ready-one", run: RUN, now: NOW }).changed, true);
});

// A misspelled prerequisite used to count as met, because an id nothing answered to was read
// as shipped. The claim then built on a foundation that had never been planned.
test("claim-intent refuses a prerequisite neither the ledger nor the archive knows", () => {
  const { file } = sandbox(CLAIMABLE);
  const before = fs.readFileSync(file, "utf8");

  assert.throws(
    () => claimIntent({ file, intent: "ready-one", run: RUN, now: NOW }),
    (error) => error.code === "DEPENDS_UNKNOWN" && /long-gone/.test(error.message),
  );
  assert.equal(fs.readFileSync(file, "utf8"), before, "a refusal writes nothing");
});

test("claim-intent re-uses an existing claimed_at line rather than adding a second", () => {
  const { file } = withArchive(sandbox(CLAIMABLE));
  claimIntent({ file, intent: "ready-one", run: RUN, now: NOW });
  unclaimIntent({ file, intent: "ready-one" });
  claimIntent({ file, intent: "ready-one", run: RUN, now: NOW });
  const out = fs.readFileSync(file, "utf8");

  assert.equal(out.match(/claimed_at: 2026-07-14T12:00:00Z/g).length, 1);
});

test("unclaim-intent returns the intent to pending and drops the claim", () => {
  const { file } = withArchive(sandbox(CLAIMABLE));
  claimIntent({ file, intent: "ready-one", run: RUN, now: NOW });
  const result = unclaimIntent({ file, intent: "ready-one" });

  assert.equal(result.changed, true);
  const out = fs.readFileSync(file, "utf8");
  assert.match(out, /- id: ready-one\n {4}title: "Ready one"\n {4}status: pending\n {4}created: 2026-07-10\n/);
  assert.doesNotMatch(out, /claimed_by: inferno-intent\/ready-one/);
});

test("unclaim-intent is idempotent on an intent that is already pending", () => {
  const { file } = sandbox(CLAIMABLE);
  const result = unclaimIntent({ file, intent: "ready-one" });
  assert.equal(result.changed, false);
});

test("unclaim-intent refuses a completed intent", () => {
  const { file } = sandbox(FIXTURE);
  assert.throws(
    () => unclaimIntent({ file, intent: "already-shipped" }),
    (error) => error.code === "NOT_CLAIMED"
  );
});

test("claim-intent and unclaim-intent are reachable through the CLI", () => {
  const { file } = withArchive(sandbox(CLAIMABLE));
  assert.equal(main(["claim-intent", "--intent", "ready-one", "--run", RUN, "--file", file, "--now", NOW]), 0);
  assert.match(fs.readFileSync(file, "utf8"), /status: in_progress/);
  assert.equal(main(["unclaim-intent", "--intent", "ready-one", "--file", file]), 0);
  assert.doesNotMatch(fs.readFileSync(file, "utf8"), /claimed_by: inferno-intent\/ready-one/);
});

test("claim-intent through the CLI refuses without --intent", () => {
  const { file } = sandbox(CLAIMABLE);
  assert.throws(() => main(["claim-intent", "--file", file]), (error) => error.code === "BAD_ARGS");
});
