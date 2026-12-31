'use strict';

// What a test says itself that leads to a step of a helper, asked for each place where such a step is found.

const assert = require('node:assert/strict');
const { test } = require('node:test');

const { leadsOver } = require('./run-test-leads.cjs');

const text = (given) => (given.size === 0 ? '' : JSON.stringify([...given]));

/** The entries and cells of a test that says the steps `own` itself, where `calls` gives of each step those that call it, and `reads` counts how often that is asked. */
function runOf(own, calls) {
  const counted = { reads: 0 };
  const steps = new Map([...own, ...Object.keys(calls)].map((name) => [name, { name }]));
  const cellOf = new Map([...steps].map(([name, step]) => [name, { step, isOwn: own.includes(name) }]));
  for (const [name, cell] of cellOf) Object.defineProperty(cell, 'by', { get: () => { counted.reads += 1; return (calls[name] || []).map((by) => (by === null ? null : { cell: cellOf.get(by) })); } });
  const cells = new Map([...cellOf.values()].map((cell) => [cell.step, new Map([['', cell]])]));
  const run = [...steps].map(([name, step]) => ({ step, name: own.includes(name) ? null : 'helps', given: new Map(), full: `${name} ( )`, words: [`${name} ( 1 )`] }));
  const callsIn = leadsOver(text);
  return { counted, of: (name) => [...callsIn(run, cells, run.find(({ step }) => step.name === name))].sort() };
}

test('a step of a helper is led to by each step of the test that calls it, by whatever way', () => {
  const { of } = runOf(['sells', 'counts', 'rests'], { opens: ['sells'], waits: ['opens', 'counts'], shuts: ['opens', null] });
  assert.deepEqual(of('waits'), ['counts ( )', 'counts ( 1 )', 'sells ( )', 'sells ( 1 )']);
  assert.deepEqual(of('shuts'), ['sells ( )', 'sells ( 1 )']);
  assert.deepEqual(of('rests'), ['rests ( )', 'rests ( 1 )']);
});

test('helpers that call each other in a circle are led to by what enters it, and one that nothing calls by nothing', () => {
  const { of } = runOf(['sells'], { opens: ['sells', 'waits'], waits: ['opens'], apart: [], alone: ['apart'] });
  assert.deepEqual(of('waits'), ['sells ( )', 'sells ( 1 )']);
  assert.deepEqual(of('alone'), []);
});

test('all callers are read once, however many places ask for them', () => {
  const names = Array.from({ length: 300 }, (_, at) => `helper${at}`);
  const { of, counted } = runOf(['sells'], Object.fromEntries(names.map((name, at) => [name, at < 3 ? ['sells'] : [names[at - 1], names[at - 2], names[at - 3]]])));
  for (const name of names) assert.equal(of(name).length, 2, name);
  assert.ok(counted.reads <= names.length, `${counted.reads} times`);
});

test('a large helper that each step of the test reaches is read by all of them at once', () => {
  const [own, names] = [120, 6000].map((many, kind) => Array.from({ length: many }, (_, at) => `${['own', 'helper'][kind]}${at}`));
  const { of } = runOf(own, Object.fromEntries(names.map((name, at) => [name, at === 0 ? own : [names[at - 1], names[at >> 1]]])));
  const { add } = Set.prototype;
  let kept = 0;
  let found = [];
  Set.prototype.add = function (one) { kept += 1; return add.call(this, one); };
  try { found = of(names[names.length - 1]); } finally { Set.prototype.add = add; }
  assert.equal(found.length, 2 * own.length);
  assert.ok(kept < 10 * names.length, `${kept} times`);
});
