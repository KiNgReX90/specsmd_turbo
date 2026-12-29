'use strict';

/**
 * A landing that rides in a run: a branch the host orders into the run before the base holds it, named
 * by `delivery.landings`. verify-item, dispatch-log and accept-dispatch read its merge as they read a
 * fold of the base. What the run made itself, and a merge of any branch the key does not name, stay the
 * run's own. The review and the case check of such a run are in run-landing-review.test.cjs and
 * run-landing-cases.test.cjs.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const lib = require('./run-lib.cjs');
const { landings } = require('./run-config-gates.cjs');
const { fixture } = require('./run-attribution-fixture.cjs');
const { fold, onBase, reword, side } = require('./run-fold-fixture.cjs');
const { foldRanges } = require('./run-fold.cjs');
const { heldBefore, landedCommits, onLanding } = require('./run-landing.cjs');
const { ITEMS, SHARED, build, commit } = require('./run-sibling-fixture.cjs');

const KEY = 'delivery:\n  base_branch: main\n  landings: ["direct/**"]\n';
const spread = (first, last) => `${first}\n\n\n\n\n\n\n\n${last}\n`;

/** An intent whose base and branch hold `files` and a config with `key`, by default one that names the landings. */
function opened(t, items, files = {}, key = KEY) {
  const f = fixture(t, items);
  for (const [file, body] of Object.entries({ ...files, '.specs-inferno/config.yaml': key })) f.moveBase(file, body);
  fold(f);
  return f;
}

/** Item a landed with the end of `a.cjs`, beside item b, which owns `b.cjs`. */
function built(t, key = KEY) {
  const f = opened(t, { a: ['a.cjs'], b: ['b.cjs'] }, { 'a.cjs': spread('one', 'two'), 'b.cjs': spread('one', 'two') }, key);
  const dispatch = f.start('--item', 'a');
  f.write('a.cjs', spread('one', 'the item'));
  f.accepted(dispatch, ['a.cjs']);
  f.land('a.cjs');
  return f;
}

/** A landing cut from main, on origin alone as a session that fetched it holds it, merged into the run. Returns its tip. */
function ride(f, name, ...files) {
  const tip = side(f, name, ...files).at(-1);
  f.git('worktree', 'remove', '--force', path.join(path.dirname(f.root), name));
  f.git('update-ref', `refs/remotes/origin/${name}`, tip);
  f.git('branch', '-q', '-D', name);
  f.git('merge', '-q', '--no-ff', '-m', 'the landing rides', tip);
  return tip;
}

function outside(f, expected, ...args) {
  const result = f.verify('a', ...args);
  assert.equal(result.code, expected.length > 0 ? 2 : 0, result.out);
  assert.deepEqual(result.data.outside, expected);
}

test('a file no item owns that a landing changed is not outside the item', (t) => {
  const f = built(t);
  ride(f, 'direct/x', ['y.cjs', 'the landing\n']);
  outside(f, []);
});

test('a landing that cleanly changes a file the item owns leaves its accepted bytes standing', (t) => {
  const f = built(t);
  ride(f, 'direct/x', ['a.cjs', spread('the landing', 'two')]);
  outside(f, []);
  outside(f, [], '--base', 'direct/x');
});

test('a landing stays a fold once a newer base was folded on top of it, and both are read in one call', (t) => {
  const f = built(t);
  ride(f, 'direct/x', ['y.cjs', 'the landing\n'], ['a.cjs', spread('the landing', 'two')]);
  f.moveBase('m.cjs', 'main moved\n');
  fold(f);
  outside(f, []);
});

test('without the key, or on a branch it does not name, the landing\'s files stay outside', (t) => {
  for (const key of ['delivery:\n  base_branch: main\n  mode: auto-close\n', KEY.replace('direct/**', 'hotfix/**')]) {
    const f = built(t, key);
    ride(f, 'direct/x', ['y.cjs', 'the landing\n']);
    outside(f, ['y.cjs']);
  }
});

