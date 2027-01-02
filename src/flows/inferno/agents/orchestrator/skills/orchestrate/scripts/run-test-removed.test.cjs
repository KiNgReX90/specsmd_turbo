'use strict';

/**
 * A hand-back that takes a test or an assertion out says, for each, which test holds its case now or which row of the spec left with
 * it, and verify-item refuses one without (run-test-removed.cjs). For an intent planned under the new rules.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { NEW, OLD, SPEC, commit, goesOut, shop } = require('./run-correction-fixture.cjs');
const { git, write } = require('./review-fixture.cjs');
const { placesOf, titleIs } = require('./run-removed-names.cjs');
const { removedLines } = require('./run-test-removed.cjs');
const { lostAssertions } = require('./run-test-assertions.cjs');
const { readTests } = require('./run-test-calls.cjs');

const [TESTS, MORE] = ['src/parcel.test.cjs', 'src/address.test.cjs'];
const EDGES = [
  `| A parcel is offered again with a note of the maker | The note stays | \`${TESTS}\` :: keeps the note of the maker |`,
  `| A parcel has no weight | It is weighed | \`${TESTS}\` :: weighs a parcel without a weight |`,
];
const head = "const test = require('node:test');\nconst assert = require('node:assert/strict');\n";
const KEEPS = `test('a parcel offered again keeps the note of the maker', () => {
  const parcel = { note: 'fragile', times: 2 };
  assert.equal(parcel.note, 'fragile');
  assert.equal(parcel.times, 2);
});
`;
const WEIGHS = `test('weighs a parcel without a weight', () => {
  const weighed = [1, 2].length;
  assert.equal(weighed, 2);
});
`;
const GUESSES = `test('guesses the carrier by the street', () => {
  assert.ok(['north', 'south'].includes('north'));
});
`;
const KEPT_NOW = `test('the second offer leaves what the maker typed', () => {
  const second = Object.assign({ note: 'fragile' }, {});
  assert.deepEqual(Object.keys(second), ['note']);
});
`;
const KEY = `${TESTS}: a parcel offered again keeps the note of the maker`;
const removed = (...entries) => ['--removed', JSON.stringify(entries)];

/** The host with a-one built: its tests over the two rows and over a guess its code makes, `began` where they stood before the item. */
function built({ began = false, check = `node --test ${TESTS}`, tests = head + KEEPS + WEIGHS + GUESSES, editable = ['src/a.ts', TESTS, MORE], files = {}, ...options } = {}) {
  const h = shop({ spec: { edges: EDGES }, editable, files: { ...files, ...(began ? { [TESTS]: tests } : {}) }, ...options });
  write(h.tree, SPEC, `${fs.readFileSync(path.join(h.tree, SPEC), 'utf8').trimEnd()}\nfinalize_check: ${check}\n`);
  commit(h.tree, 'a-one has a check of its own');
  h.correct(began ? { 'src/a.ts': 'export const a = 3;\n' } : { 'src/a.ts': 'export const a = 3;\n', [TESTS]: tests });
  return h;
}

/** A correction up to its check: its `changes`, what its hand-back names, and verify-item. */
function handed(h, changes, ...named) {
  const sent = h.passed(h.send());
  const [, id] = /^dispatch (\S+)$/m.exec(sent.out);
  for (const [file, body] of Object.entries(changes)) {
    if (body === null) fs.rmSync(path.join(h.tree, file));
    else write(h.tree, file, body);
  }
  h.passed(h.accept(id, Object.keys(changes), ...(named.length > 0 ? removed(...named) : [])));
  return { id, result: h.at(['verify-item', 'a-one', '--tree', h.tree]), again: (...more) => {
    h.passed(h.accept(id, Object.keys(changes), ...removed(...more)));
    return h.at(['verify-item', 'a-one', '--tree', h.tree]);
  } };
}

const proofOf = (h) => JSON.parse(fs.readFileSync(path.join(h.fixture.cache, fs.readdirSync(h.fixture.cache, { recursive: true }).find((file) => file.endsWith(path.join('alpha', 'a-one.json')))), 'utf8'));
const refused = (result, ...says) => {
  assert.equal(result.code, 2, result.all);
  for (const one of says) assert.ok(result.all.includes(one), `${one}\n--- is not in\n${result.all}`);
  assert.doesNotMatch(result.all, /^proof /m, 'no proof is written');
  return result;
};

