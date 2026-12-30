'use strict';

// An answer for a test that is put back under the base's skip opens no mute (run-test-under.cjs): where a step that no test surely
// runs any more stands under that very skip, in its words or in what they mean, the line is held with an answer as without one. Where a
// step there only may be it, the line is freed and that place is told with the answer, `may`: none is silent. Each case has a second
// test that is gone, and that stands nowhere, so that the line is held for that alone where the step is not found.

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
/** The places that the answer for `item` is told with, where a step only may be one that the test by `title` lost, each as `<file>:<line> <step>`. */
const mayOf = (item, title = 'sells') => {
  const { off, guarded } = answered(item);
  assert.deepEqual([off, guarded.length], [[], 1]);
  return (guarded[0].answer.may ?? []).map(({ at, step, tests }) => {
    assert.deepEqual(tests, [{ file: JS, title }]);
    return `${at.file}:${at.line} ${step}`;
  });
};
const HOW = "const how = require('./helpers');";
const [ALL, GIVES] = [["import * as how from './helpers';"], ['export function dutch() { waits(1); }']];
const PAYS = "pays('card', 5);";
const ROW = ['  pays(kind, amount);', '});'];
/** The cases in which a step there only may be the lost one, by the places that are told. */
const MAY = {
  'with another value': [`${JS}:8 waits ( 2 )`],
  'called through its own call': [`${JS}:7 waits . call ( null , 1 )`],
  'bound to its value': [`${JS}:7 waits . bind ( null , 1 )`, `${JS}:8 run ( )`],
  'in a text that is read as code': [`${JS}:7 run ( 'waits(1)' )`],
  'in the hole of a template': [`${JS}:7 run ( \`\${waits(1)}\` )`],
  'by a name its function takes it under': [`${JS}:6 'the Dutch list' , ( { waits : land } ) => {`],
  'by a name for a part of what is required': [`${JS}:2 const land = till . waits`],
  'in a method of what its runner gives it': [`${HELP}:2 waits ( 1 )`],
  'in a method of the file': [`${JS}:2 waits ( 1 )`],
  'in a field of what its runner gives it, in a file that stood there': [`${HELP}:1 make ( { land : ( ) => waits ( 1 ) } )`],
  'in a field of what its runner gives it': [`${HELP}:1 make ( { land : ( ) => waits ( 1 ) } )`],
  'in what a helper leaves for all': [`${HELP}:1 ( ) => waits ( 1 )`],
  'in a file of data': [`${ROWS}:1 [ 'waits' , 1 ]`],
  'as much as the base has of it, and more': [`${JS}:7 pays ( two , 'card' , 5 )`],
  'while what its condition asks answers otherwise': [`${JS}:10 waits ( 1 )`],
  'while what the condition of its helper asks answers otherwise': [`${JS}:11 waits ( 1 )`],
  'while another test has its title': [`${JS}:8 clicks ( till )`],
};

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
  if (MAY[what]) return void assert.deepEqual(mayOf(item), MAY[what]);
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

const MAY_DRIVE = {
  'with its text in a template': `${JS}:27 wait ( page , \`Shop \${three}-4\` )`,
  'with a part of its text': `${JS}:27 wait ( page , 'the shop' )`,
  'with its text by a name of another file': `${JS}:28 wait ( page , WHAT )`,
  'with its text in a loop beside a name': `${JS}:28 wait ( page , what )`,
  'with another name for the page': `${JS}:27 wait ( two , 'Shop 3-4' )`,
};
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
  if (MAY_DRIVE[what]) return void assert.deepEqual(mayOf(item, 'page 3'), [MAY_DRIVE[what]]);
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
  assert.deepEqual(mayOf(item, 'page 3'), [`${JS}:27 lists ( two )`]);
  const said = driven(["wait(page, 'Answer sent');"], { third: "wait(page, 'Shop 3-4');" });
  const less = { ...said, start: [...said.start.slice(0, 1), '  wait(page);', ...said.start.slice(1)] };
  assert.deepEqual(mayOf(less, 'page 1'), [`${JS}:28 wait ( page , 'Answer sent' )`]);
});

