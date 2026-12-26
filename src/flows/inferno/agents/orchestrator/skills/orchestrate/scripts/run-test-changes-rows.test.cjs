'use strict';

// A row of a table that ran is a test that ran: one that goes from its table and comes back under a skip, by a test put
// back, beside a new const by skipIf or beside a new skipped row, is switched off, and what only looks like it is not.

const assert = require('node:assert/strict');
const test = require('node:test');
const { readTests } = require('./run-test-calls.cjs');
const { JS, committed, lines, told } = require('./run-test-changes-fixture.cjs');
const { ranOver } = require('./run-test-gone.cjs');

const FAR = 'web/till.test.js';
const PLAIN = "test('plain', () => { plain(); });";
const TILL = 'const tillTest = test.skipIf(noTill);';
const PHONE = "tillTest('pays by phone', () => { pay(2); });";
const NL = "test.skip('list nl', () => { list('nl'); });";
const EN = "test('list en', () => { list('en'); });";
const CARD = "{ name: 'by card', input: 1 }";
const CALL = "{ name: 'by phone', input: 2 }";

/** The tables of tests over `rows`, by what runs them: a loop, `each`, a callback or a const, titled by a name, a place or a template. */
const TABLES = {
  'a loop by name': (...rows) => ['for (const { name, input } of [', ...rows.map((row) => `  ${row},`), ']) test(name, () => { pay(input); });'],
  'a loop with a block': (...rows) => ['for (const one of [', ...rows.map((row) => `  ${row},`), ']) {', '  test(one.name, () => { pay(one.input); });', '}'],
  'a loop over a const': (...rows) => ['const cases = [', ...rows.map((row) => `  ${row},`), '] as const;', 'for (const { name: how, input } of cases) test(`pays ${how}`, () => { pay(input); });'],
  'a loop that waits': (...rows) => [`for await (const one of [${rows.join(', ')}]) test(one.name, () => { pay(one.input); });`],
  'a loop by place': (...rows) => [`const cases = [${rows.join(', ')}];`, 'for (let i = 0; i < cases.length; i += 1) test(cases[i].name, () => { pay(cases[i].input); });'],
  'a list that is filled': (...rows) => ['const cases = [];', `cases.push(${rows.join(', ')});`, 'for (const { name, input } of cases) test(name, () => { pay(input); });'],
  'a list of two': (...rows) => [`const cases = [...more, ...[${rows.join(', ')}]];`, 'for (const { name, input } of cases) test(name, () => { pay(input); });'],
  'forEach': (...rows) => [`[${rows.join(', ')}].forEach(({ name, input }) => {`, '  test(name, () => { pay(input); });', '});'],
  'forEach over a const that is filtered': (...rows) => [`const cases = [${rows.join(', ')}];`, 'cases.filter((one) => one.input > 0).forEach((one) => test(one.name, () => { pay(one.input); }));'],
  'each by a name': (...rows) => [`test.each([${rows.join(', ')}])('pays $name', ({ input }) => { pay(input); });`],
  'each over a const': (...rows) => [`const cases = [${rows.join(', ')}];`, "test.each(cases)('pays $name', ({ input }) => { pay(input); });"],
  'a group by each': (...rows) => [`describe.each([${rows.join(', ')}])('$name', ({ input }) => {`, "  it('pays', () => { pay(input); });", '});'],
  'a group in a loop': (...rows) => [`for (const { name, input } of [${rows.join(', ')}]) {`, '  describe(name, () => {', "    it('pays', () => { pay(input); });", '  });', '}'],
  'a loop in a loop': (...rows) => [`for (const { name, input } of [${rows.join(', ')}]) for (const land of lands) test(`.concat('`${name} in ${land}`, () => { pay(input, land); });')],
  'a loop in a group': (...rows) => ["describe('pays', () => {", `  for (const { name, input } of [${rows.join(', ')}]) it(name, () => { pay(input); });`, '});'],
  'a function by its calls': (...rows) => ['function check(name, input) {', '  test(name, () => { pay(input); });', '}', ...rows.map((row) => `check(${row.replace(/^\{ name: | \}$/g, '').replace('input: ', '')});`)],
  'a function that is given one': (...rows) => ['const check = async ({ name, input }) => {', "  describe(name, () => { it('pays', () => { pay(input); }); });", '};', ...rows.map((row) => `check(${row});`)],
  'a group by a function with a name': (...rows) => [`for (const { name, input } of [${rows.join(', ')}]) describe(name, function pays() {`, "  it('pays', () => { pay(input); });", '});'],
  'a function in a loop': (...rows) => ['const check = (one) => test(one.name, () => { pay(one.input); });', `for (const row of [${rows.join(', ')}]) {`, '  check(row);', '}'],
  'a function by forEach': (...rows) => ['const check = function pays({ name, input }): void {', '  test(name, () => { pay(input); });', '};', `const cases = [${rows.join(', ')}];`, 'cases.forEach(check);'],
  'a function of a function': (...rows) => ['function check(name, run) { test(name, run); }', 'const pays = (name, input) => check(name, () => { pay(input); });', ...rows.map((row) => `pays(${row.replace(/^\{ name: | \}$/g, '').replace('input: ', '')});`)],
  'steps': (...rows) => ["test('pays', async (t) => {", `  for (const { name, input } of [${rows.join(', ')}]) await t.test(name, () => { pay(input); });`, '});'],
};

