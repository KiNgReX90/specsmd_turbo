'use strict';

// A helper that the config names under `real_app.paths` drives the real app for the tests, and a script may take something of it as well. What a test does by
// it is read as a step of that test all the same (run-test-done.cjs): a step that moved into it is not lost, and one that went out of it is.

const assert = require('node:assert/strict');
const test = require('node:test');

const { CART, answering, atWork, back, exits, text } = require('./run-answer-read-fixture.cjs');
const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');

const [DESK, LEDGER, HALL] = ['journeys/desk.cjs', 'journeys/ledger.cjs', 'web/hall.cjs'];
const over = (head, ...rows) => [`${head} => {`, ...rows.map((row) => `  ${row}`), '});'];
const TAKES = "const { opensDesk } = require('../journeys/desk.cjs');";
const PLAIN = "test('plain', () => { plain(); });";
const helper = (...rows) => ['function opensDesk(page) {', ...rows.map((row) => `  ${row}`), '}', 'module.exports = { opensDesk };'];
const [CLICKS, WAITS] = ["page.click('Desk');", "page.wait('desk-modal');"];
const WHY = 'held side by side';
const names = (file) => file.startsWith('journeys/');

/** What an answer for a test put back that does `under` meets, where a test did `was` by `then`, does `is` by `since`, and `takers` take something of that helper as well. */
const answered = ({ was, then, is, since, under = [WAITS], takers = { [LEDGER]: [TAKES.replace('../journeys', '.'), 'counts(opensDesk);'] }, helps, proofs, given = [[`${JS}: the Dutch list`, WHY]] }) => {
  const skipped = (...rows) => over("test.skip('the Dutch list', ({ page })", 'read();', ...rows);
  const sells = (...rows) => [TAKES, ...over("test('sells', ({ page })", ...rows), PLAIN];
  const state = (rows, desk) => ({ [JS]: rows, [DESK]: helper(...desk), ...takers });
  const { off, guarded: [{ answer } = {}] } = answeredOver({ main: state([PLAIN, ...skipped()], then), start: state([...sells(...was), ...over("test('counts', ()", 'counts(9);')], then),
    now: state([...sells(...is), ...skipped(...under)], since), helps }, given, proofs);
  return { off: off.map(({ unanswered }) => unanswered), answer };
};
const MOVED = { was: [CLICKS, WAITS], then: [CLICKS], is: ['opensDesk(page);'], since: [CLICKS, WAITS] };
const WENT = { was: ['opensDesk(page);'], then: [CLICKS, WAITS], is: ['opensDesk(page);'], since: [CLICKS] };

