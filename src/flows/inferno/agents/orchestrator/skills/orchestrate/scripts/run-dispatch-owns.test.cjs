'use strict';

// dispatch-log --owns: an attempt signed with the files its builder edits, never with every file
// its items, their chain and their grants own. It holds those files alone against another
// builder, answers for no other, and hands the rest on to the next attempt. verify-item reads each
// claim of a lineage against the attempt that made it, so a narrowed correction voids nothing.

const assert = require('node:assert/strict');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');

const SHARING = { a: ['shared.cjs', 'a.cjs'], b: ['shared.cjs', 'b.cjs'] };
const log = (f, ...selector) => f.call('dispatch-log', 'alpha', ...selector, '--tier', 'strong', '--agent', 'builder', '--tree', f.root);

/** Item or chain `selector` dispatched, `files` written with `body`, and accepted. */
function round(f, selector, files, body) {
  const dispatch = f.start(...selector);
  for (const file of files) f.write(file, `${file}: ${body}\n`);
  f.accepted(dispatch, files);
  return dispatch;
}

function clean(f, ...selector) {
  const result = f.verify(...selector);
  assert.equal(result.code, 0, result.out);
  assert.deepEqual([result.data.outside, result.data.unreported], [[], []]);
}

function refused(result, pattern) {
  assert.equal(result.code, 2, result.out);
  assert.match(result.out, pattern);
}

test('a dispatch logged with --owns holds those files alone, so a builder of the shared one runs beside it and both items verify', (t) => {
  const f = fixture(t, SHARING);
  const told = f.human('dispatch-log', 'alpha', '--item', 'a', '--owns', 'a.cjs', '--tier', 'strong', '--agent', 'builder', '--tree', f.root);
  assert.equal(told.code, 0, told.out);
  assert.match(told.out, /^owns a\.cjs alone, and a grant adds a file$/m);
  const one = /^dispatch (\S+)$/m.exec(told.out)[1];
  const two = f.start('--item', 'b');
  f.write('a.cjs', 'a\n');
  f.write('shared.cjs', 'b\n');
  refused(f.call('grant', one, '--path', 'shared.cjs', '--tree', f.root), /owns it and is still open/);
  f.accepted(one, ['a.cjs']);
  f.accepted(two, ['shared.cjs']);
  clean(f, 'a');
  clean(f, 'b');
});

test('the refusal of an overlap names --owns as the third way, and one that leaves the path out passes', (t) => {
  const f = fixture(t, SHARING);
  f.start('--item', 'b');
  refused(log(f, '--item', 'a'), /owns shared\.cjs too[\s\S]*, or when the builder of a does not edit it, log this dispatch with --owns naming the files that builder edits/);
  refused(log(f, '--item', 'a', '--owns', 'a.cjs,shared.cjs'), /owns shared\.cjs too/);
  assert.equal(log(f, '--item', 'a', '--owns', 'a.cjs').code, 0);
});

