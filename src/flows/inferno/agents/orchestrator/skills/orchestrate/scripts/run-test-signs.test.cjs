'use strict';

// Whether a part of a step that a running test says no more comes back under a skip, in other words than it had (run-test-signs.cjs, by
// what run-test-went.cjs asks of it), and what a step in the words it had asks of the product and of what is there for the tests.

const assert = require('node:assert/strict');
const test = require('node:test');

const { JS, offOver } = require('./run-test-changes-fixture.cjs');
const { allOf, hiddenIn, signsOf, tellingIn, toldIn } = require('./run-test-signs.cjs');
const { saidIn } = require('./run-test-tokens.cjs');

const [HELP, CART, OTHER] = ['web/helpers.js', 'web/cart.js', 'web/desk.test.js'];
const over = (head, ...rows) => [`${head} => {`, ...rows.map((row) => `  ${row}`), '});'];
const sells = (...rows) => over("test('sells', async ()", 'opens(shop);', 'sells(one);', ...rows);
const two = (...rows) => over("test('sells two', async ()", 'opens(shop);', 'sells(one);', ...rows);
const ships = (...rows) => over("test('ships', async ()", 'ships(1);', ...rows);
const back = (...rows) => over("test.skip('the Dutch list', async ()", 'settle();', ...rows);
const PLAIN = "test('plain', () => { plain(); });";
const MAIN = [PLAIN, "test.skip('the Dutch list', () => { read(); });"];
const needs = (what, file = './helpers') => `const { ${what} } = require('${file}');`;
const off = (one) => offOver({ main: MAIN, ...one });

/** The test that is renamed did `was` and does `now`, and what is put back does `under`. */
const renamed = (was, now, under) => ({ start: [...sells(...was), PLAIN], now: [...two(...now), PLAIN, ...back(...under)] });
/** The same of a test that keeps its title, beside the one that is renamed. */
const kept = (was, now, under) => ({ start: [...sells('waits(1);'), ...ships(...was), PLAIN], now: [...two('waits(2);'), ...ships(...now), PLAIN, ...back(...under)] });
/** The same of a helper that the renamed test calls. */
const helped = (was, now, under) => {
  const helper = (rows) => ['async function dutch() {', ...rows.map((row) => `  ${row}`), '}', 'module.exports = { dutch };'];
  return { start: { [JS]: [needs('dutch'), ...sells('waits(1);', 'dutch();'), PLAIN], [HELP]: helper(was) }, now: { [JS]: [needs('dutch'), ...two('waits(2);', 'dutch();'), PLAIN, ...back(...under)], [HELP]: helper(now) } };
};
const both = (what, ...one) => [[`${what}, by the renamed test`, renamed(...one)], [`${what}, by a test that keeps its title`, kept(...one)], [`${what}, by a helper`, helped(...one)]];
/** The renamed test does the same beside another, and its file holds `then` and `since`. */
const beside = (then, since, was, now, under) => ({ start: [...then, ...sells(...was), PLAIN], now: [...since, ...two(...now), PLAIN, ...back(...under)] });

/** Another item took out the test that did `was`, beside tests that do `others` each, and one that is off and does `idle`. The test put back does `under`. */
const lost = (was, others, under, idle = []) => {
  const rest = [...others.flatMap((step, at) => over(`test('beside ${at}', ()`, step, `counts(${at});`)), ...idle.flatMap((step) => over("test.skip('off', ()", step)), PLAIN];
  return { main: [...ships(...was), ...rest, MAIN[1]], start: [...ships(...was), ...rest], since: [[rest, 'Item: b']], now: [...rest, ...back(...under)] };
};

