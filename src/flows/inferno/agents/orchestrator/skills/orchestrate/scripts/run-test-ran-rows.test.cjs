'use strict';

// The rows the tests of a file run over, each as the title its test gets of it, or `?` with the words of the row where the file
// does not show that. What a row that goes means for an item: run-test-changes-rows.test.cjs.

const assert = require('node:assert/strict');
const test = require('node:test');

const { readTests } = require('./run-test-calls.cjs');
const { ranRows } = require('./run-test-ran-rows.cjs');

const rowsOf = (...source) => ranRows(readTests(`${source.join('\n')}\n`)).rows;
const said = (...source) => rowsOf(...source).map(({ title, words }) => title ?? `? ${words.replaceAll('\n', ' ')}`);

// [what, the file, its rows]
const READ = [
  ['a name of each', "for (const how of ['card', \"phone\"]) test(how, pay);", ['card', 'phone']],
  ['a list on lines of its own', "for (const how of [\n  'card',\n  'phone',\n]) {\n  pay();\n  test(how, pay);\n}", ['card', 'phone']],
  ['a place of each', "for (const [how, input] of [['card', 1], ['phone', 2]]) test(`${how} ${input}`, pay);", ['card 1', 'phone 2']],
  ['the second place alone', "for (const [, how] of [[1, 'card'], [2, 'phone']]) test(how, pay);", ['card', 'phone']],
  ['a key by another name', "for (const { how: name } of [{ how: 'card' }]) test(name, pay);", ['card']],
  ['a key that begins as another', "for (const { how } of [{ however: 'mail', how: 'card' }]) test(how, pay);", ['card']],
  ['a key of one', "for (const one of [{ how: 'card' }]) test(one.how, pay);", ['card']],
  ['a place of one', "for (const one of [['card', 1]]) test(one[0], pay);", ['card']],
  ['a key of something else', "for (const one of [{ how: 'card' }]) test(two.how, pay);", ['? card']],
  ['a key that a row has not', "for (const one of [{ how: 'card' }]) test(one.name, pay);", ['? card']],
  ['a key of a row that is no object', "for (const one of [made('card')]) test(one.how, pay);", ['? card']],
  ['a value the file does not show', 'for (const { how } of [{ how: card }]) test(how, pay);', ['? {how:card}']],
  ['a template in a row', 'for (const how of [`by ${card}`]) test(how, pay);', ['? by ${card}']],
  ['what a call makes of one', "for (const how of ['card']) test(titled(how), pay);", ['? card']],
  ['a number, and what is true', 'for (const [size, on] of [[-1.5, true]]) test(`${size} ${on}`, pay);', ['-1.5 true']],
  ['a template with something else in it', "for (const how of ['card']) test(`${how} ${land}`, pay);", ['? card']],
  ['a title that is the same for each', "for (const how of ['card', 'phone']) test('pays', pay);", ['? card', '? phone']],
  ['an entry of an object', "for (const [how, input] of Object.entries({ card: 1, 'phone': 2 })) test(`${how} ${input}`, pay);", ['card 1', 'phone 2']],
  ['the keys of an object', "for (const how of Object.keys({ card: 'one' })) test(how, pay);", ['? one']],
  ['a const, spread', "const some = ['card'];\nconst all = [...some, 'phone'];\nfor (const how of [...all]) test(how, pay);", ['card', 'phone']],
  ['a const with a type', "const all: string[] = ['card'];\nfor (const how of all) test(how, pay);", ['card']],
  ['a const with its value on the next line', "const all =\n  ['card'];\nfor (const how of all) test(how, pay);", ['card']],
  ['a const by the end of its line', "const all = ['card']\nconst more = ['phone']\nfor (const how of all) test(how, pay);", ['card']],
  ['two consts on a line', "const all = ['card']; const more = ['phone'];\nfor (const how of all) test(how, pay);", ['card']],
  ['a const whose value runs on', "const all = [].concat(['card'])\n  .concat(['phone'])\nfor (const how of all) test(how, pay);", ['card', 'phone']],
  ['a const that is a function', "const all = () => ['card'];\nconst how = all;\nfor (const one of how) test(one, pay);", ['card']],
  ['a const that names itself', "const all = [...all, 'card'];\nfor (const how of all) test(how, pay);", ['card']],
  ['a key by the name of a const', "const all = ['card'];\nfor (const how of shop.all) test(how, pay);", []],
  ['a name in a longer one', "const card = ['card'];\nfor (const how of cards) test(how, pay);", []],
  ['the end of one', "const ards = ['card'];\nfor (const how of cards) test(how, pay);", []],
  ['a place of a row that is worked out', "for (const [how] of [['card', 1].concat(more)]) test(how, pay);", ['? card']],
  ['what is pushed to it', "const all = [];\nall.push('card', ...['phone']);\nfor (const how of all) test(how, pay);", ['card', 'phone']],
  ['a place of a list', "const all = ['card'];\nfor (const how of all[more['phone']]) test(how, pay);", ['card']],
  ['what a filter reads', "for (const how of ['card'].filter((one) => !['phone'].includes(one))) test(how, pay);", ['card']],
  ['a loop that counts', "const all = ['card'];\nfor (let i = 0; i < all.length; i += 1) test(all[i], pay);", ['? card']],
  ['a loop that waits', "for await (const how of ['card']) test(how, pay);", ['card']],
  ['forEach', "['card'].forEach((how) => { test(how, pay); });", ['card']],
  ['forEach with a function', "['card'].forEach(async function each(how, index) { test(how, pay); });", ['card']],
  ['map, behind a filter', "const all = ['card'];\nawait Promise.all(all.filter(Boolean).map(async (how) => test(how, pay)));", ['card']],
  ['forEach where there may be none', "const all = ['card'];\nshop?.all;\nall?.filter(Boolean)?.forEach((how) => test(how, pay));", ['card']],
  ['forEach over the keys', "Object.keys({ card: 'one' }).forEach((how) => test(how, pay));", ['? one']],
  ['each by a name', "test.each([{ how: 'card', size: 2 }])('pays $how in $size', pay);", ['pays card in 2']],
  ['each by its places', "test.each([['card', 2]])('100%% by %s in %d', pay);", ['100% by card in 2']],
  ['each by one', "test.each(['card'])('pays %s', pay);", ['pays card']],
  ['each by one and something else', "test.each(['card'])('pays %s in %s', pay);", ['? card']],
  ['each by its number', "test.each(['card'])('pays %s $#', pay);", ['? card']],
  ['each by a title that is no literal', "test.each(['card'])(title, pay);", ['? card']],
  ['each by a title that is the same', "test.each(['card'])('pays', pay);", ['? card']],
  ['each behind a condition, in a loop', "for (const land of ['nl']) test.skipIf(no).each(['card'])('by %s', pay);", ['by card', '? nl']],
  ['a test that is picked', "for (const how of ['card']) (on ? test : test.only)(how, () => { pay(); });", ['card']],
  ['a test that is picked where a condition holds', "for (const how of ['card']) if (on) (off ? test : test.only)(how, () => { pay(); });", ['card']],
  ['a condition behind the loop', "for (const how of ['card']) if (['phone'].length) {\n  test(how, pay);\n}", ['card']],
  ['a test whose value is not used', "for (const how of ['card']) void test(how, pay);", ['card']],
  ['a list whose value is not used', "for (const land of ['nl']) void ['card'].map((how) => { return test(how, pay); });", ['card', '? nl']],
  ['a test that is picked in a block', "for (const how of ['card']) {\n  (on ? test : test.only)(how, () => { pay(); });\n}", ['card']],
  ['each by a group', "describe.each(['card'])('by %s', (how) => {\n  it('pays', pay);\n  it('ships', ship);\n});", ['by card', 'by card']],
  ['each of a part of the tests', "test.concurrent.each(['card'])('by %s', pay);", ['by card']],
  ['for', "test.for(['card'])('by %s', pay);", ['by card']],
  ['each in a group by each', "describe.each(['card'])('by %s', (how) => {\n  it.each(['one', 'two'])('buys %s', pay);\n});", ['buys one', 'buys two', 'by card']],
  ['a condition is no table', "test.skipIf(['card'])('pays', pay);", []],
  ['a table in a template', "test.each`\n  how | size\n  ${'card'} | ${2}\n  ${made} | ${3}\n`('pays $how in $size', pay);", ['pays card in 2', 'pays made in 3']],
  ['a value there that says no title', "test.each`\n  how\n  ${made('card')}\n`('pays $how', pay);", ["? ${made('card')}"]],
  ['a template that is no table', "test.titled`\n  how\n  ${'card'}\n`('pays $how', pay);", []],
  ['a group without a test in the file', "for (const how of ['card']) describe(how, () => { suite(); });", ['card']],
  ['a group and its test, once', "for (const how of ['card']) describe(how, () => { it('pays', pay); });", ['card']],
  ['a group in a group', "for (const how of ['card']) describe('shop', () => { describe(how, () => { it('pays', pay); }); });", ['card']],
  ['a loop beside the test', "for (const how of ['card']) pay(how);\ntest('pays', pay);", []],
  ['a loop in the steps', "test('pays', () => { for (const how of ['card']) pay(how); });", []],
  ['a function by its calls', "function check(how, size = 1) {\n  test(`${how} ${size}`, pay);\n}\ncheck('card', 2);\ncheck('phone', 3);", ['card 2', 'phone 3']],
  ['a function with types', "const check = async <T>(how: string): Promise<void> => {\n  test(how, pay);\n};\ncheck('card');", ['card']],
  ['a function with a type by its name', "function check<T>(how: T) {\n  test(how, pay);\n}\ncheck('card');", ['card']],
  ['a function that takes one without brackets', "const check = how => test(how, pay);\ncheck('card');", ['card']],
  ['a function that waits', "const check = async (how) => { test(how, pay); };\ncheck('card');", ['card']],
  ['a function with a name of its own', "const check = function pays(how) { test(how, pay); };\ncheck('card');", ['card']],
  ['a function in a loop', "const check = (how) => test(how, pay);\nfor (const one of ['card', 'phone']) check(one);", ['? (one)', '? card', '? phone']],
  ['a function by forEach', "const check = ({ how }) => test(how, pay);\n[{ how: 'card' }].forEach(check);", ['card']],
  ['a function by forEach in a loop', "const check = (how) => test(how, pay);\nfor (const land of ['nl']) ['card'].forEach(check);", ['card', '? nl']],
  ['a function that calls itself', "function check(how) {\n  test(how, pay);\n  check('phone');\n}\ncheck('card');", ['phone', 'card']],
  ['a function in the loop that calls it', "for (const land of ['nl']) {\n  const check = (how) => test(how, pay);\n  check('card');\n}", ['card', '? nl']],
  ['a function in a group by a title, and outside it', "function check(how) { test('pays', pay); }\nfor (const how of ['nl']) describe(how, () => { check('card'); });\ncheck('phone');", ['? card', 'nl', '? phone', 'nl']],
  ['a const without its semicolon before a test', "const check = made\ntest(how, pay)\ncheck('card')", []],
  ['a function handed to a group', "for (const how of ['card']) describe(how, function pays() { it('pays', pay); });", ['card']],
  ['a function in two groups by a name', "const check = (how) => describe(how, () => { it('pays', pay); });\ncheck('card');\nfor (const land of ['nl']) describe(land, () => { check('phone'); });", ['card', 'phone', 'nl', 'nl']],
  ['a list that is handed on', "export const all = ['card', 'phone'];", ['? card', '? phone']],
  ['one that its own tests run over too', "export const all = ['card'];\nfor (const how of all) test(how, pay);", ['card']],
  ['a list that is not handed on', "const all = ['card'];", []],
];
for (const [what, source, rows] of READ) test(`the rows of a file: ${what}`, () => assert.deepEqual(said(source), rows));

