'use strict';

// Which merges that take in one of several tips of the base foldReader reads as with one tip (run-fold-several.cjs): a fold
// or a landing the run merged itself, whatever the base took in since. An edit on a branch beside the run stays outside,
// and a git that has no `merge-tree --write-tree` gives the same answers. The tips themselves are in
// run-attribution-fold.test.cjs.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { fixture, git } = require('./run-attribution-fixture.cjs');
const { baseTree, fold, onBase, origin, reword, side } = require('./run-fold-fixture.cjs');
const { foldRanges } = require('./run-fold.cjs');
const { ownRanges } = require('./run-fold-several.cjs');
const { tempDir } = require('./test-temp.cjs');
const { writeFile } = require('./test-write.cjs');

const lines = (first, last) => `${first}\n${'a line both sides hold\n'.repeat(9)}${last}\n`;

/** Item a landed. Both sides hold m.txt and n.txt, which no item owns, and a config with `key`. `before` runs ahead of its dispatch. */
function landed(t, key = '', before = () => {}) {
  const f = fixture(t, { a: ['a.cjs'] });
  for (const file of ['m.txt', 'n.txt']) f.moveBase(file, lines('first', 'last'));
  if (key) f.moveBase('.specs-inferno/config.yaml', `delivery:\n  base_branch: main\n${key}`);
  fold(f);
  before(f);
  const one = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.accepted(one, ['a.cjs']);
  f.land('a.cjs');
  return f;
}

/** A merge of `refs` into the branch checked out, with `edits` written before it is committed. */
function merged(f, refs, edits = {}) {
  f.git('merge', '-q', '--no-ff', '--no-commit', ...[].concat(refs));
  for (const [file, body] of Object.entries(edits)) f.write(file, body);
  f.git('add', '-A');
  f.git('commit', '-q', '--no-edit');
}

/** The base takes each of `names` in by a merge of its own. */
const taken = (f, ...names) => { for (const name of names) onBase(f, 'merge', '-q', '--no-ff', '--no-edit', name); };

/**
 * Two landings, changed once more by `more` in their own trees, and a branch of `from` that took them in one after the other,
 * the second by a merge with `edits`. The intent is checked out after.
 */
function ahead(f, edits = {}, from = 'intent', more = () => {}) {
  side(f, 'one', ['one.txt', 'one landed\n'], ['n.txt', lines('first by one', 'last')]);
  side(f, 'two', ['two.txt', 'two landed\n'], ['n.txt', lines('first', 'last by two')]);
  more(...['one', 'two'].map((name) => path.join(path.dirname(f.root), name)));
  f.git('checkout', '-qb', 'ahead', from);
  merged(f, 'one');
  merged(f, 'two', edits);
  taken(f, 'one', 'two');
  f.git('checkout', '-q', 'intent');
}

/** Runs `commits` on a clock that stands at `date`. */
function dated(date, commits) {
  const before = process.env.GIT_COMMITTER_DATE;
  process.env.GIT_COMMITTER_DATE = date;
  try {
    commits();
  } finally {
    if (before === undefined) delete process.env.GIT_COMMITTER_DATE;
    else process.env.GIT_COMMITTER_DATE = before;
  }
}

function outside(f, expected) {
  const result = f.verify('a');
  assert.equal(result.code, expected.length > 0 ? 2 : 0, result.out);
  assert.deepEqual(result.data.outside, expected);
}

/** The git first on the PATH fails `merge-tree` from here on, as one before 2.38 does. */
function oldGit(t) {
  const bin = tempDir('inferno-old-git-');
  const rest = process.env.PATH;
  t.after(() => { process.env.PATH = rest; fs.rmSync(bin, { recursive: true, force: true }); });
  writeFile(path.join(bin, 'git'), `#!/bin/sh\n[ "$1" = merge-tree ] && exit 129\nPATH='${rest}' exec git "$@"\n`, { mode: 0o755 });
  process.env.PATH = `${bin}${path.delimiter}${rest}`;
}

