'use strict';

// How the tests of a file are read into steps, and what is read as standing in their way (run-test-steps.cjs).

const assert = require('node:assert/strict');
const test = require('node:test');

const { readTests } = require('./run-test-calls.cjs');
const { stepsOfFile } = require('./run-test-steps.cjs');
const { codeOf, namesIn, tokensIn } = require('./run-test-tokens.cjs');

const fileOf = (rows, takeOf) => stepsOfFile(readTests(`${rows.join('\n')}\n`), takeOf);
const inTest = (rows) => ["test('sells', async (t) => {", ...rows, '});'];
/** The steps of a test with `rows` in it, each by its key, with a ? where it is not sure, and what it waits for behind a <. */
const stepsOf = (rows) => fileOf(inTest(rows)).tests[0].steps.map(({ key, waits, sure }) => [key, ...(sure ? [] : ['?']), ...waits.map((wait) => `< ${wait}`)].join(' '));

for (const [what, rows, steps] of [
  ['one on each line', ['opens(shop);', 'sells(one);'], ['opens ( shop )', 'sells ( one )']],
  ['two on a line', ['opens(shop); sells(one);'], ['opens ( shop )', 'sells ( one )']],
  ['with no semicolon', ['opens(shop)', 'sells(one)', 'const card = pays(one)', 'counts(card)'], ['opens ( shop )', 'sells ( one )', 'pays ( one )', 'counts ( card )']],
  ['on a line that goes on', ['opens(shop)', '  .then(settled)', 'sells(one)'], ['opens ( shop ) . then ( settled )', 'sells ( one )']],
  ['behind a line that is open', ['desk.total =', '  sells(one)', 'opens(shop)'], ['sells ( one )', 'opens ( shop )']],
  ['behind a head on its own line', ['if (till)', '  opens(shop)', 'sells(one)'], ['if ( till ) opens ( shop ) ?', 'sells ( one )']],
  ['with an object over more lines', ['pays({', '  amount: 5,', '})', 'sells(one)'], ['pays ( { amount : 5 } )', 'sells ( one )']],
  ['behind a block', ['if (till) { opens(shop); } sells(one);'], ['opens ( shop ) < if ( till ) {', 'if ( till ) { } ?', 'sells ( one )']],
  ['in an else', ['if (till) {', '  opens(shop);', '}', 'else {', '  sells(one);', '}'], ['opens ( shop ) < if ( till ) {', 'sells ( one ) < if ( till ) { } else {', 'if ( till ) { } else { } ?']],
  ['in a try', ['try {', '  opens(shop);', '} finally {', '  sells(one);', '}'], ['opens ( shop ) < try {', 'sells ( one ) < try { } finally {']],
  ['in a function with a type', ['const later = (land: number): Promise<void> => {', '  opens(shop);', '};'], ['opens ( shop ) < const later = ( land : number ) : Promise < void > => {', 'const later = ( land : number ) : Promise < > => { } ?']],
  ['in a method with a type', ['const till = {', '  opens(land: number): Promise<void> {', '    sells(one);', '  },', '};'], ['sells ( one ) < const till = { opens ( land : number ) : Promise < void > {', 'const till = { opens ( land : number ) : Promise < > { } }']],
  ['with a comma behind the last', ['opens(', '  shop,', '  one,', ');'], ['opens ( shop , one )']],
  ['with other quotes', ['opens("shop\'s");', "opens('shop\\'s');", 'opens(`shop\'s`);'], ["opens ( 'shop's' )", "opens ( 'shop's' )", "opens ( 'shop's' )"]],
  ['with a regular expression', ['matches(/till \\d/);', 'matches(/shop/);'], ['matches ( /till \\d/ )', 'matches ( /shop/ )']],
  ['with a hole in a text', ['opens(`${shop} till`);'], ['opens ( `${shop} till` )']],
  ['waited for or not', ['await opens(shop);', 'void sells(one);', 'return waits(1)!;'], ['opens ( shop )', 'sells ( one )', 'waits ( 1 )']],
  ['with a not that stays', ['opens(!shop);'], ['opens ( ! shop )']],
  ['given a name', ['const card: Card = await pays(one);', 'let more = pays(two);', 'desk.card = pays(three);'], ['pays ( one )', 'pays ( two )', 'pays ( three )']],
  ['given to names with a value of their own', ['const { land = 1 } = pays(one);'], ['pays ( one )']],
  ['that only gives a value a name', ['const card = one;', 'let more;'], ['const card = one']],
  ['given a name in a call', ['pays({ on: 1 }, (land = home()) => 1);', 'pays(land => land.on = 1);'], ['pays ( { on : 1 } , ( land = home ( ) ) => 1 ) ?', 'pays ( land => land . on = 1 ) ?']],
  ['set by a call', ['lands(1).on = pays(one);'], ['lands ( 1 ) . on = pays ( one )']],
  ['that says no word', ['expect(true).toBe(true);', 'opens(shop);'], ['opens ( shop )']],
  ['behind what may end it', ['opens(shop);', 'if (!till) return;', 'sells(one);'], ['opens ( shop )', 'if ( ! till ) ?', 'sells ( one ) < if ( ! till ) return']],
  ['behind a function that hands something back', ['const later = () => { return one; };', 'desk.on(function () { if (one) return; });', 'sells(one);'],
    ['one < const later = ( ) => {', 'const later = ( ) => { } ?', 'if ( one ) ? < desk . on ( function ( ) {', 'desk . on ( function ( ) { } ) ?', 'sells ( one )']],
  ['behind a function that may skip it', ['const later = () => { t.skip(); };', 'sells(one);'], ['t . skip ( ) < const later = ( ) => {', 'const later = ( ) => { } ?', 'sells ( one ) < const later = ( ) => { t . skip ( ) ; }']],
  ['behind a way out beside a function that hands something back', ['if (till) { rows.map(() => { return one; }); return; }', 'sells(one);'],
    ['one < if ( till ) { < rows . map ( ( ) => {', 'rows . map ( ( ) => { } ) ? < if ( till ) {', 'if ( till ) { } ?', 'sells ( one ) < if ( till ) { rows . map ( ( ) => { return one ; } ) ; return ; }']],
  ['behind what skips it', ['t.skip();', 'sells(one);'], ['t . skip ( )', 'sells ( one ) < t . skip ( )']],
  ['behind what skips it by a longer name', ['testSkipIf(till);', 'sells(one);'], ['testSkipIf ( till )', 'sells ( one ) < testSkipIf ( till )']],
  ['behind an error', ["if (!till) throw new Error('till');", 'sells(one);'], ["if ( ! till ) throw new Error ( 'till' ) ?", "sells ( one ) < if ( ! till ) throw new Error ( 'till' )"]],
  ['behind the end of the run', ['process.exit(1);', 'sells(one);'], ['process . exit ( 1 )', 'sells ( one ) < process . exit ( 1 )']],
  ['behind a word that only looks like one', ['desk.skipped = 1;', 'unskips(1);', 'sells(one);'], ['desk . skipped = 1', 'unskips ( 1 )', 'sells ( one )']],
  ['that calls what the test made', ['opens(shop);', 'const opens = later(1);', 'desk.opens(one);', 'opens.name(two);', 'opens`one`;', 'while (till) {', '  opens<Card>(two);', '}'], ['opens ( shop ) < const opens = later ( 1 )', 'later ( 1 )', 'desk . opens ( one )', 'opens . name ( two )',
    "opens 'one' < const opens = later ( 1 )", 'opens < Card > ( two ) < while ( till ) { < const opens = later ( 1 )', 'while ( till ) { } ?']],
  ['in a condition on what the test gives', ['let on = false;', 'on = till();', 'desk.on = 1;', 'if (on) {', '  sells(one);', '}', 'counts(1);', 'while (on) opens(shop);'],
    ['let on = false', 'till ( )', 'desk . on = 1', 'sells ( one ) < if ( on ) { < let on = false ; on = till ( )', 'if ( on ) { } ? < let on = false ; on = till ( )', 'counts ( 1 )', 'while ( on ) opens ( shop ) ? < let on = false ; on = till ( )']],
  ['in a condition on a field of what the test gives', ['const desk = {};', 'desk.on = 1;', 'desk.total += 2;', 'if (desk.on == 1) sells(one);'],
    ['const desk = { }', 'desk . on = 1', 'desk . total + = 2', 'if ( desk . on == 1 ) sells ( one ) ? < const desk = { } ; desk . on = 1 ; desk . total + = 2']],
  ['what a name was given before it got another value', ['const desk = opens(1);', 'let card = pays(desk);', 'card = more(card);', 'if (card) sells(one);'],
    ['opens ( 1 )', 'pays ( desk )', 'more ( card )', 'if ( card ) sells ( one ) ? < let card = pays ( desk ) ; card = more ( card ) < const desk = opens ( 1 )']],
  ['in a condition on a value by another', ['const rows = [];', 'const on = rows.length;', 'if (on) return;', 'sells(one);'],
    ['const rows = [ ]', 'const on = rows . length', 'if ( on ) ? < const on = rows . length < const rows = [ ]', 'sells ( one ) < if ( on ) return < const on = rows . length < const rows = [ ]']],
  ['in a function that gives a name the test has something else', ['const on = 1;', 'tills.forEach(() => {', '  const on = 2;', '  if (on) sells(one);', '});'],
    ['const on = 1', 'const on = 2 < tills . forEach ( ( ) => {', 'if ( on ) sells ( one ) ? < tills . forEach ( ( ) => { < const on = 2', 'tills . forEach ( ( ) => { } ) ?']],
  ['behind a look at what the test gives', ['const on = 1;', 'on == 1 && opens(shop);', 'on || sells(one);'], ['const on = 1', 'on == 1 && opens ( shop ) ? < const on = 1', 'on || sells ( one ) ? < const on = 1']],
  ['behind what is to fail', ['test.fail();', 'test.info().fail();', 'desk.fail();', 'sells(one);'], ['test . fail ( )', 'test . info ( ) . fail ( ) < test . fail ( )', 'desk . fail ( ) < test . fail ( ) < test . info ( ) . fail ( )', 'sells ( one ) < test . fail ( ) < test . info ( ) . fail ( )']],
  ['in a loop that ends', ['for (const till of tills) {', '  if (till) break;', '  sells(one);', '}'], ['if ( till ) break ? < for ( const till of tills ) {', 'sells ( one ) < for ( const till of tills ) { < if ( till ) break', 'for ( const till of tills ) { } ?']],
  ['beside a test of its own', ['opens(shop);', "await t.test('pays', () => { pays(one); });"], ['opens ( shop )']],
  ...['tills.forEach(() => sells(one))', 'tills.forEach(function later() { })', 'till ? sells(one) : 1', 'desk?.sells(one)', 'till ?? sells(one)', 'till && sells(one)', 'till || sells(one)']
    .map((row) => [`that is not sure: ${row}`, [`${row};`], [`${row.replace(/([().]|\?\.)/g, ' $1 ').replace(/\s+/g, ' ').replace(/ \? \. /g, ' ?. ').trim()} ?`]]),
  ...['for (const till of tills) sells(till)', 'while (till) sells(one)', 'switch (till) { case 1: sells(one) }'].map((row) => [`that is not sure: ${row}`, [`${row};`], null]),
]) {
  test(`the steps of a test: ${what}`, () => (steps === null ? assert.ok(stepsOf(rows).some((step) => step.includes('?') || step.includes('<')), stepsOf(rows).join('\n')) : assert.deepEqual(stepsOf(rows), steps)));
}

