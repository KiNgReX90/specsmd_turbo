'use strict';

// An intent paused on one machine and resumed on another. Its records are signed with the first machine's
// key and lie in that machine's cache, so `carry --out` writes them to a file and `carry --in` signs them again
// where the run branch was pulled. What was reviewed there is proven here, what escaped there is outside
// here, and a file this machine cannot trust, or one that would lose what this tree holds, changes nothing.
// What the file holds and how a listing is built again: run-carry-files.test.cjs.

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const dispatch = require('./run-dispatch.cjs');
const { removeRecords, sweepRecords } = require('./run-dispatch-cleanup.cjs');
const { fixture, printedCalls } = require('./run-attribution-fixture.cjs');
const { carriedOut, first, folderOf, landItem, on, second, stateOf } = require('./run-carry-fixture.cjs');
const { turnOld } = require('./run-dispatch-forms-fixture.cjs');
const lib = require('./run-lib.cjs');
const { keepListing, nextSnapshot } = require('./run-listings.cjs');
const { dispatchClaims } = require('./run-review-span.cjs');
const { writeFile } = require('./test-write.cjs');

const two = (value) => `module.exports = ${value};\n`;
const refusedWith = (result, says) => {
  assert.equal(result.code, 2, result.out);
  assert.match(result.out, /^ERROR \[DISPATCH_PROOF\] /);
  assert.match(result.out, says);
};
/** Whether `item` is proven in the tree of `m`, with nothing outside. */
const proven = (m, item) => {
  const result = m.verify(item);
  assert.equal(result.code, 0, result.out);
  assert.deepEqual(result.data.outside, []);
  return result.data;
};

/** Item a, granted g.cjs, dispatched on the uncommitted edit of b, both accepted and each landed on its own, past the commit `from`. */
function reviewed(t) {
  const f = first(t, { a: ['a.cjs'], b: ['b.cjs'] });
  const from = f.git('rev-parse', 'HEAD');
  const b = f.start('--item', 'b');
  f.write('b.cjs', two(2));
  const a = f.start('--item', 'a');
  assert.equal(f.call('grant', a, '--path', path.join(f.root, 'g.cjs'), '--tree', f.root).code, 0);
  f.write('a.cjs', two(2));
  f.write('g.cjs', 'granted\n');
  f.accepted(a, ['a.cjs', 'g.cjs']);
  f.accepted(b, ['b.cjs']);
  landItem(f, 'a', 'a.cjs', 'g.cjs');
  landItem(f, 'b', 'b.cjs');
  return { f, a, b, from };
}

test('a reviewed item with a grant verifies on the second machine', (t) => {
  const { f, a, b } = reviewed(t);
  const m = second(t, f);
  writeFile(path.join(m.root, '.git/info/exclude'), 'mine.txt\n');
  m.write('mine.txt', 'a file of this machine alone\n');
  assert.match(m.verify('a').out, /no dispatch recorded for a/, 'nothing came with the branch');

  const { file, digest } = carriedOut(f);
  const taken = m.take(file, digest);
  assert.equal(taken.code, 0, taken.out);
  assert.deepEqual(taken.data.dispatches, [b, a], 'in the order they began');
  assert.deepEqual(taken.data.hidden, ['mine.txt']);
  for (const item of ['a', 'b']) proven(m, item);
  const [held] = proven(m, 'a').dispatches;
  assert.deepEqual([held.dispatch_id, held.changed, held.granted], [a, ['a.cjs', 'g.cjs'], ['g.cjs']]);

  const before = Math.max(...stateOf(f).seqs);
  const next = m.start('--item', 'a');
  const [record] = on(m, () => [dispatch.readRecord(m.root, next)]);
  assert.ok(record.beforeSnapshot.seq > before, `${record.beforeSnapshot.seq} comes after ${before}`);
  assert.deepEqual(m.log().map((fields) => fields[6]), [b, a, next]);
  m.write('mine.txt', 'changed since\n');
  assert.match(m.verify('b').out, /hides mine\.txt, new or changed since the dispatch baseline/, 'a hidden file is still held to what it was at the carry');
});

