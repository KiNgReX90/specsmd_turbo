const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const { CONFIG, INTENT_TREE, STATE, asPrinted, asPrintedByPath, git, intentReviewed, printed, repo, run, worktree, write } = require("./review-fixture.cjs");
const { tempDir } = require("./test-temp.cjs");
const { writeFile } = require("./test-write.cjs");

// Every runner call a step prints for its caller carries the caller's tree, intent and host
// config. Run as printed on Codex, each call stays on Codex: an item review dispatches the
// Codex reviewer, an integrate runs the Codex checks, a gate waits on the Codex gate, and a
// teardown reads the Codex base. Each call runs from the project root, the way the
// orchestrator runs it.

const CODEX = ".specs-inferno/config.codex.yaml";
const codex = (finalize = "echo codex-gated") => ({
  [CODEX]: `verification:\n  integrate:\n    - echo codex-integrated\n  finalize:\n    - ${finalize}\ndelivery:\n  base_branch: main\n`,
});

/**
 * A ledger where another intent, listed first, holds an item named a-one too: a printed call
 * that drops --intent alpha reaches that intent instead.
 */
const SHARED = STATE.replace("intents:\n", `intents:
  - id: beta
    title: "Beta"
    status: pending
    base_branch: main
    depends_on_intents: []
    work_items:
      - id: a-one
        title: "Beta one"
        kind: behavior
        complexity: low
        status: pending
        depends_on: []
`);
const completed = (fields) => SHARED.replace(/(- id: alpha[\s\S]*?- id: a-one[\s\S]*?)status: pending/, `$1status: completed\n${fields}`);

/** The call dispatched the Codex reviewer for item a-one of alpha. */
function itemReviewer(result) {
  const shown = `${result.argv.join(" ")}\n${result.out}${result.err}`;
  assert.equal(result.code, 3, shown);
  assert.match(result.out, /^dispatch specsmd_inferno_reviewer item a-one$/m, shown);
  assert.match(result.out, /spec \.specs-inferno\/intents\/alpha\/work-items\/a-one\.md/, shown);
}

/** The integrate call stopped on the item's review, and the review call it printed dispatches the Codex reviewer. */
function integrateOwesReview(fixture, result) {
  assert.equal(result.code, 3, `${result.argv.join(" ")}\n${result.out}${result.err}`);
  itemReviewer(asPrinted(fixture, result.err, "review --item")[0]);
}

test("on Codex the item review's calls run as printed on Codex, from the integrate refusal to the landed item", () => {
  const fixture = repo({ state: SHARED, files: codex() });
  write(fixture.root, "src/a.ts", "export const a = 4;\n");
  git(fixture.root, ["commit", "-qam", "a-one landed"]);
  const refused = run(fixture, ["integrate", "--tree", fixture.root, "--item", "a-one", "--intent", "alpha", "--config", CODEX]);
  assert.equal(refused.code, 3, refused.out + refused.err);
  const [dispatched] = asPrinted(fixture, refused.err, "review --item");
  itemReviewer(dispatched);
  write(fixture.root, ".specs-inferno/intents/alpha/reviews/a-one.yaml", "item: a-one\nverdict: clean\nfiles: [src/a.ts]\n");
  // The reviewer's read of what is proven by then comes first. The record starts as its own process, and its wait, run next, ends as the record did.
  const [green, started, recorded] = asPrinted(fixture, dispatched.out.replace("<agent-id>", "rev-a1"), "review --item");
  assert.ok(green.argv.includes("--green"), green.argv.join(" "));
  assert.equal(green.code, 0, green.out + green.err);
  assert.ok(started.argv.includes("--detach"), started.argv.join(" "));
  assert.equal(started.code, 0, started.out + started.err);
  assert.ok(recorded.argv.includes("--wait"), recorded.argv.join(" "));
  assert.equal(recorded.code, 0, recorded.out + recorded.err);
  // So does the landing.
  const [begun, landed] = asPrinted(fixture, recorded.out, "integrate --item");
  assert.ok(begun.argv.includes("--detach"), begun.argv.join(" "));
  assert.equal(begun.code, 0, begun.out + begun.err);
  assert.equal(landed.code, 0, landed.out + landed.err);
  assert.match(landed.out, /codex-integrated/);
  assert.doesNotMatch(landed.out, /integrate ran/);
});

