const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const { INTENT_TREE, git, repo, run, worktree, write } = require("./review-fixture.cjs");
const { itemOf, recordedRounds, refuseWarmItem } = require("./run-review-warm.cjs");
const { noteDispatched } = require("./run-review-quality.cjs");
const quality = require("./run-review-quality-fixture.cjs");
const { deltas, lensFile } = require("./run-review-items-fixture.cjs");
const { owner } = require("./run-mutate-journal.cjs");
const { CAUGHT_ONE, STRONG_TWO, mutantRepo, withMutants } = require("./run-review-mutants-fixture.cjs");
const { stateDir } = require("./run-state-dir.cjs");
const { writeFile } = require("./test-write.cjs");

// Every review is a fresh dispatch, a delta review too: a resumed reviewer carries every round's
// context into the next one, and a fresh one reads the fix and nothing else. A delta dispatch
// names the previous review file and the range from the commit that review recorded to HEAD,
// which is the fix. Recording a review still names the agent id of the reviewer that wrote it,
// and the record keeps it beside the tree and the commit. The intent review never names an
// item's reviewer. The record holds the rule: an id a recorded round of the intent carries, of any
// item, lens or the intent review, is refused, and only that round recorded again keeps it.

const ITEM_REVIEW = ".specs-inferno/intents/alpha/reviews/a-one.yaml";
const INTENT_REVIEW = ".specs-inferno/intents/alpha/review.yaml";
const SPEC = ".specs-inferno/intents/alpha/work-items/a-one.md";
const CODEX = ".specs-inferno/config.codex.yaml";

const itemReview = (fixture, args = []) => run(fixture, ["review", "--item", "a-one", "--tree", fixture.root, ...args]);
const shown = (result) => result.out + result.err;

const FIX = `item: a-one
verdict: fix
files: [src/a.ts]
findings:
  - criterion: AC1 the value reads two
    file: src/a.ts
    line: 1
    evidence: read src/a.ts, it exports 1
    fix: export 2
    severity: major
`;
const CLEAN = "item: a-one\nverdict: clean\nfiles: [src/a.ts]\n";

/** An item whose first review said fix, recorded by `reviewer`, and whose fix is committed. */
function fixedAfter(fixture, reviewer) {
  assert.equal(itemReview(fixture).code, 3);
  write(fixture.root, ITEM_REVIEW, FIX);
  const recorded = itemReview(fixture, ["--reviewer", reviewer]);
  assert.equal(recorded.code, 2, shown(recorded));
  write(fixture.root, "src/a.ts", "export const a = 2;\n");
  git(fixture.root, ["commit", "-qam", "the fix"]);
}

/** `result` refuses the record as a warm reviewer's with every line of `said` in it, and the tree `at` records nothing. */
function warm(at, result, ...said) {
  assert.equal(result.code, 2, shown(result));
  assert.match(result.err, /ERROR \[WARM_REVIEWER\]/);
  for (const line of said) assert.ok(result.err.includes(line), `${line}\nis not in\n${result.err}`);
  assert.notEqual(git(at, ["status", "--porcelain", "--", ".specs-inferno/intents/alpha"]), "", "the file waits unrecorded");
  assert.equal(git(at, ["status", "--porcelain", "--", ".specs-inferno/state.yaml"]), "");
}

test("an item's first review dispatches a cold reviewer, and its record call names the reviewer's id", () => {
  const fixture = repo();
  const first = itemReview(fixture);
  assert.equal(first.code, 3, shown(first));
  assert.match(first.out, /^dispatch specsmd-inferno-reviewer model model-review item a-one$/m);
  assert.doesNotMatch(first.out, /^resume /m);
  assert.match(first.out, new RegExp(`^then run\\.cjs review --item a-one --reviewer <agent-id> --detach --tree ${fixture.root} records it as its own process, ` +
    `also while another item's record runs, and node \\S+/run\\.cjs review --item a-one --wait --tree ${fixture.root} blocks on it$`, "m"));
});