test('a clone that checks out CRLF takes the same carry', (t) => {
  const { f, from } = reviewed(t);
  const m = second(t, f, ['core.autocrlf=true']);
  assert.match(fs.readFileSync(path.join(m.root, 'other.cjs'), 'utf8'), /\r\n/);
  const without = m.verify('a', '--since', from);
  assert.deepEqual([without.code, without.data.outside], [2, ['g.cjs']], 'the grant did not come with the branch');
  const { file, digest } = carriedOut(f);
  const taken = m.take(file, digest);
  assert.equal(taken.code, 0, taken.out);
  on(m, () => {
    const now = dispatch.captureSnapshot(m.root);
    for (const record of dispatch.currentRecords(m.root)) {
      assert.equal(dispatch.same(dispatch.listed(m.root, record.beforeSnapshot), now, 'other.cjs'), true, 'a path nobody changed reads unchanged');
    }
  });
  for (const item of ['a', 'b']) proven(m, item);
  // The commit before the dispatch, named by hand, proves the item: the carried grant answers for g.cjs, and b's commit for b.cjs.
  const named = m.verify('a', '--since', from);
  assert.equal(named.code, 0, named.out);
  assert.deepEqual(named.data.outside, []);
  assert.deepEqual(named.data.explained, { granted: ['g.cjs'], siblings: [{ commit: f.git('rev-parse', 'HEAD'), items: ['b'], paths: ['b.cjs'] }], folded: [] });
});

test('a carry altered on the way is refused', (t) => {
  const { f, a } = reviewed(t);
  const m = second(t, f);
  const { file, digest } = carriedOut(f);
  const good = fs.readFileSync(file, 'utf8');
  const nothing = stateOf(m);
  writeFile(file, good.replace(/"g\.cjs"/, '"h.cjs"'));
  const altered = m.take(file, digest);
  refusedWith(altered, /is not the file --digest names/);
  assert.doesNotMatch(altered.out, new RegExp(dispatch.hash(fs.readFileSync(file, 'utf8'))), 'its own hash would be pasted back');
  writeFile(file, good);
  refusedWith(m.call('carry', 'alpha', '--in', file, '--tree', m.root), /pass it as --digest/);
  refusedWith(m.take(file, digest.slice(0, 12)), /is not the file --digest names/);
  refusedWith(m.take(`${file}.gone`, digest), /cannot be read/);
  refusedWith(m.call('carry', 'beta', '--in', file, '--digest', digest, '--tree', m.root), /holds the dispatches of alpha, not of beta/);
  const later = JSON.stringify({ ...JSON.parse(good), version: 1 });
  writeFile(file, later);
  refusedWith(m.take(file, dispatch.hash(later)), /in a form this runner does not read/);
  assert.deepEqual(stateOf(m), nothing, 'a refused carry wrote nothing');
  assert.deepEqual(nothing, { files: {}, seqs: [] }, 'no folder and no key either');
  for (const args of [['alpha'], ['alpha', '--in', file, '--out', file], []]) assert.equal(m.call('carry', ...args, '--tree', m.root).code, 1, args.join(' '));
  writeFile(file, good);
  assert.equal(m.take(file, digest).code, 0);
  assert.equal(proven(m, 'a').dispatches[0].dispatch_id, a);
});