for (const [what, table] of Object.entries(TABLES)) {
  test(`a row that ran in ${what} and comes back under a new const by skipIf is switched off`, () => {
    const [both, one] = [table(CARD, CALL), table(CARD)];
    assert.deepEqual(told({ [JS]: lines(...both) }, { [JS]: lines(TILL, ...one, PHONE) }).off, [`${JS}:1`]);
    assert.deepEqual(told({ [JS]: lines(...both) }, { [JS]: lines(TILL, ...both, PHONE) }).off, [], 'the row runs on');
    assert.deepEqual(told({ [JS]: lines(...both) }, { [JS]: lines(TILL, ...table(CALL, CARD), PHONE) }).off, [], 'the rows stand the other way round');
    assert.deepEqual(told({ [JS]: lines(...both) }, { [JS]: lines(TILL, ...table(CARD, CALL.replace('2', '3')), PHONE) }).off, [], 'the row has another value');
    assert.deepEqual(told({ [JS]: lines(...both) }, { [JS]: lines(TILL, ...one, PHONE), [FAR]: lines(...table(CALL)) }).off, [], 'the row runs in another file');
  });

  test(`a row that ran in ${what} and comes back as the test the base skips is switched off`, () => {
    const [card, phone] = ["test('by card', () => { pay(1); });", "test.skip('by phone', () => { pay(2); });"];
    const [main, start] = [[card, phone], table(CARD, CALL)].map((rows) => committed({ [JS]: lines(...rows) }));
    const now = [...table(CARD), phone];
    assert.deepEqual(told(start, { [JS]: lines(...now) }, [], [main]).off, [`${JS}:${now.length}`]);
    const named = committed({ [JS]: lines(...table(CARD, CALL.replace('by phone', 'on the line'))) });
    assert.deepEqual(told(named, { [JS]: lines(...now) }, [], [main]).off, [`${JS}:${now.length}`], 'under another name');
    const beside = [...table(CARD, CALL.replace('by phone', 'by mail')), phone];
    assert.deepEqual(told(named, { [JS]: lines(...beside) }, [], [main]).off, [`${JS}:${beside.length}`], 'beside a new row');
  });
}

const ROWS = ["const rows = ['card', 'cash'];", 'for (const how of rows) test(`pays by ${how}`, () => { pay(how); });'];
const SHOWS = (want) => ["test('shows the rows', () => {", `  const rows = ['${want}'];`, '  expect(list()).toEqual(rows);', '});'];
const GROUP = (name, ...of) => [`describe('${name}', () => {`, `  const cases = [${of.map((how) => `'${how}'`).join(', ')}];`, `  for (const how of cases) test(\`${name} \${how}\`, () => { ${name}(how); });`, '});'];
const CHECK = ['function check(name, input) {', '  test(name, () => { pay(input); });', '}'];

