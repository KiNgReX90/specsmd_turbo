'use strict';

// What run-test-states.cjs tells of the files of a tree: which of them are the product's, and by how many calls of git.

const assert = require('node:assert/strict');
const test = require('node:test');

const { committed, git } = require('./run-test-changes-fixture.cjs');
const { statesOver } = require('./run-test-states.cjs');

const two = (at) => String(at).padStart(2, '0');
/** Reads a tree that holds `files`, with how often `git` was asked for what files say: `greps`. */
function reading(files) {
  committed(Object.fromEntries(Object.entries(files).map(([file, rows]) => [file, `${rows.join('\n')}\n`])));
  const greps = [];
  const counted = (args) => { if (args[0] === 'grep') greps.push(args); return git(args); };
  return { greps, ...statesOver({ at: () => ({ whole: false }), git: counted, files: [], every: [] }) };
}

test('which files are the product is told by one reading of the tree, however many take each other in', () => {
  // Fifty files in a ring, a harness that tests alone take and one that a script takes as well, a page and an index.
  const ring = Object.fromEntries(Array.from({ length: 50 }, (_, at) => [`web/part-${two(at)}.js`, [`import { next } from './part-${two((at + 1) % 50)}';`, `const last = require("./part-${two((at + 49) % 50)}.js");`]]));
  const files = {
    ...ring,
    'web/desk.js': ['export const desk = 1;'], 'web/till.js': ['export const till = 1;'], 'web/Shop.svelte': ["<script>import x from './part-01';</script>"],
    'web/lists/index.ts': ['export const lists = 1;'], 'web/page.view.ts': ['export const page = 1;'], 'web/my card.js': ['export const card = 1;'], 'web/lone.js': ['export const lone = 1;'],
    'web/ring.test.js': ["import { desk } from './desk';", "import { till } from './till'; import Shop from './Shop.svelte';", "import { lists } from './lists';", "import { page } from './page.view'; import { card } from './my card';"],
    'web/lone.test.js': ["import { lone } from './lone';"], 'web/run.js': ["const a = '1' / 2; const till = require('@web/till');"], 'web/names.json': ['{ "desk": "./desk", "page": "a/page.view" }'],
  };
  const { greps, isProduct } = reading(files);
  const told = Object.keys(files).filter((file) => /\.(?:js|ts|svelte)$/.test(file)).filter((file) => !isProduct(file));
  // What tests alone take is there for them, and so is a test. What nobody takes but the test named for it is the product.
  assert.deepEqual(told, ['web/desk.js', 'web/Shop.svelte', 'web/lists/index.ts', 'web/page.view.ts', 'web/my card.js', 'web/ring.test.js', 'web/lone.test.js']);
  // A name with a space in it is asked for by itself.
  assert.deepEqual([greps.length, greps.filter((args) => args.includes('-o')).length], [2, 1]);
});
