'use strict';
// A red printed before the time limit ended the run, or before the host's wrapper refused it, is no
// verdict: the exit says the run has none, and no line of its log outranks that.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');

const { CONFIG, write } = require('./review-fixture.cjs');
const { RUN, batchTree, env, fakeTest, runBatch } = require('./run-mutate-fixture.cjs');
const { parseItemReview } = require('./run-review-file.cjs');
const { CAUGHT_ONE, REVIEW, mutantRepo, record, withMutants } = require('./run-review-mutants-fixture.cjs');

const PRICE = "exports.price = (n) => n * 2;\nexports.label = 'price';\n";
// Green on the tree and on the mutant below, since it never reads the label. CUT plays a machine
// too loaded for the test: a wait in it fails, as such a wait does.
const CHECK = "const { price } = require('../src/price.cjs');\nconst bad = process.env.CUT || price(2) !== 4;\n" +
  "console.log(bad ? '# fail 1' : '# pass 1');\nprocess.exit(bad ? 1 : 0);\n";
// The host's wrapper on that machine: it ends the run at its cap, or takes the red back and finds no machine for a second try.
const WRAP = '#!/bin/bash\nbash -c "$2"; rc=$?\n[ "$CUT" = 124 ] && { echo "wrapper: the run passed its cap and was stopped"; exit 124; }\n' +
  '[ "$CUT" = 75 ] && { echo "wrapper: red beside a full machine, running it again"; echo "wrapper: REFUSED no machine is free"; exit 75; }\nexit $rc\n';
const HOST = "mutate:\n  run: 'bash wrap.sh {tree} {test}'\n";
const REFUSED = "  refused: '^wrapper: REFUSED '\n  refused_exit: 75\n";
const FILES = { 'src/price.cjs': PRICE, 'checks/price.cjs': CHECK, 'wrap.sh': WRAP, '.specs-inferno/config.yaml': `${HOST}verification:\n${REFUSED}` };
const MISSED = { criterion: '1', file: 'src/price.cjs', line: 2, find: "'price'", replace: "'cost'", test: 'node checks/price.cjs' };
const WHY = { 124: /^killed \(exit 124, past its time limit\)$/, 75: /^refused by the host's wrapper \(exit 75\): wrapper: REFUSED no machine is free$/ };

function cut(code, call) {
  process.env.CUT = code;
  try {
    return call();
  } finally {
    delete process.env.CUT;
  }
}

test('a red from a run its time limit ended, or the wrapper refused, reads no verdict in a batch', (t) => {
  const f = batchTree(t, FILES);
  const entry = () => runBatch(f, [MISSED], { json: true }).payload.entries[0];
  assert.equal(entry().caught, false, 'on a quiet machine the mutant survives');
  for (const code of ['124', '75']) {
    const { caught, why } = cut(code, entry);
    assert.equal(caught, null, `exit ${code}`);
    assert.match(why, WHY[code]);
  }
});

test('one mutate call on such a run reads no verdict and exits 2, as on a killed one', (t) => {
  const f = batchTree(t, FILES);
  const args = [RUN, 'mutate', '--tree', f.root, '--file', MISSED.file, '--line', '2', '--replace', "exports.label = 'cost';", '--test', MISSED.test];
  for (const code of ['124', '75']) {
    const result = cut(code, () => spawnSync(process.execPath, args, { cwd: f.root, encoding: 'utf8', env: env(f) }));
    assert.equal(result.status, 2, result.stdout + result.stderr);
    assert.match(result.stdout, /^no verdict: (?:killed|refused)/m);
  }
});

test('a control run that ends so stops the batch to be run again, and is never called a red before any mistake', (t) => {
  const lib = 'pub fn alpha() -> usize { ONE + TEN }\n';
  const f = batchTree(t, { ...FILES, 'src/lib.rs': lib });
  const entry = { criterion: '1', file: 'src/lib.rs', line: 1, find: 'ONE', replace: 'TWO', test: `${fakeTest(f, 'alpha', 'NEVER')}` };
  for (const code of ['124', '75']) {
    const result = cut(code, () => runBatch(f, [entry]));
    assert.equal(result.code, 2, result.out + result.err);
    assert.match(result.out, /run the same command again/);
    assert.doesNotMatch(result.out, /red with every switch off|control run of/);
  }
});

test('review --item holds no criterion proven by such a run', () => {
  const config = CONFIG.replace('verification:\n', `${HOST}verification:\n${REFUSED}`);
  const fixture = mutantRepo({ config, files: { 'checks/price.cjs': "console.log(process.env.CUT ? '# fail 1' : '# pass 1');\nprocess.exit(process.env.CUT ? 1 : 0);\n",
    'wrap.sh': WRAP.replace('bash -c "$2"', '[ "$2" = "node checks/price.cjs" ] || unset CUT; bash -c "$2"') } });
  const cutTwo = '  - criterion: 2\n    says: a2 reads two\n    file: src/a.ts\n    line: 2\n    find: "a2 = 2"\n    replace: "a2 = 8"\n    test: node checks/price.cjs\n';
  write(fixture.root, REVIEW, withMutants(CAUGHT_ONE, cutTwo));
  const result = cut('124', () => record(fixture));
  assert.equal(result.code, 0, result.out + result.err);
  const recorded = parseItemReview(fixture.root, REVIEW, 'a-one', { recorded: true });
  assert.deepEqual(recorded.mutants.map((m) => [m.criterion, m.caught]), [['1', 'yes'], ['2', 'none']]);
});