/** What the item finds and leaves of the test file, and whether the const by skipIf on the first line of that is switched off. */
const CONST = [
  ['a row that is a title in a template', ['for (const land of [\'en\', \'nl\']) test(`list ${land}`, () => { list(land); });'], [TILL, 'for (const land of [\'en\']) test(`list ${land}`, () => { list(land); });', "tillTest('lists nl', () => { list('nl'); });"], true],
  ['a table that becomes tests by the names in it', ["for (const name of ['card', 'phone']) test(name, () => { pay(name); });"], [TILL, "test('card', () => { pay('card'); });", "test('phone', () => { pay('phone'); });", PHONE], false],
  ['a table under another title', ['for (const land of [\'en\', \'nl\']) test(`list ${land}`, () => { list(land); });'], [TILL, 'for (const land of [\'en\', \'nl\']) test(`lists ${land}`, () => { list(land); });', PHONE], false],
  ['a table under another title and with other steps', ['for (const land of [\'en\', \'nl\']) test(`list ${land}`, () => { list(land); });'], [TILL, 'for (const land of [\'en\', \'nl\']) test(`ship ${land}`, () => { ship(land); });', PHONE], true],
  ['a row that ran under a condition', ["for (const name of ['card', 'phone']) test(name, { skip: noShop }, () => { pay(name); });"], [TILL, "for (const name of ['card']) test(name, { skip: noShop }, () => { pay(name); });", PHONE], true],
  ['a table that runs without its condition now', ["for (const name of ['card', 'phone']) test(name, { skip: noShop }, () => { pay(name); });"], [TILL, "for (const name of ['card', 'phone']) test(name, () => { pay(name); });", PHONE], false],
  ['a test with another step whose title no literal tells', ["test(titled('mail'), () => { pay(4); });"], [TILL, "test(titled('mail'), () => { pay(5); });", PHONE], false],
  ['such a test that is gone', ["test(titled('mail'), () => { pay(4); });"], [TILL, "test(titled('post'), () => { pay(5); });", PHONE], true],
  ['a live row of a table with a skip', [`const cases = [${CARD}, ${CALL}, { name: 'mail', input: 3, skip: true }];`, 'for (const { name, input, skip } of cases) test(name, { skip }, () => { pay(input); });'], [TILL, `const cases = [${CARD}, { name: 'mail', input: 3, skip: true }];`, 'for (const { name, input, skip } of cases) test(name, { skip }, () => { pay(input); });', PHONE], true],
  ['the skipped row of such a table', [`const cases = [${CARD}, ${CALL}, { name: 'mail', input: 3, skip: true }];`, 'for (const { name, input, skip } of cases) test(name, { skip }, () => { pay(input); });'], [TILL, `const cases = [${CARD}, ${CALL}];`, 'for (const { name, input, skip } of cases) test(name, { skip }, () => { pay(input); });', PHONE], false],
  ['a table that becomes tests of those titles', ['for (const land of [\'en\', \'nl\']) test(`list ${land}`, () => { list(land); });'], [TILL, EN, "test('list nl', () => { list('nl'); });", PHONE], false],
  ['one of which has another title', ['for (const land of [\'en\', \'nl\']) test(`list ${land}`, () => { list(land); });'], [TILL, EN, "test('list de', () => { list('de'); });", PHONE], true],
  ['one of which is by the const', ['for (const land of [\'en\', \'nl\']) test(`list ${land}`, () => { list(land); });'], [TILL, EN, "tillTest('list nl', () => { list('nl'); });"], true],
  ['tests that become a table with those titles', [EN, "test('list nl', () => { list('nl'); });"], [TILL, 'for (const land of [\'en\', \'nl\']) test(`list ${land}`, () => { list(land); });', PHONE], false],
  ['tests that become an each with those titles', [EN, "test('list nl', () => { list('nl'); });"], [TILL, "test.each(['en', 'nl'])('list %s', (land) => { list(land); });", PHONE], false],
  ['tests that become an each with one of them', [EN, "test('list nl', () => { list('nl'); });"], [TILL, "test.each(['en', 'de'])('list %s', (land) => { list(land); });", PHONE], true],
  ['a tuple by its place', ["test.each([['card', 1], ['phone', 2]])('pays by %s', (how, input) => { pay(input); });"], [TILL, "test.each([['card', 1]])('pays by %s', (how, input) => { pay(input); });", PHONE], true],
  ['a tuple with another value', ["test.each([['card', 1], ['phone', 2]])('pays by %s', (how, input) => { pay(input); });"], [TILL, "test.each([['card', 1], ['phone', 3]])('pays by %s', (how, input) => { pay(input); });", PHONE], false],
  ['a tuple of a loop whose kind stays', ["for (const [kind, name] of [['card', 'pays'], ['card', 'sells']]) test(name, () => { run(kind); });"], [TILL, "for (const [kind, name] of [['card', 'pays'], ['card', 'ships']]) test(name, () => { run(kind); });", PHONE], true],
  ['a row of a template table', ['test.each`', '  how | input', "  ${'card'} | ${1}", "  ${'phone'} | ${2}", "`('pays by $how', ({ input }) => { pay(input); });"], [TILL, 'test.each`', '  how | input', "  ${'card'} | ${1}", "`('pays by $how', ({ input }) => { pay(input); });", PHONE], true],
  ['a row of such a table with another value', ['test.each`', '  how | input', "  ${'card'} | ${1}", "  ${'phone'} | ${2}", "`('pays by $how', ({ input }) => { pay(input); });"], [TILL, 'test.each`', '  how | input', "  ${'card'} | ${1}", "  ${'phone'} | ${3}", "`('pays by $how', ({ input }) => { pay(input); });", PHONE], false],
  ['an entry of an object', ["for (const [land, name] of Object.entries({ en: 'reads', nl: 'lists' })) test(`${name} ${land}`, () => { list(land); });"], [TILL, "for (const [land, name] of Object.entries({ en: 'reads' })) test(`${name} ${land}`, () => { list(land); });", PHONE], true],
  ['a row whose title no literal tells', ["for (const { how, input } of [{ how: 'card', input: 1 }, { how: 'phone', input: 2 }]) test(titled(how), () => { pay(input); });"], [TILL, "for (const { how, input } of [{ how: 'card', input: 1 }]) test(titled(how), () => { pay(input); });", PHONE], true],
  ['such a row with another value', ["for (const { how, input } of [{ how: 'card', input: 1 }, { how: 'phone', input: 2 }]) test(titled(how), () => { pay(input); });"], [TILL, "for (const { how, input } of [{ how: 'card', input: 1 }, { how: 'phone', input: 3 }]) test(titled(how), () => { pay(input); });", PHONE], false],
  ['a row that is a number', ["test.each([1, 2])('pays %i', (input) => { pay(input); });"], [TILL, "test.each([1])('pays %i', (input) => { pay(input); });", PHONE], true],
  ['one of two tests over the rows', ["for (const name of ['card', 'phone']) {", '  test(`pays by ${name}`, () => { pay(name); });', '  test(`ships by ${name}`, () => { ship(name); });', '}'], [TILL, "for (const name of ['card', 'phone']) {", '  test(`pays by ${name}`, () => { pay(name); });', '}', PHONE], true],
  ['rows that get a loop of their own', ["for (const name of ['card', 'phone']) test(name, () => { pay(name); });"], [TILL, "for (const name of ['card']) test(name, () => { pay(name); });", "for (const name of ['phone']) test(name, () => { pay(name); });", PHONE], false],
  ['rows that get a loop by the const', ["for (const name of ['card', 'phone']) test(name, () => { pay(name); });"], [TILL, "for (const name of ['card']) test(name, () => { pay(name); });", "for (const name of ['phone']) tillTest(name, () => { pay(name); });"], true],
  ['a list no test runs', ["const prices = ['one', 'two'];", PLAIN], [TILL, "const prices = ['one'];", PLAIN, PHONE], false],
  ['a list in the steps of a test', ["test('plain', () => { for (const name of ['one', 'two']) plain(name); });"], [TILL, "test('plain', () => { for (const name of ['one']) plain(name); });", PHONE], false],
  ['a row that was skipped', ["for (const name of ['card', 'phone']) test.skip(name, () => { pay(name); });", PLAIN], [TILL, "for (const name of ['card']) test.skip(name, () => { pay(name); });", PLAIN, PHONE], false],
  ...['{ name: string; input: number }[]', 'Array<{ name: string; input: { of: number; in: string } }>', '{\n  name: string;\n  input: number;\n}[]'].flatMap((type) => {
    const list = (...rows) => [`const cases: ${type} = [`, ...rows.map((row) => `  ${row},`), '];', 'for (const { name, input } of cases) test(name, () => { pay(input); });'];
    const handed = (...rows) => [`export ${list(...rows)[0]}`, ...rows, '];'];
    return [
      [`a row of a list by the type ${type}`, list(CARD, CALL), [TILL, ...list(CARD), PHONE], true],
      [`rows that move to a list by the type ${type}`, TABLES['a loop by name'](CARD, CALL), [TILL, ...list(CARD, CALL), PHONE], false],
      [`a row of a list that is handed on by the type ${type}`, handed(CARD, CALL), [TILL, ...handed(CARD), PHONE], true],
    ];
  }),
  ['a list of the same name in the steps of another test', [...ROWS, ...SHOWS('one')], [TILL, ...ROWS, ...SHOWS('two'), PHONE], false],
  ['a row of the list beside one of the same name in steps', [...ROWS, ...SHOWS('cash')], [TILL, ROWS[0].replace(", 'cash'", ''), ROWS[1], ...SHOWS('cash'), PHONE], true],
  ['a row of the list of its own group', [...GROUP('pay', 'card', 'cash'), ...GROUP('ship', 'box', 'cash')], [TILL, ...GROUP('pay', 'card'), ...GROUP('ship', 'box', 'cash'), PHONE], true],
  ['a row that is filled in from the group around it', ["describe('pays', () => {", '  const rows = [];', "  rows.push('card');", "  rows.push('cash');", `  ${ROWS[1]}`, '});'], [TILL, "describe('pays', () => {", '  const rows = [];', "  rows.push('card');", `  ${ROWS[1]}`, '});', PHONE], true],
  ['keys that lose their quotes', [`for (const { name, input } of [${CARD}, ${CALL}].slice()) test(name, () => { pay(input); });`.replaceAll('name:', "'name':").replaceAll('input:', '"input":')], [TILL, `for (const { name, input } of [${CARD}, ${CALL}].slice()) test(name, () => { pay(input); });`, PHONE], false],
  ['a call of a function that becomes a test', [...CHECK, "check('by card', 1);", "check('by cash', 2);"], [TILL, ...CHECK, "check('by cash', 2);", "test('by card', () => { pay(1); });", PHONE], false],
  ['a function that becomes a table', [...CHECK, "check('by card', 1);", "check('by cash', 2);"], [TILL, "test.each([['by card', 1], ['by cash', 2]])('%s', (name, input) => { pay(input); });", PHONE], false],
  ['one of the calls of a function', [...CHECK, "check('by card', 1);", "check('by cash', 2);"], [TILL, ...CHECK, "check('by cash', 2);", PHONE], true],
];
for (const [what, base, now, off] of CONST) {
  test(`${what} beside a new const by skipIf: ${off ? 'switched off' : 'sound'}`, () => assert.deepEqual(told({ [JS]: lines(...base) }, { [JS]: lines(...now) }).off.filter((line) => line === `${JS}:1`), off ? [`${JS}:1`] : []));
}