test('the steps of a test: what it is given', () => {
  const waits = (row) => fileOf([row]).tests[0].steps.map((step) => step.waits);
  assert.deepEqual(waits("test('sells', async ({ opens, page }) => { opens(shop); page.sells(one); });"), [['opens it is given'], []]);
  assert.deepEqual(waits("test('sells', (opens) => opens(shop));"), [['opens it is given']]);
});

test('the steps of a test: what stands in the place of its function', () => {
  const steps = (...rows) => fileOf(rows).tests[0].steps.map(({ key, calls }) => [key, ...calls.map(({ name }) => name)]);
  assert.deepEqual(steps("test('sells', () => sells(one));"), [['sells ( one )', 'sells']]);
  assert.deepEqual(steps("test('sells', sellsAll);"), [['sellsAll', 'sellsAll']]);
  assert.deepEqual(fileOf(["test('sells', withTill(() => { sells(one); }));"]).tests[0].steps.map(({ key, waits }) => [key, waits]), [['sells ( one )', ['withTill ( ( ) => {']], ['withTill ( ( ) => { } )', []]]);
  assert.deepEqual(steps("test('sells', desk.sellsAll);"), [['desk . sellsAll', 'sellsAll']]);
  assert.deepEqual(steps("test('sells', dutch(desk));"), [['dutch ( desk )', 'dutch']]);
});

