'use strict';
// A green run is a survivor only when a test ran. A filter that selects none exits 0 too, as after a
// correction renamed the case it named, so that run has no verdict, on the tree as it is and on a mutant.
const assert = require('node:assert/strict');
const test = require('node:test');
const { spawnSync } = require('node:child_process');

const { RUN, batchTree, env, fakeTest, runBatch, runs } = require('./run-mutate-fixture.cjs');
const { readConfig } = require('./run-lib.cjs');
const { hostOf } = require('./run-mutate-host.cjs');
const { calls, checks, outsideConfig, sessionBatch, sessionBlock, sessionTree, wrapped } = require('./run-mutate-session-fixture.cjs');
const { verdictOf } = require('./run-mutate-verdict.cjs');
const { writeFile } = require('./test-write.cjs');

const WHY = 'its test selects no test';
const NONE = '\nrunning 0 tests\n\ntest result: ok. 0 passed; 0 failed; 0 ignored; 0 measured; 1 filtered out; finished in 0.00s\n';
const ONE = '\nrunning 1 test\ntest renamed_case ... ok\n\ntest result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s\n';
const NODE = '\u2139 tests 1\n\u2139 suites 0\n\u2139 pass 1\n\u2139 fail 0\n';
const HOST = { mutate: { no_tests: ['^\u2139 suites 0$', '^no case matches '] } };
const green = (text, options = {}) => verdictOf({ code: 0, signal: null, log: 'x.log' }, text, '/w/app/src/lib.rs', { test: 'cargo test old_name', ...options });

for (const [what, text, options, none] of [
  ['cargo whose every binary runs none', NONE + NONE, {}, true],
  ['cargo with one binary that runs a test', NONE + ONE + NONE, {}, false],
  ['cargo that runs ten', ONE.replace('running 1 test', 'running 10 tests'), {}, false],
  ['vitest that skips every test', ' Test Files  1 skipped (1)\n      Tests  2 skipped (2)\n', {}, true],
  ['vitest that skips every test, in colour', '\x1b[2m      Tests \x1b[22m \x1b[33m2 skipped\x1b[39m\x1b[90m (2)\x1b[39m\n', {}, true],
  ['vitest that runs one of two', ' Test Files  1 passed (1)\n      Tests  1 passed | 1 skipped (2)\n', {}, false],
  ['node --test, which counts the file', NODE, {}, false],
  ['node --test on a host that names what it prints', NODE, { config: HOST }, true],
  ['a runner whose log no regex matches', 'ok\n', { config: HOST }, false],
  ['a plain check that counts the lines of a report', NONE, { check: true }, false],
]) {
  test(`a green run of ${what} reads ${none ? 'no verdict' : 'a survivor'}`, () => {
    const { caught, why } = green(text, options);
    assert.deepEqual([caught, why], none ? [null, WHY] : [false, undefined]);
  });
}

test('a red run is read as before, whatever it says of the tests it selected', () => {
  const red = verdictOf({ code: 101, signal: null, log: 'x.log' }, `${NONE}running 1 test\ntest result: FAILED. 0 passed; 1 failed\n`, null, { test: 'cargo test' });
  assert.deepEqual(red, { caught: true });
});

const LIB = 'pub fn alpha() -> usize { ONE + TEN }\npub fn beta() -> usize { 2 }\n';
// A cargo run whose filter names a case that is gone: the fake builds, then prints what cargo prints for none.
const gone = (f) => `${fakeTest(f, 'alpha', 'usize')} > /dev/null && echo 'running 0 tests'`;
const rust = (criterion, line, find, test) => ({ criterion, file: 'src/lib.rs', line, find, replace: '8', test });

test('a control run that selects no test stops its entries before their switch, and the rest of the build runs', (t) => {
  const f = batchTree(t, { 'src/lib.rs': LIB });
  const { payload } = runBatch(f, [rust('1', 1, 'ONE', gone(f)), rust('2', 2, '2', fakeTest(f, 'beta', '{ 2 }'))], { json: true });
  assert.deepEqual(payload.entries.map((e) => [e.form, e.caught, e.why]), [['switch', null, WHY], ['switch', true, undefined]]);
  assert.deepEqual(runs(f).map((run) => run.on), [null, null, '2']);
});

test('a test that selects none on the tree as it is runs once for all its mutants, in place and in a session', (t) => {
  const f = sessionTree(t);
  const none = "echo ran >> ../ran.log; echo 'running 0 tests'";
  const entry = (criterion, line, find, test) => ({ criterion, file: 'src/m.txt', line, find, replace: '9', test });
  const result = sessionBatch(f, [
    entry('1', 1, '1', none), entry('2', 2, '2', none), entry('3', 1, '1', wrapped("echo 'running 0 tests'")), entry('4', 2, '2', wrapped("echo 'running 0 tests'")),
    entry('5', 1, '1', wrapped(checks('alpha = 1'))),
  ], { config: outsideConfig(f, `mutate:\n${sessionBlock()}`), json: true });
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(result.payload.entries.map((e) => [e.caught, e.why]), [[null, WHY], [null, WHY], [null, WHY], [null, WHY], [true, undefined]]);
  assert.equal(require('node:fs').readFileSync(`${f.dir}/ran.log`, 'utf8'), 'ran\n');
  assert.deepEqual([calls(f, 'run', true).length, calls(f, 'run').length], [2, 1], 'each test once on the tree as it is, and one mutant');
});

test('one mutate call whose test selects none reads no verdict and never writes the mutant', (t) => {
  const f = batchTree(t, { 'src/price.js': 'exports.price = 2;\n' });
  const args = [RUN, 'mutate', '--tree', f.root, '--file', 'src/price.js', '--line', '1', '--replace', 'exports.price = 3;', '--test', "cat src/price.js >> ../seen.txt; echo 'running 0 tests'"];
  const result = spawnSync(process.execPath, args, { cwd: f.root, encoding: 'utf8', env: env(f) });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, new RegExp(`^no verdict: ${WHY}$`, 'm'));
  assert.equal(require('node:fs').readFileSync(`${f.dir}/seen.txt`, 'utf8'), 'exports.price = 2;\n');
});

test('mutate.no_tests is a list of regexes, inherited through a --config file and refused in any other shape', (t) => {
  const f = sessionTree(t, { '.specs-inferno/config.yaml': "mutate:\n  no_tests:\n    - '^no case matches '\n" });
  const selected = outsideConfig(f, 'worker:\n  model: x\n', 'selected.yaml');
  assert.deepEqual(readConfig(f.tree, selected).mutate.no_tests, ['^no case matches ']);
  assert.deepEqual(hostOf(readConfig(f.tree, selected)).checks, []);
  for (const [value, wants] of [
    [' none', /mutate\.no_tests in \S+ must be a list of regexes\./],
    [' []', /mutate\.no_tests in \S+ must be a list of regexes\./],
    ["\n    - '(none'", /mutate\.no_tests\[0\] in \S+ must be a regex \(/],
    ["\n    - ok\n    - ''", /mutate\.no_tests\[1\] in \S+ must be a non-empty regex\./],
    ["\n    - 'x*'", /mutate\.no_tests\[0\] in \S+ must be a regex that an empty log does not match, or every green run reads as one that selected no test\./],
  ]) {
    writeFile(selected, `mutate:\n  no_tests:${value}\n`);
    assert.throws(() => readConfig(f.tree, selected), (error) => error.code === 'BAD_CONFIG' && wants.test(error.message), value);
  }
});
