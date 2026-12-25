'use strict';

// A review says what it read by a commit, and every reader of what changed since walks from it. In a clone that
// does not hold it, as a fresh one of a branch whose history was rewritten, that walk came back empty: a clean
// review stood, and the item landed over a later change of its own that no review had read. Such a review is
// owed now, whatever it says, and names the commit that is missing. So is an intent review that says fix: the
// commit that corrects the brief or a spec alone moves no hash, and the review printed its old finding for ever.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { git, nextReviewer, run, write } = require('./review-fixture.cjs');
const { OTHER, commitAll, field, printed, recorded, turn, verify } = require('./run-review-answer-fixture.cjs');
const { INTENT_REVIEW, caughtTree } = require('./run-review-mutants-fixture.cjs');
const { CLEAN, QCLEAN, QUALITY, REVIEW, contractFix, shown } = require('./run-review-quality-fixture.cjs');

const STATE = '.specs-inferno/state.yaml';
const BRIEF = '.specs-inferno/intents/alpha/brief.md';
const LOST = (commit) => `this clone does not hold ${commit.slice(0, 7)}, the commit its last review read, so nothing tells what changed since`;

/** The run gone on in a fresh clone of its branch, after a rewrite of its messages when `rewritten`; its caller and its commits as in the first. */
function cloned(h, rewritten) {
  if (rewritten) git(h.tree, ['filter-branch', '-f', '--msg-filter', 'cat; echo; echo Reworded', 'main..HEAD']);
  const clone = path.join(path.dirname(h.fixture.root), 'clone');
  git(h.fixture.root, ['clone', '-q', '--no-local', '--branch', git(h.tree, ['rev-parse', '--abbrev-ref', 'HEAD']), h.tree, clone]);
  git(clone, ['config', 'user.email', 'fixture@example.test']);
  git(clone, ['config', 'user.name', 'Fixture']);
  return { clone, at: (...args) => run(h.fixture, [...args, '--tree', clone], clone) };
}

test('a clean review whose commit a fresh clone lacks owes the review, and one it holds goes on as before', () => {
  for (const rewritten of [true, false]) {
    const h = printed();
    assert.equal(recorded(h, CLEAN).code, 0);
    const read = field(h, 'review_commit');
    const { clone, at } = cloned(h, rewritten);
    const step = at('review', '--item', 'a-one');
    assert.equal(step.code, rewritten ? 3 : 0, shown(step));
    if (!rewritten) {
      assert.match(step.out, /^review a-one clean for the current files /m);
      continue;
    }
    assert.ok(step.out.startsWith(`review owed for a-one: ${LOST(read)}\n`), shown(step));
    // Its reviewer reads the item whole: no range says less.
    assert.match(step.out, /^ {2}range \S+ paths src\/a\.ts .*src\/a2\.test\.ts/m);
    const landing = at('integrate', '--item', 'a-one');
    assert.equal(landing.code, 3, shown(landing));
    assert.ok(landing.err.includes(`a-one: ${LOST(read)}, run run.cjs review --item a-one --tree ${clone}`), shown(landing));

    write(clone, REVIEW, CLEAN);
    write(clone, QUALITY, QCLEAN);
    const again = at('review', '--item', 'a-one', '--reviewer', 'rev-9', '--quality-reviewer', 'rev-q-9');
    assert.equal(again.code, 0, shown(again));
    assert.equal(at('review', '--item', 'a-one').code, 0, 'the record names a commit this clone holds');
  }
});

test('a rewrite in the clone that made it leaves the commit there, and the review stands', () => {
  const h = printed();
  assert.equal(recorded(h, CLEAN).code, 0);
  git(h.tree, ['filter-branch', '-f', '--msg-filter', 'cat; echo; echo Reworded', 'main..HEAD']);
  assert.equal(h.review().code, 0);
  write(h.tree, OTHER, '// the item, late\n');
  commitAll(h.tree, 'late\n\nItem: a-one');
  const owed = h.review();
  assert.equal(owed.code, 3, shown(owed));
  assert.match(owed.out, /^review owed for a-one: src\/a2\.test\.ts changed since the last review, which does not list it$/m);
});

test('a settled review and a fix review nobody answered owe it the same way', () => {
  for (const settled of [true, false]) {
    const h = printed();
    assert.equal(recorded(h, contractFix(settled ? 'minor' : 'major')).code, 2);
    if (settled) {
      turn(h, { 'src/a.ts': 'export const a = 5;\n' });
      verify(h);
      assert.match(h.review().out, /^review a-one settled at /m);
    }
    const file = path.join(h.tree, STATE);
    write(h.tree, STATE, fs.readFileSync(file, 'utf8').replace(/review_commit: [0-9a-f]+/, `review_commit: ${'d'.repeat(40)}`));
    commitAll(h.tree, 'a ledger whose review commit this clone lacks');
    const owed = h.review();
    assert.equal(owed.code, 3, shown(owed));
    assert.ok(owed.out.startsWith(`review owed for a-one: ${LOST('d'.repeat(40))}\n`), shown(owed));
  }
});

/** An intent worktree whose recorded intent review says fix over the brief alone. */
function briefFinding() {
  const h = caughtTree();
  assert.equal(run(h.fixture, ['review', '--tree', h.tree]).code, 3);
  write(h.tree, INTENT_REVIEW, `verdict: fix\nfindings:\n  - criterion: SC-1\n    file: ${BRIEF}\n    line: 1\n    evidence: the brief names no amount\n` +
    '    fix: say it\n    severity: major\n    owner: a-one\n');
  const recorded = run(h.fixture, ['review', '--tree', h.tree, '--reviewer', nextReviewer(h.tree)]);
  assert.equal(recorded.code, 2, shown(recorded));
  return { ...h, read: /^commit: (\S+)$/m.exec(fs.readFileSync(path.join(h.tree, INTENT_REVIEW), 'utf8'))[1] };
}

test('an intent fix review whose commit a fresh clone lacks is owed once the brief it names is corrected, as in a clone that holds it', () => {
  for (const rewritten of [true, false]) {
    const h = briefFinding();
    const { clone, at } = cloned(h, rewritten);
    write(clone, BRIEF, `${fs.readFileSync(path.join(clone, BRIEF), 'utf8')}\nA gift card holds 10 to 500.\n`);
    commitAll(clone, 'the brief says it');
    const owed = at('review');
    assert.equal(owed.code, 3, shown(owed));
    const why = rewritten ? LOST(h.read) : `${BRIEF}, which a finding names, changed since the review read it at ${h.read.slice(0, 7)}`;
    assert.ok(owed.out.startsWith(`intent review owed for alpha: ${why}\n`), shown(owed));

    write(clone, INTENT_REVIEW, 'verdict: clean\n');
    const again = at('review', '--reviewer', nextReviewer(clone));
    assert.equal(again.code, 0, shown(again));
    assert.match(at('review').out, /^intent review clean for the current tree /m, 'the record names a commit this clone holds');
  }
});