/** What a step says: its calls, each with its text where that shows, a bar, and the other names. */
const saidBy = (row) => {
  const [{ calls, names }] = fileOf(inTest([row])).tests[0].steps;
  return `${calls.map(({ name, text }) => (text === null ? `${name}?` : text)).join(', ')} | ${[...names].join(', ')}`;
};
for (const [row, said] of [
  ['pays(one, shop.till);', 'pays ( one , shop . till ) | one, shop, till'],
  ['desk.pays(one).on(two);', 'desk . pays ( one ), desk . pays ( one ) . on ( two ) | desk, one, two'],
  ['desk!.lands[1].pays(one);', 'desk ! . lands [ 1 ] . pays ( one ) | desk, lands, one'],
  ['(await desk()).pays(one);', 'desk ( ), pays? | one'],
  ["['a', 'b'].forEach(pays);", 'forEach? | a, b, pays'],
  ['pays<Card>(one);', 'pays < Card > ( one ) | Card, one'],
  ['pays<Card, Pay<Land>>(one);', 'pays < Card , Pay < Land > > ( one ) | Card, Pay, Land, one'],
  ['counts(one < two, three > (four));', 'counts ( one < two , three > ( four ) ), one < two , three > ( four ) | two, three, four'],
  ['pays!(one);', 'pays ! ( one ) | one'],
  ['pays?.(one);', 'pays ?. ( one ) | one'],
  ['sql`delete from card`;', 'sql? | '],
  ['reads(`${lands(1)} till`);', 'reads ( `${lands(1)} till` ), lands? | '],
  ['reads(`${land} till ${[one].map((row) => { return row; })}`);', 'reads ( `${land} till ${[one].map((row) => { return row; })}` ), map? | land, one, row'],
  ['reads(`till \\${land}`);', 'reads ( `till \\${land}` ) | '],
  ['reads(`till \\\\${land}`);', 'reads ( `till \\\\${land}` ) | land'],
  ['expect(pays(one)).not.toBe(two);', 'pays ( one ) | one, two'],
  ['expect<Card>(pays(one)).toBe(1);', 'pays ( one ) | Card, one'],
  ['assert.deepEqual(pays(one), 1);', 'pays ( one ) | one'],
  ['assertType<Card>(pays(one));', 'pays ( one ) | Card, one'],
  ['await waitFor(() => pays(one));', 'pays ( one ) | one'],
  ["desk['pays'](one);", 'pays? | desk, pays, one'],
  ['(opens)(shop);', 'opens? | opens, shop'],
  ['const land = { pays(one) { } };', ' | land, one'],
  ['const land = { pays(one: Card): Promise<void> { } };', ' | land, one, Card, Promise'],
  ['const land = function pays(one) { };', ' | land, one'],
]) test(`what a step says: ${row}`, () => assert.equal(saidBy(row), said));

