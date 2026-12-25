'use strict';
// A killed or cut run reads none and proves nothing. It may not take a survivor's finding away
// either, nor leave the criterion of an item without a test path unowed, and its reviewer may write
// the same mutant again.
const test = require('node:test');
const assert = require('node:assert/strict');

const { INTENT_TREE, git, run, worktree, write } = require('./review-fixture.cjs');
const {
  CONFIG, CAUGHT_ONE, INTENT_REVIEW, REVIEW, STRONG_TWO, SURVIVES_TWO, itemReview, mutantRepo, proposal, read, record, recordedByHand, withMutants,
} = require('./run-review-mutants-fixture.cjs');
const { parseItemReview } = require('./run-review-file.cjs');

// HOST ends each run as a kill (137) or a time limit (124) does, below a red summary, or as node --test's
// spec report does over a test file something killed (1).
const RUN = `[ "$HOST" = 1 ] && printf "\\342\\234\\226 failing tests:\\n\\ntest at a.test.mjs:1:1\\n\\342\\234\\226 a.test.mjs (9ms)\\n  'test failed'\\n"\n` +
  '[ -n "$HOST" ] && { echo "# fail 1"; exit "$HOST"; }\neval "$INFERNO_TEST"\n';
const HOST = "mutate:\n  session:\n    match: '^via '\n    open: 'true'\n    send: 'true'\n    run: bash checks/host.sh\n    close: 'true'\n";
const config = CONFIG.replace('verification:\n', `${HOST}verification:\n`);
const via = (entry) => entry.replace('test: node', 'test: via node');
const shown = (result) => result.out + result.err;
const caughtIn = (tree) => parseItemReview(tree, REVIEW, 'a-one', { recorded: true }).mutants.map((m) => m.caught);

function ending(code, call) {
  process.env.HOST = code;
  try {
    return call();
  } finally {
    delete process.env.HOST;
  }
}

/** The intent worktree, its scan collected, before any review. */
function intentTree() {
  const fixture = mutantRepo({ config, files: { 'checks/host.sh': RUN } });
  const tree = worktree(fixture, INTENT_TREE);
  write(tree, '.specs-inferno/intents/alpha/scan.yaml', 'lines: []\n');
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', 'scan']);
  return { fixture, tree };
}

// A check runs as written, so a kill ends its run on the tree as it is.
const CHECK_TWO = `${SURVIVES_TWO.replace(/test: .*\n/, 'test: "exit ${HOST:-0}"\n')}    check: true\n`;

for (const [code, kind, entry, said] of [
  ['137', 'test', via(SURVIVES_TWO), 'killed \\(exit 137'], ['124', 'test', via(SURVIVES_TWO), 'killed \\(exit 124'],
  ['1', 'test', via(SURVIVES_TWO), 'a.test.mjs ended without a failing test'], ['137', 'check', CHECK_TWO, 'the unmutated run of the check was killed \\(exit 137'],
]) {
  test(`a survivor whose ${kind} ended ${code} in its rerun keeps its finding: the item's record writes nothing`, () => {
    const { fixture, tree } = intentTree();
    write(tree, REVIEW, withMutants(via(CAUGHT_ONE), entry));
    assert.equal(record(fixture, [], tree).code, 2);
    write(tree, 'checks/two.expect', 'src/a.ts export \n');
    git(tree, ['commit', '-qam', 'a correction that leaves the test as weak']);
    assert.equal(run(fixture, ['review', '--item', 'a-one', '--tree', tree]).code, 3);
    write(tree, REVIEW, itemReview(''));
    write(tree, REVIEW.replace('a-one', 'quality/a-one'), 'item: a-one\nverdict: clean\nfiles: [src/a.ts]\n');
    const lens = ['--quality-reviewer', 'rev-q'];
    const head = git(tree, ['rev-parse', 'HEAD']);
    const ended = ending(code, () => record(fixture, lens, tree));
    assert.equal(ended.code, 2, shown(ended));
    assert.match(ended.err, new RegExp(`the rerun of the survivor for 2 read nothing: ${said}.*run the same command again`));
    assert.equal(git(tree, ['rev-parse', 'HEAD']), head);
    const again = record(fixture, lens, tree);
    assert.equal(again.code, 2, shown(again));
    assert.match(again.out, /1 survived/, 'on a quiet machine it is the survivor it was');
  });
}