test('every step reads the key from the project\'s config, also one given another --config', (t) => {
  const f = built(t);
  ride(f, 'direct/x', ['y.cjs', 'the landing\n']);
  f.write('.specs-inferno/run.yaml', 'delivery:\n  base_branch: main\n');
  outside(f, [], '--config', '.specs-inferno/run.yaml');
  // That file is judged for this key alone, as no step given another config is held to the rest of it.
  f.write('.specs-inferno/config.yaml', `host: other\n${KEY}`);
  outside(f, [], '--config', '.specs-inferno/run.yaml');
  f.write('.specs-inferno/config.yaml', KEY.replace('["direct/**"]', 'direct'));
  const refused = f.verify('a', '--config', '.specs-inferno/run.yaml');
  assert.match(refused.out, /ERROR \[BAD_CONFIG\] delivery\.landings in /);
});

test('a branch cut from the run after a merge, or that took the run in since, vouches for nothing that merge brought', (t) => {
  const f = built(t);
  side(f, 'side', ['z.cjs', 'no landing\n']);
  fold(f, 'side');
  f.git('branch', '-q', 'direct/later');
  outside(f, ['z.cjs']);
  f.git('checkout', '-q', '-b', 'direct/back', f.git('rev-parse', 'side'));
  f.git('merge', '-q', '--no-ff', '--no-edit', 'intent');
  f.git('checkout', '-q', 'intent');
  outside(f, ['z.cjs']);
});

test('a landing that merged another branch vouches for its own commits alone, and never for that branch merged into the run', (t) => {
  const f = built(t);
  side(f, 'side', ['z.cjs', 'no landing\n']);
  f.git('checkout', '-q', '-b', 'direct/x', 'main');
  f.write('w.cjs', 'the landing\n');
  f.land('w.cjs');
  f.git('merge', '-q', '--no-ff', '--no-edit', 'side');
  f.git('checkout', '-q', 'intent');
  fold(f, 'side');
  outside(f, ['z.cjs']);
});

test('an edit made by hand in the merge of a landing is the run\'s own: a path the landing left alone, and a resolution in accepted bytes', (t) => {
  const f = built(t);
  side(f, 'direct/x', ['y.cjs', 'the landing\n']);
  f.git('merge', '-q', '--no-ff', '--no-commit', 'direct/x');
  f.write('other.cjs', 'slipped in\n');
  f.git('add', 'other.cjs');
  f.git('commit', '-qm', 'the landing rides');
  outside(f, ['other.cjs']);

  const g = built(t);
  side(g, 'direct/x', ['a.cjs', spread('one', 'the landing')]);
  assert.throws(() => g.git('merge', '-q', '--no-ff', '--no-edit', 'direct/x'));
  g.write('a.cjs', spread('one', 'both'));
  g.git('add', 'a.cjs');
  g.git('commit', '-qm', 'the landing rides, resolved');
  const refused = g.verify('a');
  assert.equal(refused.code, 2, refused.out);
  assert.match(refused.out, /accepted dispatch bytes changed at a\.cjs/);
});

test('a landing cut from the run holds none of the run\'s own work, and a second merge of it adds only what is new', (t) => {
  const f = built(t);
  const from = f.git('rev-parse', 'HEAD');
  f.write('o.cjs', 'nobody claims this\n');
  f.land('o.cjs');
  const ranges = [];
  for (const file of ['p.cjs', 'q.cjs']) {
    f.git('checkout', '-q', ...(ranges.length === 0 ? ['-b', 'direct/x'] : ['direct/x']));
    const held = f.git('rev-parse', 'HEAD');
    f.write(file, 'the landing\n');
    f.land(file);
    const tip = f.git('rev-parse', 'HEAD');
    f.git('checkout', '-q', 'intent');
    f.git('merge', '-q', '--no-ff', '-m', 'the landing rides', 'direct/x');
    ranges.push({ held, tip, landing: f.git('rev-parse', 'HEAD') });
  }
  assert.deepEqual(foldRanges(f.root, from, 'main'), ranges);
  outside(f, ['o.cjs']);
});

