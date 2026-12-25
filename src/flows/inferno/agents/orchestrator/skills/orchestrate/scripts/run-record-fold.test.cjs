'use strict';

// A review's record and a settle commit by path, and git takes no such commit while a merge is open. The
// ledger and the review file were written before that commit failed: the same call then blamed the file's
// reviewer for a key the runner wrote, and `git merge --abort` took the review away. The checks started
// beside a review fold the base, so a conflict in any file opens a merge under it. So a record and a settle
// refuse an open fold before they write anything, and the call runs again once the fold is committed.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { INTENT_TREE, git, run, worktree, write } = require('./review-fixture.cjs');
const jobs = require('./run-jobs.cjs');
const { code, printed, recorded, turn, verify } = require('./run-review-answer-fixture.cjs');
const { CLEAN, QCLEAN, QUALITY, REVIEW, contractFix, host, ledger, shown } = require('./run-review-quality-fixture.cjs');
const { HOST, explain } = require('./run-review-explain-fixture.cjs');
const { INTENT_REVIEW, SURVIVES_TWO, mutantRepo, proposal } = require('./run-review-mutants-fixture.cjs');

const NOTE = 'docs/note.md';
const read = (tree, rel) => fs.readFileSync(path.join(tree, rel), 'utf8');
const head = (tree) => git(tree, ['rev-parse', 'HEAD']);
const quoted = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function commit(tree, rel, body) {
  write(tree, rel, body);
  git(tree, ['add', '--', rel]);
  git(tree, ['commit', '-qm', `change ${rel}`, '--', rel]);
}

/** A fold of main that conflicts in a file no item claims, left open in `tree`. */
function conflicted(fixture, tree) {
  commit(tree, NOTE, 'ours\n');
  commit(fixture.root, NOTE, 'theirs\n');
  assert.throws(() => git(tree, ['merge', '-q', '--no-edit', 'main']));
  assert.equal(git(tree, ['diff', '--name-only', '--diff-filter=U']), NOTE);
}

function resolved(tree) {
  write(tree, NOTE, 'ours\ntheirs\n');
  git(tree, ['add', '--', NOTE]);
  git(tree, ['commit', '-qm', 'the fold, resolved']);
}

/** What a refused record leaves as it was: the review files, the ledger, HEAD and what git calls changed. */
const kept = (tree, files) => [...files.map((rel) => read(tree, rel)), ledger(tree), head(tree), git(tree, ['status', '--porcelain'])];

/** The refusal over the open fold of main, in `text`, with the call `again` to run once it is committed. */
function refusedOver(tree, text, again) {
  const theirs = git(tree, ['rev-parse', '--short', 'MERGE_HEAD']);
  assert.match(text, new RegExp(`^ERROR \\[TREE_BUSY\\] the fold of ${theirs} is open in this tree, unmerged in ${quoted(NOTE)}, .*commit it, then ${again}`, 'm'));
}

const RECORD = (tree, quality = ' --quality-reviewer <quality-agent-id>') =>
  `run\\.cjs review --item a-one --reviewer <agent-id>${quality} --detach --tree ${quoted(tree)}, then node \\S+run\\.cjs review --item a-one --wait --tree ${quoted(tree)}$`;

for (const [verdict, contract, ends] of [['clean', CLEAN, 0], ['fix', contractFix() + explain(), 2]]) {
  test(`a ${verdict} item record over an open fold writes nothing, and records once the fold is committed`, () => {
    const h = host(verdict === 'fix' ? HOST : {});
    assert.equal(h.review().code, 3);
    write(h.tree, REVIEW, contract);
    write(h.tree, QUALITY, QCLEAN);
    conflicted(h.fixture, h.tree);
    const before = kept(h.tree, [REVIEW, QUALITY]);

    // The second call met the first one's half-written file.
    for (const call of ['the record', 'the same call again']) {
      const refused = h.review();
      assert.equal(refused.code, 2, `${call}: ${shown(refused)}`);
      refusedOver(h.tree, refused.err, RECORD(h.tree));
      assert.deepEqual(kept(h.tree, [REVIEW, QUALITY]), before, call);
    }

    resolved(h.tree);
    const result = h.review();
    assert.equal(result.code, ends, shown(result));
    assert.match(result.out, new RegExp(`^review a-one ${verdict}, recorded at `, 'm'));
    assert.match(ledger(h.tree), new RegExp(`review: ${verdict}\\n(?:.*\\n)*?\\s+review_misses: ${verdict === 'fix' ? 1 : 0}\\n`));
    assert.equal(git(h.tree, ['status', '--porcelain']), '');
  });
}

