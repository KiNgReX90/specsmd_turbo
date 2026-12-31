'use strict';

// What only may stand under the skip of a test put back (run-test-answer.cjs) reaches both readers of the item's review as the answer itself
// does (run-answer-read.cjs): also where it came in after they read that.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');

const { BOTH, CART, LANDS, SHOP, answering, atWork, exits, finding, given, owed } = require('./run-answer-read-fixture.cjs');
const { writeFile } = require('./test-write.cjs');

const HELP = 'web/helpers.js';
const placed = (line, step = 'waits ( page )', titles = ['sells'], file = HELP) => ({ at: { file, line }, step, tests: titles.map((title) => ({ file: CART, title })) });
/** The proof of item a as the weighing leaves it where it tells `may` with the answer. */
function tells(w, may) {
  const file = w.cached('item-proofs', 'alpha', 'a.json');
  const proof = JSON.parse(fs.readFileSync(file, 'utf8'));
  proof.tests_changed.guarded[0].answer.may = may;
  writeFile(file, JSON.stringify(proof));
}
/** Item a, answered, with `may` in its proof, and landed once both readers were given that. */
function read(t, may) {
  const w = atWork(t);
  w.works();
  w.lands();
  exits(w.verify(...answering()), 0);
  if (may) tells(w, may);
  const print = w.review();
  w.wrote(print, { files: [CART, SHOP] });
  exits(w.record(), 0, LANDS);
  return { w, print };
}

test('both readers get what may stand there after the tests to compare, and are asked nothing more once they had it', (t) => {
  const { w, print } = read(t, [placed(7), placed(9, 'reads ( 1 )', Array.from({ length: 12 }, (_, at) => `sells ${at}`))]);
  const lines = print.out.split('\n');
  const at = lines.findIndex((line) => line.startsWith('    gone: '));
  assert.match(lines[at + 1], /^ {4}Each step below only may be one/);
  assert.equal(lines[at + 2], `    may stand under that skip at ${HELP}:7: "waits ( page )", for 1 test that may have lost it: ${CART}: "sells"`);
  assert.ok(lines[at + 3].endsWith(`, and 2 more, told under may in the proof ${w.cached('item-proofs', 'alpha', 'a.json')}`), lines[at + 3]);
  assert.equal(lines.filter((line) => line === lines[at + 3]).length, 2, print.out);
  exits(w.review(), 0, 'review a clean for the current files');
  exits(w.integrate(), 0);
});

for (const [what, before, after] of [
  ['the first of an answer', null, [placed(7)]],
  ['at another step', [placed(7)], [placed(7), placed(9, 'reads ( 1 )')]],
  ['in another file', [placed(7)], [placed(7), placed(7, undefined, undefined, SHOP)]],
  ['of one more test', [placed(7)], [placed(7, undefined, ['sells', 'plain'])]],
  ['at one more place in the same words', [placed(7)], [placed(7), placed(12)]],
  ['another step in its place', [placed(7)], [placed(7, 'reads ( 1 )')]],
  ['in another file in its place', [placed(7)], [placed(7, undefined, undefined, SHOP)]],
  ['of another test in its place', [placed(7)], [placed(7, undefined, ['plain'])]],
]) test(`a step that may stand there since the readers had the answer is owed to both, and frees the item once they had it: ${what}`, (t) => {
  const { w } = read(t, before);
  tells(w, after);
  const print = owed(w, BOTH);
  assert.equal(print.out.split('\n').filter((line) => line.startsWith('    may stand under that skip at ')).length, 2 * after.length, print.out);
  w.wrote(print, { files: [CART, SHOP] });
  exits(w.record(), 0, LANDS);
  exits(w.integrate(), 0);
});

for (const [what, after] of [['at another line', [placed(31), placed(40, 'reads ( 1 )', ['sells', 'plain'])]], ['of fewer tests', [placed(7), placed(9, 'reads ( 1 )', ['plain'])]], ['of fewer places', [placed(7)]], ['at none', undefined]]) {
  test(`a step that both readers had is not owed again ${what}`, (t) => {
    const { w } = read(t, [placed(7), placed(9, 'reads ( 1 )', ['sells', 'plain'])]);
    tells(w, after);
    exits(w.review(), 0, 'review a clean for the current files');
    exits(w.integrate(), 0);
  });
}

test('a reader may file a finding where the step may stand, and a delta sends it there', (t) => {
  const { w } = read(t, null);
  tells(w, [placed(7)]);
  const print = owed(w);
  assert.match(print.out, /compare them outside the range as well: git diff [0-9a-f]{12}\.\.HEAD -- web\/cart\.test\.js web\/helpers\.js shows/);
  const wrote = (file) => w.wrote(print, { files: [CART, SHOP], contract: finding('criterion', 'AC1 the shop waits', file, 'major') });
  wrote(SHOP);
  exits(w.record(), 2, `names ${SHOP}, which the range`);
  wrote(HELP);
  exits(w.record(), 2, 'review a fix, recorded at');
});

test('a reader may file a finding where a step of a test told as gone came back', (t) => {
  const { w } = read(t, null);
  const file = w.cached('item-proofs', 'alpha', 'a.json');
  const proof = JSON.parse(fs.readFileSync(file, 'utf8'));
  const [entry] = proof.tests_changed.guarded;
  entry.answer.gone = [{ ...entry.answer.gone[0], by: 'step', step: 'waits ( 1 )', at: { file: HELP, line: 3 }, read: 'otherwise' }];
  writeFile(file, JSON.stringify(proof));
  assert.match(owed(w).out, /HEAD -- web\/cart\.test\.js web\/helpers\.js shows/);
  assert.equal(given(w.review()), 2);
});