test('the numbers, texts and words a step says are its tokens, and no word that looks at a value', () => {
  const [{ tokens }] = fileOf(inTest(["expect(pays(one, 5, 'till')).toBe(`${two}`);"])).tests[0].steps;
  assert.deepEqual([...tokens], ['pays', 'one', '5', "'till'", '`${two}`']);
});

for (const [what, rows, full] of [
  ['the value of a name', ['const sum = total();', 'expect(sum).toBe(5);'], 'expect ( total ( ) ) . toBe ( 5 )'],
  ['a value it waits for', ['const sum: Sum = await total();', 'expect(sum).toBe(5);'], 'expect ( total ( ) ) . toBe ( 5 )'],
  ['a value by another name', ['const sum = total();', 'const all = sum;', 'expect(all.one).toBe(5);'], 'expect ( total ( ) . one ) . toBe ( 5 )'],
  ['a value it gets later', ['let sum = total();', 'sum = more();', 'expect(sum).toBe(5);'], 'expect ( sum ) . toBe ( 5 )'],
  ['a function by its name', ['const later = () => sells(one);', 'later(5);'], 'later ( 5 )'],
  ['what it is handed', ['pays(t);'], 'pays ( t )'],
  ['one of many names', ['const { sum, all } = total();', 'expect(sum).toBe(5);'], 'expect ( sum ) . toBe ( 5 )'],
  ['a field or a key by the name of a value', ['const sum = total();', 'pays({ sum: 1 }, desk.sum);'], 'pays ( { sum : 1 } , desk . sum )'],
  ['a value of the test around it', ['const sum = total();', 'if (till) {', '  pays(sum);', '}'], 'pays ( total ( ) )'],
  ['a value that is long', [`const sum = [${Array(30).fill('one').join(', ')}];`, 'pays(sum);'], 'pays ( sum )'],
]) test(`what a step says is read as what the test gives its names: ${what}`, () => {
  const { steps } = fileOf(inTest(rows)).tests[0];
  assert.equal((steps.find(({ waits }) => waits.length > 0) || steps.at(-1)).full, full);
});

