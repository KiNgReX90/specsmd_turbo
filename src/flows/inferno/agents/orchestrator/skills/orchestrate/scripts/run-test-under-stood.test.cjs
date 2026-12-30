'use strict';

// For which states of an item a test put back is asked for its own steps (`stood` in run-test-under.cjs): for one where it stood under that very
// skip it did as little as it does now, and for one where it ran a step that stands under the skip now is one that no test runs any more.

const assert = require('node:assert/strict');
const test = require('node:test');

const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');

const PLAIN = "test('plain', () => { plain(); });";
/** What the base brings beside the skip: only then is a skip with a condition held, and an answer asked. */
const LATE = ["test('late', () => { late(); });"];
const GONE = ["test('counts', () => { counts(9); lends(9); });"];
/** The base's skip, which has a condition: a test under it may run, so what it does is asked for unless it stood so already. */
const SKIP = "test.skipIf(!process.env.DUTCH)('the Dutch list'";
const by = (head, ...rows) => [`${head}, () => {`, ...rows.map((row) => `  ${row}`), '});'];
const under = (...rows) => by(SKIP, ...rows);
const ran = (...rows) => by("test('the Dutch list'", ...rows);
/** What an answer comes to for an item that had the commits `since`, each what the file has beside a plain test, and that leaves the test put back with a step beside what the base has, further in than a commit had it: the place that it is refused for or tells of, or null. */
function asked(since) {
  const { off, guarded } = answeredOver({ main: [PLAIN, ...under('read();')], main2: [PLAIN, ...LATE, ...under('read();')], start: [PLAIN, ...GONE],
    since: since.map((rows) => [[PLAIN, ...rows], 'Item: a']), now: [PLAIN, ...LATE, ...under('read();', "test.step('sums', () => {", '  waits(1);', '});')] }, [[`${JS}: the Dutch list`, 'held side by side']]);
  assert.equal(off.length + guarded.filter(({ answer }) => answer).length, 1);
  return / stands under that very skip at (\S+), /.exec(off[0]?.unanswered)?.[1] ?? guarded.flatMap(({ answer }) => answer?.may ?? []).map(({ at }) => `${at.file}:${at.line}`)[0] ?? null;
}
const PLACE = `${JS}:6`;
const STEPS = ['read();', 'waits(1);'];

for (const [what, since] of [
  ['in a commit of it', [ran(...STEPS)]],
  ['in one commit of it, and under the skip in the next', [ran(...STEPS), under(...STEPS)]],
  ['in one commit of it, and under the skip before that', [under(...STEPS), ran(...STEPS)]],
  ['in a commit of it under another condition', [by("test.skipIf(!page)('the Dutch list'", ...STEPS)]],
  ['in a commit of it under the same condition the other way round', [by("test.runIf(!process.env.DUTCH)('the Dutch list'", ...STEPS)]],
  ['in a commit of it in a group that skips by another condition', [["describe.skipIf(!page)('desk', () => {", ...ran(...STEPS), '});']]],
]) test(`a test put back is asked for the steps it had where it ran: ${what}`, () => {
  assert.equal(asked(since), PLACE);
});

for (const [what, since] of [
  ['in a commit of it', [under(...STEPS)]],
  ['in two commits of it', [under('read();'), under(...STEPS)]],
  ['in a commit of it, written with other spaces', [by("test.skipIf( ! process.env.DUTCH )('the Dutch list'", ...STEPS)]],
]) test(`a test put back is not asked for the steps it had where it stood under that same skip: ${what}`, () => {
  assert.equal(asked(since), null);
});
