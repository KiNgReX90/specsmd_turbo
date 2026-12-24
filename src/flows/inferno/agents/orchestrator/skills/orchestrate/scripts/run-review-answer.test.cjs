'use strict';

// What answers a fix review on record: only a commit of the item itself made after that record, or a
// builder that found nothing left to change. A change made before the record, a peer's commit, a
// rewrite that moved no byte and a fold of the base answer nothing: the finding is open still, so it
// goes to its builder first, it settles on none of them and it counts no second miss.

const assert = require('node:assert/strict');
const test = require('node:test');

const { git, write } = require('./review-fixture.cjs');
const { loggedPast } = require('./run-attribution-fixture.cjs');
const { GUARD, WHY, accept, code, commitAll, field, folded, logged, open, peer, printed, recorded, turn, verify } = require('./run-review-answer-fixture.cjs');
const { CLEAN, contractFix, shown } = require('./run-review-quality-fixture.cjs');

test('a correction made after the record settles a minor-only fix', () => {
  const h = printed();
  assert.equal(recorded(h, contractFix('minor')).code, 2);
  turn(h, { 'src/a.ts': code(4) });
  verify(h);
  assert.equal(h.review().code, 0);
  assert.equal(field(h, 'review'), 'settled');
});

test('a commit of the item its reviewers never read, made before the record, settles nothing and owes the delta', () => {
  const h = printed();
  turn(h, { [GUARD]: 'export const guard = 1;\n' }, { granted: [GUARD], why: WHY });
  verify(h);
  assert.match(recorded(h, contractFix('minor'), ['src/a.ts', GUARD]).out, /that change is read before a builder takes a finding$/m);
  const owed = h.review();
  assert.equal(owed.code, 3, shown(owed));
  assert.match(owed.out, new RegExp(`^review owed for a-one: ${GUARD} changed after its reviewer read it and before its record, so that change corrects no finding$`, 'm'));
  assert.equal(field(h, 'review'), 'fix');
  assert.equal(h.at(['integrate', '--item', 'a-one']).code, 3, 'and the item does not land');
});

test('an amend that adds only a trailer owes no review and settles nothing: the finding goes to its builder, and a kept byte is no second read', () => {
  const h = printed();
  const parent = git(h.tree, ['rev-parse', 'HEAD~1']);
  git(h.tree, ['commit', '-q', '--amend', '-m', 'a turn\n\nCases: TC-001\nItem: a-one']);
  const first = recorded(h, contractFix('minor'));
  assert.equal(first.code, 2, shown(first));
  assert.match(first.out, /^next cheap .* every finding is minor/m);
  assert.equal(field(h, 'review_commit'), parent, 'the stamp stays on a commit HEAD holds');
  open(h);
  // The same amend before a clean record leaves nothing unread.
  const clean = printed();
  git(clean.tree, ['commit', '-q', '--amend', '-m', 'a turn\n\nCases: TC-001\nItem: a-one']);
  assert.equal(recorded(clean, CLEAN).code, 0);
  assert.match(clean.review().out, /^review a-one clean for the current files /m);
  assert.equal(clean.at(['integrate', '--item', 'a-one']).code, 0);
});

test('the same amend with one byte changed owes the review', () => {
  const h = printed();
  write(h.tree, 'src/a.ts', code(3, 2));
  git(h.tree, ['commit', '-qa', '--amend', '-m', 'a turn\n\nCases: TC-001\nItem: a-one']);
  const first = recorded(h, contractFix('major'));
  assert.equal(first.code, 3, shown(first));
  assert.match(first.out, /that change is read before a builder takes a finding$/m);
  assert.doesNotMatch(first.out, /dispatch-log|^next /m, 'no builder is named before the change is read');
  assert.equal(h.review().code, 3);
});

