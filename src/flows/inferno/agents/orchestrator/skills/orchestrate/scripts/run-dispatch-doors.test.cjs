'use strict';

// The two doors of a dispatch. dispatch-log refuses to take a change no dispatch made into its
// baseline, where no record could ever claim it, and accept-dispatch refuses a list that leaves out
// an own path its window changed, or that names a path it does not own. Each refusal names the
// paths and the way on, and leaves everything as it was.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { fixture, printedCalls, spec } = require('./run-attribution-fixture.cjs');

const LOG = ['--tier', 'strong', '--agent', 'builder', '--tree'];
const log = (f, item) => f.call('dispatch-log', 'alpha', '--item', item, ...LOG, f.root);

/** Item `id` dispatched, each of `files` written with its bytes, and accepted with those paths. */
function round(f, id, files) {
  const dispatch = f.start('--item', id);
  for (const [file, body] of Object.entries(files)) f.write(file, body);
  f.accepted(dispatch, Object.keys(files));
  return dispatch;
}

/** Every file of the fixture's cache, a dispatch's record, log line and sequence among them. */
const cached = (f) => fs.readdirSync(f.cache, { recursive: true }).filter((name) => /dispatch/.test(name))
  .map((name) => path.join(f.cache, name)).filter((file) => fs.statSync(file).isFile() && !/(index|owner)\.json$/.test(file))
  .map((file) => [file, fs.readFileSync(file, 'utf8')]).sort();

/** The dispatch-log of `item` is refused at `files` and writes nothing. Returns what it says. */
function refused(f, item, files) {
  const before = cached(f);
  const result = log(f, item);
  assert.equal(result.code, 2, result.out);
  assert.match(result.out, new RegExp(`DISPATCH_PROOF\\] dispatch-log ${item}: ${files.join(', ').replaceAll('.', '\\.')} changed since the last dispatch`));
  assert.deepEqual(cached(f), before);
  return result.out;
}

/** a has landed; b owns the source of a move and its target, which does not exist yet. */
function landedA(t) {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs', 'old.cjs', 'new.cjs'] });
  f.git('rm', '-q', 'new.cjs');
  f.git('commit', '-qm', 'new.cjs is the target of a move');
  round(f, 'a', { 'a.cjs': 'a\n' });
  f.land('a.cjs');
  return f;
}

test('dispatch-log refuses a move made before it, names both paths, and the way it prints ends in a verified item', (t) => {
  const f = landedA(t);
  const landed = f.git('rev-parse', 'HEAD');
  f.git('mv', 'old.cjs', 'new.cjs');
  const out = refused(f, 'b', ['new.cjs', 'old.cjs']);
  assert.ok(out.includes(`put them back: delete new.cjs and git checkout ${landed} -- old.cjs. Then log the dispatch`), out);
  f.git('mv', 'new.cjs', 'old.cjs');
  const two = f.start('--item', 'b');
  f.git('mv', 'old.cjs', 'new.cjs');
  f.accepted(two, ['new.cjs', 'old.cjs']);
  f.land('new.cjs');
  assert.equal(f.verify('b').code, 0);
  round(f, 'a', { 'a.cjs': 'corrected late\n' });
  const late = f.verify('a');
  assert.deepEqual([late.code, late.data.outside, late.data.dispatches[0].between], [0, [], []], late.out);
});

test('a path another item owns is sent to a dispatch of that item, and one nobody owns to none', (t) => {
  const f = fixture(t, { a: ['a.cjs', 'shared.cjs'], b: ['b.cjs'] });
  round(f, 'a', { 'a.cjs': 'a\n' });
  f.write('shared.cjs', 'a temporary measurement\n');
  const out = refused(f, 'b', ['shared.cjs']);
  assert.match(out, /a owns shared\.cjs, so make that change in a dispatch of it: run /);
  assert.deepEqual(printedCalls(out), [`dispatch-log alpha --items a --no-builder --tree ${f.root}`]);
  assert.deepEqual(printedCalls(refused(f, 'a', ['shared.cjs'])), []);
  f.write('shared.cjs', 'module.exports = 1;\n');
  f.write('other.cjs', 'by hand\n');
  assert.deepEqual(printedCalls(refused(f, 'b', ['other.cjs'])), []);
});

test('a correction committed before its dispatch-log is refused, and a change of the ledger or one put back is not', (t) => {
  const f = fixture(t, { a: ['a.cjs'] });
  round(f, 'a', { 'a.cjs': 'a\n' });
  f.land('a.cjs');
  const accepted = f.git('rev-parse', 'HEAD');
  f.write('a.cjs', 'corrected before its dispatch-log\n');
  f.land('a.cjs');
  assert.ok(refused(f, 'a', ['a.cjs']).includes(`git checkout ${accepted} -- a.cjs`));
  f.write('a.cjs', 'a\n');
  f.write('.specs-inferno/intents/alpha/work-items/a.md', spec('a', ['a.cjs', 'later.cjs']));
  f.start('--item', 'a');
});

