'use strict';

// verify-item asks per change whether a fold of the base made it (foldReader in run-fold.cjs). An
// item that landed before the fold reads the base's change as the base's, whatever a sibling did to
// the path since, and a change nobody's dispatch made at a folded path is flagged, committed or not.

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

/** Every git call a script made in this process, kept before a script takes its own reference to spawnSync. */
const calls = [];
const { spawnSync } = childProcess;
childProcess.spawnSync = (command, args, ...rest) => {
  calls.push(args.join(' '));
  return spawnSync(command, args, ...rest);
};

const { fixture, git } = require('./run-attribution-fixture.cjs');
const { foldRanges, foldReader } = require('./run-fold.cjs');
const { baseTree, fold, onBase, side } = require('./run-fold-fixture.cjs');
const { tempDir } = require('./test-temp.cjs');
const { writeFile } = require('./test-write.cjs');

/** Item a, dispatched, accepted and landed, beside an item b that owns b.cjs and m.txt. */
function landed(t) {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs', 'm.txt'] });
  const one = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.accepted(one, ['a.cjs']);
  f.land('a.cjs');
  return f;
}

/** The same, and then the base changes m.txt and the intent folds it. */
function folded(t) {
  const f = landed(t);
  f.moveBase('m.txt', 'moved on the base\n');
  fold(f);
  return f;
}

/** Item b dispatched, its edit of m.txt written unless `body` is null, and accepted uncommitted. */
function sibling(f, body) {
  const two = f.start('--item', 'b');
  if (body !== null) f.write('m.txt', body);
  f.accepted(two, body === null ? [] : ['m.txt']);
}

function outside(f, expected) {
  const result = f.verify('a');
  assert.equal(result.code, expected.length > 0 ? 2 : 0, result.out);
  assert.deepEqual(result.data.outside, expected);
}

test('a sibling\'s edit of a path the base changed leaves the fold\'s change the base\'s, uncommitted and landed', (t) => {
  const f = folded(t);
  sibling(f, 'written by b\n');
  outside(f, []);
  f.land('m.txt');
  outside(f, []);
});

test('the same with a correction of the item running beside the sibling', (t) => {
  const f = folded(t);
  const fix = f.start('--item', 'a');
  const two = f.start('--item', 'b');
  f.write('a.cjs', 'module.exports = 3;\n');
  f.write('m.txt', 'written by b\n');
  f.accepted(fix, ['a.cjs']);
  f.accepted(two, ['m.txt']);
  outside(f, []);
});

test('a sibling dispatched after the fold that edits nothing changes nothing', (t) => {
  const f = folded(t);
  sibling(f, null);
  outside(f, []);
});

test('an edit no dispatch made at a path the base changed is outside, uncommitted and once somebody commits it', (t) => {
  const f = folded(t);
  f.write('m.txt', 'written by nobody\n');
  outside(f, ['m.txt']);
  f.land('m.txt');
  outside(f, ['m.txt']);
});

test('the same edit committed before the fold is outside, and so is one put back to the old bytes over the base\'s change', (t) => {
  const f = landed(t);
  f.write('m.txt', 'module.exports = 1;\nwritten by nobody\n');
  f.land('m.txt');
  f.accepted(f.startOverlapping('b'), []);
  f.moveBase('m.txt', 'moved on the base\nmodule.exports = 1;\n');
  fold(f);
  sibling(f, null);
  outside(f, ['m.txt']);
  f.write('m.txt', 'module.exports = 1;\n');
  outside(f, ['m.txt']);
});

test('a conflict somebody resolved by hand in the merge is the fold\'s for an item that does not claim the path', (t) => {
  const f = landed(t);
  sibling(f, 'written by b\n');
  f.land('m.txt');
  f.moveBase('m.txt', 'moved on the base\n');
  assert.throws(() => fold(f));
  f.write('m.txt', 'written by b and moved on the base\n');
  f.git('add', 'm.txt');
  f.git('commit', '-q', '--no-edit');
  outside(f, []);
});

/** Item b moves m.txt, on several lines, to moved/m.txt and lands it, after item a landed. */
function movedByB(t) {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs', 'm.txt', 'moved/'], c: ['c.cjs'] });
  const lines = (first, last) => `${first}\n${'a line both sides hold\n'.repeat(20)}${last}\n`;
  f.moveBase('m.txt', lines('first', 'last'));
  f.git('merge', '-q', '--ff-only', 'main');
  f.accepted(f.start('--item', 'a'), []);
  const two = f.start('--item', 'b');
  fs.mkdirSync(path.join(f.root, 'moved'));
  f.git('mv', 'm.txt', 'moved/m.txt');
  return { f, two, lines };
}

