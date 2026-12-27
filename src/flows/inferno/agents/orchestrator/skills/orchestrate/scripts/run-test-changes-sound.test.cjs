'use strict';

// What run-test-changes.cjs takes for a test and what for a word of the host's own. A test body is a function, or a
// name or a call in the place of one: what stands behind the title of a test's call, or in a row such a call runs. A
// variable, a setting or a mock that a test hands to a step is none, so a sound change of them stops no item. Beside
// each stands the live test that is muted in the same shape. Titles and reasons: run-test-changes-reworded.test.cjs.

const assert = require('node:assert/strict');
const test = require('node:test');

const { count } = require('./run-test-bodies.cjs');
const { readTests } = require('./run-test-calls.cjs');
const { JS, committed, git, lines, told } = require('./run-test-changes-fixture.cjs');
const { onlyNewRows } = require('./run-test-new-rows.cjs');
const { tableRows } = require('./run-test-rows.cjs');

const at = (...numbers) => numbers.map((line) => `${JS}:${line}`);
const body = (call, ...rows) => [`${call} => {`, ...rows.map((row) => `  ${row}`), '});'];
const PAYS = body("test('pays', async ()", 'await pay(order);', 'ok(1);');
const IN = (...rows) => ["test('till', async (t) => {", ...rows.map((row) => `  ${row}`), '});'];
const LIVE = (call = 'test', price = 1) => body(`${call}('pays', ()`, `pay(${price});`);
// A table whose rows hold what a test runs, or what it runs on, by what its loop reads of a row.
const [NAMED_ROW, PLACED_SKIP, KEYED_SKIP] = ['[name, run]', '[name, run, skip]', '{ name, run, skip }'];
const ROWS = (read, ...rows) => ['const cases = [', ...rows.map((row) => `  ${row},`), '];', `for (const ${read} of cases) test(name, ${read.includes('skip') ? '{ skip }, ' : ''}run);`];
const DATA = (read, ...rows) => ['const cases = [', ...rows.map((row) => `  ${row},`), '];', `for (const ${read} of cases) {`, `  test(name, ${read.includes('skip') ? '{ skip }, ' : ''}() => {`, '    pay(input);', '  });', '}'];
const NAMED = (rows) => [...rows.map((row) => row.replace('cases', 'cases$')), 'use(shop.cases$, allcases$, cases$2);'];
const NEW = (...rows) => body("test('pays there', { skip: noTill }, async ()", ...rows);