test('one of two groups with a list of one name each moves to a file of its own', () => {
  const [pay, ship] = [GROUP('pay', 'card', 'cash'), GROUP('ship', 'box', 'bag')];
  assert.deepEqual(told({ [JS]: lines(...pay, ...ship) }, { [JS]: lines(TILL, ...pay, PHONE), [FAR]: lines(...ship) }).off, []);
  assert.deepEqual(told({ [JS]: lines(...pay, ...ship) }, { [JS]: lines(TILL, ...pay, PHONE), [FAR]: lines(...GROUP('ship', 'box')) }).off, [`${JS}:1`]);
});

test('a row that a fold took out or brought in is read as the fold left it', () => {
  const loop = TABLES['a loop by name'];
  const [both, one, none] = [loop(CARD, CALL), loop(CARD), [PLAIN]].map((rows) => committed({ [JS]: lines(...rows) }));
  const now = { [JS]: lines(TILL, ...loop(CARD), PHONE) };
  assert.deepEqual(told(both, now, [{ held: both, tip: one }]).off, [], 'the base took it out');
  assert.deepEqual(told(one, now, [{ held: one, tip: both }]).off, [`${JS}:1`], 'the base brought it in');
  assert.deepEqual(told(none, now, [{ held: one, tip: both }]).off, [`${JS}:1`], 'and a sibling had taken the table out');
  assert.deepEqual(told(one, now, [{ held: both, tip: committed({ [JS]: lines(...loop(CARD, CALL), 'later();') }) }]).off, [], 'a sibling took it out');
});

