'use strict';

// Which files of a tree are the product's, and none that is there for the tests (`isProduct` in run-test-states.cjs), where fifty files take each other
// in: what takes something of a file is read by one grep over the tree, however many files are asked about, told by the number of calls and by no clock.

const { test } = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const { statesOver } = require('./run-test-states.cjs');
const { tempDir } = require('./test-temp.cjs');
const { writeFile } = require('./test-write.cjs');

const root = tempDir('inferno-takers-');
const partOf = (at) => `src/lib/part-${String(at % 50).padStart(2, '0')}.js`;
const from = (spec, name = 'next') => `import { ${name} } from '${spec}';`;
/** The ways in which a file of the ring takes something of the next one, `spec`. */
const WAYS = [
  (spec) => from(spec),
  (spec) => from(spec.replace(/\.js$/, '')),
  (spec) => `const { next } = require("${spec}");`,
  // The quote of a word before it on its line, with a path behind that, opens no text.
  (spec) => `/* It doesn't read/write by itself */ export { next } from '${spec}';`,
  (spec) => `import{next}from'${spec}';import{two}from"$lib/two.js";export const all=[next,two];`,
];
const ring = Array.from({ length: 50 }, (_, at) => [partOf(at), [WAYS[at % WAYS.length](`./part-${String((at + 1) % 50).padStart(2, '0')}.js`), `export const name = 'part ${at}';`]]);

/** Every other file, by whether it is the product's: a path to its rows. */
const OWN = {
  // It is taken by a name for a folder, by that of its own folder, and by one with a dot or a bracket in it.
  'src/lib/two.js': ['export const two = 2;'],
  'src/lib/box/index.js': ['export const box = 1;'],
  'src/lib/price.util.js': ['export const price = 1;'],
  'src/routes/[slug].js': ['export const load = 1;'],
  'src/routes/list.js': [from('../lib/box', 'box'), from('../lib/price.util', 'price'), from('./[slug].js', 'load'), from('~/lib/part-07', 'name')],
  // Nobody takes it.
  'src/main.js': [from('./routes/list.js')],
  // The test that is named for it takes it, and that alone.
  'src/lib/till.js': ['export const till = 1;'],
};
const THEIRS = {
  // Tests alone take it, and it takes the other one.
  'src/lib/seed.js': [from('./seeds.js', 'seeds')],
  'src/lib/seeds.js': ['export const seeds = [];'],
  // What the product says of it is no text that ends with its name.
  'src/lib/lazy.js': ['export const lazy = 1;'],
  'src/lib/raw.js': ['export const raw = 1;'],
  // Its path says it.
  'tests/support/desk.js': [from('../../src/lib/part-03.js', 'name')],
  'src/lib/fixtures/cards.js': ['export const cards = [];'],
};
const REST = {
  'src/late.js': ['export const late = () => import(`./lib/lazy.js`);', "export const text = () => import('./lib/raw.js?raw');"],
  'src/lib/till.test.js': [from('./till.js', 'till')],
  'tests/shop.test.js': [from('../src/lib/seed.js', 'seeds'), from('../src/lib/lazy.js', 'lazy'), from('../src/lib/raw.js', 'raw'), from('../src/lib/part-01.js', 'name'), from('./support/desk.js', 'name')],
  // A test takes each of the product's as well: what tests alone take is there for them, so one that is missed among the others tells.
  'tests/all.test.js': [...ring.map(([file]) => file), 'src/lib/two.js', 'src/lib/box/index.js', 'src/lib/price.util.js', 'src/routes/[slug].js'].map((file) => from(`../${file}`)),
  // No code says it.
  'docs/notes.md': ["See './lib/seed.js' and './seeds.js'."],
};

for (const [file, rows] of [...ring, ...[OWN, THEIRS, REST].flatMap(Object.entries)]) {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFile(path.join(root, file), `${rows.join('\n')}\n`);
}
const calls = [];
const git = (args) => {
  calls.push(args[0]);
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
};
git(['init', '-q', '-b', 'main']);
git(['add', '-A']);

/** The files of the product among `some`, and how often git is asked to look through the tree for that. */
const productOf = (some) => {
  calls.length = 0;
  const { isProduct } = statesOver({ at: () => null, git, files: [], every: [] });
  return { own: some.filter(isProduct), greps: calls.filter((name) => name === 'grep').length };
};
const parts = ring.map(([file]) => file);

test('the files of the product that take each other in are read as its own, and those that are there for the tests are not', () => {
  const { own } = productOf([...parts, ...Object.keys(OWN), ...Object.keys(THEIRS)]);
  assert.deepStrictEqual(own, [...parts, ...Object.keys(OWN)]);
});

test('one look through the tree tells of fifty files which others take something of them', () => {
  const [one, all] = [parts.slice(0, 1), [...parts, ...Object.keys(THEIRS)]].map((some) => productOf(some).greps);
  assert.deepStrictEqual([one, all], [1, 1]);
});
