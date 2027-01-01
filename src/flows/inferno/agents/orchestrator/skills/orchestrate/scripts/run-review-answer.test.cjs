'use strict';

// What answers a fix review on record: only a commit of the item itself made after that record, or a
// builder that found nothing left to change. A change made before the record, a peer's commit, a
// rewrite that moved no byte and a fold of the base answer nothing: the finding is open still, so it
// goes to its builder first, it settles on none of them and it counts no second miss. In an intent under
// the new rules (run-rules.cjs) neither does a change of the plan alone: nobody touched the code.

const assert = require('node:assert/strict');
const test = require('node:test');

const { RULED, STATE, git, write } = require('./review-fixture.cjs');
const { loggedPast } = require('./run-attribution-fixture.cjs');
const { GUARD, SPEC, WHY, accept, code, commitAll, dated, field, folded, logged, open, peer, printed, recorded, specChanged, turn, verify } = require('./run-review-answer-fixture.cjs');
const { CLEAN, contractFix, ledger, shown } = require('./run-review-quality-fixture.cjs');

const BRIEF = '.specs-inferno/intents/alpha/brief.md';
/** A serious finding on the code, and one on the file `file` of the plan, each with `also` under it. */
const onCode = (also = '') => `${contractFix('major')}    ground: check\n${also}`;
const onPlan = (also = '', file = SPEC, evidence = 'it promises every value there is', ground = 'plan') => '  - criterion: AC1 the value reads two\n' +
  `    file: ${file}\n    line: 1\n    evidence: ${evidence}\n    fix: name the values\n    severity: major\n    ground: ${ground}\n${also}`;
const REPEAT = '    repeat: true\n';
const PLAN = /^review a-one fix, recorded at [0-9a-f]+ \((\w+), (\d) miss(?:es)?\), plan reading, no miss$/m;
/** a-one of an intent under the new rules, or of `state`, sent back at `AT` over its code and its spec. */
const AT = '2026-10-01T00:00:00Z';
function sentBack({ body = onCode() + onPlan(), state = RULED, files = {} } = {}) {
  const h = printed(files, { state });
  const first = recorded(h, body);
  assert.equal(first.code, 2, shown(first));
  assert.deepEqual([field(h, 'review_misses'), field(h, 'review_tier')], ['1', 'cheap']);
  dated(h, AT);
  return h;
}
/** The delta after a change, printed and recorded with `body`. */
function readAgain(h, body) {
  const owed = h.review();
  assert.equal(owed.code, 3, shown(owed));
  const result = recorded(h, body);
  assert.equal(result.code, 2, shown(result));
  return result;
}
const counted = (h) => ['review_misses', 'review_tier', 'review_weight'].map((key) => field(h, key));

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

test('a reading of a change to the spec alone counts no miss and keeps the tier, and its findings stay open', () => {
  const h = sentBack();
  specChanged(h);
  const result = readAgain(h, onCode() + onPlan());
  assert.deepEqual(counted(h), ['1', 'cheap', 'serious']);
  assert.deepEqual(PLAN.exec(result.out).slice(1), ['cheap', '1'], result.out);
  assert.equal(field(h, 'reviewed_at'), AT, 'the round is the one it was');
  assert.match(result.out, /^next strong /m, 'and the ladder names the actor it named');
  assert.match(ledger(h.tree), new RegExp(`review_commit: ${git(h.tree, ['rev-parse', 'HEAD~1'])}`), 'while it read the spec as it stands');
  // The next text of it answers the finding on the plan, which that reading closes. The correction of the code is the second try.
  specChanged(h);
  assert.match(readAgain(h, onCode()).out, PLAN);
  assert.doesNotMatch(h.at(['frontier', 'alpha']).out, /a-one\.md, which no builder may edit/);
  turn(h, { 'src/a.ts': code(4) }, { why: WHY });
  const next = readAgain(h, onCode());
  assert.deepEqual(counted(h), ['2', 'strong', 'serious']);
  assert.doesNotMatch(next.out, /plan reading/);
});

test('a change of the plan beside one of the code, and a builder that found nothing to change, are a try', () => {
  const beside = sentBack();
  write(beside.tree, 'src/a.ts', code(4));
  specChanged(beside);
  assert.doesNotMatch(readAgain(beside, onCode() + onPlan()).out, /plan reading/);
  assert.equal(field(beside, 'review_misses'), '2');
  const nothing = sentBack({ body: onCode() + onPlan('', SPEC, 'it says another thing', 'check') });
  turn(nothing, {}, { why: WHY });
  specChanged(nothing);
  readAgain(nothing, onCode());
  assert.equal(field(nothing, 'review_misses'), '2');
});

test('an intent planned before the rules counts a reading of its spec as it did', () => {
  const h = sentBack({ state: STATE });
  specChanged(h);
  assert.doesNotMatch(readAgain(h, onCode() + onPlan()).out, /plan reading/);
  assert.deepEqual(counted(h), ['2', 'strong', 'serious']);
  assert.notEqual(field(h, 'reviewed_at'), AT);
  // Where its review never named the spec nothing tried the finding, and the record says no more than it did.
  const unnamed = sentBack({ state: STATE, body: onCode() });
  specChanged(unnamed);
  assert.doesNotMatch(recorded(unnamed, onCode()).out, /plan reading/);
  assert.equal(field(unnamed, 'review_misses'), '1');
  assert.notEqual(field(unnamed, 'reviewed_at'), AT);
});

