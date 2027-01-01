'use strict';

// No review is printed while the copies it reads in would bring the disk they land on within its reserve, whoever makes them: an
// item, several items, a lens a record waits for, a part, the intent. The print names what is free, what has to stay free and
// every copy of any tree of the repository that stands there, and it prints the call that removes the recorded ones alone.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { CONFIG, git, repo, run, worktree, write } = require('./review-fixture.cjs');
const lib = require('./run-lib.cjs');
const { LINUX, worker } = require('./run-review-copy-fixture.cjs');
const { copyPath, recordedCopies, reviewerCopy } = require('./run-review-copy.cjs');
const { deltas, detached, dispatches, lensFile, noteFile, noteOf, recordedOnly, signature } = require('./run-review-items-fixture.cjs');
const { notedRanges } = require('./run-review-quality.cjs');
const { FREE } = require('./test-disk.cjs');
const { tempDir } = require('./test-temp.cjs');
const { writeFile } = require('./test-write.cjs');

const shown = (result) => result.out + result.err;
const LENSES = ['contract', 'quality'];
const GB = 1e9;
const CLEAR = /^then run\.cjs review --clear-copies --tree \S+ removes /m;

/** What `act` gives while `bytes` are free on the disk of every host. */
function withFree(bytes, act) {
  process.env[FREE] = String(bytes);
  try {
    return act();
  } finally {
    delete process.env[FREE];
  }
}
/** Less than the reserve and a copy, however small the host is. */
const TIGHT = 10 * GB + 4096;

const copiesOf = (tree, id) => LENSES.map((lens) => copyPath(tree, `${id}-${lens}`));
/** How a line of a copy no record removes ends. */
const byHand = (dir) => `. When it is nobody's, remove it with git worktree remove ${dir}`;
/** The line a print has for the copy at `dir`. */
const lineOf = (out, dir) => out.split('\n').find((line) => line.startsWith(`  ${dir}: `)) || '';
/** Run the call a refusal prints to remove what may go. */
const cleared = (h, out) => run(h.f, /^then run\.cjs (review --clear-copies \S+ \S+)/m.exec(out)[1].split(' '));

/** A print that was refused for want of room: nothing of it went out, was made or was noted. */
function refusedFor(h, result, ids, before) {
  assert.equal(result.code, 3, shown(result));
  assert.doesNotMatch(result.out, /^dispatch /m);
  assert.deepEqual(detached(h.tree), before);
  process.env.XDG_CACHE_HOME = h.f.cache;
  for (const [id, prints] of Object.entries(ids)) assert.equal(notedRanges(h.tree, 'alpha', id).length, prints, id);
}

