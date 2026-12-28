'use strict';

// Whether a test still calls a name as often, and as surely, as it did, whatever else it says there (run-test-often.cjs).

const assert = require('node:assert/strict');
const test = require('node:test');

const { readTests } = require('./run-test-calls.cjs');
const { asOften, askedBy, givesAnew, noMore } = require('./run-test-often.cjs');
const { stepsOfFile } = require('./run-test-steps.cjs');

const stepsOf = (rows) => stepsOfFile(readTests(`${["test('sells', async (t) => {", ...rows, '});'].join('\n')}\n`)).tests[0].steps;
const often = (then, now, name = 'clicks', call = true) => asOften(stepsOf(then), stepsOf(now), name, call);

for (const [what, then, now, name, call] of [
  ['with another value', ['clicks(shop);'], ['clicks(desk);']],
  ['once more', ['clicks(shop);'], ['clicks(desk);', 'clicks(till);']],
  ['in another order', ['clicks(shop);', 'expect(clicks(desk)).toBe(1);'], ['expect(clicks(till)).toBe(1);', 'clicks(one);']],
  ['twice in one step', ['clicks(clicks(shop));'], ['pays(clicks(one), clicks(two));']],
  ['on something else', ['desk.clicks(shop);'], ['till.clicks(shop);']],
  ['and is looked at now', ['clicks(shop);'], ['expect(clicks(desk)).toBe(1);']],
  ['behind the same condition', ['if (till) {', '  clicks(shop);', '}'], ['if (till) {', '  clicks(desk);', '}']],
  ['behind no condition any more', ['if (till) {', '  clicks(shop);', '}'], ['clicks(desk);']],
  ['behind the same words of a list', ['rows.some((row) => clicks(row, 1));'], ['rows.some((row) => clicks(row, 2));']],
  ['in a loop over what the same call gives', ["const { rows } = lists('shop');", 'for (const row of rows) {', '  clicks(row);', '}'], ["const { rows } = lists('shop');", 'for (const row of rows) {', '  clicks(row, 1);', '}']],
  ['on what the same call gives for another value', ["const desk = await opens('shop');", 'desk.clicks(1);'], ["const desk = await opens('till', { on: 1 });", 'desk.clicks(2);']],
  ['on what another call gives', ["const desk = await opens('shop');", 'desk.clicks(1);'], ["const desk = await makes('shop');", 'desk.clicks(1);']],
  ['beside one that has a condition, in another order', ['if (till) {', '  clicks(shop);', '}', 'clicks(desk);'], ['clicks(one);', 'if (till) {', '  clicks(two);', '}']],
  ['beside one in a condition, in another order', ['till && clicks(shop);', 'clicks(desk);'], ['clicks(one);', 'till && clicks(two);']],
  ['on what a list gives for another value', ['const { clicks } = lists(row => row.on);', 'clicks(1);'], ['const { clicks } = lists(row => row.off);', 'clicks(2);']],
  ['beside one in a condition, behind a way out no more', ['if (!land) return;', 'till && clicks(shop);', 'clicks(desk);'], ['clicks(one);', 'till && clicks(two);']],
  ['as a name', ['pays(card);'], ['counts(card);'], 'card', false],
  ['as a text', ["pays('card');"], ["counts('card');"], 'card', false],
]) test(`a test calls as often as before: ${what}`, () => assert.equal(often(then, now, name, call), true));