test('a correction that deletes the test over a row that still stands is refused before a check runs, the row named', () => {
  const h = built();
  const { id, result } = handed(h, { [TESTS]: head + WEIGHS });
  refused(result, 'a-one took 2 out of its tests without a name that holds:',
    `  ${KEY}\n    edge 1 still stands, and no test that runs says it: A parcel is offered again with a note of the maker`,
    `  ${TESTS}: guesses the carrier by the street\n`,
    `accept-dispatch ${id} --changed-paths '["${TESTS}"]' --removed '[{"gone":"${KEY}","held_by":"<file>: <title>"},`);
  assert.doesNotMatch(result.all, /edge 2/, 'a row with a test that runs is not named');
  // What two sentences share without saying what they are about makes no row of the spec that test's.
  const other = handed(built(), { [TESTS]: head + KEEPS + GUESSES.replace('guesses the carrier by the street', 'a parcel that goes without a street') });
  refused(other.result, `  ${TESTS}: weighs a parcel without a weight\n    edge 2 still stands`);
  assert.doesNotMatch(other.result.all, /edge 1/);
  const held = handed(built(), { [TESTS]: head + KEEPS + GUESSES.replace('guesses the carrier by the street', 'gives the weight of a parcel in grams') });
  refused(held.result, `  ${TESTS}: weighs a parcel without a weight\n`);
  assert.doesNotMatch(held.result.all, /still stands, and/, 'a row that another test which runs tells of is not named');
});

test('a name of a running test passes, and the reader of the contract gets it', () => {
  const h = built();
  const { result } = handed(h, { [TESTS]: head + KEPT_NOW + WEIGHS + GUESSES }, { gone: KEY, held_by: `${TESTS}: the second offer leaves what the maker typed` });
  h.passed(result);
  assert.deepEqual(proofOf(h).tests_changed.removed, [{ gone: KEY, held_by: `${TESTS}: the second offer leaves what the maker typed` }]);
  commit(h.tree, 'the correction of a-one\n\nItem: a-one');
  const sent = goesOut(h.review());
  assert.equal(sent.out.split('\n').filter((line) => line === `  removed ${KEY} | its case is held now by ${TESTS}: the second offer leaves what the maker typed`).length, 1, sent.out);
});

test('a row that left the spec since the item began passes, and one that still stands or never stood does not', () => {
  const h = built();
  const gone = `${TESTS}: guesses the carrier by the street`;
  const taken = handed(h, { [TESTS]: head + KEEPS + GUESSES }, { gone: `${TESTS}: weighs a parcel without a weight`, left: 'A parcel has no weight' });
  refused(taken.result, 'left names edge 2, which still stands: a test has to hold it');
  const spec = fs.readFileSync(path.join(h.tree, SPEC), 'utf8');
  write(h.tree, SPEC, spec.replace(`${EDGES[1]}\n`, ''));
  h.passed(h.at(['verify-item', 'a-one']));
  const never = handed(h, { [TESTS]: head + KEEPS }, { gone, left: 'A carrier is guessed by its street' });
  refused(never.result, 'left names no criterion and no row of Edge Cases that the spec held since the item began');
});

test('a row that left is known by its whole words where one that stands opens with them', () => {
  const h = built();
  const spec = fs.readFileSync(path.join(h.tree, SPEC), 'utf8');
  const longer = EDGES[1].replace('A parcel has no weight', 'A parcel has no weight and no size');
  write(h.tree, SPEC, spec.replace(EDGES[1], longer));
  const gone = `${TESTS}: weighs a parcel without a weight`;
  h.passed(handed(h, { [TESTS]: head + KEEPS + GUESSES }, { gone, left: 'A parcel has no weight' }).result);
  // One that is struck has left as well.
  write(h.tree, SPEC, spec.replace(EDGES[1], EDGES[1].replace('A parcel has no weight', '~~A parcel has no weight~~')));
  h.passed(h.at(['verify-item', 'a-one', '--tree', h.tree]));
});

test('a row whose case stays with another outcome did not leave', () => {
  const h = built();
  const spec = fs.readFileSync(path.join(h.tree, SPEC), 'utf8');
  write(h.tree, SPEC, spec.replace('| It is weighed |', '| It is refused |'));
  const { result } = handed(h, { [TESTS]: head + KEEPS + GUESSES }, { gone: `${TESTS}: weighs a parcel without a weight`, left: 'A parcel has no weight | It is weighed' });
  refused(result, 'left names edge 2, which still stands');
});