test('a tree that dispatched on its own first is refused by the dispatch\'s id, and the same carry twice passes', (t) => {
  const { f, a } = reviewed(t);
  const { file, digest } = carriedOut(f);
  const own = second(t, f);
  const mine = own.start('--item', 'b');
  const before = stateOf(own);
  const refused = own.take(file, digest);
  refusedWith(refused, new RegExp(`dispatch ${mine} for b .*the file does not hold it`));
  assert.match(refused.out, /--since/);
  assert.deepEqual(stateOf(own), before);
  // The same id on another baseline is another dispatch.
  const named = second(t, f);
  named.start('--item', 'a', '--dispatch-id', a);
  refusedWith(named.take(file, digest), new RegExp(`dispatch ${a} for a .*the file does not hold it`));

  const m = second(t, f);
  assert.equal(m.take(file, digest).code, 0);
  const taken = stateOf(m);
  const again = m.take(file, digest);
  assert.equal(again.code, 0, again.out);
  assert.deepEqual(again.data.dispatches, []);
  assert.deepEqual(stateOf(m), taken, 'nothing is written a second time');
  proven(m, 'a');
  const later = m.start('--item', 'a');
  refusedWith(m.take(file, digest), new RegExp(`dispatch ${later} for a `));
  assert.notEqual(later, a);
});

test('an accept or a grant this tree holds and the file lacks is never written over', (t) => {
  const f = first(t, { a: ['a.cjs'], b: ['b.cjs'] });
  const a = f.start('--item', 'a');
  const b = f.start('--item', 'b');
  const early = carriedOut(f, 'early.json');
  f.write('a.cjs', two(2));
  f.accepted(a, ['a.cjs']);
  const accepted = stateOf(f);
  refusedWith(f.take(early.file, early.digest), new RegExp(`dispatch ${a} for a is accepted here`));
  assert.deepEqual(stateOf(f), accepted);
  const middle = carriedOut(f, 'middle.json');
  assert.equal(f.call('grant', b, '--path', path.join(f.root, 'g.cjs'), '--tree', f.root).code, 0);
  const granted = stateOf(f);
  refusedWith(f.take(middle.file, middle.digest), new RegExp(`dispatch ${b} for b is granted g\\.cjs here`));
  assert.deepEqual(stateOf(f), granted);
  // Accepted on both sides, each with another result: neither is the other's.
  const m = second(t, f);
  assert.equal(m.take(middle.file, middle.digest).code, 0);
  m.accepted(b, []);
  f.write('b.cjs', two(2));
  f.accepted(b, ['b.cjs']);
  const theirs = carriedOut(m, 'theirs.json');
  const held = stateOf(f);
  refusedWith(f.take(theirs.file, theirs.digest), new RegExp(`dispatch ${b} for b is accepted here`));
  assert.deepEqual(stateOf(f), held);
  // What does not read here is found before the first write as well.
  f.start('--item', 'a');
  const more = carriedOut(f, 'more.json');
  const n = second(t, f);
  assert.equal(n.take(middle.file, middle.digest).code, 0);
  writeFile(path.join(folderOf(n), `current-${dispatch.hash(['alpha', 'a'])}.json`), '{}');
  const damaged = stateOf(n);
  refusedWith(n.take(more.file, more.digest), /the current file of an item was changed/);
  assert.deepEqual(stateOf(n), damaged);
});

test('a grant for one item of a dispatch is that item\'s on the second machine, and a file that lacks whose it is changes nothing', (t) => {
  const f = first(t, { a: ['a.cjs'], b: ['b.cjs'] });
  const id = f.start('--items', 'a,b');
  const grant = (m, item) => assert.equal(m.call('grant', id, '--path', path.join(m.root, 'g.cjs'), '--item', item, '--tree', m.root).code, 0);
  grant(f, 'b');
  const early = carriedOut(f);
  const m = second(t, f);
  assert.equal(m.take(early.file, early.digest).code, 0);
  const claim = (item) => on(m, () => dispatchClaims(m.root, 'alpha', item));
  assert.deepEqual([claim('a'), claim('b')], [[], ['g.cjs']]);
  // The same path for the other item too, granted there: the first file does not say so, and a later one brings it back.
  grant(m, 'a');
  const held = stateOf(m);
  refusedWith(m.take(early.file, early.digest), new RegExp(`dispatch ${id} for a, b is granted g\\.cjs for a here and not in the file`));
  assert.deepEqual(stateOf(m), held);
  const back = carriedOut(m, 'back.json');
  assert.deepEqual(f.take(back.file, back.digest).data.dispatches, [id]);
  assert.deepEqual(on(f, () => dispatchClaims(f.root, 'alpha', 'a')), ['g.cjs']);
});