test("on Codex the checks beside an item's review start and wait as printed, and a fix verdict sends their reds as the wait prints them", () => {
  const files = codex();
  files[CODEX] = files[CODEX].replace("echo codex-integrated", "echo codex-integrated; exit 3");
  const fixture = repo({ state: SHARED, files });
  const tree = worktree(fixture, INTENT_TREE);
  write(tree, "src/a.ts", "export const a = 4;\n");
  git(tree, ["commit", "-qam", "a-one landed"]);
  const review = ["review", "--item", "a-one", "--tree", tree, "--intent", "alpha", "--config", CODEX];
  const dispatched = run(fixture, review);
  assert.equal(dispatched.code, 3, dispatched.out + dispatched.err);
  const [started, waited] = asPrinted(fixture, dispatched.out, "integrate");
  assert.ok(started.argv.includes("--detach"), started.argv.join(" "));
  assert.equal(started.code, 0, started.out + started.err);
  assert.equal(waited.code, 2, waited.out + waited.err);
  assert.match(waited.out, /^FAIL \d+s echo codex-integrated; exit 3 -> /m);
  assert.doesNotMatch(fs.readFileSync(path.join(tree, ".specs-inferno/state.yaml"), "utf8"), /integrated_sha/);

  write(tree, ".specs-inferno/intents/alpha/reviews/a-one.yaml", "item: a-one\nverdict: fix\nfiles: [src/a.ts]\nfindings:\n" +
    "  - criterion: AC1\n    file: src/a.ts\n    line: 1\n    evidence: the name says nothing\n    fix: name it count\n    severity: major\n");
  write(tree, ".specs-inferno/intents/alpha/reviews/quality/a-one.yaml", "item: a-one\nverdict: clean\nfiles: [src/a.ts]\n");
  const recorded = run(fixture, [...review, "--reviewer", "rev-a1", "--quality-reviewer", "rev-q1"]);
  assert.equal(recorded.code, 2, recorded.out + recorded.err);
  assert.match(recorded.out, /^the integrate checks were red at [0-9a-f]+: send each red .* in the same correction$/m);
  const [again] = asPrinted(fixture, recorded.out, "integrate");
  assert.equal(again.out, waited.out);
});

test("on Codex the frontier's HELD lines print the integrate and the review for the caller's host and intent", () => {
  const unproved = repo({ state: completed("        completed_at: 2099-01-01T00:00:00Z\n"), files: codex() });
  const held = run(unproved, ["frontier", "alpha", "--tree", unproved.root, "--config", CODEX]);
  assert.match(held.out, /HELD a-one: completed with no integration proof/);
  integrateOwesReview(unproved, asPrinted(unproved, held.out, "integrate --item")[0]);
  const unreviewed = repo({ state: completed("        completed_at: 2099-01-01T00:00:00Z\n        integrated_sha: abc1234\n"), files: codex() });
  const owing = run(unreviewed, ["frontier", "alpha", "--tree", unreviewed.root, "--config", CODEX]);
  assert.match(owing.out, /HELD a-one: completed with no clean item review/);
  itemReviewer(asPrinted(unreviewed, owing.out, "review --item")[0]);
  integrateOwesReview(unreviewed, asPrinted(unreviewed, owing.out, "integrate --item")[0]);
});

test("on Codex the gate's start, still-running and wait lines run as printed on the Codex gate", () => {
  // The gate holds until the test lets it go. A gate that sleeps for a fixed time has finished
  // before the early --wait on a loaded machine. A hold also ends once its fixture dir is gone, so a hold that only starts after its test let go never outlives the test.
  const release = path.join(tempDir("inferno-hold-"), "release");
  const fixture = repo({ files: codex(`until [ -f ${release} ] || [ ! -d ${path.dirname(release)} ]; do sleep 0.1; done; echo held`) });
  const tree = worktree(fixture, INTENT_TREE);
  write(tree, "src/a.ts", "export const a = 3;\n");
  git(tree, ["commit", "-qam", "the work"]);
  intentReviewed(tree);
  const none = run(fixture, ["gate", "--wait", "--tree", tree, "--config", CODEX]);
  assert.equal(none.code, 2, none.out + none.err);
  const [started] = asPrinted(fixture, none.err, "gate");
  assert.equal(started.code, 0, started.out + started.err);
  const early = run(fixture, ["gate", "--wait", "--minutes", "0.01", "--tree", tree, "--config", CODEX]);
  writeFile(release, "");
  assert.equal(early.code, 4, early.out + early.err);
  const waited = asPrintedByPath(fixture, early.out);
  assert.ok(waited.argv[0].includes(" gate --wait "), waited.argv[0]);
  assert.equal(waited.code, 0, waited.out + waited.err);
  assert.match(waited.out, /echo held/);
  const again = asPrintedByPath(fixture, started.out);
  assert.equal(again.code, 0, again.out + again.err);
});