test("the record writes the reviewer's id beside the tree and the commit", () => {
  const fixture = repo();
  write(fixture.root, ITEM_REVIEW, CLEAN);
  const recorded = itemReview(fixture, ["--reviewer", "rev-a1"]);
  assert.equal(recorded.code, 0, shown(recorded));
  const file = fs.readFileSync(path.join(fixture.root, ITEM_REVIEW), "utf8");
  assert.match(file, /^tree: [0-9a-f]{64}\ncommit: [0-9a-f]{40}\nreviewer: rev-a1\n$/m);
});

test("a record without the reviewer's id, or with the placeholder, refuses and prints the call with the flag", () => {
  const fixture = repo();
  write(fixture.root, ITEM_REVIEW, FIX);
  for (const args of [[], ["--reviewer", "<agent-id>"]]) {
    const refused = itemReview(fixture, args);
    assert.equal(refused.code, 2, shown(refused));
    assert.match(refused.err, /ERROR \[NO_REVIEWER\]/);
    assert.match(refused.err, new RegExp(`run\\.cjs review --item a-one --reviewer <agent-id> --tree ${fixture.root}`));
    assert.match(refused.err, /the id the host returned when it spawned the reviewer/);
  }
  assert.doesNotMatch(fs.readFileSync(path.join(fixture.root, ".specs-inferno/state.yaml"), "utf8"), /review:/);
  assert.notEqual(git(fixture.root, ["status", "--porcelain", "--", ITEM_REVIEW]), "");
});

/** The commit a recorded review read, as its file holds it. */
const readAt = (tree, rel) => /^commit: ([0-9a-f]{40})$/m.exec(fs.readFileSync(path.join(tree, rel), "utf8"))[1];
const short = (tree, ref) => git(tree, ["rev-parse", "--short", ref]);

test("a review owed after a recorded one is a fresh dispatch that names the previous review and the fix's range", () => {
  const fixture = repo();
  fixedAfter(fixture, "rev-a1");
  const delta = itemReview(fixture);
  assert.equal(delta.code, 3, shown(delta));
  assert.doesNotMatch(delta.out, /^resume |rev-a1|if it does not answer/m);
  const lines = delta.out.split("\n");
  const at = lines.indexOf("dispatch specsmd-inferno-reviewer model model-review item a-one");
  assert.ok(at > 0, delta.out);
  assert.equal(lines[at + 1], `  previous ${ITEM_REVIEW}`);
  const range = `${short(fixture.root, readAt(fixture.root, ITEM_REVIEW))}..${short(fixture.root, "HEAD")}`;
  assert.equal(lines[at + 2], `  range ${range} paths src/a.ts`);
  assert.match(lines[at + 3], /^ {2}before you run a test: node \S+ review --item a-one --green --tree /);
  assert.equal(lines[at + 4], "  spec .specs-inferno/intents/alpha/work-items/a-one.md");
  assert.equal(lines[at + 5], "  brief .specs-inferno/intents/alpha/brief.md");
  assert.equal(lines[at + 6], "  describe a-one - reviewer");
  assert.match(lines[at + 7], /^ {2}copy \S+-review-a-one-contract: /);
  assert.equal(lines[at + 8], `  write ${path.join(fixture.root, ITEM_REVIEW)}`);
  assert.equal(lines[at + 9], `  read ${range}: write read: ${range} into the file, also when the earlier verdict still holds`);
  assert.match(lines[at + 10], /^record only once node \S+run\.cjs integrate --wait --tree \S+ exits other than 4: /);
  assert.match(lines[at + 11], /^then run\.cjs review --item a-one --reviewer <agent-id> --detach --tree /);
  const payload = JSON.parse(run(fixture, ["review", "--item", "a-one", "--tree", fixture.root, "--json"]).out);
  assert.equal(payload.previous, ITEM_REVIEW);
  assert.equal(payload.range, range);
  write(fixture.root, ITEM_REVIEW, CLEAN);
  const first = git(fixture.root, ["log", "-1", "--format=%h", "--", ITEM_REVIEW]);
  warm(fixture.root, itemReview(fixture, ["--reviewer", "rev-a1"]), `${ITEM_REVIEW} under rev-a1, whose id record ${first} of ${ITEM_REVIEW} carries`,
    `Discard the unrecorded ${ITEM_REVIEW}, then run run.cjs review --item a-one --tree ${fixture.root} for a fresh dispatch.`);
  const clean = itemReview(fixture, ["--reviewer", "rev-a2"]);
  assert.equal(clean.code, 0, shown(clean));
  assert.match(fs.readFileSync(path.join(fixture.root, ITEM_REVIEW), "utf8"), /^reviewer: rev-a2$/m);
});