test('a row that a sibling took out beside the item runs no more by a test that the item puts back', () => {
  const loop = TABLES['a loop by name'];
  const line = "test.skip('on the line', () => { pay(2); });";
  const [main, start, landed] = [[...loop(CARD), line], loop(CARD, CALL), loop(CARD)].map((rows) => committed({ [JS]: lines(...rows) }));
  assert.deepEqual(told(start, { [JS]: lines(...loop(CARD), line) }, [{ held: start, tip: landed, landing: true }], [main]).off, [`${JS}:4`]);
  assert.deepEqual(told(landed, { [JS]: lines(...loop(CARD), line) }, [], [main]).off, [], 'it stood in no table since the item began');
  const plain = (...rows) => loop(...rows).map((row) => row.replace('test(name', 'test(titled(name)'));
  const [other, began, since] = [[...plain(CARD), line], plain(CARD, CALL), plain(CARD)].map((rows) => committed({ [JS]: lines(...rows) }));
  assert.deepEqual(told(began, { [JS]: lines(...plain(CARD), line) }, [{ held: began, tip: since, landing: true }], [other]).off, [`${JS}:4`], 'a title the file does not show');
});

test('a row the base runs beside the test it skips is no other name for that one', () => {
  const loop = TABLES['a loop by name'];
  const [main, start] = [[...loop(CARD, CALL), NL], loop(CARD, CALL)].map((rows) => committed({ [JS]: lines(...rows) }));
  assert.deepEqual(told(start, { [JS]: lines(...loop(CARD), NL) }, [], [main]).off, []);
  assert.deepEqual(told(start, { [JS]: lines(...loop(CARD), NL.replace("list('nl')", "settle(); list('nl')")) }, [], [main]).off, [`${JS}:4`], 'with steps the base has not');
  const under = (...rows) => loop(...rows).map((row) => row.replace('name, () =>', 'name, { skip: noShop }, () =>'));
  const [base, own] = [[...under(CARD), NL], under(CARD, CALL)].map((rows) => committed({ [JS]: lines(...rows) }));
  assert.deepEqual(told(own, { [JS]: lines(...under(CARD), NL) }, [], [base]).off, [`${JS}:4`], 'a row that ran under a condition, which the base has not');
});

test('a test that is put back may be the one that is gone where its title runs elsewhere, or the test lost but a step', () => {
  const back = (skip, base, ...now) => {
    const [main, start] = [[PLAIN, skip], [PLAIN, ...base]].map((rows) => committed({ [JS]: lines(...rows) }));
    return told(start, { [JS]: lines(PLAIN, skip), [FAR]: lines(...now) }, [], [main]).off;
  };
  const phone = "test.skip('by phone', () => { pay(2); });";
  assert.deepEqual(back(phone, TABLES['a loop by name'](CALL), "test('by phone', () => { ring(); });"), [`${JS}:2`]);
  assert.deepEqual(back(phone, [], "test('by phone', () => { ring(); });"), []);
  assert.deepEqual(back(phone, TABLES['a loop by name'](CALL), ...TABLES['a loop by name'](CALL)), [], 'the row runs in another file');
  assert.deepEqual(back(phone, ["test('by phone', () => { pay(2); });"], "test('by phone', () => { pay(2); });"), [], 'and so does the test');
  assert.deepEqual(back(phone, ["test('by phone', () => { pay(2); });"], "test('by phone', () => { ring(); });"), [`${JS}:2`], 'by other steps it does not');
  const ring = "test('by phone', () => { ring(); });";
  const [held, own] = [[PLAIN, phone], [PLAIN, ring]].map((rows) => committed({ [JS]: lines(...rows) }));
  assert.deepEqual(told(own, { [JS]: lines(PLAIN, phone, ring) }, [], [held]).off, [], 'or stands behind it');
  const twice = ['first', 'second'].map((name) => `describe('${name}', () => { test('by phone', () => { pay(2); }); });`);
  assert.deepEqual(back(phone, twice, ...TABLES['a loop by name'](CALL), "test('pays', () => { pay(2); });", "test('ships', () => { pay(2); });"), [`${JS}:2`], 'one row for two tests');
  const by = (...steps) => ['test(titled(\'phone\'), () => {', ...steps.map((step) => `  ${step}`), '});'];
  const [main, start] = [[phone, ...by('ring();')], by('ring();', 'pay(2);')].map((rows) => committed({ [JS]: lines(...rows) }));
  assert.deepEqual(told(start, { [JS]: lines(phone, ...by('ring();')) }, [], [main]).off, [`${JS}:1`]);
});

