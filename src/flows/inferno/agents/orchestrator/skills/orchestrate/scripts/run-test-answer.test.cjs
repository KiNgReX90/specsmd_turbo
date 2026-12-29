'use strict';

// The answer verify-item takes for a test put back under the base's skip that it holds and cannot prove (run-test-answer.cjs): what
// is told with it, how a test is named, what it is refused for, and how long it lasts.

const assert = require('node:assert/strict');
const test = require('node:test');

const { answerFlags, answerUsage, answeredLines, answersOver, readerLines, refuseUnknown, unansweredLines } = require('./run-test-answer.cjs');
const { JS, answeredOver, offOver } = require('./run-test-changes-fixture.cjs');

const [HELP, SHOP, TILL] = ['web/helpers.js', 'web/shop.js', 'web/till.js'];
const over = (head, ...rows) => [`${head} => {`, ...rows.map((row) => `  ${row}`), '});'];
const PLAIN = "test('plain', () => { plain(); });";
const back = (...rows) => over("test.skip('the Dutch list', ()", ...rows);
const sells = (...rows) => over("test('sells', ()", ...rows);
const MAIN = [PLAIN, ...back('read();')];
const TITLE = `${JS}: the Dutch list`;
const WHY = 'each was held against the test in its place';
/** A renamed test with half of its steps, which the reader cannot prove. */
const HELD = { main: MAIN, start: [...sells('opens(shop);', 'waits(1);'), PLAIN], now: [...over("test('sells two', ()", 'opens(shop);'), PLAIN, ...back('reads(desk);')] };
const LINE = 5;
/** The proof of an item that says what `told` does. */
const proofOf = ({ off, guarded }) => ({ tests_changed: { switched_off: off, guarded } });
const answered = (item, given = [[TITLE, WHY]], ...proofs) => answeredOver(item, given, proofs);

test('a test put back beside a renamed one that is not proven is held without an answer, and guarded with one', () => {
  assert.deepEqual(offOver(HELD).off, [`${JS}:${LINE}`]);
  const { off, guarded, refused } = answered(HELD);
  assert.deepEqual([off, refused], [[], []]);
  const [{ answer, ...line }, ...others] = guarded;
  const row = "test.skip('the Dutch list', () => {";
  assert.deepEqual([line, others], [{ file: JS, line: LINE, text: row, was: row }, []]);
  const [{ read, ...gone }, ...rest] = answer.gone;
  assert.deepEqual([{ ...answer, gone, read: typeof answer.read }, rest], [{ test: 'the Dutch list', because: WHY, read: 'string', gone: { file: JS, title: 'sells', by: 'half' } }, []]);
  assert.match(read, /^[0-9a-f]{16}$/);
});

test('an answer names each test that is gone and each a step of which came back, and is printed with a handful of them', () => {
  const start = [...Array.from({ length: 7 }, (_, at) => `test('till ${at}', () => { tills(${at}); });`), ...over("test('ships', ()", 'ships(1);', 'lands(2);', 'counts(3);'), ...over("test('lends', ()", 'lends(1);', 'pins(2);', 'owes(3);'), PLAIN];
  const now = [...over("test('ships', ()", 'ships(1);', 'lands(2);', 'if (till) counts(3);'), ...over("test('lends', ()", 'lends(1);', 'pins(2);', 'if (till) owes(3);'), PLAIN, ...back('reads(desk);')];
  const [{ answer }] = answered({ main: MAIN, start, now }).guarded;
  const tills = Array.from({ length: 7 }, (_, at) => ({ file: JS, title: `till ${at}`, by: 'half' }));
  assert.deepEqual(answer.gone.map(({ read, ...one }) => one), [...tills, { file: JS, title: 'ships', by: 'step', step: 'counts ( 3 )', at: { file: JS, line: 4 } }, { file: JS, title: 'lends', by: 'step', step: 'owes ( 3 )', at: { file: JS, line: 9 } }]);
  const half = (at) => `  gone: ${JS}: "till ${at}": no test of its file runs on with more than half of its steps`;
  const steps = [`  gone: ${JS}: "ships": its step "counts ( 3 )" came back at ${JS}:4`, `  gone: ${JS}: "lends": its step "owes ( 3 )" came back at ${JS}:9`];
  assert.deepEqual(answeredLines({ answer }), [`  answered: "${WHY}", for 9 tests told as gone`, ...[0, 1, 2, 3, 4].map(half), '  and 4 more, each in the proof']);
  const [head, ...rows] = readerLines({ answer });
  assert.match(head, new RegExp(`answered: "${WHY}"\\. Compare each test below with what stands now: what it did and nothing does any more is a finding$`));
  assert.deepEqual(rows.map((each) => each.slice(2)), [...tills.map((_, at) => half(at)), ...steps]);
  assert.deepEqual([answeredLines({}), readerLines({}), unansweredLines({})], [[], [], []]);
});

