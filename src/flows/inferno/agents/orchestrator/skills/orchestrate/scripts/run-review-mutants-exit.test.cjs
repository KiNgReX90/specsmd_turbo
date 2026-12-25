"use strict";
// A check the host names with `exit: true` under `mutate.checks` runs on its test machine
// (run-check-exit.cjs). What a record does with one: a run that machine lost or refused leaves the
// entry owed, and a caught one goes there again at every later record, never to this machine.
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

const { INTENT_TREE, git, nextReviewer, run, worktree, write } = require("./review-fixture.cjs");
const {
  CONFIG, INTENT_REVIEW, REVIEW, STRONG_TWO, mutantRepo, proposal, read, record, withMutants,
} = require("./run-review-mutants-fixture.cjs");
const { parseItemReview } = require("./run-review-file.cjs");

// HOST makes it fail: `refused` refuses every run, `late` every one but the first, `lost` ends each
// check before it ran, and `unsent` takes no file into its session.
const WRAP = `#!/bin/sh
echo call >> ../wrap.log
if [ "$HOST" = refused ] || { [ "$HOST" = late ] && [ "$(wc -l < ../wrap.log)" -gt 1 ]; }; then echo "wrapper: REFUSED no machine is free"; exit 75; fi
case "$HOST$2" in lost*inferno-check*) exit 255;; esac
cd "$1" && bash -c "$2"
`;
const NAMED = 'mutate:\n  run: "sh wrap.sh {tree} {test}"\n  checks:\n    - match: "git grep"\n      exit: true\n';
const SESSION = "  session:\n    match: '^sh wrap\\.sh \\S+ '\n    open: 'true'\n    send: 'test \"$HOST\" != unsent'\n    run: 'bash -c \"$INFERNO_TEST\"'\n    close: 'true'\n";
const config = (session) => CONFIG.replace("verification:\n", `${NAMED}${session}verification:\n  refused: '^wrapper: REFUSED '\n  refused_exit: 75\n`);

// Green while src/a.ts holds as many exported names as it is told; it prints no runner's summary.
const counts = (n) => proposal(1, { find: "export const a = 1", replace: "const a = 1" })
  .replace(/test: .*\n/, `test: ${JSON.stringify(`test "$(git grep -c export -- src/a.ts | cut -d: -f2)" -eq ${n}`)}\n    check: true\n`);

const shown = (result) => result.out + result.err;
const caughtIn = (tree) => parseItemReview(tree, REVIEW, "a-one", { recorded: true }).mutants.map((entry) => entry.caught);

/** Call with HOST set to `host`. */
function on(host, call) {
  process.env.HOST = host;
  try {
    return call();
  } finally {
    delete process.env.HOST;
  }
}

/** The calls the host's wrapper took since the last look. */
function wrapped(fixture) {
  const log = path.join(path.dirname(fixture.root), "wrap.log");
  const count = fs.existsSync(log) ? fs.readFileSync(log, "utf8").trim().split("\n").length : 0;
  fs.rmSync(log, { force: true });
  return count;
}

/** The intent worktree with a-one's first review recorded while the host is `host`. */
function reviewed(host, session = "") {
  const fixture = mutantRepo({ config: config(session), files: { "wrap.sh": WRAP } });
  const tree = worktree(fixture, INTENT_TREE);
  write(tree, ".specs-inferno/intents/alpha/scan.yaml", "lines: []\n");
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "scan"]);
  write(tree, REVIEW, withMutants(counts(2), STRONG_TWO));
  return { fixture, tree, first: on(host, () => record(fixture, [], tree)) };
}

function intentReview(fixture, tree, open = false) {
  if (!open) assert.equal(run(fixture, ["review", "--tree", tree]).code, 3);
  write(tree, INTENT_REVIEW, "verdict: clean\n");
  return run(fixture, ["review", "--tree", tree, "--reviewer", nextReviewer(tree)]);
}

for (const [host, session, why, other] of [
  ["late", "", "refused by the host's wrapper \\(exit 75\\): wrapper: REFUSED no machine is free", undefined],
  ["lost", "", "the host's wrapper ended before the command did \\(exit 255 -> \\S+\\)", "yes"],
  ["unsent", SESSION, "the send of src/a\\.ts into the session failed \\(exit 1 -> \\S+\\)", undefined],
]) {
  test(`a named check's mutant whose host is ${host} stays owed in the record, and the intent record runs it`, () => {
    const { fixture, tree, first } = reviewed(host, session);
    assert.equal(first.code, 0, shown(first));
    assert.match(first.out, new RegExp(`^MUTANT 1 ${why}, so it stays owed to the intent review only once this item records no more: its next record runs it$`, "m"));
    assert.deepEqual(caughtIn(tree), [undefined, other], "a test the wrapper refused too is owed beside it");
    wrapped(fixture);
    const closing = intentReview(fixture, tree);
    assert.equal(closing.code, 0, shown(closing));
    assert.match(closing.out, other ? /mutants: 1 ran, 1 caught/ : /mutants: 2 ran, 2 caught/);
  });
}

test("a caught check the host names goes to its machine again at a later record, and one it refuses there records nothing", () => {
  const { fixture, tree, first } = reviewed("well");
  assert.match(first.out, /mutants: 2 ran, 2 caught/, shown(first));
  wrapped(fixture);
  const refused = on("refused", () => intentReview(fixture, tree));
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, /a caught mutant's check could not be read again: refused by the host's wrapper .*Nothing is recorded: run the same command again/);
  assert.equal(wrapped(fixture), 1);
  const taken = intentReview(fixture, tree, true);
  assert.equal(taken.code, 0, shown(taken));
  assert.equal(wrapped(fixture), 1, "the check alone, and never on this machine");

  write(tree, "src/a.ts", `${read(tree, "src/a.ts")}export const a3 = 3;\n`);
  git(tree, ["commit", "-qam", "a later item adds a name"]);
  const fallen = intentReview(fixture, tree);
  assert.equal(fallen.code, 2, shown(fallen));
  assert.match(fallen.err, /MUTANT a-one:1 .* no longer stands: the check is red on the tree as it is \(exit 1 -> \S+\)/);
});