test('a fold given up after the refusal leaves the review to record', () => {
  const h = host();
  assert.equal(h.review().code, 3);
  write(h.tree, REVIEW, CLEAN);
  write(h.tree, QUALITY, QCLEAN);
  conflicted(h.fixture, h.tree);
  assert.equal(h.review().code, 2);
  git(h.tree, ['merge', '--abort']);
  assert.deepEqual([read(h.tree, REVIEW), read(h.tree, QUALITY)], [CLEAN, QCLEAN]);
  const result = h.review();
  assert.equal(result.code, 0, shown(result));
});

test('a detached record refuses at the start, and one whose turn comes over an open fold ends in the refusal', () => {
  const h = host();
  assert.equal(h.review().code, 3);
  write(h.tree, REVIEW, CLEAN);
  write(h.tree, QUALITY, QCLEAN);
  conflicted(h.fixture, h.tree);
  const before = kept(h.tree, [REVIEW, QUALITY]);

  const started = h.review(['--detach']);
  assert.equal(started.code, 2, shown(started));
  refusedOver(h.tree, started.err, RECORD(h.tree));
  assert.equal(h.at(['review', '--item', 'a-one', '--wait']).err.includes('[NO_RECORD_JOB]'), true, 'no job was started');

  // The fold opened after the detach, while the job waited for its turn.
  const { refused } = JSON.parse(h.review(['--job']).out);
  assert.equal(refused.code, 'TREE_BUSY');
  refusedOver(h.tree, `ERROR [${refused.code}] ${refused.message}`, RECORD(h.tree));
  assert.deepEqual(kept(h.tree, [REVIEW, QUALITY]), before);

  resolved(h.tree);
  const again = h.review(['--detach', '--json']);
  assert.equal(again.code, 0, shown(again));
  const ended = h.at(['review', '--item', 'a-one', '--wait', '--minutes', '2']);
  assert.equal(ended.code, 0, shown(ended));
  assert.equal(jobs.alive(JSON.parse(again.out)), false);
});

test('a path left unmerged without a merge holds the record too', () => {
  const h = host();
  assert.equal(h.review().code, 3);
  write(h.tree, REVIEW, CLEAN);
  write(h.tree, QUALITY, QCLEAN);
  commit(h.tree, NOTE, 'ours\n');
  commit(h.fixture.root, NOTE, 'theirs\n');
  assert.throws(() => git(h.tree, ['cherry-pick', '--no-commit', 'main']));
  const before = kept(h.tree, [REVIEW, QUALITY]);
  const refused = h.review();
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, /^ERROR \[TREE_BUSY\] a merge is open in this tree, unmerged in docs\/note\.md, /m);
  assert.deepEqual(kept(h.tree, [REVIEW, QUALITY]), before);
});

