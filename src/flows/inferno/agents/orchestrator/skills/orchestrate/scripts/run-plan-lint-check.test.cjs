const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const test = require("node:test");

// An item's own check at plan-lint and at frontier (run-plan-lint-check.cjs). verify-item reads its exit
// code alone, so a line whose exit code cannot mean what its words say goes back to the planner. Which
// lines are read, and how, is held in run-check-form.test.cjs; here is what a host sees.

const { ITEMS, assertOneFinding, findings, lint, plan, run, withItem, write } = require("./run-plan-lint-fixture.cjs");

/** `items` with `check` as the finalize_check of item `id`. */
const checking = (check, items = ITEMS, id = "card-store") => ({
  ...items, [id]: items[id].replace("\n\n## Technical Notes", () => `\nfinalize_check: ${JSON.stringify(check)}\n\n## Technical Notes`),
});
/** `items` whose item `id` owns `files` beside its own. */
const owning = (files, items = ITEMS, id = "card-store") => ({
  ...items, [id]: items[id].replace("ownership:\n  editable:\n", () => `ownership:\n  editable:\n${files.map((file) => `    - ${file}\n`).join("")}`),
});
/** The plan in a repository, where git can say which files a `git grep` reads. */
function repository(options) {
  const tree = plan(options);
  assert.equal(spawnSync("git", ["init", "-q"], { cwd: tree.root }).status, 0);
  return tree;
}
const clean = (tree, why) => {
  const result = lint(tree);
  assert.equal(result.code, 0, `${why}: ${result.out}${result.err}`);
  assert.deepEqual(findings(result.out), [], why);
};
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const lost = (paths, id = "card-store") => new RegExp(`^FINDING ${id}: its own finalize_check has a git grep on ${escaped(paths)}, where git reads no file \\(none is there, or git ignores it\\), ` +
  "so it finds nothing there whatever the code says; a word that must be gone reads `! git grep --untracked -n <word> -- <path>`, and a path that must be gone `test ! -e <path>`$", "m");

test("a finalize_check that hands an npm script prose is a finding, at plan-lint and at frontier", () => {
  const expected = /^FINDING card-store: its own finalize_check hands `exits 0` to the npm script `lint` as arguments; the flow reads the exit code alone, so write the command alone, or its arguments after --$/m;
  const tree = repository({ items: checking("npm run lint exits 0") });
  assertOneFinding(tree, expected);
  const stopped = run(tree, ["frontier", "gift-cards"]);
  assert.equal(stopped.code, 2, stopped.out + stopped.err);
  assert.match(stopped.out, expected);
  assert.doesNotMatch(stopped.out, /^ready /m);
  clean(repository({ items: checking("npm run lint -- exits 0") }), "arguments after --");
});

test("a finalize_check whose git grep names a path that holds no file is a finding, prose behind the last path among them", () => {
  const tree = repository({ items: checking("git grep -nE 'OldName|OlderName' -- src test prints nothing") });
  assertOneFinding(tree, lost("prints, nothing"));
  const stopped = run(tree, ["frontier", "gift-cards"]);
  assert.equal(stopped.code, 2, stopped.out + stopped.err);
  assert.match(stopped.out, lost("prints, nothing"));
  assertOneFinding(repository({ items: checking('test "$(git grep -n OldName -- src/typo | wc -l)" -eq 0') }), lost("src/typo"));
  clean(repository({ items: checking("! git grep --untracked -nE 'OldName|OlderName' -- src test") }), "the form that holds");
});

test("a tree git cannot read says nothing about a path", () => {
  clean(plan({ items: checking("! git grep -n OldName -- src/typo") }), "outside git");
});

