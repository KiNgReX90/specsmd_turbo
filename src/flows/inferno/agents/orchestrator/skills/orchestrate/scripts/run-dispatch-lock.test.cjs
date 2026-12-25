'use strict';

// One step at a time writes the dispatch records of a tree. The number of a snapshot, its listing and the record that
// names it are written under one hold of the sequence lock, so a carry beside a dispatch-log never takes a number
// that is given out, and what a killed step leaves is cleared by the next one.

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const dispatch = require('./run-dispatch.cjs');
const { fixture } = require('./run-attribution-fixture.cjs');
const { builtItem, carriedOut, first, folderOf, on, second } = require('./run-carry-fixture.cjs');
const { grant } = require('./run-grant.cjs');

const two = (value) => `module.exports = ${value};\n`;
const started = (m, id, item) => dispatch.recordDispatch(m.root, { intent: 'alpha', item, dispatch_id: id, editable: [`${item}.cjs`] });

/** `act` on the machine `m`, with each file it renamed into the tree's dispatch folder and whether the lock stood then. */
function renames(m, act) {
  const rename = fs.renameSync;
  const seen = [];
  const folder = folderOf(m);
  fs.renameSync = (from, to) => {
    if (String(to).startsWith(folder)) seen.push([path.relative(folder, String(to)), fs.existsSync(path.join(folder, 'sequence.lock'))]);
    return rename(from, to);
  };
  try {
    on(m, act);
  } finally {
    fs.renameSync = rename;
  }
  assert.equal(fs.existsSync(path.join(folder, 'sequence.lock')), false, 'the lock is given back');
  return seen;
}

test('a dispatch-log, a grant and an accept hold the lock until the record is saved', (t) => {
  const f = fixture(t, { a: ['a.cjs'] });
  const record = `${dispatch.hash('d-a')}.json`;
  const steps = [
    () => started(f, 'd-a', 'a'),
    () => grant('d-a', { tree: f.root, cwd: f.root, path: 'g.cjs' }),
    () => { f.write('a.cjs', two(2)); dispatch.acceptDispatch(f.root, { dispatch_id: 'd-a', changed_paths: ['a.cjs'] }); },
  ];
  for (const [at, step] of steps.entries()) {
    const seen = renames(f, step);
    assert.ok(seen.some(([file]) => file === record), `step ${at} saves the record`);
    assert.deepEqual(seen.filter(([, locked]) => !locked), [], `step ${at} writes nothing without the lock`);
  }
  assert.deepEqual(on(f, () => dispatch.readRecord(f.root, 'd-a').assignment.ownership.granted.map(({ path: file }) => file)), ['g.cjs']);
});

test('a step builds on the record another one saved while it waited for the lock', (t) => {
  const f = fixture(t, { a: ['a.cjs'] });
  const granted = () => grant('d-a', { tree: f.root, cwd: f.root, path: 'g.cjs' });
  const accepted = () => dispatch.acceptDispatch(f.root, { dispatch_id: 'd-a', changed_paths: ['a.cjs'] });
  /** `step` with `other` done just as it reaches for the lock. */
  const after = (other, step) => {
    const link = fs.linkSync;
    fs.linkSync = (...args) => {
      fs.linkSync = link;
      other();
      return link(...args);
    };
    try {
      return on(f, step);
    } finally {
      fs.linkSync = link;
    }
  };
  const next = after(() => started(f, 'd-a', 'a'), () => started(f, 'd-b', 'a'));
  assert.deepEqual(next.previous, ['d-a'], 'the dispatch it supersedes');
  on(f, () => fs.rmSync(folderOf(f), { recursive: true }));
  on(f, () => started(f, 'd-a', 'a'));
  f.write('a.cjs', two(2));
  const record = after(granted, accepted);
  assert.deepEqual([record.phase, record.assignment.ownership.granted.map(({ path: file }) => file)], ['accepted', ['g.cjs']]);
  on(f, () => fs.rmSync(folderOf(f), { recursive: true }));
  on(f, () => started(f, 'd-a', 'a'));
  f.write('a.cjs', two(3));
  assert.throws(() => after(accepted, granted), /is already accepted, its ownership frozen/);
});

test('a grant or an accept of a dispatch the tree never had leaves no folder behind', (t) => {
  const f = fixture(t, { a: ['a.cjs'] });
  assert.throws(() => on(f, () => dispatch.acceptDispatch(f.root, { dispatch_id: 'none', changed_paths: [] })), /no dispatch none recorded for .*pass the --tree/);
  assert.throws(() => on(f, () => grant('none', { tree: f.root, cwd: f.root, path: 'g.cjs' })), /no dispatch none recorded for .*with the --tree it used/);
  assert.equal(fs.existsSync(folderOf(f)), false);
});

test('a dispatch-log killed between its number and its record leaves a lock the next one clears, and a number no record names', (t) => {
  const f = first(t, { a: ['a.cjs'], b: ['b.cjs'] });
  const script = `const fs = require('fs');
const rename = fs.renameSync;
fs.renameSync = (from, to) => { if (/^[a-f0-9]{64}[.]json$/.test(require('path').basename(to))) process.kill(process.pid, 'SIGKILL'); return rename(from, to); };
require(${JSON.stringify(path.join(__dirname, 'run-dispatch.cjs'))}).recordDispatch(process.argv[1], { intent: 'alpha', item: 'a', dispatch_id: 'killed', editable: ['a.cjs'] });`;
  const killed = spawnSync(process.execPath, ['-e', script, f.root], { encoding: 'utf8', env: { ...process.env, XDG_CACHE_HOME: f.cache } });
  assert.equal(killed.signal, 'SIGKILL', killed.stderr);
  const folder = folderOf(f);
  assert.equal(fs.existsSync(path.join(folder, 'sequence.lock')), true);
  assert.equal(on(f, () => dispatch.readRecord(f.root, 'killed')), null);
  const a = builtItem(f, 'a', { 'a.cjs': two(2) });
  const [record] = on(f, () => [dispatch.readRecord(f.root, a)]);
  assert.deepEqual([record.beforeSnapshot.seq, record.acceptedSnapshot.seq], [2, 3]);
  const m = second(t, f);
  const { file, digest } = carriedOut(f);
  assert.equal(m.take(file, digest).code, 0);
  assert.equal(m.verify('a').code, 0);
});