for (const [what, one] of [['', {}], [', and by a file of the product too', { takers: { [HALL]: ["const { opensDesk } = require('../journeys/desk.cjs');", 'module.exports = { lands: () => opensDesk(1) };'] } }]]) {
  test(`a step that a test does by such a helper now is no lost one, though a script takes that as well${what}`, () => {
    assert.deepEqual(answered({ ...MOVED, ...one, helps: names }).off, []);
  });
  test(`a step that went out of such a helper is a lost one of the test that calls it${what}`, () => {
    const { off } = answered({ ...WENT, ...one, helps: names });
    assert.equal(off.length, 1);
    assert.match(off[0], /^"page \. wait \( 'desk-modal' \)" of "sells" stands under that very skip at /);
  });
}
test('a step that went out of a helper which such a helper calls is a lost one as well', () => {
  const halls = (...rows) => helper(...rows).map((row) => row.replace('opensDesk', 'opensHall'));
  const desk = ["const { opensHall } = require('./halls.cjs');", ...helper('opensHall(page);')];
  const state = (rows, hall) => ({ [JS]: [TAKES, ...rows], [DESK]: desk, 'journeys/halls.cjs': halls(...hall), [LEDGER]: ["const { opensDesk } = require('./desk.cjs');", "const { opensHall } = require('./halls.cjs');", 'counts(opensDesk, opensHall);'] });
  const sells = over("test('sells', ({ page })", 'opensDesk(page);');
  const skipped = (...rows) => over("test.skip('the Dutch list', ({ page })", 'read();', ...rows);
  const { off } = answeredOver({ main: state([PLAIN, ...skipped()], [CLICKS, WAITS]), start: state([...sells, ...over("test('counts', ()", 'counts(9);'), PLAIN], [CLICKS, WAITS]), now: state([...sells, PLAIN, ...skipped(WAITS)], [CLICKS]), helps: names },
    [[`${JS}: the Dutch list`, WHY]]);
  assert.match(off[0]?.unanswered ?? 'free', /^"page \. wait \( 'desk-modal' \)" of "sells" stands under that very skip at /);
});
test('a place in such a helper where a step only may be a lost one is told, though a script takes that as well', () => {
  const told = (more) => (answered({ was: [CLICKS, WAITS], then: [CLICKS, "page.wait('desk-list');"], is: [CLICKS], since: [CLICKS, "page.wait('desk-list');"], under: ['opensDesk(page);'], ...more })
    .answer.may ?? []).filter(({ at }) => at.file === DESK).map(({ at, step, tests }) => [at.line, step, tests.map(({ title }) => title)]);
  const place = [[3, "page . wait ( 'desk-list' )", ['sells']]];
  assert.deepEqual([told({ takers: {} }), told({ helps: names }), told({})], [place, place, []]);
});
for (const [what, asks, then, since] of [
  ['a condition', "if (opensDesk(page)) page.wait('desk-modal');", ['return 1;'], ['return 0;']],
  ['a loop', "for (const one of opensDesk(page)) page.wait('desk-modal');", ['return [1];'], ['return [];']],
]) test(`a step that stands behind what such a helper answers, and that answers otherwise now, is told where it stands under the skip: ${what}`, () => {
  const does = [asks, 'opens(1);'];
  const told = (more) => (answered({ was: does, then, is: does, since, ...more }).answer.may ?? []).map(({ step, tests }) => [step, tests.map(({ title }) => title)]);
  const place = [["page . wait ( 'desk-modal' )", ['sells']]];
  assert.deepEqual([told({ takers: {} }), told({ helps: names }), told({})], [place, place, []]);
});
test('where the config names no such helper, one that a script takes is read as the product still', () => {
  assert.match(answered(MOVED).off[0], /^"page \. wait \( 'desk-modal' \)" of "sells" stands under that very skip at /);
  assert.deepEqual(answered(WENT).off, []);
});
test('an answer stands until the test put back does something else by such a helper', () => {
  const does = (step, ...proofs) => answered({ was: [CLICKS], then: [CLICKS], is: [CLICKS, 'waits(1);'], since: [CLICKS, step], under: ['opensDesk(page);'], helps: names, given: proofs.length > 0 ? [] : undefined, proofs });
  const { answer } = does(WAITS);
  assert.equal(answer.because, WHY);
  const proof = { tests_changed: { guarded: [{ file: JS, answer }] } };
  assert.equal(does(WAITS, proof).answer.because, WHY);
  assert.match(does("page.wait('desk-list');", proof).off[0], /^its answer is asked again: /);
});

test('verify-item reads the helpers that drive the real app as the config names them', (t) => {
  const [HELPER, SCRIPT] = ['web/journeys/desk.cjs', 'web/journeys/ledger.cjs'];
  const takes = "const { opensDesk } = require('./journeys/desk.cjs');";
  const seen = (config) => {
    const w = atWork(t, { config: `verification:\n  integrate:\n    - node -e "0"\n${config}` });
    const [sells, held] = [(...rows) => [takes, ...over("test('sells', ()", ...rows), PLAIN], (...rows) => text(...helper(...rows))];
    w.moved({ [HELPER]: held(CLICKS), [SCRIPT]: text(takes.replace('./journeys', '.'), 'opensDesk(1);') });
    w.f.write(CART, text(...sells(CLICKS, WAITS), ...over("test('counts', ()", 'counts(9);')));
    w.f.git('commit', '-qam', 'the test of the desk');
    w.leaves({ [CART]: text(...sells('opensDesk(page);'), ...back(WAITS)), [HELPER]: held(CLICKS, WAITS) });
    return w.verify(...answering());
  };
  exits(seen('real_app:\n  paths: ["web/journeys/desk.*"]\n'), 0, 'answered: ');
  exits(seen(''), 2, 'stands under that very skip');
});