test('what a step says is read as what its file gives its names, but not where the test gives them something', () => {
  const [{ steps }] = fileOf(['const TOTAL = 5;', 'const MORE = TOTAL;', 'const LATER = 6;', ...inTest(['const TOTAL = land();', 'const LATER = () => land();', 'counts(TOTAL, MORE, LATER);'])]).tests;
  assert.equal(steps.at(-1).full, 'counts ( land ( ) , 5 , LATER )');
});

test('a step is waited for where it is awaited or handed back, but no list or object of them is', () => {
  const waited = (...rows) => fileOf(rows).tests[0].steps.map(({ awaited = false, handed = false }) => (awaited ? 'awaited' : handed ? 'handed' : 'not'));
  assert.deepEqual(waited(...inTest(['await opens(shop);', 'const card = await pays(one);', 'await Promise.all([pays(one)]);', 'sells(one);', 'return waits(1);'])), ['awaited', 'awaited', 'awaited', 'not', 'awaited']);
  assert.deepEqual(waited(...inTest(['await [opens(shop)];', 'void sells(one);', 'return [waits(1)];'])), ['not', 'not', 'not']);
  assert.deepEqual(waited(...inTest(['return { on: waits(1) };'])), ['not']);
  assert.deepEqual(waited("test('sells', () => sells(one));"), ['handed']);
  assert.deepEqual(waited("test('sells', () => tills.forEach(() => { sells(one); }));"), ['not', 'handed']);
  assert.deepEqual(waited("test('sells', () => [sells(one)]);"), ['not']);
  assert.deepEqual(waited("test('sells', () => ({ on: sells(one) }));"), ['not']);
});

test('the names that skip a test are followed in its file and its groups, those that throw are not', () => {
  const waits = (...rows) => fileOf(rows).tests.at(-1).steps.at(-1).waits;
  const kept = (...rows) => [...rows, ...inTest(['needs(t);', 'sells(one);'])];
  assert.deepEqual(waits(...kept('const off = (t) => t.skip();', 'function needs(t) { off(t); }')), ['needs ( t )', 'function needs ( t ) { off ( t ) ; }', 'const off = ( t ) => t . skip ( )']);
  assert.equal(waits(...kept('const needs = (t) => more(t);', 'const more = (t) => off(t);', 'const off = (t) => t.skip();')).length, 4);
  assert.equal(waits("describe('shop', () => {", ...kept('const off = (t) => t.skip();', 'function needs(t) { off(t); }'), '});').length, 3);
  assert.deepEqual(waits(...kept("const off = (t) => { throw new Error('till'); };", 'function needs(t) { off(t); }')), []);
  assert.equal(waits(...kept("const needs = (t) => { throw new Error('till'); };")).length, 2);
});

test('an import in a group or a test is read with what it takes', () => {
  const asked = [];
  const takeOf = (spec) => { asked.push(spec); return { skips: spec === './off', hooks: false, now: '' }; };
  const row = (spec) => `const { needs } = require('${spec}');`;
  const [one] = fileOf(["describe('shop', () => {", row('./off'), "const land = await import('./land');", ...inTest(['needs(t);', 'sells(one);']), '});'], takeOf).tests;
  assert.deepEqual([asked, one.steps[1].waits], [['./off', './land'], ['needs ( t )', 'needs from ./off']]);
  const inner = fileOf(["test('all', async (t) => {", row('./till'), "await t.test('sells', () => { sells(one); });", '});'], takeOf).tests;
  assert.deepEqual(inner.map(({ title }) => title), ['all', 'sells']);
});