test('what a fold of the base brought in, a conflict resolved by hand included, is no refusal, and an edit its merge makes elsewhere is', (t) => {
  const f = fixture(t, { a: ['a.cjs', 'x.cjs'], b: ['b.cjs', 'y.cjs'] });
  round(f, 'a', { 'x.cjs': 'x by a\n' });
  f.land('x.cjs');
  f.moveBase('x.cjs', 'x by the base\n');
  assert.throws(() => f.git('merge', '-q', '--no-edit', 'main'));
  f.write('x.cjs', 'x by a and the base\n');
  f.git('add', 'x.cjs');
  f.git('commit', '-q', '--no-edit');
  round(f, 'b', { 'b.cjs': 'b\n' });
  f.land('b.cjs');
  const accepted = f.git('rev-parse', 'HEAD');
  f.moveBase('other.cjs', 'moved on the base\n');
  f.git('merge', '-q', '--no-commit', '--no-ff', 'main');
  f.write('y.cjs', 'written in the merge\n');
  f.git('add', 'y.cjs');
  f.git('commit', '-q', '--no-edit');
  assert.ok(refused(f, 'a', ['y.cjs']).includes(`git checkout ${accepted} -- y.cjs`));
});

test('a changed path refuses no dispatch-log while any dispatch is open, nor in a tree with no record or rebuilt since the last one', (t) => {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'], c: ['c.cjs'] });
  f.write('other.cjs', 'before the first dispatch\n');
  const one = f.start('--item', 'a');
  f.write('a.cjs', 'a\n');
  f.write('new.cjs', 'a new file of a\'s builder, outside its ownership\n');
  const two = f.start('--item', 'b');
  f.accepted(one, ['a.cjs']);
  f.accepted(two, []);
  f.write('other.cjs', 'by hand\n');
  refused(f, 'c', ['other.cjs']);
  f.git('add', '-A');
  f.git('commit', '-q', '--amend', '-m', 'the branch is built anew');
  f.start('--item', 'c');
});

/** The accept of `dispatch` with `paths` is refused and leaves the record open. Returns what it says. */
function notAccepted(f, dispatch, paths) {
  const before = cached(f).filter(([file]) => !file.endsWith('sequence'));
  const result = f.accept(dispatch, paths);
  assert.equal(result.code, 2, result.out);
  assert.ok(result.out.includes(`DISPATCH_PROOF] dispatch ${dispatch} is not accepted yet: `), result.out);
  assert.deepEqual(cached(f).filter(([file]) => !file.endsWith('sequence')), before);
  return result.out;
}

test('an accept that leaves out an own path its window changed, a granted one it deleted included, is refused, and the call it prints is taken', (t) => {
  const f = fixture(t, { a: ['a.cjs', 'std.md', 'src/'] });
  f.write('gone.patch', 'patch\n');
  f.write('src/one.cjs', 'one\n');
  f.git('add', '-A');
  f.git('commit', '-qm', 'files');
  const one = f.start('--item', 'a');
  assert.equal(f.call('grant', one, '--path', 'gone.patch', '--tree', f.root).code, 0);
  f.write('a.cjs', 'a\n');
  assert.equal(notAcceptedThenTaken(f, one, 'gone.patch', () => fs.rmSync(path.join(f.root, 'gone.patch'))).code, 0);
  for (const file of ['std.md', 'src/one.cjs']) {
    const next = f.start('--item', 'a');
    f.write('a.cjs', `a before ${file}\n`);
    assert.equal(notAcceptedThenTaken(f, next, file, () => f.write(file, 'changed\n')).code, 0);
  }
  const result = f.verify('a');
  assert.deepEqual([result.code, result.data.outside, result.data.unreported], [0, [], []], result.out);
});

/** `change` changes `file`, an accept without it is refused naming it, and the accept that refusal prints is run as printed. */
function notAcceptedThenTaken(f, dispatch, file, change) {
  change();
  const out = notAccepted(f, dispatch, ['a.cjs']);
  assert.ok(out.includes(`${file} changed in this dispatch's window and is its own, a deletion included: add it to --changed-paths; then run.cjs`), out);
  assert.deepEqual(printedCalls(out), [`accept-dispatch ${dispatch} --changed-paths '${JSON.stringify(['a.cjs', file].sort())}' --tree ${f.root}`]);
  return f.asPrinted(printedCalls(out)[0]);
}

test('when another dispatch ran in the same window the refusal names it and the second way on, and one that ended before it is not named', (t) => {
  const f = fixture(t, { a: ['a.cjs', 'a2.cjs'], b: ['b.cjs'], c: ['c.cjs'] });
  round(f, 'c', { 'c.cjs': 'c\n' });
  const one = f.start('--item', 'a');
  const two = f.start('--item', 'b');
  f.write('a.cjs', 'a\n');
  f.write('a2.cjs', 'written by the builder of b\n');
  const out = notAccepted(f, one, ['a.cjs']);
  assert.ok(out.includes(`dispatch ${two} for b ran in the same window: put it back instead when this builder did not write it; then `), out);
  assert.doesNotMatch(out, /for c/);
  f.write('b.cjs', 'b\n');
  f.accepted(two, ['b.cjs']);
  assert.ok(notAccepted(f, one, ['a.cjs']).includes(`dispatch ${two} for b ran in the same window`));
  f.write('a2.cjs', 'module.exports = 1;\n');
  f.accepted(one, ['a.cjs']);
});