const HAND = lines('first by the base', 'last by hand');

/** Merges the run makes itself, `edit` in one of them, before the base takes in something else the run holds. Each ends with that. */
const OWN = {
  'a landing, and a fold of the base after it': (f, edit) => {
    side(f, 'one', ['one.txt', 'one landed\n']);
    merged(f, 'one');
    f.moveBase('m.txt', lines('first by the base', 'last'));
    merged(f, 'main', edit && { 'm.txt': HAND });
    taken(f, 'one');
  },
  'a fold of the base, and a landing after it': (f, edit) => {
    side(f, 'one', ['n.txt', lines('first by the base', 'last')]);
    f.moveBase('m.txt', lines('first by the base', 'last'));
    merged(f, 'main');
    merged(f, 'one', edit && { 'n.txt': HAND });
    taken(f, 'one');
  },
  'the local base and origin\'s, apart until a pull': (f, edit) => {
    const { push } = origin(f);
    push('n.txt', lines('first by the base', 'last'));
    f.moveBase('m.txt', lines('first by the base', 'last'));
    merged(f, 'main', edit && { 'm.txt': HAND });
    merged(f, 'origin/main', edit && { 'n.txt': HAND });
    taken(f, 'origin/main');
  },
  'a fold of the base, which takes an early commit of the run in': (f, edit) => {
    f.git('branch', '-q', 'early');
    f.moveBase('m.txt', lines('first by the base', 'last'));
    merged(f, 'main', edit && { 'm.txt': HAND });
    taken(f, 'early');
  },
  'a landing, and a fold of a base older than the one that took it in': (f, edit) => {
    side(f, 'one', ['one.txt', 'one landed\n']);
    merged(f, 'one');
    f.moveBase('m.txt', lines('first by the base', 'last'));
    taken(f, 'one');
    merged(f, 'main~1', edit && { 'm.txt': HAND });
  },
  'a landing, and a fold of a base rewritten since': (f, edit) => {
    side(f, 'one', ['one.txt', 'one landed\n']);
    merged(f, 'one');
    side(f, 'two', ['two.txt', 'two landed\n']);
    f.moveBase('m.txt', lines('first by the base', 'last'));
    taken(f, 'two');
    f.moveBase('w.txt', 'the base went on\n');
    merged(f, 'main', edit && { 'm.txt': HAND });
    reword(f);
    taken(f, 'one');
  },
  'a fold of origin\'s base, which merged two landings the local one merged as well': (f, edit) => {
    origin(f);
    side(f, 'one', ['one.txt', 'one landed\n']);
    side(f, 'two', ['m.txt', lines('first by the base', 'last')]);
    side(f, 'theirs');
    const theirs = path.join(path.dirname(f.root), 'theirs');
    for (const name of ['one', 'two']) git(theirs, 'merge', '-q', '--no-ff', '--no-edit', name);
    git(theirs, 'push', '-q', 'origin', 'theirs:main');
    f.git('fetch', '-q', 'origin');
    taken(f, 'one', 'two');
    merged(f, 'origin/main', edit && { 'm.txt': HAND });
  },
  'one merge of two landings at once': (f, edit) => {
    side(f, 'one', ['one.txt', 'one landed\n']);
    side(f, 'two', ['m.txt', lines('first by the base', 'last')]);
    merged(f, ['one', 'two'], edit && { 'm.txt': HAND });
    taken(f, 'one', 'two');
  },
};

for (const [name, merges] of Object.entries(OWN)) {
  test(`an edit in a merge the run made itself is the fold's, and with an older git a clean one is too: ${name}`, (t) => {
    const f = landed(t);
    merges(f, true);
    outside(f, []);
    const g = landed(t);
    merges(g, false);
    oldGit(t);
    outside(g, []);
  });
}

