'use strict';

// The way out for many paths outside one item: what no path changes, the timeline of the tree's records and
// snapshots, is read once for all of them. Read again for each path, 38 of them cost a verify-item 17 minutes.

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const test = require('node:test');

/** Every git call a script made in this process, kept before a script takes its own reference to spawnSync. */
const gitCalls = [];
const { spawnSync } = childProcess;
childProcess.spawnSync = (command, args, ...rest) => {
  if (command === 'git') gitCalls.push(args);
  return spawnSync(command, args, ...rest);
};

const { fixture } = require('./run-attribution-fixture.cjs');
const { readHistory } = require('./run-attribute.cjs');
const { acceptDispatchCall, chainDispatchCall, grantCall, verifyItemCall } = require('./run-call.cjs');
const dispatch = require('./run-dispatch.cjs');
const lib = require('./run-lib.cjs');
const { outsideLines } = require('./run-outside.cjs');
const { besideReader } = require('./run-peers.cjs');

const names = (folder, count) => Array.from({ length: count }, (_, at) => `${folder}/${String(at + 1).padStart(2, '0')}.cjs`);

/** Item `id` dispatched past the door, each of `files` written with its bytes and `act` done meanwhile, and accepted with those of them `left` does not name. */
function round(f, id, files, { act = () => {}, left = [] } = {}) {
  const one = f.startOverlapping(id);
  for (const file of files) f.write(file, `changed by ${id}\n`);
  act();
  f.acceptedPast(one, files.filter((file) => !left.includes(file)));
}

/** `files` committed by the item `id`. */
function landed(f, id, files) {
  f.git('add', '--', ...files);
  f.git('commit', '-qm', `${id} lands\n\nItem: ${id}`);
}

/** Item p beside `items`, its first baseline a hand edit of each of `edited`, put back while p ran, and accepted once `act` is done. */
function besideP(t, items, edited, act) {
  const f = fixture(t, { p: ['p.cjs'], ...items });
  for (const file of edited) f.write(file, 'a temporary measurement\n');
  const one = f.startOverlapping('p');
  for (const file of edited) f.write(file, 'module.exports = 1;\n');
  act(f);
  f.write('p.cjs', 'p\n');
  f.acceptedPast(one, ['p.cjs']);
  return f;
}