for (const [what, then, now, name, call] of [
  ['one of two', ['clicks(shop);', 'clicks(one);'], ['clicks(desk);']],
  ['one of two in one step', ['clicks(clicks(shop));'], ['clicks(desk);']],
  ['by a name that only holds it', ['clicks(shop);'], ['clicksOn(desk);']],
  ['as a name now', ['clicks(shop);'], ['later(clicks);']],
  ['behind a condition', ['clicks(shop);'], ['if (till) {', '  clicks(desk);', '}']],
  ['behind a condition in its own statement', ['clicks(shop);'], ['till && clicks(desk);']],
  ['behind another condition', ['if (till) {', '  clicks(shop);', '}'], ['if (desk) {', '  clicks(shop);', '}']],
  ['behind other words of a list', ['rows.some((row) => clicks(row, 1));'], ['lands.some((row) => clicks(row, 1));']],
  ['behind a way out', ['clicks(shop);'], ['if (!till) return;', 'clicks(desk);']],
  ['in a list', ['clicks(shop);'], ['rows.forEach(() => clicks(desk));']],
  ['in no loop any more', ['for (const row of rows) {', '  clicks(row);', '}'], ['clicks(shop);']],
  ['in no list any more', ['rows.forEach((row) => clicks(row));'], ['clicks(shop);']],
  ['in a loop over what another value gives', ["const { rows } = lists('shop');", 'for (const row of rows) {', '  clicks(row);', '}'], ["const { rows } = lists('till');", 'for (const row of rows) {', '  clicks(row);', '}']],
  ['no name', ['pays(card);'], ['counts(1);'], 'card', false],
  ['no text', ["pays('card');"], ['counts(1);'], 'card', false],
  ['in a function that it calls itself', ['const later = () => {', '  clicks(shop);', '};', 'later();'], ['clicks(desk);']],
  ['in a call, and no name', ['pays(card);'], ['card(1);'], 'card', false],
]) test(`a test calls less than before: ${what}`, () => assert.equal(often(then, now, name, call), false));

test('a name in the place of a function is called for nothing that shows', () => {
  const [then, now] = ['desk', 'till'].map((shop) => stepsOfFile(readTests(`test('sells', ${shop}.clicks);\n`)).tests[0].steps);
  assert.equal(asOften(then, now, 'clicks', true), false);
});

const GIVES = 'const { page , rows } = desk';
const TAKES = 'opens from ./desk';
const gives = (value) => `const desk = await opens ( ${value} )`;
for (const [what, now, then, more] of [
  ['the same', [GIVES], [GIVES]],
  ['fewer', [], ['if ( till ) {']],
  ['a call for another value', [GIVES, gives("'till' , { on : f ( 1 ) }"), TAKES], [GIVES, gives("'shop (one'"), TAKES]],
  ['a value of a file that is the same', ['const desk = opens', `${TAKES} changed`], ['const desk = opens', TAKES], () => 'same'],
  ['a function by another name of a file that is the same', [`if ( opens ( ) ) {`, 'pays as opens from ./desk changed'], ['if ( opens ( ) ) {', 'pays as opens from ./desk'], () => 'same'],
  ['a call for another value beside a text that says its name', [gives("'till'"), "if ( till === 'the desk' ) {"], [gives("'shop'"), "if ( till === 'the desk' ) {"]],
  ['a function of a file that does what it did', [GIVES, gives("'shop'"), `${TAKES} changed`], [GIVES, gives("'shop'"), TAKES]],
]) test(`a step waits for no more than before: ${what}`, () => assert.equal(noMore(now, then, more ?? (() => 'words')), true));
for (const [what, now, then, still] of [
  ['a condition', ['if ( till ) {'], []],
  ['a call for another value that a condition asks for', [gives("'till'"), 'if ( desk ) {'], [gives("'shop'"), 'if ( desk ) {']],
  ['one that a condition asks for by another name', [gives("'till'"), GIVES, 'if ( rows ) {'], [gives("'shop'"), GIVES, 'if ( rows ) {']],
  ['a call for another value by other names', ["const { page } = opens ( 'till' )"], ["const { rows } = opens ( 'till' )"]],
  ['a call beside the one it had', [gives("'shop'"), gives("'till'")], [gives("'shop'")]],
  ['another function', ["const desk = makes ( 'shop' )"], ["const desk = opens ( 'shop' )"]],
  ['another value', ['const rows = [ ]'], ['const rows = [ 1 ]']],
  ['another call of the language', ['const rows = Array ( 0 )'], ['const rows = Array ( 1 )']],
  ['a name that is given something twice', [`${gives("'till'")} ; desk = 1`], [`${gives("'shop'")} ; desk = 1`]],
  ['a function of a file that does less', [gives("'shop'"), `${TAKES} changed`], [gives("'shop'"), TAKES], () => null],
  ['a function of a file that a condition asks', [`if ( opens ( ) ) {`, `${TAKES} changed`], ['if ( opens ( ) ) {', TAKES]],
  ['a value of a file', ['const desk = opens', `${TAKES} changed`], ['const desk = opens', TAKES]],
  ['a function of another file', [gives("'shop'"), 'opens from ./till changed'], [gives("'shop'"), TAKES]],
]) test(`a step waits for more than before: ${what}`, () => assert.equal(noMore(now, then, still ?? (() => 'words')), false));