test("a path the item or an open item it depends on may still make is no finding, and one that item landed without is", () => {
  const check = "! git grep --untracked -n OldName -- src/balance.ts :/src/new 'src/*.vue'";
  const files = ["src/balance.ts", "src/new/card.ts", "src/new/card.vue"];
  clean(repository({ items: checking(check, owning(files)) }), "its own");
  clean(repository({ items: checking(check, owning(files), "show-balance") }), "of an item it depends on");
  assertOneFinding(repository({ items: checking(check, owning(files, ITEMS, "show-balance")) }), lost("src/balance.ts, :/src/new, src/*.vue"));
  const landed = { "card-store": { status: "completed", extra: "\n        integrated_sha: abc1234" }, "show-balance": { depends: ["card-store"] } };
  assertOneFinding(repository({ items: checking(check, owning(files), "show-balance"), state: landed }), lost("src/balance.ts, :/src/new, src/*.vue", "show-balance"));
});

test("a git grep without --untracked over a file the item adds is a finding, since verify-item runs before the commit", () => {
  const adds = owning(["src/new/card.ts", "src/later/**"]);
  for (const check of ["! git grep -n OldName -- src test", "! git grep -n OldName", "git grep --untracked -q Card -- src && ! git grep -n OldName -- src/new"]) {
    assertOneFinding(repository({ items: checking(check, adds) }),
      /^FINDING card-store: its own finalize_check has a git grep without --untracked over src\/new\/card\.ts, which card-store adds: verify-item runs before the commit, and git skips a file it does not track$/);
  }
  clean(repository({ items: checking("! git grep --untracked -n OldName -- src", adds) }), "with it");
  clean(repository({ items: checking("! git grep -n OldName -- test src/store.ts", adds) }), "beside it");
});

test("a file an open item it depends on makes is tracked by then, so a git grep over it needs no --untracked", () => {
  const both = (first) => owning(["src/new/card.ts"], owning([first]), "show-balance");
  clean(repository({ items: checking("! git grep -n OldName -- src", both("src/new/card.ts"), "show-balance") }), "the same file");
  clean(repository({ items: checking("! git grep -n OldName -- src", both("src/new/**"), "show-balance") }), "its folder, where either may make it");
  assertOneFinding(repository({ items: checking("! git grep -n OldName -- src", both("src/other.ts"), "show-balance") }), /over src\/new\/card\.ts, which show-balance adds:/);
});

test("an item a builder took, a completed one and a deferred one are left as they are, and so is a plan written before the lint", () => {
  const items = checking("npm run lint exits 0 && ! git grep -n OldName -- src/typo");
  assert.equal(findings(lint(repository({ items })).out).length, 2);
  const taken = repository({ items });
  write(taken.root, ".specs-inferno/intents/gift-cards/reviews/card-store.yaml", "item: card-store\nverdict: fix\n");
  clean(taken, "a review on record");
  const done = { "card-store": { status: "completed", extra: "\n        integrated_sha: abc1234" }, "show-balance": { depends: ["card-store"] } };
  clean(repository({ items, state: done }), "completed");
  const deferred = { "card-store": { status: "deferred", extra: "\n        deferred_reason: later" }, "show-balance": { depends: ["card-store"] } };
  clean(repository({ items, state: deferred }), "deferred");
  const old = withItem("card-store", "delivers: [SC-1]\n", "");
  const unnumbered = repository({ brief: "---\nid: gift-cards\n---\n\n# Intent: Gift cards\n\n## Success Criteria\n\n- the balance shows\n", items: checking("npm run lint exits 0", old) });
  clean(unnumbered, "before the lint");
});

test("a check the host gives per path is not the planner's line, so the lint of a plan never reads it", () => {
  const tree = repository();
  write(tree.root, ".specs-inferno/config.yaml", "delivery:\n  base_branch: main\nverification:\n  item_checks:\n    - paths: [\"src/**\"]\n      check: \"npm run lint exits 0 && ! git grep -n OldName -- src/typo\"\n");
  clean(tree, path.basename(tree.root));
  assert.equal(run(tree, ["frontier", "gift-cards"]).code, 0);
});
