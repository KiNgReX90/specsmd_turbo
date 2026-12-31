'use strict';

// What the caller and both readers get to compare with an answer for a test put back (run-test-answer.cjs, run-test-put-back.cjs): each test
// that is gone where it can be found, the steps that only may stand under the skip by their place, and what failed where a read did.

const assert = require('node:assert/strict');
const test = require('node:test');

const { answeredLines, answersOver, readerLines, unansweredLines } = require('./run-test-answer.cjs');
const { readTests } = require('./run-test-calls.cjs');
const { testsChanged } = require('./run-test-changes.cjs');
const { JS, answeredOver, git, lines, offOver } = require('./run-test-changes-fixture.cjs');
const { namedIn } = require('./run-test-gone.cjs');
const { goneLine, offLines } = require('./run-test-put-back.cjs');
const { wentOver } = require('./run-test-went.cjs');

const over = (head, ...rows) => [`${head} => {`, ...rows.map((row) => `  ${row}`), '});'];
const PLAIN = "test('plain', () => { plain(); });";
const back = (...rows) => over("test.skip('the Dutch list', ()", ...rows);
const MAIN = [PLAIN, ...back('read();')];
const [TITLE, WHY] = [`${JS}: the Dutch list`, 'each was held against the test in its place'];
const HALF = 'no test of its file runs on with more than half of its steps';
const proofOf = ({ off, guarded }) => ({ tests_changed: { switched_off: off, guarded } });
const answered = (item, given = [[TITLE, WHY]], ...proofs) => answeredOver(item, given, proofs);
const row = ({ file, line, commit }) => git(['show', `${commit}:${file}`]).split('\n')[line - 1];
const short = (sha) => sha.slice(0, 12);

/** Two tests of one file with no plain title that are gone, behind the lines `above`. */
const untitled = (...above) => ({ main: MAIN, start: [...above, 'test(one, () => { sells(1); });', PLAIN, 'test(`${two} list`, () => { sells(2); });'], now: [PLAIN, ...back('reads(desk);')] });

test('two tests with no plain title that are gone are two lines that differ, each where that test stands, on the held line and in the answer', () => {
  const [{ line, text, gone }] = answered(untitled(), []).off;
  const said = (one) => `  gone: ${JS}:${one.line} in commit ${short(one.commit)}: a test with no plain title, written`;
  assert.deepEqual(gone.map((one) => [one.line, one.written, row(one)]), [[1, 'one', 'test(one, () => { sells(1); });'], [3, '`${two} list`', 'test(`${two} list`, () => { sells(2); });']]);
  const told = (some) => [`${said(some[0])} "one": ${HALF}`, `${said(some[1])} "\`\${two} list\`": ${HALF}`];
  assert.deepEqual(offLines({ file: JS, line, text, gone }).slice(1), told(gone));
  const [{ answer }] = answered(untitled()).guarded;
  assert.deepEqual(answer.gone.map(row), gone.map(row));
  assert.deepEqual(answeredLines({ answer }).slice(1), told(answer.gone));
  assert.deepEqual(readerLines({ answer }).slice(1).map((each) => each.slice(2)), told(answer.gone));
});

test('an answer holds after lines are added above the tests that are gone and their commits have other names, and tells where they stand then', () => {
  const [{ answer: first }] = answered(untitled()).guarded;
  const { off, guarded: [{ answer }] } = answered(untitled('// A word.', '// And one more.'), [], proofOf({ off: [], guarded: [{ file: JS, line: 2, answer: first }] }));
  assert.deepEqual([off, answer.because, answer.gone.map(({ read }) => read)], [[], WHY, first.gone.map(({ read }) => read)]);
  assert.deepEqual([first, answer].map(({ gone }) => gone.map(({ line }) => line)), [[1, 3], [3, 5]]);
  assert.notEqual(answer.gone[0].commit, first.gone[0].commit);
  assert.deepEqual(answer.gone.map(row), first.gone.map(row));
});