test('a survivor of the intent review whose rerun was killed keeps its finding too', () => {
  const { fixture, tree } = intentTree();
  write(tree, REVIEW, withMutants(via(CAUGHT_ONE)));
  assert.equal(record(fixture, [], tree).code, 0);
  assert.equal(run(fixture, ['review', '--tree', tree]).code, 3);
  write(tree, INTENT_REVIEW, `verdict: clean\nmutants:\n${via(proposal('a-one:2', { line: 2, find: 'a2 = 2', replace: 'a2 = 8', expect: 'checks/two.expect', says: null }))}`);
  assert.equal(run(fixture, ['review', '--tree', tree, '--reviewer', 'rev-2']).code, 2);
  const recorded = read(tree, INTENT_REVIEW);
  const ended = ending('137', () => run(fixture, ['review', '--tree', tree, '--rerun', 'survivors']));
  assert.equal(ended.code, 2, shown(ended));
  assert.match(ended.err, /the rerun of the survivor for a-one:2 read nothing: killed/);
  assert.equal(read(tree, INTENT_REVIEW), recorded);
  assert.equal(git(tree, ['status', '--porcelain']), '');
});

/** The intent worktree with an item whose manifest names no test path. */
function untestedTree() {
  const { fixture, tree } = intentTree();
  const spec = '.specs-inferno/intents/alpha/work-items/a-one.md';
  const text = read(tree, spec).replace(/  tests:\n    - path: checks\/has\.cjs\n      reason: proof\n/, '  tests: []\n');
  assert.match(text, /  tests: \[\]\n/);
  write(tree, spec, text);
  git(tree, ['commit', '-qam', 'no test path']);
  return { fixture, tree };
}

test('an item without a test path owes each criterion whose mutant read none', () => {
  const { fixture, tree } = untestedTree();
  write(tree, REVIEW, withMutants(via(CAUGHT_ONE), via(STRONG_TWO)));
  const item = ending('137', () => record(fixture, [], tree));
  assert.equal(item.code, 0, shown(item));
  assert.equal(run(fixture, ['review', '--tree', tree]).code, 3);
  write(tree, INTENT_REVIEW, 'verdict: clean\n');
  const intent = run(fixture, ['review', '--tree', tree, '--reviewer', 'rev-2']);
  assert.equal(intent.code, 2, shown(intent));
  assert.match(intent.err, /a-one owes a caught mutant or a checked pin for criteria 1 "a reads one", 2 "a2 reads two"/);
});

test('a mutant the machine killed runs again when its reviewer writes it again', () => {
  const { fixture, tree } = intentTree();
  write(tree, REVIEW, withMutants(via(CAUGHT_ONE), via(STRONG_TWO)));
  const first = ending('137', () => record(fixture, [], tree));
  assert.equal(first.code, 0, shown(first));
  assert.deepEqual(caughtIn(tree), ['none', 'none']);
  write(tree, REVIEW, read(tree, REVIEW).replace(/ +caught: none\n +why: .*\n/, ''));
  const second = record(fixture, [], tree);
  assert.equal(second.code, 0, shown(second));
  assert.deepEqual(caughtIn(tree).sort(), ['none', 'yes']);
});

test('an item without a test path owes a criterion whose owed mutant the intent record could not judge either', () => {
  const { fixture, tree } = untestedTree();
  write(tree, 'src/b.ts', 'export const b = 3;\n');
  write(tree, REVIEW, withMutants(via(CAUGHT_ONE)));
  const item = record(fixture, [], tree);
  assert.match(item.out, /no mutant ran: the tree holds uncommitted work in src\/b\.ts, so 1 proposal stays owed/, shown(item));
  git(tree, ['checkout', '--', 'src/b.ts']);
  assert.equal(run(fixture, ['review', '--tree', tree]).code, 3);
  write(tree, INTENT_REVIEW, 'verdict: clean\n');
  const intent = () => run(fixture, ['review', '--tree', tree, '--reviewer', 'rev-2']);
  const ended = ending('137', intent);
  assert.equal(ended.code, 2, shown(ended));
  assert.match(ended.err, /a-one owes a caught mutant or a checked pin for criteria 1 "a reads one"\./);
  const quiet = intent();
  assert.equal(quiet.code, 0, shown(quiet));
  assert.match(quiet.out, /mutants: 1 ran, 1 caught/);
});

test('an entry without a verdict that the intent review moved owes the criterion it was moved to', () => {
  const { fixture, tree } = untestedTree();
  const none = via(CAUGHT_ONE).replace('    says: a reads one\n', '') + '    caught: none\n    why: killed (exit 137)\n';
  recordedByHand(tree, itemReview(`findings: []\nmutants:\n${none}`));
  assert.equal(run(fixture, ['review', '--tree', tree]).code, 3);
  write(tree, INTENT_REVIEW, 'verdict: clean\nmoved:\n  - from: a-one:1\n    criterion: a-one:2\n    says: a2 reads two\n');
  const intent = run(fixture, ['review', '--tree', tree, '--reviewer', 'rev-2']);
  assert.equal(intent.code, 2, shown(intent));
  assert.match(intent.err, /a-one owes a caught mutant or a checked pin for criteria 2 "a2 reads two"\./);
});
