'use strict';

// The way back verify-item prints for accepted bytes that changed since, followed as it is printed:
// what it says to put back is put back, the calls run in turn, and the change is made again before
// the accept. It has to end in a verified item from every state of the tree it is printed in, with
// each edit standing, since dispatch-log holds the tree to the last dispatch and not to the accept.

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { fixture, printedCalls, spec } = require('./run-attribution-fixture.cjs');
const { builtItem, carriedOut, first, second } = require('./run-carry-fixture.cjs');
const { tempDir } = require('./test-temp.cjs');
const { writeFile } = require('./test-write.cjs');

const RUN = path.join(__dirname, 'run.cjs');
const at = (f, file) => path.join(f.root, file);
const read = (f, file) => (fs.existsSync(at(f, file)) ? { body: fs.readFileSync(at(f, file), 'utf8'), bit: Boolean(fs.statSync(at(f, file)).mode & 0o100) } : null);
const commit = (f, message) => { f.git('add', '-A'); f.git('commit', '-qm', message); };

/** Leave `file` as `was` says, gone where that is nothing. */
function leave(f, file, was) {
  if (!was) return fs.rmSync(at(f, file), { force: true });
  writeFile(at(f, file), was.body);
  return fs.chmodSync(at(f, file), was.bit ? 0o755 : 0o644);
}

/** Item `id` dispatched past the door, each of `files` written with its bytes and `act` done meanwhile, and accepted with those paths. */
function round(f, id, files, act = () => {}) {
  const dispatch = f.startOverlapping(id);
  for (const [file, body] of Object.entries(files)) f.write(file, body);
  act();
  f.acceptedPast(dispatch, Object.keys(files));
}

/** Items a, which owns `own`, and b, with a accepted and landed on `a` in each of its files. */
function landedA(t, own = ['a.cjs']) {
  const f = fixture(t, { a: own, b: ['b.cjs'] });
  round(f, 'a', Object.fromEntries(own.map((file) => [file, 'a\n'])));
  f.land(...own);
  return f;
}

/** The commands and hand put-backs of a list `putBack` printed, each done as it says; `bytes` are the ones a hash can name. */
function putBack(f, list, bytes) {
  for (const step of list.split(/ and (?=git checkout |delete |put |run chmod )/)) {
    const hashed = /^put (.+) back to the bytes of sha256 ([0-9a-f]{64})$/.exec(step);
    if (hashed) {
      writeFile(at(f, hashed[1]), bytes.find((body) => createHash('sha256').update(body).digest('hex') === hashed[2]));
      continue;
    }
    const ran = spawnSync('sh', ['-c', step.replace(/^run /, '').replace(/^delete /, 'rm -- ')], { cwd: f.root, encoding: 'utf8' });
    assert.equal(ran.status, 0, `${step}: ${ran.stderr}`);
  }
}

/**
 * Verify `item` is refused, and what the refusal prints is followed to its end: the item passes, and
 * each path that changed holds its edit again. Returns the text of the refusal.
 */
function follow(f, item, { bytes = [], call = f.asPrinted } = {}) {
  const refused = f.verify(item);
  assert.equal(refused.code, 2, refused.out);
  const text = refused.out;
  const mine = /DISPATCH_PROOF\] accepted dispatch bytes changed at (.+?): /.exec(text)[1].split(', ');
  const others = / refuses (.+) as well, changed since/.exec(text);
  const listed = JSON.parse(/accept-dispatch <dispatch_id> --changed-paths '(.+?)' --tree/.exec(text)[1].replaceAll("'\\''", "'"));
  assert.deepEqual(listed.slice(0, mine.length), mine);
  const edits = [...listed, ...(others ? others[1].split(', ') : [])].map((file) => [file, read(f, file)]);
  for (const list of [/set (?:it|them) aside first, (.+?)\. A dispatch no builder/, /set aside first: (.+?), then run/, /until these calls are through: (.+)$/m]) {
    const found = list.exec(text);
    if (!found) continue;
    assert.match(text, /[Kk]eep a copy/);
    putBack(f, found[1], bytes);
  }
  let id = null;
  let result = null;
  for (const line of printedCalls(text).filter((entry) => !/^(review|carry) /.test(entry))) {
    if (line.startsWith('accept-dispatch')) for (const [file, was] of edits) if (listed.includes(file)) leave(f, file, was);
    result = call(line.replace('<dispatch_id>', id));
    assert.equal(result.code, 0, `${line}\n${result.out}`);
    if (line.startsWith('dispatch-log')) id = result.data.dispatch_id;
  }
  assert.deepEqual(listed.map((file) => [file, read(f, file)]), edits.filter(([file]) => listed.includes(file)));
  for (const [file, was] of edits) leave(f, file, was);
  return text;
}

