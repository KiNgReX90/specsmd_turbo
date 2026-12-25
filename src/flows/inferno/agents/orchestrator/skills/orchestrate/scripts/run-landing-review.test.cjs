'use strict';

/**
 * The reviews of a run a landing rides in (`delivery.landings`, run-landing.cjs). An item's review stands
 * over a clean merge of one and leaves the commits it brought out of what the item owes, and the intent
 * review goes on binding the landing's files as the intent's own, since no base holds them yet.
 */

const assert = require('node:assert/strict');
const test = require('node:test');

const lib = require('./run-lib.cjs');
const { CONFIG, STATE, git, repo, reviewed, run, worktree, write } = require('./review-fixture.cjs');
const { CLEAN, QCLEAN, firstRound, host, shown } = require('./run-review-quality-fixture.cjs');
const { foldBound, foldLines, ownFiles } = require('./run-intent-fold.cjs');
const { onLanding } = require('./run-landing.cjs');
const { sideTree } = require('./run-side-tree.cjs');
const { committedFiles, mixedLine } = require('./run-review-commits.cjs');

const LANDINGS = CONFIG.replace('  base_branch: main\n', '  base_branch: main\n  landings: ["direct/**"]\n');
const OWNED = 'src/a2.test.ts';
const spread = (first, last) => `${first}\n\n\n\n\n\n\n\n${last}\n`;

function commit(root, files, message = 'a change') {
  for (const [rel, body] of Object.entries(files)) write(root, rel, body);
  git(root, ['add', '-A']);
  git(root, ['commit', '-qm', message]);
}

/** The landing direct/x, with one commit per `[files, message]`, cut in the primary checkout from `from`. */
function cut(root, from, ...commits) {
  git(root, ['checkout', '-q', '-b', 'direct/x', from]);
  for (const [files, message] of commits) commit(root, files, message);
  git(root, ['checkout', '-q', 'main']);
}

/** The same landing merged into the run in `tree`. */
function ride(root, tree, from, ...commits) {
  cut(root, from, ...commits);
  git(tree, ['merge', '-q', '--no-ff', '-m', 'the landing rides', 'direct/x']);
}

/** a-one built and reviewed clean over src/a.ts, on a host that names its landings. */
function listed(config = LANDINGS) {
  const fixture = repo({ config, editable: ['src/a.ts'], files: { 'src/a.ts': spread('one', 'two') } });
  const tree = worktree(fixture);
  commit(tree, { 'src/a.ts': spread('one', 'the item') });
  reviewed(run, fixture, tree, ['a-one'], ['src/a.ts']);
  return { fixture, tree };
}

/** A host whose key names its landings by `globs`. */
const naming = (globs) => listed(LANDINGS.replace('["direct/**"]', JSON.stringify(globs)));
const branchOf = (tree) => git(tree, ['rev-parse', '--abbrev-ref', 'HEAD']);

/** `files` committed on the branch `name` cut from the run, as an item's correction in merge-request mode is, and merged into the run. */
function through(tree, name, files) {
  const run = branchOf(tree);
  git(tree, ['checkout', '-q', '-b', name]);
  commit(tree, files, 'a-one again\n\nItem: a-one');
  git(tree, ['checkout', '-q', run]);
  git(tree, ['merge', '-q', '--no-ff', '-m', `Merge ${name}`, name]);
}

const steps = ({ fixture, tree }) => ['review', 'integrate'].map((step) => run(fixture, [step, '--item', 'a-one', '--tree', tree]));

test('an item review stands over a landing merged cleanly into a file it lists, and the item lands', () => {
  const h = listed();
  ride(h.fixture.root, h.tree, 'main', [{ 'src/a.ts': spread('the landing', 'two'), 'docs/y.md': 'the landing\n' }]);
  for (const result of steps(h)) assert.equal(result.code, 0, shown(result));
});

