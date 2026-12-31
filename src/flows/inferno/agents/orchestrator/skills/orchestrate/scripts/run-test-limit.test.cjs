'use strict';

// Where the read of an item's tests ends (run-test-limit.cjs): at a weight, or before node's heap is full, each told from every other error.
// A heap is filled in a process of its own, which has a small one.

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const test = require('node:test');
const v8 = require('node:v8');
const vm = require('node:vm');

const { largeBy, sizeWords } = require('./run-test-limit.cjs');
const { counts, weigh } = require('./run-test-steps.cjs');

const thrownBy = (run) => { try { run(); } catch (error) { return error; } return null; };

test('a read ends past its limit and not at it, that of its own or 25 million', () => {
  for (const [load, most] of [[{}, 25e6], [{ most: 400e6 }, 400e6]]) {
    weigh(load, most);
    const error = thrownBy(() => weigh(load, 1));
    assert.deepEqual([largeBy(error), error instanceof RangeError], [{}, true]);
  }
  const load = { most: 1 };
  counts(load, 10);
  assert.deepEqual(largeBy(thrownBy(() => counts(load, 1))), {});
});

test('no other error is taken for the limit, whatever its class and its words', () => {
  const full = () => { const deeper = () => deeper() + 1; return deeper(); };
  const words = thrownBy(() => weigh({ most: 0 }, 1)).message;
  for (const error of [thrownBy(full), thrownBy(() => new Array(-1)), thrownBy(() => 'a'.repeat(2 ** 30)), new RangeError(words), words, null, undefined]) assert.equal(largeBy(error), null, String(error));
});

test('the size is said with what set the limit, where that is known', () => {
  assert.deepEqual([sizeWords(), sizeWords({}, 40), sizeWords({ heap: 348 }, 40)], ['its files are too large to judge', 'its files are too large to judge within 40 million',
    "its files are too large to judge in node's heap of 348 MB, which NODE_OPTIONS=--max-old-space-size=<MB> raises"]);
});

/** How a read of `rows` ends in a process with a heap of 128 MB for what stays: the words of its error, or `done`. */
const endsIn = (...rows) => endsWith([], ...rows);
const endsWith = (flags, ...rows) => endsAs(['--max-old-space-size=128', ...flags], ...rows);
const endsAs = (flags, ...rows) => {
  const code = [`const { weigh } = require(${JSON.stringify(path.join(__dirname, 'run-test-steps.cjs'))});`, `const { largeBy } = require(${JSON.stringify(path.join(__dirname, 'run-test-limit.cjs'))});`,
    'const [load, kept, MB] = [{ most: Infinity }, [], 2 ** 20];', "const used = () => require('node:v8').getHeapStatistics().used_heap_size / MB;", 'const row = (at) => new Array(100).fill(at);',
    'let said = "done";', 'try {', ...rows, '} catch (error) { said = JSON.stringify([error.message, largeBy(error)]); }', 'process.stdout.write(`${said} ${kept.length > 0}`);'];
  const { status, signal, stdout, stderr } = spawnSync(process.execPath, [...flags, '-e', code.join('\n')], { encoding: 'utf8' });
  assert.deepEqual([status, signal, stderr], [0, null, '']);
  return stdout;
};

test('a read that fills the heap ends as too large and says that it was the heap, and the process does not die', () => {
  assert.match(endsIn('for (;;) { kept.push(row(kept.length)); weigh(load, 1); }'), /^\["[^"]*node's heap[^"]*",\{"heap":\d+\}\] true$/);
});

test('what nobody holds any more ends no read, also where little of the heap is left', () => {
  // Four fifths of it stay, and what is made beside that is let go a while later.
  assert.equal(endsIn('while (used() < 102) kept.push(row(1));', 'const some = [];', 'for (let at = 0; at < 400000; at += 1) { some[at % 9000] = row(at); weigh(load, 1); }'), 'done true');
});

test('it is not taken out at each look where hardly more may stay, which is as slow as the heap is large', (t) => {
  const MB = 2 ** 20;
  let [used, taken] = [0, 0];
  // With no flag three parts of 64 MB count as kept for what is new in a large heap, so of the 2192 MB, 2000 are for what stays, and 1700 do.
  t.mock.method(v8, 'getHeapStatistics', () => ({ used_heap_size: used * MB, heap_size_limit: 2192 * MB }));
  t.mock.method(vm, 'runInNewContext', () => () => { taken += 1; used = 1700; });
  const at = (mb) => { used = mb; weigh({}, 1e4); return taken; };
  assert.deepEqual([1799, 1801, 1849, 1851, 1849].map(at), [0, 1, 1, 2, 2]);
});

test('a host that gives what is new more room, which node takes from what stays, still hears that it was the heap', () => {
  const fills = 'for (;;) { kept.push(row(kept.length)); weigh(load, 1); }';
  for (const mb of [32, 64]) assert.match(endsWith([`--max-semi-space-size=${mb}`], fills), /^\["[^"]*node's heap[^"]*",\{"heap":\d+\}\] true$/, String(mb));
});

test('a machine with little memory, where node takes a small heap by itself, still reads what fits in it', () => {
  const small = (...rows) => ['--max-heap-size=150', '--max-heap-size=230'].map((flag) => endsAs([flag], ...rows));
  const fits = "const most = 0.7 * require('node:v8').getHeapStatistics().heap_size_limit / MB;";
  for (const said of small(fits, 'while (used() < most) kept.push(row(1));', 'for (let at = 0; at < 100000; at += 1) { row(at); weigh(load, 1); }')) assert.equal(said, 'done true');
  for (const said of small('for (;;) { kept.push(row(kept.length)); weigh(load, 1); }')) assert.match(said, /^\["[^"]*node's heap[^"]*",\{"heap":\d+\}\] true$/);
});

test('where a share of the memory is set for what stays, node 24 takes the largest parts beside it, and they are left out', (t) => {
  const file = require.resolve('./run-test-limit.cjs');
  t.mock.method(v8, 'getHeapStatistics', () => ({ used_heap_size: 300 * 2 ** 20, heap_size_limit: 510 * 2 ** 20 }));
  t.mock.method(vm, 'runInNewContext', () => () => {});
  const [was, own] = [require.cache[file], process.execArgv];
  const endsWithin = (flags) => { delete require.cache[file]; process.execArgv = flags; const limit = require(file); return limit.largeBy(thrownBy(() => limit.weigh({ most: Infinity }, 1e4))); };
  t.after(() => { require.cache[file] = was; process.execArgv = own; });
  assert.deepEqual([[], ['--max-old-space-size-percentage=5']].map(endsWithin), [null, { heap: 510 }]);
});