test("an item's first review names no previous review", () => {
  const fixture = repo();
  const first = itemReview(fixture);
  assert.equal(first.code, 3, shown(first));
  assert.doesNotMatch(first.out, /^ {2}previous /m);
});

test("on Codex the record takes the task path spawn_agent returns, and the delta is a fresh spawn of the Codex reviewer", () => {
  const fixture = repo({ files: { [CODEX]: "verification:\n  integrate:\n    - echo codex\ndelivery:\n  base_branch: main\n" } });
  fixedAfter(fixture, "/root/review_a_one");
  const delta = itemReview(fixture, ["--config", CODEX]);
  assert.equal(delta.code, 3, shown(delta));
  assert.match(delta.out, /^dispatch specsmd_inferno_reviewer item a-one\n {2}previous \.specs-inferno\/intents\/alpha\/reviews\/a-one\.yaml$/m);
  assert.doesNotMatch(delta.out, /followup_task|review_a_one|^resume /m);
});

/** An intent worktree with its work committed, an empty scan collected and an item review by `itemReviewer`. */
function intentStarted(itemReviewer) {
  const fixture = repo();
  const tree = worktree(fixture, INTENT_TREE);
  write(tree, "src/a.ts", "export const a = 3;\n");
  write(tree, ".specs-inferno/intents/alpha/scan.yaml", "lines: []\n");
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "the work"]);
  write(tree, ITEM_REVIEW, CLEAN);
  const item = run(fixture, ["review", "--item", "a-one", "--tree", tree, "--reviewer", itemReviewer]);
  assert.equal(item.code, 0, shown(item));
  return { fixture, tree };
}

test("the intent's first review dispatches cold, names no previous review and never an item's reviewer", () => {
  const { fixture, tree } = intentStarted("rev-item");
  const first = run(fixture, ["review", "--tree", tree]);
  assert.equal(first.code, 3, shown(first));
  assert.match(first.out, /^dispatch specsmd-inferno-reviewer model model-review intent alpha$/m);
  assert.doesNotMatch(first.out, /^resume |rev-item|^ {2}previous /m);
  assert.match(first.out, new RegExp(`^then run\\.cjs review --reviewer <agent-id> --detach --tree ${tree} records it as its own process, ` +
    `and node \\S+/run\\.cjs review --wait --tree ${tree} blocks on it$`, "m"));
});

test("the intent review's record refuses without the reviewer's id, writes it, and the next intent review is a fresh dispatch of the delta", () => {
  const { fixture, tree } = intentStarted("rev-item");
  assert.equal(run(fixture, ["review", "--tree", tree]).code, 3);
  write(tree, INTENT_REVIEW, "verdict: clean\n");
  const refused = run(fixture, ["review", "--tree", tree]);
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, new RegExp(`ERROR \\[NO_REVIEWER\\].*run\\.cjs review --reviewer <agent-id> --tree ${tree}`));
  const recorded = run(fixture, ["review", "--tree", tree, "--reviewer", "rev-int"]);
  assert.equal(recorded.code, 0, shown(recorded));
  assert.match(fs.readFileSync(path.join(tree, INTENT_REVIEW), "utf8"), /^commit: [0-9a-f]{40}\nreviewer: rev-int$/m);
  write(tree, "src/a.ts", "export const a = 4;\n");
  git(tree, ["commit", "-qam", "a later fix"]);
  const delta = run(fixture, ["review", "--tree", tree]);
  assert.equal(delta.code, 3, shown(delta));
  assert.doesNotMatch(delta.out, /^resume |rev-int|rev-item|if it does not answer/m);
  const lines = delta.out.split("\n");
  const at = lines.indexOf("dispatch specsmd-inferno-reviewer model model-review intent alpha");
  assert.ok(at > 0, delta.out);
  assert.equal(lines[at + 1], `  previous ${INTENT_REVIEW}`);
  assert.equal(lines[at + 2], `  range ${short(tree, readAt(tree, INTENT_REVIEW))}..${short(tree, "HEAD")}`);
});

