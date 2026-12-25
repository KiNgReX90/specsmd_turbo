const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

// A criterion that names what its command lists is true between two items when the one behind it edits a
// file of the list (run-plan-lint-lists.cjs). Its own review reads it as true, and the intent review as
// false. The finding stops a plan, so each line it lets through stands here beside the one it refuses.

const { BRIEF, DEPENDS, findings, item, lint, plan, run, withItem, write } = require("./run-plan-lint-fixture.cjs");

const FIRST = "- [ ] A card of 25 shows 25 (`test/store.test.ts` :: saves a balance)";
const LISTS = "`git grep -l 'balance' -- 'src/**/*.ts'`";
/** The items with `criteria` behind the first of card-store; show-balance builds on it and owns src/cards.ts and its test. */
const items = (...criteria) => withItem("card-store", FIRST, () => [FIRST, ...criteria.map((text) => `- [ ] ${text}`)].join("\n"));
const planOf = (...criteria) => plan({ items: items(...criteria) });
const finding = (files, { n = 2, later = "show-balance" } = {}) => `FINDING card-store: acceptance criterion ${n} says its command prints ${files}, ` +
  `which ${later} may edit once card-store has landed, so the list can be false on the tree that ships: claim what still holds then, ` +
  "such as the same command over paths no later item edits, or move the criterion to the last item that changes the list";

/** The plan has the one finding, on `files`. */
function finds(tree, files, why, about) {
  const result = lint(tree);
  assert.deepEqual(findings(result.out), [finding(files, about)], `${why}: ${result.out}${result.err}`);
  assert.equal(result.code, 2, why);
}
function clean(tree, why) {
  const result = lint(tree);
  assert.equal(result.code, 0, `${why}: ${result.out}${result.err}`);
}

/** One plan holds every criterion of the list, and the lint has one finding for each on src/cards.ts, or none for any. */
function findsEach(criteria) {
  const out = findings(lint(planOf(...criteria)).out);
  criteria.forEach((text, index) => assert.ok(out.includes(finding("src/cards.ts", { n: index + 2 })), `read: ${text}\n${out.join("\n")}`));
  assert.equal(out.length, criteria.length, out.join("\n"));
}
function cleanEach(criteria) {
  const result = lint(planOf(...criteria));
  const spoken = findings(result.out).map((line) => criteria[/criterion (\d+)/.exec(line)[1] - 2]);
  assert.deepEqual(spoken, [], result.out);
  assert.equal(result.code, 0, result.out + result.err);
}

/** The plan with a third item, which depends on `depends` and may edit `edits`. */
function withThird(criterion, { depends, edits, ledger = {} }) {
  const wrap = item({
    id: "gift-wrap", depends, delivers: ["SC-2"], owns: "src/wrap.ts", adds: "`test/wrap.test.ts` :: wraps a card", edits,
    integration: depends.map((id) => `${id}: \`test/wrap.test.ts\` :: wraps what it saved`),
  }).replace("    - path: src/wrap.ts\n", "    - path: src/money.ts\n").replace("    - path: test/wrap.test.ts\n", "    - path: test/cards.test.ts\n");
  return plan({
    brief: BRIEF.replace("| SC-2 | show-balance |", "| SC-2 | show-balance, gift-wrap |"),
    items: { ...items(criterion), "gift-wrap": wrap },
    state: { ...DEPENDS, "gift-wrap": { depends, ...ledger } },
  });
}

test("a criterion that lists a file the item behind it may edit is a finding that names both, at plan-lint and at frontier", () => {
  const tree = planOf(`${LISTS} prints \`src/cards.ts\`, \`src/store.ts\` and \`test/cards.test.ts\`, and no other`);
  finds(tree, "src/cards.ts, test/cards.test.ts", "the files of the later item alone");
  const stopped = run(tree, ["frontier", "gift-cards"]);
  assert.equal(stopped.code, 2, stopped.out + stopped.err);
  assert.deepEqual(findings(stopped.out), [finding("src/cards.ts, test/cards.test.ts")]);
});

