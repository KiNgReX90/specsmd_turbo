'use strict';

// A path a peer claimed outside its own ownership, as another item's verify-item reads it. A path
// of the ledger is no item's, so it refuses nothing. A code path refuses, and the refusal names
// every one with the attempt that took it, pairs with what the peer's own verify-item names, and
// prints the calls that move it into the peer's ownership.

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { fixture, printedCalls, spec } = require('./run-attribution-fixture.cjs');

const specOf = (id) => `.specs-inferno/intents/alpha/work-items/${id}.md`;
const amendSpec = (f, id) => f.write(specOf(id), `${fs.readFileSync(path.join(f.root, specOf(id)), 'utf8')}\n- a test moved to a file of its own\n`);

/** Item `id` dispatched, `files` written each with its own bytes, and accepted with them past the door, which refuses one `id` does not own. */
function round(f, id, files) {
  const dispatch = f.start('--item', id);
  for (const file of files) f.write(file, `${file} by ${dispatch}\n`);
  f.acceptedPast(dispatch, files);
  return dispatch;
}

/** The dispatch `id` signed again with `filesModified`, as a runner that kept every reported path signed it. */
function signedWith(f, id, filesModified) {
  const script = `const dispatch = require(${JSON.stringify(path.join(__dirname, 'run-dispatch.cjs'))});
const [tree, id, files] = process.argv.slice(1);
const record = dispatch.loadDispatch(tree, { dispatch_id: id });
dispatch.saveDispatch(tree, { ...record, completion: { ...record.completion, filesModified: JSON.parse(files) } });`;
  const result = spawnSync(process.execPath, ['-e', script, f.root, id, JSON.stringify(filesModified)],
    { encoding: 'utf8', env: { ...process.env, XDG_CACHE_HOME: f.cache } });
  assert.equal(result.status, 0, result.stderr);
}

/** Every call `text` prints, run as printed in turn, each `<dispatch_id>` the one the last dispatch-log printed. */
function runPrinted(f, text) {
  let id = null;
  let last = null;
  for (const call of printedCalls(text)) {
    last = f.asPrinted(call.replace('<dispatch_id>', id));
    assert.equal(last.code, 0, `${call}: ${last.out}`);
    if (call.startsWith('dispatch-log')) id = last.data.dispatch_id;
  }
  return last;
}

function refused(f, item) {
  const result = f.verify(item);
  assert.equal(result.code, 2, result.out);
  assert.match(result.out, /DISPATCH_PROOF/);
  return result.out;
}

test('a sibling that reported its own spec refuses no later correction of an earlier item, also in a record signed with it', (t) => {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
  round(f, 'a', ['a.cjs']);
  const two = f.start('--item', 'b');
  f.write('b.cjs', 'module.exports = 2;\n');
  amendSpec(f, 'b');
  f.accepted(two, ['b.cjs', specOf('b')]);
  const own = f.verify('b');
  assert.equal(own.code, 0, own.out);
  assert.deepEqual([own.data.outside, own.data.dispatches[0].changed], [[], ['b.cjs']]);
  round(f, 'a', ['a.cjs']);
  assert.equal(f.verify('a').code, 0);
  signedWith(f, two, ['b.cjs', specOf('b')]);
  const result = f.verify('a');
  assert.equal(result.code, 0, result.out);
  assert.deepEqual(result.data.outside, []);
});

test('a path a sibling landed outside its ownership is refused with the calls that move it in, and run as printed they clear both items', (t) => {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
  round(f, 'a', ['a.cjs']);
  const two = round(f, 'b', ['b.cjs', 'x.patch']);
  assert.deepEqual(f.verify('b').data.outside, ['x.patch']);
  f.land('a.cjs', 'b.cjs', 'x.patch');
  round(f, 'a', ['a.cjs']);
  const out = refused(f, 'a');
  assert.ok(out.includes(`dispatch ${two} for b claims x.patch outside its ownership (seq 3 to 4): ` +
    'review that item first, its verify-item names the file. A dispatch no builder takes moves it into that ownership. Run '), out);
  assert.deepEqual(printedCalls(out), [
    `dispatch-log alpha --items b --no-builder --tree ${f.root}`,
    `grant <dispatch_id> --path x.patch --item b --tree ${f.root}`,
    `accept-dispatch <dispatch_id> --changed-paths '[]' --tree ${f.root}`,
    `verify-item a --detach --tree ${f.root}`,
    `verify-item a --wait --tree ${f.root}`,
  ]);
  assert.deepEqual(runPrinted(f, out).data.outside, []);
  const peer = f.verify('b');
  assert.deepEqual([peer.code, peer.data.outside], [0, []], peer.out);
});