test('an intent worked on at the second machine comes back to the first, which holds a part of it already', (t) => {
  const f = first(t, { a: ['a.cjs'], b: ['b.cjs'] });
  writeFile(path.join(f.root, '.git/info/exclude'), 'own.txt\n');
  f.write('own.txt', 'a file of the first machine\n');
  const a = f.start('--item', 'a');
  f.write('a.cjs', two(2));
  f.accepted(a, ['a.cjs']);
  const b = f.start('--item', 'b');
  f.land('a.cjs');
  const m = second(t, f);
  const there = carriedOut(f);
  assert.equal(m.take(there.file, there.digest).code, 0);
  assert.equal(m.call('grant', b, '--path', path.join(m.root, 'g.cjs'), '--tree', m.root).code, 0);
  m.write('b.cjs', two(2));
  m.write('g.cjs', 'granted\n');
  m.accepted(b, ['b.cjs', 'g.cjs']);
  const again = m.start('--item', 'a');
  m.write('a.cjs', two(3));
  m.accepted(again, ['a.cjs']);
  m.land('a.cjs', 'b.cjs', 'g.cjs');
  f.git('pull', '-q', '--no-rebase', m.root, 'intent');

  // The file the first machine wrote holds less than it does now, and a dispatch its own runner was killed in left a listing under a number the second took.
  on(f, () => keepListing(f.root, nextSnapshot(f.root)));
  const listed = () => [1, 2, 3].map((seq) => fs.readFileSync(path.join(folderOf(f), `listings/${seq}.json`), 'utf8'));
  const own = listed();
  const back = carriedOut(m, 'back.json');
  const taken = f.take(back.file, back.digest);
  assert.equal(taken.code, 0, taken.out);
  assert.deepEqual(taken.data.dispatches, [b, again]);
  assert.deepEqual(listed(), own, 'what this machine recorded itself stays as it stands');
  assert.deepEqual(proven(f, 'a').dispatches[0].changed, ['a.cjs']);
  assert.deepEqual(proven(f, 'b').dispatches[0].granted, ['g.cjs']);
  assert.deepEqual(f.log().map((fields) => fields[6]), [a, b, again]);
  f.write('other.cjs', 'escaped\n');
  assert.deepEqual(f.verify('b').data.outside, ['other.cjs']);
});

test('a tree without the run branch\'s head, or without a baseline\'s commit, is refused by that commit', (t) => {
  const f = first(t, { a: ['a.cjs'] });
  const behind = second(t, f);
  f.git('commit', '-q', '--allow-empty', '-m', 'dispatched on this one');
  const lost = f.git('rev-parse', 'HEAD');
  const id = f.start('--item', 'a');
  f.git('commit', '-q', '--allow-empty', '--amend', '-m', 'and amended');
  f.write('a.cjs', two(2));
  f.accepted(id, ['a.cjs']);
  f.land('a.cjs');
  const { file, digest } = carriedOut(f);
  const head = f.git('rev-parse', 'HEAD');
  refusedWith(behind.take(file, digest), new RegExp(`stood on ${head}.*push the run branch there and pull it here first`));
  assert.deepEqual(stateOf(behind).files, {});
  const m = second(t, f);
  refusedWith(m.take(file, digest), new RegExp(`${lost}.*[Ff]etch`));
  assert.deepEqual(stateOf(m).files, {});
  m.git('fetch', '-q', '--upload-pack', 'git -c uploadpack.allowAnySHA1InWant=true upload-pack', f.root, lost);
  // Its commit is in the repository, and the branch that is checked out does not hold it.
  m.git('checkout', '-q', '--detach', 'HEAD~1');
  refusedWith(m.take(file, digest), new RegExp(`stood on ${head}`));
  m.git('checkout', '-q', 'intent');
  assert.equal(m.take(file, digest).code, 0);
  proven(m, 'a');
});