// An ordinary check and a click by role: the words of a check and a role are no sign of the step, nor is a text that a running test hands to the same call.
const CHECKS = {
  'a check of what shows': (text) => `await expect(page.getByText('${text}')).toBeVisible();`,
  'an assertion': (text) => `assert.ok(sees(page, '${text}'));`,
  'a click by role': (text) => `await page.getByRole('button', { name: '${text}' }).click();`,
};
const checked = (say, lost, ...rows) => {
  const by = (title, ...texts) => over(`test('${title}', async ({ page })`, "await page.goto('/');", ...texts.map(say));
  const keep = [...by('one', 'Alpha', 'Bravo'), ...by('two', 'Charlie', 'Save', 'Move the card')];
  return { main: [...keep, ...back(say('Echo'))], start: [...keep, ...by('three', 'Golf', lost, 'India')], now: [...keep, ...by('three now', 'Golf'), ...over("test.skip('the Dutch list', async ({ page })", ...rows)] };
};
/** What says the lost text itself: all else there only may say it, and is told by its place. */
const STANDS = new Set(['in its very words', 'with a text in parts of a word']);
for (const [what, say] of Object.entries(CHECKS)) {
  test(`an answer frees a line where the test put back holds another of what was lost, ${what}`, () => {
    const { off, guarded } = answered(checked(say, 'Hotel', say('Kilo'), say('Lima 12')));
    assert.deepEqual([off, guarded.length], [[], 1]);
    assert.deepEqual(answered(checked(say, 'Send the card', say('Pay the card'))).off, [], 'a word that a running test says there as well');
    assert.deepEqual(answered(checked(say, 'Move the card in time', say('Move the card'))).off, [], 'a text that a running test hands to it as well');
  });
  for (const [how, lost, ...rows] of [
    ['in its very words', 'Hotel', say('Hotel')], ['with more of its text', 'Hotel', say('Hotel 12')], ['with a part of its text', 'Hotel 12', say('the hotel')],
    ['with a word that no running test says there', 'Hotel ready', say('Desk ready')], ['with a short text', 'Go', say('Go on')], ['with a text that is worked out', 'Hotel', say('${desk}').replace(/'(\$.*?)'/, '`$1`')],
    ['with the first part of its word', 'Hotel', say('Hot')], ['with a pattern of the first part of its word', 'Hotel', say('X').replace("'X'", '/^Hot/')], ['with a pattern of any case', 'Hotel', say('X').replace("'X'", '/hotel/i')],
    ['with a text in parts of a word', 'Hotel', say('X').replace("'X'", "'Ho' + 'tel'")],
    ['with a text that is made of another', 'Hotel', say('X').replace("'X'", "'letoh'.split('').reverse().join('')")], ['with a text that is made of a list', 'Hotel', say('X').replace("'X'", "['Ho', 'tel'].join('')")],
    ['with more of its text, each word of which a running test says', 'Save the card', say('Save the card in time')], ['with a part of its text, each word of which a running test says', 'Save the card in time', say('Save the card')],
    ['with a text in a template', 'Hotel 12', say('Hotel ${desk}').replace(/'(Hotel \$.*?)'/, '`$1`')], ['with a name for its text', 'Hotel', say('X').replace("'X'", 'desk')],
  ]) test(`an answer opens no mute: ${what} that was lost ${how}`, () => {
    if (!STANDS.has(how)) return void assert.deepEqual(mayOf(checked(say, lost, ...rows), 'three').map((each) => each.split(' ')[0]), [`${JS}:17`]);
    const { off, guarded } = answered(checked(say, lost, ...rows));
    assert.deepEqual([off.length, guarded], [1, []]);
    assert.match(off[0].unanswered, /^".*" of "three" stands under that very skip at web\/cart\.test\.js:17, /);
  });
}

