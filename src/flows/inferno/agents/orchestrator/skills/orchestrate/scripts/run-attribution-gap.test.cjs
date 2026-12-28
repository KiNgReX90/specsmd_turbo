'use strict';

// A change no dispatch made, between two dispatches, as verify-item reads it from records written
// past dispatch-log's door. Between two of an item's own attempts it is no work of that item, and
// verify-item names it and fails nothing. A change a peer's run writes back is no change. One that
// sits in the item's first baseline stays outside, with the calls that clear it.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { fixture, printedCalls } = require('./run-attribution-fixture.cjs');

/** Item `id` dispatched past the door, each of `files` written with its bytes, and accepted with `report`. */
function round(f, id, files, report = Object.keys(files)) {
  const dispatch = f.startOverlapping(id);
  for (const [file, body] of Object.entries(files)) f.write(file, body);
  f.accepted(dispatch, report);
  return dispatch;
}

/** `item` dispatched for one more change of its own file, landed, and verified. */
function lateCorrection(f, item) {
  round(f, item, { [`${item}.cjs`]: 'corrected late\n' });
  f.land(`${item}.cjs`);
  return f.verify(item);
}

function passes(result, between = []) {
  assert.equal(result.code, 0, result.out);
  assert.deepEqual([result.data.outside, result.data.unreported, result.data.dispatches[0].between], [[], [], between]);
}

function outside(result, files) {
  assert.equal(result.code, 2, result.out);
  assert.deepEqual(result.data && result.data.outside, files, result.out);
}

/** Every call `calls` lists, run as printed in turn, each `<dispatch_id>` the one the last dispatch-log printed. */
function runCalls(f, calls) {
  let id = null;
  let last = null;
  for (const call of calls) {
    last = f.asPrinted(call.replace('<dispatch_id>', id));
    assert.equal(last.code, 0, `${call}: ${last.out}`);
    if (call.startsWith('dispatch-log')) id = last.data.dispatch_id;
  }
  return last;
}

test('a file moved between two dispatches is not held against a late correction of an older item, which names both paths', (t) => {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs', 'old.cjs', 'new.cjs'] });
  f.git('rm', '-q', 'new.cjs');
  f.git('commit', '-qm', 'new.cjs is the target of a move');
  round(f, 'a', { 'a.cjs': 'a\n' });
  f.land('a.cjs');
  f.git('mv', 'old.cjs', 'new.cjs');
  round(f, 'b', { 'b.cjs': 'b\n' });
  f.land('b.cjs', 'new.cjs');
  passes(lateCorrection(f, 'a'), ['new.cjs', 'old.cjs']);
  assert.match(f.human('verify-item', 'a', '--tree', f.root).out, /^changed between dispatches of a, no dispatch claims: new\.cjs, old\.cjs$/m);
});

test('the same move made after the dispatch-log and reported by it leaves nothing to name', (t) => {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs', 'old.cjs'] });
  round(f, 'a', { 'a.cjs': 'a\n' });
  const two = f.start('--item', 'b');
  f.git('rm', '-q', 'old.cjs');
  f.accepted(two, ['old.cjs']);
  passes(lateCorrection(f, 'a'));
  assert.doesNotMatch(f.human('verify-item', 'a', '--tree', f.root).out, /changed between dispatches/);
});

test('an edit a fold\'s merge commit makes to a path the base left alone is named for an older item, and its owner carries it', (t) => {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs', 'y.cjs'] });
  round(f, 'a', { 'a.cjs': 'a\n' });
  f.land('a.cjs');
  f.moveBase('other.cjs', 'moved on the base\n');
  f.git('merge', '-q', '--no-commit', '--no-ff', 'main');
  f.write('y.cjs', 'written in the merge\n');
  f.git('add', 'y.cjs');
  f.git('commit', '-q', '--no-edit');
  round(f, 'b', { 'y.cjs': 'written in the merge, then by b\n' });
  round(f, 'b', {}, ['y.cjs']);
  passes(lateCorrection(f, 'a'), ['y.cjs']);
  passes(f.verify('b'));
});

test('a correction committed before its dispatch-log and carried by it is named for an older item, not held against it', (t) => {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
  round(f, 'a', { 'a.cjs': 'a\n' });
  round(f, 'b', { 'b.cjs': 'b\n' });
  f.land('a.cjs', 'b.cjs');
  f.write('b.cjs', 'corrected before its dispatch-log\n');
  f.land('b.cjs');
  round(f, 'b', {}, ['b.cjs']);
  passes(lateCorrection(f, 'a'), ['b.cjs']);
  passes(f.verify('b'));
});

test('a hand put-back that the owner\'s next dispatch writes back again is no change of an item that began before it', (t) => {
  const f = fixture(t, { a: ['a.cjs'], w: ['w.cjs'], b: ['b.cjs'] });
  round(f, 'a', { 'a.cjs': 'a\n' });
  round(f, 'w', { 'w.cjs': 'w\n' });
  f.write('w.cjs', 'edited by hand\n');
  round(f, 'w', {}, ['w.cjs']);
  const three = f.startOverlapping('b');
  f.write('b.cjs', 'b\n');
  f.write('w.cjs', 'w\n');
  round(f, 'w', { 'w.cjs': 'edited by hand\n' });
  f.accepted(three, ['b.cjs']);
  passes(f.verify('b'));
  passes(lateCorrection(f, 'a'));
});

