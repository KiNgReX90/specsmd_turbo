'use strict';

// `run.cjs review --items a,b,c` sends one fresh reader per lens over the deltas those items each owe, in
// one copy per lens. Each item keeps its lines, its file, its verdict and its record. The joint copy names
// the items it serves and goes with the last of them; an item that owes no delta is refused by name.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { git, run, write } = require('./review-fixture.cjs');
const { commitReads } = require('./run-green-fixture.cjs');
const { copyPath, jointCopy, recordedCopies, removeCopies, reviewerCopy } = require('./run-review-copy.cjs');
const { DELTAS, deltas, detached, dispatches, itemLines, lensFile, noteFile, noteOf } = require('./run-review-items-fixture.cjs');
const { writeFile } = require('./test-write.cjs');

const shown = (result) => result.out + result.err;
const THREE = ['a-one', 'a-two', 'a-three'];
const copyOf = (lines) => lines.filter((line) => line.startsWith('  copy ')).map((line) => /^ {2}copy (\S+): /.exec(line)[1]);
const readOf = (lines) => `${/^ {2}read (\S+): /.exec(lines.find((line) => line.startsWith('  read ')))[1]}`;

test('three items that owe a delta print one reader per lens with the lines of each, in two copies, which go with the last record', () => {
  const h = deltas();
  const alone = dispatches(h.call('--item', 'a-two').out);
  const printed = h.call('--items', THREE.join(','));
  assert.equal(printed.code, 3, shown(printed));
  const sent = dispatches(printed.out);
  assert.deepEqual(sent.map(([line]) => line), ['dispatch specsmd-inferno-reviewer model model-review items a-one,a-two,a-three',
    'dispatch specsmd-inferno-reviewer-quality items a-one,a-two,a-three']);
  const copies = sent.map((lines) => copyOf(lines));
  assert.deepEqual(copies.map((one) => one.length), [1, 1], 'one copy line for all of them');
  assert.notEqual(copies[0][0], copies[1][0], 'no lens reads where the other writes');
  assert.deepEqual(copies.map(([copy]) => noteOf(copy).for), [[...THREE].sort(), [...THREE].sort()]);
  // Each item's lines are the ones its own call prints, but for the handle and the copy, which are said once.
  sent.forEach((lines, at) => {
    const [own] = copyOf(alone[at]);
    const expected = alone[at].slice(1).filter((line) => !/^ {2}(describe|copy) /.test(line)).map((line) => line.replaceAll(own, copies[at][0]));
    assert.deepEqual(itemLines(lines, 'a-two'), expected);
    for (const id of THREE) {
      const mine = itemLines(lines, id);
      const lens = at === 0 ? 'contract' : 'quality';
      assert.ok(mine.includes(`  previous ${lensFile(id, lens)}`), mine.join('\n'));
      assert.ok(mine.includes(`  write ${path.join(h.tree, lensFile(id, lens))}`), mine.join('\n'));
    }
  });
  assert.match(sent[0][1], /^ {2}items 3, a delta review each: .*Hand back once all 3 files are written$/);
  for (const id of THREE) {
    assert.match(printed.out, new RegExp(`^then run\\.cjs review --item ${id} --reviewer <agent-id> --quality-reviewer <quality-agent-id> --detach --tree ${h.tree} records both files of ${id}, `, 'm'));
  }

  for (const id of THREE) h.wrote(id, `read: ${readOf(itemLines(sent[0], id))}\n`);
  for (const id of THREE) {
    const recorded = h.record(id, 'joint');
    assert.equal(recorded.code, 0, shown(recorded));
    // The two copies a-two's own call made stay for its own record, as they always did.
    const own = id === 'a-one' ? ['contract', 'quality'].map((lens) => copyPath(h.tree, `a-two-${lens}`)) : [];
    assert.deepEqual(detached(h.tree), id === 'a-three' ? [] : [...own, ...copies.flat()].sort(), `after ${id}`);
  }
});