test('an assertion out of a test that stays is asked the same way, and an edited, a renamed or a moved one is not', () => {
  const h = built();
  const without = KEEPS.replace("  assert.equal(parcel.note, 'fragile');\n", '');
  const { result, again } = handed(h, { [TESTS]: head + without + WEIGHS + GUESSES });
  refused(result, `  ${KEY} | assert.equal(parcel.note, 'fragile')\n    edge 1 still stands, and goes by that test: A parcel is offered again with a note of the maker`,
    `{"gone":"${KEY}","assertion":"assert.equal(parcel.note, '\\''fragile'\\'')","held_by":"<file>: <title>"}`);
  h.passed(again({ gone: KEY, assertion: "assert.equal(parcel.note, 'fragile')", held_by: KEY }));
  for (const body of [
    KEEPS.replace("assert.equal(parcel.note, 'fragile')", "assert.equal(parcel.note, 'heavy')"),
    KEEPS.replace("assert.equal(parcel.note, 'fragile')", "assert.equal(parcel['note'], 'fragile')"),
    `${without}test('the note stays', () => {\n  const parcel = { note: 'fragile' };\n  assert.equal(parcel.note, 'fragile');\n});\n`,
  ]) {
    const other = built();
    other.passed(handed(other, { [TESTS]: head + body.replace("note: 'fragile', times", body.includes("'heavy'") ? "note: 'heavy', times" : "note: 'fragile', times") + WEIGHS + GUESSES }).result);
  }
});

test('a named test has to run in the proof of the item', () => {
  const h = built();
  const off = `test('the note stays by hand', { skip: true }, () => {});\n`;
  const at = (held_by) => ({ gone: KEY, held_by });
  const { result, again } = handed(h, { [TESTS]: head + WEIGHS + GUESSES, [MORE]: head + KEPT_NOW + off }, at(`${MORE}: the second offer leaves what the maker typed`));
  refused(result, `held_by names a test in a file that no check of the item runs: node --test ${TESTS}`);
  refused(again(at(`${TESTS}: the second offer leaves what the maker typed`)), `held_by names no test of ${TESTS}`);
  refused(again(at('src/none.test.cjs: the second offer')), 'held_by names no test file of this tree');
  fs.mkdirSync(path.join(h.tree, 'src/__tests__/parcels'), { recursive: true });
  refused(again(at('src/__tests__/parcels: the second offer')), 'held_by names no test file of this tree');
  refused(again(at(KEY)), `held_by names no test of ${TESTS}`);
  const other = handed(built(), { [TESTS]: head + WEIGHS + GUESSES + off.replace('skip: true', 'todo: true') }, at(`${TESTS}: the note stays by hand`));
  refused(other.result, 'held_by names a test that does not run');
  for (const [check, runs] of [['echo src/*.test.cjs', true], ['echo src/{address,parcel}.test.cjs', true], ['echo src/**/*.test.cjs', true], ['echo src/*.test.[cm]js', true], ["echo 'src/@(parcel|address).test.cjs'", true], ['echo src/p*.test.cjs', false], ["echo 'src/p*.@(test|spec).cjs'", false], ['ls src', true], ['echo src docs/none.test.cjs', true]]) {
    const wide = built({ check });
    const end = handed(wide, { [TESTS]: head + WEIGHS + GUESSES, [MORE]: head + KEPT_NOW }, at(`${MORE}: the second offer leaves what the maker typed`));
    if (runs) wide.passed(end.result);
    else refused(end.result, `held_by names a test in a file that no check of the item runs: ${check}`);
  }
});

test('a journey holds a case where the real app runs it for the item', () => {
  const journey = { [MORE]: head + KEPT_NOW };
  for (const [settings, changes, runs] of [
    [`real_app:\n  paths: [${MORE}]\n  prove: "true"\n`, journey, true],
    [`real_app:\n  paths: [${MORE}]\n`, journey, false],
    [`real_app:\n  paths: [${MORE}]\n  prove: "true"\n`, {}, false],
  ]) {
    const h = built({ config: settings, files: changes[MORE] ? {} : journey });
    const { result } = handed(h, { [TESTS]: head + WEIGHS + GUESSES, ...changes }, { gone: KEY, held_by: `${MORE}: the second offer leaves what the maker typed` });
    if (runs) assert.doesNotMatch(result.all, /held_by/);
    else refused(result, 'held_by names a test in a file that no check of the item runs');
  }
});