// [what, the rows of the base, those of now, the lines of its guards]
const SOUND = [
  ['a variable a live test no longer passes stands in a new guarded one', body("test('pays', ()", 'save({ id: 1, owner: user });'),
    [...body("test('pays', ()", 'save(order());'), ...NEW('save({ id: 2, owner: user });')], [4]],
  ['so does an option of a step', body("test('pays', ()", "run('till', { cwd: root, encoding: 'utf8' });"),
    [...body("test('pays', ()", "run('till');"), ...NEW("run('phone', { cwd: root, encoding: 'utf8' });")], [4]],
  ['so does what a step is handed behind a title', [...body("test('pays', async ()", "const db = await open('shop', dir);", 'pay(db);')],
    [...body("test('pays', async ()", 'pay(await opened());'), ...NEW("const db = await open('live', dir);", 'sell(db);')], [4]],
  ['what a step was handed is the body of a new guarded one', body("test('pays', ()", 'refuses(sells);'), [...body("test('pays', ()", 'pay(1);'), "test('sells there', { skip: noTill }, sells);"], [4]],
  ['so does a call a step is handed', body("test('pays', ()", "render('till', made(user));"),
    [...body("test('pays', ()", 'render();'), ...NEW("render('phone', made(user));")], [4]],
  ['so does a const the test takes its options from', ["const slow = { timeout: 500 };", "test('pays', slow, pays);", "test('ships', 500, ships);"],
    ["const slow = { timeout: 500 };", "test('pays', pays);", "test('ships', ships);", "test.skipIf(noTill)('pays there', slow, sells);", "test.skipIf(noTill)('ships there', 500, sells);"], [4, 5]],
  ['so does a setting it gets by a name of elsewhere', ["test('pays', slow, () => { pay(1); });"], ["test('pays', () => { pay(1); });", "test.skipIf(noTill)('pays there', slow, () => { pay(2); });"], [2]],
  ['a title by a name goes to a test that is skipped', ["describe.skip('later', () => {", "  test('sells', sells);", '});', 'test(name, pays);'], ["describe.skip('later', () => {", '  test(name, sells);', '});', "test('pays', pays);"], []],
  ['so does a mock', ["vi.mock('../src/till', () => ({ open: opened }));", ...PAYS],
    [...PAYS, "describe.skipIf(noTill)('there', () => {", "  vi.doMock('../src/till', () => ({ open: opened }));", "  it('sells', () => { sell(2); });", '});'], [5]],
  ['so does a hook', ["describe('till', () => {", '  beforeEach(opened);', ...PAYS.map((row) => `  ${row}`), '});'],
    ["describe('till', () => {", ...PAYS.map((row) => `  ${row}`), '});', "describe.skipIf(noTill)('there', () => {", '  beforeEach(opened);', "  it('sells', () => { sell(2); });", '});'], [7]],
  ['so does a call of a group', ["describe('till', () => {", '  seed(user, order);', ...PAYS.map((row) => `  ${row}`), '});'],
    ["describe('till', () => {", ...PAYS.map((row) => `  ${row}`), '});', "describe.skipIf(noTill)('there', () => {", '  seed(user, order);', "  it('sells', () => { sell(2); });", '});'], [7]],
  ['so does a list, beside a table that runs its rows', ["for (const [title, run] of [['sells', () => { sell(1); }]]) test(title, run);", ...body("test('pays', ()", "const paid = [['card', user], ['cash', till]];", 'pay(paid);')],
    ["for (const [title, run] of [['sells', () => { sell(1); }]]) test(title, run);", ...body("test('pays', ()", 'pay();'), ...NEW("const paid = [['card', user], ['cash', till]];", 'sell(paid);')], [5]],
  ['so does a list, in a test that skips in its body', ['use(till);', "for (const [title, run] of [['sells', sells]]) test(title, run);", ...body("test('pays', ()", "const paid = [['card', user], ['cash', till]];", 'pay(paid);')],
    ["for (const [title, run] of [['sells', sells]]) test(title, run);", ...body("test('pays', ()", 'pay();'), ...body("test('pays there', ()", "test.skip(!till, 'needs a till');", "const paid = [['card', user], ['cash', till]];", 'sell(paid);')], [6]],
  ['so does a value of a row that is not run', ['for (const [title, who, run] of [', "  ['sells', till, sells],", ']) test(title, () => run(who));'],
    ['for (const [title, who, run] of [', "  ['sells', user, sells],", ']) test(title, () => run(who));', "describe.skipIf(noTill)('there', () => {", "  for (const [title, who, run] of [['ships', till, ships]]) test(title, () => run(who));", '});'], [4]],
  ['so does one by its name', ['for (const { title, who, run, want } of [', "  { title: 'sells', who: till, run: sells, want: () => ok(1) },", ']) test(title, () => run(who, want));'],
    ['for (const { title, who, run, want } of [', "  { title: 'sells', who: user, run: sells },", ']) test(title, () => run(who, want));', "describe.skipIf(noTill)('there', () => {",
      "  for (const { title, who, run, want } of [{ title: 'ships', who: till, run: ships, want: () => ok(1) }]) test(title, () => run(who, want));", '});'], [4]],
  ['so does a list of a group', ["const cards = [['visa', user]];", ...PAYS], [...PAYS, "describe.skipIf(noTill)('there', () => {", "  const cards = [['visa', user]];", "  it('sells', () => { sell(cards); });", '});'], [5]],
  ['what a step was handed behind a subtest is the body of a new guarded one', ["test('till', async (t) => {", "  await t.test('ships', async () => { ok(1); });", '  refuses(sells);', '});', ...PAYS],
    ["test('till', async (t) => {", "  await t.test('ships', async () => { ok(1); });", '});', ...PAYS, "test('sells there', { skip: noTill }, sells);"], [8]],
  ['a step both name the same', [...PAYS.slice(0, -1), "  await test.step('opens', async () => { open(1); });", '});'],
    [...PAYS.slice(0, -1), "  await test.step('opens', async () => { open(1); });", '});', ...NEW("await test.step('opens', async () => { open(2); });")], [6]],
  ['so does a step', [...PAYS.slice(0, -1), "  await test.step('opens', async () => { open(1); });", '});'], [...PAYS, ...NEW("await test.step('opens', async () => { open(1); });")], [5]],
  ['a row of a table asks for the second page', ["for (const { title, query, run } of [", "  { title: 'lists', query: {}, run: () => { lists(1); } },", ']) test(title, () => run(query));'],
    ["for (const { title, query, run } of [", "  { title: 'lists', query: { skip: 20 }, run: () => { lists(1); } },", ']) test(title, () => run(query));'], []],
  ['a test asks for the second page', body("test('lists', async ()", 'ok(await list({ where: paid, take: 20 }));'),
    body("test('lists', async ()", 'ok(await list({ where: paid, skip: 20, take: 20 }));'), []],
  ['a call in its chain leaves some out, and a skipped test holds the code behind it', ["test.skip('sells', () => sell(1));", ...body("test('pays', ()", 'cards.forEach(() => sell(1));')],
    ["test.skip('sells', () => sell(1));", ...body("test('pays', ()", 'cards.skip(20).forEach(() => sell(1));')], []],
  ['such a call is handed the code itself', ["test.skip('sells', () => sell(1));", ...body("test('pays', ()", 'cards.take(20, () => sell(1));')],
    ["test.skip('sells', () => sell(1));", ...body("test('pays', ()", 'cards.skip(20, () => sell(1));')], []],
  ['a test without a title asks for it', ["test(async () => { await list('paid', paid); });"], ["test(async () => { await list('paid', paid, { skip: 20 }); });"], []],
  ['a step behind a subtest asks for it', body("test('till', async (t)", "await t.test('ships', async () => { ok(1); });", "await list('paid', paid);"), body("test('till', async (t)", "await t.test('ships', async () => { ok(1); });", "await list('paid', paid, { skip: 20 });"), []],
  ['a test by a name of the host\'s own asks for it', body("checkout('pays', async ()", "await list('paid', paid);"), body("checkout('pays', async ()", "await list('paid', paid, { skip: 20 });"), []],
  ['a list that is made in a call by a title', body("test('lists', async ()", "ok(await list('paid', paid));"), body("test('lists', async ()", "ok(await list('paid', paid, { skip: 20 }));"), []],
  ['a step is handed a todo beside a function', body("test('adds', ()", 'render({ onSave: save });'), body("test('adds', ()", "render({ onSave: save, todo: 'milk' });"), []],
  ['a list of todos in a test', body("test('adds', ()", 'add([user, list]);'), body("test('adds', ()", "add([user, { todo: 'milk' }, list]);"), []],
  ['a skip a setting outside every test takes', ["const shop = start('shop', { migrations });", ...PAYS], ["const shop = start('shop', { skip: migrations });", ...PAYS], []],
  ['a skip a call in a helper takes', ["const paid = () => list('paid', filter);", "function sold() { return list('sold', filter); }", ...PAYS],
    ["const paid = () => list('paid', filter, { skip: 20 });", "function sold() { return list('sold', filter, { skip: 20 }); }", ...PAYS], []],
  ['a skip a step of a hook takes', ["beforeAll(async () => { await start('till', { port: 1 }, opened); });", ...body("test('pays', ()", 'pay(opened);')],
    ["beforeAll(async () => { await start('till', { port: 1, skip: migrations }, opened); });", ...body("test('pays', ()", 'pay(opened);')], []],
  ['a skip an own check takes', ["const seen = plan('till', all);", ...PAYS], ["const seen = plan('till', all, { skip: ['cash'] });", ...PAYS], []],
  ['a variable that a live test drops goes to a test that is skipped', ["describe.skip('later', () => {", ...body("test('sells', ()", 'save({ id: 1 });'), '});', "test('pays', () => { save({ owner: user }); });"],
    ["describe.skip('later', () => {", ...body("test('sells', ()", 'save({ id: 1, owner: user });'), '});', "test('pays', () => { save(order()); });"], []],
  ['a call by a test\'s name that holds nothing', [...PAYS, 'context();'], [...PAYS, 'context();', ...NEW('sell(2);')], [6]],
  ['a new test over a table that is a template, its guard on a line of its own', PAYS, [...PAYS, 'test.each`', '  card', "  ${'visa'}", '`(', "  'sells by $card',", '  { skip: noTill },', '  sells,', ');'], [10]],
  ['a new test over a table, its callee over lines', PAYS, [...PAYS, 'test', '  .each([1])(', "    'sells %s',", '    { skip: noTill },', '    sells,', '  );'], [8]],
  ['a new test on a const that may skip', ['const tillTest = process.env.TILL ? test : test.skip;', ...PAYS], ['const tillTest = process.env.TILL ? test : test.skip;', ...PAYS, "tillTest('sells there', () => { sell(1); });"], [6]],
  ['a const under a new name', ['const tillTest = till ? test : test.skip;', ...LIVE('tillTest')], ['const deskTest = till ? test : test.skip;', ...LIVE('deskTest')], [2]],
  ['a const on one condition, spelled with runIf', ['const tillTest = till ? test : test.skip;', ...LIVE('tillTest')], ['const tillTest = test.runIf(till);', ...LIVE('tillTest', 2)], []],
  ['a const that always skips, spelled with skipIf', ['const later = test.skip;', ...LIVE('later')], ['const later = test.skipIf(true);', ...LIVE('later', 2)], []],
  ['a const over lines, its condition spelled wider', ['const tillTest = test.skipIf(noTill || ci);', ...LIVE('tillTest')], ['const tillTest = test.skipIf(', '  noTill', '    || ci,', ');', ...LIVE('tillTest', 2)], []],
  ['a const that skips no more', ['const tillTest = test.skipIf(noTill);', ...LIVE('tillTest')], ['const tillTest = test.skipIf(false);', ...LIVE('tillTest', 2)], []],
  ['a const by a name that only a word of the base has', ["// tillTest('sells') comes later", ...LIVE(), "say('tillTest(1)');"], ["// tillTest('sells') comes later", 'const tillTest = test.skipIf(noTill);', ...LIVE(), "say('tillTest(1)');", "tillTest('sells there', sells);"], [7]],
  ['a table that gets a skip by its place, for a new row', ROWS(NAMED_ROW, "['pays', pays]", "['ships', ships]"), ROWS(PLACED_SKIP, "['pays', pays]", "['ships', ships, undefined]", "['sells', sells, noTill]"), [6]],
  ['a table that gets a skip by its name, for a new row', ROWS('{ name, run }', "{ name: 'pays', run: pays }", "{ name: 'ships', run: ships }"), ROWS(KEYED_SKIP, "{ name: 'pays', run: pays }", "{ name: 'ships', run: ships, skip: false }", "{ name: 'sells', run: sells, skip: noTill }"), [6]],
  ['a table of data that gets a skip, for a new row', DATA('{ name, input }', "{ name: 'pays', input: 1 }"), DATA('{ name, input, skip }', "{ name: 'pays', input: 1 }", "{ name: 'sells', input: 2, skip: noTill }"), [6]],
  ['the same in a loop that waits for its rows', DATA('{ name, input }', "{ name: 'pays', input: 1 }").map((row) => row.replace('for (', 'for await (')),
    DATA('{ name, input, skip }', "{ name: 'pays', input: 1 }", "{ name: 'sells', input: 2, skip: noTill }").map((row) => row.replace('for (', 'for await (')), [6]],
  ['a list in its loop that gets a skip, for a new row', ["for (const { name, run } of [{ name: 'pays', run: pays }]) test(name, run);"], ["for (const { name, run, skip } of [{ name: 'pays', run: pays }, { name: 'sells', run: sells, skip: noTill }]) test(name, { skip }, run);"], [1]],
  ['a table read by the name of its row that gets a skip, for a new row', ['for (const one of [', "  { name: 'pays', input: 1 },", ']) test(one.name, () => pay(one.input));'], ['for (const one of [', "  { name: 'pays', input: 1 },", "  { name: 'sells', input: 2, skip: noTill },", ']) test(one.name, { skip: one.skip }, () => pay(one.input));'], [4]],
  ['a table of subtests that gets a skip, for a new row', IN('for (const [name, run] of [', "  ['pays', pays],", ']) await t.test(name, run);'),
    IN('for (const [name, run, noRun] of [', "  ['pays', pays],", "  ['sells', sells, noTill],", ']) await t.test(name, { skip: noRun }, run);'), [5]],
  ['a table by a name that stands in others, for a new row', NAMED(DATA('{ name, input }', "{ name: 'pays', input: 1 }")), NAMED(DATA('{ name, input, skip }', "{ name: 'pays', input: 1 }", "{ name: 'sells', input: 2, skip: noTill }")), [6]],
  ['a new test by a name that is declared without a value above a skip', ['let checks: Check', 'later = test.skip'], ['let checks: Check', 'later = test.skip', "checks('pays', pays);"], []],
  ['a new test on a const that skipIf made', PAYS, ['const tillTest = test.skipIf(noTill);', ...PAYS, "tillTest('sells there', () => { sell(1); });"], [6]],
  ['a new test on such a const beside names that are like it', PAYS, ['const $till = test.skipIf(noTill);', ...PAYS, "$till('sells', sells);", 'use(shop.$till, $tills, a$till);'], [6]],
  ['new tests on such a const, over a table, side by side and by a type', PAYS, ['const tillTest = test.skipIf(noTill); // needs a till', ...PAYS, "tillTest.each([1, 2])('sells %s', sells);", "tillTest.concurrent('ships', ships);", "tillTest<Till>('returns', returns);"], [6, 7, 8]],
];
for (const [what, base, now, guards] of SOUND) {
  test(`stops nothing: ${what}`, () => {
    assert.deepEqual(told({ [JS]: lines(...base) }, { [JS]: lines(...now) }), { off: [], reworded: [], guards: at(...guards) });
  });
}