test("on Codex select's leftover line prints the teardown that reads the Codex base", () => {
  const state = STATE.replace("status: in_progress", "status: pending").replace("    base_branch: main\n", "");
  const fixture = repo({ state, config: CONFIG.replace("base_branch: main", "base_branch: trunk"), files: codex() });
  const tree = worktree(fixture, INTENT_TREE);
  const selected = run(fixture, ["select", "--config", CODEX]);
  assert.match(selected.out, /leftover alpha/);
  const [torn] = asPrinted(fixture, selected.out, "teardown");
  assert.equal(torn.code, 0, torn.out + torn.err);
  assert.equal(fs.existsSync(tree), false);
});

/** A ledger writer call from the project root; its refusal prints on stderr. */
function writer(fixture, args) {
  const result = spawnSync(process.execPath, [path.join(__dirname, "state-transition.cjs"), ...args],
    { cwd: fixture.root, encoding: "utf8", env: { ...process.env, SPECSMD_INFERNO_JOURNAL: "off" } });
  return { code: result.status, out: result.stdout || "", err: result.stderr || "" };
}

test("on Codex the ledger writer's refusals print the integrate and the review for the caller's host and intent", () => {
  const fixture = repo({ state: SHARED, files: codex() });
  write(fixture.root, "src/a.ts", "export const a = 4;\n");
  git(fixture.root, ["commit", "-qam", "a-one landed"]);
  const mark = ["complete-item", "--intent", "alpha", "--item", "a-one", "--file", ".specs-inferno/state.yaml", "--config", CODEX];
  const filled = (text) => text.replace(/<worktree>/g, fixture.root);
  const unproved = writer(fixture, mark);
  assert.equal(unproved.code, 2, unproved.out + unproved.err);
  integrateOwesReview(fixture, asPrinted(fixture, filled(unproved.err), "integrate --item")[0]);
  const named = writer(fixture, [...mark, "--tree", fixture.root]);
  integrateOwesReview(fixture, asPrinted(fixture, named.err, "integrate --item")[0]);
  const unreviewed = writer(fixture, [...mark, "--proof", git(fixture.root, ["rev-parse", "HEAD"])]);
  assert.equal(unreviewed.code, 2, unreviewed.out + unreviewed.err);
  itemReviewer(asPrinted(fixture, filled(unreviewed.err), "review --item")[0]);
});

// Integrate checks every review before it folds, and the ledger writer checks again when it
// completes the item. A base that reopened the item reaches the writer's own refusal after the
// fold, which prints the review call with integrate's tree, intent and host.
test("on Codex a review refusal the writer raises under integrate prints the review call for the caller's host", () => {
  const fixture = repo({ state: completed("        completed_at: 2010-01-01T00:00:00Z\n"), files: codex() });
  const tree = worktree(fixture, INTENT_TREE);
  write(tree, "src/a.ts", "export const a = 4;\n");
  git(tree, ["commit", "-qam", "a-one landed"]);
  const ledger = path.join(fixture.root, ".specs-inferno/state.yaml");
  writeFile(ledger, fs.readFileSync(ledger, "utf8").replace("status: completed\n        completed_at: 2010-01-01T00:00:00Z\n", "status: pending\n"));
  git(fixture.root, ["commit", "-qam", "a-one reopened"]);
  const refused = run(fixture, ["integrate", "--tree", tree, "--item", "a-one", "--intent", "alpha", "--config", CODEX]);
  assert.match(refused.err, /REVIEW_OWED/, refused.out + refused.err);
  itemReviewer(asPrinted(fixture, refused.err, "review --item")[0]);
});

test("the ledger writer's usage names the tree and host config its refusals print", () => {
  const usage = writer({ root: process.cwd() }, ["--help"]).out;
  assert.match(usage, /^ {2}--tree <dir> {4}\S/m);
  assert.match(usage, /^ {2}--config <file> \S/m);
});

// The writer's refusals point to writer and runner calls that carry the caller's intent and host
// config. An archive of an open intent points to close-intent, whose refusal over an open item
// points to the integrate that lands it, never to a complete-item that has no proof.
test("on Codex the archive and close refusals point through close-intent to the integrate, on the caller's host", () => {
  const fixture = repo({ state: SHARED, files: codex() });
  write(fixture.root, "src/a.ts", "export const a = 4;\n");
  git(fixture.root, ["commit", "-qam", "a-one landed"]);
  const archived = writer(fixture, ["archive-intent", "--intent", "alpha", "--config", CODEX]);
  assert.equal(archived.code, 2, archived.out + archived.err);
  const [close] = printed(archived.err, "close-intent", "state-transition");
  assert.ok(close, archived.err);
  const closing = writer(fixture, close);
  assert.equal(closing.code, 2, closing.out + closing.err);
  assert.doesNotMatch(closing.err, /complete-item/);
  const filled = closing.err.replace(/<worktree>/g, fixture.root).replace(/<id>/g, "a-one");
  integrateOwesReview(fixture, asPrinted(fixture, filled, "integrate --item")[0]);
});