test('a row, a test of a commit since the start and one whose call goes on over lines each stand where they are told', () => {
  const rows = ['for (const each of [', '  till,', '  desk,', ']) test(each, () => { sells(each); });'];
  const wide = ['test(', "  'wide',", '  () => { sells(3); },', ');'];
  const start = [...rows, ...wide, PLAIN];
  const [{ answer: { gone } }] = answered({ main: MAIN, start, now: [PLAIN, ...back('reads(desk);')] }).guarded;
  assert.deepEqual(gone.map((one) => [one.title, one.written, one.row, one.line, row(one)]), [['wide', undefined, undefined, 5, 'test('], [null, 'each', 'till', 2, '  till,'], [null, 'each', 'desk', 3, '  desk,']]);
  assert.match(goneLine(gone[1]), /: a test with no plain title, written "each", for the row "till": /);
  const ships = (...steps) => over("test('ships', ()", 'ships(1);', ...steps);
  const later = answered({ main: MAIN, start: [PLAIN], since: [[['// A word.', PLAIN, ...ships('counts(3);')], 'Item: x']], now: [PLAIN, ...ships('if (till) counts(3);'), ...back('reads(desk);')] });
  for (const { gone: some = [], answer } of [...later.off, ...later.guarded]) for (const one of answer?.gone ?? some) assert.equal(row(one), "test('ships', () => {", JSON.stringify(one));
});

test('a test whose title is a whole function is told by the start of that, also to the readers, who find it by its line', () => {
  const start = ['test((context) => {', `  sells('${'a'.repeat(90)}');`, '});', PLAIN];
  const [{ answer }] = answered({ main: MAIN, start, now: [PLAIN, ...back('reads(desk);')] }).guarded;
  assert.deepEqual([answer.gone[0].line, answer.gone[0].written], [1, start.slice(0, 3).join('\n').slice(5, -2)]);
  for (const said of [answeredLines({ answer }), readerLines({ answer })]) assert.match(said[1], /: a test with no plain title, written "\(context\) => \{\\n {2}sells\('a{53}\.\.\.": /);
});

test('a table over lines stands where the call begins that gives its title, and each row that is told by itself where that row does', () => {
  const start = [PLAIN, 'test', "  .concurrent('lends', () => { lends(1); });", 'test.each([', '  ...tills,', "])('owes %s', (each) => { owes(each); });", 'test.each([', '  1,', '  2,', "])('sells %s', (each) => { sells(each); });"];
  const [{ answer: { gone } }] = answered({ main: MAIN, start, now: [PLAIN, ...back('reads(desk);')] }).guarded;
  assert.deepEqual(gone.map((one) => [one.title, one.line, row(one)]), [['lends', 2, 'test'], ['owes %s', 6, start[5]], ['sells 1', 8, '  1,'], ['sells 2', 9, '  2,']]);
});

test('every test that is gone stands in the proof of a held line, a handful of them in its print', () => {
  for (const [length, last] of [[5, /^ {2}gone: .*"till 4"/], [7, /^ {2}and 2 more, each in the proof$/]]) {
    const start = [...Array.from({ length }, (_, at) => `test('till ${at}', () => { tills(${at}); });`), PLAIN];
    const [held] = answered({ main: MAIN, start, now: [PLAIN, ...back('reads(desk);')] }, []).off;
    assert.deepEqual(held.gone.map(({ title, line }) => [title, line]), Array.from({ length }, (_, at) => [`till ${at}`, at + 1]));
    assert.equal(offLines(held).length, Math.min(length, 6) + 1);
    assert.match(offLines(held).at(-1), last);
  }
});

test('an answer that is asked again names the test it is for by its place, and one more with no plain title as one more', () => {
  const [{ answer }] = answered(untitled()).guarded;
  const more = { ...untitled(), start: [...untitled().start, 'test(three, () => { owes(1); });'] };
  const [{ unanswered }] = answered(more, [], proofOf({ off: [], guarded: [{ file: JS, line: 2, answer }] })).off;
  assert.match(unanswered, /^its answer is asked again: web\/cart\.test\.js:4 in commit [0-9a-f]{12}: a test with no plain title, written "three" is told as gone as well now$/);
  const old = { ...answer, gone: answer.gone.map(({ line, commit, written, ...one }) => ({ ...one, read: 'other' })) };
  assert.match(answered(untitled(), [], proofOf({ off: [], guarded: [{ file: JS, line: 2, answer: old }] })).off[0].unanswered, /written "one" reads otherwise than it did, or the version before that took its answer read it another way$/);
});