test('a change of a path it does not own, one of the ledger, and an own path a fold in the window changed are left out as before', (t) => {
  const f = fixture(t, { a: ['a.cjs', 'x.cjs', '.specs-inferno/'], b: ['b.cjs'] });
  const one = f.start('--item', 'a');
  const two = f.start('--item', 'b');
  f.write('b.cjs', 'b\n');
  f.accepted(one, []);
  f.accepted(two, ['b.cjs']);
  f.land('b.cjs');
  const three = f.start('--item', 'a');
  f.moveBase('x.cjs', 'moved on the base\n');
  f.git('merge', '-q', '--no-edit', 'main');
  f.write('.specs-inferno/intents/alpha/work-items/a.md', spec('a', ['a.cjs', 'x.cjs']));
  f.write('a.cjs', 'a\n');
  f.accepted(three, ['a.cjs']);
  const result = f.verify('a');
  assert.deepEqual([result.code, result.data.outside, result.data.unreported], [0, [], []], result.out);
  const four = f.start('--item', 'a');
  f.write('x.cjs', 'changed by a\n');
  notAccepted(f, four, []);
});

test('an accept that reports a path outside the ownership is refused with its grant, and run as printed the item verifies', (t) => {
  const f = fixture(t, { a: ['a.cjs'] });
  const one = f.start('--item', 'a');
  const amended = '.specs-inferno/intents/alpha/work-items/a.md';
  f.write('a.cjs', 'a\n');
  f.write('new file.cjs', 'new\n');
  f.write('other.cjs', 'the count this item moved\n');
  f.write(amended, spec('a', ['a.cjs', 'new file.cjs']));
  const out = notAccepted(f, one, ['a.cjs', 'new file.cjs', 'other.cjs', amended]);
  assert.match(out, /new file\.cjs, other\.cjs lie outside this dispatch's ownership\. /);
  const calls = printedCalls(out);
  assert.deepEqual(calls, [
    `grant ${one} --path 'new file.cjs' --item a --tree ${f.root}`,
    `grant ${one} --path other.cjs --item a --tree ${f.root}`,
    `accept-dispatch ${one} --changed-paths '${JSON.stringify([amended, 'a.cjs', 'new file.cjs', 'other.cjs'])}' --tree ${f.root}`,
  ]);
  for (const call of calls) assert.equal(f.asPrinted(call).code, 0, call);
  const result = f.verify('a');
  assert.deepEqual([result.code, result.data.outside], [0, []], result.out);
});

test('a submodule outside the ownership is sent to the planner too, since a grant takes no directory', (t) => {
  const f = fixture(t, { a: ['a.cjs'] });
  const one = f.start('--item', 'a');
  f.git('init', '-q', 'sub');
  f.git('-C', 'sub', '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', 'commit', '-q', '--allow-empty', '-m', 'the module');
  f.git('add', 'sub');
  const out = notAccepted(f, one, ['sub']);
  assert.match(out, /sub lies outside this dispatch's ownership\. A grant takes no sub: the planner adds it to the item's ownership\.editable/);
  assert.deepEqual(printedCalls(out).map((call) => call.split(' ')[0]), ['dispatch-log', 'accept-dispatch']);
});

test('a path no grant takes is sent to the planner, and one refusal names both what is left out and what lies outside', (t) => {
  const f = fixture(t, { a: ['a.cjs', 'a2.cjs'] });
  const one = f.start('--item', 'a');
  f.write('a.cjs', 'a\n');
  f.write('a2.cjs', 'a2\n');
  f.write('pages/[id].cjs', 'page\n');
  const out = notAccepted(f, one, ['a.cjs', 'pages/[id].cjs']);
  assert.match(out, /a2\.cjs changed in this dispatch's window and is its own/);
  assert.match(out, /pages\/\[id\]\.cjs lies outside this dispatch's ownership\. A grant takes no pages\/\[id\]\.cjs: the planner adds it to the item's ownership\.editable/);
  const [again, accept, ...more] = printedCalls(out);
  assert.deepEqual(more, []);
  f.write('.specs-inferno/intents/alpha/work-items/a.md', spec('a', ['a.cjs', 'a2.cjs', 'pages/[id].cjs']));
  const logged = f.asPrinted(again.replace('<tier>', 'strong').replace('<agent>', 'builder'));
  assert.equal(logged.code, 0, logged.out);
  assert.equal(f.asPrinted(accept.replace('<dispatch_id>', logged.data.dispatch_id)).code, 0);
  const result = f.verify('a');
  assert.deepEqual([result.code, result.data.outside], [0, []], result.out);
});