test('an item with no code gets the contract reader alone, and its record names no other', () => {
  const h = deltas({ reviewed: ['a-one', 'a-four'] });
  const printed = h.call('--items', 'a-four,a-one');
  assert.equal(printed.code, 3, shown(printed));
  const [contract, quality] = dispatches(printed.out);
  assert.match(contract[0], / items a-four,a-one$/);
  assert.match(quality[0], / items a-one$/);
  assert.deepEqual(itemLines(quality, 'a-four'), []);
  assert.match(printed.out, /^then run\.cjs review --item a-four --reviewer <agent-id> --detach --tree \S+ records the file of a-four, /m);
  const { dispatches: sent } = JSON.parse(h.call('--items', 'a-four,a-one', '--json').out);
  assert.deepEqual(sent.map(({ lens, items }) => [lens, items.map(({ item }) => item)]), [['contract', ['a-four', 'a-one']], ['quality', ['a-one']]]);
});

test('an item that owes a first review or none, or whose file waits for its record, is refused by name before anything is made or noted', () => {
  const h = deltas({ reviewed: ['a-one', 'a-two', 'a-three'] });
  h.wrote('a-two');
  write(h.tree, lensFile('a-two'), `# read again\n${fs.readFileSync(path.join(h.tree, lensFile('a-two')), 'utf8')}`);
  h.wrote('a-three', '# again\n');
  assert.equal(h.record('a-three', 'second').code, 0);
  const refused = h.call('--items', 'a-one,a-five,a-two,a-three');
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, /^ERROR \[NO_DELTA\] refusing one reader over a-one, a-five, a-two, a-three, and nothing is printed: a-five owes its first review, which stays its own: run run\.cjs review --item a-five --tree /);
  assert.match(refused.err, /; a-two has a review file nobody recorded: run run\.cjs review --item a-two --reviewer <agent-id> --quality-reviewer <quality-agent-id> --tree /);
  assert.match(refused.err, /; a-three owes no review of a change: run run\.cjs review --item a-three --tree \S+ for what comes next; then run\.cjs review --item a-one --tree \S+ for a-one$/m);
  assert.equal(refused.out, '');
  assert.deepEqual(detached(h.tree), []);
  // Nothing was noted either: the reader of the next print is the first.
  const { notedRanges } = require('./run-review-quality.cjs');
  process.env.XDG_CACHE_HOME = h.f.cache;
  assert.deepEqual(notedRanges(h.tree, 'alpha', 'a-one'), []);
  assert.match(h.call('--items', 'a-one,a-none').err, /ITEM_NOT_FOUND/);
  const state = path.join(h.tree, '.specs-inferno/state.yaml');
  const one = fs.readFileSync(state, 'utf8');
  const entry = (id) => new RegExp(`      - id: ${id}\\n(?:        .*\\n)*`).exec(one)[0];
  writeFile(state, `${one}  - id: beta\n    title: "Beta"\n    status: in_progress\n    depends_on_intents: []\n    work_items:\n${entry('a-five').replace('a-five', 'b-one')}`);
  assert.match(h.call('--items', 'a-one,b-one').err, /BAD_ARGS.*over items of alpha and beta: name items of one intent$/m);
  writeFile(state, one);
  assert.match(h.call('--items', 'a-one,a-two', '--reviewer', 'rev-1').err, /BAD_ARGS.*--reviewer belongs to a call for one item/);
  assert.match(h.call('--items', ',').err, /BAD_ARGS/);
  // One name, once or twice, is that item's own call.
  assert.match(h.call('--items', 'a-one,a-one').out, /^dispatch specsmd-inferno-reviewer model model-review item a-one$/m);
});