const CAME = [
  ...both('a look by another matcher', ['expect(total()).toBe(5);'], ['total();'], ['expect(total()).toEqual(5);']),
  ...both('a look that says less now', ['expect(total()).toBe(5);'], ['expect(total()).toBeDefined();'], ['expect(total()).toEqual(5);']),
  ...both('a look that says the reverse now', ['expect(total()).toBe(5);'], ['expect(total()).not.toBeNull();'], ['expect(total()).toStrictEqual(5);']),
  ...both('a look at what calls nothing', ['expect(card.total).toBe(5);'], ['expect(card.total).toBeDefined();'], ['expect(card.total).toEqual(5);']),
  ...both('a look by a name of its own', ['expect(total(cart)).toBe(5);'], ['total(cart);'], ['const sum = total(cart);', 'assert.equal(sum, 5);']),
  ...both('a look by another kind of look', ['expect(total(cart)).toBe(5);'], ['expect(total(cart)).toBeGreaterThan(3);'], ['assert.equal(total(cart), 5);']),
  ...both('a list, by one of what it holds', ["expect(rows()).toEqual(['a', 'b']);"], ['expect(rows()).toBeTruthy();'], ["expect(rows()).toContain('a');"]),
  ...both('one of two looks, in one', ["expect(rows()).toContain('a');", "expect(rows()).toContain('b');"], ['rows();', 'rows();'], ["expect(rows()).toEqual(['a', 'b']);"]),
  ...both('a call that is given more', ["await clicks(page, 'Save');"], ["await clicks(page, 'Cancel');"], ["await clicks(page, 'Save', { force: later });"]),
  ...both('a call that is given something else beside it', ['pays(shop, 5);'], ['pays(shop, 6);'], ['pays(till, 5);']),
  ...both('a call that is given a name', ['pays(shop);'], ['pays(till);'], ['pays(shop, 5);']),
  ...both('a look that has no value', ["expect(button(page, 'Save')).toBeVisible();"], ["button(page, 'Save');"], ["expect(button(page, 'Save')).not.toBeVisible();"]),
  ...both('a call in a look, which gives a name its value now and is waited for no more', ['expect(await saves(two)).toBe(5);'], ['const sum = saves(two);', 'expect(sum).toBe(5);'], ['expect(await saves(till)).toBe(7);']),
  ...both('a look that is waited for no more', ["await expect(saves(one)).resolves.toBe('ok');"], ["expect(saves(two)).resolves.toBe('ok');"], ["await expect(saves(till)).resolves.toBe('ok');"]),
  ...both('a call on what stands in for it now', ['desk.pays(one);'], ['const fake = stub(desk);', 'fake.pays(one);'], ['desk.pays(one, 5);']),
  ...both('a call on a name, where another has it', ["expect(card.get('state')).toBe('paid');"], ["map.get('one');"], ["expect(card.get('state')).toEqual('paid');"]),
  ...both('a loop, by its values', ['waits(5);', 'waits(6);'], ['waits(3);', 'waits(3);'], ['for (const each of [5, 6]) waits(each);']),
  ...both('a list that a call gives, by its values', ['const rows = lists(2);', 'rows.forEach((row) => checks(row));'], ['const rows = lists(3);', 'rows.forEach((row) => checks(row));'], ['[1, 2].forEach((row) => checks(row));']),
  ...both('a list that a call gives, by the value it was given', ["const rows = picks('all');", 'rows.forEach((row) => checks(row));'], ["const rows = picks('none');", 'rows.forEach((row) => checks(row));'], ["picks('all').forEach((row) => checks(row, 1));"]),
  ...both('a common value, with all else the step said', ['expect(total(cart)).toBe(1);'], ['total(cart);'], ['expect(total(cart)).toEqual(1);']),
  ...both('a look at what a name was given', ['const sum = total(cart);', 'expect(sum).toBe(5);'], ['total(cart);'], ['expect(total(cart)).toEqual(5);']),
  ...both('a common value that a call was given, with all else', ['pays(shop, 1);'], ['pays(shop, 2);'], ['pays(shop, 1, later);']),
  ['a common value that a helper gives another one, as it did', ((held) => ({ start: { [JS]: [...sells('lands(1);'), PLAIN], [HELP]: held }, now: { [JS]: [needs('dutch'), ...two('lands(3);'), PLAIN, ...back('dutch();')], [HELP]: held } }))(['const on = () => lands(2);', 'const dutch = () => { if (on()) pins(1); };', 'module.exports = { dutch };'])],
  ['a value, by a helper that gave another one it before', ((held) => ({ start: { [JS]: [...sells('waits(5);'), PLAIN], [HELP]: held }, now: { [JS]: [needs('dutch'), ...two('waits(3);'), PLAIN, ...back('dutch();')], [HELP]: held } }))(['const lands = (one) => { waits(one); };', 'const dutch = () => { lands(5); };', 'module.exports = { dutch };'])],
  ...both('a field by the name that a function in the step is given', ['rows.map((card) => pays(desk.card, card));'], ['rows.map((card) => pays(desk.total, card));'], ['pays(desk.card, 5);']),
  ['a look, by a helper that is given the value', beside([], ['const checks = (sum) => { expect(total()).toBe(sum); };'], ['expect(total()).toBe(5);'], ['total();'], ['checks(5);'])],
  ['a look, by a helper of another file that is given the value', { start: [...sells('waits(5);'), PLAIN], now: { [JS]: [needs('checks'), ...two('waits(3);'), PLAIN, ...back('checks(5);')], [HELP]: ['const lands = (one) => { waits(one); };', 'const checks = (one) => { lands(one); };', 'module.exports = { checks };'] } }],
  ['a look that a function of the file has no more', beside(['const checks = (sum) => { expect(total()).toBe(sum); };'], ['const checks = (sum) => { total(); };'], ['checks(5);'], ['checks(5);', 'counts(1);'], ['expect(total()).toBe(6);'])],
  ['a list of the file, given another value', beside(['const rows = lists(2);'], ['const rows = lists(3);'], ['rows.forEach((row) => checks(row));'], ['counts(1);', 'rows.forEach((row) => checks(row));'], ['[1, 2].forEach((row) => checks(row));'])],
  ['a look at a value of the file, which a call gives for another value', beside(["const card = opens('till');"], ["const card = opens('shop');"], ['expect(card.total).toBe(5);'], ['counts(1);', 'expect(card.total).toBe(5);'], ["expect(opens('till').total).toEqual(5);"])],
  ['a look that a test another item took out had', lost(['expect(total(cart)).toBe(5);'], [], ['expect(total(cart)).toEqual(5);'])],
  ['a look that a test another item took out had, at what the tests beside it call as well', lost(['expect(total(cart)).toBe(5);'], ['total(1);', 'total(2);'], ['expect(total(cart)).toEqual(5);'])],
  ['a call of a test another item took out, given what a running test gives it behind a condition', lost(['clicks(page, 5);'], ['clicks(desk, 1);', 'clicks(till, 2);', 'if (till) clicks(page, 3);'], ['clicks(page, 7);'])],
  ...both('a value that a name in the same step is given', ['const want = 5;', 'expect(total(cart)).toBe(want);'], ['const want = 7;', 'expect(total(cart)).toBe(want);'], ['expect(total(cart)).toEqual(5);']),
  ['a call of a test another item took out, given what a test gives it that is off', lost(['clicks(page, 5);'], ['clicks(desk, 1);', 'clicks(till, 2);'], ['clicks(page, 7);'], ['clicks(page, 3);'])],
];