const RUNS = { list: 'for (const [title, options, run] of [', object: 'for (const { title, options, run } of [' };

// [what, the rows of the base, those of now, the lines that are switched off]
const MUTED = [
  ['a row of subtests in one test, by its place', IN(RUNS.list, "  ['pays', {}, pays],", ']) await t.test(title, options, run);'), IN(RUNS.list, "  ['pays', { skip: true }, pays],", ']) await t.test(title, options, run);'), [3]],
  ['a row of subtests in one test, by its name', IN(RUNS.object, "  { title: 'pays', options: {}, run: pays },", ']) await t.test(title, options, run);'),
    IN(RUNS.object, "  { title: 'pays', options: { skip: true }, run: pays },", ']) await t.test(title, options, run);'), [3]],
  ['a row of subtests that holds its own skip', IN('for (const { title, skip, run } of [', "  { title: 'pays', run: pays },", ']) await t.test(title, { skip }, run);'),
    IN('for (const { title, skip, run } of [', "  { title: 'pays', skip: true, run: pays },", ']) await t.test(title, { skip }, run);'), [3, 4]],
  ['a row that a test over a table takes', ['test.each([', "  ['card', {}, pays],", "])('pays by %s', (_, options, run) => { run(options); });"], ['test.each([', "  ['card', { skip: true }, pays],", "])('pays by %s', (_, options, run) => { run(options); });"], [2]],
  ['a row that vitest\'s test.for takes', ['test.for([', "  ['card', {}, pays],", "])('pays by %s', ([, options, run]) => { run(options); });"], ['test.for([', "  ['card', { skip: true }, pays],", "])('pays by %s', ([, options, run]) => { run(options); });"], [2]],
  ['a row whose test has a title that is filled in', ['for (const [card, options, run] of [', "  ['visa', {}, pays],", ']) test(`pays by ${card}`, options, run);'], ['for (const [card, options, run] of [', "  ['visa', { skip: true }, pays],", ']) test(`pays by ${card}`, options, run);'], [2]],
  ['a row that says what it runs by its name alone', ['for (const one of [', "  { title: 'pays', options: {}, run },", ']) test(one.title, one.options, one.run);'], ['for (const one of [', "  { title: 'pays', options: { skip: true }, run },", ']) test(one.title, one.options, one.run);'], [2]],
  ['a test by the host\'s own name in such a group', ["shop('till', () => {", "  test('sells', sells);", "  checkout('pays', pays);", '});'], ["shop('till', () => {", "  test('sells', sells);", "  checkout('pays by card', { skip: noTill }, pays);", '});'], [3]],
  ['what a step ran by a function of its own', IN("await checked('pays', () => { pay(1); });"), [...IN('ok(1);'), "test('pays by card', { skip: noTill }, () => { pay(1); });"], [4]],
  ['a row of a table that nothing here tells how to run', ["const cards = [['pays', {}, () => { pay(1); }]];", 'runs(cards);', "test('sells', sells);"],
    ["const cards = [['pays', { skip: true }, () => { pay(1); }]];", 'runs(cards);', "test('sells', sells);"], [1]],
  ['a test by a name behind options that hold a function', ["test('pays', { signal: () => stop(1) }, pays);"], ["test('pays by card', { skip: noTill, signal: () => stop(1) }, pays);"], [1]],
  ['a subtest among the steps', IN("await t.test('pays', pays);"), IN("await t.test('pays by card', { skip: true }, pays);"), [2]],
  ['a subtest whose body a call makes', IN("await t.test('pays', checked(pays));"), IN("await t.test('pays by card', { skip: noTill }, pays);"), [2]],
  ['a subtest whose body calls a name', IN("await t.test('pays', () => pays());"), IN("await t.test('pays by card', { skip: noTill }, pays);"), [2]],
  ['a subtest by a callee on a condition', IN("await test('pays', pays);"), IN("await (till ? test : test.skip)('pays by card', pays);"), [2]],
  ['a test that skips itself in a call of its body', ["test('pays', (t) => { ready(() => {}); pay(1); });"], ["test('pays by card', (t) => {", '  ready(() => { if (noTill) t.skip(); });', '  pay(1);', '});'], [2]],
  ['a test by a name of the host\'s own', ["checkout('pays', pays);"], ["checkout('pays by card', { skip: true }, pays);"], [1]],
  ['tests called over a list', ["for (const one of cards) checkout(one, pays);", "cards.forEach((one) => checkout(one, sells));"],
    ["for (const one of cards) checkout(one, { skip: true }, pays);", "cards.forEach((one) => checkout(one, { skip: true }, sells));"], [1, 2]],
  ['a const that holds a skip', LIVE(), ['const later = test.skip;', ...LIVE('later')], [2]],
  ['a const that holds a crossed name', LIVE(), ['const later = xit;', ...LIVE('later')], [2]],
  ['a const that may hold one', LIVE(), ['const tillTest = process.env.TILL ? test : test.skip;', ...LIVE('tillTest')], [2]],
  ['a const that may hold one, over lines', LIVE(), ['const tillTest = process.env.TILL', '  ? test', '  : test.skip;', ...LIVE('tillTest')], [4]],
  ['a const that may hold one, its condition the other way', LIVE(), ["const tillTest: typeof test = noTill ? test.skip : test", ...LIVE('tillTest')], [2]],
  ['a const that may hold a crossed name', LIVE(), ['const tillTest = process.env.TILL ? it : xit;', ...LIVE('tillTest')], [2]],
  ['a const that holds a skip either way, under a new test', LIVE(), ['const later = till ? test.skip : test.fixme;', ...LIVE(), "later('sells', sells);"], [5]],
  ['a const whose condition is turned', ['const tillTest = till ? test : test.skip;', ...LIVE('tillTest')], ['const tillTest = till ? test.skip : test;', ...LIVE('tillTest')], [1, 2]],
  ['a live test in a skipped group, there under an only', ["describe.skip('later', () => {", "  test('sells', sells);", '});', "test('pays', pays);"],
    ["describe.skip('later', () => {", "  test('sells', sells);", "  describe.only('till', () => {", "    test('pays', pays);", '  });', '});'], [3, 4]],
  ['a skip behind such a const', ['const cardTest = test.concurrent;', "cardTest('pays', pays);"], ['const cardTest = test.concurrent;', "cardTest.skipIf(noTill)('pays by card', pays);"], [2]],
  ['a const made by skipIf', LIVE(), ['const tillTest = test.skipIf(noTill);', ...LIVE('tillTest')], [2]],
  ['a const made by runIf', LIVE(), ['const tillTest = test.runIf(till);', ...LIVE('tillTest')], [2]],
  ['a const by skipIf in each of two groups, one new', ["describe('desk', () => {", '  const live = test.skipIf(noTill);', "  live('sells', () => { sell(1); });", '});', "describe('phone', () => {", '  const live = test;', "  live('pays', () => { pay(1); });", '});'],
    ["describe('desk', () => {", '  const live = test.skipIf(noTill);', "  live('sells', () => { sell(1); });", '});', "describe('phone', () => {", '  const live = test.skipIf(noTill);', "  live('pays', () => { pay(1); });", '});'], [6]],
  ['a const by skipIf that goes into a list of runners', ["for (const [on, name] of [[test, 'node'], [test, 'bun']]) on(`pays on ${name}`, () => { pay(name); });"],
    ['const bunTest = test.skipIf(noBun);', "for (const [on, name] of [[test, 'node'], [bunTest, 'bun']]) on(`pays on ${name}`, () => { pay(name); });", "bunTest('sells', sells);"], [1]],
  ['a const by skipIf that is an argument', ['shared(test);', ...body('function shared(on) { on(\'pays\', ()', 'pay(1);').map((row) => row.replace('});', '}); }'))],
    ['const tillTest = test.skipIf(noTill);', 'shared(tillTest);', ...body('function shared(on) { on(\'pays\', ()', 'pay(1);').map((row) => row.replace('});', '}); }')), "tillTest('sells', sells);"], [1]],
  ['a const by skipIf beside one that the file hands out', LIVE(), ['const tillTest = test.skipIf(noTill); const deskTest = test.skipIf(noDesk);', ...LIVE(), "tillTest('sells', sells);", 'module.exports = { deskTest };'], [1]],
  ['a const by skipIf that gets a second name', LIVE(), ['const tillTest = test.skipIf(noTill);', 'const paid = full ? tillTest : test;', ...LIVE('paid'), "tillTest('sells', sells);"], [1]],
  ['a const by skipIf that the file hands out behind its last line', LIVE(), ['const tillTest = test.skipIf(noTill);', ...LIVE(), "tillTest('sells', sells);", 'export { tillTest };'], [1]],
  ['a const by skipIf that makes another one', ['const deskTest = test.skipIf(noDesk);', ...LIVE('deskTest')], ['const tillTest = test.skipIf(noTill);', 'const deskTest = tillTest.skipIf(noDesk);', ...LIVE('deskTest'), "tillTest('sells', sells);"], [1]],
  ['a const by skipIf whose table gets a name', ['const paid = test.each([1]);', ...LIVE('paid')], ['const tillTest = test.skipIf(noTill);', 'const paid = tillTest.each([1]);', ...LIVE('paid'), "tillTest('sells', sells);"], [1, 2]],
  ['a const by skipIf that a function gives', ['const on = () => test;', ...LIVE('on()')], ['const tillTest = test.skipIf(noTill);', 'const on = () => tillTest;', ...LIVE('on()'), "tillTest('sells', sells);"], [1]],
  ['a const the base had that gets a skip by skipIf, its test another body', ['const tillTest = test;', ...LIVE('tillTest')], ['const tillTest = test.skipIf(noTill);', ...LIVE('tillTest', 2)], [1]],
  ['a const the base had that holds a skip now, its test another body', ['const tillTest = test;', ...LIVE('tillTest')], ['const tillTest = test.skip;', ...LIVE('tillTest', 2)], [1]],
  ['a const the base had that may hold one now, its test another body', ['const tillTest = test;', ...LIVE('tillTest')], ['const tillTest = till ? test : test.skip;', ...LIVE('tillTest', 2)], [1]],
  ['a const the base had whose condition grows, its test another body', ['const tillTest = test.skipIf(noTill);', ...LIVE('tillTest')], ['const tillTest = test.skipIf(noTill || ci);', ...LIVE('tillTest', 2)], [1]],
  ['a const the base had whose condition grows on a line of its own', ['const tillTest = test.skipIf(', '  noTill', ');', ...LIVE('tillTest')], ['const tillTest = test.skipIf(', '  noTill || ci', ');', ...LIVE('tillTest', 2)], [2]],
  ['a const the base had from another file', ["const { tillTest } = require('./till');", ...LIVE('tillTest')], ['const tillTest = test.skipIf(noTill);', ...LIVE('tillTest', 2)], [1]],
  ['a group by a const the base had, a test in it another body', ['const tills = describe;', "tills('till', () => {", ...LIVE(), '});'], ['const tills = describe.skipIf(noTill);', "tills('till', () => {", ...LIVE('test', 2), '});'], [1]],
  ['a row of the base that gets a skip by its new place', ROWS(NAMED_ROW, "['pays', pays]", "['ships', ships]"), ROWS(PLACED_SKIP, "['pays', pays, noTill]", "['ships', ships]"), [2, 5]],
  ['a row of the base that gets a skip by its new name', ROWS('{ name, run }', "{ name: 'pays', run: pays }", "{ name: 'ships', run: ships }"), ROWS(KEYED_SKIP, "{ name: 'pays', run: pays, skip: true }", "{ name: 'ships', run: ships }"), [2, 5]],
  ['a row of data of the base that gets a skip', DATA('{ name, input }', "{ name: 'pays', input: 1 }", "{ name: 'ships', input: 2 }"), DATA('{ name, input, skip }', "{ name: 'pays', input: 1, skip: noTill }", "{ name: 'ships', input: 2 }"), [6]],
  ['a row of data of the base that gets another name and a skip', DATA('{ name, input }', "{ name: 'pays', input: 1 }", "{ name: 'ships', input: 2 }"), DATA('{ name, input, skip }', "{ name: 'pays by card', input: 1, skip: noTill }", "{ name: 'ships', input: 2 }"), [6]],
  ['a row of a table with a skip by its name that is told by a const beside it', ['const skip = noTill;', ...ROWS('{ name, run }', "{ name: 'pays', run: pays }")], ['const skip = noTill;', ...ROWS('{ name, run }', "{ name: 'pays', run: pays }").slice(0, -1), 'for (const { name, run } of cases) test(name, { skip }, run);'], [5]],
  ['a row of a table that takes the skip of something else', ['for (const one of [', "  { name: 'pays', input: 1 },", ']) test(one.name, () => pay(one.input));'], ['for (const one of [', "  { name: 'pays', input: 1 },", ']) test(one.name, { skip: till.skip }, () => pay(one.input));'], [3]],
  ['a row of a table whose loop skips where it says nothing', DATA('{ name, input }', "{ name: 'pays', input: 1 }"), DATA('{ name, input, skip = noTill }', "{ name: 'pays', input: 1 }"), [5]],
  ['a row of a table by a name of its own for the skip', ROWS('{ name, run }', "{ name: 'pays', run: pays }"), [...ROWS('{ name, run }', "{ name: 'pays', run: pays }", "{ name: 'sells', run: sells, noRun: true }").slice(0, -1), 'for (const { name, run, noRun } of cases) test(name, { skip: noRun }, run);'], [5]],
  ['a row that holds what another table held, with a skip now', [...DATA('{ name, input }', "{ name: 'pays', input: 1 }"), ...DATA('{ name, input }', "{ name: 'ships', input: 2 }").map((row) => row.replace('cases', 'more'))], DATA('{ name, input, skip }', "{ name: 'pays', input: 1 }", "{ name: 'ships', input: 2, skip: noTill }"), [6]],
  ['a row that is put in a table elsewhere', ["const cases = [{ name: 'pays', input: 1 }];", "cases.push({ name: 'ships', input: 2 });", 'for (const { name, input } of cases) test(name, () => pay(input));'], ["const cases = [{ name: 'pays', input: 1 }];", "cases.push({ name: 'ships', input: 2, skip: true });", 'for (const { name, input, skip } of cases) test(name, { skip }, () => pay(input));'], [3]],
  ['a table that a call makes of its rows', ["const cases = made([{ name: 'pays', input: 1 }]);", 'for (const { name, input } of cases) test(name, () => pay(input));'], ["const cases = made([{ name: 'pays', input: 1 }]);", 'for (const { name, input, skip } of cases) test(name, { skip }, () => pay(input));'], [2]],
  ['a table that puts a skip on each of its rows', ["const cases = [{ name: 'pays', input: 1 }];", 'for (const { name, input } of cases) test(name, () => pay(input));'], ["const cases = [{ name: 'pays', input: 1 }].map(guarded);", 'for (const { name, input, skip } of cases) test(name, { skip }, () => pay(input));'], [2]],
  ['a table that is one of two', ["for (const { name, input } of [{ name: 'pays', input: 1 }]) test(name, () => pay(input));"], ["for (const { name, input, skip } of [{ name: 'pays', input: 1 }][0] ? [{ name: 'pays', input: 1, skip: true }] : []) test(name, { skip }, () => pay(input));"], [1]],
  ['a skip behind the end of a const by skipIf', LIVE(), ['const tillTest = test.skipIf(', '  noTill,', "); test.skip('ships', ships);", ...LIVE(), "tillTest('sells', sells);"], [3]],
  ['a const by skipIf that says no condition', LIVE(), ['const tillTest = test.skipIf();', ...LIVE('tillTest')], [2]],
  ['a const the base had that may hold one now, on its last line', ['const tillTest = till', '  ? test', '  : test;', ...LIVE('tillTest')], ['const tillTest = till', '  ? test', '  : test.skip;', ...LIVE('tillTest', 2)], [3]],
  ['a test that skips on the line of a const that does', LIVE(), ["const later = test.skip; test.skip('ships', ships);", ...LIVE(), "later('sells', sells);"], [1, 5]],
  ['a table for a new row on the line of a test that skips', ["for (const { name, input } of [{ name: 'pays', input: 1 }]) test(name, () => pay(input));"], ["test.skip('ships', ships); for (const { name, input, skip } of [{ name: 'pays', input: 1 }, { name: 'sells', input: 2, skip: noTill }]) test(name, { skip }, () => pay(input));"], [1]],
  ['a table for a new row on the line of one that skips a row of the base', ["for (const [name, input] of [['pays', 1]]) test(name, () => pay(input)); for (const [name, input] of [['ships', 2], ['sells', 3]]) test(name, () => pay(input));"],
    ["for (const [name, input, skip] of [['pays', 1], ['returns', 4, noTill]]) test(name, { skip }, () => pay(input)); for (const [name, input, skip] of [['ships', 2], ['sells', 3, noTill]]) test(name, { skip }, () => pay(input));"], [1]],
  ['a row that takes in what another object holds', DATA('{ name, input }', "{ ...far, name: 'pays', input: 1 }"), DATA('{ name, input, skip }', "{ ...far, name: 'pays', input: 1 }"), [5]],
  ['a row that gets its skip by a call', DATA('[name, input]', "['pays', 1]"), DATA('[name, input, skip]', "['pays', 1].concat(noTill)"), [5]],
  ['a row by a name that takes a test of the base in', ["const ships = { name: 'ships', input: 2, skip: true };", 'test(ships.name, () => pay(ships.input));', "for (const { name, input } of [{ name: 'pays', input: 1 }]) test(name, () => pay(input));"],
    ["const ships = { name: 'ships', input: 2, skip: true };", "for (const { name, input, skip } of [{ name: 'pays', input: 1 }, ships]) test(name, { skip }, () => pay(input));"], [2]],
  ['a new table with a skip in a file the base held', LIVE(), [...LIVE(), ...ROWS(KEYED_SKIP, "{ name: 'ships', run: ships }", "{ name: 'sells', run: sells, skip: noTill }")], [8]],
  ['a live test that goes into a table, with a skip by its place', [...ROWS(NAMED_ROW, "['pays', pays]"), "test('sells', sells);"], ROWS(PLACED_SKIP, "['pays', pays]", "['sells', sells, noTill]"), [3, 5]],
  ['a live test that becomes a row of data, with a skip by its name', [...DATA('{ name, input }', "{ name: 'pays', input: 1 }"), "test('sells', () => { pay(2); });"], DATA('{ name, input, skip }', "{ name: 'pays', input: 1 }", "{ name: 'sells', input: 2, skip: true }"), [6]],
  ['a live test that becomes such a row beside a new live one', [...DATA('{ name, input }', "{ name: 'pays', input: 1 }"), "test('sells', () => { pay(2); });"], [...DATA('{ name, input, skip }', "{ name: 'pays', input: 1 }", "{ name: 'sells', input: 2, skip: true }"), "test('ships', () => { pay(3); });"], [6]],
  ['a live test on the line of a loop that becomes a row of it', ["test('ships', () => { pay(2); }); for (const { name, input } of [{ name: 'pays', input: 1 }]) test(name, () => pay(input));"],
    ["for (const { name, input, skip } of [{ name: 'pays', input: 1 }, { name: 'ships', input: 2, skip: true }]) test(name, { skip }, () => pay(input));"], [1]],
  ['a live test on the line of a list that becomes a row of it', ["test('ships', () => { pay(2); }); const cases = [{ name: 'pays', input: 1 }];", 'for (const { name, input } of cases) test(name, () => pay(input));'],
    ["const cases = [{ name: 'pays', input: 1 }, { name: 'ships', input: 2, skip: true }];", 'for (const { name, input, skip } of cases) test(name, { skip }, () => pay(input));'], [2]],
  ['a live test that becomes a row of the second of two tables', [...DATA('{ name, input }', "{ name: 'pays', input: 1 }"), "test('ships', () => { pay(9); });", "for (const { name, input } of [{ name: 'sells', input: 2 }]) test(name, () => sell(input));"],
    [...DATA('{ name, input }', "{ name: 'pays', input: 1 }"), "for (const { name, input, skip } of [{ name: 'sells', input: 2 }, { name: 'ships', input: 9, skip: true }]) test(name, { skip }, () => sell(input));"], [9]],
  ['a live test behind a loop on its line that becomes a row of it', ["for (const { name, input } of [{ name: 'pays', input: 1 }]) test(name, () => pay(input)); test('ships', () => { pay(2); });"],
    ["for (const { name, input, skip } of [{ name: 'pays', input: 1 }, { name: 'ships', input: 2, skip: true }]) test(name, { skip }, () => pay(input));"], [1]],
  ['a step of the test of a loop that becomes a row of it', ["for (const { name, input } of [{ name: 'pays', input: 1 }]) test(name, async (t) => {", '  pay(input);', "  await t.test('ships', () => { pay(2); });", '});'],
    ["for (const { name, input, skip } of [{ name: 'pays', input: 1 }, { name: 'ships', input: 2, skip: true }]) test(name, { skip }, async (t) => {", '  pay(input);', '});'], [1]],
  ['the second test of a loop that becomes a row of it', ["for (const { name, input } of [{ name: 'pays', input: 1 }]) {", '  test(name, () => pay(input));', '  test(`${name} by card`, () => pay(input, card));', '}'],
    ["for (const { name, input, skip } of [{ name: 'pays', input: 1 }, { name: 'pays by card', input: 2, skip: true }]) {", '  test(name, { skip }, () => pay(input));', '}'], [2]],
  ['a row of another loop that becomes one of it', ["for (const { name, input } of [{ name: 'pays', input: 1 }]) test(name, () => pay(input));", "for (const { name, input } of [{ name: 'ships', input: 2 }]) test(name, () => ship(input));"],
    ["for (const { name, input, skip } of [{ name: 'pays', input: 1 }, { name: 'ships by card', input: 2, skip: true }]) test(name, { skip }, () => pay(input));", "for (const { name, input } of [{ name: 'returns', input: 3 }]) test(name, () => ship(input));"], [1]],
  ['a loop over the same rows that goes', [...DATA('{ name, input }', "{ name: 'pays', input: 1 }"), "for (const { name, input } of [{ name: 'pays', input: 1 }]) test(`${name} by card`, () => ship(input));"],
    DATA('{ name, input, skip }', "{ name: 'pays', input: 1 }", "{ name: 'pays by card', input: 2, skip: true }"), [6]],
  ['a title of a list of titles that becomes a row', [...DATA('{ name, input }', "{ name: 'pays', input: 1 }"), 'for (const name of [', "  'returns',", "  'sells',", ']) test(name, () => ship(name));'],
    [...DATA('{ name, input, skip }', "{ name: 'pays', input: 1 }", "{ name: 'sells', input: 2, skip: true }"), 'for (const name of [', "  'returns',", ']) test(name, () => ship(name));'], [6]],
  ['a row another table of the file held, spelled another way', [...DATA('{ name, input }', "{ name: 'pays', input: 1 }"), ...DATA('{ name, input }', "{ name: 'ships', input: 2 }").map((row) => row.replace('cases', 'more'))], DATA('{ name, input, skip }', "{ name: 'pays', input: 1 }", "{ name: 'ships by card', input: 2, skip: true }"), [6]],
  ['a row that goes from one table to another that keeps its own', [...DATA('{ name, input }', "{ name: 'pays', input: 1 }"), ...DATA('{ name, input }', "{ name: 'ships', input: 2 }", "{ name: 'sells', input: 3 }").map((row) => row.replace('cases', 'more'))],
    [...DATA('{ name, input, skip }', "{ name: 'pays', input: 1 }", "{ name: 'ships by card', input: 2, skip: true }"), ...DATA('{ name, input }', "{ name: 'sells', input: 3 }").map((row) => row.replace('cases', 'more'))], [6]],
  ['a guarded row by its place that never runs now', ROWS(PLACED_SKIP, "['pays', pays]", "['sells', sells, noTill]"), ROWS(PLACED_SKIP, "['pays', pays]", "['sells', sells, true]"), [3]],
  ['a table that gets a todo by its place', ["for (const [name, input] of [['pays', 1]]) test(name, () => pay(input));"], ["for (const [name, input, later] of [['pays', 1], ['sells', 2, true]]) test(name, { todo: later }, () => pay(input));"], [1]],
  ['a table for a new row on the line of a test of the base that gets a skip', ["test('ships', ships); for (const [name, input] of [['pays', 1]]) test(name, () => pay(input));"], ["test('ships', { skip: noTill }, sells); for (const [name, input, skip] of [['pays', 1], ['returns', 2, noTill]]) test(name, { skip }, () => pay(input));"], [1]],
  ['a body by a name that is declared without a value above a number', ['let pays: Check', 'limit = 5', "test('pays', pays);"], ['let pays: Check', 'limit = 5', "test('pays by card', { skip: noTill }, pays);"], [3]],
  ['a group by such a const', ["describe('till', () => {", ...LIVE(), '});'], ['const later = describe.skip;', "later('till', () => {", ...LIVE(), '});'], [2]],
  ['a test in a skipped group, brackets put around the name its arrow takes', ["describe.skip('later', () => {", "  test('sells', sells);", '});', "test('pays', async t => { await pay(card => card.id); });"],
    ["describe.skip('later', () => {", "  test('sells', sells);", "  test('pays', async (t) => { await pay((card) => card.id); });", '});'], [3]],
];
for (const [what, base, now, off] of MUTED) {
  test(`switched off: ${what}`, () => {
    assert.deepEqual(told({ [JS]: lines(...base) }, { [JS]: lines(...now) }).off, at(...off));
  });
}