test('a file a narrowed builder writes beyond --owns is outside, at its accept and in verify-item, until a grant takes it in', (t) => {
  const f = fixture(t, SHARING);
  const one = f.start('--item', 'a', '--owns', 'a.cjs');
  f.write('shared.cjs', 'a\n');
  refused(f.accept(one, ['shared.cjs']), /shared\.cjs lies outside this dispatch's ownership/);
  f.acceptedPast(one, ['shared.cjs']);
  const outside = f.verify('a');
  assert.equal(outside.code, 2, outside.out);
  assert.deepEqual(outside.data.outside, ['shared.cjs']);
  const g = fixture(t, SHARING);
  const other = g.start('--item', 'a', '--owns', 'a.cjs');
  g.write('shared.cjs', 'a\n');
  g.accepted(other, []);
  assert.deepEqual(g.verify('a').data.outside, ['shared.cjs'], 'no attempt of a owned it');
  assert.equal(log(g, '--item', 'b').code, 0);
});

test('--owns takes a path the items own and an entry of theirs word for word, and refuses any other by name before anything is written', (t) => {
  const f = fixture(t, { a: ['a.cjs', 'lib/', 'src/*.cjs'] });
  for (const [owns, named] of [['other.cjs', 'other.cjs'], ['a.cjs,src/**', 'src/**'], ['lib/*.cjs,x.cjs', 'lib/*.cjs, x.cjs']]) {
    const result = log(f, '--item', 'a', '--owns', owns);
    assert.equal(result.code, 2, result.out);
    assert.ok(result.out.includes(`DISPATCH_PROOF] --owns ${named}: this dispatch would not own `), result.out);
  }
  const empty = log(f, '--item', 'a', '--owns', ' , ');
  assert.equal(empty.code, 1, empty.out);
  assert.match(empty.out, /BAD_ARGS\] --owns names the files the builder edits/);
  refused(f.verify('a'), /no dispatch recorded for a/);
  const told = f.human('dispatch-log', 'alpha', '--item', 'a', '--owns', 'lib/x.cjs, src/*.cjs,lib/x.cjs', '--tier', 'strong', '--agent', 'builder', '--tree', f.root);
  assert.match(told.out, /^owns lib\/x\.cjs, src\/\*\.cjs alone, /m);
  const one = /^dispatch (\S+)$/m.exec(told.out)[1];
  f.write('lib/x.cjs', 'x\n');
  f.write('src/y.cjs', 'y\n');
  f.accepted(one, ['lib/x.cjs', 'src/y.cjs']);
  clean(f, 'a');
});

test('the attempt after a narrowed one owns every file and grant again, and the same dispatch id asks for the same --owns', (t) => {
  const f = fixture(t, { a: ['shared.cjs', 'a.cjs'], b: ['shared.cjs', 'b.cjs'], c: ['granted.cjs'] });
  const one = f.start('--item', 'a');
  for (const file of ['granted.cjs', 'kept.cjs']) assert.equal(f.call('grant', one, '--path', file, '--tree', f.root).code, 0);
  for (const file of ['shared.cjs', 'granted.cjs', 'kept.cjs']) f.write(file, 'by a\n');
  f.accepted(one, ['shared.cjs', 'granted.cjs', 'kept.cjs']);
  const two = f.start('--item', 'a', '--owns', 'a.cjs,kept.cjs', '--dispatch-id', 'narrow');
  assert.equal(f.call('grant', two, '--path', 'later.cjs', '--tree', f.root).code, 0);
  assert.equal(f.start('--item', 'a', '--owns', 'a.cjs,kept.cjs', '--dispatch-id', 'narrow'), 'narrow');
  for (const other of [[], ['--owns', 'a.cjs']]) refused(log(f, '--item', 'a', ...other, '--dispatch-id', 'narrow'), /ownership is immutable/);
  const beside = f.start('--item', 'c');
  f.accepted(beside, []);
  f.write('a.cjs', 'corrected\n');
  f.accepted(two, ['a.cjs']);
  clean(f, 'a');
  assert.deepEqual(f.verify('a').data.dispatches[0].granted, ['kept.cjs', 'later.cjs']);
  f.start('--item', 'a');
  refused(log(f, '--item', 'b'), /owns shared\.cjs too/);
  refused(log(f, '--item', 'c'), /owns granted\.cjs too/);
});

test('a narrowed correction of one item of a chain covers the chain and owns only what it names', (t) => {
  const f = fixture(t, { a: ['shared.cjs', 'a.cjs'], b: ['b.cjs'], c: ['b.cjs', 'c.cjs'] });
  round(f, ['--items', 'a,b'], ['a.cjs', 'b.cjs'], 'the chain');
  const fix = log(f, '--item', 'a', '--owns', 'a.cjs');
  assert.equal(fix.code, 0, fix.out);
  assert.deepEqual(fix.data.taken_in.map((entry) => entry.item), ['b']);
  const three = f.start('--item', 'c');
  f.write('a.cjs', 'corrected\n');
  f.accepted(fix.data.dispatch_id, ['a.cjs']);
  f.write('c.cjs', 'c\n');
  f.accepted(three, ['c.cjs']);
  clean(f, '--items', 'a,b');
  clean(f, 'c');
});

