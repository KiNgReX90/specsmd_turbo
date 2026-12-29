'use strict';

// An answer for a test that is put back under the base's skip opens no mute (run-test-under.cjs): where a step that no test surely
// runs any more stands under that very skip, in whatever words, the line is held with an answer as without one. Each case has a
// second test that is gone, and that stands nowhere, so that the line is held for that alone where the step is not found.

const assert = require('node:assert/strict');
const test = require('node:test');

const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');

const [HELP, DESK, ROWS] = ['web/helpers.js', 'web/desk.js', 'web/rows.json'];
const over = (head, ...rows) => [`${head} => {`, ...rows.map((row) => `  ${row}`), '});'];
const PLAIN = "test('plain', () => { plain(); });";
const sells = (...rows) => over("test('sells', ()", 'opens(shop);', 'sells(one);', ...rows);
const back = (...rows) => over("test.skip('the Dutch list', ()", ...rows);
const GONE = over("test('counts', ()", 'counts(9);', 'lends(9);');
const NOW = [...over("test('sells two', ()", 'opens(shop);', 'sells(one);'), PLAIN];
const helper = (...rows) => ['function dutch() {', ...rows.map((row) => `  ${row}`), '}', 'module.exports = { dutch };'];
/** What the item leaves: the tests that run with `rows` behind them, `head` before them, and `more` files. */
const leaves = (rows, { head = [], start = [], last = 'waits(1);', main = back('read();'), ...more } = {}) => ({ main: [PLAIN, ...main], start: [...start, ...sells(last), PLAIN, ...GONE], now: { [JS]: [...head, ...NOW, ...rows], ...more } });
const answered = (item, ...more) => answeredOver(item, [[`${JS}: the Dutch list`, 'held side by side'], ...more]);
const HOW = "const how = require('./helpers');";
const [ALL, GIVES] = [["import * as how from './helpers';"], ['export function dutch() { waits(1); }']];
const PAYS = "pays('card', 5);";
const ROW = ['  pays(kind, amount);', '});'];