test('a test that is gone and a step of which came back is told once', () => {
  const steps = ['opens(shop);', 'sells(one);'];
  const [{ answer }] = answered({ main: MAIN, start: [...sells(...steps, 'waits(1);'), PLAIN], now: [...over("test('sells two', ()", ...steps, 'if (till) waits(1);'), PLAIN, ...back('reads(desk);')] }).guarded;
  assert.deepEqual(answer.gone.map(({ read, ...one }) => one), [{ file: JS, title: 'sells', by: 'step', step: 'waits ( 1 )', at: { file: JS, line: 4 } }]);
});

for (const [what, title, more = [], quoted = JSON.stringify(title)] of [
  ['quotes', `it's "the" list`], ['a colon', 'the list: Dutch: all'], ['backticks', 'the `Dutch` list'], ['what a shell reads', 'the $HOME $(list) \\d !', ['the $HOME $(list) \\\\d !']], ['no ASCII', 'de lijst één 列表'],
  ['a line in it', 'the Dutch\nlist', ['the Dutch\\nlist']], ['what a terminal acts on', 'the \u001b[2K list', ['the \\u001b[2K list']], ['a number like that of a line', '5: the list'],
  ['a line in a template', 'the Dutch\nlist', ['the Dutch\\nlist'], '`the Dutch\nlist`'], ['a sign by its number', 'the \u00eb\u{1f600} list', ['the \\u00eb\\u{1f600} list'], "'the \\u00eb\\u{1f600} list'"],
]) test(`a test is named by its whole title: with ${what}`, () => {
  const item = { main: [PLAIN, `test.skip(${quoted}, () => { read(); });`], start: HELD.start, now: [...HELD.now.slice(0, 4), `test.skip(${quoted}, () => { reads(desk); });`] };
  for (const name of [title, ...more]) for (const place of [`${JS}: `, `${JS}:5: `]) {
    const { guarded, refused } = answered(item, [[`${place}${name}`, WHY]]);
    assert.deepEqual([refused, guarded.map(({ answer }) => answer?.because)], [[], [WHY]], `${place}${name}`);
  }
});

test('a title that stands on two lines is named with its line, and each has an answer of its own', () => {
  const group = (name, ...rows) => [`describe('${name}', () => {`, ...rows, '});'];
  const each = (step) => [...group('one', `test.skip('the Dutch list', () => { ${step}(1); });`), ...group('two', `test.skip('the Dutch list', () => { ${step}(2); });`)];
  const item = { main: [PLAIN, ...each('read')], start: HELD.start, now: [...HELD.now.slice(0, 4), ...each('reads')] };
  const both = answered(item);
  assert.deepEqual(both.off.map(({ line }) => line), [6, 9]);
  assert.deepEqual(both.refused, [`--put-back "${TITLE}" is refused: it stands on more than one line: name one as "${JS}:6: the Dutch list" or "${JS}:9: the Dutch list"`]);
  assert.match(both.how[0], /--put-back 'web\/cart\.test\.js:6: the Dutch list' --because "<what was compared>" --put-back 'web\/cart\.test\.js:9: the Dutch list' /);
  const one = answered(item, [[`${JS}:6: the Dutch list`, WHY]]);
  assert.match(one.how[0], /^(?!.*:6: ).*--put-back 'web\/cart\.test\.js:9: the Dutch list' /);
  assert.deepEqual([one.off.map(({ line }) => line), one.guarded.map(({ line }) => line), one.refused], [[9], [6], []]);
  const [first, second] = answered(item, [[`${JS}:9: the Dutch list`, 'the second'], [`${JS}:6: the Dutch list`, 'the first']]).guarded;
  assert.deepEqual([first, second].map(({ line, answer }) => [line, answer.because]), [[6, 'the first'], [9, 'the second']]);
});

