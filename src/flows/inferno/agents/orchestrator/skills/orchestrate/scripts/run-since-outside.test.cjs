'use strict';

// verify-item with its baseline named by hand (`--since`): of the paths changed since that commit which
// the item's spec does not own, those a signed grant, a fold of the base or a sibling's commit explains
// are named and pass, and every other path stays outside. Items a and b own a.cjs and b.cjs, and a is
// granted g.cjs. What a review prints of it: run-review-proof.test.cjs.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const dispatch = require('./run-dispatch.cjs');
const { fixture, spec } = require('./run-attribution-fixture.cjs');
const { read, turnOld } = require('./run-dispatch-forms-fixture.cjs');
const { withGrants } = require('./run-grant.cjs');
const { readItemProof } = require('./run-item-proof.cjs');
const { writeFile } = require('./test-write.cjs');

const ITEMS = { a: { editable: ['a.cjs'], check: 'node -e "0"' }, b: ['b.cjs'] };
const WORK = { 'a.cjs': 'module.exports = 2;\n' };
const GRANTED = { ...WORK, 'g.cjs': 'granted\n' };

/** Three parts far enough apart that a change to one merges cleanly with a change to another. */
const parts = (top, middle, bottom) => `top ${top}\n\n\n\n\nmiddle ${middle}\n\n\n\n\nbottom ${bottom}\n`;

/** The fixture on this process's own cache, with `from`, the commit before the first dispatch, and the calls these cases share. */
function setup(t, items = ITEMS, prepare = () => {}) {
  const f = fixture(t, items);
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => { if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before; });
  prepare(f);
  const from = f.git('rev-parse', 'HEAD');
  const commit = (files, ...trailers) => {
    for (const [file, body] of Object.entries(files)) f.write(file, body);
    f.git('add', '--', ...Object.keys(files));
    f.git('commit', '-q', '-m', `land ${Object.keys(files).join(' ')}`, ...(trailers.length > 0 ? ['-m', trailers.join('\n')] : []));
    return f.git('rev-parse', 'HEAD');
  };
  return {
    ...f, from, commit,
    since: (...args) => f.verify(...(args.length > 0 ? args : ['a']), '--since', from),
    said: (...args) => f.human('verify-item', ...(args.length > 0 ? args : ['a']), '--since', from, '--tree', f.root).out,
    grant: (id, file) => { const done = f.call('grant', id, '--path', path.join(f.root, file), '--tree', f.root); assert.equal(done.code, 0, done.out); },
    fold: () => f.git('merge', '-q', '--no-edit', 'main'),
    proof: (item = 'a') => readItemProof(f.root, 'alpha', item),
  };
}

/** Item a built over `files`, g.cjs granted when it is among them, and landed. */
function built(f, files = WORK) {
  const id = f.start('--item', 'a');
  if (files['g.cjs']) f.grant(id, 'g.cjs');
  for (const [file, body] of Object.entries(files)) f.write(file, body);
  f.accepted(id, Object.keys(files));
  f.commit(files, 'Item: a');
  return id;
}

/** verify-item passed with nothing outside, and the payload and the proof hold the same `explained`, with `paths` in the diff. */
function passes(f, explained, paths, ...args) {
  const result = f.since(...args);
  assert.equal(result.code, 0, result.out);
  assert.deepEqual(result.data.outside, []);
  assert.deepEqual(result.data.explained, { granted: [], siblings: [], folded: [], ...explained });
  const { passed, outside, diff, explained: kept } = f.proof();
  assert.deepEqual([passed, outside, diff.from, diff.paths, kept], [true, [], f.from, paths, result.data.explained]);
}

/** verify-item failed over `paths`, and nothing explains one of them. */
function stays(f, paths, ...args) {
  const result = f.since(...args);
  assert.equal(result.code, 2, result.out);
  assert.deepEqual(result.data.outside, paths);
  const { granted, siblings, folded } = result.data.explained;
  const excused = [...granted, ...siblings.flatMap((entry) => entry.paths), ...folded];
  assert.deepEqual(paths.filter((file) => excused.includes(file)), []);
  assert.equal(f.proof().passed, false);
}

