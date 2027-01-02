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

test("a value in the facts mark of a new intent takes nothing back, and in an old one the line is read as it was", () => {
  const marked = (flow) => {
    const own = Object.fromEntries(Object.entries(items(`${LISTS} prints \`src/cards.ts\` (facts: paid = yes | no; card = open | lost)`)).map(([id, body]) => [id, body.replace("complexity: low\n", "complexity: low\ninput: own\n")]));
    return plan({ items: own, flow });
  };
  finds(marked("0.1.86"), "src/cards.ts", "the mark is no word of the claim");
  clean(marked("0.1.85"), "an old intent");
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
  ].map((command) => `\`${command}\` prints \`src/cards.ts\` and no other`));
});

test("a path that stands inside the command alone is no printed file", () => {
  cleanEach(["`git grep -lE 'balance|card' -- src/cards.ts` exits 0", "`grep -c balance src/cards.ts` shows 3"]);
});

const claims = (...said) => said.map((claim) => `${LISTS} ${claim} \`src/cards.ts\``);

test("a criterion that says the command finds nothing, in whatever words, claims no printed file", () => {
  cleanEach([
    ...claims("prints nothing, now in", "shows no file, as", "is empty beside", "no longer prints", "does not list", "exits 1, shows", "must print nothing of", "prints nothing outside",
      "matches nothing in", "matches no line of", "has no hit in", "comes back empty for", "counts 0 in", "shows 0 in", "prints zero lines of", "prints no", "finds none in", "doesn't print",
      "prints every file but", "prints each file except", "prints the same files without", "prints the new page instead of",
      "prints other files rather than", "prints a list unlike", "prints the files outside", "prints an empty list for", "prints neither", "prints a list that doesn't hold"),
    `${LISTS} prints nothing, \`src/cards.ts\` included`,
    "`grep -c balance src/store.ts src/cards.ts` prints `src/store.ts:0` and `src/cards.ts:0`",
    `${LISTS}, run over \`src/store.ts\` and \`src/cards.ts\`, prints nothing`,
  ]);
});

test("a path is printed only behind a verb of printing that is the command's own, in the command's own sentence", () => {
  cleanEach([
    ...claims("exits 0 for", "is run by", "is green over", "exits 0 and the names in", "exits 0 and the page shows", "exits 0. The page, too, shows", "prints six files. The page reads", "exits 0; it shows", "on the tree exits 0 and the page shows", "exits 0, the names stand in", "stays as it is: see"),
    `${LISTS}, run over \`src/cards.ts\`, prints \`src/store.ts\``,
    `${LISTS} runs \`npm run cards, prints\` for \`src/cards.ts\``,
    `${LISTS} shows that \`src/cards.ts\` no longer holds it`,
    `${LISTS} prints \`src/store.ts\`, and \`src/cards.ts\` is clean`,
  ]);
  findsEach([
    ...claims("prints", "must print", "exits 0 and prints", "in the item's tree prints", ", run on the tree, lists", "is", "prints two files. They are", "runs, and the files of its list are", "prints these six files and no other:", "prints these six files and no other (",
      "prints nothing but", "shows no files other than", "lists no file except", "prints one file, nothing else:"),
    ...["shows", "names", "finds", "returns", "gives", "reports", "outputs", "yields"].map((verb) => `${LISTS} ${verb} \`src/cards.ts\``),
    `${LISTS}: \`src/cards.ts\``,
    `${LISTS}, run over \`src/store.ts\`, prints \`src/cards.ts\``,
    `\`git grep -l card\` and ${LISTS} both print \`src/cards.ts\``,
  ]);
});

test("a path behind the end of the list, or the test that proves it, is no printed file", () => {
  const behind = (...rest) => rest.map((text) => `${LISTS} prints the files that hold it. They are \`src/store.ts\`${text}`);
  cleanEach(behind(
    " (`test/cards.test.ts` :: holds the list)", " and no other (e.g. `src/cards.ts`)",
    ...["such as", "for example", "for instance,", "like", "unlike", "instead of", "rather than"].map((words) => `, ${words} \`src/cards.ts\``),
    ...["not", "not in", "no longer", "never", "without", "except", "but not", "no"].map((word) => ` alone, ${word} \`src/cards.ts\``), " and no other (`test/cards.test.ts` pins it)",
    ". `src/cards.ts` holds the new one", ". The page `CardPage` reads `src/cards.ts`", "; the page reads `src/cards.ts`", " and `npm run lint` is green on `src/cards.ts`",
    " and `prettier --check` is green on `src/cards.ts`",
  ));
  findsEach(behind(", `src/cards.ts`", "; `src/cards.ts`", " (the store) and `src/cards.ts`", "; and `src/cards.ts`", ", as `the store` says, and `src/cards.ts`"));
});