test('of two late edits only the one after the last dispatch is put back, and the text says which one stays', (t) => {
  const f = landedA(t, ['a.cjs', 'x.cjs']);
  round(f, 'b', { 'b.cjs': 'b\n' }, () => f.write('a.cjs', 'edited while b ran\n'));
  f.write('x.cjs', 'edited after b\n');
  const text = follow(f, 'a');
  assert.match(text, /The last dispatch of this tree \(seq \d+\) left a\.cjs so, and that stays\. Keep a copy of x\.cjs\. A correction already made is set aside first: git checkout [0-9a-f]{40} -- x\.cjs, then run/);
});

test('an edit the last dispatch left and one more edit after it: the first bytes come back, and both are carried', (t) => {
  const f = landedA(t);
  round(f, 'b', { 'b.cjs': 'b\n' }, () => f.write('a.cjs', 'edited while b ran\n'));
  f.land('a.cjs', 'b.cjs');
  f.write('a.cjs', 'edited once more\n');
  assert.doesNotMatch(follow(f, 'a'), /left a\.cjs so/);
});

test('what dispatch-log would refuse beside the item is named with its own put-back, until the item is through', (t) => {
  const f = landedA(t);
  round(f, 'b', { 'b.cjs': 'b\n' });
  f.land('b.cjs');
  f.write('a.cjs', 'late a\n');
  f.write('b.cjs', 'late b\n');
  f.write('new one.cjs', 'of nobody\n');
  const text = follow(f, 'a');
  assert.match(text, /dispatch-log refuses b\.cjs, new one\.cjs as well, changed since the last dispatch of this tree \(seq \d+\): keep a copy and set them aside until these calls are through: git checkout [0-9a-f]{40} -- b\.cjs and delete 'new one\.cjs'\n/);
  assert.match(follow(f, 'b'), /dispatch-log refuses new one\.cjs as well, .*: keep a copy and set it aside until/);
});

test('nothing is named beside the item where dispatch-log refuses nothing: a fold of the base, the ledger, an open dispatch', (t) => {
  const f = landedA(t);
  round(f, 'b', { 'b.cjs': 'b\n' }, () => f.write('a.cjs', 'edited while b ran\n'));
  commit(f, 'b, and the edit beside it');
  f.moveBase('other.cjs', 'the base moved\n');
  f.git('merge', '-q', '--no-edit', 'main');
  f.write('.specs-inferno/notes.md', 'a note\n');
  assert.doesNotMatch(follow(f, 'a'), / as well, changed since/);
  const open = f.startOverlapping('b');
  f.write('a.cjs', 'late a\n');
  f.write('other.cjs', 'while b runs\n');
  const text = f.verify('a').out;
  assert.match(text, /set aside first: git checkout [0-9a-f]{40} -- a\.cjs, then run/);
  assert.doesNotMatch(text, / as well, changed since/);
  f.acceptedPast(open, []);
});

test('an executable bit is put back too, where the commit or the file on disk has another one', (t) => {
  const committed = landedA(t);
  round(committed, 'b', { 'b.cjs': 'b\n' });
  fs.chmodSync(at(committed, 'a.cjs'), 0o755);
  commit(committed, 'the bit alone');
  assert.match(follow(committed, 'a'), /git checkout [0-9a-f]{40} -- a\.cjs && chmod -x a\.cjs, then run/);

  const loose = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
  round(loose, 'a', { 'a.cjs': 'never committed\n' });
  fs.chmodSync(at(loose, 'a.cjs'), 0o755);
  assert.match(follow(loose, 'a', { bytes: ['never committed\n'] }), /put a\.cjs back to the bytes of sha256 [0-9a-f]{64} and run chmod -x a\.cjs, then run/);

  const gone = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
  round(gone, 'a', { 'a.cjs': 'never committed\n' }, () => fs.chmodSync(at(gone, 'a.cjs'), 0o755));
  fs.rmSync(at(gone, 'a.cjs'));
  assert.match(follow(gone, 'a', { bytes: ['never committed\n'] }), /sha256 [0-9a-f]{64} and run chmod \+x a\.cjs, then run/);
});