test("the intent review refuses an item's reviewer and an earlier intent round's, and takes a new one", () => {
  const { fixture, tree } = intentStarted("rev-item");
  const intent = (id) => run(fixture, ["review", "--tree", tree, "--reviewer", id]);
  assert.equal(run(fixture, ["review", "--tree", tree]).code, 3);
  write(tree, INTENT_REVIEW, "verdict: clean\n");
  warm(tree, intent("rev-item"), `${INTENT_REVIEW} under rev-item, whose id record `, ` of ${ITEM_REVIEW} carries`,
    `Discard the unrecorded ${INTENT_REVIEW}, then run run.cjs review --tree ${tree} for a fresh dispatch.`);
  assert.equal(intent("rev-int").code, 0);
  write(tree, "src/a.ts", "export const a = 4;\n");
  git(tree, ["commit", "-qam", "a later fix"]);
  assert.equal(run(fixture, ["review", "--tree", tree]).code, 3);
  write(tree, INTENT_REVIEW, "# read again\nverdict: clean\n");
  warm(tree, intent("rev-int"), ` of ${INTENT_REVIEW} carries`);
  assert.equal(intent("rev-int-2").code, 0);
  // Sent back with no dispatch since, the file is that round's own.
  write(tree, INTENT_REVIEW, `# mended\n${fs.readFileSync(path.join(tree, INTENT_REVIEW), "utf8")}`);
  warm(tree, intent("rev-int"), ` of ${INTENT_REVIEW} carries`);
  assert.equal(intent("rev-int-2").code, 0);
});

test("a second item is refused under the first item's reviewer", () => {
  const { fixture, tree } = intentStarted("rev-item");
  const file = ITEM_REVIEW.replace("a-one", "a-two");
  write(tree, file, "item: a-two\nverdict: clean\nfiles: [docs/b.md]\n");
  const record = (id) => run(fixture, ["review", "--item", "a-two", "--tree", tree, "--reviewer", id]);
  warm(tree, record("rev-item"), `${file} under rev-item, whose id record `, ` of ${ITEM_REVIEW} carries`);
  assert.equal(record("rev-two").code, 0);
});

const TWO_REVIEW = ITEM_REVIEW.replace("a-one", "a-two");
const TWO_CLEAN = CLEAN.replace("a-one", "a-two").replace("src/a.ts", "docs/b.md");
const recordItem = (at, item, id) => run(at.fixture, ["review", "--item", item, "--tree", at.tree, "--reviewer", id]);

/** Both items corrected and committed, over a-one's review by `rev-other` and a-two's by `rev-before`; `read` is the range a reader of that commit names. */
function bothCorrected() {
  const at = intentStarted("rev-other");
  write(at.tree, TWO_REVIEW, TWO_CLEAN);
  assert.equal(recordItem(at, "a-two", "rev-before").code, 0);
  write(at.tree, "src/a.ts", "export const a = 5;\n");
  write(at.tree, "docs/b.md", "b, once more\n");
  git(at.tree, ["commit", "-qam", "both corrected"]);
  return { ...at, read: `read: ${git(at.tree, ["rev-parse", "HEAD~1"])}..${git(at.tree, ["rev-parse", "HEAD"])}\n` };
}

test("the first reviews of two items are never one reader's, also when both were printed before either was recorded", () => {
  const fixture = repo();
  for (const item of ["a-one", "a-two"]) assert.equal(run(fixture, ["review", "--item", item, "--tree", fixture.root]).code, 3);
  write(fixture.root, ITEM_REVIEW, CLEAN);
  write(fixture.root, TWO_REVIEW, TWO_CLEAN);
  const at = { fixture, tree: fixture.root };
  assert.equal(recordItem(at, "a-one", "rev-both").code, 0);
  warm(fixture.root, recordItem(at, "a-two", "rev-both"), `${TWO_REVIEW} under rev-both, whose id record `, ` of ${ITEM_REVIEW} carries`);
  assert.equal(recordItem(at, "a-two", "rev-two").code, 0);
});