const STAYS = [
  ...both('a value of another call', ['clicks(5);'], ['clicks(6);'], ['settle(5);']),
  ...both('a common value of the same call', ['clicks(shop, 1);'], ['clicks(shop, 2);'], ['clicks(till, 1);']),
  ...both('a name the step has still', ['clicks(shop, 5);'], ['clicks(shop, 6);'], ['clicks(shop, 7);']),
  ...both('a value that what looks at the call says', ['expect(total(cart)).toBe(5);'], ['const sum = total(cart);', 'expect(sum).toBe(5);'], ['expect(total(cart)).toBe(7);']),
  ...both('a look, at another value and by another matcher', ['expect(total(cart)).toBe(5);'], ['total(cart);'], ['expect(total(cart)).toEqual(7);']),
  ...both('a look, at another value and by another kind of look', ['expect(total(cart)).toBe(5);'], ['total(cart);'], ['assert.equal(total(cart), 7);']),
  ...both('a look by the matcher it had, at another value of the same call', ['expect(total(cart)).toBe(5);'], ['total(cart);'], ['expect(total(cart)).toBe(7);']),
  ...both('the name of its own that a call is handed', ["await clicks(page, 'Save');"], ["await clicks(page, 'Cancel');"], ["await clicks(page, 'Back');"]),
  ...both('a look by the matcher it had, at another value', ["expect(names).toContain('one');"], ["expect(names).toContain('two');"], ["expect(names).toContain('three');"]),
  ...both('how a value is looked at that a name was given', ['const sum = await total(cart);', 'expect(sum).toBe(5);'], ['const sum = await total(cart);', 'expect(sum.state).toBe(5);'], ['expect(total(cart)).toBe(7);']),
  ...both('a value that what looks at a part of what the call gives says', ['expect(total(cart)).toBe(5);'], ['const { sum } = total(cart);', 'expect(sum).toBe(5);'], ['expect(total(cart)).toBe(7);']),
  ...both('a look that stands under a name of what a call gives', ['expect(await saves(two)).toBe(5);'], ['await saves(two);'], ['const sum = await saves(one);', 'expect(sum).toBe(7);']),
  ...both('a value of a look at another field by the same name', ['expect(rows.length).toBe(2);'], ['expect(rows.length).toBe(3);'], ['expect(lands.length).toBe(2);']),
  ...both('an await of a call that gives a name its value now', ['const card = saves(two);', 'expect(await saves(two)).toBe(5);'], ['const card = saves(two);', 'const sum = await saves(two);', 'expect(sum).toBe(5);'], ['const bill = await saves(two);', 'expect(bill).toBe(7);']),
  ...both('an await of what the test hands on now', ['await clicks(page, one);'], ['return clicks(page, two);'], ['await clicks(page, till);']),
  ...both('a look at a common value, by a name of its own at another', ['expect(total(cart)).toBe(1);'], ['total(cart);'], ['const sum = total(cart);', 'expect(sum).toBe(7);']),
  ['a look at what another running test looks at as well', { start: [...sells('expect(opens(one)).toBe(5);'), ...ships('expect(opens(one)).toBe(6);'), PLAIN], now: [...two(), ...ships('expect(opens(one)).toBe(6);'), PLAIN, ...back('const sum = opens(one);', 'expect(sum).toBe(7);')] }],
  ['a look of a test another item took out, which a helper had as well', ((held) => ({ main: { [JS]: [...ships('expect(total(cart)).toBe(5);'), ...MAIN], ...held }, start: { [JS]: [...ships('expect(total(cart)).toBe(5);'), PLAIN], ...held }, since: [[{ [JS]: [PLAIN], ...held }, 'Item: b']], now: { [JS]: [needs('dutch'), PLAIN, ...back('dutch();')], ...held } }))({ [HELP]: ['const dutch = () => { expect(total(cart)).toEqual(5); };', 'module.exports = { dutch };'] })],
  ...both('a look by the matcher it had, at a name of what the call gives', ['expect(total(cart)).toBe(5);'], ['expect(total(cart)).toEqual(5);'], ['const sum = total(cart);', 'expect(sum).toBe(7);']),
  ...both('a look at what a name was given, which is given more', ['expect(total(cart)).toBe(5);'], ['let sum = total(cart);', 'expect(sum).toBe(5);', 'sum = 2;'], ['expect(total(cart)).toEqual(5);']),
  ...both('a name of the loop the call stands in', ["for (const label of ['one']) {", '  clicks(page, label);', '}'], ["for (const label of ['one']) {", '  clicks(page, 1);', '}'], ["for (const label of ['two']) {", '  clicks(desk, label);', '}']),
  ['an await of a call that a running test makes as well', { start: [...sells('waits(1);', 'await lands(till);'), ...ships('await lands(desk);'), PLAIN], now: [...two('waits(1);'), ...ships('await lands(desk);'), PLAIN, ...back('await lands(desk);')] }],
  ['an await of a call on something that a running test makes as well', { start: [...sells('waits(1);', 'await page.lands(till);'), ...ships('await page.lands(desk);'), PLAIN], now: [...two('waits(1);'), ...ships('await page.lands(desk);'), PLAIN, ...back('await page.lands(desk);')] }],
  ['an await of what a test hands on now', { start: [...sells('waits(1);'), "test('ships', async () => { await clicks(page, one); });", PLAIN], now: [...two('waits(2);'), "test('ships', () => clicks(page, two));", PLAIN, ...back('await clicks(page, till);')] }],
  ['an await of a call that a function of the file makes, which the test put back waits for', beside(["const dutch = () => clicks(page, 'Back');"], ["const dutch = () => clicks(page, 'Back');"], ["await clicks(page, 'Save');"], ["clicks(page, 'Cancel');"], ['await dutch();'])],
  ['a call of a test another item took out, given what the tests beside it give it as well', lost(['clicks(page, 5);'], ['clicks(page, 1);', 'clicks(page, 2);'], ['clicks(page, 7);'])],
  ['a call of a test another item took out, of what a call gave it', lost(['const card = lands(9);', 'clicks(card);'], ['clicks(1);', 'clicks(2);'], ['clicks(7);'])],
  ['a look that one of two tests in its place has', { start: [...sells('waits(1);', 'expect(total(cart)).toBe(5);'), PLAIN], now: [...two('waits(1);', 'const sum = total(cart);', 'expect(sum).toBe(5);'), ...over("test('sells three', ()", 'opens(shop);', 'sells(one);', 'waits(1);', 'total(cart);'), PLAIN, ...back('expect(total(cart)).toEqual(5);')] }],
  ['a call on what a function is given, by a name that another file gives', beside(['const dutch = (card) => { card.clicks(5); };'], ['const dutch = (bill) => { bill.clicks(6); };', needs('card')], ['dutch(desk);'], ['dutch(desk);', 'counts(1);'], ['card.clicks(7);'])],
  ['the name that a function is given a value by, which another one has as well', beside(['const dutch = (label) => { clicks(page, label); };'], ['const dutch = (label) => { clicks(page, till); };', 'const lands = (label) => { clicks(page, label, 7); };'], ['dutch(5);'], ['dutch(5);', 'counts(1);'], ['lands(3);'])],
  ['the name that a helper is given its value by', { start: { [JS]: [needs('clicks'), ...sells("clicks(page, 'Save');"), PLAIN], [HELP]: ['const clicks = (page, label) => { presses(page, label); };', 'module.exports = { clicks };'] }, now: { [JS]: [needs('clicks'), ...two("clicks(page, 'Cancel');"), PLAIN, ...back("clicks(page, 'Back');")], [HELP]: ['const clicks = (page, label) => { presses(page, label, 3); };', 'module.exports = { clicks };'] } }],
];