test('a minor correction that may settle takes no reader, and the ask settles nothing', () => {
  const h = deltas({ reviewed: ['a-one'] });
  h.wrote('a-two');
  write(h.tree, lensFile('a-two'), 'item: a-two\nverdict: fix\nfiles: [src/b.ts]\nfindings:\n  - criterion: AC1\n    file: src/b.ts\n    line: 1\n' +
    '    evidence: read src/b.ts\n    fix: say it plainly\n    severity: minor\n');
  assert.equal(h.record('a-two', 'second').code, 2);
  h.changed(['a-two'], 'once more');
  const head = git(h.tree, ['rev-parse', 'HEAD']);
  const refused = h.call('--items', 'a-one,a-two');
  assert.match(refused.err, /a-two owes no reader, since its correction may settle: run run\.cjs review --item a-two --tree /, shown(refused));
  assert.equal(git(h.tree, ['rev-parse', 'HEAD']), head);
});

test('a delta printed anew leaves the joint copy, and the same set once more is the same copy, left as its reader has it', () => {
  const h = deltas();
  const joint = (ids) => dispatches(h.call('--items', ids.join(',')).out).flatMap(copyOf);
  const first = joint(THREE);
  write(first[0], 'src/a.ts', 'broken by its reader\n');
  assert.deepEqual(joint([...THREE].reverse()), first, 'in any order');
  assert.equal(fs.readFileSync(path.join(first[0], 'src/a.ts'), 'utf8'), 'broken by its reader\n');

  // One of them alone, for a reader of its own, in copies of its own.
  assert.equal(h.call('--item', 'a-one').code, 3);
  assert.deepEqual(first.map((copy) => noteOf(copy).for), [['a-three', 'a-two'], ['a-three', 'a-two']]);
  assert.deepEqual(joint(THREE), first);
  assert.deepEqual(noteOf(first[0]).for, [...THREE].sort(), 'it serves them all again');

  // Another set gets a copy of its own, and the first one goes once every item of it was printed anew.
  const second = joint(['a-one', 'a-four']);
  assert.ok(!first.includes(second[0]));
  assert.deepEqual(noteOf(first[0]).for, ['a-three', 'a-two']);
  const third = joint(['a-two', 'a-three']);
  for (const copy of first) assert.ok(!fs.existsSync(copy), copy);
  assert.deepEqual(detached(h.tree), [...second, ...third, ...['contract', 'quality'].map((lens) => copyPath(h.tree, `a-one-${lens}`))].sort());

  // An item that moved in between is read as it stands: the copies are put back to the new commit.
  write(third[0], 'src/b.ts', 'broken by its reader\n');
  h.changed(['a-two'], 'moved');
  const moved = h.call('--items', 'a-two,a-three');
  const head = git(h.tree, ['rev-parse', '--short', 'HEAD']);
  for (const id of ['a-two', 'a-three']) assert.ok(readOf(itemLines(dispatches(moved.out)[0], id)).endsWith(`..${head}`));
  assert.equal(fs.readFileSync(path.join(third[0], 'src/b.ts'), 'utf8'), 'moved a-two\n');
  assert.equal(git(third[0], ['status', '--porcelain']), '');
});

test('a record called before a joint reader wrote every file takes no copy from under it, whoever gets the dispatch it prints again', () => {
  const h = deltas({ reviewed: ['a-one', 'a-two'] });
  const [contract, quality] = dispatches(h.call('--items', 'a-one,a-two').out).flatMap(copyOf);
  write(quality, 'src/a.ts', 'broken by its reader\n');
  for (const id of ['a-one', 'a-two']) {
    write(h.tree, lensFile(id), `item: ${id}\nverdict: clean\nfiles: [${id === 'a-one' ? 'src/a.ts' : 'src/b.ts'}]\n`);
    const early = h.record(id, 'joint');
    assert.equal(early.code, 3, shown(early));
    // The one it is sent to anew breaks lines too, so it reads in a copy of its own.
    assert.deepEqual(dispatches(early.out).flatMap(copyOf), [copyPath(h.tree, `${id}-quality`)]);
  }
  for (const copy of [contract, quality]) assert.deepEqual(noteOf(copy).for, ['a-one', 'a-two']);
  assert.equal(fs.readFileSync(path.join(quality, 'src/a.ts'), 'utf8'), 'broken by its reader\n');
  for (const id of ['a-one', 'a-two']) {
    h.wrote(id);
    const recorded = h.record(id, 'joint');
    assert.equal(recorded.code, 0, shown(recorded));
  }
  assert.deepEqual(detached(h.tree), []);
});