test('a row runs as its test does and as it stands itself', () => {
  const states = (source) => rowsOf(source).map(({ state }) => state);
  assert.deepEqual(states("for (const how of ['card']) test(how, pay);"), [0]);
  assert.deepEqual(states("for (const how of ['card']) test.skip(how, pay);"), [3]);
  assert.deepEqual(states("for (const how of ['card']) test(how, { skip: none }, pay);"), [2]);
  assert.deepEqual(states("describe.skip('shop', () => { check('card'); });\nfunction check(how) { test(how, pay); }"), [3]);
});

test('a title is the row\'s own where one of its literals says it, and two tests over one table run each row twice', () => {
  assert.deepEqual(rowsOf("for (const how of ['card']) {\n  test(how, pay);\n  test(`ships by ${how}`, pay);\n}").map(({ title, own }) => [title, own]), [['card', true], ['ships by card', false]]);
});

test('a file with many consts, tests and tables is read in its own length', () => {
  const start = process.hrtime.bigint();
  const rows = rowsOf(`const all = [${"'card', ".repeat(300)}];`, ...Array.from({ length: 1500 }, (_, i) => `const n${i} = '${' '.repeat(40)}';`), 'for (const how of all.filter((one) => one)) {', ...Array.from({ length: 200 }, () => '  test(how, pay);'), '}');
  assert.equal(rows.length, 60000);
  const read = readTests(Array.from({ length: 4000 }, (_, i) => `const n${i} = ['card'];\nfor (const how of n${i}) test(how, pay);\n`).join(''));
  assert.equal(ranRows(read).rows.length, 4000);
  assert.equal(ranRows(read), ranRows(read));
  assert.ok(Number(process.hrtime.bigint() - start) / 1e6 < 3000);
});