for (const [what, item] of Object.entries({
  'in its very words': leaves(back('read();', 'waits(1);')),
  'with another value': leaves(back('read();', 'waits(2);')),
  'in what another call is given': leaves(back('read(waits(1));')),
  'in a call that is made later': leaves(back('setTimeout(() => waits(1), 5);')),
  'called through its own call': leaves(back('waits.call(null, 1);')),
  'bound to its value': leaves(back('const run = waits.bind(null, 1);', 'run();')),
  'in a text that is read as code': leaves(back("run('waits(1)');")),
  'in the hole of a template': leaves(back('run(`${waits(1)}`);')),
  'in what its function is given': leaves(over("test.skip('the Dutch list', (t, card = waits(1))", 'read(card);')),
  'by a name its function takes it under': leaves(over("test.skip('the Dutch list', ({ waits: land })", 'land(1);')),
  'in the options of the test': leaves(over("test.skip('the Dutch list', { timeout: waits(1) }, ()", 'read();')),
  'in a test within it': leaves(over("test.skip('the Dutch list', async (t)", "await t.test('in', () => { waits(1); });")),
  'in a function of the test': leaves(back('const land = () => waits(1);', 'land();')),
  'in a function of the file': leaves(['const land = () => { waits(1); };', ...back('land();')]),
  'by another name in the file': leaves(['const land = waits;', ...back('land(1);')]),
  'by another name it is taken under': leaves(back('land(1);'), { head: ["import { waits as land } from 'acme-till';"] }),
  'by another name it is required under': leaves(back('land(1);'), { head: ["const { waits: land } = require('acme-till');"] }),
  'by a name for a part of what is required': leaves(back('land(1);'), { head: ["const till = require('acme-till');", 'const land = till.waits;'] }),
  'in a helper': leaves(back('dutch();'), { head: ["const { dutch } = require('./helpers');"], [HELP]: helper('waits(1);') }),
  'in a helper of all that is required': leaves(back('how.dutch();'), { head: [HOW], [HELP]: helper('waits(1);') }),
  'in a helper of all that is imported': leaves(back('how.dutch();'), { head: ALL, [HELP]: GIVES }),
  'in the default of a helper file': leaves(back('how();'), { head: ["import how from './helpers';"], [HELP]: ['export default () => { waits(1); };'] }),
  'in a helper by its name in a text': leaves(back("how['dutch']();"), { head: [HOW], [HELP]: helper('waits(1);') }),
  'in a helper by a name that is worked out': leaves(back('how[till]();'), { head: ALL, [HELP]: GIVES }),
  'in each helper there is': leaves(back('Object.values(how).forEach((run) => run());'), { head: ALL, [HELP]: GIVES }),
  'in a file that is handed on as a whole': leaves(back('runs(how);'), { head: [HOW], [HELP]: ['exports.dutch = () => { waits(1); };'] }),
  'in a helper that the test requires': leaves(back("require('./helpers').dutch();"), { [HELP]: helper('waits(1);') }),
  'in a helper that the test imports': leaves(back("const { dutch } = await import('./helpers');", 'dutch();'), { [HELP]: helper('waits(1);') }),
  'in what a file does by itself': leaves(back("require('./helpers');"), { [HELP]: ['waits(1);'] }),
  'in a helper that another file hands on': leaves(back('dutch();'), { head: ["const { dutch } = require('./helpers');"], [HELP]: ["export * from './desk';"], [DESK]: ['export function dutch() { waits(1); }'] }),
  'in a helper that another file hands on, by another name it is taken under': leaves(back('till();'), { head: ["const { dutch: till } = require('./helpers');"], [HELP]: ["export { dutch } from './desk';"], [DESK]: ['export function dutch() { waits(1); }'] }),
  'in a helper that another file hands on by another name': leaves(back('dutch();'), { head: ["const { dutch } = require('./helpers');"], [HELP]: ["export { land as dutch } from './desk';"], [DESK]: ['export function land() { waits(1); }'] }),
  'in a helper that another file spreads': leaves(back('dutch();'), { head: ["const { dutch } = require('./helpers');"], [HELP]: ["module.exports = { ...require('./desk') };"], [DESK]: helper('waits(1);') }),
  'in a method': leaves(back('new Desk().land();'), { head: ["const { Desk } = require('./helpers');"], [HELP]: ['class Desk {', '  land() { waits(1); }', '}', 'module.exports = { Desk };'] }),
  'in a method of what a helper made': leaves(back('desk.land();'), { head: ["const { desk } = require('./helpers');"], [HELP]: ['class Desk {', '  land() { waits(1); }', '}', 'module.exports = { desk: new Desk() };'] }),
  'in a method of what its runner gives it': leaves(over("test.skip('the Dutch list', ({ cart })", 'cart.land();'), { [HELP]: ['class Cart {', '  land() { waits(1); }', '}', 'module.exports = { Cart };'] }),
  'in a method of the file': leaves(over("test.skip('the Dutch list', ({ cart })", 'cart.land();'), { head: ['class Cart {', '  land() { waits(1); }', '}'] }),
  'in a field of what its runner gives it, in a file that stood there': ((one) => ({ ...one, start: { [JS]: one.start, [HELP]: one.now[HELP] } }))(leaves(over("test.skip('the Dutch list', ({ cart })", 'cart.land();'),
    { start: ["import { test } from './helpers';"], head: ["import { test } from './helpers';"], [HELP]: ['const shop = make({ land: () => waits(1) });', 'export const test = base.extend({ cart: {} });'] })),
  'in a field of what its runner gives it': leaves(over("test.skip('the Dutch list', ({ cart })", 'cart.land();'), { [HELP]: ['const shop = make({ land: () => waits(1) });', 'module.exports = { shop };'] }),
  'in what a helper leaves for all': leaves(back('dutch();'), { [HELP]: ['globalThis.dutch = () => waits(1);'] }),
  'in a table': leaves(["test.skip.each([['card', 5]])('the Dutch list', (kind, amount) => {", ...ROW], { last: PAYS }),
  'in a table by its name': leaves(["const KINDS = [['card', 5]];", "test.skip.each(KINDS)('the Dutch list', (kind, amount) => {", ...ROW], { last: PAYS }),
  'in a table of a file of data': leaves(["test.skip.each(KINDS)('the Dutch list', (kind, amount) => {", ...ROW], { last: PAYS, head: ["import KINDS from './rows.json';"], [ROWS]: ['[["card", 5]]'] }),
  'as what a table calls': leaves(["test.skip.each([[waits, 1]])('the Dutch list', (run, one) => {", '  run(one);', '});']),
  'as what a loop calls': leaves(['for (const run of [waits]) {', "  test.skip('the Dutch list', () => { run(1); });", '}']),
  'in a file of data': leaves(back('rows.forEach(run);'), { head: ["import rows from './rows.json';"], [ROWS]: ['["waits", 1]'] }),
  'as often as the base has it, and once more': leaves(back('waits(1);', 'waits(1);'), { main: back('waits(1);') }),
  'as much as the base has of it, and more': leaves(back("pays(two, 'card', 5);"), { last: PAYS, main: back("pays(two, 'card');") }),
  'where the base has it behind a condition': leaves(back('waits(1);'), { main: back('if (till) waits(1);') }),
  'while its own test has it behind another condition': { ...leaves(back('read();', 'waits(1);')), start: [...sells('if (till) waits(1);'), PLAIN, ...GONE], now: [...over("test('sells two', ()", 'opens(shop);', 'sells(one);', 'if (desk) waits(1);'), PLAIN, ...back('read();', 'waits(1);')] },
  'while what its condition asks answers otherwise': { ...leaves(back('read();', 'waits(1);')), start: ['const on = () => 1;', ...sells('if (on()) waits(1);'), PLAIN, ...GONE], now: ['const on = () => 0;', ...over("test('sells two', ()", 'opens(shop);', 'sells(one);', 'if (on()) waits(1);'), PLAIN, ...back('read();', 'waits(1);')] },
  'while what the condition of its helper asks answers otherwise': { ...leaves(back('read();', 'waits(1);')), start: ['const on = () => 1;', 'function dutch() { if (on()) waits(1); }', ...sells('dutch();'), PLAIN, ...GONE], now: ['const on = () => 0;', 'function dutch() { if (on()) waits(1); }', ...over("test('sells two', ()", 'opens(shop);', 'sells(one);', 'dutch();'), PLAIN, ...back('read();', 'waits(1);')] },
  'while another test has its title': { ...leaves(back('read();', 'clicks(till);')), start: [...over("test('sells', ()", 'opens(shop);', 'clicks(shop);'), ...over("describe('desk', ()", ...sells('clicks(one);')), PLAIN], now: [...over("test('sells', ()", 'opens(shop);', 'clicks(desk);'), PLAIN, ...back('read();', 'clicks(till);')] },
  'while a helper may end before it': { ...leaves([]), start: ['function dutch() { waits(1); }', ...sells('dutch();'), PLAIN, ...GONE], now: ['function dutch() { if (till) return; waits(1); }', ...over("test('sells two', ()", 'opens(shop);', 'sells(one);', 'dutch();'), PLAIN, ...back('read();', 'waits(1);')] },
  'while a helper is given another way': { ...leaves([]), start: ['let dutch = () => { waits(1); };', ...sells('dutch();'), PLAIN, ...GONE], now: ['let dutch = () => { waits(1); };', 'dutch = () => {};', ...over("test('sells two', ()", 'opens(shop);', 'sells(one);', 'dutch();'), PLAIN, ...back('read();', 'waits(1);')] },
})) test(`an answer opens no mute: a lost step under the skip ${what}`, () => {
  const { off, guarded, refused } = answered(item);
  assert.deepEqual([off.map(({ file }) => file), guarded, refused], [[JS], [], []]);
  assert.match(off[0].unanswered, /^"(?:if \( [\w ()]+ \) )?(?:waits|pays|clicks) \( .*" of "sells" stands under that very skip at web\/[\w.]+:\d+, and not in the base's own test$/);
});

for (const [what, item] of Object.entries({
  'where the base has the step as well': leaves(back('read();', 'waits(1);'), { main: back('read();', 'waits(1);') }),
  'where the base has it in a helper': leaves(back('dutch();'), { main: ['const dutch = () => { waits(1); };', ...back('dutch();')], start: ['const dutch = () => { waits(1); };'], head: ['const dutch = () => { waits(1); };'] }),
  'where the step stands under another skip': { ...leaves(back('read();')), now: [...NOW, "test.skip('the old till', () => { waits(1); });", ...back('read();')] },
  'where a file that hands its helper on does the step in another': leaves(back('dutch();'), { head: ["const { dutch } = require('./helpers');"], [HELP]: ["export { dutch } from './desk';", 'export function lends() { waits(1); }'], [DESK]: ['export function dutch() { read(); }'] }),
  'where a running test runs its helper as well': leaves(back('dutch(2);'), { head: ["const { dutch } = require('./helpers');", ...over("test('lands', ()", 'dutch();')], [HELP]: helper('waits(1);') }),
  'where a running test does the step': leaves(back('read();', 'waits(1);'), { head: over("test('lands', ()", 'waits(1);') }),
})) test(`an answer frees a line that is held for other tests alone: ${what}`, () => {
  const { guarded } = answered(item);
  assert.equal(guarded.filter(({ answer }) => answer).length, 1, JSON.stringify(guarded));
});

test('an answer opens no mute that is split over two tests put back, and none for the other one', () => {
  const second = (...rows) => over("test.skip('the old till', ()", ...rows);
  const item = { ...leaves([...back('read();', 'waits(1);'), ...second('lists();', "pays('card', 5);")], { main: [...back('read();'), ...second('lists();')] }) };
  item.start = [...over("test('sells', ()", 'opens(shop);', 'sells(one);', 'reads(two);', 'waits(1);', "pays('card', 5);"), PLAIN, ...GONE];
  item.now[JS] = [...over("test('sells two', ()", 'opens(shop);', 'sells(one);', 'reads(two);'), ...item.now[JS].slice(NOW.length - 1)];
  const [dutch, till] = [item.now[JS].indexOf("test.skip('the Dutch list', () => {") + 1, item.now[JS].indexOf("test.skip('the old till', () => {") + 1];
  const both = answered(item, [`${JS}: the old till`, 'held as well']);
  assert.deepEqual(both.off.map(({ line, unanswered }) => [line, /^"(.*?)" of/.exec(unanswered)[1]]), [[dutch, 'waits ( 1 )'], [till, "pays ( 'card' , 5 )"]]);
  const one = answered(item);
  assert.deepEqual(one.off.map(({ line, unanswered }) => [line, unanswered === undefined]), [[dutch, false], [till, true]]);
});

test('an answer opens no mute of a row that is gone from a table and stands in that of the test put back', () => {
  const table = (head, ...rows) => [`${head}.each([${rows.join(', ')}])('sells %s', (kind, amount) => {`, ...ROW];
  const item = { main: [PLAIN, ...back('read();')], start: [...table('test', "['card', 5]", "['cash', 7]"), PLAIN], now: [...table('test', "['card', 5]"), PLAIN, ...back("pays('cash', 7);")] };
  assert.match(answered(item).off[0]?.unanswered ?? '', /stands under that very skip at web\/cart\.test\.js:6/);
  // The call is made beside the table as well, with another row.
  const beside = over("test('owes', ()", 'const [kind, amount] = land;', 'pays(kind, amount);');
  const both = { ...item, start: [...item.start, ...beside], now: [...item.now.slice(0, 4), ...beside, ...item.now.slice(4)] };
  assert.match(answered(both).off[0]?.unanswered ?? '', /^"\['cash',7\]" of "sells cash" stands under that very skip at web\/cart\.test\.js:/);
});

// The base may have a group under the skip, and a group that does something else by itself is not the base's: what it runs may be another.
const group = (...rows) => ["describe.skip('the Dutch shop', () => {", ...rows, '});'];
const IN = "test('the Dutch list', () => { read(); });";
const TAKES = "const { dutch } = require('./helpers');";
const SHOP = `${JS}: the Dutch shop`;
for (const [what, main, now] of [
  ['in a hook of the group', group('beforeEach(() => { dutch(); });', IN)], ['by the group itself', group('dutch();', IN)], ['in a test of the group', group(IN), group("test('the Dutch list', () => { waits(1); });")],
]) test(`an answer opens no mute: a lost step ${what} that is put back`, () => {
  const item = leaves(now ?? main, { head: [TAKES], [HELP]: helper('waits(1);') });
  item.main = { [JS]: [TAKES, PLAIN, ...main], [HELP]: helper('read();') };
  item.start = { [JS]: [TAKES, ...item.start], [HELP]: helper('read();') };
  const { off, guarded, refused } = answeredOver(item, [[SHOP, 'held side by side']]);
  assert.deepEqual([off.map((entry) => entry.line), guarded, refused], [[7], [], []]);
  assert.match(off[0].unanswered, /^"waits \( 1 \)" of "sells" stands under that very skip at web\//);
});

test('an answer frees a group that the base has under a skip', () => {
  const { off, guarded } = answeredOver({ ...leaves(group("test('the Dutch list', () => { reads(two); });")), main: [PLAIN, ...group(IN)] }, [[SHOP, 'held side by side']]);
  assert.deepEqual([off, guarded.map(({ answer }) => answer?.test)], [[], ['the Dutch shop']]);
});

// Tests that all drive one harness, of which one loses `wait(page, 'Shop 3-4')`: the harness is what each of them calls.
const ONE = 'const page = opens(shop);';
const pageOf = (at, step = `wait(page, 'Shop ${at}-4');`) => over(`test('page ${at}', ()`, ONE, `clicks(page, 'Open ${at}');`, ...(step ? [step] : []), 'lists(page);');
const pages = (third) => [1, 2, 3, 4].flatMap((at) => (at === 3 ? pageOf(at, third) : pageOf(at)));
const driven = (rows, { third = '', head = [], ...more } = {}) => ({ main: [PLAIN, ...back('read();')], start: [...pages(), PLAIN, ...GONE], now: { [JS]: [...head, ...pages(third), PLAIN, ...back(ONE, ...rows)], ...more } });

for (const [what, item] of Object.entries({
  'in its very words': driven(["wait(page, 'Shop 3-4');"]),
  'with its text in parts': driven(["wait(page, 'Shop ' + '3-4');"]),
  'with its text in a template': driven(['wait(page, `Shop ${three}-4`);']),
  'with a part of its text': driven(["wait(page, 'the shop');"]),
  'with its text by a name': driven(["const what = 'Shop 3-4';", 'wait(page, what);']),
  'with its text by a name that is given it later': driven(['let what;', "what = 'Shop 3-4';", 'wait(page, what);']),
  'with its text by a name of another file': driven(['wait(page, WHAT);'], { head: ["import { WHAT } from './desk';"] }),
  'with its text in a loop': driven(["for (const what of ['Shop 3-4']) {", '  wait(page, what);', '}']),
  'with its text in a loop beside a name': driven(["for (const what of ['Answer sent', WHAT]) {", '  wait(page, what);', '}']),
  'with its text in a list': driven(["['Shop 3-4'].forEach((what) => {", '  wait(page, what);', '});']),
  'in a helper that is given its text': driven(["dutch(page, 'Shop 3-4');"], { head: ["const { dutch } = require('./helpers');"], [HELP]: ['function dutch(page, what) {', '  wait(page, what);', '}', 'module.exports = { dutch };'] }),
  'in a helper that says its text': driven(['dutch(page);'], { head: ["const { dutch } = require('./helpers');"], [HELP]: ['function dutch(page) {', "  wait(page, 'Shop 3-4');", '}', 'module.exports = { dutch };'] }),
  'with another name for the page': driven(["wait(two, 'Shop 3-4');"]),
  'where its own test has it behind a condition': driven(["wait(page, 'Shop 3-4');"], { third: "if (till) wait(page, 'Shop 3-4');" }),
})) test(`an answer opens no mute: a step of a harness that every test drives, ${what}`, () => {
  const { off, guarded } = answered(item);
  assert.deepEqual([off.map(({ file }) => file), guarded], [[JS], []]);
  assert.match(off[0].unanswered, /^"wait \( page , 'Shop 3-4' \)" of "page 3" stands under that very skip at web\/[\w.]+:\d+, /);
});

test('an answer frees a line where the test put back drives the same harness in a loop that shows what it says', () => {
  const { off, guarded } = answered(driven(["for (const what of ['Answer sent', 'Read']) {", '  wait(page, what);', '}', "['Till'].forEach((what) => { wait(page, what); });"]));
  assert.deepEqual([off, guarded.length], [[], 1]);
});

test('an answer opens no mute: a step of a harness that says no text, on another page or with one', () => {
  const rows = pages();
  const item = driven(['lists(two);']);
  item.now[JS] = [...rows.filter((row, at) => !(row === '  lists(page);' && rows[at - 1] === "  wait(page, 'Shop 3-4');")), ...item.now[JS].slice(item.now[JS].indexOf(PLAIN))];
  assert.match(answered(item).off[0]?.unanswered ?? '', /^"lists \( page \)" of "page 3" stands under that very skip/);
  const said = driven(["wait(page, 'Answer sent');"], { third: "wait(page, 'Shop 3-4');" });
  const less = { ...said, start: [...said.start.slice(0, 1), '  wait(page);', ...said.start.slice(1)] };
  assert.match(answered(less).off[0]?.unanswered ?? '', /^"wait \( page \)" of "page 1" stands under that very skip/);
});

for (const [what, third] of [['is gone', ''], ['stands behind a condition', "if (till) wait(page, 'Shop 3-4');"], ['says another text', "if (till) wait(page, 'Till 3');"]])
  test(`an answer frees a line where the test put back drives the same harness, and a step of that ${what}`, () => {
    const { off, guarded } = answered(driven(["wait(page, 'Answer sent');"], { third }));
    assert.deepEqual(off, []);
    assert.deepEqual(guarded[0].answer.gone.map(({ title }) => title), ['counts', 'page 3']);
  });