test("a reader of an item's first review signs no delta of another either, whichever of the two is recorded first", () => {
  for (const [first, second] of [[TWO_REVIEW, ITEM_REVIEW], [ITEM_REVIEW, TWO_REVIEW]]) {
    const at = intentStarted("rev-other");
    const { tree } = at;
    write(tree, "src/a.ts", "export const a = 5;\n");
    git(tree, ["commit", "-qam", "a-one corrected"]);
    // a-one owes a delta and a-two its first review, both read at one commit by one reader.
    const read = `read: ${git(tree, ["rev-parse", "HEAD~1"])}..${git(tree, ["rev-parse", "HEAD"])}\n`;
    write(tree, ITEM_REVIEW, `# read again\n${CLEAN}${read}`);
    write(tree, TWO_REVIEW, `${TWO_CLEAN}${read}`);
    assert.equal(recordItem(at, itemOf("alpha", first), "rev-both").code, 0);
    warm(tree, recordItem(at, itemOf("alpha", second), "rev-both"), `${second} under rev-both, whose id record `, ` of ${first} carries`);
    assert.equal(recordItem(at, itemOf("alpha", second), "rev-second").code, 0);
  }
});

test("an item one lens never read gets a reader of its own for that lens, and the reader of its delta signs the other", () => {
  const h = deltas({ reviewed: ["a-one", "a-two"] });
  const never = lensFile("a-two", "quality");
  git(h.tree, ["rm", "-q", never]);
  git(h.tree, ["commit", "-qm", "as the released flow recorded it"]);
  for (const id of ["a-one", "a-two"]) assert.equal(h.call("--item", id).code, 3);
  for (const id of ["a-one", "a-two"]) h.wrote(id, "# read again\n");
  assert.equal(h.record("a-one", "both").code, 0);
  warm(h.tree, h.record("a-two", "both"), `refusing to record ${never} under revq-both, whose id record `);
  assert.equal(h.call("--item", "a-two", "--reviewer", "rev-both", "--quality-reviewer", "revq-own").code, 0);
});

test("a record beside another that signs under the same id waits until that one ended, and is then held to the rule", async (t) => {
  const fixture = mutantRepo();
  const { root } = fixture;
  const at = { fixture, tree: root };
  const [holding, release] = ["holding", "release"].map((name) => path.join(path.dirname(root), name));
  // The test of its first mutant holds on that mutant, so the first record is under way for as long as this test wants it.
  const hold = `git diff --quiet HEAD -- src || { touch ${holding}; until [ -f ${release} ] || [ ! -d ${path.dirname(root)} ]; do sleep 0.05; done; }; `;
  write(root, ITEM_REVIEW, withMutants(CAUGHT_ONE.replace(/test: (.*)\n/, (line, command) => `test: "${hold}${command}"\n`), STRONG_TWO));
  write(root, TWO_REVIEW, TWO_CLEAN);
  const begin = (item, id) => {
    const child = spawn(process.execPath, [path.join(__dirname, "run.cjs"), "review", "--item", item, "--tree", root, "--reviewer", id],
      { cwd: root, stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, CLAUDE_BUILD_WRAPPED: "1", XDG_CACHE_HOME: fixture.cache } });
    t.after(() => { writeFile(release, ""); child.kill("SIGKILL"); });
    const said = { code: null, out: "", err: "" };
    child.stderr.setEncoding("utf8").on("data", (text) => { said.err += text; });
    return { said, done: new Promise((resolve) => child.on("close", (code) => { said.code = code; resolve(said); })) };
  };
  const first = begin("a-one", "rev-both");
  for (let i = 0; i < 400 && !fs.existsSync(holding); i += 1) await new Promise((resolve) => setTimeout(resolve, 25));
  assert.ok(fs.existsSync(holding), first.said.err);
  const second = begin("a-two", "rev-both");
  await Promise.race([second.done, new Promise((resolve) => setTimeout(resolve, 3000))]);
  assert.equal(second.said.code, null, `it waits: ${second.said.err}`);
  writeFile(release, "");
  assert.equal((await first.done).code, 0, first.said.err);
  warm(root, await second.done, `${TWO_REVIEW} under rev-both, whose id record `, ` of ${ITEM_REVIEW} carries`);
  assert.equal(recordItem(at, "a-two", "rev-two").code, 0, "a record that ended keeps nobody waiting");
});