test('what an item\'s attempt does to a path somebody edited between its attempts is read as before', (t) => {
  for (const [body, held] of [['module.exports = 1;\n', []], ['edited by hand, then by the builder of a\n', ['x.cjs']]]) {
    const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs', 'x.cjs'] });
    round(f, 'a', { 'a.cjs': 'a\n' });
    f.write('x.cjs', 'edited by hand\n');
    round(f, 'a', { 'a.cjs': 'corrected\n', 'x.cjs': body }, ['a.cjs']);
    const result = f.verify('a');
    if (held.length > 0) outside(result, held);
    else passes(result);
  }
});

/** p's first baseline holds a hand edit of shared.cjs, put back while p runs; then s, which owns the path, changes it and lands. */
function editInBaseline(t) {
  const f = fixture(t, { z: ['z.cjs'], p: ['p.cjs'], s: ['s.cjs', 'shared.cjs'] });
  round(f, 'z', { 'z.cjs': 'z\n' });
  f.write('shared.cjs', 'a temporary measurement\n');
  const one = f.startOverlapping('p');
  f.write('shared.cjs', 'module.exports = 1;\n');
  round(f, 's', { 'shared.cjs': 'changed by s\n' });
  f.write('p.cjs', 'p\n');
  f.accepted(one, ['p.cjs']);
  const told = f.human('verify-item', 'p', '--tree', f.root);
  assert.equal(told.code, 2, told.out);
  const [line, ...more] = told.out.split('\n').filter((entry) => entry.startsWith('outside shared.cjs: '));
  assert.deepEqual(more, []);
  return { f, line };
}

test('a hand edit that sits in the item\'s first baseline is outside, and the chain with the path\'s owner that verify-item prints clears it', (t) => {
  const { f, line } = editInBaseline(t);
  outside(f.verify('p'), ['shared.cjs']);
  assert.match(line, /changed while p ran and no dispatch claims the change[\s\S]*s owns it/);
  const calls = printedCalls(line);
  assert.deepEqual(calls, [
    `dispatch-log alpha --items p,s --no-builder --tree ${f.root}`,
    `accept-dispatch <dispatch_id> --changed-paths '["shared.cjs"]' --tree ${f.root}`,
    `verify-item p --detach --tree ${f.root}`,
    `verify-item p --wait --tree ${f.root}`,
  ]);
  passes(runCalls(f, calls));
});

test('once the owner landed its change under its trailer, verify-item prints the grant that clears the same edit without a chain', (t) => {
  const { f } = editInBaseline(t);
  f.git('add', '-A');
  f.git('commit', '-qm', 's lands\n\nItem: s');
  const line = f.human('verify-item', 'p', '--tree', f.root).out.split('\n').find((entry) => entry.startsWith('outside shared.cjs: '));
  const calls = printedCalls(line);
  assert.deepEqual(calls.slice(4), [
    `dispatch-log alpha --items p --no-builder --tree ${f.root}`,
    `grant <dispatch_id> --path shared.cjs --item p --tree ${f.root}`,
    `accept-dispatch <dispatch_id> --changed-paths '["shared.cjs"]' --tree ${f.root}`,
    `verify-item p --detach --tree ${f.root}`,
    `verify-item p --wait --tree ${f.root}`,
  ]);
  passes(runCalls(f, calls.slice(4)));
});

test('verify-item names the way back for a correction made before its dispatch-log, and run as told it clears the item and an older one', (t) => {
  for (const committed of [true, false]) {
    const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs', 'gone.cjs'] });
    round(f, 'a', { 'a.cjs': 'a\n' });
    const two = f.startOverlapping('b');
    f.write('b.cjs', 'b\n');
    f.git('rm', '-q', 'gone.cjs');
    f.accepted(two, ['b.cjs', 'gone.cjs']);
    if (committed) f.land('a.cjs', 'b.cjs');
    const accepted = committed ? f.git('rev-parse', 'HEAD') : null;
    f.write('b.cjs', 'corrected before its dispatch-log\n');
    f.write('gone.cjs', 'back again\n');
    if (committed) f.land('b.cjs', 'gone.cjs');
    const refused = f.verify('b');
    assert.equal(refused.code, 2, refused.out);
    assert.match(refused.out, /DISPATCH_PROOF\] accepted dispatch bytes changed at b\.cjs, gone\.cjs: run dispatch-log before a correction resumes the builder/);
    assert.match(refused.out, /delete gone\.cjs/);
    if (committed) assert.ok(refused.out.includes(`git checkout ${accepted} -- b.cjs`), refused.out);
    else assert.match(refused.out, /put b\.cjs back to the bytes of sha256 [0-9a-f]{64}/);
    const [log, accept, again, ends, ...more] = printedCalls(refused.out);
    assert.deepEqual(more, []);
    f.write('b.cjs', 'b\n');
    f.git('rm', '-q', '--cached', '--ignore-unmatch', 'gone.cjs');
    fs.rmSync(path.join(f.root, 'gone.cjs'));
    const logged = f.asPrinted(log);
    assert.equal(logged.code, 0, logged.out);
    f.write('b.cjs', 'corrected before its dispatch-log\n');
    f.write('gone.cjs', 'back again\n');
    const closed = f.asPrinted(accept.replace('<dispatch_id>', logged.data.dispatch_id));
    assert.equal(closed.code, 0, closed.out);
    const begun = f.asPrinted(again);
    assert.equal(begun.code, 0, begun.out);
    passes(f.asPrinted(ends));
    passes(lateCorrection(f, 'a'));
  }
});