test('an item that brings a const by skipIf and puts a test back is read for each', () => {
  const [main, start] = [[PLAIN, NL], [PLAIN]].map((rows) => committed({ [JS]: lines(...rows) }));
  assert.deepEqual(told(start, { [JS]: lines(TILL, PLAIN, PHONE, NL) }, [], [main]), { off: [], reworded: [`${JS}:4`], guards: [`${JS}:3`] });
  const live = committed({ [JS]: lines(PLAIN, "test('lists', () => { list('nl'); });") });
  assert.deepEqual(told(live, { [JS]: lines(TILL, PLAIN, PHONE, NL) }, [], [main]).off, [`${JS}:1`, `${JS}:4`]);
});

test('a live test is still there in a file that does not read as code to its end', () => {
  const page = 'web/cart.test.jsx';
  const [sells, text] = [["test('sells', () => {", '  sell();', '});'], ["test('shows', () => { show(<p>Don't pay</p>); });"]];
  const now = (...rows) => ({ [page]: lines(TILL, ...rows, PHONE, ...text) });
  const off = (base, ...rows) => told({ [page]: lines(...base, ...text) }, now(...rows)).off;
  assert.deepEqual(off(sells, "test('sells', () => {", '  sell(2);', '});'), [], 'with another step');
  assert.deepEqual(off([...sells, ...sells], ...sells), [`${page}:1`], 'one of two goes');
  assert.deepEqual(off(sells, '// a word'), [`${page}:1`], 'it goes');
  assert.deepEqual(off(sells, "test('sells it', () => {", '  sell();', '});'), [], 'under another name');
  // A title like a comment, on a line that does not read.
  const asks = "test.skip('asks //2', () => { ask(); });";
  const [main, start] = [{ [JS]: lines(PLAIN, asks) }, { [JS]: lines(PLAIN), [page]: lines(text[0].replace('shows', 'asks //2'), ...text) }].map(committed);
  assert.deepEqual(told(start, { [JS]: lines(PLAIN, asks), [page]: lines(...text, text[0].replace('shows', 'buys')) }, [], [main]).off, [`${JS}:2`], 'a title like a comment');
  assert.deepEqual(off(sells, ...sells.map((row) => `// ${row}`)), [`${page}:1`], 'commented out by the line');
  assert.deepEqual(off(sells, '/*', ...sells, '*/'), [`${page}:1`], 'commented out in one piece');
  assert.deepEqual(off(["test('it\\'s sold', () => {", '  sell();', '});'], "test('it\\'s sold', () => {", '  sell(2);', '});'), [], 'a title with a quote in it');
  assert.deepEqual(off(["test('it\\'s sold', () => {", '  sell();', '});'], '/*', "test('it\\'s sold', () => {", '  sell();', '});', '*/'), [`${page}:1`], 'such a test in a comment');
  assert.deepEqual(told({ [page]: lines(...sells) }, now('/*', ...sells, '*/')).off, [`${page}:1`], 'and one that stood in a file that did read');
});

test('a live test that a fold gave another name and the item other steps is still there', () => {
  const [held, tip] = [PLAIN, PLAIN.replace("'plain'", "'plain list'")].map((row) => committed({ [JS]: lines(row) }));
  const now = (...rows) => ({ [JS]: lines(TILL, ...rows, PHONE) });
  assert.deepEqual(told(held, now("test('plain list', () => { settle(2); });"), [{ held, tip }]).off, []);
  assert.deepEqual(told(held, now("test('settles', () => { settle(2); });"), [{ held, tip }]).off, [`${JS}:1`], 'it goes');
});

// A table that gets a skip for a new row, on the line of its loop, and what else the item changes in that file.
const CASES = (how, skip, ...rows) => ['const cases = [', ...rows.map((row) => `  ${row},`), '];', `for (const { name, input${skip ? ', skip' : ''} } of cases) test(name, ${skip ? '{ skip }, ' : ''}() => { ${how}(input); });`];
const NEW_ROW = "{ name: 'by mail', input: 3, skip: noTill }";
const FROM = (from, ...names) => `import { ${names.join(', ')} } from '${from}';`;
const guarded = (base, now, line) => assert.deepEqual(told({ [JS]: lines(...base) }, { [JS]: lines(...now) }), { off: [], reworded: [], guards: [`${JS}:${line}`] });
const stopped = (base, now, line) => assert.deepEqual(told({ [JS]: lines(...base) }, { [JS]: lines(...now) }).off, [`${JS}:${line}`]);
const [TWO, THREE] = [CASES('pay', false, CARD, CALL), CASES('pay', true, CARD, CALL, NEW_ROW)];