test('with less free than the reserve and the copies the print refuses, names what is free, the reserve and each copy that stands, and the call removes the recorded ones alone', () => {
  const h = deltas();
  for (const id of ['a-one', 'a-two']) assert.equal(h.call('--item', id).code, 3);
  recordedOnly(h.tree, 'a-one');
  const stand = [...copiesOf(h.tree, 'a-one'), ...copiesOf(h.tree, 'a-two')].sort();
  const refused = withFree(TIGHT, () => h.call('--item', 'a-three'));
  refusedFor(h, refused, { 'a-three': 0 }, stand);
  assert.match(refused.out, /^no room for the 2 copies this review reads in: 10\.0 GB is free on the disk of \S+, each copy takes about 1 MB, and 10 GB of it stays free \(review\.disk_reserve_gb\)/m);
  assert.match(refused.out, /Nothing is printed, noted or copied/);
  for (const [at, lens] of LENSES.entries()) {
    assert.equal(lineOf(refused.out, copiesOf(h.tree, 'a-one')[at]), `  ${copiesOf(h.tree, 'a-one')[at]}: the ${lens} review of a-one (alpha), recorded`);
    assert.equal(lineOf(refused.out, copiesOf(h.tree, 'a-two')[at]), `  ${copiesOf(h.tree, 'a-two')[at]}: the ${lens} review of a-two (alpha), not recorded yet`);
  }
  assert.match(refused.out, CLEAR);
  assert.match(refused.out, new RegExp(`^then run\\.cjs review --item a-three --tree ${h.tree}$`, 'm'));
  const told = JSON.parse(withFree(TIGHT, () => h.call('--item', 'a-three', '--json')).out);
  assert.deepEqual([told.owed, told.free, told.reserve, told.copies.filter(({ goes }) => goes).map(({ dir }) => dir).sort()],
    ['disk', Math.floor(TIGHT / 4096) * 4096, 10 * GB, copiesOf(h.tree, 'a-one').sort()]);

  const gone = cleared(h, refused.out);
  assert.equal(gone.code, 0, shown(gone));
  assert.deepEqual(detached(h.tree), copiesOf(h.tree, 'a-two').sort());
  for (const dir of copiesOf(h.tree, 'a-one')) assert.ok(gone.out.includes(`removed ${dir}: `), gone.out);

  // Now every one that stands serves a review in flight, whose record removes it.
  const waits = withFree(TIGHT, () => h.call('--item', 'a-three'));
  refusedFor(h, waits, { 'a-three': 0 }, copiesOf(h.tree, 'a-two').sort());
  assert.doesNotMatch(waits.out, /--clear-copies/);
  assert.match(waits.out, new RegExp(`^none of them may go: this review waits for their records, which remove them, then run\\.cjs review --item a-three --tree ${h.tree}$`, 'm'));
  const none = run(h.f, ['review', '--clear-copies', '--tree', h.tree]);
  assert.equal(none.code, 0, shown(none));
  assert.deepEqual(detached(h.tree), copiesOf(h.tree, 'a-two').sort());

  // The disk has room again, and the same call goes out.
  const sent = withFree(10 * GB + 1e8, () => h.call('--item', 'a-three'));
  assert.equal(dispatches(sent.out).length, 2, shown(sent));
});

test('a copy that stands takes no new room, at its HEAD or put back to the next one, and a print that makes one counts that one', () => {
  const h = deltas();
  assert.equal(h.call('--item', 'a-one').code, 3);
  assert.equal(dispatches(withFree(1, () => h.call('--item', 'a-one')).out).length, 2);
  h.changed(['a-one'], 'once more');
  const moved = withFree(1, () => h.call('--item', 'a-one'));
  assert.equal(dispatches(moved.out).length, 2, shown(moved));
  fs.rmSync(copiesOf(h.tree, 'a-one')[1], { recursive: true });
  const one = withFree(1, () => h.call('--item', 'a-one'));
  assert.equal(one.code, 3);
  assert.match(one.out, /^no room for the copy this review reads in: /m, shown(one));
  assert.doesNotMatch(one.out, /^dispatch /m);
});

test('room for one copy is none for two', () => {
  const { copySize } = require('./run-disk.cjs');
  const h = deltas();
  const between = 10 * GB + Math.ceil(1.5 * copySize(h.tree));
  const both = withFree(between, () => h.call('--item', 'a-one'));
  refusedFor(h, both, { 'a-one': 0 }, []);
  assert.match(both.out, /^no room for the 2 copies this review reads in: /m);
  assert.equal(h.call('--item', 'a-one').code, 3);
  git(h.tree, ['worktree', 'remove', '--force', copiesOf(h.tree, 'a-one')[1]]);
  const one = withFree(between, () => h.call('--item', 'a-one'));
  assert.equal(dispatches(one.out).length, 2, shown(one));
});