test('with an older git what a branch beside the run brought clean is the fold\'s, a file two tips changed and a conflict too', (t) => {
  const f = landed(t);
  ahead(f, {}, 'intent', (one, two) => {
    fs.chmodSync(path.join(one, 'm.txt'), 0o755);
    fs.chmodSync(path.join(two, 'n.txt'), 0o755);
    writeFile(path.join(two, 'm.txt'), lines('first', 'last by two'));
    for (const tree of [one, two]) git(tree, 'commit', '-qam', 'one file executable');
  });
  merged(f, 'ahead');
  for (const file of ['m.txt', 'n.txt']) assert.match(f.git('ls-tree', 'HEAD', file), /^100755 /);
  const g = landed(t);
  side(g, 'one', ['m.txt', 'one landed\n'], ['n.txt', lines('first by one', 'last')]);
  side(g, 'two', ['m.txt', 'two landed\n']);
  git(path.join(path.dirname(g.root), 'two'), 'rm', '-q', 'n.txt');
  git(path.join(path.dirname(g.root), 'two'), 'commit', '-qm', 'two deleted a file');
  g.git('checkout', '-qb', 'ahead');
  for (const tree of [g.root, baseTree(g)]) {
    git(tree, 'merge', '-q', '--no-ff', '--no-edit', 'one');
    assert.throws(() => git(tree, 'merge', '-q', '--no-edit', 'two'));
    for (const file of ['m.txt', 'n.txt']) writeFile(path.join(tree, file), 'one and two landed\n');
    git(tree, 'add', '-A');
    git(tree, 'commit', '-q', '--no-edit');
  }
  g.git('checkout', '-q', 'intent');
  merged(g, 'ahead');
  oldGit(t);
  for (const run of [f, g]) outside(run, []);
  onBase(f, 'checkout', '-q', 'one', '--', 'n.txt');
  onBase(f, 'checkout', '-q', 'two', '--', 'm.txt');
  onBase(f, 'commit', '-qm', 'the base went back to what one of the two had in each file');
  fold(f);
  outside(f, []);
});

test('with one tip a step is read by its ranges as they stand, a landing that held a newer base included', (t) => {
  const f = landed(t, '  landings: ["direct/**"]\n');
  const from = f.git('rev-parse', 'HEAD');
  f.moveBase('m.txt', lines('first by the base', 'last'));
  side(f, 'direct/x', ['one.txt', 'one landed\n']);
  merged(f, 'direct/x');
  const ranges = foldRanges(f.root, from, 'main');
  assert.equal(ranges.length, 2);
  assert.equal(ownRanges(f.root, { parents: [from, f.git('rev-parse', 'direct/x')], ranges }), ranges);
});

test('with an older git an edit on that branch is outside, in a file two tips changed or deleted too, and so is one in the fold behind', (t) => {
  const f = landed(t);
  ahead(f, { 'n.txt': lines('first by one', 'last by hand'), 'other.cjs': 'by hand\n', 'two.txt': 'by hand\n' }, 'intent', (...trees) => {
    for (const tree of trees) {
      git(tree, 'rm', '-q', 'other.cjs');
      git(tree, 'commit', '-qm', 'deleted by both');
    }
  });
  merged(f, 'ahead');
  const g = landed(t);
  ahead(g);
  merged(g, 'ahead');
  g.moveBase('m.txt', lines('first by the base', 'last'));
  merged(g, 'main', { 'one.txt': 'by hand\n', 'two.txt': 'by hand\n' });
  oldGit(t);
  outside(f, ['n.txt', 'other.cjs', 'two.txt']);
  outside(g, ['one.txt', 'two.txt']);
});