test('a case the spec never held goes by the criterion that ends it, and the reader hears which rows are left without a test', () => {
  const ends = { ended_by: 'The page shows the name on the parcel' };
  const gone = `${TESTS}: guesses the carrier by the street`;
  const before = built({ began: true });
  const asked = handed(before, { [TESTS]: head + KEEPS + WEIGHS });
  refused(asked.result, 'goes by the criterion of the item that ends it or its use: "ended_by":"<the criterion of the item that ends its case or its use>"');
  for (const ended_by of ['No carrier is guessed', 'The page', 'A parcel has no weight']) refused(asked.again({ gone, ended_by }), 'ended_by names no criterion of the item that stands');
  const whole = asked.again({ gone: TESTS, ...ends });
  refused(whole, 'ended_by names no criterion of the item that stands', `its hand-back names ${TESTS}, which is none of what is gone`);
  before.passed(asked.again({ gone, ...ends }));
  const own = built();
  own.passed(handed(own, { [TESTS]: head + WEIGHS }, { gone, ...ends }, { gone: KEY, ...ends }).result);
  commit(own.tree, 'the correction of a-one\n\nItem: a-one');
  const { out } = goesOut(own.review());
  assert.ok(out.includes(`  removed ${gone} | its case is ended by the criterion ${ends.ended_by}\n`), out);
  assert.ok(out.includes(`  removed ${KEY} | its case is ended by the criterion ${ends.ended_by} | edge 1 still stands, and no test that runs says it\n`), out);
});

test('a test file that the item wrote and then deletes is asked test by test', () => {
  const h = built({ editable: ['src/a.ts', TESTS, MORE] });
  h.passed(handed(h, { [MORE]: head + KEPT_NOW }).result);
  commit(h.tree, 'the correction of a-one\n\nItem: a-one');
  const { result } = handed(h, { [MORE]: null });
  refused(result, 'a-one took 1 out of its tests', `  ${MORE}: the second offer leaves what the maker typed\n`);
});

test('two tests by one title are two, and a name that meets none of them is told', () => {
  const two = (...groups) => `${head}const { describe } = require('node:test');\n${groups.map((name) => `describe('${name}', () => {\n  test('is paid', () => { assert.equal('${name}'.length > 2, true); });\n});\n`).join('')}${WEIGHS}`;
  const h = built({ tests: two('an order', 'a parcel') });
  const { result, again } = handed(h, { [TESTS]: head + WEIGHS }, { gone: `${TESTS}: is paid`, held_by: `${TESTS}: weighs a parcel without a weight` });
  refused(result, 'a-one took 2 out of its tests', `  ${TESTS}: an order > is paid\n`, `  ${TESTS}: a parcel > is paid\n`, `its hand-back names ${TESTS}: is paid, which is none of what is gone, or more than one of it`);
  const held_by = `${TESTS}: weighs a parcel without a weight`;
  refused(again({ gone: `${TESTS}: an order > is paid`, held_by }), 'a-one took 1 out of its tests', `  ${TESTS}: a parcel > is paid\n`);
  // What an accept of the same hand-back named before stands beside what this one names.
  h.passed(again({ gone: `${TESTS}: a parcel > is paid`, held_by }));
  // One that goes alone is told by its groups too, and keeps that name when the other one follows.
  const other = built({ tests: two('an order', 'a parcel') });
  const first = handed(other, { [TESTS]: two('a parcel') });
  refused(first.result, 'a-one took 1 out of its tests', `  ${TESTS}: an order > is paid\n`);
  other.passed(first.again({ gone: `${TESTS}: an order > is paid`, held_by }));
  commit(other.tree, 'the correction of a-one\n\nItem: a-one');
  const second = handed(other, { [TESTS]: head + WEIGHS });
  refused(second.result, 'a-one took 1 out of its tests', `  ${TESTS}: a parcel > is paid\n`);
  other.passed(second.again({ gone: `${TESTS}: a parcel > is paid`, held_by }));
});

test('a name that two titles with a part left open take answers for neither', () => {
  const paid = (count) => `for (const ${count} of process.argv.slice(0, 1)) test(\`pays \${${count}} orders\`, () => { assert.ok(${count}); });\n`;
  const h = built({ tests: head + paid('few') + paid('many') + WEIGHS });
  const held_by = `${TESTS}: weighs a parcel without a weight`;
  const { result, again } = handed(h, { [TESTS]: head + WEIGHS }, { gone: `${TESTS}: pays 2 orders`, held_by });
  refused(result, 'a-one took 2 out of its tests', `its hand-back names ${TESTS}: pays 2 orders, which is none of what is gone, or more than one of it`);
  h.passed(again(...['few', 'many'].map((count) => ({ gone: `${TESTS}: \`pays \${${count}} orders\``, held_by }))));
});