for (const [what, one] of CAME) test(`a part of a step that a running test says no more came back: ${what}`, () => assert.equal(off(one).off.length, 1));
for (const [what, one] of STAYS) test(`what a running test says still did not come back: ${what}`, () => { const { off: at, said } = off(one); assert.deepEqual(at, [], said.join('\n')); });

/** The renamed test, which says `said` now, and one beside it say `row`, and `file`, by `spec`, that both take it of, held `was` and holds `is`. */
const taken = (row, was, is, { file = CART, spec = './cart', beside: others = {}, more = [], said = row, under = 'reads(desk);' } = {}) => {
  const state = (rows, held, ...under) => ({ ...others, [JS]: [needs('rowsOf', spec), ...rows, ...ships(row), PLAIN, ...under], [file]: held });
  return { main: { ...others, [JS]: MAIN, [file]: was }, start: state(sells(row, 'waits(1);'), was), now: state(two(said, ...more, 'waits(2);'), is, ...back(under)) };
};
const gives = (...rows) => ['function rowsOf(cart) {', ...rows.map((row) => `  ${row}`), '}', 'module.exports = { rowsOf };'];
const [WAS, IS, LOOP] = [gives('return cart.rows;'), gives('return sorted(cart.rows);'), 'for (const row of rowsOf(cart)) expect(row.id).toBe(1);'];
const ROWS = 'const dutch = (rows) => { for (const row of rows) checks(row); };';
/** A file that takes `rowsOf` of another. */
const takes = (spec) => [needs('rowsOf', spec), 'rowsOf(shop);'];