test('with an older git an edit on that branch is outside in a file the run changed too, where a tip is read from two starts', (t) => {
  // Git names the later start first.
  for (const [edit, date] of [[false, '2001-01-01T00:00:00Z'], [true, '2001-01-01T00:00:00Z'], [true, '2099-01-01T00:00:00Z']]) {
    const f = landed(t, '', (run) => {
      dated(date, () => side(run, 'one', ['one.txt', 'one landed\n']));
      merged(run, 'one');
      for (const file of ['m.txt', 'n.txt']) run.moveBase(file, lines('first by the base', 'last'));
      merged(run, 'main');
      for (const file of ['m.txt', 'n.txt']) run.write(file, lines('first by the run', 'last'));
      run.git('commit', '-qam', 'the run changes what the base did');
    });
    side(f, 'two', ['two.txt', 'two landed\n']);
    taken(f, 'one');
    f.moveBase('m.txt', lines('first by the base', 'last by the base'));
    f.git('checkout', '-qb', 'ahead');
    merged(f, 'two');
    merged(f, 'main', edit && { 'm.txt': lines('first by the run', 'last by hand'), 'n.txt': lines('first by hand', 'last') });
    f.git('checkout', '-q', 'intent');
    merged(f, 'ahead');
    taken(f, 'two');
    const rest = process.env.PATH;
    oldGit(t);
    outside(f, edit ? ['m.txt', 'n.txt'] : []);
    process.env.PATH = rest;
    outside(f, edit ? ['m.txt', 'n.txt'] : []);
  }
});

test('an edit is outside where the run merged a branch that took several tips in: cut from the base, and at once with a tip of its own', (t) => {
  const f = landed(t);
  ahead(f, {}, 'main');
  merged(f, 'ahead', { 'two.txt': 'by hand\n' });
  outside(f, ['two.txt']);
  const g = landed(t);
  side(g, 'three', ['three.txt', 'three landed\n']);
  ahead(g, { 'two.txt': 'by hand\n' });
  taken(g, 'three');
  merged(g, ['three', 'ahead']);
  outside(g, ['two.txt']);
});

test('a branch that took the tips and then the run in is the run\'s own line once the run moves to it, with an older git too', (t) => {
  const f = landed(t);
  ahead(f);
  f.moveBase('m.txt', lines('first by the base', 'last'));
  merged(f, 'main~1^1');
  f.git('checkout', '-q', 'ahead');
  merged(f, 'intent');
  f.git('checkout', '-q', 'intent');
  f.git('merge', '-q', '--ff-only', 'ahead');
  outside(f, []);
  oldGit(t);
  outside(f, []);
});

test('an edit in the merge of a landing that took several tips in is the fold\'s where the landing changed the path, and outside elsewhere', (t) => {
  const f = landed(t, '  landings: ["direct/**"]\n');
  ahead(f);
  f.git('branch', '-q', '-m', 'ahead', 'direct/x');
  merged(f, 'direct/x', { 'two.txt': 'by hand\n', 'm.txt': HAND });
  outside(f, ['m.txt']);
});

test('an edit in a fold of origin\'s base is outside at a path that base put back, though a landing the local base holds changed it', (t) => {
  const landing = lines('first by the base', 'last');
  for (const [day, edit] of [['01', HAND], ['03', HAND], ['01', landing], ['03', landing]]) {
    const f = landed(t);
    origin(f);
    side(f, 'shared', ['m.txt', landing]);
    const cut = (name, from, file, body) => {
      const tree = path.join(path.dirname(f.root), name);
      f.git('worktree', 'add', '-q', '-b', name, tree, from);
      writeFile(path.join(tree, file), body);
      git(tree, 'add', '-A');
      git(tree, 'commit', '-qm', name);
      return tree;
    };
    // Of several tips git names the newest first.
    dated(`2040-01-${day}T00:00:00Z`, () => cut('back', 'shared', 'm.txt', lines('first', 'last')));
    dated('2040-01-02T00:00:00Z', () => cut('still', 'shared', 'still.txt', 'still\n'));
    taken(f, 'back', 'still');
    const theirs = cut('theirs', 'main~2', 'theirs.txt', 'theirs\n');
    for (const name of ['still', 'back']) git(theirs, 'merge', '-q', '--no-ff', '--no-edit', name);
    git(theirs, 'push', '-q', 'origin', 'theirs:main');
    f.git('fetch', '-q', 'origin');
    merged(f, 'origin/main', { 'm.txt': edit, 'still.txt': 'by hand\n' });
    outside(f, ['m.txt']);
  }
});