test('the reader of a later round hears of each test that still stood where that begins, however its title is written', () => {
  const tests = `${head}const { describe } = require('node:test');
describe('a sum', () => {
  test('is exact', () => { assert.equal(1, 1); });
  for (const [a, b] of [[11, 12], [31, 32]]) test(\`adds \${a} to \${b}\`, () => { assert.ok(a < b); });
});
`;
  const h = built({ tests });
  const gone = ['a sum > is exact', 'is exact', 'adds 31 to 32', 'is paid'].map((title) => ({ gone: `${TESTS}: ${title}`, held_by: `${TESTS}: x` }));
  const said = (also) => removedLines(h.tree, { state: 'current', from: 'the start', removed: [...gone, ...['assert.equal(1, 1)', 'assert.equal(2, 2)'].map((assertion) => ({ gone: `${TESTS}: is exact`, assertion, left: 'x' }))], ...also }, h.head()).map((line) => /^ {2}removed [^:]*: (.*?) \|/.exec(line)[1]);
  assert.deepEqual(said(), ['a sum > is exact', 'is exact', 'adds 31 to 32', 'is exact']);
  assert.equal(said({ from: h.head() }).length, 6, 'the whole range holds them all');
  assert.deepEqual(said({ state: 'stale' }), []);
});

test('a file that goes whole may go by one criterion where its tests stood before the item', () => {
  const h = built({ began: true, check: 'node --version' });
  const { result, again } = handed(h, { [TESTS]: null });
  refused(result, 'a-one took 3 out of its tests');
  refused(again({ gone: TESTS, ended_by: 'A carrier is guessed' }), 'ended_by names no criterion');
  h.passed(again({ gone: TESTS, ended_by: 'The page shows the name on the parcel' }));
  assert.equal(proofOf(h).tests_changed.removed.length, 3);
  const stands = built({ began: true });
  refused(handed(stands, { [TESTS]: head + KEEPS + WEIGHS }, { gone: TESTS, ended_by: 'The page shows the name on the parcel' }).result, `its hand-back names ${TESTS}, which is none of what is gone`);
});

test('a name holds as long as what it names: a later correction that takes that test out is asked for both', () => {
  const h = built();
  const first = handed(h, { [TESTS]: head + KEPT_NOW + WEIGHS + GUESSES }, { gone: KEY, held_by: `${TESTS}: the second offer leaves what the maker typed` });
  h.passed(first.result);
  commit(h.tree, 'the correction of a-one\n\nItem: a-one');
  const { result } = handed(h, { [TESTS]: head + WEIGHS + GUESSES });
  refused(result, 'a-one took 2 out of its tests', `${KEY}\n    held_by names no test of ${TESTS}`, `${TESTS}: the second offer leaves what the maker typed\n`);
});

test('one name for a test answers for all that is gone out of it', () => {
  const h = built();
  const { result, again } = handed(h, { [TESTS]: head + KEEPS.replace(/  assert\..*\n/g, '') + WEIGHS + GUESSES });
  refused(result, 'a-one took 2 out of its tests', 'one entry for a test, without "assertion", answers for all', `--removed '[{"gone":"${KEY}","held_by":"<file>: <title>"}]'`);
  h.passed(again({ gone: KEY, held_by: `${TESTS}: weighs a parcel without a weight` }));
  assert.deepEqual(proofOf(h).tests_changed.removed.map(({ assertion }) => assertion), ["assert.equal(parcel.note, 'fragile')", 'assert.equal(parcel.times, 2)']);
});

test('a name for a test answers for what its own hand-back took out of it, and for nothing a later one does', () => {
  const h = built();
  const once = KEEPS.replace('  assert.equal(parcel.times, 2);\n', '');
  h.passed(handed(h, { [TESTS]: head + once + WEIGHS + GUESSES }, { gone: KEY, held_by: KEY }).result);
  commit(h.tree, 'the correction of a-one\n\nItem: a-one');
  const { result } = handed(h, { [TESTS]: head + once.replace(/  assert\..*\n/, '') + WEIGHS + GUESSES });
  refused(result, 'a-one took 1 out of its tests', `  ${KEY} | assert.equal(parcel.note, 'fragile')\n    edge 1 still stands`);
});

test('what was put back and goes again is asked again, and a round on other files asks for no name again', () => {
  const h = built();
  const none = head + KEEPS.replace(/  assert\..*\n/g, '') + WEIGHS + GUESSES;
  const round = (body, ...named) => {
    const { result } = handed(h, { [TESTS]: body }, ...named);
    if (result.code === 0) commit(h.tree, 'the correction of a-one\n\nItem: a-one');
    return result;
  };
  h.passed(round(none, { gone: KEY, held_by: KEY }));
  h.passed(handed(h, { 'src/a.ts': 'export const a = 5;\n' }).result);
  commit(h.tree, 'the correction of a-one\n\nItem: a-one');
  h.passed(round(head + KEEPS + WEIGHS + GUESSES));
  refused(round(head + KEEPS.replace("  assert.equal(parcel.note, 'fragile');\n", '') + WEIGHS + GUESSES), 'a-one took 1 out of its tests', `  ${KEY} | assert.equal(parcel.note, 'fragile')\n`);
});

