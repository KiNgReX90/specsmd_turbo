'use strict';
// A host's wrapper may run the test in a copy of the tree on another path or machine, and a runner
// prints the copy's paths. A mutant that breaks its own file's syntax never reaches the test there
// either, so it has no verdict, as it has none in place.
const test = require('node:test');
const assert = require('node:assert/strict');

// A child `node --test` prints its summary only when it does not know it runs under one.
delete process.env.NODE_TEST_CONTEXT;

const { batchTree, runBatch } = require('./run-mutate-fixture.cjs');
const { verdictOf } = require('./run-mutate-verdict.cjs');

const FILES = {
  'src/price.mjs': 'export const price = (n) => n * 2;\n',
  'test/price.test.mjs': "import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport { price } from '../src/price.mjs';\ntest('the price doubles', () => assert.equal(price(2), 4));\n",
};
const COPIES = {
  'copy.sh': '#!/bin/bash\nrm -rf "$1/../copy" && cp -r "$1" "$1/../copy" && cd "$1/../copy" && bash -c "$2"\n',
  '.specs-inferno/config.yaml': "mutate:\n  run: 'bash copy.sh {tree} {test}'\n",
};
const mutant = (criterion, replace, report) => ({ criterion, file: 'src/price.mjs', line: 1, find: 'n * 2', replace, test: `node --test ${report}test/price.test.mjs` });
const SPEC = '--test-reporter=spec ';
const TAP = '--test-reporter=tap ';

for (const [where, files] of [['in place', {}], ["in the wrapper's copy of the tree", COPIES]]) {
  test(`a mutant whose file does not parse has no verdict ${where}, and one that parses keeps its catch`, (t) => {
    const { payload, out, err } = runBatch(batchTree(t, { ...FILES, ...files }), [mutant('1', 'n * ', SPEC), mutant('2', 'n * 3', SPEC), mutant('3', 'n * ', TAP), mutant('4', 'n * 3', TAP)], { json: true });
    assert.ok(payload, out + err);
    const wanted = [[null, 'did not parse'], [true, undefined]];
    assert.deepEqual(payload.entries.map((e) => [e.caught, e.why]), [...wanted, ...wanted], 'the spec report, then the TAP report');
  });
}

// What vitest prints, each with the path of the copy.
const FAILED = '\n Test Files  1 failed (1)\n      Tests  no tests\n';
for (const [what, rel, text] of [
  ['vitest that cannot transform it', 'src/s.ts', 'Error: Transform failed with 1 error:\n  Plugin: vite:esbuild\n  File: /w/copy/src/s.ts:1:26\n'],
  ['vitest that cannot compile it as Svelte', 'src/S.svelte', 'CompileError: /w/copy/src/S.svelte:5:10 Unexpected token\nhttps://svelte.dev/e/js_parse_error\n'],
]) {
  test(`a mutated file reads did not parse from ${what}, whatever tree it ran in`, () => {
    for (const abs of [`/w/app/${rel}`, `/w/copy/${rel}`]) {
      assert.deepEqual(verdictOf({ code: 1, signal: null, log: 'x.log' }, text + FAILED, abs, { rel, test: 'npx vitest run' }), { caught: null, why: 'did not parse' });
    }
    assert.equal(verdictOf({ code: 1, signal: null, log: 'x.log' }, text + FAILED, '/w/app/src/other.ts', { rel: 'src/other.ts', test: 'npx vitest run' }).caught, true, 'another file');
  });
}
