'use strict';

// How far an answer for a test put back is read for (run-answer-most.cjs, run-test-answer.cjs): the limit of a call, the one that the last proofs of its
// items were read with, and what a read that came to it leaves for the next call. It decides nothing of a step.

const assert = require('node:assert/strict');
const test = require('node:test');

const limit = require('./run-test-limit.cjs');

/** What a read weighs before it begins, as if its files were that much larger, and what each of its files does, which count for themselves as well. */
let [before, alone] = [0, 0];
const { counts, weigh } = limit;
const begun = new WeakSet();
const over = (adds) => (load, more) => {
  if (!begun.has(load)) weigh(load, load.raw === undefined ? before : alone);
  begun.add(load);
  adds(load, more);
};
// Before those that read take them.
Object.assign(limit, { counts: over(counts), weigh: over(weigh) });
const { pastLines } = require('./run-answer-most.cjs');
const { answersOver } = require('./run-test-answer.cjs');
const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');

const does = (head, ...rows) => [`${head} => {`, ...rows.map((row) => `  ${row}`), '});'];
const back = (...rows) => does("test.skip('the Dutch list', ()", 'read();', ...rows);
const [HELP, TITLE, WHY] = ['web/helpers.js', `${JS}: the Dutch list`, 'held side by side'];
const TAKES = "const { drives } = require('./helpers');";
const helper = (...rows) => ['function drives(page) {', ...rows, '}', 'module.exports = { drives };'];
const SELLS = [...does("test('sells', ()", 'opens(1);', 'waits(1);', 'drives(1);'), ...does("test('counts', ()", 'counts(9);', 'lends(9);')];
/** An item that says a test in other words and puts one back which says `rows`. */
const item = (...rows) => ({ main: { [JS]: [TAKES, ...back()], [HELP]: helper('  presses(page);') }, start: { [JS]: [TAKES, ...SELLS], [HELP]: helper('  presses(page);') },
  now: { [JS]: [TAKES, ...does("test('sells two', ()", 'opens(1);', 'drives(1);'), ...back(...rows)], [HELP]: helper('  if (page.wide) presses(page);') } });
/** What comes of a call that reads `many` more, with an answer where `given` is set, the limit `most` and the last `proofs`. */
const read = (many, { most, given = true, proofs = [], of = item() } = {}) => {
  before = many;
  const { off, guarded, how, readAs, readsOn } = answeredOver(of, given ? [[TITLE, WHY]] : [], proofs, most === undefined ? {} : { read_most: String(most) });
  return { off, guarded, how, readAs, readsOn, said: off[0]?.unanswered ?? guarded.length, proof: { tests_changed: { switched_off: off, guarded }, ...readAs } };
};
test.afterEach(() => { [before, alone] = [0, 0]; });

const within = (most) => `its files are too large to judge within ${most} million, so what stands under that skip cannot be told`;

test('a call sets the limit of the read of its answer, and without that it is 40 million', () => {
  assert.deepEqual([read(39e6).said, read(41e6).said, read(41e6, { most: 100 }).said, read(101e6, { most: 100 }).said, read(101e6, { most: 400 }).said], [1, within(40), 1, within(100), 1]);
});

test('where no answer is weighed the limit is 25 million, whatever the last proof was read with', () => {
  for (const proofs of [[], [{ read_most: 400 }]]) {
    const { off } = read(26e6, { given: false, proofs });
    assert.deepEqual(off[0].gone.map(({ by, why, heap }) => [by, why, heap]), [['size', 'This is too large to judge.', undefined], ['size', 'This is too large to judge.', undefined]]);
  }
});

test('the refusal prints the call that reads ten times as far, with the answer of the call and its flags, and names the heap', () => {
  for (const [many, most, next] of [[41e6, undefined, 400], [101e6, 100, 1000], [401e6, 400, 4000]]) {
    const { how, readsOn } = read(many, { most });
    assert.equal(how.length, 1);
    assert.match(how[0], new RegExp(`^an answer is not weighed below: its files are too large to judge within ${most ?? 40} million; to let one call read on, which may take an hour, ` +
      `in node's heap of \\d+ MB, which NODE_OPTIONS=--max-old-space-size=<MB> raises: run\\.cjs verify-item a --put-back '${TITLE}' --because '${WHY}' --read-most ${next} --detach --tree /tree, then node .*run\\.cjs verify-item a --wait --tree /tree$`));
    assert.ok(how[0].endsWith(`: ${readsOn.read_on}`), how[0]);
  }
  assert.deepEqual([read(0).readsOn, read(0).how], [{}, []]);
});