test('a const that skipIf made is switched off on its own line where a test that ran is gone, by its title and its steps', () => {
  const [T, SHIPS, NEW] = ['const tillTest = test.skipIf(noTill);', "test('ships', () => { ships(2); });", "tillTest('ships by card', () => { settle(); ships(2); });"];
  const [far, loop] = ['web/till.test.js', "for (const name of names) test(name, () => { ships(name); });"];
  const off = (base, now, ...more) => told(base, now, ...more).off;
  const of = (...rows) => ({ [JS]: lines(...rows) });
  assert.deepEqual(off(of(SHIPS, ...PAYS), of(T, NEW, ...PAYS)), [`${JS}:1`]);
  assert.deepEqual(off({ ...of(...PAYS), [far]: lines(SHIPS) }, of(T, NEW, ...PAYS)), [`${JS}:1`], 'in another file, which goes');
  assert.deepEqual(off(of(loop, ...PAYS), of(T, NEW, ...PAYS)), [`${JS}:1`], 'one without a literal title');
  assert.deepEqual(off(of(loop, ...PAYS), of(T, loop.replace('test(', 'tillTest(').replace('{ ', '{ settle(); '), ...PAYS)), [`${JS}:1`, `${JS}:2`], 'under the name it had');
  assert.deepEqual(off(of(SHIPS, ...PAYS), of(T, SHIPS.replace('{ ', '{ settle(); '), NEW, ...PAYS)), [], 'it runs on with another step');
  assert.deepEqual(off(of(loop, ...PAYS), of(T, loop.replace('{ ', '{ settle(); '), NEW, ...PAYS)), [], 'so does one without a literal title');
  assert.deepEqual(off(of(SHIPS, ...PAYS), of(T, SHIPS.replace('ships\'', 'sells\''), NEW, ...PAYS)), [], 'under a new title');
  assert.deepEqual(off(of(SHIPS, ...PAYS), { ...of(T, NEW, ...PAYS), [far]: lines(SHIPS) }), [], 'in another file');
  const [held, tip] = [[SHIPS, ...PAYS], PAYS].map((rows) => committed(of(...rows)));
  assert.deepEqual(off(held, of(T, NEW, ...PAYS), [{ held, tip }]), [], 'a fold took it out');
  assert.deepEqual(off(tip, of(T, NEW, ...PAYS), [{ held: tip, tip: held }]), [`${JS}:1`], 'a fold brought it in');
  const [one, two] = [[loop, ...PAYS], PAYS].map((rows) => committed(of(...rows)));
  assert.deepEqual(off(one, of(T, NEW, ...PAYS), [{ held: one, tip: two }]), [], 'a fold took out one without a literal title');
  assert.deepEqual(off(two, of(T, NEW, ...PAYS), [{ held: two, tip: one }]), [`${JS}:1`], 'a fold brought one in');
  const [mended, later] = [loop.replace('{ ', '{ settle(); '), committed(of(loop, ...PAYS, 'later();'))];
  assert.deepEqual(off(one, of(T, mended, NEW, ...PAYS, 'later();'), [{ held: one, tip: later }]), [], 'a fold left it as it was');
  assert.deepEqual(off(of(loop, ...PAYS), of(T, loop.replaceAll('name', 'title').replace('ships', 'sells'), NEW, ...PAYS)), [`${JS}:1`], 'beside a new one by other words');
});