/** `ask` run on the history of p's record, with this process's cache at the fixture's. */
function asked(f, ask) {
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  try {
    const record = dispatch.lastRecord(f.root, 'alpha', 'p');
    return ask(record, dispatch.effective(f.root, record), { ...dispatch.captureSnapshot(f.root), seq: Infinity });
  } finally {
    if (before === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = before;
  }
}

/** What `outsideLines` prints for those of the paths outside p that `only` takes, with what it `read` that no path changes and the git calls it made. */
function told(t, f, only = () => true) {
  return asked(f, (record, own, now) => {
    const { outside, flagged, peers } = readHistory(f.root, record, own, ['p.cjs'], now, { base: 'main' });
    const [listed, deltas, records] = ['listed', 'snapshotDelta', 'currentRecords'].map((name) => t.mock.method(dispatch, name).mock);
    const owners = ['owner', 'ownedBy'].map((name) => t.mock.method(lib, name).mock);
    gitCalls.length = 0;
    const lines = outsideLines(f.root, own, outside.filter(only), flagged, { peers, open: [], now });
    t.mock.restoreAll();
    const ownerships = peers.map((peer) => peer.assignment.ownership.editable);
    const read = {
      // A snapshot that holds its files itself is no read of a listing.
      listings: listed.calls.filter(({ arguments: [, snapshot] }) => !snapshot.files).length,
      deltas: deltas.callCount(),
      records: records.callCount(),
      ownerships: owners.flatMap(({ calls }) => calls).filter(({ arguments: args }) => args.some((arg) => ownerships.includes(arg))).length,
    };
    return { outside, lines, read, git: [...gitCalls] };
  });
}

/** The line of `files`, all changed while p ran and owned by the item `owner`, with the grant that joins nothing where it is `free`. */
function escape({ root }, owner, files, free) {
  const id = '<dispatch_id>';
  const taken = `${acceptDispatchCall(root, id, JSON.stringify(files))}; then ${verifyItemCall(root, ['p'])}`;
  const granted = `; or, since ${owner} landed them, with a grant that joins nothing: run ${chainDispatchCall(root, 'alpha', ['p'], false)}; then ` +
    `${files.map((file) => `${grantCall(root, id, file, 'p')}; then `).join('')}${taken}`;
  return `outside ${files.join(', ')}: changed while p ran and no dispatch claims the change, and ${owner} owns them. If the builder of p made it, ` +
    'take it back. An edit made before the first dispatch-log of p and put back since stays in that baseline, and one dispatch over both items whose ' +
    `accept carries them clears it: run run.cjs dispatch-log alpha --items p,${owner} --no-builder --tree ${root}; then ${taken}${free ? granted : ''}`;
}

test('the way out of 40 paths outside an item is what it was, and what no path changes is read once for all of them', (t) => {
  const [left, right] = [names('left', 20), names('right', 20)];
  // The two that no commit holds yet are not free for a grant, so the line over them prints none.
  const kept = ['right/07.cjs', 'right/20.cjs'];
  const f = besideP(t, { left, right }, [...left, ...right], (tree) => {
    round(tree, 'left', left);
    round(tree, 'right', right);
    landed(tree, 'left', left);
    landed(tree, 'right', right.filter((file) => !kept.includes(file)));
  });
  const all = told(t, f);
  assert.deepEqual(all.lines, [escape(f, 'left', left, true), escape(f, 'right', right, false)]);
  const few = told(t, f, (file) => ['left/01.cjs', 'right/01.cjs', 'right/07.cjs'].includes(file));
  assert.equal(few.lines.length, 2);
  assert.deepEqual(all.read, few.read);
});

test('a run that changed a path in two stretches of the timeline is asked once whether it was integrated', (t) => {
  const f = besideP(t, { left: ['shared.cjs'], x: ['x.cjs'] }, ['shared.cjs'], (tree) => {
    round(tree, 'left', ['shared.cjs'], { act: () => {
      round(tree, 'x', ['x.cjs']);
      tree.write('shared.cjs', 'changed once more\n');
    } });
    landed(tree, 'left', ['shared.cjs']);
  });
  const { lines, git } = told(t, f);
  assert.match(lines.join('\n'), /with a grant that joins nothing/);
  assert.equal(git.filter((args) => args.includes('rev-list') && args.at(-1) === 'shared.cjs').length, 1);
});

test('the records of the tree are read once for the paths the accepts of two items left out', (t) => {
  const f = besideP(t, { left: ['left.cjs'], right: ['right.cjs'] }, [], (tree) => {
    round(tree, 'left', ['left.cjs'], { left: ['left.cjs'] });
    round(tree, 'right', ['right.cjs'], { left: ['right.cjs'] });
  });
  const { lines, read } = told(t, f);
  assert.deepEqual(lines.map((line) => /^outside (\S+): changed while dispatch \S+ for (\S+) ran, which owns it, and its accept left it out\./.exec(line).slice(1)),
    [['left.cjs', 'left'], ['right.cjs', 'right']]);
  assert.equal(read.records, 1);
});

test('a path that reads as a pattern gets no grant, and one that only the item\'s own record covers gets no line', (t) => {
  const f = besideP(t, { left: ['left/'], p: ['p.cjs', 'extra.cjs'] }, ['left/[id].cjs'], (tree) => {
    round(tree, 'left', ['left/[id].cjs']);
    landed(tree, 'left', ['left/[id].cjs']);
    tree.write('extra.cjs', 'by hand\n');
  });
  const { outside, lines } = told(t, f);
  assert.deepEqual(outside, ['extra.cjs', 'left/[id].cjs']);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^outside left\/\[id\]\.cjs: changed while p ran and no dispatch claims the change, and left owns it\./);
  assert.doesNotMatch(lines[0], / grant /);
});

test('an open dispatch of another item stands in the way of each path it owns, and one of the item itself in the way of none', (t) => {
  const f = besideP(t, { x: ['x.cjs'] }, [], () => {});
  f.startOverlapping('p');
  const theirs = f.startOverlapping('x');
  asked(f, (record, own, now) => {
    const beside = besideReader(f.root, own, [], [record, dispatch.readRecord(f.root, theirs)], now);
    const [mine, other] = ['p.cjs', 'x.cjs'].map((file) => beside(file, () => false));
    assert.equal(mine, null);
    assert.deepEqual([other.record.dispatchId, other.open], [theirs, true]);
  });
});