test('a landing cut from the run that took main in, as the run did too, holds its own change alone', (t) => {
  const f = built(t);
  const from = f.git('rev-parse', 'HEAD');
  f.write('o.cjs', 'the run\n');
  f.land('o.cjs');
  f.moveBase('m.cjs', 'main moved\n');
  f.git('checkout', '-q', '-b', 'direct/x');
  f.write('p.cjs', 'the landing\n');
  f.land('p.cjs');
  fold(f);
  f.git('checkout', '-q', 'intent');
  fold(f);
  f.git('merge', '-q', '--no-ff', '-m', 'the landing rides', 'direct/x');
  const [base, landing, ...more] = foldRanges(f.root, from, 'main');
  assert.deepEqual([base.tip, landing.tip, more], [f.git('rev-parse', 'main'), f.git('rev-parse', 'direct/x'), []]);
  assert.equal(f.git('diff', '--name-only', landing.held, landing.tip), 'p.cjs');
});

test('a landing cut from the run that took several tips of main in holds its own change alone', (t) => {
  const f = built(t);
  const from = f.git('rev-parse', 'HEAD');
  for (const name of ['one', 'two']) side(f, name, [`${name}.cjs`, `${name} landed\n`]);
  f.git('checkout', '-q', '-b', 'direct/x');
  f.write('p.cjs', 'the landing\n');
  f.land('p.cjs');
  for (const name of ['one', 'two']) {
    fold(f, name);
    onBase(f, 'merge', '-q', '--no-edit', name);
  }
  f.git('checkout', '-q', 'intent');
  f.write('o.cjs', 'the run\n');
  f.land('o.cjs');
  f.git('merge', '-q', '--no-ff', '-m', 'the landing rides', 'direct/x');
  const { held, tip } = foldRanges(f.root, from, 'main').find(({ landing }) => landing);
  assert.equal(f.git('diff', '--name-only', held, tip), 'p.cjs');
  outside(f, ['o.cjs']);
});

test('what a landing holds of the base is the base\'s: a main newer than the run held, and one rewritten since the run folded it', (t) => {
  const f = built(t);
  const from = f.git('rev-parse', 'HEAD');
  const old = f.git('rev-parse', 'main');
  f.moveBase('m.cjs', 'main moved\n');
  const main = f.git('rev-parse', 'main');
  const tip = ride(f, 'direct/x', ['p.cjs', 'the landing\n']);
  const rides = [{ held: old, tip: main }, { held: main, tip, landing: f.git('rev-parse', 'HEAD') }];
  assert.deepEqual(foldRanges(f.root, from, 'main'), rides);
  f.moveBase('n.cjs', 'main moved again\n');
  const last = f.git('rev-parse', 'main');
  f.git('branch', '-q', 'direct/later', 'main');
  fold(f);
  reword(f);
  assert.deepEqual(foldRanges(f.root, from, 'main'), [rides[0], { held: main, tip: last, merge: f.git('rev-parse', 'HEAD') }, rides[1]]);
});

test('a landing that shares three last commits with the run cannot be told apart, and stays the run\'s own', (t) => {
  const f = fixture(t, { a: ['a.cjs'] });
  const make = (...parents) => f.git('commit-tree', 'HEAD^{tree}', ...parents.flatMap((parent) => ['-p', parent]), '-m', `on ${parents.length}`);
  const shared = ['one', 'two', 'three'].map((name) => f.git('commit-tree', 'HEAD^{tree}', '-p', 'HEAD', '-m', name));
  assert.equal(heldBefore(f.root, make(...shared), [make(...shared, 'HEAD')]), null);
  const [one, two] = shared;
  assert.equal(heldBefore(f.root, make(one, two), [make(one, two, 'HEAD')]), f.git('rev-parse', 'HEAD^{tree}'));
});

test('without the key no merge asks git who made it, with a config or none', (t) => {
  const f = fixture(t, { a: ['a.cjs'] });
  const calls = [];
  for (const name of ['git', 'gitLines']) t.mock.method(lib, name, (cwd, args) => { calls.push(args); return []; });
  const ask = () => assert.deepEqual([onLanding(f.root, 'HEAD', 'HEAD'), landedCommits(f.root, 'HEAD~1').size, calls], [false, 0, []]);
  ask();
  fs.rmSync(path.join(f.root, '.specs-inferno/config.yaml'));
  ask();
});