/** A record of `id` as HEAD holds one, without what the record does after its commit, as one that was killed there. */
function recordedOnly(h, id, by) {
  write(h.tree, lensFile(id), `${fs.readFileSync(path.join(h.tree, lensFile(id)), 'utf8').replace(/^reviewer: .*\n/m, '')}reviewer: ${by}\n`);
  git(h.tree, ['add', '-A']);
  git(h.tree, ['commit', '-qm', `a record of ${id}`]);
}

test('an item recorded by a call that was killed, one that was deferred and one that landed leave the joint copy at the next call, and never before', () => {
  const h = deltas();
  const copies = dispatches(h.call('--items', DELTAS.join(',')).out).flatMap(copyOf);
  recordedOnly(h, 'a-one', 'rev-killed');
  assert.deepEqual(removeCopies(h.tree, ['intent']), []);
  assert.deepEqual(copies.map((copy) => noteOf(copy).for), [['a-four', 'a-three', 'a-two'], ['a-three', 'a-two']]);
  const state = path.join(h.tree, '.specs-inferno/state.yaml');
  const nowReads = (id, status) => {
    const text = fs.readFileSync(state, 'utf8');
    const at = text.indexOf(`- id: ${id}`);
    writeFile(state, text.slice(0, at) + text.slice(at).replace('status: pending', `status: ${status}`));
  };
  nowReads('a-two', 'deferred');
  assert.equal(h.call('--item', 'a-five').code, 3, 'any review call looks');
  assert.deepEqual(copies.map((copy) => noteOf(copy).for), [['a-four', 'a-three'], ['a-three']]);
  nowReads('a-three', 'completed');
  removeCopies(h.tree, ['intent']);
  assert.ok(!fs.existsSync(copies[1]));
  assert.deepEqual(noteOf(copies[0]).for, ['a-four'], 'one that still owes its record keeps it');
  recordedOnly(h, 'a-four', 'rev-killed');
  removeCopies(h.tree, ['intent']);
  assert.ok(!fs.existsSync(copies[0]));
});

test('items that landed before the print keep both joint copies until their records, whatever is reviewed beside them', () => {
  const h = deltas();
  const state = path.join(h.tree, '.specs-inferno/state.yaml');
  const landed = THREE.reduce((text, id) => {
    const at = text.indexOf(`- id: ${id}`);
    return text.slice(0, at) + text.slice(at).replace('status: pending', 'status: completed');
  }, fs.readFileSync(state, 'utf8'));
  writeFile(state, landed);
  const printed = h.call('--items', 'a-one,a-two');
  assert.equal(printed.code, 3, shown(printed));
  const copies = dispatches(printed.out).flatMap(copyOf);
  assert.equal(copies.length, 2);
  assert.deepEqual(detached(h.tree), [...copies].sort());
  assert.equal(h.call('--item', 'a-five').code, 3);
  assert.ok(copies.every((copy) => fs.existsSync(copy)), 'the review of another item takes neither');
  recordedOnly(h, 'a-one', 'rev-killed');
  removeCopies(h.tree, ['intent']);
  assert.deepEqual(copies.map((copy) => noteOf(copy).for), [['a-two'], ['a-two']]);
  recordedOnly(h, 'a-two', 'rev-killed');
  removeCopies(h.tree, ['intent']);
  assert.ok(copies.every((copy) => !fs.existsSync(copy)));
});

test('a reader asked for an answer keeps the joint copy until its record, whatever is recorded beside it', () => {
  const h = deltas({ reviewed: ['a-one', 'a-two'] });
  const [contract, quality] = ['contract', 'quality'].map((lens) => jointCopy(h.tree, {}, 'alpha', ['a-one', 'a-two'], lens, []).dir);
  recordedOnly(h, 'a-one', 'rev-1');
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', true), []);
  assert.deepEqual([contract, quality].map((copy) => noteOf(copy).for), [['a-one', 'a-two'], ['a-two']]);
  recordedOnly(h, 'a-two', 'rev-1');
  recordedCopies(h.tree, 'alpha', 'a-two', false);
  assert.deepEqual(detached(h.tree), [contract]);
  recordedOnly(h, 'a-one', 'rev-1 again');
  recordedCopies(h.tree, 'alpha', 'a-one', false);
  assert.deepEqual(detached(h.tree), []);
});