test("a record under another id waits for none, and neither does one of the same item", () => {
  const fixture = repo();
  const { root } = fixture;
  process.env.XDG_CACHE_HOME = fixture.cache;
  const file = path.join(stateDir(root), "review-signing.json");
  // This test's own process stands for a record that never ends.
  write(path.dirname(file), path.basename(file), JSON.stringify([{ ...owner(), item: "a-one", ids: ["rev-one"] }]));
  write(root, ITEM_REVIEW, CLEAN);
  write(root, TWO_REVIEW, TWO_CLEAN);
  const at = { fixture, tree: root };
  assert.equal(recordItem(at, "a-two", "rev-two").code, 0);
  assert.equal(recordItem(at, "a-one", "rev-one").code, 0);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")).map(({ pid, item }) => [pid === process.pid, item]).at(0), [true, "a-one"], "it stands while it lives");
});

test("a record that finds no state folder, as one outside every host session does, makes it", () => {
  const { root, cache } = repo();
  process.env.XDG_CACHE_HOME = cache;
  write(root, ITEM_REVIEW, CLEAN);
  assert.ok(!fs.existsSync(stateDir(root)));
  const context = { intent: { id: "alpha" }, item: { id: "a-one" }, rel: ITEM_REVIEW, qualityRel: lensFile("a-one", "quality") };
  refuseWarmItem(root, context, [[ITEM_REVIEW, "rev-one"]]);
  const stands = JSON.parse(fs.readFileSync(path.join(stateDir(root), "review-signing.json"), "utf8"));
  assert.deepEqual(stands.map(({ pid, item, ids }) => [pid, item, ids]), [[process.pid, "a-one", ["rev-one"]]]);
});

test("one reviewer sent out over two items at once signs both, and one resumed after its first record signs no more", () => {
  const at = bothCorrected();
  const { tree } = at;
  // Read at one commit by one reader, and recorded one after the other.
  write(tree, ITEM_REVIEW, `# read again\n${CLEAN}${at.read}`);
  write(tree, TWO_REVIEW, `${TWO_CLEAN}${at.read}`);
  for (const item of ["a-one", "a-two"]) {
    const recorded = recordItem(at, item, "rev-both");
    assert.equal(recorded.code, 0, shown(recorded));
  }
  // The same item again, and another one read after a record of its own.
  write(tree, "docs/b.md", "b, a last time\n");
  git(tree, ["commit", "-qam", "b corrected"]);
  const again = run(at.fixture, ["review", "--item", "a-two", "--tree", tree]);
  assert.equal(again.code, 3, shown(again));
  write(tree, TWO_REVIEW, `# read again\n${TWO_CLEAN}read: ${/^ {2}read (\S+): /m.exec(again.out)[1]}\n`);
  warm(tree, recordItem(at, "a-two", "rev-both"), `${TWO_REVIEW} under rev-both, whose id record `);
  warm(tree, recordItem(at, "a-two", "rev-other"), `${TWO_REVIEW} under rev-other, whose id record `, ` of ${ITEM_REVIEW} carries`);
  assert.equal(recordItem(at, "a-two", "rev-last").code, 0);
});