// Every printed call is built by one named builder that owns its own flags. The host config, the
// writer's tree and, unless a site names another, a runner call's intent come from the
// process's own record; a site gives only what decides its line, and a writer call's intent
// is always the site's. The tree a runner call names is /w here and
// the record's tree is /t, so a builder that read the wrong one would print the wrong one. The
// builders are the module's whole surface: a builder with no row, or a generic one exported
// again, goes red.
test("each call builder prints its exact line from its own flags, the site's deciding values and the process's record", () => {
  const calls = require("./run-call.cjs");
  const tail = ` --intent alpha --config ${CODEX}`;
  const path = `node ${calls.RUNNER_PATH}`;
  const rows = {
    gateStartCall: [[["/w"], `run.cjs gate --detach --tree /w${tail}`]],
    gateWaitCall: [[["/w"], `node ${calls.RUNNER_PATH} gate --wait --tree /w${tail}`]],
    gateSupersedeCall: [[["/w"], `run.cjs gate --detach --supersede --tree /w${tail}`]],
    gateCauseCall: [[["/w"], `run.cjs gate --detach --cause "<why>" --by <who> --tree /w${tail}`]],
    gateEarlyCall: [[["/w"], `run.cjs gate --detach --early --tree /w${tail}`]],
    gateEarlyCauseCall: [[["/w"], `run.cjs gate --detach --early --cause "<why>" --by <who> --tree /w${tail}`]],
    gateLaneCall: [[["/w", "smoke"], `run.cjs gate --detach --lane smoke --tree /w${tail}`]],
    slotCall: [
      [["/w", "take", "driver"], `node ${calls.RUNNER_PATH} slot --take --holder driver --tree /w${tail}`],
      [["/w", "release", "driver"], `node ${calls.RUNNER_PATH} slot --release --holder driver --tree /w${tail}`],
      [["/w"], `node ${calls.RUNNER_PATH} slot --tree /w${tail}`],
    ],
    greenCall: [
      [["/w", "a-one"], `${path} review --item a-one --green --tree /w${tail}`],
      [["/w"], `${path} review --green --tree /w${tail}`],
    ],
    itemReviewCall: [
      [["/w", "a-one"], `run.cjs review --item a-one --tree /w${tail}`],
      [["/w", "a-one", "beta"], `run.cjs review --item a-one --tree /w --intent beta --config ${CODEX}`],
    ],
    itemsReviewCall: [
      [["/w", ["a-one", "a-two"]], `run.cjs review --items a-one,a-two --tree /w${tail}`],
      [["/w", ["a-one", "a-two"], "beta"], `run.cjs review --items a-one,a-two --tree /w --intent beta --config ${CODEX}`],
    ],
    integrateCall: [
      [["/w", "a-one"], `run.cjs integrate --item a-one --detach --tree /w${tail}, then ${path} integrate --item a-one --wait --tree /w${tail}`],
      [["/w", "a-one", "beta"], `run.cjs integrate --item a-one --detach --tree /w --intent beta --config ${CODEX}, ` +
        `then ${path} integrate --item a-one --wait --tree /w --intent beta --config ${CODEX}`],
    ],
    integrateAgainCall: [
      [["/w", ["a-one"]], `run.cjs integrate --item a-one --detach --tree /w${tail}, then ${path} integrate --item a-one --wait --tree /w${tail}`],
      [["/w", ["a-one", "a-two"]], `run.cjs integrate --items a-one,a-two --detach --tree /w${tail}, then ${path} integrate --items a-one,a-two --wait --tree /w${tail}`],
      [["/w", []], `run.cjs integrate --detach --tree /w${tail}, then ${path} integrate --wait --tree /w${tail}`],
      [["/w", ["a-one"], "HEAD~1"], `run.cjs integrate --item a-one --since HEAD~1 --detach --tree /w${tail}, then ${path} integrate --item a-one --wait --tree /w${tail}`],
    ],
    foldWords: [[["/w"], `run run.cjs integrate --detach --tree /w${tail}, then ${path} integrate --wait --tree /w${tail} to fold the base in`]],
    integrateStartCall: [
      [["/w", ["a-one"]], `run.cjs integrate --item a-one --detach --tree /w${tail}`],
      [["/w", [], [["--since", "HEAD~1"], ["--base", "main"]]], `run.cjs integrate --since HEAD~1 --base main --detach --tree /w${tail}`],
      [["/w", ["a-one"], [["--cause", "the port was taken"], ["--by", "lead"]]], `run.cjs integrate --item a-one --cause 'the port was taken' --by lead --detach --tree /w${tail}`],
    ],
    integrateWaitCall: [
      [["/w", ["a-one"]], `${path} integrate --item a-one --wait --tree /w${tail}`],
      [["/w", []], `${path} integrate --wait --tree /w${tail}`],
    ],
    integrateCauseCall: [
      [["/w", []], `run.cjs integrate --cause "<why>" --by <who> --detach --tree /w${tail}, then ${path} integrate --wait --tree /w${tail}`],
      [["/w", ["a-one", "a-two"], "HEAD~1"], `run.cjs integrate --items a-one,a-two --since HEAD~1 --cause "<why>" --by <who> --detach --tree /w${tail}, ` +
        `then ${path} integrate --items a-one,a-two --wait --tree /w${tail}`],
    ],
    itemRecordCall: [
      [["/w", "a-one"], `run.cjs review --item a-one --reviewer <agent-id> --tree /w${tail}`],
      [["/w", "a-one", "beta"], `run.cjs review --item a-one --reviewer <agent-id> --tree /w --intent beta --config ${CODEX}`],
      [["/w", "a-one", null, true], `run.cjs review --item a-one --reviewer <agent-id> --quality-reviewer <quality-agent-id> --tree /w${tail}`],
    ],
    verifyItemCall: [
      [["/w", ["a-one"]], `run.cjs verify-item a-one --detach --tree /w${tail}, then ${path} verify-item a-one --wait --tree /w${tail}`],
      [["/w", ["a-one", "a-two"]], `run.cjs verify-item --items a-one,a-two --detach --tree /w${tail}, then ${path} verify-item --items a-one,a-two --wait --tree /w${tail}`],
    ],
    verifyItemStartCall: [
      [["/w", ["a-one"]], `run.cjs verify-item a-one --detach --tree /w${tail}`],
      [["/w", ["a-one"], [["--peers", '["d 1"]']]], `run.cjs verify-item a-one --peers '["d 1"]' --detach --tree /w${tail}`],
    ],
    verifyItemWaitCall: [[["/w", ["a-one", "a-two"]], `${path} verify-item --items a-one,a-two --wait --tree /w${tail}`]],
    agentWaitCall: [
      [[["a1:7", "b2"], "20"], `${path} wait-agent a1:7 b2 --minutes 20`],
      [[["a1"]], `${path} wait-agent a1`],
    ],
    verifyItemCheapCall: [
      [["/w", ["a-one"]], `run.cjs verify-item a-one --no-prove --detach --tree /w${tail}, then ${path} verify-item a-one --wait --tree /w${tail}`],
      [["/w", ["a-one", "a-two"]], `run.cjs verify-item --items a-one,a-two --no-prove --detach --tree /w${tail}, then ${path} verify-item --items a-one,a-two --wait --tree /w${tail}`],
    ],
    verifyItemAnswerCall: [
      [["/w", ["a-one"], ["web/a.test.js: it's one"]], `run.cjs verify-item a-one --put-back 'web/a.test.js: it'\\''s one' --because "<what was compared>" --detach --tree /w${tail}, then ${path} verify-item a-one --wait --tree /w${tail}`],
      [["/w", ["a-one", "a-two"], ["a: 1", "a: 2"], [["--no-prove"], ["--peers", '["d 1"]']]],
        `run.cjs verify-item --items a-one,a-two --put-back 'a: 1' --because "<what was compared>" --put-back 'a: 2' --because "<what was compared>" --no-prove --peers '["d 1"]' --detach --tree /w${tail}, then ${path} verify-item --items a-one,a-two --wait --tree /w${tail}`],
    ],
    verifyItemReadsOnCall: [
      [["/w", ["a-one"], [["--put-back", "a: it's 1"], ["--because", "one"]], 400], `run.cjs verify-item a-one --put-back 'a: it'\\''s 1' --because one --read-most 400 --detach --tree /w${tail}, then ${path} verify-item a-one --wait --tree /w${tail}`],
      [["/w", ["a-one", "a-two"], [], null], `NODE_OPTIONS="$NODE_OPTIONS --max-old-space-size=<MB>" run.cjs verify-item --items a-one,a-two --detach --tree /w${tail}, then ${path} verify-item --items a-one,a-two --wait --tree /w${tail}`],
    ],
    intentReviewCall: [[["/w"], `run.cjs review --tree /w${tail}`]],
    intentReviewFoldCall: [[["/w"], `run.cjs review --fold --tree /w${tail}`]],
    clearCopiesCall: [[["/w"], `run.cjs review --clear-copies --tree /w${tail}`]],
    causeAskCall: [[["/w", "alpha", "a-one"], `run.cjs dispatch-log alpha --tier oracle --item a-one --cause --tree /w --config ${CODEX}`]],
    recordCauseCall: [
      [["/w", "a-one"], `run.cjs cause --item a-one --tree /w${tail}`],
      [["/w", "a-one", "beta"], `run.cjs cause --item a-one --tree /w --intent beta --config ${CODEX}`],
    ],
    scoutCollectCall: [[["/w", "20270101T153100Z-a1b2c3"], `run.cjs scout-plan --collect 20270101T153100Z-a1b2c3 --tree /w --config ${CODEX}`]],
    scoutPlanCall: [[["/w"], `run.cjs scout-plan --statement <file> --triage "intent (<letter>)" --tree /w --config ${CODEX}`]],
    intentReviewAtCall: [[["/w", "abc1234"], `run.cjs review --base abc1234 --tree /w${tail}`]],
    intentRecordCall: [[["/w"], `run.cjs review --reviewer <agent-id> --tree /w${tail}`]],
    recordStartCall: [
      [["/w", "a-one"], `run.cjs review --item a-one --reviewer <agent-id> --detach --tree /w${tail}`],
      [["/w", "a-one", true], `run.cjs review --item a-one --reviewer <agent-id> --quality-reviewer <quality-agent-id> --detach --tree /w${tail}`],
      [["/w"], `run.cjs review --reviewer <agent-id> --detach --tree /w${tail}`],
    ],
    owedRunsCall: [[["/w", "a-one"], `run.cjs review --item a-one --run-owed --detach --tree /w${tail}, then node ${calls.RUNNER_PATH} review --item a-one --wait --tree /w${tail}`]],
    forReaders: [
      [["--reviewer <agent-id> --quality-reviewer <quality-agent-id> --breaker <breaker-agent-id>", { contract: 2, quality: 3 }],
        "--reviewer <agent-id-1>,<agent-id-2> --quality-reviewer <quality-agent-id-1>,<quality-agent-id-2>,<quality-agent-id-3> --breaker <breaker-agent-id>"],
      [["--reviewer <agent-id> --quality-reviewer <quality-agent-id>", {}], "--reviewer <agent-id> --quality-reviewer <quality-agent-id>"],
    ],
    recordWaitCall: [
      [["/w", "a-one"], `node ${calls.RUNNER_PATH} review --item a-one --wait --tree /w${tail}`],
      [["/w"], `node ${calls.RUNNER_PATH} review --wait --tree /w${tail}`],
    ],
    scanCall: [
      [["/w"], `run.cjs scan --tree /w${tail}`],
      [["/w", null, true], `run.cjs scan --collect --tree /w${tail}`],
      [["/w", "plan-x"], `run.cjs scan --plan plan-x --tree /w${tail}`],
      [["/w", "plan-x", true], `run.cjs scan --collect --plan plan-x --tree /w${tail}`],
    ],
    itemScanCall: [
      [["/w", "a-one"], `run.cjs scan --item a-one --tree /w${tail}`],
      [["/w", "a-one", true], `run.cjs scan --collect --item a-one --tree /w${tail}`],
      [["/w", "a-one", false, "beta"], `run.cjs scan --item a-one --tree /w --intent beta --config ${CODEX}`],
    ],
    probesCall: [
      [["/w", "a-one"], `run.cjs probes a-one --tree /w${tail}`],
      [["/w", "a-one", "beta"], `run.cjs probes a-one --tree /w --intent beta --config ${CODEX}`],
    ],
    planOracleCall: [
      [["/w", "plan-x"], `run.cjs dispatch-log plan-x --tier oracle --tree /w --config ${CODEX}`],
    ],
    chainDispatchCall: [
      [["/w", "beta", ["b-one", "b-two"]], `run.cjs dispatch-log beta --items b-one,b-two --tier <tier> --agent <agent> --tree /w --config ${CODEX}`],
      [["/w", "beta", ["b-one", "b-two"], false], `run.cjs dispatch-log beta --items b-one,b-two --no-builder --tree /w --config ${CODEX}`],
    ],
    itemDispatchCall: [
      [["/w", "beta", "b-one", "strong", "deep"], `run.cjs dispatch-log beta --item b-one --tier strong --agent deep --tree /w --config ${CODEX}`],
      [["/w", "beta", ["b-one", "b-two"], "strong", "deep"], `run.cjs dispatch-log beta --items b-one,b-two --tier strong --agent deep --tree /w --config ${CODEX}`],
      [["/w", "beta", "b-one", "strong", "deep", ["src/a.ts", "docs/**"]], `run.cjs dispatch-log beta --item b-one --tier strong --agent deep --owns 'src/a.ts,docs/**' --tree /w --config ${CODEX}`],
    ],
    shellWord: [[["a card"], "'a card'"], [["it's 5"], "'it'\\''s 5'"]],
    shellPath: [
      [["src/a.ts"], "src/a.ts"],
      [["src/it's $a.ts"], "'src/it'\\''s $a.ts'"],
    ],
    grantCall: [
      [["/w", "d-1", "src/a.ts"], `run.cjs grant d-1 --path src/a.ts --tree /w${tail}`],
      [["/w", "d-1", "src/it's $a.ts"], `run.cjs grant d-1 --path 'src/it'\\''s $a.ts' --tree /w${tail}`],
      [["/w", "d-1", "src/a.ts", "b-one"], `run.cjs grant d-1 --path src/a.ts --item b-one --tree /w${tail}`],
    ],
    carryOutCall: [[["beta"], `run.cjs carry beta --out <file> --tree <its tree> --config ${CODEX}`]],
    carryInCall: [
      [["beta", "/w"], `run.cjs carry beta --in <file> --digest <sha256> --tree /w --config ${CODEX}`],
      [["beta", "<tree>", "d1"], `run.cjs carry beta --in <file> --digest d1 --tree <tree> --config ${CODEX}`],
      [["beta", "/w", "d1", "/x/a carry.json"], `run.cjs carry beta --in '/x/a carry.json' --digest d1 --tree /w --config ${CODEX}`],
    ],
    acceptDispatchCall: [
      [["/w", "d-1", "[]"], `run.cjs accept-dispatch d-1 --changed-paths '[]' --tree /w${tail}`],
      [["/w", "d-1"], `run.cjs accept-dispatch d-1 --changed-paths '<changed_files as JSON>' --tree /w${tail}`],
      [["/w", "d-1", undefined, '{"a.md":1}', '[{"item":"a-one"}]'], `run.cjs accept-dispatch d-1 --changed-paths '<changed_files as JSON>' --stays '{"a.md":1}' --owed-runs '[{"item":"a-one"}]' --tree /w${tail}`],
    ],
    teardownCall: [[["/w"], `run.cjs teardown --tree /w${tail}`]],
    realAppCall: [
      [["/w", "a1..b2"], `run.cjs real-app --range a1..b2 --tree /w${tail}`],
      [["/w", "a1..b2", "a-one"], `run.cjs real-app --range a1..b2 --item a-one --tree /w${tail}`],
    ],
    laneAcceptCall: [[["windows", "/w"], `node ${calls.RUNNER_PATH} windows --accept --harness-fix <sha> --tree /w${tail}`]],
    laneIntermittentCall: [[
      ["smoke", "/w", ['cart.test.mjs "adds a card"', "it's $5"]],
      `node ${calls.RUNNER_PATH} smoke --accept-intermittent --test 'cart.test.mjs "adds a card"' --test 'it'\\''s $5' --reason "<why>" --by <who> --tree /w${tail}`,
    ]],
    closeIntentCall: [[["beta"], `state-transition.cjs close-intent --intent beta --tree /t --config ${CODEX}`]],
    archiveOwnCall: [[["beta"], `state-transition.cjs archive-intent --sweep --intent beta --tree /t --config ${CODEX}`]],
    haltNotesCall: [[["/other", "beta"], `state-transition.cjs check --intent beta --tree /other --config ${CODEX}`]],
    blockIntentCall: [[["beta"], `state-transition.cjs block-intent --reason "<why it cannot be built yet>" --intent beta --tree /t --config ${CODEX}`]],
    unclaimIntentCall: [[["beta"], `state-transition.cjs unclaim-intent --intent beta --tree /t --config ${CODEX}`]],
    deferItemCall: [
      [["beta", "b-one"], `state-transition.cjs defer-item --item b-one --reason "<why it waits for a later plan>" --intent beta --tree /t --config ${CODEX}`],
      [["beta", "b-one", ["b-two"]], `state-transition.cjs defer-item --item b-one --reason "<why it waits for a later plan>" --rewire b-two=<new-dep> --intent beta --tree /t --config ${CODEX}`],
    ],
  };
  calls.caller({ config: CODEX, intent: "alpha", tree: "/t" });
  try {
    for (const [name, cases] of Object.entries(rows)) {
      for (const [args, line] of cases) assert.equal(calls[name](...args), line, name);
    }
  } finally {
    calls.caller({});
  }
  assert.deepEqual(Object.keys(calls).sort(), ["RUNNER", "RUNNER_PATH", "caller", ...Object.keys(rows)].sort());
  // The same calls for a tree, a caller's tree and a config whose names hold a space: each stays the one word a shell hands on.
  const spaced = (text) => text.replaceAll("--tree /w", "--tree '/my w'").replaceAll("--tree /t", "--tree '/my t'")
    .replaceAll("--tree /other", "--tree '/my other'").replaceAll(`--config ${CODEX}`, "--config '/my config.yaml'");
  calls.caller({ config: "/my config.yaml", intent: "alpha", tree: "/my t" });
  try {
    for (const [name, cases] of Object.entries(rows)) {
      for (const [args, line] of cases) {
        assert.equal(calls[name](...args.map((arg) => ({ "/w": "/my w", "/other": "/my other" })[arg] || arg)), spaced(line), name);
      }
    }
  } finally {
    calls.caller({});
  }
});