test('a const that holds a test which always runs mutes nothing', () => {
  for (const given of ['test', 'true ? test : test.skip', 'false ? test.skip : test', 'test.skipIf(false)', 'test.runIf(true)', 'test.concurrent']) {
    assert.deepEqual(told({ [JS]: lines(...LIVE()) }, { [JS]: lines('const card = paid ? visa : cash;', `const tillTest = ${given};`, ...LIVE('tillTest')) }).off, [], given);
  }
});

test('a const that skipIf made is switched off on its own line where no test of the file is called by it', () => {
  assert.deepEqual(told({ [JS]: lines(...LIVE()) }, { [JS]: lines('const tillTest = test.skipIf(noTill);', ...LIVE()) }).off, at(1));
  assert.deepEqual(told({ [JS]: lines(...LIVE()) }, { [JS]: lines('export const tillTest = test.skipIf(noTill);', ...LIVE(), "tillTest('sells', sells);") }), { off: at(1), reworded: [], guards: at(5) });
});

test('a formatter that puts brackets around the name an arrow takes rewords a skipped test, and one that takes two names stays another', () => {
  const skipped = (arrow, title = 'pays') => lines(`test.skip('${title}', async () => { await pay(${arrow} => card.id); });`);
  assert.deepEqual(told({ [JS]: skipped('card') }, { [JS]: skipped('(card)', 'pays by card') }), { off: [], reworded: at(1), guards: [] });
  assert.deepEqual(told({ [JS]: skipped('card') }, { [JS]: skipped('(card, all)', 'pays by card') }).off, at(1));
  const code = "f((card) => 1, async (one) => 2, (a, b) => 3, ({ c }) => 4, () => 5, '(d) => 6')";
  assert.equal(readTests(code).said, "f(card=>1,asyncone=>2,(a,b)=>3,({c})=>4,()=>5,'(d)=>6')");
});

