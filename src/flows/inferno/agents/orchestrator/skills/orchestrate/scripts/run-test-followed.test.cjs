'use strict';

// What a test that is put back runs (run-test-followed.cjs): a name leads to what its file gives it or takes of another, and to nothing
// else. What an answer is weighed against is read once, and it is counted, since a clock tells of the machine.

const assert = require('node:assert/strict');
const test = require('node:test');

const under = require('./run-test-under.cjs');
const loads = [];
const { weighOver } = under;
under.weighOver = (...how) => {
  const weigh = weighOver(...how);
  return (ask) => {
    const told = weigh(ask);
    loads.push(told.load);
    return told;
  };
};
const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');

const [HELP, DESK] = ['web/helpers.js', 'web/desk.js'];
const over = (head, ...rows) => [`${head} => {`, ...rows.map((row) => `  ${row}`), '});'];
const PLAIN = "test('plain', () => { plain(); });";
const GONE = over("test('counts', ()", 'counts(9);', 'lends(9);');
const back = (...rows) => over("test.skip('the Dutch list', ()", ...rows);
const START = [PLAIN, ...over("test('sells', ()", 'opens(shop);', 'sells(one);', 'waits(1);'), ...GONE];
const NOW = [PLAIN, ...over("test('sells two', ()", 'opens(shop);', 'sells(one);')];
const HOW = "const how = require('./helpers');";
const answered = (item) => answeredOver(item, [[`${JS}: the Dutch list`, 'held side by side']]);

for (const [what, head, rows, more] of [
  ['that a file it takes as a whole gives as well', [HOW], ['how.lists();', 'read();'], { [HELP]: ['function lists() { draws(2); }', 'function read() { waits(1); }', 'module.exports = { lists, read };'] }],
  ['that a file gives as well which the item changed', [], ['read();'], { [HELP]: ['export function read() { waits(1); }'] }],
  ['that a helper says and its file does not give', ["import { lists } from './helpers';", "import { lends } from './desk';"], ['lists();', 'lends();'],
    { [HELP]: ['export function lists() { read(); }'], [DESK]: ['export function lends() { draws(2); }', 'function read() { waits(1); }'] }],
  ['that is the key of an option', [HOW], ['how.lists({ read: 2 });'], { [HELP]: ['function lists() { draws(2); }', 'function read() { waits(1); }', 'module.exports = { lists, read };'] }],
]) test(`a name of the test put back leads to nothing by a word ${what}`, () => {
  const { off, guarded } = answered({ main: [PLAIN, ...back(...rows)], start: START, now: { [JS]: [...head, ...NOW, ...back(...rows)], ...more } });
  assert.deepEqual([off, guarded.length], [[], 1]);
});

test('a lost step is told where another one of its kind stands, and at the row of the base\'s own test only where that shows no other value', () => {
  const { off, guarded: [line] } = answered({ main: [PLAIN, ...back('waits(till);', 'lists();')], start: START, now: [...NOW, ...back('waits(2);', 'waits(till);', 'lists();')] });
  const tests = [{ file: JS, title: 'sells' }];
  assert.deepEqual([off, line.answer.may], [[], [{ at: { file: JS, line: 7 }, step: 'waits ( 2 )', tests }, { at: { file: JS, line: 8 }, step: 'waits ( till )', tests }]]);
  const { guarded: [other] } = answered({ main: [PLAIN, ...back('waits(3);', 'lists();')], start: START, now: [...NOW, ...back('waits(2);', 'waits(3);', 'lists();')] });
  assert.deepEqual(other.answer.may, [{ at: { file: JS, line: 7 }, step: 'waits ( 2 )', tests }]);
});

test('a test put back that ran in a commit of the item is asked for what it did there, and not for what it had under that skip', () => {
  const by = (...rows) => over("test('the Dutch list', ()", ...rows);
  const MUTE = "test.skip(true, 'why');";
  const item = (...since) => ({ main: [PLAIN, ...by(MUTE, 'read();')], start: [PLAIN, ...GONE], since: [[[PLAIN, ...by(...since)], 'Item: a']], now: [PLAIN, ...by(MUTE, 'read();', 'waits(1);', 'lists();')] });
  assert.match(answered(item('read();', 'waits(1);')).off[0]?.unanswered ?? '', /^"waits \( 1 \)" of "the Dutch list" stands under that very skip at web\/cart\.test\.js:5, /);
  assert.deepEqual(answered(item(MUTE, 'read();', 'waits(1);')).off, []);
});

test('what an answer is weighed against is read once for all the tests that drive it', () => {
  const FOLD = 30;
  const many = (step) => Array.from({ length: FOLD }, (_, at) => over(`test('page ${at}', ()`, 'const page = opens(shop);', `tells(page, 'Desk ${at}');`, step(at), 'lists(page);')).flat();
  const helper = ['export function tells(page, what) { finds(page, what); }', 'export function finds(page, what) { page.find(what); page.click(what); }', 'export function lists(page) { finds(page, \'all\'); }'];
  const head = ["import { lists, tells } from './helpers';"];
  const files = (rows) => ({ [JS]: [...head, PLAIN, ...rows], [HELP]: helper });
  const { off, guarded } = answered({ main: files(back('lists(two);')), start: files([...many((at) => `sees(page, 'Shop ${at}');`), ...GONE]), now: files([...many(() => 'reads(page);'), ...back('lists(two);', "tells(two, 'Till');")]) });
  assert.deepEqual([off, guarded.length], [[], 1]);
  const { files: read, steps, weight } = loads.pop();
  assert.deepEqual([read, weight > 0], [1, true]);
  assert.ok(steps < 5 * FOLD, `${steps} steps`);
});