test('every print of a reader\'s copy asks first: several items, a lens a record waits for, and the intent', () => {
  const h = deltas();
  const joint = withFree(TIGHT, () => h.call('--items', 'a-one,a-two,a-three'));
  refusedFor(h, joint, { 'a-one': 0, 'a-two': 0, 'a-three': 0 }, []);
  assert.match(joint.out, /^no room for the 2 copies this review reads in: /m, 'one per lens, and not one per item');
  assert.match(joint.out, /^no reviewer's copy of this repository stands there, so free that disk another way, then run\.cjs review --items a-one,a-two,a-three --tree /m);

  assert.equal(h.call('--item', 'a-one').code, 3);
  h.wrote('a-one', '# read again\n');
  git(h.tree, ['checkout', '-q', '--', lensFile('a-one', 'quality')]);
  git(h.tree, ['worktree', 'remove', '--force', copiesOf(h.tree, 'a-one')[1]]);
  const waiting = withFree(TIGHT, () => h.record('a-one', 'second'));
  refusedFor(h, waiting, { 'a-one': 2 }, [copiesOf(h.tree, 'a-one')[0]]);
  assert.match(waiting.out, /^no room for the copy this review reads in: /m);
  assert.match(waiting.out, /then run\.cjs review --item a-one --reviewer <agent-id> --quality-reviewer <quality-agent-id> --tree /);

  const whole = deltas({ reviewed: [] });
  whole.commit({ '.specs-inferno/intents/alpha/scan.yaml': 'lines: []\n' }, 'the scan');
  const intent = withFree(TIGHT, () => whole.call());
  refusedFor(whole, intent, {}, []);
  assert.match(intent.out, new RegExp(`another way, then run\\.cjs review --tree ${whole.tree}$`, 'm'));
  const sent = whole.call();
  assert.match(sent.out, /^dispatch specsmd-inferno-reviewer /m);
  assert.equal(JSON.parse(whole.call('--json').out).copy, copyPath(whole.tree, 'intent'));
  const beside = withFree(TIGHT, () => whole.call('--item', 'a-one'));
  assert.equal(lineOf(beside.out, copyPath(whole.tree, 'intent')), `  ${copyPath(whole.tree, 'intent')}: the intent review of alpha, not recorded yet`);
  const intentLine = (text) => {
    write(whole.tree, '.specs-inferno/intents/alpha/review.yaml', text);
    git(whole.tree, ['add', '-A']);
    git(whole.tree, ['commit', '-qm', 'the intent review']);
    return lineOf(withFree(TIGHT, () => whole.call('--item', 'a-one')).out, copyPath(whole.tree, 'intent'));
  };
  assert.match(intentLine('verdict: clean\n'), /, not recorded yet$/, 'a sibling committed what its reader wrote so far');
  assert.match(intentLine(`verdict: clean\n${signature(git(whole.tree, ['rev-parse', 'HEAD']), 'rev-i')}`), /, recorded$/);
});

test('each part of a cut lens counts, and a part whose copy is gone is not sent again without room', () => {
  const { shop } = require('./run-review-parts-fixture.cjs');
  const h = shop();
  const first = withFree(TIGHT, () => h.call());
  assert.match(first.out, /^no room for the 5 copies this review reads in: /m, 'two per lens and the breaker');
  assert.doesNotMatch(first.out, /^dispatch /m);
  const sent = h.print();
  const gone = /^ {2}copy (\S+):/m.exec(sent.contract[1].lines.join('\n'))[1];
  h.say('contract', 1);
  git(h.tree, ['worktree', 'remove', '--force', gone]);
  const waits = withFree(TIGHT, () => h.call());
  assert.equal(waits.code, 3, waits.all);
  assert.match(waits.out, /^no room for the copy this review reads in: /m);
  assert.ok(!fs.existsSync(gone));
  assert.match(h.call().out, /^waiting on part 2 of 2 of the contract lens of a-one$/m);
  assert.ok(fs.existsSync(gone));
});

test('a copy is judged by the ledger and the HEAD of its own tree, and one of a tree that is gone by nothing', () => {
  const h = deltas();
  const other = worktree(h.f, 'billing');
  git(other, ['merge', '-q', '--ff-only', git(h.tree, ['rev-parse', 'HEAD'])]);
  const inOther = (...args) => run(h.f, ['review', ...args, '--tree', other]);
  for (const id of ['a-one', 'a-two']) {
    assert.equal(h.call('--item', id).code, 3);
    assert.equal(inOther('--item', id).code, 3);
  }
  recordedOnly(h.tree, 'a-one');
  recordedOnly(other, 'a-two');
  const refused = withFree(TIGHT, () => h.call('--item', 'a-three'));
  const says = (tree, id) => lineOf(refused.out, copiesOf(tree, id)[0]).split(', ').at(-1);
  assert.deepEqual([says(h.tree, 'a-one'), says(h.tree, 'a-two'), says(other, 'a-one'), says(other, 'a-two')],
    ['recorded', 'not recorded yet', 'not recorded yet', 'recorded'], refused.out);
  const gone = cleared(h, refused.out);
  assert.equal(gone.code, 0, shown(gone));
  const left = [...copiesOf(h.tree, 'a-two'), ...copiesOf(other, 'a-one')].sort();
  assert.deepEqual(detached(h.tree), left);

  git(h.f.root, ['worktree', 'remove', '--force', other]);
  const after = withFree(TIGHT, () => h.call('--item', 'a-three'));
  const [lone] = copiesOf(other, 'a-one');
  assert.equal(lineOf(after.out, lone), `  ${lone}: the contract review of a-one (alpha), and its tree is gone, so nothing says whether it is recorded${byHand(lone)}`, after.out);
  assert.doesNotMatch(after.out, /--clear-copies/);
  assert.match(after.out, /^none of them may go: this review waits for the records of 2 of the 4, which remove those, then run\.cjs review --item a-three /m);
  for (const copy of copiesOf(h.tree, 'a-two')) git(h.tree, ['worktree', 'remove', '--force', copy]);
  assert.match(withFree(TIGHT, () => h.call('--item', 'a-three')).out,
    /^none of them may go by itself, and nothing says that a record will remove one: remove by hand what is nobody's, then run\.cjs review --item a-three /m);
  const kept = run(h.f, ['review', '--clear-copies', '--tree', h.tree]);
  assert.ok(kept.out.includes(`git worktree remove ${lone}`), shown(kept));
  assert.deepEqual(detached(h.tree), copiesOf(other, 'a-one').sort());
});

test('a review file that somebody else committed is no record of it: a first one, a delta, one written in place, and one that signs itself', () => {
  const h = deltas({ reviewed: ['a-one', 'a-two', 'a-four'] });
  for (const id of ['a-one', 'a-two', 'a-three', 'a-four']) assert.equal(h.call('--item', id).code, 3);
  const stand = detached(h.tree);
  const has = (id, lens) => fs.readFileSync(path.join(h.tree, lensFile(id, lens)), 'utf8');
  h.wrote('a-one');
  const before = `# further\n${has('a-two', 'quality')}`;
  for (const lens of LENSES) write(h.tree, lensFile('a-two', lens), `# so far\n${has('a-two', lens)}`);
  h.wrote('a-three');
  write(h.tree, lensFile('a-four'), `${has('a-four').replace(/^(tree|commit|reviewer): .*\n/gm, '')}${signature(git(h.tree, ['rev-parse', 'HEAD']), 'rev-own')}`);
  h.commit({ 'src/e.ts': 'of a sibling\n' }, 'all there is');
  const refused = withFree(TIGHT, () => h.call('--item', 'a-five'));
  for (const copy of stand) assert.match(lineOf(refused.out, copy), /, not recorded yet$/, refused.out);
  assert.equal(run(h.f, ['review', '--clear-copies', '--tree', h.tree]).code, 0);
  assert.deepEqual(detached(h.tree), stand);
  for (const id of ['a-one', 'a-two', 'a-three', 'a-four']) recordedOnly(h.tree, id);
  // A record signs the file of each lens it holds, so one without, or with what an older record wrote, says its reader is at work still.
  write(h.tree, lensFile('a-one', 'quality'), 'item: a-one\n');
  write(h.tree, lensFile('a-two', 'quality'), before);
  git(h.tree, ['commit', '-qam', 'two quality reviews so far']);
  assert.equal(run(h.f, ['review', '--clear-copies', '--tree', h.tree]).code, 0);
  assert.deepEqual(detached(h.tree), ['a-one', 'a-two'].map((id) => copiesOf(h.tree, id)[1]));
});

test('what no note says is a copy is not named, and one that is being made, stands on a branch or says no review is named and stays', () => {
  const h = deltas();
  for (const id of ['a-one', 'a-two', 'a-three']) assert.equal(h.call('--item', id).code, 3);
  const [halfway, branched] = copiesOf(h.tree, 'a-one');
  const old = copiesOf(h.tree, 'a-two')[0];
  const { head, ...cut } = noteOf(halfway);
  assert.ok(head);
  writeFile(noteFile(halfway), JSON.stringify(cut));
  git(branched, ['checkout', '-q', '-b', 'kept-by-hand']);
  // As the flow before this one noted it.
  writeFile(noteFile(old), JSON.stringify({ tree: fs.realpathSync(h.tree), head: noteOf(old).head, failed: '' }));
  const strange = copyPath(h.tree, 'a-five-contract');
  git(h.tree, ['worktree', 'add', '-q', '--detach', strange]);
  for (const id of ['a-one', 'a-two']) recordedOnly(h.tree, id);
  const { out } = withFree(TIGHT, () => h.call('--item', 'a-four'));
  assert.ok(lineOf(out, halfway).endsWith(`, still being made, or cut off while it was${byHand(halfway)}`), out);
  assert.ok(lineOf(out, branched).endsWith(`, which stands on branch kept-by-hand${byHand(branched)}`), out);
  assert.ok(lineOf(out, old).endsWith(`: a copy whose note names no review${byHand(old)}`), out);
  assert.equal(lineOf(out, strange), '');
  cleared(h, out);
  assert.deepEqual(detached(h.tree).concat(branched).sort(), [halfway, branched, old, strange, ...copiesOf(h.tree, 'a-three')].sort(), 'only the quality copy of a-two was recorded and free');
});

test('a recorded copy a process is at work in stays, and so does the one its reader may still answer in', { skip: !LINUX && 'needs /proc' }, async (t) => {
  const h = deltas();
  for (const id of ['a-one', 'a-two']) assert.equal(h.call('--item', id).code, 3);
  const [busy, free] = copiesOf(h.tree, 'a-one');
  const at = worker(t, busy);
  recordedOnly(h.tree, 'a-one');
  recordedOnly(h.tree, 'a-two');
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-two', true), []);
  const answers = copiesOf(h.tree, 'a-two')[0];
  const { out } = withFree(TIGHT, () => h.call('--item', 'a-three'));
  assert.ok(lineOf(out, busy).endsWith(`, recorded, and process ${at.pid} runs in it`), out);
  assert.match(lineOf(out, answers), /, recorded, and its reader may still answer a criterion$/);
  assert.match(lineOf(out, free), /, recorded$/);
  const gone = cleared(h, out);
  assert.deepEqual(detached(h.tree), [busy, answers].sort(), shown(gone));
  assert.ok(fs.existsSync(path.join(busy, 'receipts.txt')));
  assert.match(withFree(TIGHT, () => h.call('--item', 'a-three')).out, /^none of them may go: this review waits for the record of 1 of the 2, which removes that one, and for the processes in 1, then /m);
  await at.end();
  assert.equal(run(h.f, ['review', '--clear-copies', '--tree', h.tree]).code, 0);
  assert.deepEqual(detached(h.tree), [answers]);
  // The record of the answer is the end of it.
  recordedOnly(h.tree, 'a-two');
  assert.equal(run(h.f, ['review', '--clear-copies', '--tree', h.tree]).code, 0);
  assert.deepEqual(detached(h.tree), []);
});

test('the copy of an item that landed or was deferred since its print waits for nobody, and that of one that had landed before it does', () => {
  const h = deltas();
  const state = path.join(h.tree, '.specs-inferno/state.yaml');
  const nowReads = (id, status) => {
    const text = fs.readFileSync(state, 'utf8');
    const at = text.indexOf(`- id: ${id}`);
    writeFile(state, text.slice(0, at) + text.slice(at).replace('status: pending', `status: ${status}`));
  };
  nowReads('a-three', 'completed');
  for (const id of ['a-one', 'a-two', 'a-three']) assert.equal(h.call('--item', id).code, 3);
  recordedOnly(h.tree, 'a-one');
  recordedCopies(h.tree, 'alpha', 'a-one', true);
  const [answers] = copiesOf(h.tree, 'a-one');
  const ask = () => withFree(TIGHT, () => h.call('--item', 'a-four')).out;
  assert.match(lineOf(ask(), answers), /, recorded, and its reader may still answer a criterion$/);
  nowReads('a-one', 'completed');
  nowReads('a-two', 'deferred');
  const out = ask();
  assert.match(lineOf(out, answers), /, recorded$/);
  cleared(h, out);
  assert.deepEqual(detached(h.tree), copiesOf(h.tree, 'a-three').sort());
});

test('a joint copy goes once each of its items is recorded or deferred, and names the ones that are not', () => {
  const h = deltas();
  const [contract, quality] = dispatches(h.call('--items', 'a-one,a-two,a-three').out).map((lines) => /^ {2}copy (\S+): /m.exec(lines.join('\n'))[1]);
  recordedOnly(h.tree, 'a-one');
  const ask = () => withFree(TIGHT, () => h.call('--item', 'a-four')).out;
  assert.equal(lineOf(ask(), contract), `  ${contract}: the contract review of a-one, a-three and a-two (alpha), not recorded yet for a-three and a-two`);
  recordedOnly(h.tree, 'a-two');
  const state = path.join(h.tree, '.specs-inferno/state.yaml');
  const text = fs.readFileSync(state, 'utf8');
  const at = text.indexOf('- id: a-three');
  writeFile(state, text.slice(0, at) + text.slice(at).replace('status: pending', 'status: deferred'));
  const out = ask();
  for (const copy of [contract, quality]) assert.match(lineOf(out, copy), /, recorded$/);
  // One a process held while its last item went serves nobody, and no item stands in its note.
  writeFile(noteFile(contract), JSON.stringify({ ...noteOf(contract), for: [], done: true }));
  assert.equal(lineOf(ask(), contract), `  ${contract}: the contract review of no item any more (alpha), recorded`);
  cleared(h, out);
  assert.deepEqual(detached(h.tree), []);
});

test('--clear-copies is a call of its own', () => {
  const h = deltas({ reviewed: [] });
  for (const more of [['--item', 'a-one'], ['--items', 'a-one,a-two'], ['--fold'], ['--wait']]) {
    const refused = h.call('--clear-copies', ...more);
    assert.equal(refused.code, 1, shown(refused));
    assert.match(refused.err, /BAD_ARGS.*--clear-copies with --tree alone/);
  }
});

test('review.disk_reserve_gb is one whole number from 1 to 1000, a --config file inherits it, and the print keeps to it', () => {
  const { reviewDiskReserve } = require('./run-config-gates.cjs');
  const dir = tempDir('inferno-reserve-key-');
  const config = (name, value) => {
    write(dir, name, `${CONFIG.replace('review:\n', `review:\n${value === null ? '' : `  disk_reserve_gb: ${value}\n`}`)}`);
    return path.join(dir, name);
  };
  for (const value of ['0', '1001', 'none', '2.5', '-5', '[5]', '"5 GB"']) {
    assert.throws(() => lib.readConfig(dir, config('bad.yaml', value)), (error) => {
      assert.equal(error.code, 'BAD_CONFIG', value);
      assert.match(error.message, /review\.disk_reserve_gb in \S*bad\.yaml must be a whole number from 1 to 1000: "disk_reserve_gb: 10" under review:/);
      return true;
    }, value);
  }
  for (const value of ['1', '1000', '"25"']) assert.equal(reviewDiskReserve(lib.readConfig(dir, config('good.yaml', value))), Number(value.replaceAll('"', '')));
  for (const given of [lib.readConfig(dir, config('none.yaml', null)), {}]) assert.equal(reviewDiskReserve(given), 10);
  const f = repo({ config: CONFIG.replace('review:\n', 'review:\n  disk_reserve_gb: 20\n') });
  write(f.root, '.specs-inferno/config.other.yaml', 'models:\n  strong: other\nreview:\n  model: other\n');
  assert.equal(reviewDiskReserve(lib.readConfig(f.root, '.specs-inferno/config.other.yaml')), 20);
  const refused = withFree(19 * GB + 4096, () => run(f, ['review', '--item', 'a-one', '--tree', f.root]));
  assert.match(refused.out, /: 19\.0 GB is free on the disk of \S+, .* and 20 GB of it stays free /, shown(refused));
  assert.match(withFree(20 * GB + 1e8, () => run(f, ['review', '--item', 'a-one', '--tree', f.root])).out, /^dispatch /m);
});

test('a copy is counted once per HEAD with what its bootstrap installed, the last one tells the size of the next, and before the first git\'s own files do', () => {
  const disk = require('./run-disk.cjs');
  const h = deltas({ reviewed: [] });
  const MB = 1e6;
  h.commit({ 'assets/film.bin': 'x'.repeat(2 * MB), '.gitignore': 'build/\n' }, 'a film');
  write(h.tree, 'build/out.bin', 'x'.repeat(30 * MB));
  const own = disk.copySize(h.tree);
  assert.ok(own > 2 * MB && own < 3 * MB, `${own}: what a build left there is in no copy`);
  const config = (mb) => ({ worktree: { bootstrap: [`head -c ${mb * MB} /dev/zero > .git-installed; echo .git-installed >> "$(git rev-parse --git-common-dir)/info/exclude"`] } });
  process.env.XDG_CACHE_HOME = h.f.cache;
  const first = reviewerCopy(h.tree, config(5), 'a-one-contract').dir;
  const size = disk.copySize(h.tree);
  assert.ok(size > 7 * MB && size < 8 * MB, `${size}`);
  write(first, 'scratch.bin', 'x'.repeat(9 * MB));
  reviewerCopy(h.tree, config(7), 'a-two-contract');
  assert.equal(disk.copySize(h.tree), size, 'another copy at this HEAD is the same');
  h.changed(['a-one'], 'moved');
  reviewerCopy(h.tree, config(7), 'a-three-contract');
  const next = disk.copySize(h.tree);
  assert.ok(next > 9 * MB && next < 10 * MB, `${next}`);
  // A half one tells nothing.
  h.changed(['a-one'], 'moved on');
  reviewerCopy(h.tree, { worktree: { bootstrap: ['exit 3'] } }, 'a-five-contract');
  assert.equal(disk.copySize(h.tree), next);
  // A tree that never had one goes by the last copy of the repository.
  const other = worktree(h.f, 'billing');
  assert.equal(disk.copySize(other), next);
  // One of before the note goes by a copy that stands, and what its reader left there counts.
  fs.rmSync(path.join(h.f.root, '.git/inferno-review-sizes.json'));
  assert.ok(disk.copySize(other, first) > 15 * MB);
});

test('the worktree step counts a new intent tree with its install, and not one it resumes', () => {
  const disk = require('./run-disk.cjs');
  const f = repo({ config: `${CONFIG}worktree:\n  bootstrap:\n    - mkdir -p modules && head -c 4000000 /dev/zero > modules/a.bin\n`, files: { '.gitignore': 'modules/\nbuild/\n' } });
  const sizes = path.join(f.root, '.git/inferno-review-sizes.json');
  const made = run(f, ['worktree', 'alpha']);
  assert.equal(made.code, 0, shown(made));
  const tree = /^worktree (\S+)$/m.exec(made.out)[1];
  const size = disk.copySize(tree);
  assert.ok(size > 4e6 && size < 5e6, `${size}`);
  write(tree, 'build/out.bin', 'x'.repeat(3e6));
  fs.rmSync(sizes);
  assert.equal(run(f, ['worktree', 'alpha']).code, 0);
  assert.ok(!fs.existsSync(sizes));
});

test('a size leaves out the folders a copy goes without, and nothing else: not what an install puts there, and never the ledger', () => {
  const disk = require('./run-disk.cjs');
  const film = 'x'.repeat(8e6);
  const roomy = 10 * GB + 5e6;
  const keys = (bootstrap) => `${CONFIG}worktree:\n  bootstrap: [${bootstrap}]\n  review_without: ["media/**", "*.md"]\n`;
  // Before the first count git's own files tell, and the worktree step counts the tree it makes.
  const h = deltas({ reviewed: [], config: keys('').slice(CONFIG.length) });
  h.commit({ 'media/film.bin': film }, 'a film');
  const f = repo({ config: keys(''), files: { 'media/film.bin': film } });
  const tree = /^worktree (\S+)$/m.exec(run(f, ['worktree', 'alpha']).out)[1];
  write(tree, 'src/a.ts', 'export const a = 7;\n');
  git(tree, ['commit', '-qam', 'built\n\nItem: a-one']);
  for (const print of [() => h.call('--item', 'a-one'), () => run(f, ['review', '--item', 'a-one', '--tree', tree])]) {
    const sent = withFree(roomy, print);
    assert.match(sent.out, /^dispatch /m, shown(sent));
  }
  const { filesWithout } = require('./run-review-sparse.cjs');
  const [copy] = copiesOf(h.tree, 'a-one');
  const lacks = git(h.tree, ['ls-files']).split('\n').filter((file) => !fs.existsSync(path.join(copy, file)));
  assert.ok(lacks.includes('media/film.bin') && lacks.includes('docs/d.md'), `${lacks}`);
  assert.deepEqual(filesWithout(h.tree, ['media/**', '*.md']).sort(), lacks.sort());

  const filled = repo({ config: keys('"mkdir -p media/made && head -c 6000000 /dev/zero > media/made/a.bin"'), files: { 'media/film.bin': film, '.gitignore': 'media/made/\n' } });
  const size = disk.copySize(/^worktree (\S+)$/m.exec(run(filled, ['worktree', 'alpha']).out)[1]);
  assert.ok(size > 6e6 && size < 7e6, `${size}`);
});

test('a size leaves out what a new copy takes no room for: links into a store elsewhere, and the repository itself, and what the disk holds ready behind a fresh file', (t) => {
  const { sizeOf } = require('./run-disk.cjs');
  const dir = tempDir('inferno-size-');
  const big = 'x'.repeat(2e6);
  write(dir, 'store/pack.bin', big);
  write(dir, 'tree/src/a.ts', 'a\n');
  const base = sizeOf(path.join(dir, 'tree'));
  fs.linkSync(path.join(dir, 'store/pack.bin'), path.join(dir, 'tree/src/linked.bin'));
  fs.symlinkSync(path.join(dir, 'store'), path.join(dir, 'tree/modules'));
  assert.ok(sizeOf(path.join(dir, 'tree')) < base + 1e5, 'a link takes no room');
  write(dir, 'tree/own.bin', big);
  fs.linkSync(path.join(dir, 'tree/own.bin'), path.join(dir, 'tree/src/own.bin'));
  const own = sizeOf(path.join(dir, 'tree'));
  assert.ok(own > base + 1.9e6 && own < base + 2.2e6, 'a file with two names in it counts once');
  // XFS may keep more blocks behind a file it just wrote than the file fills, and takes them back later.
  const { lstatSync } = fs;
  const ready = t.mock.method(fs, 'lstatSync', (file) => {
    const stat = lstatSync(file);
    return stat.isFile() ? Object.assign(stat, { blocks: stat.blocks * 2 }) : stat;
  });
  assert.ok(sizeOf(path.join(dir, 'tree')) < own + 1e5);
  ready.mock.restore();
  write(dir, 'tree/.git/objects/pack.bin', big);
  assert.ok(sizeOf(path.join(dir, 'tree')) < own + 1e5);
});

test('a filesystem that does not say what it has free stops no review', (t) => {
  const { freeOn } = require('./run-disk.cjs');
  const { roomOwed } = require('./run-review-room.cjs');
  const h = deltas({ reviewed: [] });
  const ask = () => roomOwed(h.tree, {}, ['a-one-contract'], 'run.cjs review');
  const answers = (give) => t.mock.method(fs, 'statfsSync', give);
  answers(() => ({ bsize: 4096, blocks: 100, bavail: 1 }));
  assert.equal(freeOn(h.tree), 4096);
  assert.equal(ask().payload.owed, 'disk');
  answers(() => ({ bsize: 4096, blocks: 0, bavail: 0 }));
  assert.equal(ask(), null);
  answers(() => { throw Object.assign(new Error('not here'), { code: 'ENOSYS' }); });
  assert.equal(ask(), null);
});