test('a file resolved by hand and edited again goes back to what the last dispatch left, or stays where that left the edit', (t) => {
  const resolved = () => {
    const f = landedA(t);
    f.moveBase('a.cjs', 'the base\n');
    assert.throws(() => f.git('merge', '-q', '--no-edit', 'main'));
    f.write('a.cjs', 'a and the base\n');
    commit(f, 'a fold by hand');
    return f;
  };
  const after = resolved();
  round(after, 'b', { 'b.cjs': 'b\n' });
  after.write('a.cjs', 'edited after b\n');
  after.write('other.cjs', 'of nobody\n');
  const both = follow(after, 'a');
  assert.match(both, /\ndispatch-log refuses other\.cjs as well, changed since .*: git checkout [0-9a-f]{40} -- other\.cjs\n/);
  assert.match(both, /a\.cjs changed again after that: keep a copy and set it aside first, git checkout [0-9a-f]{40} -- a\.cjs\. A dispatch no builder/);

  // Over a fold no dispatch followed yet it goes back to the resolution, which holds the base's side.
  const over = resolved();
  over.write('a.cjs', 'edited over the fold\n');
  const head = over.git('rev-parse', 'HEAD');
  assert.ok(follow(over, 'a').includes(`a.cjs changed again after that: keep a copy and set it aside first, git checkout ${head} -- a.cjs. `));

  const during = resolved();
  round(during, 'b', { 'b.cjs': 'b\n' }, () => during.write('a.cjs', 'edited while b ran\n'));
  const text = follow(during, 'a');
  assert.match(text, /a\.cjs changed outside that fold too, and the last dispatch of this tree \(seq \d+\) left that change in\. A dispatch no builder/);
  assert.doesNotMatch(text, /set it aside|git checkout/);
});

test('names with a space or a quote, a deleted file and a file two items own are cleared as printed', (t) => {
  const named = landedA(t, ['my file.cjs', "it's.cjs"]);
  round(named, 'b', { 'b.cjs': 'b\n' }, () => named.write('my file.cjs', 'edited while b ran\n'));
  named.write("it's.cjs", 'edited after b\n');
  follow(named, 'a');

  for (const during of [true, false]) {
    const f = landedA(t);
    const drop = () => f.git('rm', '-q', 'a.cjs');
    round(f, 'b', { 'b.cjs': 'b\n' }, during ? drop : undefined);
    if (!during) drop();
    follow(f, 'a');
    assert.equal(fs.existsSync(at(f, 'a.cjs')), false);
  }

  const shared = fixture(t, { a: ['a.cjs', 's.cjs'], b: ['b.cjs', 's.cjs'] });
  for (const id of ['a', 'b']) {
    round(shared, id, { 's.cjs': `${id}\n` });
    shared.git('add', '-A');
    shared.git('commit', '-qm', id, '-m', `Item: ${id}`);
  }
  shared.write('s.cjs', 'late\n');
  follow(shared, 'a');
  assert.match(follow(shared, 'b'), /left it so, and nothing is put back/);
  for (const item of ['a', 'b']) assert.equal(shared.verify(item).code, 0, `${item} holds after both were followed`);
});

test('a branch rebuilt since the last dispatch is held to no snapshot, so the edit goes back to the accept', (t) => {
  const f = landedA(t);
  round(f, 'b', { 'b.cjs': 'b\n' }, () => f.write('a.cjs', 'edited while b ran\n'));
  f.git('commit', '-q', '--amend', '-am', 'landed anew');
  const refused = f.verify('a');
  assert.equal(refused.code, 2, refused.out);
  assert.match(refused.out, /A correction already made is set aside first: /);
  assert.doesNotMatch(refused.out, /The last dispatch of this tree/);
});