test('a statement of any length is read', () => {
  const rows = `[${'1, '.repeat(70000)}]`;
  const { tests, parts } = fileOf([`const rows = ${rows};`, "test('sells', () => {", `  sells(${rows});`, `  if (${rows}) { opens(shop); }`, '});']);
  assert.deepEqual([tests[0].steps.length, parts.length], [3, 1]);
});

/** What stands in the way of the last test of a file. */
const gatesOf = (rows, takeOf) => fileOf(rows, takeOf).tests.at(-1).gates;
const PLAIN = "test('sells', () => { sells(one); });";
for (const [what, rows, gates] of [
  ['nothing', [PLAIN], []],
  ['no test, hook, import, function, class, type or plain value', ["'use strict';", "import { pays } from './pays';", "const { land } = require('./land');", "import './till';", "const home = 'nl';", 'const till = () => opens(shop);', 'const later = async (land: number): Promise<void> => {', '  opens(land);', '};',
    'const shut = function () { opens(shop); };', 'function dutch() { opens(shop); }', 'export class Desk { opens() { return opens(shop); } }', 'interface Card { on: 1 }', "test('opens', () => { opens(shop); });", 'beforeEach(() => { opens(shop); });', PLAIN], []],
  ['a call', ['opens(shop);', PLAIN], ['opens ( shop )']],
  ['a value by a call', ['const card = opens(shop);', PLAIN], ['const card = opens ( shop )']],
  ['a value by a call of a function made there', ['const card = (() => opens(shop))();', PLAIN], ['const card = ( ( ) => opens ( shop ) ) ( )']],
  ['a value by a call of a name in brackets', ['const card = (opens)(shop);', PLAIN], ['const card = ( opens ) ( shop )']],
  ['a function and a value by a call', ['const till = () => 1, card = opens(shop);', PLAIN], ['const till = ( ) => 1 , card = opens ( shop )']],
  ['a call and a function', ['const card = opens(shop), till = () => 1;', PLAIN], ['const card = opens ( shop ) , till = ( ) => 1']],
  ['a value by a function called there', ['const card = function () { return 1; }();', PLAIN], ['const card = function ( ) { return 1 ; } ( )']],
  ['a function or a call', ['const card = till ? () => 1 : opens(shop);', PLAIN], ['const card = till ? ( ) => 1 : opens ( shop )']],
  ['a value that depends', ['const card = till ? 1 : 2;', PLAIN], ['const card = till ? 1 : 2']],
  ['a value given again', ['on = false;', PLAIN], ['on = false']],
  ['the end of its group', ["describe('shop', () => {", 'if (!till) return;', PLAIN, '});'], ['if ( ! till ) return']],
  ['what may end the group its group is in', ["describe('shop', () => {", 'if (!till) return;', "describe('till', () => {", PLAIN, '});', '});'], ['if ( ! till ) return']],
  ['a test that ends its group', ["describe('shop', () => {", "return test('opens', () => { opens(shop); });", PLAIN, '});'], ['return test']],
  ['a test in a condition, for one behind it', ["if (till) test('opens', () => { opens(shop); });", PLAIN], []],
  ['what stands behind it', [PLAIN.replace('sells', 'opens'), PLAIN, 'opens(shop);'], []],
  ['a condition', ['if (till) {', PLAIN, '}'], ['if ( till ) {']],
  ['a condition with no block', ['if (till)', PLAIN], ['if ( till ) test (']],
  ['a group over a table', ["describe.each(tills)('shop', () => {", PLAIN, '});'], ['describe . each ( tills ) (']],
  ['a group with a setting', ["describe('shop', { timeout: 5 }, () => {", PLAIN, '});'], ['{ timeout : 5 }']],
  ['a group of a host', ["onDutch('shop', () => {", PLAIN, '});'], ['onDutch (']],
  ['a test over a table', ["test.each(tills)('sells', () => { });"], ['test . each ( tills ) (']],
  ['a time it gets', ["test('sells', () => { sells(one); }, 5000);"], []],
  ['a setting', ["test('sells', { retry: 2 }, () => { });"], ['{ retry : 2 }']],
  ['a second function', ["test('sells', () => { }, () => { });"], ['( ) => { }']],
  ['a setting behind it', ["test('sells', () => { }, { retry: 2 });"], ['{ retry : 2 }']],
  ['a function or none', ["test('sells', OFF ? undefined : () => { sells(one); });"], ['OFF ? undefined : ( ) =>']],
  ['a function that gives its steps one by one', ["test('sells', function* () { sells(one); });"], ['function * ( )']],
  ['a function by a word, of a type or of a name', ["test('sells', async function sells(this: Card): Promise<void> { sells(one); });"], []],
  ['a call on it', ["test('sells', () => { }).timeout(5);"], ['test ( . timeout ( 5 )']],
  ['a setting of a test by a name', ["test('sells', { retry: 2 }, sellsAll);"], ['{ retry : 2 }']],
  ['a runner', ["import { test } from 'vitest';", PLAIN], ['from vitest']],
  ['a runner with one more name', ["import { test, expect } from 'vitest';", PLAIN], ['from vitest']],
  ['a runner by another name', ["import { check as test } from './till';", PLAIN], ["import { check as test } from './till'", 'check as test from ./till']],
  ['a runner made there', ['const test = base;', PLAIN], ['const test = base']],
  ['a runner made there by a function', ['const test = (name, run) => run();', PLAIN], ['const test = ( name , run ) => run ( )']],
  ['a runner given on', ['const run = test;', PLAIN], ['const run = test']],
  ['a runner by a name of its own', ["import { check } from './till';", "check('sells', () => { sells(one); });"], null],
  ['a hook with a condition', ['beforeEach(() => { if (till) opens(shop); });', PLAIN], ['beforeEach ( ( ) => { if ( till ) opens ( shop ) ; } )']],
  ['a hook that may skip it', ['beforeEach(() => { t.skip(); });', PLAIN], ['beforeEach ( ( ) => { t . skip ( ) ; } )']],
  ['a hook of the group around its group', ["describe('shop', () => {", 'beforeEach((t) => { t.skip(); });', "describe('till', () => {", PLAIN, '});', '});'], ['beforeEach ( ( t ) => { t . skip ( ) ; } )']],
  ['steps of the test it stands in', ["test('all', async (t) => {", 'opens(shop);', "await t.test('sells', () => { sells(one); });", '});'], []],
  ['the end of the test it stands in', ["test('all', async (t) => {", 'if (!till) return;', "await t.test('sells', () => { sells(one); });", '});'], ['if ( ! till ) return']],
  ['a value, with what that is', ['const on = 1;', 'if (on) {', PLAIN, '}'], ['if ( on ) {', 'const on = 1']],
  ['a value by another, with what both are', ['const on = 1;', 'const open = on;', 'if (open) {', PLAIN, '}'], ['if ( open ) {', 'const open = on', 'const on = 1']],
  ['a function, with what that does', ['const needs = () => { t.skip(); };', 'beforeEach(needs);', PLAIN], ['beforeEach ( needs )', 'const needs = ( ) => { t . skip ( ) ; }']],
  ['a value of another file', ["import { on } from './env';", 'if (on) {', PLAIN, '}'], ['if ( on ) {', 'on from ./env']],
]) {
  test(`what stands in the way of a test: ${what}`, () => (gates === null ? assert.notDeepEqual(gatesOf(rows), []) : assert.deepEqual(gatesOf(rows), gates)));
}