test('a joint copy cut off while it was made is known by its note and made whole, one on a branch stays, and another intent or tree strikes nothing from it', () => {
  const h = deltas({ reviewed: ['a-one', 'a-two'] });
  const make = () => jointCopy(h.tree, {}, 'alpha', ['a-one', 'a-two'], 'contract', []).dir;
  const copy = make();
  // As a kill in its checkout leaves it: noted, not whole, and most of it not there.
  const { head, ...cut } = noteOf(copy);
  writeFile(noteFile(copy), JSON.stringify(cut));
  fs.rmSync(path.join(copy, 'src'), { recursive: true });
  fs.rmSync(path.join(path.dirname(noteFile(copy)), 'index'));
  removeCopies(h.tree, ['intent']);
  assert.ok(fs.existsSync(copy), 'its items owe their round still');
  assert.equal(make(), copy);
  assert.equal(git(copy, ['status', '--porcelain']), '');
  assert.equal(noteOf(copy).head, head);

  // Read at a commit this clone lost, nothing says an item of it was recorded, so it stays.
  const whole = noteOf(copy);
  writeFile(noteFile(copy), JSON.stringify({ ...whole, at: 'd'.repeat(40) }));
  removeCopies(h.tree, ['intent']);
  assert.deepEqual(noteOf(copy).for, ['a-one', 'a-two']);
  writeFile(noteFile(copy), JSON.stringify(whole));

  jointCopy(h.tree, {}, 'beta', ['a-one', 'a-two'], 'contract', []);
  assert.deepEqual(noteOf(copy).for, ['a-one', 'a-two']);
  assert.equal(removeCopies(h.tree, ['a-one-contract']).length, 0);
  assert.deepEqual(detached(h.tree), [copy], 'an intent the ledger does not hold owes nothing');

  git(copy, ['checkout', '-q', '-b', 'kept-by-hand']);
  for (const id of ['a-one', 'a-two']) recordedOnly(h, id, 'rev-1');
  assert.deepEqual(removeCopies(h.tree, ['intent']), [`left the reviewer's copy ${copy}: it stands on branch kept-by-hand. When it is nobody's, remove it with git worktree remove ${copy}`]);
  assert.ok(fs.existsSync(copy));
  // A copy of one item, whose note names none, is no joint one and stays for its own record.
  const single = reviewerCopy(h.tree, {}, 'a-one-contract').dir;
  removeCopies(h.tree, ['intent']);
  assert.ok(fs.existsSync(single));
});

test('the integrate checks and the rule that both lenses go out together are said once, and a mixed commit per item', () => {
  const h = deltas({ reviewed: ['a-one', 'a-two'] });
  h.commit({ 'src/other.ts': 'of nobody\n' }, 'a shared fix\n\nItem: a-one\nItem: a-two');
  const { out } = h.call('--items', 'a-one,a-two');
  const count = (text) => out.split('\n').filter((line) => line.includes(text)).length;
  assert.equal(count('start the integrate checks of this commit'), 1, out);
  assert.equal(count('send both dispatches in one message'), 1, out);
  assert.equal(count('record only once '), 1, out);
  assert.match(out, /names another item beside a-one, .* are not sent src\/other\.ts/);
  assert.match(out, /names another item beside a-two, .* are not sent src\/other\.ts/);
  assert.equal(count('then record each item by its own call, one after another, all under the same two ids'), 1);
});

