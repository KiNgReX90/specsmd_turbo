'use strict';

// What a carried listing holds on a machine that writes other bytes: another line end, or no executable bit.
// An edit that landed reads unchanged there, so every step on a clean clone goes on. An edit no commit holds is
// named on both sides, and one this machine hides is no file of this machine alone.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const dispatch = require('./run-dispatch.cjs');
const { builtItem, carriedOut, first, landItem, on, second } = require('./run-carry-fixture.cjs');
const { writeFile } = require('./test-write.cjs');

const two = (value, end = '\n') => `module.exports = ${value};${end}`;
const CRLF = ['core.autocrlf=true'];

/** The carry of `one` taken in by `m`, whose tree git calls clean. */
function taken(one, m) {
  const { file, digest } = carriedOut(one);
  const result = m.take(file, digest);
  assert.equal(result.code, 0, result.out);
  assert.equal(m.git('status', '--porcelain'), '');
  return { result, records: JSON.parse(fs.readFileSync(file, 'utf8')).records };
}

/** Each of `items` verifies in the tree of `m`, and a dispatch-log of each and of `more` passes there with no other open. */
function goesOn(m, items, ...more) {
  for (const item of items) {
    const verified = m.verify(item);
    assert.equal(verified.code, 0, verified.out);
    assert.deepEqual(verified.data.outside, []);
  }
  for (const item of [...items, ...more]) m.accepted(m.start('--item', item), []);
}

/** Make the checkout of `m` one that keeps no executable bit, as a mounted drive does. */
function withoutBits(m, ...files) {
  m.git('config', '--replace-all', 'core.fileMode', 'false');
  for (const file of files) fs.chmodSync(path.join(m.root, file), 0o644);
}

for (const [name, end, theirs, ours] of [['LF is taken in where a checkout writes CRLF', '\n', [], CRLF], ['CRLF is taken in where one writes LF', '\r\n', CRLF, []]]) {
  test(`a carry from a checkout that writes ${name}, and every item goes on`, (t) => {
    const f = first(t, { a: ['a.cjs'], b: ['b.cjs'] });
    const one = second(t, f, theirs);
    const b = one.start('--item', 'b');
    one.write('b.cjs', two(2, end));
    builtItem(one, 'a', { 'a.cjs': two(2, end) });
    one.accepted(b, ['b.cjs']);
    landItem(one, 'b', 'b.cjs');
    // A later commit changed the path again: the edit an older snapshot saw is still one that landed.
    builtItem(one, 'a', { 'a.cjs': two(3, end) });
    const m = second(t, one, ours);
    const { records } = taken(one, m);
    const forms = records.flatMap(({ beforeSnapshot, acceptedSnapshot }) => [beforeSnapshot, acceptedSnapshot]).flatMap(({ differs }) => Object.values(differs));
    assert.equal(forms.length, 5);
    for (const form of forms) assert.deepEqual(Object.keys(form), ['mode', 'id']);
    goesOn(m, ['a', 'b']);
  });
}

for (const [name, there, here] of [['is taken in where there is none', false, true], ['is missing there and kept here', true, false]]) {
  test(`the executable bit of an edit that landed ${name}`, (t) => {
    const f = first(t, { a: ['tool.sh'], b: ['b.cjs'] });
    fs.chmodSync(path.join(f.root, 'tool.sh'), 0o755);
    f.git('commit', '-qam', 'executable');
    const one = second(t, f);
    if (there) withoutBits(one, 'tool.sh');
    builtItem(one, 'a', { 'tool.sh': 'echo 2\n' });
    assert.match(one.git('ls-tree', 'HEAD', 'tool.sh'), /^100755 /);
    const m = second(t, one);
    if (here) withoutBits(m, 'tool.sh');
    taken(one, m);
    on(m, () => {
      const [record] = dispatch.currentRecords(m.root);
      for (const snapshot of [record.beforeSnapshot, record.acceptedSnapshot]) assert.equal(dispatch.listed(m.root, snapshot).files['tool.sh'].executable, !here);
    });
    goesOn(m, ['a'], 'b');
  });
}