for (const [what, was, now] of [
  ['one more name', [FROM('./pay.js', 'pay')], [FROM('./pay.js', 'noTill', 'pay')]],
  ['what the steps call comes from another file', [FROM('./pay.js', 'pay')], [FROM('../lib/pay.js', 'noTill', 'pay'), 'use(payment, till.pay, repay);']],
  ['a default no more', ["import till, { pay } from './pay.js';"], [FROM('./pay.js', 'noTill', 'pay')]],
  ['a type of another file', ["import type { Row } from './a.js';", "import { type Shop, pay } from './pay.js';"], ["import { Shop, pay } from './pay.js';", 'type Till = Shop;']],
  ['a require by another name that becomes an import', ["const { settle: pay } = require('./pay.js');"], [FROM('./pay.js', 'noTill', 'settle as pay')]],
  ['a name less', [FROM('./pay.js', 'pay', 'settle')], [FROM('./pay.js', 'pay')]],
  ['a name less, on lines of their own', ['import {', '  pay,', '  settle,', "} from './pay.js';"], ['import {', '  noTill,', '  pay,', "} from './pay.js';"]],
  ['a default beside its names', ["import till, { pay } from './pay.js';"], ["import till, { noTill, pay } from './pay.js';"]],
  ['a require', ["const { pay } = require('./pay.js');"], ["const { noTill, pay } = require('./pay.js');"]],
  ['a file that is asked for as the test starts', ["const { pay } = await import('./pay.js');"], ["const { noTill, pay } = await import('./pay.js');"]],
  ['a require that becomes an import', ["const { pay } = require('./pay.js');"], [FROM('./pay.js', 'noTill', 'pay')]],
]) {
  test(`a line that brings in names is no test that went: ${what}`, () => guarded([...was, ...TWO], [...now, ...THREE], now.length + 6));
}

for (const [what, was, now] of [
  ['the rows of another table come from another file', [FROM('./cases.js', 'more'), 'for (const one of more) test(one.name, () => { pay(one.input); });'], [FROM('./fewer.js', 'more'), 'for (const one of more) test(one.name, () => { pay(one.input); });']],
  ['the rows of another table are others of that file', [FROM('./cases.js', 'more'), 'for (const one of more) test(one.name, () => { pay(one.input); });'], [FROM('./cases.js', 'fewer as more'), 'for (const one of more) test(one.name, () => { pay(one.input); });']],
  ['they are all of a file and come from another', ["import more from './cases.js';", 'for (const one of more) test(one.name, () => { pay(one.input); });'], ["import more from './fewer.js';", 'for (const one of more) test(one.name, () => { pay(one.input); });']],
  ['they are all of a file that were one name of it', ["import { more } from './cases.js';", 'for (const one of more) test(one.name, () => { pay(one.input); });'], ["import more from './cases.js';", 'for (const one of more) test(one.name, () => { pay(one.input); });']],
  ['a condition comes from another file', [FROM('./shop.js', 'noShop'), "test('shops', { skip: noShop }, () => { shop(); });"], [FROM('./till.js', 'noShop'), "test('shops', { skip: noShop }, () => { shop(); });"]],
  ['a condition behind the steps comes from another file', [FROM('./shop.js', 'noShop'), "test('shops', () => { shop(); }, { skip: noShop });"], [FROM('./till.js', 'noShop'), "test('shops', () => { shop(); }, { skip: noShop });"]],
  ['what calls a test comes from another file', [FROM('./shop.js', 'it'), "it('shops', () => { shop(); });"], [FROM('./till.js', 'it'), "it('shops', () => { shop(); });"]],
  ['what a test runs comes from another file', [FROM('./shop.js', 'shop'), "test('shops', shop);"], [FROM('./till.js', 'shop'), "test('shops', shop);"]],
  ['a file of tests is brought in no more', ["import './phone.test.js';"], []],
  ['a file of tests is asked for no more', ["require('./phone.test.js');"], []],
  ['a line beside it goes', [FROM('./pay.js', 'pay'), "suite('phone');"], [FROM('./pay.js', 'noTill', 'pay')]],
  ['a call on its line goes', [`${FROM('./pay.js', 'pay')} suite('phone');`], [FROM('./pay.js', 'noTill', 'pay')]],
]) {
  test(`a line that brings in names clears nothing else: ${what}`, () => stopped([...was, ...TWO], [...now, ...THREE], now.length + 6));
}

for (const [what, tail] of [['a const', ' as const'], ['a type', ' as Row[]'], ['a shape', ' satisfies { name: string; input: number }[]'], ['both', ' as const satisfies readonly Row[]']]) {
  test(`a list on the line of its const runs to the end of its statement: ${what}`, () => {
    const list = (skip, ...rows) => [`export const cases = [${rows.join(', ')}]${tail};`, CASES('pay', skip).pop()];
    guarded(list(false, CARD, CALL), list(true, CARD, CALL, NEW_ROW), 2);
    assert.deepEqual(told({ [JS]: lines(...list(true, CARD, CALL)) }, { [JS]: lines(...list(true, CARD, CALL, NEW_ROW)) }).off, [], 'where the loop had its skip');
    stopped([list(false, CARD, CALL)[0].concat(" suite('phone');"), list(false).pop()], list(true, CARD, CALL, NEW_ROW), 2);
  });
}