test('a halted item\'s escape is still its own', (t) => {
  const f = first(t, { a: ['a.cjs'] });
  const id = f.start('--item', 'a');
  const { file, digest } = carriedOut(f);
  const m = second(t, f);
  // The session moves the partial edits itself, before the carry or after it.
  m.write('other.cjs', 'escaped\n');
  m.write('new.cjs', 'escaped\n');
  assert.equal(m.take(file, digest).code, 0);
  m.write('a.cjs', two(2));
  const next = m.start('--item', 'a');
  m.accepted(next, ['a.cjs']);
  const result = m.verify('a');
  assert.equal(result.code, 2, result.out);
  assert.deepEqual(result.data.outside, ['new.cjs', 'other.cjs']);
  assert.deepEqual(on(m, () => dispatch.lineage(m.root, dispatch.readRecord(m.root, next)).map((record) => record.dispatchId)), [next, id]);
});

test('a file a builder made and hid is new on the second machine too, also where a line hides it', (t) => {
  const f = first(t, { a: ['a.cjs'] });
  writeFile(path.join(f.root, '.git/info/exclude'), 'both.txt\n');
  f.write('both.txt', 'hidden on both before any dispatch\n');
  const id = f.start('--item', 'a');
  f.write('a.cjs', two(2));
  f.write('escape.txt', 'hidden\n');
  f.write('seen.txt', 'in sight\n');
  writeFile(path.join(f.root, '.git/info/exclude'), 'both.txt\nescape.txt\n');
  f.acceptedPast(id, ['a.cjs']);
  f.land('a.cjs');
  const m = second(t, f);
  writeFile(path.join(m.root, '.git/info/exclude'), 'both.txt\nescape.txt\nseen.txt\nmine/\n');
  for (const name of ['both.txt', 'escape.txt', 'seen.txt']) m.write(name, fs.readFileSync(path.join(f.root, name), 'utf8'));
  m.write('mine/notes.txt', 'of this machine\n');
  const { file, digest } = carriedOut(f);
  const taken = m.take(file, digest);
  assert.equal(taken.code, 0, taken.out);
  assert.deepEqual(taken.data.hidden, ['mine/']);
  assert.match(m.verify('a').out, /hides escape\.txt, seen\.txt, new or changed since the dispatch baseline/);
});

test('an item taken back and corrected keeps the newest attempt current', (t) => {
  // The records lie under the hash of their id, so these two are read in the wrong order.
  const [early, late] = ['d-1', 'd-2', 'd-3', 'd-4'].sort((one, other) => (dispatch.hash(one) < dispatch.hash(other) ? 1 : -1));
  const f = first(t, { a: ['a.cjs'], b: ['b.cjs'] });
  f.start('--items', 'a,b', '--dispatch-id', early);
  f.write('a.cjs', two(2));
  f.write('b.cjs', two(2));
  f.accepted(early, ['a.cjs', 'b.cjs']);
  f.start('--items', 'a,b', '--dispatch-id', late);
  f.write('a.cjs', two(3));
  f.accepted(late, ['a.cjs']);
  f.land('a.cjs', 'b.cjs');
  const m = second(t, f);
  const { file, digest } = carriedOut(f);
  assert.deepEqual(m.take(file, digest).data.dispatches, [early, late]);
  const read = proven(m, 'a');
  assert.deepEqual([read.dispatches[0].dispatch_id, read.dispatches[0].changed], [late, ['a.cjs', 'b.cjs']]);
});

