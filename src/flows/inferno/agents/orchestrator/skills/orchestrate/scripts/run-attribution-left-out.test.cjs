'use strict';

// A path an item owns, changed while its own builder ran and left out of its accept, as a sibling's
// verify-item reads it from a record written past accept-dispatch's door. The sibling names the
// owner and the carried accept that credits the path there, and waits for an open dispatch only
// when that dispatch's builder may have made the change.

const assert = require('node:assert/strict');
const test = require('node:test');

const { fixture, printedCalls } = require('./run-attribution-fixture.cjs');

/** h runs across e, whose builder changes std.md, its own path, and whose accept leaves it out. w owns a file under e's folder. */
function slipped(t) {
  const f = fixture(t, { h: ['h.cjs'], e: ['e.cjs', 'std.md', 'areas/'], w: ['areas/w.md', 'w.cjs'], n: ['n.cjs'] });
  const harness = f.start('--item', 'h');
  const each = f.start('--item', 'e');
  f.write('e.cjs', 'module.exports = 2;\n');
  f.write('std.md', 'rule 2\n');
  f.acceptedPast(each, ['e.cjs']);
  f.write('h.cjs', 'module.exports = 2;\n');
  f.accepted(harness, ['h.cjs']);
  f.land('e.cjs', 'std.md', 'h.cjs');
  return { f, each };
}

/** h is refused at std.md and at nothing else; returns the one line that clears it. */
function outsideH(f) {
  const result = f.verify('h');
  assert.equal(result.code, 2, result.out);
  assert.deepEqual(result.data && result.data.outside, ['std.md'], result.out);
  const [line, ...more] = f.human('verify-item', 'h', '--tree', f.root).out.split('\n').filter((entry) => entry.startsWith('outside std.md: '));
  assert.deepEqual(more, []);
  return line;
}

const repair = (f) => [
  `dispatch-log alpha --items e --no-builder --tree ${f.root}`,
  `accept-dispatch <dispatch_id> --changed-paths '["std.md"]' --tree ${f.root}`,
  `verify-item h --detach --tree ${f.root}`,
  `verify-item h --wait --tree ${f.root}`,
];

/** The calls of `line` run as printed, each clean. */
function repaired(f, line) {
  assert.deepEqual(printedCalls(line), repair(f));
  const [log, accept, verify, ends] = printedCalls(line);
  const logged = f.asPrinted(log);
  assert.equal(logged.code, 0, logged.out);
  assert.equal(f.asPrinted(accept.replace('<dispatch_id>', logged.data.dispatch_id)).code, 0);
  assert.equal(f.asPrinted(verify).code, 0);
  for (const result of [f.asPrinted(ends), f.verify('e')]) {
    assert.deepEqual([result.code, result.data.outside, result.data.unreported], [0, [], []], result.out);
  }
}

test('the owner verifies green with its own change only as unreported', (t) => {
  const { f } = slipped(t);
  const own = f.verify('e');
  assert.equal(own.code, 0, own.out);
  assert.deepEqual(own.data.unreported, ['std.md']);
});

test('the sibling names the owner and its accept, and the carried accept it prints clears both', (t) => {
  const { f, each } = slipped(t);
  const line = outsideH(f);
  assert.ok(line.includes(`changed while dispatch ${each} for e ran, which owns it, and its accept left it out. ` +
    'A fresh dispatch of e whose accept carries it clears it. Run run.cjs dispatch-log'), line);
  repaired(f, line);
});

test('beside an open dispatch that began after the change and does not own the path the sibling waits for nobody', (t) => {
  const { f } = slipped(t);
  f.start('--item', 'n');
  const line = outsideH(f);
  assert.match(line, /clears it\. Run run\.cjs dispatch-log/);
  repaired(f, line);
});

test('the owner takes no fresh dispatch while one under its folder is open, so the line names that dispatch, and after its accept the calls hold', (t) => {
  const { f } = slipped(t);
  const area = f.start('--item', 'w');
  const line = outsideH(f);
  assert.ok(line.includes(`Once dispatch ${area} for w is accepted, which is still open and shares its ownership, run run.cjs dispatch-log`), line);
  assert.equal(f.asPrinted(printedCalls(line)[0]).code, 2);
  f.write('w.cjs', 'module.exports = 2;\n');
  f.accepted(area, ['w.cjs']);
  repaired(f, outsideH(f));
});

test('a path an open dispatch owns, or that changed while its builder ran, still waits for that dispatch', (t) => {
  const waits = (f, dispatch) => assert.match(f.verify('h').out, new RegExp(`dispatch ${dispatch} for w is still open`));
  const f = fixture(t, { h: ['h.cjs'], w: ['w.cjs', 'w2.cjs'], n: ['n.cjs'] });
  f.accepted(f.start('--item', 'h'), []);
  f.write('w2.cjs', 'by hand\n');
  f.startOverlapping('n');
  const owner = f.startOverlapping('w');
  waits(f, owner);
  const g = fixture(t, { h: ['h.cjs'], w: ['w.cjs'], n: ['n.cjs'] });
  g.accepted(g.start('--item', 'h'), []);
  g.start('--item', 'n');
  const beside = g.start('--item', 'w');
  g.write('other.cjs', 'an escape of one of the two builders\n');
  const first = g.verify('h');
  assert.equal(first.code, 2);
  assert.match(first.out, /is still open/);
  g.accepted(beside, []);
  assert.match(g.verify('h').out, /for n is still open/);
});

test('a path changed again when no attempt of the owner ran is not cleared by the owner\'s accept alone, and the line names the chain', (t) => {
  const { f } = slipped(t);
  f.write('std.md', 'by hand, after every dispatch\n');
  f.land('std.md');
  const result = f.human('verify-item', 'h', '--tree', f.root);
  assert.equal(result.code, 2, result.out);
  assert.doesNotMatch(result.out, /A fresh dispatch of e/);
  assert.match(result.out, /one dispatch over both items whose accept carries it clears it/);
});

test('a path a dispatch of the item claimed outside its ownership and no grant takes is sent to the planner first', (t) => {
  const f = fixture(t, { h: ['h.cjs'] });
  const one = f.start('--item', 'h');
  for (const file of ['new.cjs', 'pages/[id].cjs']) f.write(file, 'by h\n');
  f.acceptedPast(one, ['new.cjs', 'pages/[id].cjs']);
  const { out } = f.human('verify-item', 'h', '--tree', f.root);
  const line = out.split('\n').find((entry) => entry.startsWith('outside new.cjs, pages/[id].cjs: '));
  assert.ok(line.includes("A grant takes no pages/[id].cjs: the planner adds it to the item's ownership.editable first. "), line);
  assert.deepEqual(printedCalls(line).filter((call) => call.startsWith('grant ')), [`grant <dispatch_id> --path new.cjs --item h --tree ${f.root}`]);
});