test('of two tables with the same rows the one that got the skip is the one whose lines changed', () => {
  const table = (title, how, skip, ...rows) => [`for (const { name, input${skip ? ', skip' : ''} } of [`, ...rows.map((row) => `  ${row},`), `]) test(\`${title} \${name}\`, ${skip ? '{ skip }, ' : ''}() => { ${how}(input); });`];
  const [pays, refunds] = [['pays', 'pay'], ['refunds', 'refund']].map(([title, how]) => (skip, ...rows) => table(title, how, skip, CARD, CALL, ...rows));
  const both = [...pays(false), ...refunds(false)];
  guarded(both, [...pays(false), ...refunds(true, NEW_ROW)], 9);
  guarded(both, [...pays(true, NEW_ROW), ...refunds(false)], 5);
  stopped(both, refunds(true, NEW_ROW), 5);
  assert.deepEqual(told({ [JS]: lines(...both) }, { [JS]: lines(...pays(true, NEW_ROW), ...refunds(true, NEW_ROW)) }).guards, [`${JS}:5`, `${JS}:10`]);
});

test('a live test or a row that goes without a line of code beside a new skipped row is switched off', () => {
  const phone = ["test('phone', () => {", '  pay(4);', '});'];
  stopped([...TWO, ...phone], [...THREE, '/*', ...phone, '*/'], 6);
  guarded([...TWO, ...phone], [...THREE, ...phone], 6);
  const more = ['const more = [', "  'mail',", "  'post',", '];', 'for (const name of more) test(name, () => { send(name); });'];
  stopped([...TWO, ...more], [...THREE, ...more.slice(0, 2), '/*', more[2], '*/', ...more.slice(3)], 6);
});

test('a file below a test folder that can hold no test is not read as code', () => {
  const [page, shot, prices] = ['test/fixtures/page.html', 'tests/shots/till.png', 'test/fixtures/prices.json'];
  const live = "test('sells', () => { sell(); });";
  const now = { [JS]: lines(TILL, PLAIN, PHONE) };
  for (const file of [page, shot, prices]) assert.deepEqual(told({ [JS]: lines(PLAIN), [file]: lines(live) }, { ...now, [file]: lines('a word') }).off, [], file);
  for (const file of ['web/page.test.svelte', 'web/page.test.vue', 'web/page.test.astro', 'test/till.mts']) assert.deepEqual(told({ [JS]: lines(PLAIN), [file]: lines(live) }, { ...now, [file]: lines('a word') }).off, [`${JS}:1`], file);
  const large = `<ul>${'<li>a<b '.repeat(30000)}</ul>\n`;
  const start = process.hrtime.bigint();
  assert.deepEqual(told({ [JS]: lines(...TWO), [page]: large }, { [JS]: lines(TILL, ...TWO, PHONE), [page]: `${large}<p>more</p>\n` }).off, []);
  assert.deepEqual(told({ [JS]: lines(...TWO) }, { [JS]: lines(...THREE), [page]: large }).off, [], 'nor beside a new row');
  assert.deepEqual(told({ [JS]: lines(...TWO), [page]: large }, { [JS]: lines(...THREE), [page]: '<ul></ul>\n' }).off, [`${JS}:6`], 'where its lines count');
  assert.ok(Number(process.hrtime.bigint() - start) / 1e6 < 4000);
});

test('beside a new skipped row a picture is no line that went, and data that may hold rows is', () => {
  const [shot, prices] = ['tests/shots/till.png', 'test/fixtures/prices.json'];
  const now = { [JS]: lines(...THREE) };
  assert.deepEqual(told({ [JS]: lines(...TWO), [shot]: 'PNG\0 sells\n' }, now).off, []);
  assert.deepEqual(told({ [JS]: lines(...TWO), [FAR]: "suite('a\0');\n" }, now).off, [`${JS}:6`], 'a script with such a character is one');
  assert.deepEqual(told({ [JS]: lines(...TWO), [prices]: '{\n\n}\n' }, { ...now, [prices]: '{\n}\n' }).off, [], 'a line that says nothing');
  assert.deepEqual(told({ [JS]: lines(...TWO), [prices]: '{ "card": 1 }\n' }, now).off, [`${JS}:6`]);
  assert.deepEqual(told({ [JS]: lines(...TWO), [prices]: '{ "card": 1 }\n' }, { ...now, [prices]: '{ "card": 2 }\n' }).off, [`${JS}:6`]);
  const [held, tip] = ['{\n  "card": 1,\n  "phone": 2\n}\n', '{\n  "phone": 2\n}\n'].map((text) => committed({ [JS]: lines(...TWO), [prices]: text }));
  assert.deepEqual(told(held, { ...now, [prices]: '{\n  "phone": 2\n}\n' }, [{ held, tip }]).off, [], 'the base took it out');
});

test('a step that many tests share is counted once in each state of a file', () => {
  const rows = Array.from({ length: 300 }, (_, index) => `test('pays ${index}', () => { open(); pay(); });`);
  const [was, now] = [rows, rows.map((row) => row.replace('pays', 'sells').replace('open()', 'start()'))].map((all) => readTests(lines(...all)));
  let asked = 0;
  const ran = ranOver({ at: (state) => { asked += 1; return state === '' ? now : was; }, from: 'start', every: [JS], ranges: [] });
  assert.equal(ran.gone().length, 300);
  assert.ok(asked < 50, `${asked}`);
});