test('a round that begins before the one before it is committed asks for no name again', () => {
  const h = built();
  h.passed(handed(h, { [TESTS]: head + WEIGHS + GUESSES }, { gone: KEY, held_by: `${TESTS}: weighs a parcel without a weight` }).result);
  git(h.tree, ['commit', '-q', '--allow-empty', '-m', 'another step of the intent']);
  h.passed(handed(h, { 'src/a.ts': 'export const a = 6;\n' }).result);
});

test('two tests of one title that the base brought are known by their groups', () => {
  const two = (...groups) => `${head}const { describe } = require('node:test');\n${groups.map((name) => `describe('${name}', () => {\n  test('is paid', () => { assert.equal('${name}'.length > 2, true); });\n});\n`).join('')}`;
  const h = built({ editable: ['src/a.ts', TESTS, MORE] });
  write(h.fixture.root, MORE, two('an order', 'a parcel'));
  commit(h.fixture.root, 'the base brings two tests');
  git(h.tree, ['merge', '-q', '--no-edit', 'main']);
  const { result } = handed(h, { [MORE]: two('an order') });
  refused(result, 'a-one took 1 out of its tests', `  ${MORE}: a parcel > is paid\n`);
});

test('an assertion is gone where nothing in its test says the same of something or something else of the same', () => {
  const lost = (was, now) => {
    const reads = new Map([['before', was], ['', now]].map(([state, body]) => [state, readTests(`test('a', () => { ${body} });\n`)]));
    return lostAssertions({ at: (state) => reads.get(state), files: [TESTS], from: 'before', ranges: [] }).map(({ said }) => said);
  };
  for (const [was, now, gone] of [
    ['expect(sum).toBe(3); expect(paid).toBe(true);', 'expect(sum).toBe(3);', ['expect(paid).toBe(true)']],
    ['expect(sum).toBe(3);', 'expect(sum).toBe(4);', []],
    ['expect(paid).toBe(true);', 'expect(settled).toBe(true);', []],
    ['expect(order.isPaid).toBe(true);', 'expect(bill.isPaid).toBe(true);', []],
    ['expect(await isSent(order)).toBe(true);', 'const sent = await isSent(order); expect(sent).toBe(true);', []],
    ['expect(await ask(3)).toBe(true);', 'const sent = await ask(3); expect(sent).toBe(true);', []],
    ['expect(parcel.noteKept).toBe(true);', 'expect(parcel.open).toBe(true);', ['expect(parcel.noteKept).toBe(true)']],
    ['expect(parcel.isNoted).toBe(true);', 'expect(parcel.isOpen).toBe(true);', ['expect(parcel.isNoted).toBe(true)']],
    ["expect(keeps('note')).toBe(true);", "expect(keeps('size')).toBe(true);", ["expect(keeps('note')).toBe(true)"]],
    ["expect(keeps('note')).toBe(true);", "expect(holds('note')).toBe(true);", []],
    ["expect(keeps('note')).toBe(true);", 'expect(parcel.keepsNote).toBe(true);', []],
    ['expect(rowsOf(order)).toBe(3);', 'const all: number = rowsOf(order); expect(all).toBe(3);', []],
    ['expect(paid).toBe(true);', 'expect(true).toBe(true);', ['expect(paid).toBe(true)']],
    ['assert.ok(parcel.note);', 'assert.ok(parcel.id);', ['assert.ok(parcel.note)']],
    ["expect(parcel.note).toBe('fragile');", "expect(other.word).toBe('fragile');", []],
    ["expect(parcel.note).toBe('fragile'); expect(parcel).toMatchObject({ note: expect.any(String) });", 'expect(parcel).toMatchObject({ note: expect.any(String) });', ["expect(parcel.note).toBe('fragile')"]],
    ['expect(await sumOf(1)).toBe(3);', 'const sum = await sumOf(1); expect(sum).toBe(3);', []],
    ['expect(sum(1, 2)).toBe(3); expect(sum(1, 3)).toBe(4);', 'expect(sum({ a: 1, b: 2 })).toBe(3); expect(sum({ a: 1, b: 3 })).toBe(4);', []],
    ['expect(order.sum).toBe(3); expect(order.paid).toBe(true);', 'expect(order).toMatchObject({ sum: 3, paid: true });', []],
    ['expect(order.sum).toBe(3); expect(order.paid).toBe(true);', 'expect(order).toMatchObject({ sum: 3 });', ['expect(order.paid).toBe(true)']],
    ['expect(order.sum).toBe(3);', 'if (never) { expect(orders).toEqual({ sum: 3 }); }', ['expect(order.sum).toBe(3)']],
    ['expect(order.sum).toBe(3);', 'test.skip(true); expect(order).toMatchObject({ sum: 3 });', ['expect(order.sum).toBe(3)']],
    ['expect.assertions(1); expect(sum).toBe(3);', 'expect(sum).toBe(3);', []],
    ['expect(sum).toBe(3); go(); expect(sum).toBe(3);', 'expect(sum).toBe(3); go();', ['expect(sum).toBe(3)']],
    ['expect(sum).toBe(3);', '// expect(sum).toBe(3);\n', ['expect(sum).toBe(3)']],
    ["await expect(go()).rejects.toThrow('no');", 'await go();', ["expect(go()).rejects.toThrow('no')"]],
  ]) assert.deepEqual(lost(was, now), gone, `${was} -> ${now}`);
});