test('on another machine, with the records carried there, the same calls clear an edit made before the carry and after it', (t) => {
  const one = first(t, { a: ['a.cjs'], b: ['b.cjs'] });
  builtItem(one, 'a', { 'a.cjs': 'a\n' });
  const id = one.start('--item', 'b');
  one.write('a.cjs', 'edited while b ran\n');
  one.write('b.cjs', 'b\n');
  one.accepted(id, ['b.cjs']);
  commit(one, 'b, and the edit beside it');
  const { file, digest } = carriedOut(one);
  const two = second(t, one);
  assert.equal(two.take(file, digest).code, 0);
  const call = (line) => {
    const ran = spawnSync('sh', ['-c', `node '${RUN}' ${line} --json`], { cwd: two.root, encoding: 'utf8', env: { ...process.env, XDG_CACHE_HOME: two.cache } });
    return { code: ran.status, data: ran.status === 0 ? JSON.parse(ran.stdout) : null, out: ran.stdout + ran.stderr };
  };
  assert.match(follow(two, 'a', { call }), /The last dispatch of this tree \(seq \d+\) left it so, and nothing is put back/);
  two.write('a.cjs', 'edited here\n');
  assert.match(follow(two, 'a', { call }), /set aside first: /);
});

const TEN = (one, nine) => `${one}\n2\n3\n4\n5\n6\n7\n8\n${nine}\n`;

/** Items a and b over an `a.cjs` of nine lines, with a accepted and landed on the first. */
function nineLines(t) {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
  f.moveBase('a.cjs', TEN('one', 'nine'));
  f.git('merge', '-q', '--no-edit', 'main');
  round(f, 'a', { 'a.cjs': TEN('by a', 'nine') });
  f.land('a.cjs');
  return f;
}

/** The base changes the last line of `a.cjs`, and that is folded in cleanly. */
function foldNine(f) {
  f.moveBase('a.cjs', TEN('one', 'by the base'));
  f.git('merge', '-q', '--no-edit', 'main');
}

test('a clean fold over an edit the last dispatch left puts nothing back, and the text says what the fold brought', (t) => {
  const f = nineLines(t);
  round(f, 'b', { 'b.cjs': 'b\n' }, () => f.write('a.cjs', TEN('edited while b ran', 'nine')));
  commit(f, 'b, and the edit beside it');
  foldNine(f);
  const text = follow(f, 'a');
  assert.match(text, /The last dispatch of this tree \(seq \d+\) left it so but for what a fold brought into a\.cjs since, and nothing is put back\./);
  assert.equal(f.git('status', '--porcelain'), '');
  assert.equal(read(f, 'a.cjs').body, TEN('edited while b ran', 'by the base'));
});

test('an edit made over a fold goes back to what the fold left, so the line of the base stands without a copy', (t) => {
  const f = nineLines(t);
  round(f, 'b', { 'b.cjs': 'b\n' });
  f.land('b.cjs');
  foldNine(f);
  f.write('a.cjs', TEN('edited after the fold', 'by the base'));
  f.moveBase('other.cjs', 'by the base\n');
  f.git('merge', '-q', '--no-edit', 'main');
  f.write('other.cjs', 'by the base\nby hand\n');
  const head = f.git('rev-parse', 'HEAD');
  const text = follow(f, 'a');
  assert.ok(text.includes(`set aside first: git checkout ${head} -- a.cjs, then run`), text);
  assert.ok(text.includes(`aside until these calls are through: git checkout ${head} -- other.cjs\n`), text);

  // The same of a file the base took away and a hand wrote again.
  const gone = nineLines(t);
  round(gone, 'a', { 'a.cjs': TEN('one', 'nine') });
  gone.land('a.cjs');
  const base = path.join(path.dirname(gone.root), 'base');
  gone.git('-C', base, 'rm', '-q', 'a.cjs');
  gone.git('-C', base, 'commit', '-qm', 'the base drops it');
  gone.git('merge', '-q', '--no-edit', 'main');
  gone.write('a.cjs', 'written again\n');
  assert.match(follow(gone, 'a'), /set aside first: delete a\.cjs, then run/);
});