for (const [what, item, why, name = TITLE] of [
  ['a skip the base does not have', { ...HELD, main: [PLAIN] }, 'the base has no such skip of it'],
  ['one the base has with no skip', { ...HELD, main: [PLAIN, ...over("test('the Dutch list', ()", 'read();')] }, 'the base has no such skip of it'],
  ['a line with another skip that it does not have', { ...HELD, main: [PLAIN, "test.skip('the Dutch list', () => { read(); });"], now: [...HELD.now.slice(0, 4), "test.skip('the Dutch list', () => { reads(1); }); test.skip('the French list', () => { reads(2); });"] }, 'the base has no such skip of it'],
  ['a test that ran before the item', { ...HELD, start: [...HELD.start, ...over("test('the Dutch list', ()", 'read();')] }, 'a test by its title ran before the item, and fewer run now'],
  ['a line that is proven', { main: MAIN, start: [PLAIN], now: [PLAIN, ...back('reads(desk);')] }, 'nothing is held there that an answer is for'],
  ['a test that runs', HELD, 'nothing is held there that an answer is for', `${JS}: plain`],
]) test(`an answer is refused, and says so by its name: ${what}`, () => {
  assert.deepEqual(answered(item, [[name, WHY]]).refused, [`--put-back "${name}" is refused: ${why}`]);
});

test('a test with no plain title is named by nothing, and its line is held as it was', () => {
  const each = (step) => [`test.skip(title, () => { ${step}(1); });`];
  const item = { main: [PLAIN, ...each('read')], start: HELD.start, now: [...HELD.now.slice(0, 4), ...each('reads')] };
  const { off, guarded, refused } = answered(item, [[`${JS}: title`, WHY]]);
  assert.deepEqual([off.map(({ line, unanswered }) => [line, unanswered]), guarded, refused.length], [[[LINE, undefined]], [], 1]);
});

test('an answer is not taken where what stands under the skip cannot be told', () => {
  const much = Array(2700).fill('opens();');
  const { off } = answered({ ...HELD, start: [...HELD.start, ...much], now: [...HELD.now, ...much] });
  assert.match(off[0].unanswered, /^its files are too large to judge, so what stands under that skip cannot be told$/);
  assert.deepEqual(unansweredLines(off[0]), [`  not answered: ${off[0].unanswered}`]);
});

test('an answer does not free a test that ran under another name and is muted by the skip', () => {
  const item = { ...HELD, start: [...HELD.start, ...over("test('the list in Dutch', ()", 'reads(desk);', 'pays(desk);')], now: [...HELD.now.slice(0, 4), ...back('reads(desk);', 'pays(desk);')] };
  const { off, guarded } = answered(item);
  assert.deepEqual([off.length, guarded], [1, []]);
  assert.match(off[0].unanswered, /stands under that very skip/);
  const base = answered({ ...item, main: [PLAIN, ...back('reads(desk);', 'pays(desk);')] });
  assert.deepEqual([base.off.map(({ unanswered }) => unanswered), base.guarded], [['what it does ran before the item under another name, and runs less often now'], []]);
});