test('a landing merged between two dispatches, or while one is open, is the change of neither', (t) => {
  const f = built(t);
  ride(f, 'direct/x', ['y.cjs', 'the landing\n'], ['b.cjs', spread('the landing', 'two')]);
  const dispatch = f.start('--item', 'b');
  ride(f, 'direct/y', ['b2.cjs', 'the landing\n'], ['b.cjs', spread('one', 'the second landing')]);
  const accepted = f.accept(dispatch, []);
  assert.equal(accepted.code, 0, accepted.out);
  const result = f.verify('b');
  assert.equal(result.code, 0, result.out);
  assert.deepEqual([result.data.outside, result.data.unreported, result.data.dispatches[0].changed], [[], [], []]);
  outside(f, []);
});

test('a sibling\'s commit beside a landing in the shared file is explained whole', (t) => {
  const guide = (top, middle, bottom) => `top ${top}\n\n\n\n\nmiddle ${middle}\n\n\n\n\nbottom ${bottom}\n`;
  const f = opened(t, ITEMS, { [SHARED]: guide(0, 0, 0) });
  build(f, 'a', { [SHARED]: guide(0, 1, 0), 'a.cjs': 'a\n' });
  const from = commit(f, [SHARED, 'a.cjs'], 'Item: a');
  build(f, 'b', { [SHARED]: guide(0, 1, 2), 'b.cjs': 'b\n' });
  const sibling = commit(f, [SHARED, 'b.cjs'], 'Item: b');
  ride(f, 'direct/x', [SHARED, guide(3, 0, 0)]);
  const result = f.verify('a');
  assert.equal(result.code, 0, result.out);
  assert.deepEqual(result.data.dispatches[0].siblings, [{ file: SHARED, items: ['b'], commit: sibling, from }]);
});

test('a test a landing switched off in a file the item changed too is the landing\'s, and one the item switches off is the item\'s', (t) => {
  const TESTS = 'balance.test.cjs';
  const tests = (first, last, more = '') => `test${first}('the balance', () => {});\n\n\n\n\n\n\n\ntest${last}('the spend', () => {});\n${more}`;
  const ADDED = 'test(\'the refund\', () => {});\n';
  const f = opened(t, { a: [TESTS] }, { [TESTS]: tests('', '') });
  const dispatch = f.start('--item', 'a');
  f.write(TESTS, tests('', '', ADDED));
  f.accepted(dispatch, [TESTS]);
  f.land(TESTS);
  ride(f, 'direct/x', [TESTS, tests('.skip', '')]);
  outside(f, []);
  const fix = f.start('--item', 'a');
  f.write(TESTS, tests('.skip', '.skip', ADDED));
  f.accepted(fix, [TESTS]);
  const result = f.verify('a');
  assert.equal(result.code, 2, result.out);
  assert.deepEqual(result.data.tests_changed.switched_off, [{ file: TESTS, line: 9, text: 'test.skip(\'the spend\', () => {});' }]);
});

test('a landing cut from the run makes no guarded test of the run\'s own a test of the base, and one it brought is', (t) => {
  const TESTS = 'balance.test.cjs';
  const guarded = (title) => `test('${title}', { skip: noTill }, () => {});\n`;
  const f = opened(t, { a: [TESTS] });
  const dispatch = f.start('--item', 'a');
  f.write(TESTS, guarded('the balance'));
  f.accepted(dispatch, [TESTS]);
  f.land(TESTS);
  const shown = () => {
    const result = f.verify('a');
    assert.equal(result.code, 0, result.out);
    assert.deepEqual(result.data.tests_changed.switched_off, []);
    assert.deepEqual(result.data.tests_changed.guarded.map(({ line }) => line), [1]);
  };
  shown();
  // The run's test stands at both ends of each: in a file the first leaves alone, and that the second adds a test to.
  const spend = 'test(\'the spend\', () => {});\n';
  for (const [file, body] of [['o.cjs', 'the landing\n'], [TESTS, `${guarded('the balance')}\n\n\n${spend}`]]) {
    f.git('checkout', '-q', ...(file === TESTS ? ['direct/x'] : ['-b', 'direct/x']));
    f.write(file, body);
    f.land(file);
    f.git('checkout', '-q', 'intent');
    f.git('merge', '-q', '--no-ff', '-m', 'the landing rides', 'direct/x');
    shown();
  }
  // That test runs as the landing brought it, so a guard on it is the item's mute.
  const fix = f.start('--item', 'a');
  f.write(TESTS, `${guarded('the balance')}\n\n\n${guarded('the spend')}`);
  f.accepted(fix, [TESTS]);
  const muted = f.verify('a');
  assert.equal(muted.code, 2, muted.out);
  assert.deepEqual(muted.data.tests_changed.switched_off.map(({ line }) => line), [5]);
});

