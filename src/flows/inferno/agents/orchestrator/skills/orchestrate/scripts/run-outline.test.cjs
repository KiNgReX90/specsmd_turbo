const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

const { git, repo, run, worktree, write } = require("./review-fixture.cjs");

// The planner needs the list of intents, one entry's range and an anchor, never the whole ledger,
// which one Read cannot return on a busy host. `run.cjs intents` prints that list.

const LEDGER = ".specs-inferno/state.yaml";
const entry = (id, status, after = [], more = "") => `  - id: ${id}
    title: "The ${id}: page"
    status: ${status}
    created: 2026-01-01
    depends_on_intents: [${after.join(", ")}]
    comment: |
      INTENT. (a) prose nobody reads here, ON HOLD or not.
${more}    work_items:
      - id: ${id}-item
        title: "Item prose"
        status: pending
        depends_on: []
`;
const lines = (out) => out.split("\n").filter(Boolean);
const STATE = `project:\n  name: demo\nintents:\n${entry("gift-cards", "pending", ["store", "checkout"])}\n${entry("store", "in_progress")}` +
  `    # ON HOLD is what this intent's own note says.\n\n  # ===== ON HOLD =====\n\n${entry("checkout", "blocked", [], "\n")}\n`;

test("every intent is one line with its range in the file, and no comment or work item text", () => {
  const fixture = repo({ state: STATE });
  const result = run(fixture, ["intents"]);
  assert.equal(result.code, 0, result.out + result.err);
  const file = fs.readFileSync(path.join(fixture.root, LEDGER), "utf8").split("\n");
  const at = (text) => file.indexOf(text) + 1;
  assert.deepEqual(lines(result.out), [
    `4-15  gift-cards  pending  The gift-cards: page  after store  after checkout`,
    `17-31  store  in_progress  The store: page`,
    `${at("  # ===== ON HOLD =====")}  # ===== ON HOLD =====`,
    `33-45  checkout  blocked  The checkout: page`,
  ]);
  for (const [first, last, id] of [...result.out.matchAll(/^(\d+)-(\d+) {2}(\S+)/gm)].map((match) => match.slice(1))) {
    assert.equal(file[first - 1], `  - id: ${id}`);
    assert.notEqual(file[last - 1].trim(), "", `${id} ends on a line that is not blank`);
  }
  const payload = JSON.parse(run(fixture, ["intents", "--json"]).out);
  assert.deepEqual(payload.intents[0], { first: 4, last: 15, id: "gift-cards", status: "pending", title: "The gift-cards: page", after: ["store", "checkout"] });
});

test("a ledger of more intents than the line cap prints them all, and select still keeps to the cap", () => {
  const ids = Array.from({ length: 31 }, (_, index) => `page-${index + 1}`);
  const fixture = repo({ state: `intents:\n${ids.map((id) => entry(id, "pending")).join("")}` });
  assert.deepEqual(lines(run(fixture, ["intents"]).out).map((line) => line.split("  ")[1]), ids);
  assert.equal(lines(run(fixture, ["select"]).out).length, 30);
});

test("a repository with no ledger yet says so and exits 0", () => {
  const fixture = repo();
  fs.rmSync(path.join(fixture.root, LEDGER));
  const result = run(fixture, ["intents"]);
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(lines(result.out), ["no ledger yet"]);
});

test("a ledger with no intent in it says so", () => {
  const result = run(repo({ state: "project:\n  name: demo\nintents:\n" }), ["intents"]);
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(lines(result.out), ["no intent in the ledger"]);
});

test("in an intent's worktree the lines are those of that tree's ledger, which the caller edits", () => {
  const fixture = repo({ state: STATE });
  const tree = worktree(fixture);
  write(tree, LEDGER, `# one line more here\n${STATE}`);
  git(tree, ["commit", "-qam", "the plan grew"]);
  for (const result of [run(fixture, ["intents"], tree), run(fixture, ["intents", "--tree", tree])]) {
    assert.match(result.out, /^5-16 {2}gift-cards /);
  }
  assert.match(run(fixture, ["intents"]).out, /^4-15 {2}gift-cards /);
});