test('a body is looked up, and not searched for through the whole file', () => {
  const read = readTests(lines("test.skip('pays', () => { paid(1, 'card'); });", "test('pays again', () => { paid(1, 'card'); });"));
  const searched = [];
  read.said = Object.assign(Object(read.said), { indexOf: (code) => { searched.push(code); return -1; } });
  assert.deepEqual(count(read, "paid(1,'card')"), [1, 0, 0, 1]);
  assert.deepEqual(searched, []);
});

test('the skips over a place are those it stands in, the inner one first', () => {
  const read = readTests(lines("describe.skipIf(noTill)('till', () => {", "  test.skip('pays', one);", "  test('sells', two);", "  test('ships', { skip: noCard }, three);", '});', "test('returns', four);", 'test((t) => { t.skip(); five(1); });'));
  const over = ['one', 'two', 'three', 'four', 'five'].map((name) => read.skipsOver(read.raw.indexOf(name)).map(({ mark }) => read.lineOf(mark)));
  assert.deepEqual(over, [[2, 1], [1], [4, 1], [], [7]]);
});

test('after a fold of the base in between, what the base muted is not the item\'s and what the item mutes is', () => {
  const [far, pays, sells] = [Array.from({ length: 6 }, (_, n) => `const price${n} = ${n};`), LIVE(), body("test('sells', ()", 'sell(1);')];
  const from = committed({ [JS]: lines(...far, ...pays, ...sells) });
  const muted = body("test.skip('pays by card', ()", 'pay(1);');
  const ranges = [{ held: from, tip: committed({ [JS]: lines(...far, ...muted, ...sells) }) }];
  // The item renames a test of its own, beside the one the base renamed and muted.
  assert.deepEqual(told(from, { [JS]: lines(...far, ...muted, ...body("test('sells a card', ()", 'sell(1);')) }, ranges), { off: [], reworded: [], guards: [] });
  assert.deepEqual(told(from, { [JS]: lines(...far, ...muted, ...body("test.skip('sells', ()", 'sell(1);')) }, ranges).off, at(10));
  // The base moved the test, and the item mutes it where it stands now.
  const moved = [{ held: from, tip: committed({ [JS]: lines(...pays, ...far, ...sells) }) }];
  assert.deepEqual(told(from, { [JS]: lines(...LIVE('test.skip'), ...far, ...sells) }, moved).off, at(1));
  // The base put a skipped test back to run, and the item puts the file back to what it was.
  const skipped = committed({ [JS]: lines(...LIVE('test.skip'), ...sells) });
  const runs = [{ held: skipped, tip: committed({ [JS]: lines(...pays, ...sells) }) }];
  assert.deepEqual(told(skipped, { [JS]: lines(...LIVE('test.skip'), ...sells) }, runs).off, at(1));
});

