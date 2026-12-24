'use strict';
// A mutant whose test run lost a process to a kill has no verdict, never a catch.
const test = require('node:test');
const assert = require('node:assert/strict');

// A child `node --test` prints its summary only when it does not know it runs under one.
delete process.env.NODE_TEST_CONTEXT;

const { git, write } = require('./review-fixture.cjs');
const { batchTree, runBatch } = require('./run-mutate-fixture.cjs');
const { verdictOf } = require('./run-mutate-verdict.cjs');
const { parseItemReview } = require('./run-review-file.cjs');
const { CAUGHT_ONE, REVIEW, mutantRepo, record, withMutants } = require('./run-review-mutants-fixture.cjs');

const PRICE = "export const price = (n) => n * 2;\nexport const label = 'price';\n";
// Green on the tree and on the mutant below, since it never reads the label. KILLED plays the
// machine's memory guard: it ends the test file, or a process the test started, on that signal.
const TEST = "import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport { spawnSync } from 'node:child_process';\n" +
  "import { price } from '../src/price.mjs';\nconst [who, signal] = (process.env.KILLED || '').split(' ');\n" +
  "test('the price doubles', () => {\n  if (who === 'file') process.kill(process.pid, signal);\n" +
  "  const run = spawnSync('bash', ['-c', who === 'child' ? `kill -${signal.slice(3)} $$` : 'true']);\n" +
  "  assert.equal(run.status, 0);\n  assert.equal(price(2), 4);\n});\n";
const MISSED = { criterion: '1', file: 'src/price.mjs', line: 2, find: "'price'", replace: "'cost'" };

const SPEC = 'node --test --test-reporter=spec test/price.test.mjs';

function verdict(t, killed, test = SPEC, config = null) {
  const files = { 'src/price.mjs': PRICE, 'test/price.test.mjs': TEST, ...(config || {}) };
  process.env.KILLED = killed;
  try {
    const { payload, out, err } = runBatch(batchTree(t, files), [{ ...MISSED, test }], { json: true });
    assert.ok(payload, out + err);
    const [entry] = payload.entries;
    return entry;
  } finally {
    delete process.env.KILLED;
  }
}

test('a mutant whose test file something killed reads no verdict, in either report of node --test', (t) => {
  assert.equal(verdict(t, '').caught, false, 'on a quiet machine the mutant survives');
  for (const signal of ['SIGTERM', 'SIGKILL']) {
    const spec = verdict(t, `file ${signal}`);
    assert.equal(spec.caught, null);
    assert.match(spec.why, /^test\/price\.test\.mjs ended without a failing test and without an error/);
    const tap = verdict(t, `file ${signal}`, 'node --test --test-reporter=tap test/price.test.mjs');
    assert.deepEqual([tap.caught, tap.why], [null, `killed (${signal})`]);
  }
});

test('a host wrapper that ends 137 when the machine killed something gives no verdict, whatever the log says', (t) => {
  const guard = '#!/bin/bash\nbash -c "$2"; rc=$?\n[ "$rc" -ne 0 ] && [ -n "$KILLED" ] && { echo "guard: the machine killed a process while this ran"; rc=137; }\nexit $rc\n';
  const files = { 'guard.sh': guard, '.specs-inferno/config.yaml': "mutate:\n  run: 'bash guard.sh {tree} {test}'\n" };
  const quiet = verdict(t, '', SPEC, files);
  assert.equal(quiet.caught, false);
  for (const killed of ['file SIGTERM', 'child SIGTERM']) assert.equal(verdict(t, killed, SPEC, files).caught, null);
});

test('review --item holds no criterion proven by a killed test', () => {
  const fixture = mutantRepo({ files: { 'checks/killed.test.mjs': "import test from 'node:test';\ntest('never reads line 2', () => { if (process.env.KILLED) process.kill(process.pid, process.env.KILLED); });\n" } });
  const killed = "  - criterion: 2\n    says: a2 reads two\n    file: src/a.ts\n    line: 2\n    find: \"a2 = 2\"\n    replace: \"a2 = 8\"\n    test: node --test checks/killed.test.mjs\n";
  write(fixture.root, REVIEW, withMutants(CAUGHT_ONE, killed));
  process.env.KILLED = 'SIGTERM';
  const result = record(fixture);
  delete process.env.KILLED;
  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /mutants: 2 ran, 1 caught, 0 survived, 1 without a verdict/);
  const recorded = parseItemReview(fixture.root, REVIEW, 'a-one', { recorded: true });
  assert.deepEqual(recorded.mutants.map((m) => [m.criterion, m.caught]), [['1', 'yes'], ['2', 'none']]);
});

// The end of node --test's spec report over one file that failed as a whole, as node 24 and node 20 name that file.
const NAMED = [['node 24', 'test/price.test.mjs'], ['node 20', '/w/my app/test/price.test.mjs']];
const spec = (name, above = '', cause = "  'test failed'") =>
  `${above}✖ ${name} (82.7ms)\n${cause}\n\nℹ tests 1\nℹ fail 1\n\n✖ failing tests:\n\ntest at test/price.test.mjs:1:1\n✖ ${name} (82.7ms)\n${cause}\n`;
const read = (text, options = {}) => verdictOf({ code: 1, signal: null, log: 'x.log' }, text, '/w/my app/src/price.mjs', { test: SPEC, ...options });

test('a spec report that fails a whole file reads no verdict only when it holds no cause', () => {
  for (const [node, name] of NAMED) {
    const { caught, why } = read(spec(name));
    assert.equal(caught, null, node);
    assert.match(why, /^test\/price\.test\.mjs ended without .* --test-reporter=tap/, node);
    assert.equal(read(spec(name, 'ReferenceError: cost is not defined\n    at file:///w/my app/test/price.test.mjs:4:1\n\nNode.js v24.14.1\n')).caught, true, `${node}: the file crashed`);
    assert.equal(read(spec(name, 'ℹ Error: a late one\nℹ which caused generated asynchronous activity after the test ended\n')).caught, true, `${node}: a late error`);
  }
  const failing = spec('the price doubles', '', '  AssertionError [ERR_ASSERTION]: 6 !== 4');
  assert.equal(read(failing).caught, true, 'a failing test on the first line of its file');
  assert.equal(read(spec('the price doubles')).caught, true, 'and one that fails with those very words');
});

test("a worker Playwright lost to a signal gives no verdict, and a red Playwright run without one is a catch", () => {
  const lost = '  1) a.spec.ts:3:1 › the price doubles\n\n    Error: worker process exited unexpectedly (code=null, signal=SIGKILL)\n\n  1 failed\n';
  assert.deepEqual(read(lost, { test: 'npx playwright test' }), { caught: null, why: 'killed (SIGKILL)' });
  assert.equal(read(lost.replace('code=null, signal=SIGKILL', 'code=1, signal=null'), { test: 'npx playwright test' }).caught, true);
  assert.equal(read(lost, { test: 'node tools/count.cjs report.txt', check: true }).caught, true, 'a plain check that prints a report of one is read by its exit');
});
