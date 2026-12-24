'use strict';

// An edit beside a running integrate or gate never becomes a green. A host session's checks read
// the copy its open made, so an edit after the open is in none of them, and one during the open may
// or may not be. A check that ran here and passed on an edit that is gone when the step ends proves
// nothing of the tree the step passes. Both steps are held to each case; what one command proves by
// itself is in run-proofs-read.test.cjs.

const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { calls, commit, configOf, hostTree, proofs, run, start, until, write } = require('./run-check-session-fixture.cjs');

const DOCS = 'node remote.cjs direct echo docs';
const CHECK = 'node remote.cjs direct node check.cjs';
const MOVED = { integrate: 'the code changed while integrate ran. Re-run integrate.', gate: 'the code changed while the gate ran. Re-run the gate.' };
const STEPS = Object.keys(MOVED);

/** A host whose integrate and finalize lists are `list`, with a check that is green while src/input.txt holds `wanted`. */
function host(t, list, { scopes = { [DOCS]: ['docs/**'] }, wanted = 'one', session = true } = {}) {
  const f = hostTree(t, configOf({ finalize: list, integrate: list, scopes, session }));
  write(f.tree, 'check.cjs', `process.exit(require('fs').readFileSync('src/input.txt', 'utf8') === '${wanted}\\n' ? 0 : 1);\n`);
  write(f.tree, 'docs/a.md', 'a\n');
  commit(f.tree, 'a check that reads src/input.txt');
  return f;
}

const input = (f, value) => write(f.tree, 'src/input.txt', `${value}\n`);
const byHand = (f) => spawnSync('node', ['check.cjs'], { cwd: f.tree }).status;
const step = (f, name) => run(f, [name, '--tree', f.tree]);
const line = (word, command) => new RegExp(`^${word} \\d+s ${command.replace(/[.]/g, '\\.')}`, 'm');
const held = (f, mode) => until(() => calls(f, mode).some((entry) => entry.action === 'hold'));

/** Start the step, edit src/input.txt to `two` while the n-th call of `mode` holds, let it go on, and return the step's exit. */
async function editedDuring(f, name, mode) {
  const running = start(f, [name, '--tree', f.tree], { act: `${mode}@1=hold` });
  assert.ok(await held(f, mode), `the ${mode} holds`);
  input(f, 'two');
  write(f.dir, 'release', 'go\n');
  return running.ended;
}