test('a landing whose merge was resolved by hand in a listed file owes the review, and so does one the key does not name', () => {
  const resolved = listed();
  cut(resolved.fixture.root, 'main', [{ 'src/a.ts': spread('one', 'the landing') }]);
  assert.throws(() => git(resolved.tree, ['merge', '-q', '--no-ff', 'direct/x']));
  commit(resolved.tree, { 'src/a.ts': spread('one', 'both') }, 'the landing rides, resolved');
  const unnamed = listed(LANDINGS.replace('direct/**', 'hotfix/**'));
  ride(unnamed.fixture.root, unnamed.tree, 'main', [{ 'src/a.ts': spread('the landing', 'two') }]);
  for (const h of [resolved, unnamed]) for (const result of steps(h)) assert.equal(result.code, 3, shown(result));
});

test('a landing on a file the item owns and its review does not list is no unread work of the item', () => {
  const h = host({ config: LANDINGS });
  assert.equal(firstRound(h, CLEAN, QCLEAN).code, 0);
  ride(h.fixture.root, h.tree, 'main', [{ [OWNED]: '// the landing\n' }], [{ [OWNED]: '// the landing again\n' }, 'a change\n\nItem: a-one']);
  for (const result of [h.review(), h.at(['integrate', '--item', 'a-one'])]) assert.equal(result.code, 0, shown(result));
});

test('a late commit of the item stays unread work when a landing was cut from the run after it', () => {
  const h = host({ config: LANDINGS });
  assert.equal(firstRound(h, CLEAN, QCLEAN).code, 0);
  commit(h.tree, { [OWNED]: '// the item, late\n' });
  ride(h.fixture.root, h.tree, git(h.tree, ['rev-parse', 'HEAD']), [{ 'docs/y.md': 'the landing\n' }]);
  const owed = h.review();
  assert.equal(owed.code, 3, shown(owed));
  assert.match(owed.out, /^review owed for a-one: src\/a2\.test\.ts changed since the last review, which does not list it$/m);
  assert.equal(h.at(['integrate', '--item', 'a-one']).code, 3);
});

test('a landing\'s commit claims no file for an item its trailer names, alone or beside another', () => {
  const { fixture, tree } = listed();
  const from = git(tree, ['merge-base', 'HEAD', 'main']);
  ride(fixture.root, tree, 'main', [{ 'src/b.ts': 'the landing\n' }, 'one\n\nItem: a-one'], [{ 'docs/b.md': 'the landing\n' }, 'two\n\nItem: a-one\nItem: a-two']);
  assert.deepEqual([committedFiles(tree, 'a-one', from), mixedLine(tree, 'a-one', from, ['src/a.ts'])], [[], []]);
  commit(tree, { 'src/b.ts': 'the item\n' }, 'three\n\nItem: a-one');
  assert.deepEqual(committedFiles(tree, 'a-one', from), ['src/b.ts']);
});