test('a name is read as a file, its run or a report writes it', () => {
  for (const [said, title, same] of [
    ['is paid', 'is paid', true], ['"is paid"', 'is paid', true], ['an order > is paid', 'is paid', true], ['an order :: is paid', 'is paid', true], ['is unpaid', 'is paid', false], ['paid', 'is paid', false],
    ['pays 3 orders at once', '`pays ${count} orders at once`', true], ['pays 3 parcels at once', '`pays ${count} orders at once`', false], ['a table > adds 1 to 2', 'adds %i to %i', true],
    ['`${name}`', '`${name}`', true], ['%s', '%s', true], ['adds to', 'adds %i to %i of it', false], ['adds 1 and 2 of it', 'adds %i to %i of it', false], ['anything', '`${name}`', false], ['pays $sum', 'pays $sum', true],
  ]) assert.equal(titleIs(said, title), same, `${said} by ${title}`);
  for (const says of ['`src/a.test.ts`: is paid', 'src/a.test.ts: is paid', 'src/a.test.ts:12: is paid', 'src/a.test.ts :: is paid', 'src/a.test.ts::is paid', 'src/a.test.ts > is paid']) {
    assert.ok(placesOf(says).some(([file, title]) => file === 'src/a.test.ts' && title === 'is paid'), says);
  }
});

test('a renamed test and one that another item took out are accounted for as before', () => {
  const h = built({ state: NEW.replace('depends_on: [a-one]', 'depends_on: []') });
  h.passed(handed(h, { [TESTS]: head + KEEPS.replace('a parcel offered again', 'a parcel that comes twice').replace('times, 2', 'times, 1 + 1') + WEIGHS + GUESSES }).result);
  commit(h.tree, 'the correction of a-one\n\nItem: a-one');
  const sent = h.passed(h.at(['dispatch-log', 'alpha', '--item', 'a-two', '--tier', 'strong', '--agent', 'specsmd-inferno-builder']));
  const [, id] = /^dispatch (\S+)$/m.exec(sent.out);
  h.passed(h.at(['grant', id, '--path', TESTS]));
  write(h.tree, TESTS, head + WEIGHS.replace('  assert.equal(weighed, 2);\n', '') + GUESSES);
  h.passed(h.accept(id, [TESTS]));
  commit(h.tree, 'what a-two did in the same file\n\nItem: a-two');
  h.passed(handed(h, { 'src/a.ts': 'export const a = 4;\n' }).result);
});

test('a row out of a table is a test, and one that says another outcome is not', () => {
  const table = (...rows) => `${head}for (const [name, sum] of [\n${rows.map((row) => `  ${row},\n`).join('')}]) {\n  test(name, () => { assert.equal(name.length > 0, sum > 0); });\n}\n`;
  const rows = ["['two parcels', 2]", "['a heavy parcel', 3]", "['a parcel abroad', 4]"];
  const h = built({ tests: table(...rows) });
  const { result } = handed(h, { [TESTS]: table(rows[0], "['a heavy parcel', 5]") });
  refused(result, 'a-one took 1 out of its tests', `  ${TESTS}: a parcel abroad\n`);
  // One whose title says its outcome is the same row with another one, where they share a value.
  const sums = (...lines) => `${head}for (const [a, b, sum] of [\n${lines.map((line) => `  ${line},\n`).join('')}]) {\n  test(\`\${a} and \${b} give \${sum}\`, () => { assert.equal(a + b > 0, sum > 0); });\n}\n`;
  const plain = handed(built({ tests: sums('[11, 12, 23]', '[31, 32, 63]', '[51, 52, 103]') }), { [TESTS]: sums('[11, 12, 24]', '[31, 32, 63]') });
  refused(plain.result, 'a-one took 1 out of its tests', `  ${TESTS}: 51 and 52 give 103\n`);
});

