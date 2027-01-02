'use strict';

/**
 * A line of a closed set that could not run at the hand-back stands on the list of its item (run-owed-runs.cjs): every reader is
 * told, none of them reports it, and the item is not clean before each of them ran. How they run is in run-owed-turn.test.cjs.
 */

const assert = require('node:assert/strict');
const test = require('node:test');

const { REVIEW, handedBack, item, lines, passed, signed, wrote } = require('./run-owed-runs-fixture.cjs');
const { goesOut } = require('./run-correction-fixture.cjs');

test('a hand-back with two owed runs and clean review files: clean is refused with both lines named, and recorded once both ran', () => {
  const h = handedBack();
  goesOut(h.review());
  wrote(h.tree);
  const refused = passed(h.review(...signed()), 3);
  assert.match(refused.out, /^owed runs for a-one: 2 lines have no run that stands, so it is not clean$/m);
  assert.match(refused.out, /^ {2}owed run 1: a name of more than 30 letters is cut, it never ran$/m);
  assert.match(refused.out, /^ {2}owed run 2: a name keeps its capitals, it never ran$/m);
  assert.equal(item(h).review, null, 'nothing is recorded');
  const ran = passed(h.review('--run-owed'));
  assert.match(ran.out, /^owed run 1 holds: a name of more than 30 letters is cut \(log \S+\)$/m);
  assert.match(ran.out, /^owed run 2 holds: a name keeps its capitals \(log \S+\)$/m);
  passed(h.review(...signed()));
  assert.equal(item(h).review, 'clean');
});

test('the dispatch of every reader prints the owed runs of the item, and that one is no finding', () => {
  const h = handedBack();
  const sent = goesOut(h.review());
  const first = '  owed run 1: a name of more than 30 letters is cut | src/a.ts:3 cut = 30 to cut = 60 | node checks/has.test.cjs checks/cut.expect';
  assert.deepEqual(lines(sent, 'owed run 1'), Array(3).fill(first), sent.out);
  assert.equal(lines(sent, 'owed run 2').length, 3, sent.out);
  assert.deepEqual(lines(sent, 'an owed run is no finding'), Array(3).fill('  an owed run is no finding: a finding on one carries owed_run: <n>, and the item is not clean before it ran'));
});

test('a finding on an owed line is no miss: it goes to the notes, and the runs are what is left', () => {
  const h = handedBack();
  goesOut(h.review());
  wrote(h.tree, { contract: 'item: a-one\nverdict: fix\nfiles: [src/a.ts]\nfindings:\n  - criterion: 1\n    file: src/a.ts\n    line: 3\n    evidence: no test holds the cut at 30 letters\n    fix: add one\n' +
    '    severity: major\n    owed_run: 1\n' });
  const refused = passed(h.review(...signed()), 3);
  assert.match(refused.out, /^owed runs for a-one: 2 lines /m);
  assert.equal(item(h).review_misses || 0, 0);
  const written = require('node:fs').readFileSync(`${h.tree}/${REVIEW}`, 'utf8');
  assert.match(written, /^verdict: clean$/m);
  assert.match(written, /evidence: .*owed run 1, a name of more than 30 letters is cut: no test holds the cut at 30 letters/);
});