test('after a narrowed correction, what the first attempt changed stays the item\'s, for the item and for a sibling beside that attempt', (t) => {
  const f = fixture(t, { a: ['shared.cjs', 'a.cjs'], b: ['b.cjs'] });
  const two = f.start('--item', 'b');
  round(f, ['--item', 'a'], ['shared.cjs', 'a.cjs'], 'first');
  f.write('b.cjs', 'b\n');
  f.accepted(two, ['b.cjs']);
  round(f, ['--item', 'a', '--owns', 'a.cjs'], ['a.cjs'], 'corrected');
  clean(f, 'a');
  clean(f, 'b');
  const g = fixture(t, { a: ['shared.cjs', 'a.cjs'], b: ['b.cjs'] });
  const one = g.start('--item', 'a');
  g.write('shared.cjs', 'left out of the accept\n');
  g.write('a.cjs', 'first\n');
  g.acceptedPast(one, ['a.cjs']);
  round(g, ['--item', 'a', '--owns', 'a.cjs'], ['a.cjs'], 'corrected');
  const result = g.verify('a');
  assert.deepEqual([result.code, result.data.outside, result.data.unreported], [0, [], ['shared.cjs']], result.out);
});

test('a sibling that builds on a file the item held before is no overlap beside a correction that leaves the file out, and still one beside an attempt that holds it', (t) => {
  const f = fixture(t, SHARING);
  round(f, ['--item', 'a'], ['shared.cjs', 'a.cjs'], 'first');
  const fix = f.start('--item', 'a', '--owns', 'a.cjs');
  const two = f.start('--item', 'b');
  f.write('shared.cjs', 'shared.cjs: first\nand b\n');
  f.accepted(two, ['shared.cjs']);
  f.write('a.cjs', 'corrected\n');
  f.accepted(fix, ['a.cjs']);
  clean(f, 'a');
  clean(f, 'b');
  const g = fixture(t, SHARING);
  const one = g.start('--item', 'a');
  const beside = g.startOverlapping('b');
  g.write('shared.cjs', 'a and b\n');
  g.accepted(beside, ['shared.cjs']);
  g.acceptedPast(one, []);
  round(g, ['--item', 'a', '--owns', 'a.cjs'], ['a.cjs'], 'corrected');
  refused(g.verify('a'), new RegExp(`overlaps at shared\\.cjs with dispatch ${beside}`));
});

test('a narrowed attempt overlaps at a file it claimed all the same, and a sibling after the last attempt overlaps as after any other', (t) => {
  const f = fixture(t, SHARING);
  const one = f.start('--item', 'a', '--owns', 'a.cjs');
  const two = f.start('--item', 'b');
  f.write('shared.cjs', 'a and b\n');
  f.accepted(two, ['shared.cjs']);
  f.acceptedPast(one, ['shared.cjs']);
  refused(f.verify('a'), new RegExp(`overlaps at shared\\.cjs with dispatch ${two}`));
  const g = fixture(t, SHARING);
  round(g, ['--item', 'a'], ['a.cjs'], 'first');
  round(g, ['--item', 'a', '--owns', 'a.cjs'], ['a.cjs'], 'corrected');
  const after = round(g, ['--item', 'b'], ['shared.cjs'], 'by b');
  refused(g.verify('a'), new RegExp(`overlaps at shared\\.cjs with dispatch ${after}`));
});

test('a grant a narrowed correction left out still makes the owner of the path a sibling whose commit explains the bytes', (t) => {
  const f = fixture(t, { a: ['a.cjs', 'x.cjs'], b: ['b.cjs'] });
  round(f, ['--item', 'a'], ['a.cjs', 'x.cjs'], 'first');
  f.land('a.cjs', 'x.cjs');
  const two = f.start('--item', 'b');
  assert.equal(f.call('grant', two, '--path', 'x.cjs', '--tree', f.root).code, 0);
  f.write('x.cjs', 'x.cjs: first\nand b\n');
  f.accepted(two, ['x.cjs']);
  f.git('add', 'x.cjs');
  f.git('commit', '-qm', 'b lands\n\nItem: b');
  round(f, ['--item', 'b', '--owns', 'b.cjs'], ['b.cjs'], 'corrected');
  clean(f, 'a');
  clean(f, 'b');
});
