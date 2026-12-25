'use strict';
// A run during which the kernel ended a process of this machine for want of memory has no verdict:
// a runner outlives the process it lost and prints a failing summary no assertion stands behind.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const { RUN, batchTree, env } = require('./run-mutate-fixture.cjs');
const { writeFile } = require('./test-write.cjs');

const PRICE = "exports.price = (n) => n * 2;\nexports.label = 'price';\n";
// The check of the price. OOM plays the kernel: while the file it names holds the word, the kernel's count
// rises by one for each run and that run is red, whatever the price is.
const CHECK = "const fs = require('fs');\nconst { price, label } = require('../src/price.cjs');\n" +
  "const oom = process.env.OOM && label === (process.env.ON || 'cost');\nif (oom) fs.appendFileSync(process.env.OOM, 'x');\n" +
  "const bad = oom || price(2) !== 4;\nconsole.log(bad ? '# fail 1' : '# pass 1');\nprocess.exit(bad ? 1 : 0);\n";
const FILES = { 'src/price.cjs': PRICE, 'checks/price.cjs': CHECK };
const MISSED = { criterion: '1', file: 'src/price.cjs', line: 2, find: "'price'", replace: "'cost'", test: 'node checks/price.cjs' };
const KILLED = /^killed \(the kernel ended 1 process of this machine for want of memory while it ran\)$/;

/** A tree and the environment in which the runner reads the kernel's count from a file beside it. */
function machine(t, files = {}) {
  const f = batchTree(t, { ...FILES, ...files });
  const count = path.join(f.dir, 'oom');
  const kernel = path.join(f.dir, 'kernel.cjs');
  writeFile(count, '');
  writeFile(kernel, `const fs = require('fs');\nconst read = fs.readFileSync;\n` +
    `fs.readFileSync = (file, ...rest) => (file === '/proc/vmstat' ? 'pgfault 1\\noom_kill ' + (3 + read(${JSON.stringify(count)}).length) + '\\n' : read(file, ...rest));\n`);
  return { ...f, env: { ...env(f), NODE_OPTIONS: `--require ${kernel}` }, count };
}

function batch(f, entry, vars = {}) {
  const file = path.join(f.dir, 'batch.json');
  writeFile(file, JSON.stringify([entry]));
  const result = spawnSync(process.execPath, [RUN, 'mutate', '--tree', f.root, '--batch', file, '--json'], { cwd: f.root, encoding: 'utf8', env: { ...f.env, ...vars } });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return JSON.parse(result.stdout).entries[0];
}

for (const check of [undefined, true]) {
  test(`a red ${check ? 'check' : 'test'} during which the kernel ended a process reads no verdict`, (t) => {
    const f = machine(t);
    assert.equal(batch(f, { ...MISSED, check }).caught, false, 'on a machine with room the mutant survives');
    const { caught, why } = batch(f, { ...MISSED, check }, { OOM: f.count });
    assert.equal(caught, null);
    assert.match(why, KILLED);
    assert.equal(batch(f, { ...MISSED, line: 1, find: 'n * 2', replace: 'n * 3', check }).caught, true, 'kills before the run are not its own');
  });
}

test('a check that lost a process on the tree as it is reads as killed there, not as red', (t) => {
  const f = machine(t);
  const { caught, why } = batch(f, { ...MISSED, check: true }, { OOM: f.count, ON: 'price' });
  assert.equal(caught, null);
  assert.match(why, /^the unmutated run of the check was killed \(exit 1 -> /);
});

test('a test the wrapper carries to another machine is not judged by the count of this one, and a check, which runs here, is', (t) => {
  const f = machine(t, { '.specs-inferno/config.yaml': "mutate:\n  run: 'env CARRIED={tree} bash -c {test}'\n" });
  assert.equal(batch(f, MISSED, { OOM: f.count }).caught, true);
  assert.match(batch(f, { ...MISSED, check: true }, { OOM: f.count }).why, KILLED);
});

test('one mutate call reads the count too, and exits 2 as on any killed run', (t) => {
  const f = machine(t);
  const args = [RUN, 'mutate', '--tree', f.root, '--file', MISSED.file, '--line', '2', '--replace', "exports.label = 'cost';", '--test', MISSED.test];
  const result = spawnSync(process.execPath, args, { cwd: f.root, encoding: 'utf8', env: { ...f.env, OOM: f.count } });
  assert.equal(result.status, 2, result.stdout + result.stderr);
  assert.match(result.stdout, /^no verdict: killed \(the kernel ended 1 process /m);
});