test("the same list is clean without the dependency, with its files owned by an earlier item, and where it prints nothing", () => {
  const apart = { ...items(`${LISTS} prints \`src/cards.ts\``), "show-balance": item({ id: "show-balance", delivers: ["SC-2"], owns: "src/cards.ts", adds: "`test/cards.test.ts` :: shows the balance" }) };
  clean(plan({ items: apart, state: { "card-store": {}, "show-balance": {} } }), "no dependency");
  clean(plan({ items: withItem("show-balance", /^- \[ \] .*$/m, () => `- [ ] ${LISTS} prints \`src/store.ts\` and \`test/store.test.ts\``) }), "an earlier item's files");
  clean(planOf(`${LISTS} prints nothing`), "nothing");
});

test("each form of a grep that prints the files it finds is read", () => {
  findsEach([
    "git grep -c balance -- src", "git grep --files-with-matches balance", "git grep --name-only balance", "git grep --count balance", "git --no-pager grep -l balance",
    "git grep -lE -C 3 'a|b; c' -- src", "git grep -il -e balance -e card", "git grep -l balance HEAD -- src", "git grep -l balance src",
    "grep -rl balance src", "grep -r balance src -l", "grep -rc balance src", "grep -c balance src/cards.ts src/store.ts", "grep -c -e balance src/cards.ts src/store.ts", "grep -c balance src/*.ts", "grep -c balance $CARDS", "grep -Hc balance src/cards.ts",
    "LC_ALL=C grep -rl --color=never balance src", "git ls-files src | xargs grep -l balance", "git ls-files src | xargs grep -c balance",
    "git grep -l balance -- src || true", "git grep -l balance -- src 2>/dev/null", "git grep -l balance -- src && echo done",
  ].map((command) => `\`${command}\` prints \`src/cards.ts\` and no other`));
});

test("a command that prints no file names, or lists for another command to read, is clean", () => {
  cleanEach([
    "grep -c balance src/cards.ts", "cat src/cards.ts | grep -c balance", "grep -rhc balance src", "grep -n balance src/cards.ts", "git grep -L balance -- src", "git grep -lq balance -- src",
    "git grep -l balance -- src | wc -l", "git grep -l balance -- src | xargs sed -n 1p", "test -z \"$(git grep -l balance -- src)\"", "! git grep -l balance -- src",
    "git grep -n -C 3 --color balance", "git grep -n 'read -l balance' -- src", "git grep -n -e -l -- src", "git grep -n -elabel -- src", "grep -r --include -l balance src", "git grep balance -- -l", "npm run cards -- -l",
    "cd app && git grep -l balance", "git -C app grep -l balance", "git grep -l balance 1a2b3c4 -- src", "git grep -l balance 1a2b3c4d5e",
  ].map((command) => `\`${command}\` holds, and \`src/cards.ts\` shows it`));
});

test("a path that stands inside the command alone is no printed file", () => {
  cleanEach(["`git grep -lE 'balance|card' -- src/cards.ts` exits 0", "`grep -c balance src/cards.ts` shows 3"]);
});

test("a claim that the command prints nothing makes no list of the paths behind it, and an exception to it does", () => {
  const claims = (...said) => said.map((claim) => `${LISTS} ${claim} \`src/cards.ts\``);
  cleanEach(claims("prints nothing, now in", "shows no file, as", "is empty beside", "no longer prints", "does not list", "exits 1, so", "must print nothing of", "prints nothing outside"));
  findsEach(claims("prints nothing but", "shows no files other than", "lists no file except", "prints six files, nothing else, no screen among them:", "prints"));
});

test("a path behind the end of the list, or the test that proves it, is no printed file", () => {
  const behind = (...rest) => rest.map((text) => `${LISTS} prints the files that hold it. They are \`src/store.ts\`${text}`);
  cleanEach(behind(
    " and no other (`test/cards.test.ts` :: holds the list)", " and no other (e.g. `src/cards.ts`)",
    ...["such as", "for example", "for instance,", "like", "unlike", "instead of", "rather than", "not", "not in", "no longer"].map((words) => ` and no other, ${words} \`src/cards.ts\``),
    ". `src/cards.ts` holds the new one", ". The page `CardPage` reads `src/cards.ts`", "; the page reads `src/cards.ts`", " and `npm run lint` is green on `src/cards.ts`",
    " and `prettier --check` is green on `src/cards.ts`",
  ));
  findsEach(behind(", `src/cards.ts`", "; `src/cards.ts`", " (the store) and `src/cards.ts`", "; and `src/cards.ts`", ", as `the store` says, and `src/cards.ts`"));
});

