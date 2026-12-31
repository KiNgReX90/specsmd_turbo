'use strict';

// The answer verify-item takes for a test put back under the base's skip that it holds and cannot prove (run-test-answer.cjs): what
// is told with it, how a test is named, what it is refused for, and how long it lasts.

const assert = require('node:assert/strict');
const test = require('node:test');

const { answerFlags, answerUsage, answeredLines, answersOver, readerLines, refuseUnknown, unansweredLines } = require('./run-test-answer.cjs');
const { JS, answeredOver, asked, committed, lines, offOver, told } = require('./run-test-changes-fixture.cjs');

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
/** What is told of an answer but the names of its commits, which each case makes anew. */
const unnamed = ({ gone, ...answer }) => ({ ...answer, gone: gone.map(({ commit, ...one }) => { assert.match(commit, /^[0-9a-f]{40}$/); return one; }) });

test('a test put back beside a renamed one that is not proven is held without an answer, and guarded with one', () => {
  assert.deepEqual(offOver(HELD).off, [`${JS}:${LINE}`]);
  const { off, guarded, refused } = answered(HELD);
  assert.deepEqual([off, refused], [[], []]);
  const [{ answer, ...line }, ...others] = guarded;
  const row = "test.skip('the Dutch list', () => {";
  assert.deepEqual([line, others], [{ file: JS, line: LINE, text: row, was: row }, []]);
  const [{ read, ...gone }, ...rest] = unnamed(answer).gone;
  assert.deepEqual([{ ...answer, gone, read: typeof answer.read }, rest], [{ test: 'the Dutch list', because: WHY, read: 'string', gone: { file: JS, title: 'sells', line: 1, by: 'half' } }, []]);
  assert.match(read, /^[0-9a-f]{16}$/);
});

test('an answer names each test that is gone and each a step of which came back, and is printed with a handful of them', () => {
  const start = [...Array.from({ length: 7 }, (_, at) => `test('till ${at}', () => { tills(${at}); });`), ...over("test('ships', ()", 'ships(1);', 'lands(2);', 'counts(3);'), ...over("test('lends', ()", 'lends(1);', 'pins(2);', 'owes(3);'), PLAIN];
  const now = [...over("test('ships', ()", 'ships(1);', 'lands(2);', 'if (till) counts(3);'), ...over("test('lends', ()", 'lends(1);', 'pins(2);', 'if (till) owes(3);'), PLAIN, ...back('reads(desk);')];
  const [{ answer }] = answered({ main: MAIN, start, now }).guarded;
  const tills = Array.from({ length: 7 }, (_, at) => ({ file: JS, title: `till ${at}`, line: at + 1, by: 'half' }));
  assert.deepEqual(unnamed(answer).gone.map(({ read, ...one }) => one), [...tills, { file: JS, title: 'ships', line: 8, by: 'step', step: 'counts ( 3 )', at: { file: JS, line: 4 } }, { file: JS, title: 'lends', line: 13, by: 'step', step: 'owes ( 3 )', at: { file: JS, line: 9 } }]);
  const on = (line) => `${JS}:${line} in commit ${answer.gone[0].commit.slice(0, 12)}`;
  const half = (at) => `  gone: ${on(at + 1)}: "till ${at}": no test of its file runs on with more than half of its steps`;
  const steps = [`  gone: ${on(8)}: "ships": its step "counts ( 3 )" came back at ${JS}:4`, `  gone: ${on(13)}: "lends": its step "owes ( 3 )" came back at ${JS}:9`];
  assert.deepEqual(answeredLines({ answer }), [`  answered: "${WHY}", for 9 tests told as gone`, ...[0, 1, 2, 3, 4].map(half), '  and 4 more, each in the proof']);
  const [head, ...rows] = readerLines({ answer });
  assert.match(head, new RegExp(`answered: "${WHY}"\\. Compare each test below with what stands now: what it did and nothing does any more is a finding$`));
  assert.deepEqual(rows.map((each) => each.slice(2)), [...tills.map((_, at) => half(at)), ...steps]);
  assert.deepEqual([answeredLines({}), readerLines({}), unansweredLines({})], [[], [], []]);
});