// How long it lasts.
const DUTCH = ["const { dutch } = require('./helpers');"];
const helper = (step) => ['function dutch() {', `  ${step}`, '}', 'module.exports = { dutch };'];
const shop = (value) => ['function shop() {', `  owes(${value});`, '}', 'module.exports = { shop };'];
/** An item whose renamed test and whose test put back run a helper, with what `more` leaves in another way. */
const lasting = ({ helps = 'opens(shop);', put = 'reads(desk);', runs = 'dutch(); shop();', heads = [], ends = [], start = [], now = [], shops = 1, around = false } = {}) => {
  const files = (rows, step, value) => ({ [JS]: [...DUTCH, "const { shop } = require('./shop');", ...rows], [HELP]: helper(step), [SHOP]: shop(value), [TILL]: ["const { shop } = require('./shop');", 'shop();'] });
  return { main: files(MAIN, 'opens(shop);', 1), start: files([...sells('dutch(); shop();', 'waits(1); waits(2);'), PLAIN, ...start], 'opens(shop);', 1), now: files([...heads, ...over("test('sells two', ()", runs), ...ends, PLAIN, ...now, ...(around ? ['if (till) {', ...back(put), '}'] : back(put))], helps, shops) };
};
const first = () => proofOf(answered(lasting()));

for (const [what, item] of [['the item as it was', lasting()], ['with a line above it', { ...lasting(), now: { ...lasting().now, [JS]: ['// A word.', ...lasting().now[JS]] } }], ['what the product does changed', lasting({ shops: 2 })],
  ['another test changed', lasting({ now: over("test('lands', ()", 'lands(1);') })]]) test(`the answer of the last proof is taken again: ${what}`, () => {
  const proof = first();
  const { off, guarded } = answered(item, [], proof);
  assert.deepEqual([off, guarded.map(({ answer }) => answer)], [[], proof.tests_changed.guarded.map(({ answer }) => answer)]);
  assert.equal(guarded[0].answer.because, WHY);
});

for (const [what, item, why] of [
  ['the test put back', lasting({ put: 'reads(two);' }), 'the test put back reads otherwise than it did'],
  ['the test in the place of the one that is gone', lasting({ runs: 'dutch(); shop(); sells(2);' }), `${JS}: "sells" reads otherwise than it did`],
  ['what stands around the test put back', lasting({ around: true }), 'the test put back reads otherwise than it did'],
  ['a helper of that', lasting({ helps: 'opens(two);' }), `${JS}: "sells" reads otherwise than it did`],
  ['one more test that is gone', lasting({ start: ["test('owes', () => { owes(1); owes(2); });"] }), `${JS}: "owes" is told as gone as well now`],
  ['one more with no plain title', lasting({ start: ['test(owes, () => { owes(1); owes(2); });'] }), `${JS}: a test with no plain title is told as gone as well now`],
]) test(`the answer of the last proof is asked again, and says why: ${what}`, () => {
  const { off, guarded, how } = answered(item, [], first());
  assert.deepEqual([off.map(({ unanswered }) => unanswered), guarded], [[`its answer is asked again: ${why}`], []]);
  assert.match(how[0], /--put-back 'web\/cart\.test\.js: the Dutch list' /);
  assert.deepEqual(answered(item, [[TITLE, 'held again']], first()).guarded.map(({ answer }) => answer.because), ['held again']);
});

test('the answer of the last proof is asked again where the condition around a step is another', () => {
  const [till, desk] = ['till', 'desk'].map((name) => `if (${name}) {\n reads(desk);\n }`);
  const proof = proofOf(answered(lasting({ put: till })));
  assert.deepEqual([lasting({ put: till }), lasting({ put: desk })].map((item) => answered(item, [], proof).off.length), [0, 1]);
});

test('the answer of the last proof is asked again where the test in the place of the one that is gone stands behind a condition', () => {
  const behind = (name) => lasting({ heads: [`if (${name}) {`], ends: ['}'] });
  const proof = proofOf(answered(behind('till')));
  assert.deepEqual([behind('till'), behind('desk')].map((item) => answered(item, [], proof).off.map(({ unanswered }) => unanswered)), [[], [`its answer is asked again: ${JS}: "sells" reads otherwise than it did`]]);
});

test('the answer of the last proof is for the file it was given for', () => {
  const other = 'web/other.test.js';
  const files = (one, two) => ({ [JS]: one, [other]: two });
  const proof = proofOf(answered({ main: files(MAIN, [PLAIN]), start: files(HELD.start, [PLAIN]), now: files(HELD.now, [PLAIN]) }));
  const { off, guarded } = answered({ main: files(MAIN, MAIN), start: files(HELD.start, [PLAIN]), now: files(HELD.now, [PLAIN, ...back('reads(desk);')]) }, [], proof);
  assert.deepEqual([off, guarded].map((some) => some.map(({ file }) => file)), [[other], [JS]]);
});