test('a function of a file that changed is another one, unless it is told', () => assert.equal(noMore([`${TAKES} changed`], [TAKES]), false));

for (const [what, then, now, anew] of [
  ['as before', ['const clicks = later(1);'], ['const clicks = later(1);', 'clicks(1);'], false],
  ['another value', ['clicks(1);'], ['const clicks = later(1);', 'clicks(1);'], true],
  ['a field', ['clicks(1);'], ['clicks.on = later(1);', 'clicks(1);'], true],
  ['a call of its own', ["const desk = opens('shop');", 'desk.clicks(1);'], ['const desk = { clicks() { } };', 'desk.clicks(1);'], true],
  ['to another', ['clicks(1);'], ['later(clicks);', 'clicks(1);'], true],
  ['nothing', ['clicks(1);'], ['clicks(2);'], false],
  ['to the same step as before', ['later(clicks);', 'clicks(1);'], ['later(clicks);', 'clicks(2);'], false],
  ['by the same call for another value', ["const { clicks } = opens('shop');"], ["const { clicks } = opens('till', 1);"], false],
  ['by another call', ["const { clicks } = opens('shop');"], ["const { clicks } = makes('shop');"], true],
  ['beside the same call', ["const { clicks } = opens('shop');"], ["const { clicks } = opens('till');", 'later(clicks);'], true],
  ['to the same call that gives it', ["const { clicks } = opens('shop');"], ['const { clicks } = opens(clicks);'], true],
  ['by the same call, in the place of the one it had', ["const { clicks } = opens('shop');", 'clicks(1);'], ["let { clicks } = opens('shop');", "clicks = opens('till');"], true],
]) test(`a name is given something anew: ${what}`, () => assert.equal(givesAnew(stepsOf(then), stepsOf(now), 'clicks'), anew));

/** A list like `texts` that counts in `asked` how often one of them is read. */
const counting = (texts, asked) => new Proxy(texts, { get: (all, key) => { if (typeof key === 'string' && /^\d+$/.test(key)) asked.times += 1; return Reflect.get(all, key); } });
/** A test of so many steps, each behind a way out of its own and all by one name. */
const guarded = (many, more) => Array.from({ length: many }, (_, at) => `clicks(${at}${more}); if (tills.at(${at})) return;`);

test('what a long test waits for is read once, however many of its steps ask for it', () => {
  const [few, many] = [10, 40].map((count) => {
    const asked = { times: 0 };
    const [then, now] = ['', ', 1'].map((more) => stepsOf([...guarded(count, more), 'counts(1);']));
    const all = counting(then.at(-1).waits, asked);
    for (const { waits } of [...then, ...now]) noMore(waits, all, () => 'words', ['tills']);
    return asked.times / all.length;
  });
  assert.ok(few >= 1);
  assert.equal(many, few);
});

test('what a step asks for is read once, however often that is asked', () => {
  const asked = { times: 0 };
  const last = stepsOf([...guarded(10, ''), 'counts(1);']).at(-1);
  const step = { ...last, waits: counting(last.waits, asked) };
  const first = askedBy(step);
  const { times } = asked;
  assert.ok(first.has('tills') && times >= 10);
  assert.deepEqual([askedBy(step), asked.times], [first, times]);
});

test('a test of more steps by one name is asked for no more than they say', () => {
  const [few, many] = [10, 40].map((count) => {
    const asked = { times: 0 };
    const [then, now] = ['', ', 1'].map((more) => stepsOf(guarded(count, more)).map((step) => ({ ...step, waits: counting(step.waits, asked) })));
    const said = [...then, ...now].reduce((sum, { waits }) => sum + waits.length, 0);
    // The step that is most like the first one is the last that is looked at.
    assert.equal(asOften(then, now.reverse(), 'clicks', true), true);
    return asked.times / said;
  });
  assert.ok(many <= few * 1.5, `${few} times each, and then ${many}`);
});