test("a grant on a signed record is the item's own under --since, on a record still started or one narrowed since too", (t) => {
  const f = setup(t);
  built(f, GRANTED);
  passes(f, { granted: ['g.cjs'] }, ['a.cjs', 'g.cjs']);
  const said = f.said();
  assert.match(said, /^GRANTED g\.cjs$/m);
  assert.doesNotMatch(said, /^(?:SIBLING|FOLD) /m);

  // The attempt after it is narrowed to a.cjs, and its record holds the grant back for the next one.
  f.start('--item', 'a', '--owns', 'a.cjs');
  passes(f, { granted: ['g.cjs'] }, ['a.cjs', 'g.cjs']);

  const g = setup(t);
  g.grant(g.start('--item', 'a'), 'g.cjs');
  g.commit(GRANTED);
  passes(g, { granted: ['g.cjs'] }, ['a.cjs', 'g.cjs']);
});

test("a fold after the baseline is the base's", (t) => {
  const f = setup(t);
  built(f);
  f.moveBase('other.cjs', 'the base changed it\n');
  f.moveBase('added.cjs', 'the base added it\n');
  f.fold();
  passes(f, { folded: ['added.cjs', 'other.cjs'] }, ['a.cjs']);
  assert.match(f.said(), /^FOLD 2 paths of the base: added\.cjs, other\.cjs$/m);
});

test('a fold is read at a file it turned executable, one that was, a link, a submodule and a file it dropped', (t) => {
  /** Commit what `change` does in the worktree of the base, the submodule `sub` at `pin`. */
  const onBase = (one, pin, change) => {
    const base = path.join(path.dirname(one.root), 'base');
    change(base);
    one.git('-C', base, 'add', '-A');
    one.git('-C', base, 'update-index', '--add', '--cacheinfo', `160000,${pin.repeat(40)},sub`);
    one.git('-C', base, 'commit', '-qm', 'the base moved');
  };
  const link = (base, target) => { fs.rmSync(path.join(base, 'link'), { force: true }); fs.symlinkSync(target, path.join(base, 'link')); };
  const f = setup(t, ITEMS, (one) => {
    one.moveBase('gone.cjs', 'gone soon\n');
    onBase(one, '1', (base) => {
      link(base, 'a.cjs');
      writeFile(path.join(base, 'tool.sh'), 'run\n');
      writeFile(path.join(base, 'was.sh'), 'run\n', { mode: 0o755 });
      fs.mkdirSync(path.join(base, 'sub'));
    });
    one.git('merge', '-q', '--ff-only', 'main');
  });
  built(f);
  onBase(f, '2', (base) => {
    link(base, 'b.cjs');
    fs.chmodSync(path.join(base, 'tool.sh'), 0o755);
    writeFile(path.join(base, 'was.sh'), 'run faster\n');
    fs.rmSync(path.join(base, 'gone.cjs'));
  });
  f.fold();
  passes(f, { folded: ['gone.cjs', 'link', 'sub', 'tool.sh', 'was.sh'] }, ['a.cjs']);
});

test("a sibling's later commit is the sibling's, also where a clean fold changed the same file after it", (t) => {
  const f = setup(t);
  built(f);
  const commit = f.commit({ 'b.cjs': 'module.exports = 2;\n' }, 'Item: b');
  // The ledger is the single writer's, and no path of it is anybody's here.
  f.commit({ '.specs-inferno/intents/alpha/brief.md': 'why\n' });
  passes(f, { siblings: [{ commit, items: ['b'], paths: ['b.cjs'] }] }, ['a.cjs']);
  assert.match(f.said(), new RegExp(`^SIBLING ${f.git('rev-parse', '--short', commit)} of b: b\\.cjs$`, 'm'));

  const g = setup(t, ITEMS, (one) => { one.moveBase('b.cjs', parts(0, 0, 0)); one.git('merge', '-q', '--ff-only', 'main'); });
  built(g);
  const theirs = g.commit({ 'b.cjs': parts(0, 0, 1) }, 'Item: b');
  g.moveBase('b.cjs', parts(1, 0, 0));
  g.fold();
  assert.equal(fs.readFileSync(path.join(g.root, 'b.cjs'), 'utf8'), parts(1, 0, 1));
  passes(g, { siblings: [{ commit: theirs, items: ['b'], paths: ['b.cjs'] }] }, ['a.cjs']);
});

