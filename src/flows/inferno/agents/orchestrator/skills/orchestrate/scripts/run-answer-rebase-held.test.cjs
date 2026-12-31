'use strict';

// A rebase, or a fold of the base, frees no step that ran since the item began and that its test put back says under the skip: through run.cjs, beside
// what run-answer-rebase.test.cjs shows to be freed.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { CART, PLAIN, answering, atWork, back, exits, over, text } = require('./run-answer-read-fixture.cjs');
const { foldRanges } = require('./run-fold.cjs');
const { onBase } = require('./run-fold-fixture.cjs');
const { commitsOver } = require('./run-test-commits.cjs');
const { ANSWERED, MOST, ONE, SEVEN, byHand, forAWhile, lands, leftBy, lost, rebased, onMain, sells } = require('./run-answer-rebase-fixture.cjs');

test('a step that ran since the item began is held after a merge of the base and after a rebase, on its own branch or on one that was merged in', (t) => {
  const aside = (w) => {
    w.f.git('checkout', '-q', '-b', 'side');
    forAWhile(w);
    lands(w, ['pays(3);']);
    w.f.git('checkout', '-q', 'intent');
    w.f.git('merge', '-q', '--no-ff', '--no-edit', 'side');
  };
  const by = (item) => (w) => forAWhile(w, '-m', `Item: ${item}`);
  for (const [goes, config] of [[by('a')], [by('b')], [aside], [aside, '  landings:\n    - side\n']]) {
    const w = atWork(t, { config });
    lands(w, []);
    const dispatch = w.f.start('--item', 'a');
    goes(w);
    w.f.write(CART, leftBy(MOST, 'waits(7);'));
    w.f.accepted(dispatch, [CART]);
    w.lands();
    onMain(w, { 'web/more.js': 'module.exports = 3;\n' });
    w.f.git('merge', '-q', '--no-edit', 'main');
    exits(w.verify(), 2, 'switched off: ');
    exits(w.verify(...answering()), 2, lost(SEVEN));
    rebased(w);
    exits(w.verify(), 2, `its step "${SEVEN}" came back`);
    exits(w.verify(...answering()), 2, lost(SEVEN));
  }
});

test('of the commits that a merge of the base brought, one that names the item left a state to hold it to, and no other did', (t) => {
  const { f } = atWork(t);
  const from = f.git('rev-parse', 'HEAD');
  const file = 'web/late.test.js';
  const [ours] = ['Item: a', 'Item: b', 'no trailer'].map((said, at) => {
    onMain({ f }, { [file]: `test('late', () => { waits(${at}); });\n` }, said);
    return onBase(f, 'rev-parse', 'HEAD');
  });
  f.git('merge', '-q', '--no-edit', 'main');
  const { commitsOf, statesOf } = commitsOver({ git: (args) => f.git(...args), from, items: ['a'], ranges: foldRanges(f.root, from, 'main') });
  assert.deepEqual([commitsOf(file).length, statesOf(file)], [3, [ours]]);
});

test('the state that a commit of the branch was made on counts with it, a merge by its own state, and a first commit was made on none', (t) => {
  const { f } = atWork(t);
  const from = f.git('rev-parse', 'HEAD');
  const file = 'web/late.test.js';
  const late = (at) => {
    f.write(file, `test('late', () => { waits(${at}); });\n`);
    f.git('add', '-A', 'web');
    f.git('commit', '-qm', 'a change');
    return f.git('rev-parse', 'HEAD');
  };
  f.git('checkout', '-q', '--orphan', 'aside');
  const first = late(1);
  f.git('checkout', '-q', 'intent');
  f.git('merge', '-q', '--no-edit', '--allow-unrelated-histories', '-X', 'ours', 'aside');
  const merge = f.git('rev-parse', 'HEAD');
  const next = late(2);
  const { statesOf } = commitsOver({ git: (args) => f.git(...args), from, items: ['a'], ranges: [] });
  assert.deepEqual(statesOf(file), [next, merge, first]);
});

test('a commit from before the item that a rebase changed counts as since it began, and what the start had is held as well', (t) => {
  for (const [said, more, step, before] of [['waits(1);', null, 'waits ( 1 )', 2], ['waits(7);', ['waits(7);'], SEVEN, 0]]) {
    const w = atWork(t);
    lands(w, []);
    w.leaves({ [CART]: leftBy(ONE, said) });
    exits(w.verify(...answering()), before);
    w.lands();
    const now = w.f.git('show', `HEAD:${CART}`);
    // The third commit of the branch is the last from before the item.
    rebased(w, ...byHand('edit', 3));
    w.f.write(CART, more ? sells(...more) : text(...over("test('sells', ()", 'opens(shop);', 'pays(1);'), PLAIN));
    w.f.git('commit', '-qa', '--amend', '--no-edit');
    w.f.git('-c', 'core.editor=true', 'rebase', '--continue');
    assert.equal(w.f.git('show', `HEAD:${CART}`), now);
    exits(w.verify(...answering()), 2, lost(step));
  }
});