test('the proof keeps a limit that is not the usual one with what was read, and a later call takes the highest of its items, or its own', () => {
  const { proof, readAs } = read(41e6, { most: 400 });
  assert.equal(readAs.read_most, 400);
  assert.ok(readAs.load.weight > 41e6 && readAs.load.files > 0, JSON.stringify(readAs));
  assert.deepEqual([read(0).readAs, read(0, { most: 40 }).readAs], [{}, {}]);
  assert.deepEqual(read(0, { given: false, proofs: [{ read_most: 400 }] }).readAs, {});
  assert.deepEqual(read(41e6, { given: false, proofs: [proof] }).said, 1);
  const lower = { read_most: 100 };
  for (const proofs of [[lower, proof], [proof, null, lower]]) assert.deepEqual([read(101e6, { given: false, proofs }).said, read(101e6, { given: false, proofs }).readAs.read_most], [1, 400]);
  const own = read(101e6, { given: false, proofs: [proof], most: 100 });
  assert.deepEqual([own.said, own.readAs], [within(100), { read_most: 100 }]);
  for (const odd of ['400', null, 4, -400, {}, true]) assert.equal(read(41e6, { proofs: [{ ...proof, read_most: odd }] }).said, within(40), JSON.stringify(odd));
});

test('an answer of the last proof that is not weighed stands on for the next call, and is held against the tests then', () => {
  const first = read(0);
  const large = read(41e6, { given: false, proofs: [first.proof] });
  assert.equal(large.said, within(40));
  assert.doesNotMatch(large.how[0], /--put-back/);
  assert.match(large.how[0], /verify-item a --read-most 400 /);
  const again = read(41e6, { given: false, proofs: [large.proof, large.proof] });
  assert.deepEqual(again.off[0].standing, large.off[0].standing);
  assert.equal(again.off[0].standing.length, 1);
  for (const { proof } of [large, again]) {
    const { said, guarded } = read(41e6, { given: false, proofs: [proof], most: 400 });
    assert.deepEqual([said, guarded[0]?.answer.because], [1, WHY]);
    const other = read(41e6, { given: false, proofs: [proof], most: 400, of: item('reads(2);') });
    assert.equal(other.said, 'its answer is asked again: the test put back reads otherwise than it did');
    assert.deepEqual([other.off[0].standing, answersOver({}, [other.proof]).isGiven], [undefined, false]);
  }
});

test('a higher limit decides nothing of a step: what a read tells that comes to its end within both is the same', () => {
  for (const of of [item(), item('waits(1);'), item('waits(page);'), item('if (page.wide) drives(1);')]) {
    // The commits of each read are its own.
    const [usual, high] = [undefined, 400].map((most) => read(0, { most, of })).map(({ off, guarded, how }) => JSON.stringify([off, guarded, how]).replace(/[0-9a-f]{40}/g, 'a commit'));
    assert.equal(high, usual);
  }
  assert.match(read(0, { most: 400, of: item('waits(1);') }).said, /stands under that very skip/);
});

test('a file alone may weigh as much as the limit of the call lets it, one of tests and one that they take something of', () => {
  alone = 26e6;
  assert.deepEqual([read(0, { most: 400 }).said, read(0, { given: false }).off[0].gone.map(({ by }) => by)], [1, ['size', 'size']]);
});

test('the readers are told of a read past the usual limit, and of no other', () => {
  const said = [{}, { load: { weight: 40e6 } }, { load: { weight: 45.14e6 } }].map(pastLines);
  assert.deepEqual(said, [[], [], ['    the read behind it went past the usual limit of 40 million: 45.1 million']]);
});

test('a read that comes to its limit once the answer is weighed, by what it is told with, is refused in words as well', () => {
  const of = item();
  of.start[JS] = [TAKES, ...does("test('sells', ()", 'opens(1);', 'waits(1);', 'drives(1);'), ...does("test('counts', ()", 'counts(9);', 'lends(9);', 'drives(9);')];
  const { load: { weight } } = read(0, { most: 400, of }).readAs;
  assert.deepEqual([-60, -1, 9].map((more) => read(40e6 - weight + more, { of }).said), [1, within(40), within(40)]);
});

test('a test put back whose title is no plain text is held in words where the read came to its limit in a file before its own', () => {
  const [OTHER, NAMES] = ['web/till.test.js', 'web/names.js'];
  const coded = ["const { LANG } = require('./names');", ...does('test.skip(`the ${LANG} table`, ()', 'pays();')];
  const both = item();
  for (const [state, rows] of [['main', coded], ['start', coded.slice(0, 1)], ['now', coded]]) Object.assign(both[state], { [OTHER]: rows, [NAMES]: ["const LANG = 'Dutch';", 'module.exports = { LANG };'] });
  const { off, how } = read(41e6, { of: both });
  assert.deepEqual(off.map(({ file, unanswered }) => [file, unanswered]), [[JS, within(40)], [OTHER, undefined]]);
  assert.match(how[0], /--read-most 400 /);
  // An answer for that one is refused for the size, and not as one for a title that means another text.
  const named = answeredOver(both, [[TITLE, WHY], [`${OTHER}:2: \`the \${LANG} table\``, WHY]]);
  assert.deepEqual([named.off.map(({ unanswered }) => unanswered), named.refused], [[within(40), within(40)], []]);
});