test('a carry cut off at any write leaves a tree the same carry finishes, and that verifies nothing on the way', (t) => {
  const { f, a } = reviewed(t);
  const again = f.start('--item', 'a');
  f.write('a.cjs', two(3));
  f.accepted(again, ['a.cjs']);
  const { file, digest } = carriedOut(f);
  f.land('a.cjs');
  const m = second(t, f);
  const rename = fs.renameSync;
  const { carry } = require('./run-carry.cjs');
  const take = () => on(m, () => carry('alpha', { tree: m.root, cwd: m.root, in: file, digest }));
  const last = Math.max(...stateOf(f).seqs);
  let writes = 0;
  for (let at = 1, more = true; more; at += 1) {
    fs.rmSync(m.cache, { recursive: true, force: true });
    let count = 0;
    fs.renameSync = (...args) => {
      count += 1;
      assert.equal(fs.existsSync(path.join(folderOf(m), 'sequence.lock')), true, 'no snapshot of this tree is taken meanwhile');
      if (count === at) throw new Error('killed');
      return rename(...args);
    };
    try { take(); more = false; } catch (error) { assert.equal(error.message, 'killed', error.stack); writes += 1; } finally { fs.renameSync = rename; }
    if (at > 2) assert.equal(fs.readFileSync(path.join(folderOf(m), 'sequence'), 'utf8'), `${last}\n`, 'what starts here now comes after every carried one');
    const { payload, out } = take();
    if (!more) assert.deepEqual([payload.dispatches, out], [[], [`${m.root} holds every dispatch of the file already`]]);
    const read = on(m, () => dispatch.effective(m.root, dispatch.loadDispatch(m.root, { intent: 'alpha', item: 'a' })));
    assert.deepEqual([read.record.dispatchId, [...read.ids], read.claimed], [again, [again, a], ['a.cjs', 'g.cjs']], `cut off at write ${at}`);
    assert.equal(m.log().length, 3, `cut off at write ${at}`);
  }
  // The index, the counter, and per dispatch its record, its current file and two listings, then the log.
  assert.equal(writes, 15);
  proven(m, 'a');
});

test('records of the form before version 3 carry as well, and so do theirs onto a tree that still holds that form', (t) => {
  const { f, a, b } = reviewed(t);
  on(f, () => turnOld(f.root));
  const m = second(t, f);
  const { file, digest } = carriedOut(f);
  assert.equal(m.take(file, digest).code, 0);
  for (const item of ['a', 'b']) proven(m, item);
  const next = m.start('--item', 'b');
  m.write('b.cjs', two(3));
  m.accepted(next, ['b.cjs']);
  m.land('b.cjs');
  f.git('pull', '-q', '--no-rebase', m.root, 'intent');
  const back = carriedOut(m, 'back.json');
  const taken = f.take(back.file, back.digest);
  assert.equal(taken.code, 0, taken.out);
  assert.deepEqual(taken.data.dispatches, [next]);
  assert.deepEqual(on(f, () => [a, b, next].map((id) => dispatch.readRecord(f.root, id).version)), [2, 2, 3]);
  for (const item of ['a', 'b']) proven(f, item);
});