for (const name of STEPS) {
  test(`${name}: an edit after the session opened is in no proof, so the step on the edit's commit runs its check and is red`, async (t) => {
    const f = host(t, [DOCS, CHECK]);
    assert.equal(await editedDuring(f, name, 'run'), 2);
    commit(f.tree, 'the edit');
    assert.equal(byHand(f), 1, 'the commit\'s own check is red');
    const before = calls(f, 'run').length;
    const again = step(f, name);
    assert.equal(again.code, 2, again.out + again.err);
    assert.match(again.out, line('GREEN', DOCS), 'a check that never reads the edit keeps its proof');
    assert.match(again.out, line('FAIL', CHECK));
    assert.deepEqual(calls(f, 'run').slice(before).map((entry) => entry.test), ['node check.cjs'], 'the check ran, in a session');
  });

  test(`${name}: an edit after the session opened voids no check, so with the edit taken back both read green and nothing runs`, async (t) => {
    const f = host(t, [DOCS, CHECK]);
    assert.equal(await editedDuring(f, name, 'run'), 2);
    input(f, 'one');
    const before = calls(f).length;
    const again = step(f, name);
    assert.equal(again.code, 0, again.out + again.err);
    for (const command of [DOCS, CHECK]) assert.match(again.out, line('GREEN', command));
    assert.equal(calls(f).length, before, 'no session opens');
  });

  test(`${name}: a green earned on a line that is gone when the step ends does not pass the step`, async (t) => {
    const hold = (mark) => `touch ../${mark}; while [ ! -f ../${mark}-go ]; do sleep 0.05; done`;
    const list = [hold('a'), 'node check.cjs', hold('b')];
    const f = host(t, list, { scopes: { [list[0]]: ['docs/**'], [list[2]]: ['docs/**'] }, wanted: 'two', session: false });
    write(f.tree, 'docs/b.md', 'b\n');
    commit(f.tree, 'a commit whose own check is red');
    const running = start(f, [name, '--tree', f.tree]);
    for (const [mark, value] of [['a', 'two'], ['b', 'one']]) {
      assert.ok(await until(() => fs.existsSync(path.join(f.dir, mark))), `the ${mark} hold runs`);
      input(f, value);
      write(f.dir, `${mark}-go`, '');
    }
    assert.equal(await running.ended, 2);
    assert.equal(byHand(f), 1);
    const again = step(f, name);
    assert.equal(again.code, 2, again.out + again.err);
    assert.match(again.out, line('FAIL', 'node check.cjs'));
    assert.doesNotMatch(again.out, /^green /m);
  });

  test(`${name}: a line put back while the open copied the tree is in the copy, so its check runs nothing and proves nothing`, (t) => {
    const f = host(t, [CHECK], { scopes: {}, wanted: 'two' });
    // The wrapper copies the tree with the edit in it and puts the line back before its open returns.
    const put = (value) => `if (mode === 'open') require(${JSON.stringify(path.join(__dirname, 'test-write.cjs'))}).writeFile(tree + '/src/input.txt', '${value}\\n');\n`;
    const copy = "if (mode === 'open' || mode === 'direct') {";
    const wrapper = fs.readFileSync(path.join(f.tree, 'remote.cjs'), 'utf8');
    assert.ok(wrapper.includes(copy) && wrapper.includes('\nlog();\n'));
    write(f.tree, 'remote.cjs', wrapper.replace(copy, put('two') + copy).replace('\nlog();\n', `\n${put('one')}log();\n`));
    commit(f.tree, 'a commit whose own check is red');
    const first = step(f, name);
    assert.equal(first.code, 2, first.out + first.err);
    assert.equal(byHand(f), 1);
    assert.match(first.out, /^written while the host session opened, so nobody knows which bytes its copy holds: src\/input\.txt$/m);
    assert.match(first.out, /^verification inputs changed before the command could run, so it did not run\. Run it again\.$/m);
    assert.equal(calls(f, 'run').length, 0);
    assert.equal(calls(f, 'close').length, 1, 'the session closes all the same');
    assert.deepEqual(proofs(f), []);
  });
}

/** A host whose session's open runs `before` in the tree first, with `rewrites` as the globs of CHECK. */
function opening(t, before, rewrites = null) {
  const f = host(t, [CHECK], { scopes: {} });
  const config = fs.readFileSync(path.join(f.tree, '.specs-inferno/config.yaml'), 'utf8');
  write(f.tree, '.specs-inferno/config.yaml', config.replace('open: node remote.cjs open', `open: ${before} && node remote.cjs open`)
    .replace('  session:\n', `${rewrites ? `  rewrites:\n    "${CHECK}": ${JSON.stringify(rewrites)}\n` : ''}  session:\n`));
  commit(f.tree, 'an open that touches the tree');
  return f;
}
// A second name for the file, given and taken back: its change time moves, and not a byte.
const LINK = 'ln src/input.txt ../second && rm ../second';