test('an edit committed before a fold or after it is put back with a copy kept, and the line of the base is in that copy', (t) => {
  for (const before of [true, false]) {
    const f = nineLines(t);
    round(f, 'b', { 'b.cjs': 'b\n' });
    f.land('b.cjs');
    if (!before) foldNine(f);
    f.write('a.cjs', TEN('edited after b', before ? 'nine' : 'by the base'));
    f.land('a.cjs');
    if (before) foldNine(f);
    assert.match(follow(f, 'a'), /Keep a copy of a\.cjs\. A correction already made is set aside first: git checkout [0-9a-f]{40} -- a\.cjs, then run .+; then put the copy back and, with the dispatch_id it prints, /);
    assert.equal(read(f, 'a.cjs').body, TEN('edited after b', 'by the base'));
  }
});

test('a hand edit from before a fold somebody resolved is not said to have come after it', (t) => {
  const f = landedA(t);
  round(f, 'b', { 'b.cjs': 'b\n' }, () => f.write('a.cjs', 'edited while b ran\n'));
  commit(f, 'b, and the edit beside it');
  f.moveBase('a.cjs', 'the base\n');
  assert.throws(() => f.git('merge', '-q', '--no-edit', 'main'));
  f.write('a.cjs', 'the edit and the base\n');
  commit(f, 'a fold by hand');
  const text = follow(f, 'a');
  assert.match(text, /a\.cjs changed outside that fold too, and the last dispatch of this tree \(seq \d+\) left that change in\. A dispatch no builder/);
  assert.doesNotMatch(text, /changed again after that/);
});

test('a file the item alone owns and never reported goes along in the same dispatch, before and after the last one', (t) => {
  const own = ['a.cjs', 'late.cjs', 'left.cjs'];
  const f = fixture(t, { a: [...own, 'shared.cjs'], b: ['b.cjs', 'shared.cjs'] });
  round(f, 'a', { 'a.cjs': 'a\n' });
  f.land('a.cjs');
  round(f, 'b', { 'b.cjs': 'b\n' }, () => f.write('left.cjs', 'edited while b ran\n'));
  for (const file of ['a.cjs', 'late.cjs', 'shared.cjs']) f.write(file, 'late\n');
  const text = follow(f, 'a');
  assert.match(text, /late\.cjs, left\.cjs, which a owns and no accept of it lists, changed too\. If this item wrote them, they go along\./);
  assert.match(text, /dispatch-log refuses shared\.cjs as well, /);
  f.git('checkout', '--', 'shared.cjs');
  assert.equal(f.verify('a').code, 0, 'one dispatch cleared every path of the item');

  // One another item's dispatch claims is that item's to answer for, and one the spec gained since is the item's.
  const claimed = landedA(t);
  claimed.write('.specs-inferno/intents/alpha/work-items/a.md', spec('a', own));
  round(claimed, 'b', { 'b.cjs': 'b\n', 'left.cjs': 'written by b\n' });
  for (const file of ['a.cjs', 'late.cjs']) claimed.write(file, 'late\n');
  assert.match(claimed.verify('a').out, /\nlate\.cjs, which a owns and no accept of it lists, changed too\. If this item wrote it, it goes along\./);

  // Beside a file resolved by hand alone they go along with that one.
  const kept = fixture(t, { a: own, b: ['b.cjs'] });
  round(kept, 'a', { 'a.cjs': 'a\n' });
  kept.land('a.cjs');
  kept.moveBase('a.cjs', 'the base\n');
  assert.throws(() => kept.git('merge', '-q', '--no-edit', 'main'));
  kept.write('a.cjs', 'a and the base\n');
  commit(kept, 'a fold by hand');
  kept.write('late.cjs', 'late\n');
  const hand = follow(kept, 'a');
  assert.match(hand, /accept-dispatch <dispatch_id> --changed-paths '\["a\.cjs","late\.cjs"\]'/);
  assert.match(hand, /late\.cjs, which a owns and no accept of it lists, changed too\. If this item wrote it, it goes along\. late\.cjs changed since the last dispatch of this tree \(seq \d+\): keep a copy and set it aside first, git checkout [0-9a-f]{40} -- late\.cjs\. A dispatch no builder/);
  assert.equal(kept.verify('a').code, 0);

  // Beside a late edit of another claimed file they go along with that one, and not once more with the resolution.
  const mixed = fixture(t, { a: [...own, 'x.cjs'], b: ['b.cjs'] });
  round(mixed, 'a', { 'a.cjs': 'a\n', 'x.cjs': 'x\n' });
  mixed.land('a.cjs', 'x.cjs');
  mixed.moveBase('a.cjs', 'the base\n');
  assert.throws(() => mixed.git('merge', '-q', '--no-edit', 'main'));
  mixed.write('a.cjs', 'a and the base\n');
  commit(mixed, 'a fold by hand');
  for (const file of ['x.cjs', 'late.cjs']) mixed.write(file, 'late\n');
  assert.deepEqual([...follow(mixed, 'a').matchAll(/--changed-paths '(.+?)'/g)].map(([, list]) => list), ['["x.cjs","late.cjs"]', '["a.cjs"]']);
});