test('a change of the base that git\'s merge carries into a file the intent moved is the fold\'s, a conflict there included', (t) => {
  for (const conflict of [false, true]) {
    const { f, two, lines } = movedByB(t);
    if (conflict) f.write('moved/m.txt', lines('first by b', 'last'));
    f.accepted(two, ['m.txt', 'moved/m.txt']);
    f.land('moved/m.txt');
    f.moveBase('m.txt', lines('first by the base', 'last'));
    if (conflict) {
      assert.throws(() => fold(f));
      f.write('moved/m.txt', lines('first by b and the base', 'last'));
      f.git('add', '-A');
      f.git('commit', '-q', '--no-edit');
    } else fold(f);
    assert.match(fs.readFileSync(path.join(f.root, 'moved/m.txt'), 'utf8'), /^first by .*the base$/m);
    outside(f, []);
    f.accepted(f.start('--item', 'c'), []);
    outside(f, []);
  }
});

test('an edit the merge commit makes to a file the intent moved, of its bytes or its mode alone, is outside', (t) => {
  const edits = [(f) => f.write('moved/m.txt', 'written in the merge\n'), (f) => fs.chmodSync(path.join(f.root, 'moved/m.txt'), 0o755)];
  for (const edit of edits) {
    const { f, two } = movedByB(t);
    f.accepted(two, ['m.txt', 'moved/m.txt']);
    f.land('moved/m.txt');
    f.moveBase('other.cjs', 'moved on the base\n');
    f.git('merge', '-q', '--no-commit', '--no-ff', 'main');
    edit(f);
    f.git('add', '-A');
    f.git('commit', '-q', '--no-edit');
    outside(f, ['moved/m.txt']);
  }
});

test('a sibling\'s uncommitted edit thrown away before the fold is a change nobody\'s dispatch made', (t) => {
  const f = landed(t);
  sibling(f, 'written by b\n');
  f.git('checkout', '-q', '--', 'm.txt');
  f.moveBase('m.txt', 'moved on the base\n');
  fold(f);
  outside(f, ['m.txt']);
});

test('a path the item claims stays an overlap with a peer beside it that claims it too, though a fold made the change', (t) => {
  const f = fixture(t, { a: ['a.cjs', 'm.txt'], c: ['c.cjs', 'm.txt'] });
  const one = f.start('--item', 'a');
  f.write('m.txt', 'module.exports = 1;\nwritten by a\n');
  f.accepted(one, ['m.txt']);
  f.land('m.txt');
  const three = f.start('--item', 'c');
  f.moveBase('m.txt', 'moved on the base\nmodule.exports = 1;\n');
  fold(f);
  f.accepted(three, ['m.txt']);
  const result = f.verify('a');
  assert.equal(result.code, 2, result.out);
  assert.match(result.out, new RegExp(`overlaps at m\\.txt with dispatch ${three}`));
});

test('a file the base added, one it deleted and one it made executable are the fold\'s', (t) => {
  const f = landed(t);
  const base = baseTree(f);
  f.moveBase('new.txt', 'added on the base\n');
  onBase(f, 'rm', '-q', 'other.cjs');
  fs.chmodSync(path.join(base, 'm.txt'), 0o755);
  onBase(f, 'commit', '-qam', 'the base deleted one file and made one executable');
  fold(f);
  outside(f, []);
});

test('a path two commits of a fast-forwarded base changed in turn is the fold\'s', (t) => {
  const f = fixture(t, { a: ['a.cjs'] });
  const one = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.accepted(one, ['a.cjs']);
  f.moveBase('other.cjs', 'moved once\n');
  f.moveBase('other.cjs', 'moved twice\n');
  f.git('merge', '-q', '--ff-only', 'main');
  outside(f, []);
});

/**
 * Item a landed, and then landings `names`, which the base does not hold yet: a branch cut from the intent takes each in by a
 * merge of its own, the base takes them in after, and the intent merges that branch. Its one merge then brings that many tips
 * of the base, and none holds another. `edit` runs before that merge is committed.
 */
function tipsAhead(t, names, edit = () => {}) {
  const f = landed(t);
  f.git('checkout', '-qb', 'ahead');
  for (const name of names) {
    side(f, name, [`${name}.txt`, `${name} landed\n`]);
    fold(f, name);
  }
  for (const name of names) onBase(f, 'merge', '-q', '--no-edit', name);
  f.git('checkout', '-q', 'intent');
  f.git('merge', '-q', '--no-ff', '--no-commit', 'ahead');
  edit(f);
  f.git('commit', '-q', '--no-edit');
  assert.equal(f.git('merge-base', '--all', 'HEAD', 'main').split('\n').length, names.length);
  return f;
}