test('a const or a row that a fold brought in is the base\'s, and so is one the item moves', () => {
  const from = committed({ [JS]: lines(...DATA('{ name, input }', "{ name: 'pays', input: 1 }")) });
  const brought = [...DATA('{ name, input }', "{ name: 'pays', input: 1 }", "{ name: 'ships', input: 2 }"), 'const tillTest = test;', ...LIVE('tillTest')];
  const ranges = [{ held: from, tip: committed({ [JS]: lines(...brought) }) }];
  const skips = (skip, ...more) => DATA('{ name, input, skip }', "{ name: 'pays', input: 1 }", `{ name: 'ships', input: 2${skip} }`, ...more);
  assert.deepEqual(told(from, { [JS]: lines(...skips(', skip: noTill'), 'const tillTest = test;', ...LIVE('tillTest')) }, ranges).off, at(6));
  assert.deepEqual(told(from, { [JS]: lines(...skips('', "{ name: 'sells', input: 3, skip: noTill }"), 'const tillTest = test.skipIf(noTill);', ...LIVE('tillTest', 2)) }, ranges).off, at(7, 11));
  // Nothing went but the loop's own lines, so the new row alone has the skip.
  assert.deepEqual(told(from, { [JS]: lines(...skips('', "{ name: 'sells', input: 3, skip: noTill }"), 'const tillTest = test;', ...LIVE('tillTest')) }, ranges), { off: [], reworded: [], guards: at(7) });
  const [moved, far] = ['web/till/cart.test.js', Array.from({ length: 20 }, (_, n) => `const price${n} = ${n};`)];
  assert.deepEqual(told({ [JS]: lines('const tillTest = test;', ...LIVE('tillTest'), ...far) }, { [moved]: lines('const tillTest = test.skipIf(noTill);', ...LIVE('tillTest', 2), ...far) }).off, [`${moved}:1`]);
});

const [FAR, TABLE] = ['web/till.test.js', (...rows) => DATA('{ name, input }', ...rows)];
const SKIPPED = (...rows) => DATA('{ name, input, skip }', "{ name: 'pays', input: 1 }", ...rows, "{ name: 'sells', input: 3, skip: true }");
const GUARD = { off: [], reworded: [], guards: at(6) };

test('a test or a row of another file that goes, and comes back as a skipped row, is switched off', () => {
  const base = { [JS]: lines(...TABLE("{ name: 'pays', input: 1 }")), [FAR]: lines(...TABLE("{ name: 'ships', input: 2 }", "{ name: 'sells', input: 3 }")) };
  assert.deepEqual(told(base, { [JS]: lines(...SKIPPED()), [FAR]: lines(...TABLE("{ name: 'ships', input: 2 }")) }).off, at(6));
  assert.deepEqual(told(base, { [JS]: lines(...SKIPPED()) }).off, at(6), 'its file is gone');
  for (const far of [FAR, 'web/page.test.svelte']) {
    const live = { [JS]: base[JS], [far]: lines('<script>', "test('sells', () => { pay(3); });", '</script>') };
    assert.deepEqual(told(live, { [JS]: lines(...SKIPPED()), [far]: lines('<script>', '</script>') }).off, at(6), far);
  }
  assert.deepEqual(told({ [JS]: base[JS] }, { [JS]: lines(...SKIPPED()), [FAR]: base[FAR] }), GUARD, 'a file the item adds took nothing');
  assert.deepEqual(told(base, { [JS]: lines(...SKIPPED()), [FAR]: base[FAR].concat("test('returns', returns);\n") }), GUARD, 'nor does a test more in it');
});

test('two tables that each get a skip for a new row are guards, in one file and in two', () => {
  const ships = ["for (const { name, input } of [{ name: 'ships', input: 2 }]) test(name, () => ship(input));"];
  const more = ["for (const { name, input, skip } of [{ name: 'ships', input: 2 }, { name: 'returns', input: 4, skip: noTill }]) test(name, { skip }, () => ship(input));"];
  const pays = TABLE("{ name: 'pays', input: 1 }");
  assert.deepEqual(told({ [JS]: lines(...pays, ...ships) }, { [JS]: lines(...SKIPPED(), ...more) }), { off: [], reworded: [], guards: at(6, 10) });
  assert.deepEqual(told({ [JS]: lines(...pays), [FAR]: lines(...ships) }, { [JS]: lines(...SKIPPED()), [FAR]: lines(...more) }), { off: [], reworded: [], guards: [...at(6), `${FAR}:1`] });
  // The one that loses a row has another under its skip, and so may the one that loses none.
  const two = ["for (const { name, input } of [{ name: 'ships', input: 2 }, { name: 'sells by card', input: 3 }]) test(name, () => ship(input));"];
  assert.deepEqual(told({ [JS]: lines(...pays), [FAR]: lines(...two) }, { [JS]: lines(...SKIPPED()), [FAR]: lines(...more) }).off, [...at(6), `${FAR}:1`]);
  // Two tables of the same rows, a list that holds none before them, and a live test between them that stays.
  const same = (read, row, options) => [`for (const ${read} of [{ name: 'pays', input: 1 }${row}]) test(\`\${name} by card\`, ${options}() => ship(input));`];
  const [old, now] = [same('{ name, input }', '', ''), same('{ name, input, skip }', ", { name: 'returns', input: 4, skip: noTill }", '{ skip }, ')];
  const between = ["test('opens', opens);"];
  git(['config', 'diff.interHunkContext', '9']);
  try {
    assert.deepEqual(told({ [JS]: lines('const none = [];', ...pays, ...between, ...old) }, { [JS]: lines('const none = [];', ...SKIPPED(), ...between, ...now) }), { off: [], reworded: [], guards: at(7, 12) });
  } finally {
    git(['config', '--unset', 'diff.interHunkContext']);
  }
});