test('a test that is gone and a step of which came back is told once', () => {
  const steps = ['opens(shop);', 'sells(one);'];
  const [{ answer }] = answered({ main: MAIN, start: [...sells(...steps, 'waits(1);'), PLAIN], now: [...over("test('sells two', ()", ...steps, 'if (till) waits(1);'), PLAIN, ...back('reads(desk);')] }).guarded;
  assert.deepEqual(unnamed(answer).gone.map(({ read, ...one }) => one), [{ file: JS, title: 'sells', line: 1, by: 'step', step: 'waits ( 1 )', at: { file: JS, line: 4 } }]);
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

// A test whose title is no plain text is named by its line and that title as its code writes it.
const KIND = "const kind = 'Dutch';";
/** An item that puts back a test the base skips as `put` writes it with a step in it, behind `head`, and in the base with `was` in the place of that. */
const coded = (put, { head = [KIND], was = head, start = HELD.start, gone = HELD.now.slice(0, 4), ...more } = {}) => ({ main: { [JS]: [...was, PLAIN, ...put('read();')], ...more.main }, start: { [JS]: [...was, ...start], ...more.main }, now: { [JS]: [...head, ...gone, ...put('reads(desk);')], ...more.now } });
const skipped = (title) => (step) => over(`test.skip(${title}, ()`, step);
/** Where the line of a skip stands in what an item leaves, by its number. */
const lineOf = (item, part = 'test.skip(') => item.now[JS].findIndex((row) => row.includes(part)) + 1;
const LISTED = '`the ${kind} list`';
for (const [what, title, item = coded(skipped(title))] of [
  ['a template', LISTED], ['a name', 'kind'], ['a sum', "'the ' + kind"], ['a name of nothing the file gives', '`the ${process.env.KIND} list`'],
  ['a row of a loop', '`${row} is listed`', coded((step) => ["for (const row of ['one', 'two']) {", `  test.skip(\`\${row} is listed\`, () => { ${step} });`, '}'])],
  ['a name that a hook says as well', 'kind', ((item) => ({ ...item, main: { [JS]: item.main[JS].map((row) => row.replace('kind, 2', 'kind, 1')) } }))(coded(skipped('kind'), { head: [KIND, 'beforeEach(() => { opens(kind, 2); });'] }))],
  ['one in a group', 'kind', coded((step) => ["describe('the shop', () => {", `  test.skip(kind, () => { ${step} });`, '});'])],
  ['a name of another file that stayed', 'KIND', coded(skipped('KIND'), { head: ["const { KIND } = require('./helpers');"], main: { [HELP]: ["exports.KIND = 'Dutch';"] }, now: { [HELP]: ["exports.KIND = 'Dutch';"] } })],
  ['a name of another file that says something else otherwise', 'KIND', coded(skipped('KIND'), { head: ["const { KIND } = require('./helpers');"], main: { [HELP]: ["export const KIND = 'Dutch';", 'export const till = 1;'] }, now: { [HELP]: ["export const KIND = 'Dutch';", 'export const till = 2;'] } })],
  ['a name beside another that is given another value', 'kind', coded(skipped('kind'), { head: [KIND, 'const till = 2;'], was: [KIND, 'const till = 1;'] })],
]) test(`a test whose title is ${what} is answered by its line and its code, and the held line prints that call`, () => {
  const line = lineOf(item);
  const held = answered(item, []);
  assert.deepEqual([held.off.map((entry) => [entry.line, entry.gone?.map((one) => one.title)]), held.guarded], [[[line, ['sells']]], []]);
  const name = `${JS}:${line}: ${title}`;
  assert.ok(held.how[0].includes(`--put-back '${name.replaceAll("'", "'\\''")}' --because "<what was compared>"`), held.how[0]);
  const { off, guarded, refused } = answered(item, [[name, WHY]]);
  assert.deepEqual([off, refused, guarded.map(({ answer: { gone, read, ...one } }) => [one, gone.length])], [[], [], [[{ test: title, code: true, because: WHY }, 1]]]);
  const again = answered(item, [], proofOf({ off, guarded }));
  const [now, then] = [again.guarded, guarded].map((some) => some.map((one) => ({ ...one, answer: unnamed(one.answer) })));
  assert.deepEqual([again.off, now], [[], then]);
});

test('a test whose title is no plain text is answered as well where nothing is told as gone, and held without that', () => {
  const item = coded(skipped(LISTED), { start: [PLAIN], gone: [PLAIN] });
  const held = answered(item, []);
  assert.deepEqual([held.off.map(({ line, gone }) => [line, gone]), held.how.length], [[[3, undefined]], 1]);
  const { off, guarded } = answered(item, [[`${JS}:3: ${LISTED}`, WHY]]);
  assert.deepEqual([off, guarded.map(({ answer }) => answer.gone)], [[], [[]]]);
  assert.deepEqual(answeredLines(guarded[0]), [`  answered: "${WHY}", for 0 tests told as gone`]);
  assert.match(readerLines(guarded[0]).join(), /No test is told as gone: its title is no plain text$/);
});

test('an answer by code opens no mute, and is asked again where the test reads otherwise', () => {
  const item = coded(skipped(LISTED));
  const name = `${JS}:${lineOf(item)}: ${LISTED}`;
  const mute = { ...item, now: { [JS]: item.now[JS].map((row) => row.replace('reads(desk);', 'waits(1);')) } };
  assert.match(answered(mute, [[name, WHY]]).off[0]?.unanswered ?? '', /^"waits \( 1 \)" of "sells" stands under that very skip at/);
  const other = { ...item, now: { [JS]: item.now[JS].map((row) => row.replace('reads(desk);', 'reads(two);')) } };
  assert.match(answered(other, [], proofOf(answered(item, [[name, WHY]]))).off[0]?.unanswered ?? '', /^its answer is asked again: the test put back reads otherwise than it did$/);
});

test('an answer by a title is none for a test that is written by a name of the same word', () => {
  const plain = coded(skipped("'kind'"));
  const { off } = answered(coded(skipped('kind')), [], proofOf(answered(plain, [[`${JS}: kind`, WHY]])));
  assert.deepEqual(off.map(({ unanswered }) => unanswered), [undefined]);
});

test('an answer by the title of a group is for nothing where a test in it is put back by its code', () => {
  const item = coded((step) => ["describe('the shop', () => {", `  test.skip(kind, () => { ${step} });`, '});']);
  assert.deepEqual(answered(item, [[`${JS}: the shop`, WHY]]).refused, [`--put-back "${JS}: the shop" is refused: nothing is held there that an answer is for`]);
});

test('an answer by code is taken where each of two lines of the base skips the test, and refused where one runs it', () => {
  const item = coded(skipped(LISTED));
  const [held, runs] = [item.main[JS], [KIND, PLAIN, ...over(`test(${LISTED}, ()`, 'read();')]].map((rows) => committed({ [JS]: lines(...rows) }));
  const from = committed({ [JS]: lines(...item.start[JS]) });
  const by = (tips) => told(from, { [JS]: lines(...item.now[JS]) }, [], tips, ['a'], answersOver({ put_backs: [`${JS}:${lineOf(item)}: ${LISTED}`], becauses: [WHY] }, []));
  assert.deepEqual([[held, held], [held, runs], [runs, held]].map((tips) => by(tips).off.length), [0, 1, 1]);
});

const TWO = (step) => [...skipped(LISTED)(step), ...skipped(LISTED)('lists(2);')];
for (const [what, item, why, title = LISTED] of [
  ['it stands twice in the file', { ...coded(skipped(LISTED)), now: { [JS]: [KIND, ...HELD.now.slice(0, 4), ...TWO('reads(desk);')] } }, 'more than one test is written so, in the file or in the base'],
  ['it stands twice in the base', { ...coded(skipped(LISTED)), main: { [JS]: [KIND, PLAIN, ...TWO('read();')] } }, 'more than one test is written so, in the file or in the base'],
  ['the base runs it', { ...coded(skipped(LISTED)), main: { [JS]: [KIND, PLAIN, ...over(`test(${LISTED}, ()`, 'read();')] } }, 'the base has no such skip of it'],
  ['the base has none', { ...coded(skipped(LISTED)), main: { [JS]: [KIND, PLAIN] } }, 'the base has no such skip of it'],
  ['the base has it in other words', { ...coded(skipped(LISTED)), main: { [JS]: [KIND, PLAIN, ...skipped('`the ${kind}`')('read();')] } }, 'the base has no such skip of it'],
  ['it ran before the item', coded(skipped(LISTED), { start: [...HELD.start, ...over(`test(${LISTED}, ()`, 'read();')] }), 'a test by its title ran before the item, and fewer run now'],
  ['its group does something else beside it', { ...coded((step) => [`describe.skip(${LISTED}, () => {`, `  test('in', () => { ${step} });`, '});']), now: { [JS]: [KIND, ...HELD.now.slice(0, 4), `describe.skip(${LISTED}, () => {`, '  dutch();', "  test('in', () => { reads(desk); });", '});'] } }, 'the base has no such skip of it'],
  ['a name in it means another text', coded(skipped(LISTED), { was: ["const kind = 'French';"] }), 'a name in its title means another text than in the base'],
  ['a name in it is given another text further down', coded(skipped(LISTED), { was: ["let kind = 'Dutch';"], head: ["let kind = 'Dutch';", "kind = 'French';"] }), 'a name in its title means another text than in the base'],
  ['a name in it is made of another', coded(skipped(LISTED), { was: ["const till = 'French';", 'const kind = till;'], head: ["const till = 'Dutch';", 'const kind = till;'] }), 'a name in its title means another text than in the base'],
  ['a name in it is of another file, which gives another text', coded(skipped(LISTED), { head: ["const { kind } = require('./helpers');"], main: { [HELP]: ["exports.kind = 'French';"] }, now: { [HELP]: ["exports.kind = 'Dutch';"] } }), 'a name in its title means another text than in the base'],
  ['a name in it is of a file that hands it on', coded(skipped(LISTED), { head: ["const { kind } = require('./helpers');"], main: { [HELP]: ["export * from './till';"], [TILL]: ["export const kind = 'French';"] }, now: { [HELP]: ["export * from './till';"], [TILL]: ["export const kind = 'Dutch';"] } }), 'a name in its title means another text than in the base'],
  ['a name in it is of another file by another name', coded(skipped(LISTED), { head: ["const { till: kind } = require('./helpers');"], main: { [HELP]: ["export const till = 'French';", "export const kind = 'Dutch';"] }, now: { [HELP]: ["export const till = 'Dutch';", "export const kind = 'Dutch';"] } }), 'a name in its title means another text than in the base'],
  ['a name in it is given another text in its group', { ...coded((step) => ["describe('the shop', () => {", "  const kind = 'Dutch';", `  test.skip(${LISTED}, () => { ${step} });`, '});'], { head: [] }), main: { [JS]: [PLAIN, "describe('the shop', () => {", "  const kind = 'French';", `  test.skip(${LISTED}, () => { read(); });`, '});'] } }, 'a name in its title means another text than in the base'],
  ['the rows of its loop are others', { ...coded((step) => ["for (const kind of ['one']) {", `  test.skip(${LISTED}, () => { ${step} });`, '}'], { head: [] }), main: { [JS]: [PLAIN, "for (const kind of ['one', 'two']) {", `  test.skip(${LISTED}, () => { read(); });`, '}'] } }, 'a name in its title means another text than in the base'],
  ['a name in the title of its group means another text', coded((step) => [`describe(${LISTED}, () => {`, `  test.skip(\`it\${1}\`, () => { ${step} });`, '});'], { was: ["const kind = 'French';"] }), 'a name in its title means another text than in the base', '`it${1}`'],
]) test(`an answer by code is refused, and the held line prints no call for it, where ${what}`, () => {
  const line = lineOf(item, title);
  const { off, guarded, refused } = answered(item, [[`${JS}:${line}: ${title}`, WHY]]);
  assert.deepEqual([off.length > 0, guarded, refused], [true, [], [`--put-back ${JSON.stringify(`${JS}:${line}: ${title}`)} is refused: ${why}`]]);
  assert.deepEqual(answered(item, []).how, []);
});

test('a skip that a group asks by a function is no test, and an answer by the title of that group says so', () => {
  const put = (step) => ["describe('the Dutch list', () => {", "  test.skip(() => true, 'why');", `  test('in', () => { ${step} });`, '});'];
  const item = coded(put);
  for (const name of [TITLE, `${JS}:${lineOf(item)}: () => true`]) {
    const { off, guarded, refused } = answered(item, [[name, WHY]]);
    assert.deepEqual([off.length, guarded, refused], [1, [], [`--put-back "${name}" is refused: it skips what stands around it by a function, and what that skips cannot be told`]]);
  }
  assert.deepEqual(answered(item, []).how, []);
});

test('an answer is not taken where what stands under the skip cannot be told', () => {
  const asked = (many) => ((much) => answered({ ...HELD, start: [...HELD.start, ...much], now: [...HELD.now, ...much] }))(Array(many).fill('opens();'));
  // More is judged with an answer than without one.
  assert.deepEqual(asked(2700).off, []);
  const { off } = asked(3600);
  assert.match(off[0].unanswered, /^its files are too large to judge within 40 million, so what stands under that skip cannot be told$/);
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

test('an answer reads what the tests ran at each commit by few calls of git, however many there are', () => {
  // Each commit changes two files that `desk.lands(1)` may run something of, and a step of the test came back behind a condition.
  const files = (rows, at) => ({ [JS]: rows, [HELP]: helper(`opens(${at});`), [SHOP]: shop(at) });
  const ships = (...rows) => over("test('ships', ()", 'desk.lands(1);', ...rows);
  const item = (many) => ({
    main: files(MAIN, 0), start: files([...sells('opens(shop);', 'waits(1);'), ...ships('counts(3);'), PLAIN], 0), now: files([...over("test('sells two', ()", 'opens(shop);'), ...ships('if (till) counts(3);'), PLAIN, ...back('reads(desk);')], 99),
    since: Array.from({ length: many }, (_, at) => [files([...sells('opens(shop);', 'waits(1);'), ...ships('counts(3);', `lists(${at});`), PLAIN], at + 1), 'Item: x']),
  });
  const more = [2, 12].map((many) => {
    answered(item(many), []);
    const without = asked();
    assert.deepEqual(answered(item(many)).guarded[0].answer.gone.map(({ title }) => title), ['sells', 'ships']);
    return asked() - without;
  });
  assert.equal(more[1], more[0]);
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
  assert.deepEqual([off, guarded.map(({ answer }) => unnamed(answer))], [[], proof.tests_changed.guarded.map(({ answer }) => unnamed(answer))]);
  assert.equal(guarded[0].answer.because, WHY);
});

for (const [what, item, why] of [
  ['the test put back', lasting({ put: 'reads(two);' }), 'the test put back reads otherwise than it did'],
  ['the test in the place of the one that is gone', lasting({ runs: 'dutch(); shop(); sells(2);' }), `${JS}:3 in commit <start>: "sells" reads otherwise than it did`],
  ['what stands around the test put back', lasting({ around: true }), 'the test put back reads otherwise than it did'],
  ['a helper of that', lasting({ helps: 'opens(two);' }), `${JS}:3 in commit <start>: "sells" reads otherwise than it did`],
  ['one more test that is gone', lasting({ start: ["test('owes', () => { owes(1); owes(2); });"] }), `${JS}:8 in commit <start>: "owes" is told as gone as well now`],
  ['one more with no plain title', lasting({ start: ['test(owes, () => { owes(1); owes(2); });'] }), `${JS}:8 in commit <start>: a test with no plain title, written "owes" is told as gone as well now`],
]) test(`the answer of the last proof is asked again, and says why: ${what}`, () => {
  const { off, guarded, how } = answered(item, [], first());
  assert.deepEqual([off.map(({ unanswered }) => unanswered.replace(/(?<= in commit )[0-9a-f]{12}(?=: )/, '<start>')), guarded], [[`its answer is asked again: ${why}`], []]);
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
  assert.deepEqual([behind('till'), behind('desk')].map((item) => answered(item, [], proof).off.map(({ unanswered }) => unanswered.replace(/[0-9a-f]{12}/, '<start>'))), [[], [`its answer is asked again: ${JS}:3 in commit <start>: "sells" reads otherwise than it did`]]);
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