test("a runner that lies under a path with a space is printed as one word too", () => {
  const folder = path.join(tempDir("inferno-spaced-"), "my flow");
  fs.mkdirSync(folder);
  writeFile(path.join(folder, "run-call.cjs"), fs.readFileSync(path.join(__dirname, "run-call.cjs"), "utf8"));
  const calls = require(path.join(folder, "run-call.cjs"));
  assert.equal(calls.gateWaitCall("/w"), `node '${folder}/run.cjs' gate --wait --tree /w`);
  assert.equal(calls.agentWaitCall(["a1"]), `node '${folder}/run.cjs' wait-agent a1`);
  fs.rmSync(path.dirname(folder), { recursive: true, force: true });
});

test("on Codex the block, release and close lines the writer prints run as printed and carry the Codex config", () => {
  const fixture = repo({ files: codex() });
  const unreasoned = writer(fixture, ["block-intent", "--intent", "alpha", "--reason", " ", "--config", CODEX]);
  assert.equal(unreasoned.code, 2, unreasoned.out + unreasoned.err);
  const [block] = printed(unreasoned.err.replace('"<why it cannot be built yet>"', "vendor-fix"), "block-intent", "state-transition");
  assert.ok(block && block.join(" ").includes(`--config ${CODEX}`), unreasoned.err);
  const held = writer(fixture, block);
  assert.equal(held.code, 2, held.out + held.err);
  const [release] = printed(held.err, "unclaim-intent", "state-transition");
  assert.ok(release && release.join(" ").includes(`--config ${CODEX}`), held.err);
  assert.equal(writer(fixture, release).code, 0);
  const blocked = writer(fixture, block);
  assert.equal(blocked.code, 0, blocked.out + blocked.err);
  assert.match(fs.readFileSync(path.join(fixture.root, ".specs-inferno/state.yaml"), "utf8"), /blocked_reason: "?vendor-fix/);
  const done = repo({ state: STATE.replace(/status: pending/g, "status: completed\n        integrated_sha: abc1234\n        review: clean"), files: codex() });
  const drift = writer(done, ["check", "--intent", "alpha", "--config", CODEX]);
  assert.equal(drift.code, 1, drift.out + drift.err);
  const [close] = printed(drift.out + drift.err, "close-intent", "state-transition");
  assert.ok(close && close.join(" ").includes(`--config ${CODEX}`), drift.out + drift.err);
  // The planner runs the check ledger-wide, with no --intent, so its close names the intent it found.
  const wide = writer(done, ["check", "--config", CODEX]);
  assert.equal(wide.code, 1, wide.out + wide.err);
  const [wideClose] = printed(wide.out + wide.err, "close-intent", "state-transition");
  assert.deepEqual(wideClose, close, wide.out + wide.err);
  const closed = writer(done, wideClose);
  assert.equal(closed.code, 0, closed.out + closed.err);
});

test("on Codex the defer refusal over a hanging dependent prints the call to finish it, on the caller's host", () => {
  const fixture = repo({ files: codex() });
  const defer = (args) => {
    const result = spawnSync(process.execPath, [path.join(__dirname, "state-transition.cjs"), ...args], {
      cwd: fixture.root, encoding: "utf8", env: { ...process.env, XDG_CACHE_HOME: fixture.cache },
    });
    return { code: result.status, out: result.stdout || "", err: result.stderr || "" };
  };
  const owed = defer(["defer-item", "--intent", "alpha", "--item", "a-one", "--reason", "later", "--config", CODEX]);
  assert.equal(owed.code, 2, owed.out + owed.err);
  const filled = owed.err.replace('"<why it waits for a later plan>"', "later").replace("<new-dep>", "none");
  const [call] = printed(filled, "defer-item --item", "state-transition");
  assert.ok(call && call.join(" ").includes(`--rewire a-two=none --intent alpha --config ${CODEX}`), owed.err);
  const done = defer(call);
  assert.equal(done.code, 0, done.out + done.err);
  assert.match(fs.readFileSync(path.join(fixture.root, ".specs-inferno/state.yaml"), "utf8"), /- id: a-one\n[\s\S]*?status: deferred\n/);
});