test('an edit that landed under another kind of path, a link and a new executable, reads unchanged where the tree has moved on', (t) => {
  const f = first(t, { a: ['link', 'new.sh'], b: ['b.cjs'] });
  const a = f.start('--item', 'a');
  fs.rmSync(path.join(f.root, 'link'));
  fs.symlinkSync('b.cjs', path.join(f.root, 'link'));
  f.write('new.sh', 'echo\n');
  fs.chmodSync(path.join(f.root, 'new.sh'), 0o755);
  f.accepted(a, ['link', 'new.sh']);
  landItem(f, 'a', 'link', 'new.sh');
  const again = f.start('--item', 'a');
  fs.rmSync(path.join(f.root, 'link'));
  f.write('link', 'a file again\n');
  f.accepted(again, ['link']);
  landItem(f, 'a', 'link');
  const m = second(t, f, CRLF);
  const { records } = taken(f, m);
  const { differs } = records.find((record) => record.dispatchId === a).acceptedSnapshot;
  assert.deepEqual([differs.link.mode, differs['new.sh'].mode], ['120000', '100755']);
  on(m, () => {
    const at = (machine, id) => on(machine, () => dispatch.listed(machine.root, dispatch.readRecord(machine.root, id).acceptedSnapshot).files);
    assert.deepEqual(at(m, a).link, at(f, a).link);
    assert.equal(at(m, a)['new.sh'].executable, true);
  });
  goesOn(m, ['a'], 'b');
});

test('an edit no commit holds keeps the bytes it had, and is a change until it is made here', (t) => {
  const f = first(t, { a: ['a.cjs'], b: ['b.cjs'] });
  const a = f.start('--item', 'a');
  f.write('a.cjs', two(2));
  f.accepted(a, ['a.cjs']);
  const m = second(t, f);
  const { file, digest, result } = carriedOut(f);
  assert.deepEqual(result.data.uncommitted, ['a.cjs']);
  const took = m.take(file, digest);
  assert.deepEqual([took.code, took.data.missing], [0, ['a.cjs']], took.out);
  const refused = m.call('dispatch-log', 'alpha', '--item', 'b', '--tier', 'strong', '--agent', 'builder', '--tree', m.root);
  assert.match(refused.out, /dispatch-log b: a\.cjs changed since the last dispatch/);
  m.write('a.cjs', two(2));
  assert.deepEqual(m.take(file, digest).data.missing, []);
  goesOn(m, ['a'], 'b');
});

test('what is uncommitted is named where it is carried out, and where it is taken in what is not here as there, but for the ledger', (t) => {
  const f = first(t, { a: ['a.cjs'], b: ['b.cjs'] });
  const strays = Array.from({ length: 10 }, (_, at) => `stray-${at}.txt`);
  for (const file of strays) f.write(file, `${file}\n`);
  const state = '.specs-inferno/state.yaml';
  builtItem(f, 'a', { 'a.cjs': two(2) });
  fs.rmSync(path.join(f.root, 'other.cjs'));
  writeFile(path.join(f.root, state), `${fs.readFileSync(path.join(f.root, state), 'utf8')}# moved on\n`);
  const all = [state, 'other.cjs', ...strays].sort();
  const file = path.join(f.dir, 'carry.json');
  const told = f.human('carry', 'alpha', '--out', file, '--tree', f.root);
  assert.equal(told.code, 0, told.out);
  assert.match(told.out, new RegExp(`uncommitted here, .*: ${all.slice(0, 10).join(', ').replace(/\./g, '\\.')} and 2 more\\. Make them the same there by hand`));
  const { digest, result } = carriedOut(f);
  assert.deepEqual(result.data.uncommitted, all);

  const m = second(t, f);
  for (const stray of strays.slice(1)) m.write(stray, `${stray}\n`);
  m.write(strays[1], 'other bytes\n');
  const missing = ['other.cjs', strays[0], strays[1]];
  const took = m.take(file, digest);
  assert.deepEqual([took.code, took.data.missing], [0, missing], took.out);
  assert.match(m.told('carry', 'alpha', '--in', file, '--digest', digest).out,
    /^uncommitted in the tree the file came from, and not here as there: other\.cjs, stray-0\.txt, stray-1\.txt\. Make them the same here by hand, or dispatch-log and verify-item /m);
  assert.deepEqual(m.verify('a').data.outside, strays.slice(0, 2));
  for (const stray of strays.slice(0, 2)) m.write(stray, `${stray}\n`);
  fs.rmSync(path.join(m.root, 'other.cjs'));
  assert.deepEqual(m.take(file, digest).data.missing, []);
  // The deletion came after the accept, so it is nobody's on either machine.
  for (const machine of [f, m]) assert.deepEqual(machine.verify('a').data.outside, ['other.cjs']);
  m.git('checkout', '-q', 'other.cjs');
  goesOn(m, ['a'], 'b');
});