test("a path granted to the sibling is that sibling's, one line per commit with every path of it", (t) => {
  const f = setup(t);
  built(f);
  const theirs = f.start('--item', 'b');
  f.grant(theirs, 'h.cjs');
  const files = { 'b.cjs': 'module.exports = 2;\n', 'h.cjs': 'granted to b\n' };
  for (const [file, body] of Object.entries(files)) f.write(file, body);
  f.accepted(theirs, Object.keys(files));
  const one = f.commit(files, 'Item: b');
  const two = f.commit({ 'b.cjs': 'module.exports = 3;\n' }, 'Item: b');
  passes(f, { siblings: [{ commit: one, items: ['b'], paths: ['b.cjs', 'h.cjs'] }, { commit: two, items: ['b'], paths: ['b.cjs'] }] }, ['a.cjs']);
  assert.equal(f.said().match(/^SIBLING /gm).length, 2);
});

test('a mistyped --since is refused, and the proof on record stays as it was', (t) => {
  const f = setup(t);
  built(f);
  assert.equal(f.since().code, 0);
  const kept = f.proof();
  for (const detach of [[], ['--detach']]) {
    const result = f.verify('a', '--since', 'nosuch', ...detach);
    assert.equal(result.code, 2, result.out);
    assert.match(result.out, /\[BAD_REF\] --since nosuch names no commit in /);
  }
  assert.deepEqual(f.proof(), kept);
});

test('a grant signed again here clears the path', (t) => {
  const f = setup(t);
  built(f, GRANTED);
  fs.rmSync(f.cache, { recursive: true });
  stays(f, ['g.cjs']);
  const again = f.start('--item', 'a');
  f.grant(again, 'g.cjs');
  f.accepted(again, []);
  passes(f, { granted: ['g.cjs'] }, ['a.cjs', 'g.cjs']);
});

test('an edit on top of a folded path stays outside, committed or not, and so does one the fold itself carries', (t) => {
  const f = setup(t);
  built(f);
  f.moveBase('other.cjs', 'the base changed it\n');
  f.moveBase('added.cjs', 'the base added it\n');
  f.fold();
  f.write('other.cjs', 'the base changed it\nand somebody after it\n');
  stays(f, ['other.cjs']);
  f.commit({ 'other.cjs': 'the base changed it\nand somebody after it\n' });
  stays(f, ['other.cjs']);

  const g = setup(t);
  built(g);
  g.moveBase('added.cjs', 'the base added it\n');
  g.git('merge', '-q', '--no-commit', '--no-ff', 'main');
  g.commit({ 'other.cjs': 'slipped into the merge\n' });
  stays(g, ['other.cjs']);
});

test("a sibling's file stays outside when an uncommitted edit lies on it, one git was told not to look at included", (t) => {
  const f = setup(t);
  built(f);
  f.write('b.cjs', 'module.exports = 9;\n');
  stays(f, ['b.cjs']);
  f.commit({ 'b.cjs': 'module.exports = 2;\n' }, 'Item: b');
  assert.equal(f.since().code, 0);
  f.write('b.cjs', 'module.exports = 9;\n');
  stays(f, ['b.cjs']);
  f.write('b.cjs', 'module.exports = 2;\n');
  f.git('update-index', '--skip-worktree', 'b.cjs');
  assert.equal(f.since().code, 0);
  f.write('b.cjs', 'module.exports = 9;\n');
  assert.equal(f.git('status', '--porcelain'), '');
  stays(f, ['b.cjs']);
});