test('an answer frees a line where the test put back looks for another text on a page by another name', () => {
  const say = CHECKS['a check of what shows'];
  assert.deepEqual(answered(checked(say, 'Hotel', say('Kilo').replace('page', 'desk'))).off, []);
  assert.deepEqual(answered(checked(say, 'Move the card in time', say('Move the card').replace('page', 'desk'))).off, [], 'a text that a running test hands to it as well');
  assert.deepEqual(mayOf(checked(say, 'Hotel', say('Hotel').replace('page', 'desk')), 'three'), [`${JS}:17 expect ( desk . getByText ( 'Hotel' ) ) . toBeVisible ( )`]);
});

test('an answer frees a line where the test put back finds another text by a pattern with a flag, or with an option', () => {
  const shows = (what) => `await expect(page.getByText(${what})).toBeVisible();`;
  const placesOf = (...rows) => mayOf(checked(CHECKS['a check of what shows'], 'Hotel', ...rows), 'three').map((each) => each.split(' ')[0]);
  for (const what of ["'Kilo', { exact: true }", "'Kilo', { deep: true, exact: true }", '/kilo/i']) assert.deepEqual(placesOf(shows(what)), [], what);
  for (const what of ["'Hotel', { exact: true }", 'desk, { exact: true }', "'Kilo', { exact }", '/desk/i, desk']) assert.deepEqual(placesOf(shows(what)), [`${JS}:17`], what);
  assert.deepEqual(mayOf(checked(CHECKS['a click by role'], 'Hotel', "await page.getByRole('button', { name: /kilo/i }).click();"), 'three'), []);
  assert.deepEqual(mayOf(checked(CHECKS['a check of what shows'], 'Go', shows("'Cargo'")), 'three'), [], 'a short text is no part of a word');
});

test('an answer frees a line where the test put back clicks the first of what has another name', () => {
  assert.deepEqual(answered(checked(CHECKS['a click by role'], 'Hotel', "await page.getByRole('button', { name: 'Kilo' }).first().click();")).off, []);
});

test('an answer frees a line where the test put back counts something else, and as many of it', () => {
  const by = (what, many) => `await expect(page.getByTestId('${what}')).toHaveCount(${many});`;
  const item = (...rows) => ((one) => Object.fromEntries(Object.entries(one).map(([state, some]) => [state, some.map((row) => (row.trim() === 'await page.goto(\'/\');' ? `${row} ${by('desks', 3)}` : row))])))(checked((text) => text, by('cards', 1), ...rows));
  assert.deepEqual(answered(item(by('tills', 1))).off, []);
  assert.deepEqual(mayOf(item(by('cards', 2)), 'three'), [`${JS}:17 expect ( page . getByTestId ( 'cards' ) ) . toHaveCount ( 2 )`]);
});

test('an answer opens no mute: a step each text of which another running test hands to the same call', () => {
  const by = (role, name) => `await page.getByRole('${role}', { name: '${name}' }).click();`;
  const item = checked((text) => text, by('button', 'Send'), by('button', 'Send').replace('page', 'desk'));
  for (const some of ['main', 'start', 'now']) item[some] = [...over("test('four', async ({ page })", by('button', 'Read'), by('link', 'Send')), ...over("test('five', async ({ page })", by('button', 'Read')), ...item[some]];
  assert.deepEqual(mayOf(item, 'three'), [`${JS}:24 desk . getByRole ( 'button' , { name : 'Send' } ) . click ( )`]);
  item.now = item.now.map((row) => row.replace("desk.getByRole('button', { name: 'Send' })", "desk.getByRole('button', { name: 'Kilo' })"));
  assert.deepEqual(mayOf(item, 'three'), []);
});