test('a settle over an open fold writes nothing, and settles once the fold is committed', () => {
  const h = printed();
  assert.equal(recorded(h, contractFix('minor')).code, 2);
  turn(h, { 'src/a.ts': code(4) });
  verify(h);
  conflicted(h.fixture, h.tree);
  const before = kept(h.tree, [REVIEW, QUALITY]);
  // The step that settles names no reviewer.
  const settle = () => h.at(['review', '--item', 'a-one']);
  for (const call of ['the settle', 'the same call again']) {
    const refused = settle();
    assert.equal(refused.code, 2, `${call}: ${shown(refused)}`);
    refusedOver(h.tree, refused.err, `run\\.cjs review --item a-one --tree ${quoted(h.tree)}$`);
    assert.deepEqual(kept(h.tree, [REVIEW, QUALITY]), before, call);
  }
  resolved(h.tree);
  const result = settle();
  assert.equal(result.code, 0, shown(result));
  assert.match(result.out, /^review a-one settled at /m);
});

/** An intent whose review was dispatched, with a mutant for each criterion of a-one to run. */
function dispatched() {
  const fixture = mutantRepo();
  const tree = worktree(fixture, INTENT_TREE);
  write(tree, '.specs-inferno/intents/alpha/scan.yaml', 'lines: []\n');
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', 'scan']);
  assert.equal(run(fixture, ['review', '--tree', tree]).code, 3);
  return { fixture, tree };
}

/** A merge left open whose result is what HEAD holds, so git calls nothing in the tree changed. */
function openOnHead(tree) {
  git(tree, ['merge', '-q', '-s', 'ours', '--no-commit', git(tree, ['commit-tree', 'HEAD^{tree}', '-p', 'HEAD~1', '-m', 'a side'])]);
}

test('the intent review and the rerun of its survivors record nothing over an open fold, also one git calls no change', () => {
  const { fixture, tree } = dispatched();
  const named = (text, item = 'a-one') => text.replace(/criterion: (\d)/, `criterion: ${item}:$1`).replace(/ {4}says: .*\n/, '');
  const body = `verdict: clean\nmutants:\n${named(proposal(1))}${named(SURVIVES_TWO)}`;
  write(tree, INTENT_REVIEW, body);
  openOnHead(tree);
  const record = (...args) => run(fixture, ['review', '--tree', tree, ...args]);
  const over = (again) => new RegExp(`^ERROR \\[TREE_BUSY\\] the fold of ${git(tree, ['rev-parse', '--short', 'MERGE_HEAD'])} is open in this tree, ` +
    `so no commit .*commit it, then ${again}$`, 'm');
  const at = quoted(tree);
  const call = `run\\.cjs review --reviewer <agent-id> --detach --tree ${at}, then node \\S+run\\.cjs review --wait --tree ${at}`;
  for (const form of [[], ['--detach']]) {
    const refused = record('--reviewer', 'rev-1', ...form);
    assert.equal(refused.code, 2, shown(refused));
    assert.match(refused.err, over(call));
    assert.equal(read(tree, INTENT_REVIEW), body);
  }
  git(tree, ['merge', '--abort']);
  assert.equal(read(tree, INTENT_REVIEW), body);
  const fix = record('--reviewer', 'rev-1');
  assert.equal(fix.code, 2, shown(fix));
  assert.match(fix.out, /^intent review fix, recorded at /m);

  openOnHead(tree);
  const before = kept(tree, [INTENT_REVIEW]);
  const rerun = record('--rerun', 'survivors');
  assert.equal(rerun.code, 2, shown(rerun));
  assert.match(rerun.err, over(`run\\.cjs review --tree ${at} --rerun survivors`));
  assert.deepEqual(kept(tree, [INTENT_REVIEW]), before);
  git(tree, ['merge', '--abort']);
  const ran = record('--rerun', 'survivors');
  assert.match(ran.out, /^intent review fix, recorded at /m, shown(ran));
});

test('a call that records nothing still prints over an open fold: the wait, the green lines and the review owed', () => {
  const h = host();
  conflicted(h.fixture, h.tree);
  const owed = h.at(['review', '--item', 'a-one']);
  assert.equal(owed.code, 3, shown(owed));
  assert.equal(h.at(['review', '--item', 'a-one', '--green']).code, 0);
  assert.match(h.at(['review', '--item', 'a-one', '--wait']).err, /\[NO_RECORD_JOB\]/);
});