test('an open finding an amended history records again counts no second miss', () => {
  const h = printed();
  git(h.tree, ['commit', '-q', '--amend', '-m', 'a turn\n\nCases: TC-001\nItem: a-one']);
  recorded(h, contractFix('major'));
  assert.deepEqual([field(h, 'review_misses'), field(h, 'review_tier')], ['1', 'cheap']);
  // The reviewers write the same findings anew with no commit and no dispatch between.
  const again = recorded(h, contractFix('major').replace('severity: major', 'severity: blocker'));
  assert.equal(again.code, 2, shown(again));
  assert.deepEqual([field(h, 'review_misses'), field(h, 'review_tier')], ['1', 'cheap']);
  assert.match(again.out, /^next strong /m, 'and the ladder names the actor it named');
});

test('after a peer\'s commit an open finding goes to its builder first, and the delta after it counts one miss', () => {
  const h = printed();
  recorded(h, contractFix('major'));
  peer(h);
  open(h);
  turn(h, { 'src/a.ts': code(4, 5) });
  const owed = h.review();
  assert.equal(owed.code, 3, 'the delta reads the correction and the peer\'s change');
  recorded(h, contractFix('major'));
  assert.equal(field(h, 'review_misses'), '2');
});

test('a peer\'s builder behind a chain dispatch of both items answers nothing of this one', () => {
  const h = printed();
  recorded(h, contractFix('major'));
  peer(h);
  loggedPast(h.tree, h.fixture.cache, 'a-one', 'a-two');
  open(h);
});

test('a peer\'s commit between the read and the record sends the finding to its builder, and the record says so', () => {
  const h = printed();
  peer(h);
  const first = recorded(h, contractFix('major'));
  assert.equal(first.code, 2, shown(first));
  assert.match(first.out, /^next strong /m);
  open(h);
});

test('a minor-only fix never settles over a peer\'s commit, before or after its own correction', () => {
  const h = printed();
  recorded(h, contractFix('minor'));
  peer(h);
  open(h);
  turn(h, { 'src/a.ts': code(4, 5) });
  const owed = h.review();
  assert.equal(owed.code, 3, shown(owed));
  assert.match(owed.out, /of a-two changed a file the review lists, and a settle takes only the warm builder's correction$/m);
});

test('the item\'s own change before the record owes the delta, and the finding it leaves open is no second miss, nor a repeat', () => {
  const h = printed();
  write(h.tree, 'src/a.ts', code(3, 7));
  git(h.tree, ['commit', '-qam', 'the item, while its reviewers read']);
  assert.equal(recorded(h, contractFix('major')).code, 3);
  assert.equal(h.review().code, 3);
  assert.equal(recorded(h, `${contractFix('major')}    repeat: true\n`).code, 2);
  assert.deepEqual([field(h, 'review_misses'), field(h, 'review_weight')], ['1', 'serious']);
});

test('a fold of the base on a listed file is no correction, and opens the delta once a builder found nothing left to change', () => {
  const h = printed();
  recorded(h, contractFix('minor'));
  folded(h);
  open(h);
  // A dispatch no builder takes tries nothing.
  accept(h, logged(h, '--no-builder'), []);
  open(h);
  // Nor does a builder that has not returned.
  const sent = logged(h, '--tier', 'cheap', '--agent', 'b');
  open(h);
  accept(h, sent, []);
  accept(h, logged(h, '--no-builder'), []);
  verify(h);
  const owed = h.review();
  assert.equal(owed.code, 3, shown(owed));
  assert.match(owed.out, /^review owed for a-one: the item changed since the last review, and its correction round changed nothing$/m);
});

test('a correction that comes in through a merge of the item\'s own branch is the item\'s', () => {
  const h = printed();
  assert.equal(recorded(h, contractFix('major')).code, 2);
  git(h.tree, ['checkout', '-q', '-b', 'inferno-item/alpha/a-one']);
  write(h.tree, 'src/a.ts', code(4));
  commitAll(h.tree, 'a correction\n\nItem: a-one');
  git(h.tree, ['checkout', '-q', '-']);
  git(h.tree, ['merge', '-q', '--no-ff', '--no-edit', 'inferno-item/alpha/a-one']);
  assert.match(h.review().out, /^verify-item owed for a-one before its review: |^review owed for a-one: /m);
});