// What a read that failed says.
const OTHER = 'web/till.test.js';
const HELD = { main: MAIN, start: [...over("test('sells', ()", 'opens(shop);', 'waits(1);'), PLAIN], now: [...over("test('sells two', ()", 'opens(shop);'), PLAIN, ...back('reads(desk);')] };
/** What is told of an item with an answer where git fails to tell what was committed in `file`, with `error` or an error of that message, and the call that `readsOn`. */
function failing(item, file, error) {
  offOver(item);
  const [from, tip] = ['HEAD', 'HEAD~1'].map((ref) => git(['rev-parse', ref]).trim());
  const broken = (args) => { if (args[0] === 'log' && args.at(-1).endsWith(file)) throw typeof error === 'string' ? new Error(error) : error; return git(args); };
  const answers = answersOver({ put_backs: [TITLE], becauses: [WHY] }, []);
  const told = testsChanged(broken, ['diff', '--cached', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv'], from, [JS, OTHER], [], [tip], ['a'], answers);
  return { ...told, readsOn: answers.readsOn('/tree', ['a']), how: answers.howTo('/tree', ['a'], told.switched_off) };
}
const LONG = `the pipe broke\nat ${'a'.repeat(90)}`;

test('a test whose steps could not be read is told with what failed, and the line stays held', () => {
  const { switched_off: off, guarded } = failing(HELD, JS, LONG);
  assert.deepEqual([off.length, guarded, off[0].gone.map(({ by, why }) => [by, why])], [1, [], [['unread', LONG]]]);
  assert.ok(offLines(off[0])[1].endsWith(`: "sells": its steps could not be read: "the pipe broke\\nat ${'a'.repeat(59)}..."`), offLines(off[0])[1]);
});

test('an answer that is not taken because its files could not be read says what failed, and the line stays held', () => {
  const { switched_off: off, guarded } = failing({ main: { [JS]: MAIN, [OTHER]: [PLAIN] }, start: { [JS]: HELD.start, [OTHER]: [PLAIN] }, now: { [JS]: HELD.now, [OTHER]: ['// A word.', PLAIN] } }, OTHER, LONG);
  assert.deepEqual([off.length, guarded, off[0].gone.map(({ by }) => by), off[0].why], [1, [], ['half'], LONG]);
  assert.deepEqual(unansweredLines(off[0]), [`  not answered: its files could not be read: "the pipe broke\\nat ${'a'.repeat(59)}...", so what stands under that skip cannot be told`]);
});

test('node\'s own limits, a full stack or a text too long for it, are what failed and not the size, which a higher limit would not help', () => {
  const thrown = (run) => { try { run(); } catch (error) { return error; } return null; };
  const deeper = () => deeper() + 1;
  for (const [error, words] of [[thrown(deeper), 'Maximum call stack size exceeded'], [thrown(() => 'a'.repeat(2 ** 30)), 'Invalid string length'], [thrown(() => { [].length = -1; }), 'Invalid array length']]) {
    assert.ok(error instanceof RangeError);
    const { switched_off: [steps] } = failing(HELD, JS, error);
    assert.deepEqual(steps.gone.map(({ by, why }) => [by, why.startsWith(words)]), [['unread', true]]);
    assert.ok(offLines(steps)[1].includes(`"sells": its steps could not be read: "${words}`), offLines(steps)[1]);
    const { switched_off: [files], readsOn, how } = failing({ main: { [JS]: MAIN, [OTHER]: [PLAIN] }, start: { [JS]: HELD.start, [OTHER]: [PLAIN] }, now: { [JS]: HELD.now, [OTHER]: ['// A word.', PLAIN] } }, OTHER, error);
    assert.deepEqual([files.why.startsWith(words), readsOn, how.some((line) => line.includes('--read-most'))], [true, {}, false]);
    assert.ok(unansweredLines(files)[0].startsWith(`  not answered: its files could not be read: "${words}`), unansweredLines(files)[0]);
  }
});

test('what failed first is told of each test after it, and what is no error with a message is told as it is', () => {
  for (const [thrown, said] of [[new Error('the pipe broke'), { by: 'unread', why: 'the pipe broke' }], [new RangeError('Maximum call stack size exceeded'), { by: 'unread', why: 'Maximum call stack size exceeded' }], ['a word', { by: 'unread', why: 'a word' }], [new Error(''), { by: 'unread' }]]) {
    let calls = 0;
    const went = wentOver({ at: () => { calls += 1; throw thrown; }, from: 'a', ran: { every: [JS], ranges: [] }, git: () => '', files: [JS], items: ['a'] });
    const asked = [1, 2].map((open) => went({ state: 'a', file: JS, call: { open } }));
    assert.deepEqual([asked, went.weigh({}), calls], [[said, said], said, 1]);
  }
  const refused = (failed) => weighedAs(failed).unanswered;
  assert.equal(refused({ by: 'unread' }), 'its files could not be read, so what stands under that skip cannot be told');
  assert.equal(refused({ by: 'unread', why: 'Maximum call stack size exceeded' }), 'its files could not be read: "Maximum call stack size exceeded", so what stands under that skip cannot be told');
  assert.equal(refused({ by: 'size', why: 'This is too large to judge.' }), 'its files are too large to judge within 40 million, so what stands under that skip cannot be told');
  assert.ok(goneLine({ file: JS, title: 'sells', by: 'unread' }).endsWith('"sells": its steps could not be read'));
});

// What the weighing hands on: made here, as run-test-went.cjs gives it.
const THEN = [PLAIN, 'test(one, () => { sells(1); });', "test('ships', () => { ships(1); });"];
const oneOf = (at) => { const { call, title, path } = namedIn(readTests(lines(...THEN))).all[at]; return { file: JS, title, path, open: call.open, state: 'b'.repeat(40) }; };
const GONE = { ...oneOf(1), row: null, why: { by: 'half' }, stood: { line: 2, commit: 'b'.repeat(40), written: 'one' } };
const placed = (line, step, ...titles) => ({ at: { file: JS, line }, step, tests: titles.map((title) => (Array.isArray(title) ? { file: title[0], title: title[1] } : { file: JS, title })) });
/** What the proof says of a test put back that `weighed` is told of, beside the tests `live` that are gone, as the last `proofs` have it. */
function weighedAs(weighed, { live = [GONE], given = [[TITLE, WHY]], proofs = [] } = {}) {
  const answers = answersOver({ put_backs: given.map(([name]) => name), becauses: given.map(([, because]) => because) }, proofs);
  const own = namedIn(readTests(lines(...back('read();')))).all[0];
  const item = { file: JS, tips: ['tip'], at: () => readTests(lines(...THEN)), ran: { went: { read: (ask) => ask(), weigh: () => ({ came: [], read: 'put', readsOf: (file, by) => by, ...weighed }) } } };
  answers.take(item, [{ line: 1, said: [{ own, now: {}, bases: [{ state: 'tip' }] }], live, coded: false }]);
  return { file: JS, line: 1, ...answers.offAt(JS, 1), ...answers.freeAt(JS, 1) };
}

test('the tests to compare are told by name, a step that only may be a lost one by its place, and how many run on beside them stands in the proof alone', () => {
  const came = [{ one: oneOf(2), state: 'b'.repeat(40), step: { key: 'ships ( 1 )' }, place: { file: JS, line: 9 } }];
  const may = [placed(7, 'waits ( page )', 'ships', null), placed(8, 'reads ( `a\nb` )', 'ships')];
  const { answer } = weighedAs({ came, may, rest: 30 });
  const at = { commit: 'b'.repeat(40) };
  assert.deepEqual(answer.gone.map(({ read, ...one }) => one), [{ file: JS, title: null, line: 2, ...at, written: 'one', by: 'half' }, { file: JS, title: 'ships', line: 3, ...at, by: 'step', step: 'ships ( 1 )', at: { file: JS, line: 9 } }]);
  assert.deepEqual([answer.may, answer.rest], [may, 30]);
  const places = [`  may stand under that skip at ${JS}:7: "waits ( page )", for 2 tests that may have lost it: ${JS}: "ships", a test with no plain title`, `  may stand under that skip at ${JS}:8: "reads ( \`a\\nb\` )", for 1 test that may have lost it: ${JS}: "ships"`];
  const gone = [`  gone: ${JS}:2 in commit bbbbbbbbbbbb: a test with no plain title, written "one": ${HALF}`, `  gone: ${JS}:3 in commit bbbbbbbbbbbb: "ships": its step "ships ( 1 )" came back at ${JS}:9`];
  assert.deepEqual(answeredLines({ answer }), [`  answered: "${WHY}", for 2 tests told as gone`, ...gone, ...places]);
  const [head, ...rest] = readerLines({ answer }, '/proofs/a.json');
  assert.match(head, /Compare each test below with what stands now: what it did and nothing does any more is a finding$/);
  assert.deepEqual(rest.filter((each) => !each.includes('may be one')).map((each) => each.slice(2)), [...gone, ...places]);
  assert.match(rest[2], /^ {4}Each step below only may be one that the tests named with it lost: .* is a finding$/);
  for (const some of [answeredLines({ answer }), [head, ...rest]]) assert.doesNotMatch(some.join('\n'), /30/);
});

test('an answer with nothing more to tell has no key for it, and one of the version before is told as it was', () => {
  for (const weighed of [{}, { may: [], rest: 0 }]) assert.deepEqual(Object.keys(weighedAs(weighed).answer), ['test', 'because', 'read', 'gone']);
  const old = { answer: { test: 'x', because: WHY, read: 'r', gone: [{ file: JS, title: 'sells', by: 'half', read: 'r' }, { file: JS, title: null, by: 'step', step: 'waits ( 1 )', at: { file: JS, line: 4 }, read: 'r' }] } };
  const gone = [`  gone: ${JS}: "sells": ${HALF}`, `  gone: ${JS}: a test with no plain title: its step "waits ( 1 )" came back at ${JS}:4`];
  assert.deepEqual([answeredLines(old).slice(1), readerLines(old).length, readerLines(old).slice(1).map((each) => each.slice(2))], [gone, 3, gone]);
});

test('a kept answer holds by its tests alone, and takes what may stand there now', () => {
  const { answer } = weighedAs({});
  const proofs = [{ tests_changed: { guarded: [{ file: JS, answer }] } }];
  const may = [placed(7, 'waits ( page )', 'ships')];
  const kept = weighedAs({ may, rest: 2 }, { given: [], proofs });
  assert.deepEqual(kept.answer, { ...answer, may, rest: 2 });
  assert.deepEqual(weighedAs({}, { given: [], proofs: [{ tests_changed: { guarded: [{ file: JS, answer: kept.answer }] } }] }).answer, answer);
});

test('many tests at one place are a handful for the caller and ten for a reader, each file named once, and the line says where the rest stands', () => {
  const titles = [...Array.from({ length: 9 }, (_, at) => `sells ${at}`), ['web/till.test.js', 'owes'], ['web/till.test.js', 'owes'], ['web/till.test.js', 'l'.repeat(90)], 'late'];
  const { answer } = weighedAs({ may: [placed(7, `waits ( '${'a'.repeat(90)}' )`, ...titles)] });
  const said = (count) => Array.from({ length: count }, (_, at) => `"sells ${at}"`).join(', ');
  const start = `may stand under that skip at ${JS}:7: "waits ( '${'a'.repeat(68)}...", for 13 tests that may have lost it: ${JS}: `;
  assert.equal(answeredLines({ answer }).at(-1), `  ${start}${said(5)}, and 8 more, told under may in the proof`);
  assert.equal(readerLines({ answer }, '/proofs/a.json').at(-1), `    ${start}${said(9)}; web/till.test.js: "owes" (2 of them), and 2 more, told under may in the proof /proofs/a.json`);
});

test('the caller gets a handful of places and how many more there are, and a reader each of them', () => {
  const { answer } = weighedAs({ may: Array.from({ length: 8 }, (_, at) => placed(at + 7, `waits ( ${at} )`, 'ships')) });
  const caller = answeredLines({ answer });
  assert.deepEqual([caller.filter((each) => each.startsWith('  may stand')).length, caller.at(-1)], [5, '  and 3 more places where a step may stand, each under may in the proof']);
  assert.equal(readerLines({ answer }).filter((each) => each.startsWith('    may stand')).length, 8);
});

test('a reader is told of no test only where there is none, and still gets the steps that may stand there', () => {
  const { answer } = weighedAs({ may: [placed(7, 'waits ( page )', 'ships')] });
  const none = { ...answer, gone: [] };
  assert.match(readerLines({ answer: { ...none, may: undefined } }).join('\n'), /No test is told as gone$/);
  assert.match(readerLines({ answer: { ...none, code: true, may: undefined } }).join('\n'), /No test is told as gone: its title is no plain text$/);
  const said = readerLines({ answer: none });
  assert.deepEqual([said.length, said.join('\n').includes('No test is told as gone')], [3, false], said.join('\n'));
});

test('an answer that is refused names a test with no plain title as its code writes it', () => {
  const at = { file: JS, line: 7 };
  const stands = (one) => weighedAs({ stands: { one, step: { key: 'waits ( 1 )' }, place: at } }).unanswered;
  assert.equal(stands(oneOf(2)), `"waits ( 1 )" of "ships" stands under that very skip at ${JS}:7, and not in the base's own test`);
  assert.equal(stands(oneOf(1)), `"waits ( 1 )" of a test with no plain title, written "one" stands under that very skip at ${JS}:7, and not in the base's own test`);
  assert.equal(stands({ ...GONE, stood: { line: 3, commit: 'b', written: 'each', row: 'till' }, path: 'till', row: 3 }), `"waits ( 1 )" of a test with no plain title, written "each", for the row "till" stands under that very skip at ${JS}:7, and not in the base's own test`);
});