test("a path the sentence goes on with after the list, to say something of it, is no printed file", () => {
  const after = (...rest) => rest.map((text) => `${LISTS} prints only \`src/store.ts\`${text}`);
  cleanEach(after(
    ", so `src/cards.ts` takes the balance from there", " while `src/cards.ts` takes the balance from there", ". Then `src/cards.ts` shows the balance",
    // The words between are a list's own: what stands behind the path says that it is none.
    ", and `src/cards.ts` takes the balance from there", ", and then `src/cards.ts` changes", ", or `src/cards.ts` when the page holds it", " and the file `src/cards.ts` imports", ", `src/cards.ts` imports it",
    "; (2) `src/cards.ts` imports it", ", as before, and `src/cards.ts` imports it", " and `src/cards.ts`'s test", ", and `src/cards.ts`: it takes the balance from there", ", and `src/cards.ts` no longer",
    ", and `src/cards.ts`, once changed, shows the balance", ", and `src/cards.ts` (the page) imports it", ", and `src/cards.ts` alone imports it",
    ", and `src/cards.ts` and `test/cards.test.ts` import it", ", and `src/cards.ts` and the page import it", ", and `src/cards.ts` and `CardPage` import it",
  ));
  cleanEach([
    ...after(" (`src/cards.ts` imports it)", " (which `src/cards.ts` imports) and no other", ", as `src/cards.ts` expects, and no other",
      " (read by `src/cards.ts`) and `test/store.test.ts`", ", as `src/cards.ts` expects, and `test/store.test.ts`", ", and `npm run cards` prints `src/cards.ts`"),
    // The next command has a subject of its own.
    ...[", and `npm run cards` then prints", ", then `npm run cards` must print", " while `npm run cards` must print", ", `npm run cards` must print"].map((next) => `${LISTS} exits 0${next} \`src/cards.ts\``),
  ]);
  findsEach(after(
    ", `src/cards.ts` and no other", " and `src/cards.ts`, so the balance has two homes", " and `src/cards.ts`. The page reads both", " and `src/cards.ts`; the page reads both", " and `src/cards.ts` and exits 0", " and `src/cards.ts` alone.", " and `src/cards.ts` only",
    " and `src/cards.ts`, nothing else", " and `src/cards.ts` and nothing else", " and `src/cards.ts`, but no other",
    ", its test `test/store.test.ts` and `src/cards.ts`", " or `src/cards.ts`", " and the page `src/cards.ts`", " (read by `test/store.test.ts`) and `src/cards.ts`", ", then `src/cards.ts` (the page)", ", `src/cards.ts` and `test/store.test.ts`", ", `src/cards.ts`, so `test/store.test.ts` reads both",
  ));
});

test("the first path of a list is the command's only where the words before it, and those behind it, leave no other reading", () => {
  cleanEach([
    ...claims("prints one file, so", "prints the two files that import", "prints the callers of", "prints the same names as", "prints one file that two pages import:", "prints one file, which two pages import. They are", "prints one file, read by:", "exits 0, and the one caller is", "is red when it prints", "is red if it prints", "exits 0 unless it lists",
      "used to print", "on the base prints"),
    ...["takes the balance from the store", "and `test/cards.test.ts` import it"].map((rest) => `${LISTS} exits 0: \`src/cards.ts\` ${rest}`),
    ...["one file, and `src/cards.ts` imports it", "one file, and `src/cards.ts`, once changed, imports it", "the file `src/cards.ts` imports", "`src/cards.ts` before the change and nothing after it", "`src/cards.ts` on the base and no file here"].map((rest) => `${LISTS} prints ${rest}`),
    `${LISTS} finds \`src/cards.ts\` clean`, `${LISTS} shows \`src/cards.ts\` and \`src/store.ts\` unchanged`,
    `The balance stands once (${LISTS}, \`src/cards.ts\`)`,
  ]);
  findsEach([
    ...claims("prints the two files that hold it, `src/store.ts` and", "prints exactly one path,", "prints only the page", "prints (1) `src/store.ts`, (2)", "finds it in", "exits 0 and its output is",
      "prints both `src/store.ts` and", "prints two files. These are `src/store.ts` and", "prints these two names:", "prints one test and one page:"),
    ...[", and `src/store.ts` imports it", ", which holds the balance", " once the item has landed", " and the page shows 25", " (the page) alone", " (the page), which holds the balance", ": the page holds it"].map((rest) => `${LISTS} prints \`src/cards.ts\`${rest}`),
    `${LISTS} prints two files (\`src/store.ts\` and \`src/cards.ts\`) and exits 0`, `${LISTS} prints only \`src/cards.ts\`, which holds the balance`,
    "`git grep -c balance` shows 3 for `src/cards.ts`", "`git grep -c balance` prints `src/store.ts:0`, `src/cards.ts:2`",
  ]);
});