test('a test that the item puts under a skip is told as switched off, and as no removal', () => {
  const { result } = handed(built(), { [TESTS]: head + KEEPS + WEIGHS.replace("weight', () =>", "weight', { skip: true }, () =>") + GUESSES });
  assert.doesNotMatch(result.all, /out of its tests/);
  assert.match(result.all, /weighs a parcel without a weight/);
});

test('a test of another language is known by its name', () => {
  const [file, old] = ['tests/test_parcel.py', 'def test_keeps_note():\n    assert True\n\n\ndef test_weighs():\n    assert True\n'];
  const h = built({ check: 'node --version', editable: ['src/a.ts', TESTS, file], files: { [file]: old } });
  const { result, again } = handed(h, { [file]: old.slice(old.indexOf('def test_weighs')) });
  refused(result, 'a-one took 1 out of its tests', `  ${file}: test_keeps_note\n`);
  h.passed(again({ gone: `${file}: test_keeps_note`, held_by: `${file}: test_weighs` }));
});

test('a language that marks its tests knows one by the name behind its marks', () => {
  const [java, kotlin, sharp] = ['src/test/java/ParcelTest.java', 'src/test/kotlin/OrderTest.kt', 'tests/ImportTests.cs'];
  const old = {
    [java]: 'class ParcelTest {\n  @Test\n  @DisplayName("keeps (its) note")\n  void keepsNote() { check(1); }\n\n  @BeforeEach\n  void opens() { open(); }\n\n  @ParameterizedTest(name = "{0}") // ORDER-12 (slow)\n  @CsvSource(textBlock = \"\"\"\n    1, (2\n  \"\"\")\n  @Tags({@Tag(of("a"))})\n  public void weighs(int a) { check(a); }\n}\n',
    [kotlin]: 'class OrderTest {\n  @Test\n  fun `pays the order`() { check(1) }\n\n  @Test fun ships() = check(2)\n}\n',
    [sharp]: 'class ImportTests {\n  [Theory] [InlineData(1)]\n  public async Task ReadsRows(int a) { Check(a); rows[lastTest].Checks(a); }\n\n  [NUnit.Framework.Test, Order(1)] [InlineData(new[] { 1, 2 }, 3)]\n  public void Ends() { Check(2); }\n}\n',
  };
  const h = built({ check: 'node --version', editable: ['src/a.ts', TESTS, ...Object.keys(old)], files: old });
  const { result, again } = handed(h, {
    [java]: old[java].replace(/ {2}@Test\n.*\n.*\n\n.*\n.*\n\n/, ''), [kotlin]: old[kotlin].replace(/ {2}@Test\n.*\n\n/, ''), [sharp]: old[sharp].replace(/ {2}\[Theory.*\n.*\n\n/, ''),
  });
  const gone = [`${java}: keepsNote`, `${kotlin}: pays the order`, `${sharp}: ReadsRows`];
  refused(result, 'a-one took 3 out of its tests', ...gone.map((one) => `  ${one}\n`));
  h.passed(again({ gone: gone[0], held_by: `${java}: weighs` }, { gone: gone[1], held_by: `${kotlin}: ships` }, { gone: gone[2], held_by: `${sharp}: Ends` }));
});

test('an old intent is asked nothing and takes no such flag', () => {
  const h = built({ state: OLD });
  const { id, result } = handed(h, { [TESTS]: head + WEIGHS });
  h.passed(result);
  assert.equal('removed' in proofOf(h).tests_changed, false);
  const flagged = h.accept(id, [TESTS], ...removed({ gone: KEY, held_by: `${TESTS}: weighs a parcel without a weight` }));
  assert.notEqual(flagged.code, 0);
  assert.match(flagged.all, /--removed/);
});

test('an accept refuses what names nothing', () => {
  const h = built();
  const { id } = handed(h, { [TESTS]: head + WEIGHS });
  for (const [entries, says] of [
    [[{ gone: KEY }], 'entry 1 names neither held_by nor left nor ended_by'],
    [[{ gone: KEY, held_by: 'a: b', left: 'c' }], 'entry 1 names held_by and left, and one alone answers it'],
    [[{ held_by: 'a: b' }], 'entry 1 has no gone'],
    [[{ gone: KEY, held_by: '<file>: <title>' }], 'entry 1 has no held_by'],
    [[{ gone: KEY, held_by: 'a: b', why: 'c' }], 'entry 1 holds why'],
    [[{ gone: TESTS, held_by: 'a: b' }], 'entry 1 names a file under gone'],
    [{ gone: KEY }, '--removed is a JSON array'],
  ]) {
    const result = h.accept(id, [TESTS], '--removed', JSON.stringify(entries));
    assert.equal(result.code, 1, result.all);
    assert.ok(result.all.includes(says), `${says}\n${result.all}`);
  }
});