// A check whose value is given by a name: the name is followed, and where its value cannot be told the place is told with the answer.
const SIZE = 'assert.equal(cart.size, 10);';
const LOOP = (list) => [`for (const what of ${list}) {`, '  assert.equal(cart.size, what);', '}'];
/** The running tests look at the size of a cart as well, for another value. */
const sized = (rows, { head = [], ...more } = {}) => leaves(back(...rows), { last: SIZE, start: over("test('lends', ()", 'assert.equal(cart.size, 3);'), head: [...head, ...over("test('lends', ()", 'assert.equal(cart.size, 3);')], ...more });
const MAY_SIZE = { 'in a loop over what cannot be told': 'what', 'by a value that cannot be told, taken out of a list': 'size', 'by a name of nothing that shows': 'SIZE' };
for (const [what, item] of Object.entries({
  'in a loop over a list with a name': sized(LOOP('ALL'), { head: ["const ALL = ['Desk', 10];"] }),
  'in a loop over a list with a name in the test': sized(["const ALL = ['Desk', 10];", ...LOOP('ALL')]),
  'in a loop over a list that is made of another': sized(LOOP('ALL'), { head: ['const TEN = 10;', "const ALL = ['Desk', TEN];"] }),
  'in a loop over a list with a name of another file': sized(LOOP('ALL'), { head: ["const { ALL } = require('./helpers');"], [HELP]: ["export const ALL = ['Desk', 10];"] }),
  'in a function that a list with a name is given': sized(['ALL.forEach((what) => assert.equal(cart.size, what));'], { head: ['const ALL = [10, 20];'] }),
  'by a value taken out of a list': sized(["const [size] = [10, 'Desk'];", 'assert.equal(cart.size, size);']),
  'by a text taken out of a list': sized(["const [text] = ['10'];", 'assert.equal(cart.size, Number(text));']),
  'by a value taken out of a list with a name': sized(['const [size] = ALL;', 'assert.equal(cart.size, size);'], { head: ['const ALL = [10];'] }),
  'in a loop over texts that are read as numbers': sized(["for (const text of ['10']) {", '  assert.equal(cart.size, Number(text));', '}']),
  'by a value taken out of an object': sized(['const { size } = { size: 10 };', 'assert.equal(cart.size, size);']),
  'in a loop over what cannot be told': sized(LOOP('till(shop)')),
  'by a value that cannot be told, taken out of a list': sized(['const [size] = till(shop);', 'assert.equal(cart.size, size);']),
  'by a name of nothing that shows': sized(['assert.equal(cart.size, SIZE);'], { head: ["const { SIZE } = require('./helpers');"] }),
})) test(`an answer opens no mute: a lost check ${what}`, () => {
  if (MAY_SIZE[what]) return void assert.deepEqual(mayOf(item).filter((each) => each.includes(' equal ')), [`${JS}:11 assert . equal ( cart . size , ${MAY_SIZE[what]} )`]);
  const { off, guarded } = answered(item);
  assert.deepEqual([off.map(({ file }) => file), guarded], [[JS], []]);
  assert.match(off[0].unanswered, /^"assert \. equal \( cart \. size , 10 \)" of "sells" stands under that very skip at web\/[\w.]+:\d+, /);
});
for (const [what, item] of Object.entries({
  'a list with a name that holds other values': sized(LOOP('ALL'), { head: ["const ALL = ['Desk', 20];"] }),
  'a list with a name in the test that holds other values': sized(["const ALL = ['Desk', 20];", ...LOOP('ALL')]),
  'another value taken out of a list': sized(['const [size] = [20];', 'assert.equal(cart.size, size);']),
  'another value, and something else that cannot be told': sized(['const [desk] = till(shop);', 'assert.equal(cart.size, 20, desk);']),
  'something else that cannot be told': sized(['const [desk] = till(shop);', 'assert.equal(cart.total, desk);']),
})) test(`an answer frees a line where the test put back checks ${what}`, () => {
  assert.deepEqual(answered(item).off, []);
});
test('an answer frees a line where a name that a running test gives as well stands beside what is checked there', () => {
  const now = (...rows) => sized(rows, { start: over("test('lends', ({ page })", 'assert.equal(cart.size, 3);', 'assert.equal(cart.size, page);'), head: over("test('lends', ({ page })", 'assert.equal(cart.size, 3);', 'assert.equal(cart.size, page);') });
  assert.deepEqual(mayOf(now('assert.equal(cart.size, page);')), []);
  assert.deepEqual(mayOf(now('assert.equal(cart.size, desk);')), [`${JS}:14 assert . equal ( cart . size , desk )`]);
});
test('an answer opens no mute: a step of a harness in a loop over a list with a name, and none that holds other texts', () => {
  const by = (list) => driven(['for (const what of WORDS) {', '  wait(page, what);', '}'], { head: [`const WORDS = [${list}];`] });
  assert.match(answered(by("'Answer sent', 'Shop 3-4'")).off[0]?.unanswered ?? '', /^"wait \( page , 'Shop 3-4' \)" of "page 3" stands under that very skip/);
  assert.deepEqual(answered(by("'Answer sent', 'Read'")).off, []);
});
for (const [what, list, head, more] of [
  ['of another file', 'WORDS', "const { WORDS } = require('./helpers');", { [HELP]: ["export const WORDS = ['Answer sent', 'Read'];"] }], ['of an object', 'Object.values(WORDS)', "const WORDS = { one: 'Answer sent', two: 'Read' };"],
]) test(`an answer frees a line where the test put back drives the same harness in a loop over the values ${what}, which show`, () => {
  const item = (from) => driven([`for (const what of ${list}) {`, '  wait(page, what);', '}'], { head: [from(head)], ...(more && { [HELP]: more[HELP].map(from) }) });
  assert.deepEqual(answered(item((text) => text)).off, []);
  assert.match(answered(item((text) => text.replace('Read', 'Shop 3-4'))).off[0]?.unanswered ?? '', /^"wait \( page , 'Shop 3-4' \)" of "page 3" stands under that very skip/);
});
test('an answer opens no mute: a step of a harness in a loop over what is worked out', () => {
  const by = (what) => driven([`for (const what of [${what}]) {`, '  wait(page, what);', '}']);
  assert.deepEqual(mayOf(by("'gone'.split('').reverse().join('')"), 'page 3'), [`${JS}:28 wait ( page , what )`]);
  assert.deepEqual(mayOf(by("'gone'"), 'page 3'), []);
});