test('the intent review binds a landing\'s files as the intent\'s own, reads a range one rides in whole, and beside a fold of the base names its change', () => {
  const { fixture, tree } = listed(LANDINGS.replace('  model: model-review\n', '  model: model-review\n  outside: ["**"]\n'));
  const config = lib.readConfig(tree);
  const from = git(tree, ['rev-parse', 'HEAD']);
  const held = git(tree, ['rev-parse', '--short', 'main']);
  ride(fixture.root, tree, 'main', [{ 'docs/y.md': 'the landing\n' }]);
  assert.ok(ownFiles(tree, 'main').has('docs/y.md'));
  assert.equal(foldBound(tree, config, from, 'main'), null);
  commit(fixture.root, { 'docs/main.md': 'main moved\n' });
  git(tree, ['merge', '-q', '--no-edit', 'main']);
  assert.deepEqual(foldBound(tree, config, from, 'main').bound, ['docs/y.md']);
  const [start, tip] = [from, 'direct/x'].map((ref) => git(tree, ['rev-parse', '--short', ref]));
  assert.deepEqual(foldLines(tree, config, from, 'main'), [`  the landing folded in since ${start} changed docs/y.md, which the review binds: read the ` +
    `intent's own commits (git log -p --first-parent --no-merges ${start}..HEAD) and, of the landing, only its change to them ` +
    `(git diff ${held} ${tip} -- docs/y.md) and what calls them, not the rest of the base delta`]);
  commit(fixture.root, { 'src/a.ts': spread('main', 'two') });
  git(tree, ['merge', '-q', '--no-edit', 'main']);
  assert.match(foldLines(tree, config, from, 'main')[0], /^ {2}the base and the landing folded in since \S+ changed docs\/y\.md src\/a\.ts, .* and, of the base and the landing, only their change to them \(/);
});

test('an item branch is no landing whatever the key names, so a correction merged through one owes its review', () => {
  for (const globs of [['inferno-item/**'], ['a-*'], ['**']]) {
    const h = naming(globs);
    through(h.tree, 'inferno-item/alpha/a-one', { 'src/a.ts': 'nobody read this\n' });
    for (const result of steps(h)) assert.equal(result.code, 3, `${globs}: ${shown(result)}`);
  }
  const pushed = naming(['**']);
  through(pushed.tree, 'inferno-item/alpha/a-one', { 'src/a.ts': 'nobody read this\n' });
  git(pushed.tree, ['update-ref', 'refs/remotes/origin/inferno-item/alpha/a-one', 'inferno-item/alpha/a-one']);
  git(pushed.tree, ['branch', '-q', '-D', 'inferno-item/alpha/a-one']);
  for (const result of steps(pushed)) assert.equal(result.code, 3, `on origin alone: ${shown(result)}`);
});

test('a file an item changed outside its ownership goes to its reviewer when it came through the item branch', () => {
  const h = naming(['**']);
  git(h.tree, ['rm', '-q', '.specs-inferno/intents/alpha/reviews/a-one.yaml']);
  write(h.tree, '.specs-inferno/state.yaml', STATE);
  commit(h.tree, {}, 'no review yet');
  through(h.tree, 'inferno-item/alpha/a-one', { 'src/a.ts': 'the item\n', 'src/extra.ts': 'beyond it\n' });
  const [first] = steps(h);
  assert.equal(first.code, 3, shown(first));
  assert.match(first.out, /^ {2}range \S+ paths src\/a\.ts src\/extra\.ts$/m);
});

test('the run\'s own branch is no landing, as another clone pushed it, also asked from a tree beside the run', () => {
  const h = naming(['**']);
  const [run, origin] = [branchOf(h.tree), `refs/remotes/origin/${branchOf(h.tree)}`];
  git(h.tree, ['checkout', '-q', '--detach']);
  commit(h.tree, { 'src/a.ts': 'from another clone\n' }, 'a-one again\n\nItem: a-one');
  git(h.tree, ['update-ref', origin, 'HEAD']);
  git(h.tree, ['checkout', '-q', run]);
  commit(h.tree, { 'docs/x.md': 'here\n' });
  git(h.tree, ['merge', '-q', '--no-ff', '-m', 'pull', origin]);
  for (const result of steps(h)) assert.equal(result.code, 3, shown(result));
  const [merge, , tip] = git(h.tree, ['rev-list', '--parents', '-1', 'HEAD']).split(' ');
  const { dir } = sideTree(h.tree, 'lanes', undefined, []);
  assert.deepEqual([h.tree, dir].map((tree) => onLanding(tree, tip, merge)), [false, false]);
});

test('a glob for every branch still reads a branch the host ordered in as a landing', () => {
  const h = naming(['**']);
  ride(h.fixture.root, h.tree, 'main', [{ 'src/a.ts': spread('the landing', 'two') }]);
  for (const result of steps(h)) assert.equal(result.code, 0, shown(result));
});