test('what the last dispatch saw is named as well once the tree has it no more, by the newest bytes where it has others, and the ledger is not', (t) => {
  const f = first(t, { a: ['a.cjs'], b: ['b.cjs'] });
  const state = path.join(f.root, '.specs-inferno/state.yaml');
  f.write('early.txt', 'gone before the last dispatch\n');
  const a = f.start('--item', 'a');
  fs.rmSync(path.join(f.root, 'early.txt'));
  for (const file of ['notes.txt', 'draft.txt']) f.write(file, 'at the accept\n');
  writeFile(state, `${fs.readFileSync(state, 'utf8')}# at the accept\n`);
  fs.rmSync(path.join(f.root, 'other.cjs'));
  f.write('a.cjs', two(2));
  f.accepted(a, ['a.cjs']);
  landItem(f, 'a', 'a.cjs');
  writeFile(state, `${fs.readFileSync(state, 'utf8')}# and on\n`);
  f.git('commit', '-qam', 'the ledger, and the file that was gone');
  fs.rmSync(path.join(f.root, 'notes.txt'));
  f.write('draft.txt', 'later\n');
  const { file, digest, result } = carriedOut(f);
  assert.deepEqual(result.data.uncommitted, ['draft.txt', 'notes.txt']);
  const m = second(t, f);
  assert.deepEqual(m.take(file, digest).data.missing, ['draft.txt', 'notes.txt']);
  m.write('notes.txt', 'at the accept\n');
  m.write('draft.txt', 'later\n');
  assert.deepEqual(m.take(file, digest).data.missing, []);
});

test('a clean tree that is carried names nothing uncommitted', (t) => {
  const f = first(t, { a: ['a.cjs'] });
  builtItem(f, 'a', { 'a.cjs': two(2) });
  const file = path.join(f.dir, 'carry.json');
  assert.doesNotMatch(f.human('carry', 'alpha', '--out', file, '--tree', f.root).out, /uncommitted/);
  const m = second(t, f);
  const { result } = taken(f, m);
  assert.deepEqual([result.data.missing, result.data.hidden], [[], []]);
});

test('an escape the other machine had in sight is one here too, though this machine hides it or its folder', (t) => {
  const f = first(t, { a: ['a.cjs'] });
  f.start('--item', 'a');
  const escapes = ['dump.log', 'logs/of/a.txt'];
  const written = (m) => {
    m.write('a.cjs', two(2));
    for (const file of escapes) m.write(file, 'an escape of the halted builder\n');
  };
  written(f);
  const { file, digest } = carriedOut(f);
  const m = second(t, f);
  writeFile(path.join(m.root, '.git/info/exclude'), '*.log\nlogs/\nmine.txt\n');
  m.write('mine.txt', 'a file of this machine alone\n');
  written(m);
  const took = m.take(file, digest);
  assert.deepEqual([took.code, took.data.hidden], [0, ['mine.txt']], took.out);
  m.accepted(m.start('--item', 'a'), ['a.cjs']);
  const refused = m.verify('a');
  assert.equal(refused.code, 2, refused.out);
  assert.match(refused.out, /info\/exclude hides dump\.log, logs\//);
  assert.doesNotMatch(refused.out, /mine\.txt/);
});