test('a commit without a trailer, or with one that is false, explains nothing', (t) => {
  const cases = {
    'no trailer': [{ 'b.cjs': 'module.exports = 2;\n' }],
    'a path b does not own': [{ 'other.cjs': 'not of b\n' }, 'Item: b'],
    'the item itself': [{ 'b.cjs': 'module.exports = 2;\n' }, 'Item: a'],
    'the item beside its sibling': [{ 'b.cjs': 'module.exports = 2;\n' }, 'Item: b', 'Item: a'],
    'no item of the intent': [{ 'b.cjs': 'module.exports = 2;\n' }, 'Item: nobody'],
  };
  for (const [label, [files, ...trailers]] of Object.entries(cases)) {
    const f = setup(t);
    built(f);
    f.commit(files, ...trailers);
    stays(f, Object.keys(files));
    assert.doesNotMatch(f.said(), /^SIBLING /m, label);
  }
  // One commit of b with its trailer does not answer for the one without after it.
  const f = setup(t);
  built(f);
  f.commit({ 'b.cjs': 'module.exports = 2;\n' }, 'Item: b');
  f.commit({ 'b.cjs': 'module.exports = 3;\n' });
  stays(f, ['b.cjs']);
});

test('a grant written into a record by hand grants nothing, in either form of a record', (t) => {
  /** The records of `item` with a grant of `file` in them that nobody signed. */
  const forge = (f, item, id, file) => {
    const current = path.join(dispatch.dispatchDirectory(f.root), `current-${dispatch.hash(['alpha', item])}.json`);
    for (const name of [dispatch.recordFile(f.root, id), current]) {
      const held = read(name);
      if (!held.assignment) continue;
      held.assignment.ownership.editable.push(file);
      held.assignment.ownership.granted = [{ path: file, signer: 'orchestrator', dispatch: id, granted_at: new Date().toISOString() }];
      writeFile(name, JSON.stringify(held));
    }
  };
  const f = setup(t);
  forge(f, 'a', built(f), 'g.cjs');
  f.commit({ 'g.cjs': 'nobody granted it\n' });
  const refused = f.since();
  assert.equal(refused.code, 2, refused.out);
  assert.match(refused.out, /DISPATCH_PROOF/);
  assert.equal(f.proof(), null);

  const old = setup(t);
  const id = built(old);
  turnOld(old.root);
  forge(old, 'a', id, 'g.cjs');
  old.commit({ 'g.cjs': 'nobody granted it\n' });
  stays(old, ['g.cjs']);

  // Nor does a sibling's record, whose commit then names an item that does not own the path.
  const beside = setup(t);
  built(beside);
  const theirs = beside.start('--item', 'b');
  beside.accepted(theirs, []);
  turnOld(beside.root);
  forge(beside, 'b', theirs, 'h.cjs');
  beside.commit({ 'h.cjs': 'nobody granted it\n', 'b.cjs': 'module.exports = 2;\n' }, 'Item: b');
  stays(beside, ['h.cjs']);
});

test('a path the item reported with no grant of its own stays outside, also where another item or another intent was granted it', (t) => {
  const f = setup(t);
  const id = f.start('--item', 'a');
  for (const [file, body] of Object.entries(GRANTED)) f.write(file, body);
  f.acceptedPast(id, Object.keys(GRANTED));
  f.commit(GRANTED, 'Item: a');
  stays(f, ['g.cjs']);
  f.grant(f.start('--item', 'b'), 'g.cjs');
  stays(f, ['g.cjs']);
  dispatch.recordDispatch(f.root, { intent: 'beta', items: ['a'], dispatch_id: 'beta-a', editable: ['a.cjs'] });
  const other = dispatch.readRecord(f.root, 'beta-a');
  dispatch.saveDispatch(f.root, { ...other, assignment: { ...other.assignment, ownership: withGrants(other.assignment.ownership, [{ path: 'g.cjs', dispatch: 'beta-a' }]) } });
  stays(f, ['g.cjs']);
});