test('a table whose list stands on the line of its const, and a file beside it that holds no tests, are no other change', () => {
  const list = (rows, read, options) => lines(`const cases = [{ name: 'pays', input: 1 }${rows}];`, `for (const ${read} of cases) test(name, ${options}() => pay(input));`);
  const [base, now] = [list('', '{ name, input }', ''), list(", { name: 'sells', input: 3, skip: noTill }", '{ name, input, skip }', '{ skip }, ')];
  assert.deepEqual(told({ [JS]: base, 'src/till.rs': 'fn pay() {}\n' }, { [JS]: now, 'src/till.rs': 'fn sell() {}\n' }), { off: [], reworded: [], guards: at(2) });
});

test('git is asked only what changed in a file that changed', () => {
  const states = { from: 'one', '': 'one', held: 'two', tip: 'one' };
  const went = onlyNewRows({ git: () => assert.fail('git was asked'), at: () => assert.fail('a file was read'), blob: (state) => states[state], textOf: () => assert.fail('a file was read'),
    from: 'from', ranges: [{ held: 'held', tip: 'tip' }], sources: new Map(), paths: [JS] });
  assert.equal(went(), true);
});

test('a table that gets a skip for a new row stays a guard where a comment beside it goes, and where its file moves', () => {
  const far = Array.from({ length: 20 }, (_, n) => `const price${n} = ${n};`);
  const pays = TABLE("{ name: 'pays', input: 1 }");
  assert.deepEqual(told({ [JS]: lines('// Each case pays.', '', ...pays) }, { [JS]: lines(...SKIPPED()) }), GUARD);
  assert.deepEqual(told({ [JS]: lines(...pays, ...far) }, { 'web/pays.test.js': lines(...SKIPPED(), ...far) }).guards, ['web/pays.test.js:6']);
  assert.deepEqual(told({ [JS]: lines(...pays, ...far, "test('sells', () => { pay(3); });") }, { 'web/pays.test.js': lines(...SKIPPED(), ...far) }).off, ['web/pays.test.js:6']);
});

test('what a fold took out is not the item\'s, and what the item took out before one is', () => {
  const [pays, sells] = [TABLE("{ name: 'pays', input: 1 }"), "test('sells', () => { pay(3); });"];
  const states = (...held) => held.map((rows) => committed({ [JS]: lines(...rows) }));
  const [both, one, other] = states([...pays, sells], pays, [...pays, 'later();']);
  assert.deepEqual(told(both, { [JS]: lines(...SKIPPED()) }, [{ held: both, tip: one }]), GUARD, 'the base took it out');
  assert.deepEqual(told(both, { [JS]: lines(...SKIPPED(), 'later();') }, [{ held: one, tip: other }]).off, at(6), 'the base never had it');
  const [twice, once] = states([...pays, sells, 'ok(1);', sells], [...pays, sells, 'ok(1);']);
  assert.deepEqual(told(twice, { [JS]: lines(...SKIPPED(), 'ok(1);') }, [{ held: twice, tip: once }]).off, at(6), 'the base took out one of two');
  assert.deepEqual(told(twice, { [JS]: lines(...SKIPPED()) }, [{ held: twice, tip: one }]), GUARD, 'the base took out both');
  assert.deepEqual(told(both, { [JS]: lines(...SKIPPED(), 'later();') }, [{ held: both, tip: one }, { held: one, tip: other }]), GUARD, 'the first of two folds took it out');
  const brought = states([...pays, 'later();'], [...pays, sells, 'later();']);
  assert.deepEqual(told(one, { [JS]: lines(...SKIPPED(), 'later();') }, [{ held: both, tip: one }, { held: brought[0], tip: brought[1] }]).off, at(6), 'a later fold brought it in, and an earlier one took one like it out');
  assert.deepEqual(told(one, { [JS]: lines(...SKIPPED(), 'later();') }, [{ held: both, tip: brought[1] }]), GUARD, 'the base has it still, and a sibling took it out');
  // A row the base took out runs no more, and one that the item brings under a skip may be that one.
  const [ships, more] = [TABLE("{ name: 'pays', input: 1 }", "{ name: 'ships', input: 2 }"), TABLE("{ name: 'sells', input: 3 }").map((row) => row.replace('cases', 'more'))];
  const [two, beside] = states(ships, [...pays, ...more]);
  assert.deepEqual(told(two, { [JS]: lines(...SKIPPED()) }, [{ held: two, tip: one }]).off, at(6), 'a row of the table');
  assert.deepEqual(told(beside, { [JS]: lines(...SKIPPED()) }, [{ held: beside, tip: one }]).off, at(6), 'a row of another one');
  const far = (rows, there) => committed({ [JS]: lines(...pays), ...(there && { [FAR]: lines(...rows) }) });
  const [none, held] = [far([], false), far([sells], true)];
  assert.deepEqual(told(none, { [JS]: lines(...SKIPPED()), [FAR]: lines('ok(1);') }, [{ held: none, tip: held }]).off, at(6), 'a fold brought its file in');
});

test('a table in a new file may skip a row, which is a guard', () => {
  assert.deepEqual(told({}, { [JS]: lines(...ROWS(KEYED_SKIP, "{ name: 'pays', run: pays }", "{ name: 'sells', run: sells, skip: noTill }")) }), { off: [], reworded: [], guards: at(5) });
});

test('a skip that no loop tells is read by the text beside it alone', () => {
  const read = readTests(lines(...Array.from({ length: 40 }, (_, n) => `ok(${n});`), "test('pays', { skip }, pays);"));
  const [start, asked] = [read.text.indexOf("test('"), []];
  const text = Object.assign(Object(read.text), { slice: (from, to) => { asked.push(read.text.slice(from, to).length); return read.text.slice(from, to); } });
  const value = read.text.indexOf('skip }');
  assert.equal(tableRows({ ...read, text }, start, [value, value + 4]), null);
  assert.ok(Math.max(...asked) <= 80, `${asked}`);
});

const PAGE = (call, title = 'pays', ...rows) => lines('<script>', `${call}('${title}', () => {`, '  pay();', '});', ...rows, '</script>');

test('a file that is no JS or TS by its name is read by its lines alone', () => {
  const list = (done) => `${JSON.stringify({ todos: [{ id: 1, todo: 'milk', done }, { id: 2, todo: 'bread', skip: true, done }] }, null, 2)}\n`;
  assert.deepEqual(told({ 'test/todos.json': list(false) }, { 'test/todos.json': list(true) }), { off: [], reworded: [], guards: [] });
  assert.deepEqual(told({ 'test/till.html': PAGE('test') }, { 'test/till.html': PAGE('test.skip') }).off, ['test/till.html:2']);
  // A line that rewords a skipped test is told by the calls of the page, where no other holds its title.
  assert.deepEqual(told({ 'test/till.html': PAGE('test.skip') }, { 'test/till.html': PAGE('test.skip', 'pays by card') }), { off: [], reworded: ['test/till.html:2'], guards: [] });
  assert.deepEqual(told({ 'test/till.html': PAGE('test.skip', 'sells', "test('pays', () => {});") }, { 'test/till.html': PAGE('test.skip', 'pays') }).off, ['test/till.html:2']);
  // Read as code, the call that goes on over lines holds a skip there.
  const wide = (options) => lines('<script>', 'test(', "  'pays',", ...options, '  () => { pay(); },', ');', '</script>');
  assert.deepEqual(told({ 'test/till.html': wide([]) }, { 'test/till.html': wide(['  {', '    timeout: 5,', '    skip: true,', '  },']) }).off, []);
});

test('a guard on a test of the run\'s own whose title is no literal is a guard still beside a landing that left its file alone', () => {
  const run = { [JS]: lines('test(SPEND, { skip: noTill }, () => {});') };
  const [start, held, tip] = [{}, run, { ...run, 'o.js': 'the landing\n' }].map((files) => committed({ 'a.js': 'a\n', ...files }));
  const { off, guards } = told(start, { 'a.js': 'a\n', 'o.js': 'the landing\n', ...run }, [{ held, tip, landing: 'a merge' }]);
  assert.deepEqual([off, guards], [[], [`${JS}:1`]]);
});