test('a merge that brings several tips of the base is the fold of each, before the base itself is folded and after', (t) => {
  for (const names of [['one', 'two'], ['one', 'two', 'three']]) {
    const f = tipsAhead(t, names);
    outside(f, []);
    f.moveBase('m.txt', 'the base went on\n');
    fold(f);
    outside(f, []);
  }
});

test('an edit in a merge that brings several tips of the base is outside at a path none of them changed', (t) => {
  outside(tipsAhead(t, ['one', 'two'], (f) => {
    f.write('other.cjs', 'written in the merge\n');
    f.git('add', 'other.cjs');
  }), ['other.cjs']);
});

test('an edit in the fold behind such a merge is outside at a path that merge had brought, whichever tip did', (t) => {
  for (const names of [['one', 'two'], ['one', 'two', 'three']]) {
    const f = tipsAhead(t, names);
    f.moveBase('last.txt', 'the base went on\n');
    f.git('merge', '-q', '--no-ff', '--no-commit', 'main');
    for (const name of names) f.write(`${name}.txt`, 'written in the later merge\n');
    f.git('add', '-A');
    f.git('commit', '-q', '--no-edit');
    outside(f, names.map((name) => `${name}.txt`).sort());
  }
});

test('a path the item claims that somebody resolved by hand on that branch still asks for the dispatch', (t) => {
  const f = landed(t);
  side(f, 'one', ['one.txt', 'the first landing\n']);
  side(f, 'two', ['a.cjs', 'module.exports = 3;\n']);
  f.git('checkout', '-qb', 'ahead');
  fold(f, 'one');
  assert.throws(() => fold(f, 'two'));
  f.write('a.cjs', 'module.exports = 2 + 3;\n');
  f.git('add', 'a.cjs');
  f.git('commit', '-q', '--no-edit');
  for (const name of ['one', 'two']) onBase(f, 'merge', '-q', '--no-edit', name);
  f.git('checkout', '-q', 'intent');
  fold(f, '--no-ff', 'ahead');
  const result = f.verify('a');
  assert.equal(result.code, 2, result.out);
  assert.match(result.out, /accepted dispatch bytes changed at a\.cjs/);
});

test('an edit in such a merge, or in one on the branch that took the tips in, is outside at every path a tip changed', (t) => {
  for (const where of ['intent', 'ahead']) {
    const f = landed(t);
    side(f, 'one', ['one.txt', 'one landed\n']);
    side(f, 'two', ['two.txt', 'two landed\n'], ['m.txt', 'changed for a while\n'], ['m.txt', 'module.exports = 1;\n']);
    const two = path.join(path.dirname(f.root), 'two');
    git(two, 'rm', '-q', 'other.cjs');
    git(two, 'mv', 'b.cjs', 'c.cjs');
    git(two, 'commit', '-qm', 'two deleted one file and renamed another');
    const paths = ['b.cjs', 'c.cjs', 'm.txt', 'one.txt', 'other.cjs', 'two.txt'];
    const edited = (ref) => {
      f.git('merge', '-q', '--no-ff', '--no-commit', ref);
      for (const file of paths) f.write(file, 'written in the merge\n');
      f.git('add', '-A');
      f.git('commit', '-q', '--no-edit');
    };
    f.git('checkout', '-qb', 'ahead');
    fold(f, 'one');
    if (where === 'ahead') edited('two');
    else fold(f, 'two');
    for (const name of ['one', 'two']) onBase(f, 'merge', '-q', '--no-edit', name);
    f.git('checkout', '-q', 'intent');
    if (where === 'intent') edited('ahead');
    else fold(f, '--no-ff', 'ahead');
    outside(f, paths);
  }
});

/** Branch `name`, cut from branch `from` with one commit of that `day`: of several tips git names the newest first. */
function cut(f, name, from, day, file, body) {
  const tree = path.join(path.dirname(f.root), name);
  f.git('worktree', 'add', '-q', '-b', name, tree, from);
  writeFile(path.join(tree, file), body);
  git(tree, 'add', '-A');
  const before = process.env.GIT_COMMITTER_DATE;
  process.env.GIT_COMMITTER_DATE = `2040-01-${day}T00:00:00Z`;
  try {
    git(tree, 'commit', '-qm', `${name} wrote ${file}`);
  } finally {
    if (before === undefined) delete process.env.GIT_COMMITTER_DATE;
    else process.env.GIT_COMMITTER_DATE = before;
  }
}