test('findings that the new text of the spec answers are closed by its reading, which is a clean review of its own', () => {
  const h = sentBack({ body: onPlan().replace(/^/, `${CLEAN.replace('clean', 'fix')}findings:\n`) });
  specChanged(h);
  const result = recorded(h, CLEAN);
  assert.equal(result.code, 0, shown(result));
  assert.match(result.out, /^review a-one clean, recorded at [0-9a-f]+ \(cheap, 1 miss\)/m);
  assert.doesNotMatch(result.out, /plan reading/);
  assert.equal(field(h, 'review'), 'clean');
  assert.notEqual(field(h, 'reviewed_at'), AT);
});

test('a new finding on the new text of the spec is no miss, and goes to no builder', () => {
  const h = sentBack();
  specChanged(h);
  const result = readAgain(h, `${CLEAN.replace('clean', 'fix')}findings:\n${onPlan('', SPEC, 'the new line promises every day')}`);
  assert.match(result.out, PLAN);
  assert.equal(field(h, 'review_misses'), '1');
  assert.match(result.out, /^next orchestrator: a finding says that \S+a-one\.md:\d+ promises over a set without an end: .*That commit is the whole correction/m);
  assert.doesNotMatch(result.out, /builder of a-one|^next (?!orchestrator)|dispatch-log/m);
});

test('a change of the brief, or of the spec of another item the review names, is a reading of the plan, and a peer\'s is not', () => {
  const other = SPEC.replace('a-one', 'a-two');
  for (const [file, message, plan, named = true] of [
    [BRIEF, 'the brief', true], [other, 'the spec of the peer', true], [BRIEF, 'the brief\n\nItem: a-one', true], [SPEC, 'by the peer\n\nItem: a-two', false],
    [BRIEF, 'the brief, unnamed', true, false], [SPEC, 'the spec, unnamed', true, false], [other, 'a spec nobody named', false, false],
  ]) {
    // Ground plan names the spec of the item itself or the brief, so the one on a peer's spec names its check.
    const body = onCode() + (named ? onPlan('', file, 'it says another thing', file === other ? 'check' : 'plan') : '');
    const h = sentBack({ body });
    write(h.tree, file, `${git(h.tree, ['show', `HEAD:${file}`]).replace(/^(# .*)$/m, '$1\n\nOne more line.')}\n`);
    commitAll(h.tree, message);
    const result = recorded(h, body);
    assert.equal(field(h, 'review_misses'), '1', message);
    assert.equal(PLAN.test(result.out), plan, `${message}: ${result.out}`);
    assert.equal(field(h, 'reviewed_at') === AT, plan, `${message}: ${shown(result)}`);
  }
});

test('a finding on the plan that comes back over its own change goes to the oracle, and one on the code that nobody tried does not', () => {
  const code1 = sentBack();
  specChanged(code1);
  assert.match(readAgain(code1, onCode(REPEAT)).out, /^next strong /m);
  assert.deepEqual([...counted(code1), field(code1, 'reviewed_at')], ['1', 'cheap', 'serious', AT]);
  const plan = sentBack();
  specChanged(plan);
  const result = readAgain(plan, onCode() + onPlan(REPEAT));
  assert.match(result.out, PLAN);
  assert.match(result.out, /^next oracle /m);
  assert.deepEqual(counted(plan), ['1', 'cheap', 'repeat']);
  assert.notEqual(field(plan, 'reviewed_at'), AT, 'so an ask before it counts for none');
});

test('the decision of an oracle stands over the reading of it: no second ask, and the builder goes out', () => {
  const h = sentBack({ body: onCode() });
  turn(h, { 'src/a.ts': code(4) }, { why: WHY });
  const again = readAgain(h, onCode(REPEAT) + onPlan());
  assert.match(again.out, /^next oracle /m);
  dated(h, AT);
  assert.equal(h.at(['dispatch-log', 'alpha', '--item', 'a-one', '--tier', 'oracle']).code, 0);
  const spec = `${git(h.tree, ['show', `HEAD:${SPEC}`])}\n`;
  write(h.tree, SPEC, spec.replace('## Execution Manifest', '## Acceptance Criteria\n\n- [ ] The value reads the two of the list\n\n## Execution Manifest'));
  commitAll(h.tree, 'the decision');
  const result = readAgain(h, onCode(REPEAT));
  assert.match(result.out, PLAN);
  assert.deepEqual([...counted(h), field(h, 'reviewed_at')], ['2', 'strong', 'repeat', AT]);
  const sent = h.at(['dispatch-log', 'alpha', '--item', 'a-one', '--tier', 'strong', '--agent', 'b']);
  assert.equal(sent.code, 0, shown(sent));
});