for (const [what, one] of [
  ['a loop over what it gives', taken(LOOP, WAS, IS)],
  ['a condition on what it gives', taken('if (rowsOf(cart)) expect(cart.id).toBe(1);', WAS, IS)],
  ['a loop over a value of it', taken(LOOP.replace('rowsOf(cart)', 'rowsOf'), ['const rowsOf = [1];', 'module.exports = { rowsOf };'], ['const rowsOf = [1, 2];', 'module.exports = { rowsOf };'])],
  ['a loop over what it gives, which more tests take than files of the product', taken(LOOP, WAS, IS, { beside: { 'web/till.js': takes('./cart'), [OTHER]: takes('./cart'), 'web/land.test.js': takes('./cart') } })],
  ['a loop over what it gives, which a file takes that another of the product takes', taken(LOOP, WAS, IS, { beside: { 'web/till.js': takes('./cart'), 'web/shop.js': takes('./till'), [OTHER]: takes('./cart') } })],
  ['a loop over what a folder of it gives', taken(LOOP, WAS, IS, { file: 'web/cart/index.js', spec: './cart' })],
  ['a loop over what it gives, which could fail as it may now', taken(LOOP, gives('if (!cart) throw none;', 'return cart.rows;'), gives('if (!cart) throw none;', 'return sorted(cart.rows);'))],
  ['what stands behind a condition on what it gives', taken('if (rowsOf(cart)) { checks(1); }', WAS, IS, { under: 'checks(2);' })],
  ['a loop of a function of the file over what it is given, by the name of a value there', ((own) => ({ main: { [JS]: MAIN, [CART]: own(1) }, start: { [JS]: [needs('rowsOf', './cart'), ROWS, ...sells('dutch(1);', 'waits(1);'), PLAIN], [CART]: own(1) }, now: { [JS]: [needs('rowsOf', './cart'), ROWS, ...two('dutch(1);', 'waits(2);'), PLAIN, ...back('reads(desk);')], [CART]: own(2) } }))((at) => [`const rows = lists(${at});`, ...WAS])],
  ['a step of a test that was off, behind a condition on what it gives', ((state) => ({ main: { [JS]: MAIN, [CART]: WAS }, start: state(sells('checks(1);'), WAS), now: state(two('checks(2);'), IS, ...back('reads(desk);')) }))((ran, held, ...under) => ({ [JS]: [needs('rowsOf', './cart'), ...ran, PLAIN, ...over("test.skip('off', ()", 'if (rowsOf(cart)) { checks(1); }'), ...under], [CART]: held }))],
  ['what stands behind a condition on what it gives, which is put back as well', taken('if (rowsOf(cart)) { checks(1); }', WAS, IS, { under: 'checks(1);' })],
  ['a condition that is new', taken('checks(cart);', WAS, IS, { more: ['if (rowsOf(cart)) counts(1);'] })],
  ['a condition that is new, on a function of its own file', beside(['const pays = (one) => one;'], ['const pays = (one) => one + 1;'], ['checks(1);'], ['checks(1);', 'if (pays(1)) counts(1);'], ['reads(1);'])],
]) test(`a step in the words it had is the reviewer's where the product does something else: ${what}`, () => { const { off: at, said } = off(one); assert.deepEqual(at, [], said.join('\n')); });