/** The intent merges a branch that took `names` in one after the other, and the base takes them in too. The merge is left open. */
function takesIn(f, names) {
  f.git('checkout', '-qb', 'ahead');
  for (const name of names) {
    fold(f, name);
    onBase(f, 'merge', '-q', '--no-ff', '--no-edit', name);
  }
  f.git('checkout', '-q', 'intent');
  f.git('merge', '-q', '--no-ff', '--no-commit', 'ahead');
}

test('an edit in such a merge is outside at a path one tip put back or changed again and the other holds, whichever git names first', (t) => {
  for (const [day, body] of [['01', 'module.exports = 1;\n'], ['03', 'module.exports = 1;\n'], ['03', 'changed once more\n']]) {
    const f = landed(t);
    side(f, 'shared', ['m.txt', 'changed on the base\n']);
    cut(f, 'again', 'shared', day, 'm.txt', body);
    cut(f, 'still', 'shared', '02', 'still.txt', 'still\n');
    takesIn(f, ['again', 'still']);
    f.write('m.txt', 'written in the merge\n');
    f.git('add', 'm.txt');
    f.git('commit', '-q', '--no-edit');
    assert.equal(f.git('merge-base', 'HEAD', 'main'), f.git('rev-parse', day === '01' ? 'still' : 'again'));
    outside(f, ['m.txt']);
  }
});

test('the fold behind such a merge brings what the base did since, and nothing any of the tips held', (t) => {
  const f = landed(t);
  side(f, 'shared', ['m.txt', 'changed on the base\n']);
  cut(f, 'one', 'main', '03', 'one.txt', 'one\n');
  cut(f, 'two', 'shared', '02', 'm.txt', 'changed once more\n');
  cut(f, 'three', 'shared', '01', 'three.txt', 'three\n');
  takesIn(f, ['one', 'two', 'three']);
  f.git('commit', '-q', '--no-edit');
  const from = f.git('rev-parse', 'HEAD');
  assert.deepEqual(f.git('merge-base', '--all', from, 'main').split('\n'), ['one', 'two', 'three'].map((name) => f.git('rev-parse', name)));
  f.moveBase('last.txt', 'the base went on\n');
  fold(f);
  const [{ held, tip }, ...more] = foldRanges(f.root, from, 'main');
  assert.deepEqual([f.git('diff', '--name-only', held, tip), more], ['last.txt', []]);
});

test('an edit on a branch that brought one tip is outside when the run holds another by then, whichever came first', (t) => {
  for (const [first, second] of [['one', 'two'], ['two', 'one']]) {
    const f = landed(t);
    for (const name of ['one', 'two']) side(f, name, [`${name}.txt`, `${name} landed\n`]);
    fold(f, '--no-ff', first);
    f.git('checkout', '-qb', 'ahead');
    f.git('merge', '-q', '--no-ff', '--no-commit', second);
    f.write(`${second}.txt`, 'written in the merge\n');
    f.git('add', '-A');
    f.git('commit', '-q', '--no-edit');
    for (const name of ['one', 'two']) onBase(f, 'merge', '-q', '--no-edit', name);
    f.git('checkout', '-q', 'intent');
    fold(f, '--no-ff', 'ahead');
    outside(f, [`${second}.txt`]);
  }
});

test('a file the intent moved that several tips changed each on a line of its own is the fold\'s', (t) => {
  const { f, two, lines } = movedByB(t);
  f.accepted(two, ['m.txt', 'moved/m.txt']);
  f.land('moved/m.txt');
  side(f, 'one', ['m.txt', lines('first by one', 'last')]);
  side(f, 'other', ['m.txt', lines('first', 'last by other')]);
  f.git('checkout', '-qb', 'ahead');
  for (const name of ['one', 'other']) {
    fold(f, name);
    onBase(f, 'merge', '-q', '--no-edit', name);
  }
  f.git('checkout', '-q', 'intent');
  fold(f, '--no-ff', 'ahead');
  assert.equal(fs.readFileSync(path.join(f.root, 'moved/m.txt'), 'utf8'), lines('first by one', 'last by other'));
  outside(f, []);
});

