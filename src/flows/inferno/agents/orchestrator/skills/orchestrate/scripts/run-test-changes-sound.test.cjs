'use strict';

// What run-test-changes.cjs takes for a test and what for a word of the host's own. A test body is a function, or a
// name or a call in the place of one: what stands behind the title of a test's call, or in a row such a call runs. A
// variable, a setting or a mock that a test hands to a step is none, so a sound change of them stops no item. Beside
// each stands the live test that is muted in the same shape. Titles and reasons: run-test-changes-reworded.test.cjs.

const assert = require('node:assert/strict');
const test = require('node:test');

const { count } = require('./run-test-bodies.cjs');
const { readTests } = require('./run-test-calls.cjs');
const { JS, committed, lines, told } = require('./run-test-changes-fixture.cjs');

const at = (...numbers) => numbers.map((line) => `${JS}:${line}`);
const body = (call, ...rows) => [`${call} => {`, ...rows.map((row) => `  ${row}`), '});'];
const PAYS = body("test('pays', async ()", 'await pay(order);', 'ok(1);');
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
  ['a new test on a const that skipIf made', PAYS, ['const tillTest = test.skipIf(noTill);', ...PAYS, "tillTest('sells there', () => { sell(1); });"], [6]],
];
for (const [what, base, now, guards] of SOUND) {
  test(`stops nothing: ${what}`, () => {
    assert.deepEqual(told({ [JS]: lines(...base) }, { [JS]: lines(...now) }), { off: [], reworded: [], guards: at(...guards) });
  });
}

const IN = (...rows) => ["test('till', async (t) => {", ...rows.map((row) => `  ${row}`), '});'];
const RUNS = { list: 'for (const [title, options, run] of [', object: 'for (const { title, options, run } of [' };
const LIVE = (call = 'test') => body(`${call}('pays', ()`, 'pay(1);');

// [what, the rows of the base, those of now, the lines that are switched off]
const MUTED = [
  ['a row of subtests in one test, by its place', IN(RUNS.list, "  ['pays', {}, pays],", ']) await t.test(title, options, run);'), IN(RUNS.list, "  ['pays', { skip: true }, pays],", ']) await t.test(title, options, run);'), [3]],
  ['a row of subtests in one test, by its name', IN(RUNS.object, "  { title: 'pays', options: {}, run: pays },", ']) await t.test(title, options, run);'),
    IN(RUNS.object, "  { title: 'pays', options: { skip: true }, run: pays },", ']) await t.test(title, options, run);'), [3]],
  ['a row of subtests that holds its own skip', IN('for (const { title, skip, run } of [', "  { title: 'pays', run: pays },", ']) await t.test(title, { skip }, run);'),
    IN('for (const { title, skip, run } of [', "  { title: 'pays', skip: true, run: pays },", ']) await t.test(title, { skip }, run);'), [3]],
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
  ['a const whose condition is turned', ['const tillTest = till ? test : test.skip;', ...LIVE('tillTest')], ['const tillTest = till ? test.skip : test;', ...LIVE('tillTest')], [2]],
  ['a live test in a skipped group, there under an only', ["describe.skip('later', () => {", "  test('sells', sells);", '});', "test('pays', pays);"],
    ["describe.skip('later', () => {", "  test('sells', sells);", "  describe.only('till', () => {", "    test('pays', pays);", '  });', '});'], [3, 4]],
  ['a skip behind such a const', ['const cardTest = test.concurrent;', "cardTest('pays', pays);"], ['const cardTest = test.concurrent;', "cardTest.skipIf(noTill)('pays by card', pays);"], [2]],
  ['a const made by skipIf', LIVE(), ['const tillTest = test.skipIf(noTill);', ...LIVE('tillTest')], [2]],
  ['a const made by runIf', LIVE(), ['const tillTest = test.runIf(till);', ...LIVE('tillTest')], [2]],
  ['a group by such a const', ["describe('till', () => {", ...LIVE(), '});'], ['const later = describe.skip;', "later('till', () => {", ...LIVE(), '});'], [2]],
  ['a test in a skipped group, brackets put around the name its arrow takes', ["describe.skip('later', () => {", "  test('sells', sells);", '});', "test('pays', async t => { await pay(card => card.id); });"],
    ["describe.skip('later', () => {", "  test('sells', sells);", "  test('pays', async (t) => { await pay((card) => card.id); });", '});'], [3]],
];
for (const [what, base, now, off] of MUTED) {
  test(`switched off: ${what}`, () => {
    assert.deepEqual(told({ [JS]: lines(...base) }, { [JS]: lines(...now) }).off, at(...off));
  });
}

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