test('once the ledger holds the sibling\'s review, or no longer its intent, the refusal sends nobody to review it', (t) => {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
  const ledger = fs.readFileSync(path.join(f.root, '.specs-inferno/state.yaml'), 'utf8');
  round(f, 'a', ['a.cjs']);
  round(f, 'b', ['x.patch']);
  f.write('.specs-inferno/state.yaml', ledger.replace('- id: b\n        status: pending', '- id: b\n        status: pending\n        review: clean'));
  const out = refused(f, 'a');
  assert.doesNotMatch(out, /review that item/);
  assert.match(out, /claims x\.patch outside its ownership \(seq 3 to 4\): A dispatch no builder takes moves it into that ownership\. Run run\.cjs dispatch-log /);

  const g = fixture(t, { a: ['a.cjs'] });
  const alone = fs.readFileSync(path.join(g.root, '.specs-inferno/state.yaml'), 'utf8');
  round(g, 'a', ['a.cjs']);
  g.write('.specs-inferno/state.yaml', `${alone}  - id: beta\n    status: in_progress\n    work_items:\n      - id: n\n        status: pending\n`);
  g.write('.specs-inferno/intents/beta/work-items/n.md', spec('n', ['n.cjs']).replace('intent: alpha', 'intent: beta'));
  const other = g.call('dispatch-log', 'beta', '--item', 'n', '--tier', 'strong', '--agent', 'builder', '--tree', g.root);
  assert.equal(other.code, 0, other.out);
  g.write('x.patch', 'patch\n');
  g.acceptedPast(other.data.dispatch_id, ['x.patch']);
  assert.match(refused(g, 'a'), /for n claims x\.patch outside its ownership \(seq 3 to 4\): review that item first/);
  g.write('.specs-inferno/state.yaml', alone);
  assert.match(refused(g, 'a'), /for n claims x\.patch outside its ownership \(seq 3 to 4\): A dispatch no builder takes [^\n]*run\.cjs dispatch-log beta --items n --no-builder /);
});

test('every path of every sibling is named at once with the attempt that took it, each as the sibling\'s own verify-item names it', (t) => {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'], c: ['c.cjs'] });
  round(f, 'a', ['a.cjs']);
  const first = round(f, 'b', ['y.patch', 'x.patch']);
  const second = round(f, 'b', ['b.cjs', 'z file.patch']);
  assert.deepEqual(f.verify('b').data.outside, ['x.patch', 'y.patch', 'z file.patch']);
  const other = round(f, 'c', ['c.cjs', 'w.patch']);
  round(f, 'a', ['a.cjs']);
  assert.deepEqual(f.verify('c').data.outside, ['w.patch']);
  const out = refused(f, 'a');
  for (const claim of [
    `dispatch ${second} for b claims x.patch, y.patch outside its ownership (its attempt ${first}, seq 3 to 4)`,
    `dispatch ${second} for b claims z file.patch outside its ownership (seq 5 to 6): review that item first, its verify-item names each file. `,
    `dispatch ${other} for c claims w.patch outside its ownership (seq 7 to 8): review that item first, its verify-item names the file. `,
  ]) assert.ok(out.includes(claim), `${claim}\n${out}`);
  const calls = printedCalls(out);
  assert.deepEqual(calls.map((call) => call.split(' ')[0]),
    ['dispatch-log', 'grant', 'grant', 'grant', 'accept-dispatch', 'dispatch-log', 'grant', 'accept-dispatch', 'verify-item', 'verify-item']);
  assert.equal(calls[3], `grant <dispatch_id> --path 'z file.patch' --item b --tree ${f.root}`);
  assert.deepEqual(runPrinted(f, out).data.outside, []);
});

test('a path a grant never takes is moved in by the sibling\'s spec, and the refusal says so', (t) => {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
  round(f, 'a', ['a.cjs']);
  round(f, 'b', ['b.cjs', 'pages/[id].cjs']);
  const out = refused(f, 'a');
  assert.ok(out.includes('A grant takes no pages/[id].cjs: the planner adds it to the item\'s ownership.editable first. '), out);
  assert.deepEqual(printedCalls(out).map((call) => call.split(' ')[0]), ['dispatch-log', 'accept-dispatch', 'verify-item', 'verify-item']);
  f.write(specOf('b'), spec('b', ['b.cjs', 'pages/[id].cjs']));
  assert.deepEqual(runPrinted(f, out).data.outside, []);
});

test('a path an earlier attempt of the sibling took is cleared the same way beside an open dispatch that shares nothing with it', (t) => {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'], c: ['c.cjs'] });
  round(f, 'a', ['a.cjs']);
  const two = f.start('--item', 'b');
  const fix = f.start('--item', 'a');
  assert.equal(f.call('grant', two, '--path', 'part.cjs', '--tree', f.root).code, 0);
  for (const file of ['b.cjs', 'part.cjs', 'part.test.cjs']) f.write(file, `${file} by b\n`);
  f.acceptedPast(two, ['b.cjs', 'part.cjs', 'part.test.cjs']);
  f.write('a.cjs', 'module.exports = 3;\n');
  f.accepted(fix, ['a.cjs']);
  const correction = round(f, 'b', ['b.cjs']);
  f.start('--item', 'c');
  f.write('c.cjs', 'module.exports = 2;\n');
  const out = refused(f, 'a');
  assert.ok(out.includes(`dispatch ${correction} for b claims part.test.cjs outside its ownership (its attempt ${two}, seq 3 to 5): review that item first`), out);
  assert.deepEqual(f.verify('b').data.outside, ['part.test.cjs']);
  assert.deepEqual(runPrinted(f, out).data.outside, []);
  const peer = f.verify('b');
  assert.deepEqual([peer.code, peer.data.outside, peer.data.unreported], [0, [], []], peer.out);
});