test("a reader resumed after its first record gets no item past the rule with an older read line, once the runner noted a newer print", () => {
  const at = bothCorrected();
  const { tree } = at;
  let base = null;
  const print = () => {
    const printed = run(at.fixture, ["review", "--item", "a-two", "--tree", tree]);
    assert.equal(printed.code, 3, shown(printed));
    base = git(tree, ["rev-parse", /^ {2}read (\w+)\.\./m.exec(printed.out)[1]]);
    return git(tree, ["rev-parse", "HEAD"]);
  };
  const first = print();
  write(tree, ITEM_REVIEW, `# read again\n${CLEAN}${at.read}`);
  assert.equal(recordItem(at, "a-one", "rev-both").code, 0);
  const second = print();
  assert.notEqual(first, second);
  // Both ends were printed, so the read line itself holds.
  write(tree, TWO_REVIEW, `${TWO_CLEAN}read: ${base}..${first}\n`);
  warm(tree, recordItem(at, "a-two", "rev-both"), `${TWO_REVIEW} under rev-both, whose id record `);
  // A range nobody printed is refused as the warm one it is, before its line is held to the print.
  write(tree, TWO_REVIEW, `${TWO_CLEAN}read: ${base}..${base}\n`);
  warm(tree, recordItem(at, "a-two", "rev-both"), `${TWO_REVIEW} under rev-both, whose id record `);
  // The intent's reviewer is nobody's reader of one item, however old the commit it names.
  write(tree, INTENT_REVIEW, "verdict: clean\nreviewer: rev-int\n");
  git(tree, ["add", "-A", "--", INTENT_REVIEW]);
  git(tree, ["commit", "-qm", "an intent review", "--", INTENT_REVIEW]);
  warm(tree, recordItem(at, "a-two", "rev-int"), `${TWO_REVIEW} under rev-int, whose id record `, ` of ${INTENT_REVIEW} carries`);
  const strange = recordItem(at, "a-two", "rev-two");
  assert.match(strange.err, /BAD_REVIEW/);
  write(tree, TWO_REVIEW, `${TWO_CLEAN}read: ${base}..${second}\n`);
  assert.equal(recordItem(at, "a-two", "rev-two").code, 0);
});

test("a rewritten history keeps a warm reader warm, a commit nobody holds tells nothing, and an intent called reviews keeps its own review apart", () => {
  const at = bothCorrected();
  const { tree } = at;
  write(tree, ITEM_REVIEW, `# read again\n${CLEAN}${at.read}`);
  assert.equal(recordItem(at, "a-one", "rev-both").code, 0);
  const after = git(tree, ["rev-parse", "HEAD"]);
  // The record is amended, so the commit this reader read at stands beside it and no longer under it.
  git(tree, ["commit", "-q", "--amend", "-m", "the record, amended"]);
  write(tree, TWO_REVIEW, `${TWO_CLEAN}read: ${after.slice(0, 9)}..${after.slice(0, 9)}\n`);
  warm(tree, recordItem(at, "a-two", "rev-both"), `${TWO_REVIEW} under rev-both, whose id record `);
  write(tree, TWO_REVIEW, `${TWO_CLEAN}read: ${"a".repeat(40)}..${"b".repeat(40)}\n`);
  warm(tree, recordItem(at, "a-two", "rev-both"), `${TWO_REVIEW} under rev-both, whose id record `);
  // A print whose end this clone lost tells nothing either.
  process.env.XDG_CACHE_HOME = at.fixture.cache;
  noteDispatched(tree, "alpha", "a-two", ["contract"], [["contract", `${"a".repeat(40)}..${"b".repeat(40)}`]]);
  write(tree, TWO_REVIEW, `${TWO_CLEAN}${at.read}`);
  warm(tree, recordItem(at, "a-two", "rev-both"), `${TWO_REVIEW} under rev-both, whose id record `);
  noteDispatched(tree, "alpha", "a-two", ["contract"], [], true);
  assert.equal(recordItem(at, "a-two", "rev-both").code, 0);
  // Its own item again stays refused, whatever commit its file says it was read at.
  write(tree, TWO_REVIEW, `# read again\n${TWO_CLEAN}${at.read}`);
  noteDispatched(tree, "alpha", "a-two", ["contract"], [["contract", at.read.slice(6).trim()]]);
  warm(tree, recordItem(at, "a-two", "rev-both"), `${TWO_REVIEW} under rev-both, whose id record `);
  assert.equal(itemOf("reviews", ".specs-inferno/intents/reviews/review.yaml"), null);
  assert.equal(itemOf("reviews", ".specs-inferno/archive/intents/reviews/reviews/quality/a-one.yaml"), "a-one");
  assert.equal(itemOf("alpha", TWO_REVIEW), "a-two");
});

