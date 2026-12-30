'use strict';

// What was done before an item began is held against none of its tests put back once its branch is rebased, nor is what the base had for a while
// between two folds: through run.cjs. What stays held is in run-answer-rebase-held.test.cjs.

const test = require('node:test');

const { CART, LANDS, PLAIN, SHOP, answering, atWork, back, exits, over, text } = require('./run-answer-read-fixture.cjs');
const { ANSWERED, MOST, ONE, forAWhile, leftBy, onMain, rebased } = require('./run-answer-rebase-fixture.cjs');

test('an answer lasts over a rebase, and is taken anew after it, where a step was dropped before the item began', (t) => {
  const w = atWork(t);
  forAWhile(w);
  w.leaves({ [CART]: leftBy(ONE, 'waits(7);') });
  exits(w.verify(...answering()), 0, ANSWERED);
  w.lands();
  rebased(w);
  exits(w.verify(), 0, ANSWERED);
  exits(w.verify(...answering()), 0, ANSWERED);
});

test('an answer lasts over a rebase that meets a conflict in another file of a commit from before the item', (t) => {
  const w = atWork(t);
  w.f.write(SHOP, 'module.exports = 5;\n');
  forAWhile(w);
  w.leaves({ [CART]: leftBy(ONE, 'waits(7);') });
  exits(w.verify(...answering()), 0, ANSWERED);
  w.lands();
  onMain(w, { [SHOP]: 'module.exports = 9;\n' });
  rebased(w, 'rebase', '-q', '-X', 'theirs');
  exits(w.verify(), 0, ANSWERED);
});

test('a test put back that needs no answer needs none after a rebase', (t) => {
  const w = atWork(t);
  forAWhile(w);
  w.leaves({ [CART]: leftBy(MOST, 'waits(7);') });
  exits(w.verify(), 0);
  w.lands();
  rebased(w);
  exits(w.verify(), 0);
});

/** Rows that keep what the base changes in the file apart from what the item does there, with a test that does `row`. */
const last = (row = 'plain();') => ['', '// the rest', '', `test('last', () => { ${row} });`, '', '// the end', ''];
/** An item whose tree has such rows and runs `steps`, and the base with a commit for each of the `rows` it has there. */
function besideBase(t, steps) {
  const w = atWork(t);
  const moves = (...rows) => rows.forEach((row) => onMain(w, { [CART]: text(PLAIN, ...last(row), ...back('read();')) }));
  moves('plain();');
  w.f.git('merge', '-q', '--no-edit', '-X', 'ours', 'main');
  const now = (put) => text(...put[0], PLAIN, ...last(), ...put[1]);
  w.f.write(CART, now([over("test('sells', ()", 'opens(shop);', 'waits(1);', 'pays(1);'), []]));
  w.f.land('web');
  w.leaves({ [CART]: now([over("test('sells two', ()", ...steps), back('reads(desk);', 'waits(7);')]) });
  return { w, moves };
}
const FOR_A_WHILE = ['plain(); waits(7);', 'plain(2);'];

test('a step that the base had for a while is held against no test put back once the base is merged in', (t) => {
  for (const [steps, answer, said] of [[ONE, answering(), ANSWERED], [MOST, [], undefined]]) {
    const { w, moves } = besideBase(t, steps);
    exits(w.verify(...answer), 0, said);
    w.lands();
    moves(...FOR_A_WHILE);
    w.f.git('merge', '-q', '--no-edit', 'main');
    exits(w.verify(), 0, said);
    exits(w.verify(...answer), 0, said);
  }
});

test('an answer lasts over a fold by integrate of a base that had a step for a while', (t) => {
  const { w, moves } = besideBase(t, ONE);
  exits(w.verify(...answering()), 0, ANSWERED);
  w.lands();
  exits(w.reviewed(), 0, LANDS);
  moves(...FOR_A_WHILE);
  exits(w.integrate(), 0, 'folded main into');
  exits(w.verify(), 0, ANSWERED);
});