// What a planner writes of a list and of a file of show-balance, src/cards.ts or its test, that is true on the tree that ships too.
const COUNTS = "`git grep -c 'formatMoney' -- src`";

test("a verb of printing with a subject of its own says nothing of what the command prints", () => {
  cleanEach([
    ...claims("exits 0, and the overview in `docs/README.md` must name", "exits 0, and the page now lists", "prints one file, which names", "exits 0, and the overview (docs) lists", "exits 0, and the docs page then lists",
      "exits 0 and the message of a failed run names", "prints `src/store.ts`; the page in"),
    `${LISTS} prints one file, which names \`src/cards.ts\` in its header`,
    `${LISTS} exits 0 and names every file that reads a balance; the card page (\`src/cards.ts\`) is not one of them yet`,
    `${LISTS} exits 0, and \`node scripts/pages.mjs\` lists \`src/cards.ts\``, `${LISTS} exits 0; \`test/cards.test.ts\` reads that list and prints \`src/cards.ts\` when a page is missing`,
    `The new check reads what ${LISTS} prints and reports \`src/cards.ts\` as a page without a store`, `The report names each file ${LISTS} finds, and its example names \`src/cards.ts\``,
    `The test in \`test/cards.test.ts\` runs ${LISTS} and expects \`src/store.ts\``, `Every file ${LISTS} prints is covered by \`test/cards.test.ts\``, `Each path that ${LISTS} prints has a test, and \`test/cards.test.ts\` covers the card page`,
    `The list of ${LISTS} is what the page prints: \`src/cards.ts\` shows it in a table`, `A page that is not in the output of ${LISTS}, such as \`src/cards.ts\`, shows no balance`,
    `${LISTS} prints two files, and \`npm run cards\`: \`src/cards.ts\``,
  ]);
});

test("a condition, a denial, another tree or a hope in front of the command claims no printed file", () => {
  cleanEach([
    ...["`npm run check` exits 1 when", "`npm run check` is green when the page is gone, and", "The check stops with exit 1 if", "No line of", "On the base", "In the released package", "On main", "With the store emptied,", "Until the page has moved,",
      "While the page holds its own total,", "If the store is taken out again,", "It is an error that", "The planner checked that", "Neither `npm run cards` nor", "Without the store the page is red, and", "The check fails with the page put back, and",
      "No second home:", "The page is gone, or", "The base holds two homes;",
      // A clause of its own stands in front, and it is one of another state, or none.
      "The following is never true:", "A page with its own total:", "Without the store the page is blank, and", "After `page-item`,", "The page is checked when it opens, e.g.", "The page stands where the store was, and", "The overview shows that the page changed, and",
      "The page shows which card is open, and", "The page shows whether a card is open, and", "The old line is back, and", "The page shows a total and breaks, and", "The page is broken, and"].map((front) => `${front} ${LISTS} prints \`src/cards.ts\``),
    `On the base ${LISTS} prints \`src/cards.ts\`; here it prints \`src/store.ts\``, `Before this item ${LISTS} printed \`src/cards.ts\`; now it prints \`src/store.ts\` alone`,
    `The check stops with exit 1 if ${LISTS} prints \`src/cards.ts\` or \`src/store.ts\``, `\`test/cards.test.ts\` fails when ${LISTS} prints a file the store does not know`,
    ...claims("may still print", "can print", ", run on the base, prints", "in the old tree prints", "prints at most two files, and neither is", "finds nothing outside the store: not in", "lists the store and its helper, never"),
  ]);
});