test('an own file that stands again as the item found it is in no accept list, since no dispatch could claim it', (t) => {
  const own = { a: ['a.cjs', 'late.cjs'], b: ['b.cjs'] };
  const f = fixture(t, own);
  const found = read(f, 'late.cjs').body;
  round(f, 'a', { 'a.cjs': 'a\n' });
  round(f, 'b', { 'b.cjs': 'b\n' }, () => f.write('late.cjs', 'edited while b ran\n'));
  round(f, 'a', { 'a.cjs': 'a again\n' });
  f.land('a.cjs');
  f.write('a.cjs', 'late\n');
  // Put back after the last dispatch it is a change the next one makes, so that one claims it.
  f.write('late.cjs', found);
  assert.match(f.verify('a').out, /--changed-paths '\["a\.cjs","late\.cjs"\]'/);
  f.write('late.cjs', 'edited while b ran\n');
  round(f, 'b', { 'b.cjs': 'b again\n' }, () => { f.write('late.cjs', found); f.write('a.cjs', 'a again\n'); });
  f.write('a.cjs', 'late\n');
  assert.doesNotMatch(follow(f, 'a'), /late\.cjs/);

  // The same through a fold: the base changed the file while a ran, and somebody undid that while b did.
  const folded = fixture(t, own);
  round(folded, 'a', { 'a.cjs': 'a\n' }, () => { folded.moveBase('late.cjs', 'by the base\n'); folded.git('merge', '-q', '--no-edit', 'main'); });
  folded.land('a.cjs');
  round(folded, 'b', { 'b.cjs': 'b\n' }, () => folded.write('late.cjs', found));
  folded.write('a.cjs', 'late\n');
  assert.doesNotMatch(follow(folded, 'a'), /late\.cjs/);
});

test('what others landed since the accept costs the refusal no reading of their folds', (t) => {
  const asked = (commits) => {
    const f = fixture(t, { a: ['a.cjs', 'late.cjs'], b: ['b.cjs'], c: ['src/'] });
    round(f, 'a', { 'a.cjs': 'a\n' });
    f.land('a.cjs');
    f.moveBase('other.cjs', 'by the base\n');
    f.git('merge', '-q', '--no-edit', 'main');
    for (let turn = 0; turn < commits; turn += 1) {
      f.write(`src/${turn}.cjs`, 'c\n');
      commit(f, `part ${turn} of c`);
    }
    round(f, 'b', { 'b.cjs': 'b\n' });
    f.write('a.cjs', 'late\n');
    const trace = path.join(tempDir('inferno-outside-trace-'), 'trace.json');
    process.env.GIT_TRACE2_EVENT = trace;
    try { assert.equal(f.verify('a').code, 2); } finally { delete process.env.GIT_TRACE2_EVENT; }
    return fs.readFileSync(trace, 'utf8').split('\n').filter((line) => line.includes('"event":"start"')).length;
  };
  assert.equal(asked(6), asked(1));
});