test('what a carry wrote stays while its tree or its intent does, and goes with both as a tree\'s own records do', (t) => {
  const { f } = reviewed(t);
  const m = second(t, f);
  const { file, digest } = carriedOut(f);
  assert.equal(m.take(file, digest).code, 0);
  const folder = folderOf(m);
  const primary = path.join(m.dir, 'primary');
  on(m, () => {
    const sweep = () => sweepRecords(m.root, lib.readLedger(m.root));
    assert.deepEqual(sweep(), []);
    assert.match(removeRecords(m.root, m.root, folder)[0], /: its tree .* stands$/);
    // The same clone under another path is the primary checkout left once the tree is gone.
    fs.renameSync(m.root, primary);
    const cache = path.join(m.cache, 'specsmd-inferno');
    fs.renameSync(path.join(cache, 'repo'), path.join(cache, 'primary'));
    const moved = path.join(cache, 'primary/dispatch', path.basename(folder));
    assert.match(removeRecords(primary, m.root, moved)[0], /it holds records of alpha, which is not closed$/);
    execFileSync('git', ['checkout', '-q', '-b', 'main'], { cwd: primary });
    const state = path.join(primary, '.specs-inferno/state.yaml');
    writeFile(state, fs.readFileSync(state, 'utf8').replace(/status: (in_progress|pending)/g, 'status: completed'));
    assert.deepEqual(removeRecords(primary, m.root, moved), [`removed ${moved}, the dispatch records of ${m.root}`]);
    assert.equal(fs.existsSync(moved), false, 'listings, counter and index included');
  });
});

test('a machine without the records is told how they come over, by each refusal and by the worktree step', (t) => {
  const { f } = reviewed(t);
  const m = second(t, f);
  const calls = [`carry alpha --out <file> --tree <its tree>`, `carry alpha --in <file> --digest <sha256> --tree ${m.root}`];
  const never = m.verify('a');
  assert.equal(never.code, 2, never.out);
  assert.match(never.out, /no dispatch recorded for a: /);
  assert.deepEqual(printedCalls(never.out), calls);
  assert.ok(never.out.indexOf('carry alpha') < never.out.indexOf('--since'), 'the carry comes first');
  m.start('--item', 'a');
  fs.rmSync(folderOf(m), { recursive: true });
  const logged = m.verify('a');
  assert.match(logged.out, /was logged, but .* has no record of it/);
  assert.deepEqual(printedCalls(logged.out), calls);
  assert.ok(logged.out.indexOf('carry alpha') < logged.out.indexOf('--since'));
});

test('worktree on a run branch that was there already says to carry first, unless this machine dispatched on it', (t) => {
  const f = fixture(t, { a: ['a.cjs'] });
  const branch = 'inferno-intent/alpha-20260901T000000Z';
  f.git('checkout', '-q', 'main');
  const state = path.join(f.root, '.specs-inferno/state.yaml');
  writeFile(state, fs.readFileSync(state, 'utf8').replace('    status: in_progress\n', `    status: in_progress\n    claimed_by: ${branch}\n`));
  f.git('commit', '-qam', 'claimed');
  const tree = path.join(path.dirname(f.root), 'run');
  const open = () => f.human('worktree', 'alpha', '--path', tree);
  const drop = () => f.git('worktree', 'remove', '--force', tree);
  const made = open();
  assert.equal(made.code, 0, made.out);
  assert.doesNotMatch(made.out, /carry/, 'a branch cut here was built nowhere else');
  assert.doesNotMatch(open().out, /carry/, 'nor does a tree that stands say it');
  drop();
  const known = open();
  assert.equal(known.code, 0, known.out);
  const [line, ...more] = known.out.split('\n').filter((one) => /carry/.test(one));
  assert.deepEqual(more, []);
  assert.match(line, /before the first dispatch-log here/);
  assert.deepEqual(printedCalls(line), ['carry alpha --out <file> --tree <its tree>', `carry alpha --in <file> --digest <sha256> --tree ${tree}`]);
  for (const args of [['--out'], ['--digest', 'none', '--in']]) {
    const elsewhere = f.call('carry', 'alpha', ...args, path.join(path.dirname(f.root), 'carry.json'), '--tree', f.root);
    assert.match(elsewhere.out, /\[INTENT_TREE\] carry alpha: /, 'the records are those of the intent\'s own tree');
  }
  assert.equal(f.call('dispatch-log', 'alpha', '--item', 'a', '--tier', 'strong', '--agent', 'builder', '--tree', tree).code, 0);
  drop();
  assert.doesNotMatch(open().out, /carry/);
});