test("neither lens takes the other's earlier reviewer, and one refusal names both files", () => {
  const h = quality.host();
  const as = (contract, second) => h.at(["review", "--item", "a-one", "--reviewer", contract, "--quality-reviewer", second]);
  assert.equal(h.review().code, 3);
  write(h.tree, quality.REVIEW, quality.contractFix("major"));
  write(h.tree, quality.QUALITY, quality.QCLEAN);
  assert.equal(as("rev-c", "rev-q").code, 2);
  write(h.tree, "src/a.ts", "export const a = 3;\n");
  git(h.tree, ["commit", "-qam", "the fix"]);
  assert.equal(h.review().code, 3);
  write(h.tree, quality.REVIEW, quality.CLEAN);
  write(h.tree, quality.QUALITY, `# read again\n${quality.QCLEAN}`);
  warm(h.tree, as("rev-c2", "rev-c"), `${quality.QUALITY} under rev-c, whose id record `, ` of ${quality.REVIEW} carries`, `Discard the unrecorded ${quality.QUALITY}, then`);
  warm(h.tree, as("rev-c", "rev-q"), `Discard the unrecorded ${quality.REVIEW} and ${quality.QUALITY}, then`);
  assert.equal(as("rev-c2", "rev-q2").code, 0);
});

test("a recorded contract file edited in place keeps its reviewer beside the quality lens dispatched again, which takes a new one", () => {
  const h = quality.host();
  const as = (contract, second) => h.at(["review", "--item", "a-one", "--reviewer", contract, "--quality-reviewer", second]);
  assert.equal(h.review().code, 3);
  write(h.tree, quality.REVIEW, quality.CLEAN);
  write(h.tree, quality.QUALITY, quality.QCLEAN);
  assert.equal(as("rev-c", "rev-q").code, 0);
  write(h.tree, quality.REVIEW, `# mended\n${fs.readFileSync(path.join(h.tree, quality.REVIEW), "utf8")}`);
  assert.equal(as("rev-c", "rev-q").code, 3, "the quality lens is dispatched again");
  write(h.tree, quality.QUALITY, `# read again\n${quality.QCLEAN}`);
  warm(h.tree, as("rev-c", "rev-q"), `Discard the unrecorded ${quality.QUALITY}, then`);
  assert.equal(as("rev-c", "rev-q2").code, 0);
});

test("a file refused at its record leaves no id, so its reviewer mends it under the same one", () => {
  const fixture = repo();
  assert.equal(itemReview(fixture).code, 3);
  write(fixture.root, ITEM_REVIEW, CLEAN.replace("clean", "done"));
  assert.match(itemReview(fixture, ["--reviewer", "rev-a1"]).err, /BAD_REVIEW/);
  write(fixture.root, ITEM_REVIEW, CLEAN);
  const mended = itemReview(fixture, ["--reviewer", "rev-a1"]);
  assert.equal(mended.code, 0, shown(mended));
});

test("the ids of an intent are those of its review files, live and archived, each with its first record", () => {
  const { root } = repo();
  const commit = (files) => {
    for (const [file, body] of Object.entries(files)) write(root, file, body);
    git(root, ["add", "-A"]);
    git(root, ["commit", "-qm", "a record"]);
    return git(root, ["rev-parse", "--short", "HEAD"]);
  };
  const archived = INTENT_REVIEW.replace("intents", "archive/intents");
  const first = commit({ [ITEM_REVIEW]: "evidence: |\n  reviewer: rev-said\nreviewer: rev-1\n" });
  const second = commit({ [ITEM_REVIEW]: "reviewer: rev-2\n", [INTENT_REVIEW]: "reviewer: rev-3\n" });
  commit({ [ITEM_REVIEW]: "# again\nreviewer: rev-1\n", ".specs-inferno/intents/beta/review.yaml": "reviewer: rev-beta\n", [SPEC]: "reviewer: rev-spec\n" });
  const moved = commit({ [archived]: "reviewer: rev-4\n" });
  assert.deepEqual([...recordedRounds(root, "alpha")].sort(), [
    ["rev-1", { commit: first, file: ITEM_REVIEW }], ["rev-2", { commit: second, file: ITEM_REVIEW }],
    ["rev-3", { commit: second, file: INTENT_REVIEW }], ["rev-4", { commit: moved, file: archived }],
  ]);
});