test("a grant a chain took over from its other item is no grant of this one, whose diff does not hold the path", (t) => {
  const f = setup(t);
  built(f);
  const theirs = f.start('--item', 'b');
  f.grant(theirs, 'h.cjs');
  f.write('h.cjs', 'granted to b\n');
  f.accepted(theirs, ['h.cjs']);
  f.commit({ 'h.cjs': 'granted to b\n' });
  f.accepted(f.start('--items', 'a,b'), []);
  stays(f, ['h.cjs']);
  const both = f.since('--items', 'a,b');
  assert.equal(both.code, 0, both.out);
  assert.deepEqual([both.data.explained.granted, f.proof().diff.paths], [['h.cjs'], ['a.cjs', 'h.cjs']]);
});

test('items verified together have no sibling in each other, and a batch over two intents has none at all', (t) => {
  const f = setup(t, { ...ITEMS, c: ['c.cjs'] }, (one) => {
    one.write('.specs-inferno/state.yaml', 'intents:\n  - id: alpha\n    status: in_progress\n    work_items:\n      - id: a\n        status: pending\n' +
      '      - id: b\n        status: pending\n      - id: c\n        status: pending\n' +
      '  - id: beta\n    status: in_progress\n    work_items:\n      - id: z\n        status: pending\n');
    one.write('.specs-inferno/intents/beta/work-items/z.md', spec('z', ['z.cjs']).replace('intent: alpha', 'intent: beta'));
    one.land('.specs-inferno');
  });
  built(f);
  const chain = f.start('--items', 'b,c');
  f.grant(chain, 'h.cjs');
  f.accepted(chain, []);
  const commit = f.commit({ 'c.cjs': 'module.exports = 2;\n' }, 'Item: c');
  passes(f, { siblings: [{ commit, items: ['c'], paths: ['c.cjs'] }] }, ['a.cjs'], '--items', 'a,b');
  const both = f.since('--items', 'a,z');
  assert.deepEqual([both.code, both.data.outside], [2, ['c.cjs']]);
  // The chain of b and c was granted h.cjs, which c's spec owns since: b, verified here, is no sibling that explains it.
  f.write('.specs-inferno/intents/alpha/work-items/c.md', spec('c', ['c.cjs', 'h.cjs']));
  f.commit({ 'h.cjs': 'of c\n' }, 'Item: b');
  stays(f, ['h.cjs'], '--items', 'a,b');
});

test('a line names ten paths and counts the rest, ten commits are printed, and the payload holds them all', (t) => {
  const f = setup(t, { a: ITEMS.a, b: ['lib/'] });
  built(f);
  for (let at = 10; at < 22; at += 1) f.commit({ [`lib/${at}.cjs`]: `${at}\n` }, 'Item: b');
  const base = path.join(path.dirname(f.root), 'base');
  f.moveBase('base/10.cjs', '10\n');
  for (let at = 11; at < 22; at += 1) writeFile(path.join(base, `base/${at}.cjs`), `${at}\n`);
  f.git('-C', base, 'add', '-A');
  f.git('-C', base, 'commit', '-qm', 'the base moved');
  f.fold();
  const result = f.since();
  assert.equal(result.code, 0, result.out);
  assert.deepEqual([result.data.explained.siblings.length, result.data.explained.folded.length], [12, 12]);
  const said = f.said();
  assert.equal(said.match(/^SIBLING [0-9a-f]+ of b: lib\/\d+\.cjs$/gm).length, 10);
  assert.match(said, /^SIBLING 2 more commits, named in the proof under explained$/m);
  assert.match(said, /^FOLD 12 paths of the base: (?:base\/\d+\.cjs, ){9}base\/19\.cjs and 2 more$/m);
  assert.match(said, /^ownership clean since /m);
  assert.match(said, /^proof /m);
});

test('verify-item without --since says and keeps nothing of it', (t) => {
  const f = setup(t);
  built(f, GRANTED);
  f.moveBase('other.cjs', 'the base changed it\n');
  f.fold();
  const result = f.verify('a');
  assert.equal(result.code, 0, result.out);
  assert.equal('explained' in result.data, false);
  assert.equal('explained' in f.proof(), false);
  assert.doesNotMatch(f.human('verify-item', 'a', '--tree', f.root).out, /^(?:GRANTED|SIBLING|FOLD) /m);
});
