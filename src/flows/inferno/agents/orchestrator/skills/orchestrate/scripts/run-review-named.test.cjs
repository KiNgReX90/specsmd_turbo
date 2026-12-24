'use strict';

// A file a finding names is read as one the review lists: a spec whose fix no builder may make, and a
// code file outside `files`. A commit on neither answers nothing, and owes the delta when it is code.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { git, write } = require('./review-fixture.cjs');
const { OTHER, SPEC, code, field, folded, open, printed, recorded, specChanged, turn, verify } = require('./run-review-answer-fixture.cjs');
const { CLEAN, REVIEW, contractFix, ledger, shown } = require('./run-review-quality-fixture.cjs');

test('the spec a finding names is read: a minor one settles on the spec commit, a major one owes the delta', () => {
  for (const severity of ['minor', 'major']) {
    const h = printed();
    const first = recorded(h, contractFix(severity, SPEC, 3));
    assert.equal(first.code, 2);
    const next = first.out.split('\n').filter((line) => /^(next|first,) /.test(line));
    assert.equal(next.length, 1, shown(first));
    assert.match(next[0], new RegExp(`^next orchestrator: a finding asks to change ${SPEC}, which no builder may edit: commit that fix yourself, ` +
      'in one commit that changes no code, then run run\\.cjs review --item a-one --tree '));
    assert.equal(JSON.parse(h.review(['--json']).out).next.actor, 'orchestrator');
    specChanged(h);
    if (severity === 'minor') verify(h);
    const after = h.review();
    assert.equal(after.code, severity === 'minor' ? 0 : 3, shown(after));
    assert.doesNotMatch(after.out, /^next /m);
    if (severity === 'minor') {
      assert.equal(field(h, 'review'), 'settled');
      specChanged(h);
      folded(h);
      assert.equal(h.review().code, 0, 'the settle binds code and never the ledger, beside a fold too');
      continue;
    }
    assert.match(after.out, /paths .*work-items\/a-one\.md/);
    write(h.tree, REVIEW, `# still open\n${contractFix('major', SPEC, 3)}`);
    const waiting = h.review();
    assert.match(waiting.out, /^refusing to record .*\n.*reviewer-quality[^\n]*(?:\n {2}.*)*paths .*work-items\/a-one\.md/m, 'the lens sent again reads it too');
    assert.match(recorded(h, `# still open\n${contractFix('major', SPEC, 3)}`).out, /^review a-one fix, recorded at \S+ \(\S+ 2 misses\)$/m, 'the spec commit was a correction tried');
  }
});

test('a spec fix made before the record owes the delta, and one beside a finding in code is told to the orchestrator beside the builder', () => {
  const h = printed();
  specChanged(h);
  assert.match(recorded(h, contractFix('major', SPEC, 3)).out, /that change is read before a builder takes a finding$/m);
  assert.equal(h.review().code, 3);
  const both = printed();
  const first = recorded(both, `${contractFix('major', SPEC, 3)}${contractFix('major').split('findings:\n')[1]}`);
  assert.equal(first.code, 2, shown(first));
  assert.match(first.out, /^first, right before the strong builder .*\nnext strong .*\nnext orchestrator: a finding asks to change /m);
});

test('a commit of the spec no finding names answers nothing', () => {
  const h = printed();
  recorded(h, contractFix('major'));
  specChanged(h);
  const again = h.review();
  assert.equal(again.code, 2, shown(again));
  assert.match(again.out, /^review a-one fix for the current files /m);
  assert.equal(recorded(h, contractFix('major').replace('severity: major', 'severity: blocker')).code, 2);
  assert.equal(field(h, 'review_misses'), '1', 'nor does it try the finding');
});

test('the file a minor finding names outside `files` settles, and a later change of it re-owes the item', () => {
  const h = printed();
  recorded(h, contractFix('minor', OTHER));
  turn(h, { [OTHER]: '// u\n' });
  verify(h);
  assert.equal(h.review().code, 0);
  turn(h, { [OTHER]: '// changed after the settle\n' });
  const owed = h.review();
  assert.equal(owed.code, 3, shown(owed));
  assert.match(shown(h.at(['integrate', '--item', 'a-one'])), /a file it lists changed since its review/);
});

test('a correction in a file neither the list nor a finding names owes the delta', () => {
  const h = printed();
  recorded(h, contractFix('minor'));
  turn(h, { 'src/a.ts': code(4), [OTHER]: '// u\n' });
  verify(h);
  const owed = h.review();
  assert.equal(owed.code, 3, shown(owed));
  assert.match(owed.out, new RegExp(`the correction of the minor findings touches ${OTHER}, which the review does not list$`, 'm'));
});

test('a settle an earlier flow recorded, over the listed files alone, holds as it did', () => {
  const h = printed();
  recorded(h, contractFix('minor', OTHER));
  const { filesHash } = require('./run-review-hash.cjs');
  turn(h, { 'src/a.ts': code(4) });
  verify(h);
  assert.equal(h.review().code, 0);
  const state = path.join(h.tree, '.specs-inferno/state.yaml');
  write(h.tree, '.specs-inferno/state.yaml', fs.readFileSync(state, 'utf8').replace(/review_hash: \S+/, `review_hash: ${filesHash(h.tree, ['src/a.ts'])}`));
  git(h.tree, ['commit', '-qam', 'the ledger as the earlier flow wrote it']);
  assert.match(h.review().out, /^review a-one settled for the current files /m);
  assert.equal(h.at(['integrate', '--item', 'a-one']).code, 0);
});

test('a clean delta after the correction still lands the item', () => {
  const h = printed();
  recorded(h, contractFix('major'));
  turn(h, { 'src/a.ts': code(4) });
  verify(h);
  assert.equal(h.review().code, 3);
  assert.equal(recorded(h, CLEAN).code, 0);
  assert.equal(h.at(['integrate', '--item', 'a-one']).code, 0);
});