for (const name of STEPS) {
  test(`${name}: an open that moves only the change time of a file names verification.rewrites, and with the path listed its check runs and proves`, (t) => {
    const f = opening(t, LINK);
    const first = step(f, name);
    assert.equal(first.code, 2, first.out + first.err);
    assert.ok(first.out.includes(`written with the bytes it held: src/input.txt; when the open of the session does that itself on every run, list the path under verification.rewrites "${CHECK}"; ` +
      'an open that hard-links the tree has to copy it instead, since an edit in place reaches both\n'), first.out);
    assert.deepEqual([calls(f, 'run').length, proofs(f).length], [0, 0]);

    const listed = opening(t, LINK, ['src/*.txt']);
    const ran = step(listed, name);
    assert.equal(ran.code, 0, ran.out + ran.err);
    assert.match(ran.out, line('PASS', CHECK));
    assert.match(step(listed, name).out, line('GREEN', CHECK));
    assert.equal(calls(listed, 'run').length, 1);
  });
}

test('a path listed under verification.rewrites whose bytes the open changes stays void, and is called no rewrite', (t) => {
  const f = opening(t, 'echo two > src/input.txt', ['**']);
  const first = step(f, 'integrate');
  assert.equal(first.code, 2, first.out + first.err);
  assert.match(first.out, /its copy holds: src\/input\.txt$/m);
  assert.doesNotMatch(first.out, /with the bytes it held/);
  assert.deepEqual([calls(f, 'run').length, proofs(f).length], [0, 0]);
});

test('integrate: a check whose scope moved during the open never reaches the session, and the others run and keep their proofs', async (t) => {
  const f = host(t, [CHECK, DOCS]);
  assert.equal(await editedDuring(f, 'integrate', 'open'), 2);
  assert.deepEqual(calls(f, 'run').map((entry) => entry.test), ['echo docs']);
  assert.equal(proofs(f).length, 1, 'only the docs check proved anything');
  input(f, 'one');
  const again = step(f, 'integrate');
  assert.equal(again.code, 0, again.out + again.err);
  assert.match(again.out, line('GREEN', DOCS));
  assert.match(again.out, line('PASS', CHECK));
});

test('gate: a first check whose scope moved during the open ends the gate there', async (t) => {
  const f = host(t, [CHECK, DOCS]);
  assert.equal(await editedDuring(f, 'gate', 'open'), 2);
  assert.deepEqual(calls(f).map((entry) => entry.call), ['open', 'close']);
  assert.deepEqual(proofs(f), []);
});

test('a base_scoped check whose merge base moved while the session opened runs nothing and proves nothing', (t) => {
  const f = host(t, [CHECK], { scopes: {} });
  const config = fs.readFileSync(path.join(f.tree, '.specs-inferno/config.yaml'), 'utf8');
  write(f.tree, '.specs-inferno/config.yaml', config.replace('  session:\n', `  base_scoped: ["${CHECK}"]\n  session:\n`)
    .replace('open: node remote.cjs open', 'open: git branch -f main HEAD && node remote.cjs open'));
  commit(f.tree, 'the open moves the base');
  assert.notEqual(execFileSync('git', ['merge-base', 'HEAD', 'main'], { cwd: f.tree, encoding: 'utf8' }), execFileSync('git', ['rev-parse', 'HEAD'], { cwd: f.tree, encoding: 'utf8' }));
  const first = step(f, 'integrate');
  assert.equal(first.code, 2, first.out + first.err);
  assert.match(first.out, /its copy holds: the config, or the merge base it reads$/m);
  assert.equal(calls(f, 'run').length, 0);
  assert.deepEqual(proofs(f), []);
});

test('a session that did not open says so, also when the tree moved meanwhile', (t) => {
  const f = host(t, [CHECK], { scopes: {} });
  const config = path.join(f.tree, '.specs-inferno/config.yaml');
  write(f.tree, '.specs-inferno/config.yaml', fs.readFileSync(config, 'utf8').replace('open: node remote.cjs open', 'open: echo two > src/input.txt; exit 3'));
  commit(f.tree, 'an open that fails');
  const first = step(f, 'integrate');
  assert.equal(first.code, 2, first.out + first.err);
  assert.match(first.out, /^the host session did not open \(exit 3 -> /m);
  assert.doesNotMatch(first.out, /its copy holds/);
});