test('what a file takes is told where it is another now, and where it may skip the test that calls it', () => {
  const takes = (told) => (spec) => (spec === './env' ? { skips: false, now: '', ...told } : { skips: false, now: '' });
  assert.deepEqual(gatesOf(["import { on } from './env';", 'if (on) {', PLAIN, '}'], takes({ now: ' changed' })), ['if ( on ) {', 'on from ./env changed']);
  assert.deepEqual(gatesOf(["import { test } from './env';", PLAIN], takes({ now: ' changed' })), ['from ./env changed']);
  assert.deepEqual(gatesOf(["import './env';", PLAIN], takes({ hooks: true })), ['from ./env']);
  const read = readTests(`${["import { needs } from './env';", ...inTest(['needs(t);', 'sells(one);'])].join('\n')}\n`);
  const waits = (takeOf) => stepsOfFile(read, takeOf).tests[0].steps.map((step) => step.waits);
  assert.deepEqual([waits(), waits(takes({ skips: true })), waits()], [[[], []], [[], ['needs ( t )', 'needs from ./env']], [[], []]]);
});

test('a file weighs what it says and four for each thing that stands in the way in it, and is not read over a bound', () => {
  const weightOf = (rows) => fileOf(rows).weight - `${rows.join('\n')}\n`.length;
  assert.equal(weightOf([PLAIN]), 0);
  assert.equal(weightOf(['opens();', 'opens();', PLAIN]), 4 * 3);
  assert.equal(weightOf(inTest(['if (one) return;', 'sells(one);', 'sells(two);'])), 4 * 2);
  assert.throws(() => fileOf([...Array(3800).fill('opens();'), PLAIN]), RangeError);
  assert.throws(() => fileOf(inTest(Array(3800).fill('if (one) return;'))), RangeError);
});