test("a list is read behind whatever span it follows, each file once, with its count or the dot of the folder it was asked in", () => {
  findsEach([
    `\`balance\` stands in one file, by ${LISTS}: \`src/cards.ts\`, and \`src/cards.ts\` alone`,
    `${LISTS} prints nothing, and \`git grep -l card -- src\` prints \`src/cards.ts\``,
    `${LISTS}, run after \`npm run build\`, prints \`src/cards.ts\``,
    "`git grep -c balance` prints `src/cards.ts:3`",
    "`grep -rl balance .` prints `./src/cards.ts`",
  ]);
});

test("a printed file at the root, without a type or in brackets is read, and a word that names no file is not", () => {
  const rooted = (file, exists) => {
    const tree = withThird(`${LISTS} prints \`${file}\``, { depends: ["card-store"], edits: ["README.md", "bin/cards", "src/routes"] });
    if (exists) write(tree.root, file, "balance\n");
    return tree;
  };
  for (const file of ["README.md", "bin/cards"]) finds(rooted(file, true), file, file, { later: "gift-wrap" });
  finds(rooted("src/routes/[id].ts"), "src/routes/[id].ts", "a route in brackets", { later: "gift-wrap" });
  for (const word of ["README.md", "src/routes", "src/routes/[id.ts", "src/routes/*.ts"]) clean(rooted(word), word);
  const folder = rooted("src/routes");
  write(folder.root, "src/routes/card.ts", "balance\n");
  clean(folder, "a folder the tree holds");
});

test("an item behind this one over two steps, or one that owns the folder or a glob, may edit the file", () => {
  const list = `${LISTS} prints \`src/gifts/box.ts\``;
  for (const entry of ["src/gifts/box.ts", "src/gifts", "src/gifts/", "src/**/*.ts"]) {
    finds(withThird(list, { depends: ["show-balance"], edits: [entry] }), "src/gifts/box.ts", entry, { later: "gift-wrap" });
  }
  clean(withThird(list, { depends: ["show-balance"], edits: ["src/gifts/bow.ts"] }), "another file of the folder");
  const both = lint(withThird(`${LISTS} prints \`src/cards.ts\``, { depends: ["show-balance"], edits: ["src/cards.ts"] }));
  assert.deepEqual(findings(both.out), [finding("src/cards.ts"), finding("src/cards.ts", { later: "gift-wrap" })], "one finding for each later item");
});

test("a later item that is deferred edits nothing, and an item of another intent that builds on this one is not read", () => {
  const list = `${LISTS} prints \`src/gifts/box.ts\``;
  const third = { depends: ["show-balance"], edits: ["src/gifts/box.ts"] };
  finds(withThird(list, third), "src/gifts/box.ts", "pending", { later: "gift-wrap" });
  clean(withThird(list, { ...third, ledger: { status: "deferred", extra: "\n        deferred_reason: later" } }), "deferred");

  const wrap = item({ id: "gift-wrap", intent: "gift-boxes", delivers: ["SC-1"], owns: "src/gifts/box.ts", adds: "`test/box.test.ts` :: wraps it",
    builds: [{ intent: "gift-cards", item: "card-store", path: "src/store.ts" }] });
  clean(plan({ items: items(list), others: { "gift-boxes": { edges: ["gift-cards"], items: { "gift-wrap": {} }, specs: { "gift-wrap": wrap } } } }), "another intent");
});

test("the criteria of an item a builder took or completed are not read, and a later item that was taken still counts", () => {
  const list = `${LISTS} prints \`src/cards.ts\``;
  const review = (tree, id) => write(tree.root, `.specs-inferno/intents/gift-cards/reviews/${id}.yaml`, `item: ${id}\nverdict: fix\n`);
  const later = planOf(list);
  review(later, "show-balance");
  finds(later, "src/cards.ts", "the later item is taken");
  const taken = planOf(list);
  review(taken, "card-store");
  clean(taken, "taken");
  const done = planOf(list);
  const ledger = path.join(done.root, ".specs-inferno/state.yaml");
  write(done.root, ".specs-inferno/state.yaml", fs.readFileSync(ledger, "utf8").replace("status: pending\n        depends_on: []",
    "status: completed\n        integrated_sha: abc1234\n        review: clean\n        completed_at: 2026-11-10T08:00:00Z\n        depends_on: []"));
  clean(done, "completed");
});