test('the answer of the last proof lasts where fewer tests are told as gone', () => {
  const proof = proofOf(answered(lasting({ start: ["test('owes', () => { owes(1); owes(2); });"] })));
  assert.equal(proof.tests_changed.guarded[0].answer.gone.length, 2);
  const { off, guarded } = answered(lasting(), [], proof);
  assert.deepEqual([off, guarded[0].answer.gone.map(({ title }) => title)], [[], ['sells']]);
});

test('the answer of the last proof opens no mute that came since', () => {
  const put = { ...lasting(), start: { ...lasting().start, [JS]: [...DUTCH, ...sells('dutch();', 'waits(1);', 'lands(4);'), PLAIN] } };
  const proof = proofOf(answered(put));
  const now = { ...put, now: { ...put.now, [HELP]: [...helper('opens(shop);'), 'desk = () => waits(1);'] } };
  assert.match(answered(now, [], proof).off[0]?.unanswered ?? '', /stands under that very skip|asked again/);
});

for (const [what, proof] of [['none', null], ['one that says nothing of tests', { tests_changed: null }], ['one with no answer in it', { tests_changed: { switched_off: [], guarded: [{ file: JS, line: 5, text: 'x', was: 'x' }] } }], ['one with no guards', { tests_changed: { switched_off: [] } }]])
  test(`a last proof with no answer leaves the line as it is: ${what}`, () => {
    const { off, guarded, refused } = answered(HELD, [], proof);
    assert.deepEqual([off.length, off[0].unanswered, guarded, refused], [1, undefined, [], []]);
  });

test('an answer is whole and stands on the one step that reads it, before anything runs', () => {
  const refused = (options, command = 'verify-item') => { try { answerUsage(command, options); } catch (error) { return [error.code, error.message]; } return null; };
  const pair = { put_backs: [TITLE], becauses: [WHY] };
  assert.equal(refused(pair), null);
  assert.equal(refused({}, 'gate'), null);
  for (const [options, said, command] of [
    [{ put_backs: [TITLE] }, `--put-back "${TITLE}" has no --because`], [{ ...pair, becauses: [''] }, `--put-back "${TITLE}" has no --because`], [{ ...pair, becauses: [' \n'] }, `--put-back "${TITLE}" has no --because`],
    [{ ...pair, becauses: ['<what was compared>'] }, `--put-back "${TITLE}" has no --because`], [{ put_backs: [TITLE, 'b'], becauses: [WHY] }, '--put-back "b" has no --because'],
    [{ becauses: [WHY] }, `--because "${WHY}" has no --put-back`], [{ ...pair, put_backs: [''] }, '--put-back names no test'], [{ put_backs: [TITLE, TITLE], becauses: [WHY, WHY] }, `--put-back "${TITLE}" is given twice`],
    [{ ...pair, wait: true }, 'verify-item takes --put-back on the call that runs the checks, and not with --wait'], [pair, 'integrate takes no --put-back and no --because', 'integrate'],
  ]) {
    const [code, message] = refused(options, command) ?? [];
    assert.equal(code, 'BAD_ARGS', said);
    assert.ok(message.startsWith(said), message);
  }
  assert.deepEqual(answerFlags({ put_backs: ['a', 'b'], becauses: ['1', '2'] }), [['--put-back', 'a'], ['--because', '1'], ['--put-back', 'b'], ['--because', '2']]);
  assert.deepEqual(answerFlags({}), []);
  assert.deepEqual(answersOver({}, []).refused(), []);
  assert.doesNotThrow(() => refuseUnknown('/nowhere', {}, [JS]));
  assert.throws(() => refuseUnknown('/nowhere', pair, [JS]), { code: 'PUT_BACK', message: /^--put-back "web\/cart\.test\.js: the Dutch list" names no test file that the item changed/ });
});