test('a step waits for what the names in its condition are', () => {
  const [{ steps }] = fileOf(['const on = 1;', ...inTest(['if (on) { sells(one); }'])]).tests;
  assert.deepEqual(steps[0].waits, ['if ( on ) {', 'const on = 1']);
});

test('the hooks around a test are read apart from its steps, those of its own group and of each around that', () => {
  const [one] = fileOf(['beforeAll(() => { opens(shop); });', "describe('shop', () => {", 'afterEach(shuts);', PLAIN, '});']).tests;
  assert.deepEqual([one.hooks, one.steps].map((steps) => steps.map(({ key }) => key)), [['opens ( shop )', 'shuts'], ['sells ( one )']]);
});

test('the head of a test is what its call says beside the runner, its title and its function', () => {
  const headOf = (row) => fileOf([row]).tests[0].head.key;
  assert.equal(headOf("test.skip('sells', () => { sells(one); });"), '.');
  assert.equal(headOf("test.skip.each(tills(1))('sells', { retry: 2 }, () => { sells(one); });"), '. . ( tills ( 1 ) ) { retry : 2 }');
  assert.equal(headOf("if (till) test('sells', () => { sells(one); });"), 'if ( till )');
});

test('a group by the name of its function is read as a test', () => {
  assert.deepEqual(fileOf(["describe('shop', shopTests);"]).tests.map(({ title, made }) => [title, made]), [['shop', true]]);
  assert.deepEqual(fileOf(["describe('shop', () => { });"]).tests, []);
});

/** What the first statement of a file takes and gives. */
const partOf = (row) => { const [{ taken, names }] = fileOf([row]).parts; return taken ? [taken.spec, taken.locals, taken.aliases] : names; };
for (const [row, gives] of [
  ["import { pays, lands as land } from './till';", ['./till', ['pays', 'land'], [['land', 'lands']]]],
  ["import type { Card } from './till';", ['./till', ['Card'], []]],
  ["import desk, { pays } from './till';", ['./till', ['desk', 'pays'], []]],
  ["import * as desk from './till';", ['./till', ['desk'], []]],
  ["import './till';", ['./till', [], []]],
  ["export { pays } from './till';", ['./till', ['pays'], []]],
  ["const { pays, lands: land } = require('./till');", ['./till', ['pays', 'land'], [['land', 'lands']]]],
  ["const { pays } = await import('./till');", ['./till', ['pays'], []]],
  ["require('./till');", ['./till', [], []]],
  ["const desk = opens(require('./till'));", ['desk']],
  ["const desk = opens.require('./till');", ['desk']],
  ['const { pays, lands: land } = desk;', ['pays', 'lands', 'land']],
  ['export async function pays(one) { }', ['pays']],
  ['export default class Desk { }', ['Desk']],
  ['function* pays() { }', ['pays']],
  ['opens(function pays() { });', []],
]) test(`what a statement gives: ${row}`, () => assert.deepEqual(partOf(row), gives));

for (const [code, names] of [
  ['pays(one)', ['pays', 'one']],
  ["pays('one', /two/)", ['pays']],
  ['desk.total.pays(one)', ['desk', 'one']],
  ['pays(...desk.all)', ['pays', 'desk']],
  ['pays(`one ${two} three`)', ['pays', 'two']],
  ['pays(`${one({ two })} three ${four}`)', ['pays', 'one', 'two', 'four']],
  ['pays(`one \\${two} ${three}`)', ['pays', 'three']],
]) test(`what code names that may be given something: ${code}`, () => { const { text } = readTests(code); assert.deepEqual(namesIn(codeOf(tokensIn({ raw: code, text }, 0, code.length))), names); });
