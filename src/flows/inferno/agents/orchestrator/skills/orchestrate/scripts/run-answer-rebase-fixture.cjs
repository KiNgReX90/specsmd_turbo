'use strict';

// The way of an item that waits for days before it lands, for what its test put back is held against (run-answer-read-fixture.cjs): what the branch did
// before the item began, and a rebase of it on a base that moved.

const assert = require('node:assert/strict');

const { CART, PLAIN, back, over, text } = require('./run-answer-read-fixture.cjs');
const { write } = require('./run-attribution-fixture.cjs');
const { baseTree, onBase } = require('./run-fold-fixture.cjs');

/** The file with a running test that waits for its shop, and does `more`. */
const sells = (...more) => text(...over("test('sells', ()", 'opens(shop);', 'waits(1);', 'pays(1);', ...more), PLAIN);
/** The file as item a leaves it: that test by another name, with two of its steps or, for an answer, one, and the test put back with the step `said`. */
const leftBy = (steps, said) => text(...over("test('sells two', ()", ...steps), PLAIN, ...back('reads(desk);', said));
const [MOST, ONE] = [['opens(shop);', 'waits(1);', 'pays(2);'], ['opens(shop);']];
const OTHER = { 'web/other.js': 'module.exports = 2;\n' };

/** A commit of the branch where its test does `more`, with `how` it is made. */
const lands = (w, more, ...how) => {
  w.f.write(CART, sells(...more));
  w.f.git('commit', '-qam', 'an item landed', ...how);
};
/** The test gets a step in one commit and has it no more in the next. */
const forAWhile = (w, ...how) => [['waits(7);'], []].forEach((more) => lands(w, more, ...how));
/** One commit of the base with `files`, whose message ends with `said`. */
const onMain = (w, files, said = 'for all') => {
  for (const [file, body] of Object.entries(files)) write(baseTree(w.f), file, body);
  onBase(w.f, 'add', '-A');
  onBase(w.f, 'commit', '-qm', 'the base moved', '-m', said);
};
/** The branch on what the base has now, with the git call `how` before its name: none of its commits is one from before. */
const rebased = (w, ...how) => {
  const start = w.f.git('rev-parse', 'HEAD');
  onMain(w, OTHER);
  w.f.git(...(how.length > 0 ? how : ['rebase', '-q']), 'main');
  assert.notEqual(w.f.git('merge-base', 'HEAD', start), start);
};
/** A rebase that does `what`, `edit` or `drop`, with the commits `at` of its list, and where two sides changed a line takes what the branch says. */
const byHand = (what, ...at) => ['-c', `sequence.editor='${process.execPath}' -e 'const fs = require("node:fs"); const list = fs.readFileSync(process.argv[1], "utf8").split("\\n");` +
  ` for (const at of [${at}]) list[at - 1] = list[at - 1].replace("pick", "${what}"); fs.writeFileSync(process.argv[1], list.join("\\n"));'`, 'rebase', '-q', '-i', '-X', 'theirs'];
/** What stops an answer for a step of the test put back that a test lost. */
const lost = (step) => `not answered: "${step}"`;
const [ANSWERED, SEVEN] = ['answered: "', 'waits ( 7 )'];

module.exports = { ANSWERED, MOST, ONE, SEVEN, byHand, forAWhile, lands, leftBy, lost, onMain, rebased, sells };