test('of two commits of one writer in one second the one from after the start stays since the start', (t) => {
  const AT = '--date=2026-01-02T03:04:05Z';
  const before = (w) => {
    lands(w, [], AT);
    forAWhile(w, AT);
  };
  // The same lines in both, the same where the rebase leaves out those from before and the later ones name the item, and other lines where it leaves out the one from before.
  for (const [goes, named, how] of [[before, [], ['rebase', '-q']], [before, ['-m', 'Item: a'], byHand('drop', 4, 5)], [(w) => lands(w, ['pays(3);'], AT), [], byHand('drop', 3)]]) {
    const w = atWork(t);
    goes(w);
    const from = w.f.git('rev-parse', 'HEAD');
    const dispatch = w.f.start('--item', 'a');
    forAWhile(w, ...named, AT);
    w.f.write(CART, leftBy(MOST, 'waits(7);'));
    w.f.accepted(dispatch, [CART]);
    exits(w.verify(...answering()), 2, lost(SEVEN));
    w.lands();
    rebased(w, ...how);
    exits(w.verify(...answering()), 2, lost(SEVEN));
    const { commitsOf } = commitsOver({ git: (args) => w.f.git(...args), from, items: ['a'], ranges: [] });
    assert.deepEqual(commitsOf(CART).map(({ sha }) => sha), w.f.git('rev-list', '-3', 'HEAD').split('\n'));
  }
});

test('a step of a commit from before the item that is picked again since is held where a rebase drops the first of the two', (t) => {
  const w = atWork(t);
  lands(w, []);
  forAWhile(w);
  const dispatch = w.f.start('--item', 'a');
  w.f.git('cherry-pick', 'HEAD^');
  w.f.write(CART, leftBy(MOST, 'waits(7);'));
  w.f.accepted(dispatch, [CART]);
  exits(w.verify(...answering()), 2, lost(SEVEN));
  w.lands();
  rebased(w, ...byHand('drop', 4, 5));
  exits(w.verify(), 2, `its step "${SEVEN}" came back`);
  exits(w.verify(...answering()), 2, lost(SEVEN));
});

test('a step that a fold brought and the item took out is held after a next fold, where the base dropped it too', (t) => {
  const w = atWork(t);
  // The base has the running test and the skipped one; the branch took the skipped one out before the item.
  const beside = (name, steps, ...put) => text(PLAIN, '', '// the rest', '', ...over(`test('${name}', ()`, ...steps), '', '// the end', '', ...put);
  const [HAD, LEFT] = [['opens(shop);', 'waits(1);', 'pays(1);'], ['sells two', MOST]];
  const folds = (...more) => {
    onMain(w, { [CART]: beside('sells', [...HAD, ...more], ...back('read();')) });
    w.f.git('merge', '-q', '--no-edit', '-X', 'ours', 'main');
  };
  folds();
  w.f.write(CART, beside('sells', HAD));
  w.f.git('commit', '-qam', 'an item landed');
  const dispatch = w.f.start('--item', 'a');
  folds('waits(7);');
  assert.equal(w.f.git('show', `HEAD:${CART}`), beside('sells', [...HAD, 'waits(7);']).trim());
  w.f.write(CART, beside(...LEFT));
  w.f.git('commit', '-qam', 'item a', '-m', 'Item: a');
  folds();
  w.f.write(CART, beside(...LEFT, ...back('read();', 'waits(7);')));
  w.f.accepted(dispatch, [CART]);
  exits(w.verify(), 2, `its step "${SEVEN}" came back`);
  exits(w.verify(...answering()), 2, lost(SEVEN));
});

test('where the history from before the start is gone each commit of a rebased branch counts as since it', (t) => {
  const w = atWork(t);
  forAWhile(w);
  w.leaves({ [CART]: leftBy(ONE, 'waits(7);') });
  exits(w.verify(...answering()), 0, ANSWERED);
  const parent = w.f.git('rev-parse', 'HEAD^');
  w.lands();
  rebased(w);
  fs.rmSync(path.join(w.f.root, '.git/objects', parent.slice(0, 2), parent.slice(2)));
  exits(w.verify(...answering()), 2, lost(SEVEN));
});