test('an item a lens never read, and one whose review commit is gone, are no joint delta', () => {
  const h = deltas({ reviewed: ['a-one', 'a-two', 'a-three'] });
  git(h.tree, ['rm', '-q', lensFile('a-two', 'quality')]);
  git(h.tree, ['commit', '-qm', 'as a released flow recorded it']);
  const state = path.join(h.tree, '.specs-inferno/state.yaml');
  const text = fs.readFileSync(state, 'utf8');
  const at = text.indexOf('- id: a-three');
  const lost = text.slice(0, at) + text.slice(at).replace(/review_commit: \S+/, `review_commit: ${'d'.repeat(40)}`);
  assert.notEqual(lost, text);
  writeFile(state, lost);
  git(h.tree, ['commit', '-qam', 'a rewritten history']);
  const { code, err } = h.call('--items', 'a-one,a-two,a-three');
  assert.equal(code, 2, err);
  assert.match(err, /: a-two was never read by the quality lens, whose first review stays its own: run run\.cjs review --item a-two /);
  assert.match(err, /; a-three is owed whole again, which stays its own: run run\.cjs review --item a-three /);
  assert.deepEqual(detached(h.tree), []);
});

test('a proof of an older state holds the whole print, with each verify-item call once and then the same call', () => {
  const h = deltas({ reviewed: ['a-one', 'a-two', 'a-three'] });
  const { proofPath } = require('./run-item-proof.cjs');
  process.env.XDG_CACHE_HOME = h.f.cache;
  const proof = (id, items) => {
    const file = proofPath(h.tree, 'alpha', id);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    writeFile(file, JSON.stringify({ items, head: git(h.tree, ['rev-parse', 'HEAD~1']), hash: 'of an older state', passed: true, commands: [], diff: { from: git(h.tree, ['rev-parse', 'main']), paths: ['src/a.ts'] } }));
  };
  for (const id of ['a-one', 'a-two']) proof(id, ['a-one', 'a-two']);
  const held = h.call('--items', 'a-one,a-two,a-three');
  assert.equal(held.code, 3, shown(held));
  assert.doesNotMatch(held.out, /^dispatch /m);
  assert.deepEqual(detached(h.tree), []);
  assert.match(held.out, /^verify-item owed for a-one before its review: /m);
  assert.match(held.out, /^verify-item owed for a-two before its review: /m);
  const then = held.out.split('\n').filter((line) => line.startsWith('then '));
  assert.equal(then.length, 2, held.out);
  assert.match(then[0], /verify-item --items a-one,a-two --detach/);
  assert.match(then[1], new RegExp(`^then run\\.cjs review --items a-one,a-two,a-three --tree ${h.tree}$`));
});

test('what is proven on the commit of a print is read once for all its items and lenses, and each item is told of the commands its range reaches', () => {
  const h = deltas({ reviewed: THREE });
  const file = '.specs-inferno/config.yaml';
  const [all, one, two] = ['echo of all', 'echo of one', 'echo of two'];
  const text = fs.readFileSync(path.join(h.tree, file), 'utf8');
  const next = text.replace('    - echo integrate ran\n', `${[all, one, two].map((command) => `    - ${command}\n`).join('')}  finalize_scopes:\n    "${one}": ["src/a.ts"]\n    "${two}": ["src/b.ts"]\n`);
  assert.notEqual(next, text);
  h.commit({ [file]: next }, 'the checks');
  h.wrote('a-three', '# again\n');
  assert.equal(h.record('a-three', 'second').code, 0);
  h.changed(['a-three'], 'corrected again');
  const checked = run(h.f, ['integrate', '--tree', h.tree]);
  assert.equal(checked.code, 0, shown(checked));
  let printed;
  assert.equal(commitReads(() => { printed = h.call('--items', THREE.join(',')); }), 1, 'one reading of the commit');
  const greens = (lines) => lines.filter((line) => line.startsWith('  green ')).map((line) => /^ {2}green (.+) \S+\.log$/.exec(line)[1]);
  const sent = dispatches(printed.out);
  assert.equal(sent.length, 2, shown(printed));
  for (const lines of sent) assert.deepEqual(THREE.map((id) => greens(itemLines(lines, id))), [[all, one, two], [all, one, two], [all]]);
});
