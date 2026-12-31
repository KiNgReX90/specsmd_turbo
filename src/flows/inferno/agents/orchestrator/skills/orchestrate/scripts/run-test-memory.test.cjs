'use strict';

// What an answer keeps of the texts it reads: a file of a large item is read in each of its commits, and each of its statements is asked for what it opens. A
// text that is kept for nothing takes the memory that node has, and then the read ends without a word.

const assert = require('node:assert/strict');
const test = require('node:test');
const v8 = require('node:v8');
const vm = require('node:vm');

const { endsTest } = require('./run-test-behind.cjs');
const { statesOver } = require('./run-test-states.cjs');
const { tokensOf } = require('./run-test-followed.cjs');

v8.setFlagsFromString('--expose-gc');
const sweep = vm.runInNewContext('gc');
/** How many million characters what `make` gives keeps alive, itself or beside it. */
function keptBy(make) {
  sweep();
  const before = process.memoryUsage().heapUsed;
  const made = make();
  sweep();
  return [(process.memoryUsage().heapUsed - before) / 1e6, made];
}

test('a text that many commits hold is kept once, and nothing else of what git gave with it', () => {
  const [revs, rows] = [Array.from({ length: 40 }, (_, at) => String(at).padStart(40, 'c0')), Array.from({ length: 20000 }, (_, at) => `waits(${at}); // for the card that is sold`)];
  const git = (args) => revs.filter((rev) => args.includes(rev)).flatMap((rev) => rows.map((row) => `${rev}:web/support/cart-of-the-shop.js\0${row}`)).join('\n');
  const states = statesOver({ at: () => ({ whole: false }), git, files: [], every: [] });
  states.readOver(revs);
  const [kept, said] = keptBy(() => revs.map((rev) => states.textAt(rev, 'web/support/cart-of-the-shop.js')));
  assert.deepEqual([said.length, new Set(said).size, said[0].length > 8e5], [40, 1, true]);
  assert.ok(kept < 8, `${kept.toFixed(1)} million`);
});

test('a statement with many braces is asked for what each of them opens, and none of what stands before it is kept', () => {
  const tokens = tokensOf(`${Array.from({ length: 1500 }, (_, at) => `if ( how ${at} ) { waits ( ${at} ) } `).join('')}test . skip ( )`);
  const [kept, ends] = keptBy(() => endsTest(tokens));
  assert.equal(ends, true);
  assert.ok(kept < 8, `${kept.toFixed(1)} million`);
});