test('a guard the item puts on a test of the run\'s own that a landing let run is a switch-off', (t) => {
  const TESTS = 'balance.test.cjs';
  const [runs, guarded] = ['', '{ skip: noTill }, '].map((options) => `test('the balance', ${options}() => {});\n`);
  // A test the host's own helper makes, by its title alone.
  const made = 'testTill(\'the spend\');\n';
  // What the run had, what the landing cut from it left, and the line on which the item's guard then mutes a test, or none.
  for (const [had, left, now, lines] of [
    [guarded, runs, guarded, [1]],
    [runs.replace('test(', 'test.skip('), runs, guarded, [1]],
    [guarded, guarded.replace('noTill', 'noDesk'), guarded, [1]],
    [guarded, `${guarded}\n${runs}`, `${guarded}\n${guarded}`, [1, 3]],
    [runs, `${runs}${made}`, `${runs}describe('till', { skip: noTill }, () => {\n  ${made}});\n`, [2]],
    [guarded, `// Asks a till.\n${guarded}`, `// Asks a till.\n${guarded.replace('() => {}', '() => { pay(); }')}`, []],
  ]) {
    const f = opened(t, { a: [TESTS] });
    build(f, 'a', { [TESTS]: had });
    f.land(TESTS);
    f.git('checkout', '-q', '-b', 'direct/x');
    f.write(TESTS, left);
    f.write('o.cjs', 'the landing\n');
    f.land(TESTS, 'o.cjs');
    f.git('checkout', '-q', 'intent');
    f.git('merge', '-q', '--no-ff', '-m', 'the landing rides', 'direct/x');
    build(f, 'a', { [TESTS]: now });
    const { data, out } = f.verify('a');
    assert.deepEqual(data.tests_changed.switched_off.map(({ line }) => line), lines, `${left}${out}`);
  }
});

test('delivery.landings must be a list of branch globs, and names none when it is unset', (t) => {
  const f = fixture(t, { a: ['a.cjs'] });
  assert.deepEqual(landings(lib.readConfig(f.root)), []);
  for (const value of ['direct', '[]', '[""]']) {
    f.write('.specs-inferno/config.yaml', KEY.replace('["direct/**"]', value));
    const result = f.verify('a');
    assert.notEqual(result.code, 0, value);
    assert.match(result.out, /ERROR \[BAD_CONFIG\] delivery\.landings in \S+ must be a list of branch globs, each one not empty: "landings: \[\\*"landing\/\*\*\\*"\]" under delivery:/);
  }
  f.write('.specs-inferno/config.yaml', KEY);
  assert.deepEqual(landings(lib.readConfig(f.root)), ['direct/**']);
});

test('the landings line the config example documents reads as the key this runner takes', (t) => {
  const example = fs.readFileSync(path.join(__dirname, '../../../config.example.yaml'), 'utf8');
  const block = example.slice(example.indexOf('\n# delivery:') + 1).split('\n\n')[0];
  const line = block.split('\n').find((row) => row.startsWith('#   landings:')).replace(/^# /, '').replace(/\s+# .*$/, '');
  const f = fixture(t, { a: ['a.cjs'] });
  f.write('.specs-inferno/config.yaml', `delivery:\n${line}\n`);
  assert.deepEqual(landings(lib.readConfig(f.root)), ['landing/**']);
});