test('an answer opens no mute below a skip in the body of a test over a table of its file', () => {
  const each = (...rows) => ["for (const row of ['one']) {", "  test('the Dutch list', () => {", "    test.skip(true, 'why');", ...rows.map((row) => `    ${row}`), '  });', '}'];
  assert.match(answered(leaves(each('read();', 'waits(1);'), { main: each('read();') })).off[0]?.unanswered ?? '', /^"waits \( 1 \)" of "sells" stands under that very skip/);
});

// Playwright's `test.skip(true, '<reason>')` in a body is read as a test of its own, and what stands below it as what runs.
for (const how of ["test.skip(true, 'why');", "test.fixme(true, 'why');", "it.skip(true, 'why');", 'test.skip();', 'test.skip(true);']) test(`an answer opens no mute below ${how} in the body of the test put back`, () => {
  const put = (...rows) => over("test('the Dutch list', ()", how, ...rows);
  const { off, guarded } = answered(leaves(put('read();', 'waits(1);'), { main: put('read();') }));
  assert.deepEqual([off.length, guarded], [1, []]);
  assert.match(off[0].unanswered, /^"waits \( 1 \)" of "sells" stands under that very skip at web\/cart\.test\.js:9, /);
  assert.deepEqual(answered(leaves(put('read();', 'reads(two);'), { main: put('read();') })).off, [], 'another step there');
});

for (const [what, third] of [['is gone', ''], ['stands behind a condition', "if (till) wait(page, 'Shop 3-4');"], ['says another text', "if (till) wait(page, 'Till 3');"]])
  test(`an answer frees a line where the test put back drives the same harness, and a step of that ${what}`, () => {
    const { off, guarded } = answered(driven(["wait(page, 'Answer sent');"], { third }));
    assert.deepEqual(off, []);
    assert.deepEqual(guarded[0].answer.gone.map(({ title }) => title), ['counts', 'page 3']);
  });