test('a git that cannot merge two commits on its own passes nothing of several tips, nor of the fold behind them', (t) => {
  const f = tipsAhead(t, ['one', 'two', 'three']);
  f.moveBase('last.txt', 'the base went on\n');
  fold(f);
  const old = tempDir('inferno-old-git-');
  const rest = process.env.PATH;
  t.after(() => { process.env.PATH = rest; fs.rmSync(old, { recursive: true, force: true }); });
  writeFile(path.join(old, 'git'), `#!/bin/sh\n[ "$1" = merge-tree ] && exit 129\nPATH='${rest}' exec git "$@"\n`, { mode: 0o755 });
  process.env.PATH = `${old}${path.delimiter}${rest}`;
  outside(f, ['last.txt', 'one.txt', 'three.txt', 'two.txt']);
});

test('tips in conflict are the fold\'s as somebody resolved them, and an edit there in the fold behind is outside', (t) => {
  const f = landed(t);
  for (const name of ['one', 'two']) side(f, name, ['m.txt', `${name} landed\n`]);
  f.git('checkout', '-qb', 'ahead');
  for (const tree of [f.root, baseTree(f)]) {
    git(tree, 'merge', '-q', '--no-edit', 'one');
    assert.throws(() => git(tree, 'merge', '-q', '--no-edit', 'two'));
    writeFile(path.join(tree, 'm.txt'), 'one and two landed\n');
    git(tree, 'add', 'm.txt');
    git(tree, 'commit', '-q', '--no-edit');
  }
  f.git('checkout', '-q', 'intent');
  fold(f, '--no-ff', 'ahead');
  outside(f, []);
  f.moveBase('last.txt', 'the base went on\n');
  f.git('merge', '-q', '--no-ff', '--no-commit', 'main');
  f.write('m.txt', 'written in the later merge\n');
  f.git('add', 'm.txt');
  f.git('commit', '-q', '--no-edit');
  outside(f, ['m.txt']);
});

test('an edit the merge commit makes to a path the base did not change is outside', (t) => {
  const f = landed(t);
  f.moveBase('m.txt', 'moved on the base\n');
  f.git('merge', '-q', '--no-commit', '--no-ff', 'main');
  f.write('other.cjs', 'written in the merge\n');
  f.git('add', 'other.cjs');
  f.git('commit', '-q', '--no-edit');
  outside(f, ['other.cjs']);
});

test('a link and a submodule the base added are the fold\'s, the submodule not checked out or at the commit the base names', (t) => {
  const f = landed(t);
  const named = onBase(f, 'rev-parse', 'HEAD');
  fs.symlinkSync('m.txt', path.join(baseTree(f), 'link'));
  onBase(f, 'add', 'link');
  onBase(f, 'update-index', '--add', '--cacheinfo', `160000,${named},sub`);
  onBase(f, 'commit', '-qm', 'the base added a link and a submodule');
  fold(f);
  const sub = path.join(f.root, 'sub');
  assert.ok(fs.lstatSync(sub).isDirectory());
  outside(f, []);
  git(f.root, 'clone', '-q', '-b', 'intent', '.', 'sub');
  git(sub, 'checkout', '-q', named);
  outside(f, []);
  git(sub, 'checkout', '-q', 'intent');
  outside(f, ['sub']);
});

test('a file a checkout writes on other bytes than git stores is the fold\'s, with the filter on when it folded or only since', (t) => {
  for (const before of [true, false]) {
    const f = landed(t);
    const filter = () => {
      f.git('config', 'filter.upper.smudge', 'tr a-z A-Z');
      f.git('config', 'filter.upper.clean', 'tr A-Z a-z');
    };
    f.moveBase('.gitattributes', 'loud.txt filter=upper\n');
    f.moveBase('loud.txt', 'said on the base\n');
    if (before) filter();
    fold(f);
    filter();
    assert.equal(fs.readFileSync(path.join(f.root, 'loud.txt'), 'utf8'), before ? 'SAID ON THE BASE\n' : 'said on the base\n');
    outside(f, []);
    writeFile(path.join(f.root, 'loud.txt'), 'said by nobody\n');
    outside(f, ['loud.txt']);
  }
});

test('between two heads with no fold of the base no commit\'s bytes are read', (t) => {
  const f = landed(t);
  const from = f.git('rev-parse', 'HEAD');
  f.write('other.cjs', 'committed by a builder\n');
  f.land('other.cjs');
  const at = (head) => ({ head_sha: head, files: { 'other.cjs': { kind: 'file', hash: head, executable: false } } });
  calls.length = 0;
  assert.equal(foldReader(f.root, 'main')(at(from), at(f.git('rev-parse', 'HEAD')), 'other.cjs'), false);
  assert.ok(calls.some((call) => call.startsWith('merge-base')), 'the reader\'s git calls are seen');
  assert.deepEqual(calls.filter((call) => /^(cat-file|diff) /.test(call)), []);
});