test('a late edit that another dispatch left in the tree is not put back, and run as told the calls clear the item', (t) => {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
  round(f, 'a', { 'a.cjs': 'a\n' });
  f.land('a.cjs');
  const two = f.startOverlapping('b');
  f.write('a.cjs', 'edited while b ran\n');
  f.write('b.cjs', 'b\n');
  f.accepted(two, ['b.cjs']);
  f.land('a.cjs', 'b.cjs');
  const refused = f.verify('a');
  assert.equal(refused.code, 2, refused.out);
  assert.match(refused.out, /DISPATCH_PROOF\] accepted dispatch bytes changed at a\.cjs: /);
  assert.doesNotMatch(refused.out, /set aside|git checkout/);
  passes(runCalls(f, printedCalls(refused.out)));
  assert.equal(fs.readFileSync(path.join(f.root, 'a.cjs'), 'utf8'), 'edited while b ran\n');
  // The same with one more edit since: that one alone is put back, and both are carried.
  f.write('a.cjs', 'edited once more\n');
  const twice = f.verify('a');
  assert.match(twice.out, /A correction already made is set aside first: git checkout [0-9a-f]{40} -- a\.cjs, then run/);
  f.git('checkout', ...twice.out.match(/git checkout ([0-9a-f]{40}) -- (a\.cjs)/).slice(1, 2), '--', 'a.cjs');
  assert.equal(fs.readFileSync(path.join(f.root, 'a.cjs'), 'utf8'), 'edited while b ran\n');
  assert.equal(f.asPrinted(printedCalls(twice.out)[0]).code, 0);
});

test('a link that changed since its accept is told to be put back as it was, since no commit is searched for one', (t) => {
  const f = fixture(t, { a: ['a.cjs', 'link'] });
  const link = path.join(f.root, 'link');
  const point = (target) => {
    fs.rmSync(link);
    fs.symlinkSync(target, link);
  };
  const one = f.startOverlapping('a');
  point('a.cjs');
  f.accepted(one, ['link']);
  point('other.cjs');
  assert.match(f.verify('a').out, /set aside first: put the link link back as it was, then run run\.cjs dispatch-log/);
});

/** The lines verify-item prints of `file` outside item p, that of the whole list left out. */
const linesOf = (f, file) => f.human('verify-item', 'p', '--tree', f.root).out.split('\n').filter((entry) => entry.startsWith(`outside ${file}: `));

test('a path changed after the item\'s last attempt, or back on the bytes of its first baseline, gets no way that clears it', (t) => {
  const f = fixture(t, { p: ['p.cjs'], s: ['shared.cjs'] });
  round(f, 's', { 'shared.cjs': 's\n' });
  round(f, 'p', { 'p.cjs': 'p\n' });
  f.write('shared.cjs', 'by hand, after p\n');
  outside(f.verify('p'), ['shared.cjs']);
  assert.deepEqual(linesOf(f, 'shared.cjs'), []);
  const g = fixture(t, { p: ['p.cjs'], s: ['shared.cjs'] });
  round(g, 'p', { 'p.cjs': 'p\n' });
  round(g, 's', { 'shared.cjs': 's\n' });
  round(g, 'p', { 'p.cjs': 'corrected\n', 'shared.cjs': 'module.exports = 1;\n' }, ['p.cjs']);
  outside(g.verify('p'), ['shared.cjs']);
  assert.deepEqual(linesOf(g, 'shared.cjs'), []);
});

test('no grant is offered for a path a grant never takes', (t) => {
  const f = fixture(t, { p: ['p.cjs'], s: ['pages/'] });
  const page = 'pages/[id].cjs';
  f.write(page, 'before\n');
  const one = f.startOverlapping('p');
  f.write(page, 'put back\n');
  round(f, 's', { [page]: 'changed by s\n' });
  f.accepted(one, []);
  f.git('add', '-A');
  f.git('commit', '-qm', 's lands\n\nItem: s');
  const [line] = linesOf(f, page);
  assert.deepEqual(printedCalls(line).map((call) => call.split(' ')[0]), ['dispatch-log', 'accept-dispatch', 'verify-item', 'verify-item']);
});