for (const [what, one] of [
  ['a file by the name of a helper', taken(LOOP, WAS, IS, { file: HELP, spec: './helpers' })],
  ['a file in a folder that is there for the tests', taken(LOOP, WAS, IS, { file: 'web/fixtures/cart.js', spec: './fixtures/cart' })],
  ['a file that only another test takes', taken(LOOP, WAS, IS, { file: 'web/rows.js', spec: './rows', beside: { [OTHER]: takes('./rows') } })],
  ['a folder that only tests take, and that says its own name', taken(LOOP, ["const own = './rows';", ...WAS], ["const own = './rows';", ...IS], { file: 'web/rows/index.js', spec: './rows', beside: { [OTHER]: takes('./rows') } })],
  ['a file that only tests take, and a list names', taken(LOOP, WAS, IS, { file: 'web/rows.js', spec: './rows', beside: { 'web/all.json': ['{ "file": "./rows" }'] } })],
  ['a file that only tests take, and that says its own name', taken(LOOP, ["const own = './rows';", ...WAS], ["const own = './rows';", ...IS], { file: 'web/rows.js', spec: './rows' })],
  ['a file that only such a file takes', taken(LOOP, WAS, IS, { file: 'web/rows.js', spec: './rows', beside: { 'web/lands.js': takes('./rows'), [OTHER]: takes('./lands') } })],
  ['a file of the product, which may skip a test now', taken(LOOP, WAS, gives('if (!cart) test.skip();', 'return cart.rows;'))],
  ['a value of the test file', beside(['const rows = [1];'], ['const rows = [];'], ['for (const row of rows) checks(row);'], ['for (const row of rows) checks(row);', 'waits(2);'], ['reads(1);'])],
  ['a file of the product, by a step that says something else', taken(LOOP, WAS, IS, { said: LOOP.replace('toBe(1)', 'toBe(2)') })],
]) test(`a step stops where what it asks is there for the tests and another now, or it is another itself: ${what}`, () => assert.equal(off(one).off.length, 1));