test("a time, an exception or the later item's own name behind a path takes the claim back", () => {
  const holds = ["if the store is empty", "unless the page has moved", "when the page is old", "whenever the page is old", "while the page is old", "until the page has moved", "till the page has moved", "once the page has moved", "before the move", "after the move",
    "and loses it later", "of the next page", "as yet", "today", "and then the total", "for now", "so far", "of the base", "as it ships", "in the tree to be shipped", "in the final tree", "and exits 1", "and fails", "in red", ", e.g. the page until it has moved",
    "and no total", "and not the total", "and never the total", "and nothing of the total", "and none of the total", "in neither form", "without a total", "except on one line", "but one line", "instead of the total", "and isn't read", "for the page item", "for the last items", "in this commit"];
  cleanEach(holds.map((rest) => `${LISTS} prints \`src/cards.ts\`, which holds the balance ${rest}`));
  cleanEach([". Once", ". After", ". Until", ". When", ". Later", ". From", ". On", ". In", ". At", ". It", ". This", ". That"].map((opens) => `${LISTS} prints \`src/cards.ts\`${opens} the page has moved, nothing`));
  cleanEach([
    ...[", until show-balance takes the balance out of it", " and, once show-balance has landed, nothing", ", until the page has moved", " and, once the page has moved, nothing", " as long as the page keeps its own total", " for now; the item behind this one moves it",
      " on this commit, and nothing once the page reads the store", ". Once the page reads the store, it prints nothing", ". It prints nothing once the page reads the store", " and `src/store.ts` here, and only `src/store.ts` in the tree that ships",
      " today and `src/store.ts` after the move", " unless the page has moved to the store", " and no other in the commit of this item", " and no other, until the page has moved", ", which holds the balance until the page has moved", ", and nothing after the move",
      " and no other, but not on the tree that ships", "; show-balance empties that list", ", which `show-balance` takes the balance out of", ". The item show-balance takes it out", " (until the page has moved)", ", so the page holds it for now",
      ", and, in the tree behind it, the store", " and, for one more page, the store", " and no other below the page",
    ].map((rest) => `${LISTS} prints \`src/cards.ts\`${rest}`),
    `${LISTS} prints \`src/store.ts\`, \`src/cards.ts\` and no other until the page has moved`,
  ]);
});

test("what stands beside a list of other files names no printed file", () => {
  cleanEach([
    ...[" and no other file: `src/cards.ts` asks the store for the balance", ". The next item adds the balance to `src/cards.ts`", "; the page in `src/cards.ts` keeps its text", ", and the type in `src/cards.ts` names it"].map((rest) => `${LISTS} prints \`src/store.ts\`${rest}`),
    `${LISTS} prints no page: \`src/cards.ts\` gets the balance through the store`, `${LISTS} prints the files of the store. \`src/cards.ts\` and its test stay as they are`,
    `The balance is read in one place (${LISTS} prints \`src/store.ts\`), and \`src/cards.ts\` imports it from there`,
    `${COUNTS} prints one line for each page that shows money, so \`src/cards.ts\` needs no second formatter`, `${COUNTS} prints a count of 2 or more, and \`src/cards.ts\` is where the second one goes`,
  ]);
});

test("the command is the subject behind a plain clause, a colon, a bracket or the place it runs in, and what ends its list may go on", () => {
  findsEach([
    ...["The balance is read in one file:", "The page shows 25, and", "`npm run check` exits 0 and", "`npm test` is green;", "The command", "Running", "In this tree", "After `npm run build`,", "The page shows 25 when a card is saved.", "**One home.**", "SC-2:",
      "A card shows 25, and", "An empty card shows 0, and", "Each card has a total, and", "Every card stays open, and", "One line stands in the store;", "Two pages are open, and", "Both pages have a total, and", "All pages import the store, and",
      "Only the page formats money:", "Exactly one file holds it:", "The page reads the store, and", "The page lists two cards, and",
      "The page has no total of its own, and", "The page has no total of its own;"].map((front) => `${front} ${LISTS} prints \`src/cards.ts\``),
  ]);
  findsEach([
    `The balance is read in one file (${LISTS} prints \`src/cards.ts\`)`,
    ...[", `src/store.ts` and no other, and the page shows 25", " alone, and the page shows 25", " and no test", " and no file under `test`", ". The page shows 25 when a card is saved", ". It holds the balance", " once this item lands", " only, and the page shows 25", " and no other (the page holds it)"].map((rest) => `${LISTS} prints \`src/cards.ts\`${rest}`),
    ...claims("should now print", "exits 0, prints", "will both exit 0 and print", "over `src` prints", "runs and lists", ", run over `src` and `test`, prints", "exits 0 and then prints", "also prints", "only prints", "still prints"),
    "`git grep -l 'show-balance' -- src` prints `src/cards.ts`",
  ]);
});

test("a list is read behind whatever span it follows, each file once, with its count or the dot of the folder it was asked in", () => {
  findsEach([
    `\`balance\` stands in one file, by ${LISTS}: \`src/cards.ts\`, and \`src/cards.ts\` alone`,
    `${LISTS} prints nothing, and \`git grep -l card -- src\` prints \`src/cards.ts\``,
    `${LISTS}, run after \`npm run build\`, prints \`src/cards.ts\``,
    "`git grep -c balance` prints `src/cards.ts:3` and `test/cards.test.ts:0`", "`git grep -c balance` prints `src/cards.ts:10`",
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