const stepOf = (said) => { const tokens = said.split(' '); return { ...saidIn(tokens), said: tokens, gives: [], waits: [], key: said }; };
/** What stands under a skip: a step that says `said`, with the names `hides` whose values do not show, and that alone runs `runs`. */
const underSkip = ([said, hides = [], ...runs]) => {
  const all = { far: allOf(runs.map(stepOf)), near: allOf(runs.map(stepOf)) };
  return { step: stepOf(said), hides, made: () => false, far: () => all };
};
const UNDER = [["later ( 'one' )"], ['shows ( 7 ) . checks'], ['checks ( kind )', ['kind']], ["opens ( 'Till' )"], ['checks ( kind )'], ['how . opens ( checks )', [], 'waits ( 5 )'], ['kind + kind', ['kind']],
  ['how . opens ( checks , 7 )', [], 'waits ( 5 )', 'waits ( 6 )'], ['how . looks ( checks )', [], 'waits ( 8 )'], ['checks ( { sum : 5 } )'], ["opens ( 'All' )"], ['later ( 9 )', ['kind']]].map(underSkip);
for (const [what, said, found] of [
  ['its values, by itself, by what it runs or by a name that shows none', 'checks ( 5 , 7 )', [1, 2, 4, 5, 7, 8, 9]],
  ['its values, or by a name of it beside one that shows none', "opens ( 'Sum' ) . kind + 'Till'", [2, 3, 4, 5, 6, 7, 10]],
  ['its values, or by any name that shows none where it says no name itself', '8 + 9', [2, 6, 8, 11]],
  ['a name of it, where no value went', 'land . checks', [1, 2, 4, 5, 7, 8, 9]],
  ['nothing', 'moors ( 1 )', []],
]) test(`what stands under a skip is held against a lost step in its order, and only where it may tell of it: by ${what}`, () => {
  const step = stepOf(said);
  const went = [...signsOf(step)].reverse();
  const some = tellingIn(UNDER, ({ hides }) => hides, () => {})(step, went);
  assert.deepEqual(some.map((each) => UNDER.indexOf(each)), found);
  // All that tells of it by any of those is there.
  const tells = went.flatMap((sign) => [[sign], went]).flatMap((some) => UNDER.filter((each) => toldIn(step, some, each, each.far(), () => some) ?? hiddenIn(step, some, each.step, each.hides)));
  assert.deepEqual([...new Set(tells)].filter((each) => !some.includes(each)), []);
});

test('lists of the same steps have one row of what they say, in whatever order they stand and however many were counted since', () => {
  const [one, two] = ['waits ( 5 )', 'waits ( 6 )'].map(stepOf);
  const row = allOf([one, two]);
  Array.from({ length: 100 }, (_, at) => allOf([stepOf(`counts ( ${at} )`)]));
  assert.equal(allOf([two, one, two]), row);
  assert.notEqual(allOf([two]), row);
});
