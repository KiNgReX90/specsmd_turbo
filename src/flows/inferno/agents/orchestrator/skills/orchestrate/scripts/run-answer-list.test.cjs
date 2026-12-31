'use strict';

// A long answer for a test put back reaches the readers of the item's review by a file (run-answer-list.cjs): the dispatch stays short enough to hand on,
// names first what is surely lost, and says how much the file holds. The file holds each test and each place, and a short answer stands in the dispatch whole.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { ROOM, handedLines } = require('./run-answer-list.cjs');
const { readerLines } = require('./run-test-answer.cjs');
const { guardLines } = require('./run-test-changes.cjs');
const { tempDir } = require('./test-temp.cjs');
const { writeFile } = require('./test-write.cjs');

const [JS, HELP] = ['web/cart.test.js', 'web/helpers.js'];
const cache = () => path.join(tempDir('inferno-answer-list-'), 'item-proofs', 'alpha', 'a.json');
const named = (at) => ({ file: at % 2 ? JS : 'web/till.test.js', title: `sells ${at}` });
const placed = (line, tests, more) => ({ at: { file: HELP, line }, step: `waits ( ${line} )`, tests, ...more });
const goneOf = (count) => Array.from({ length: count }, (_, at) => ({ file: JS, title: `counts ${at}`, line: at + 1, commit: 'b'.repeat(40), by: 'half', read: 'r' }));
const entry = (gone, may, because = 'each was held against what stands now') => ({ file: JS, line: 3, text: "test.skip('the Dutch list', () => {", answer: { test: 'the Dutch list', because, read: 'r', gone, may } });
/** The answer-file that lines name, or null. */
const fileOf = (lines) => lines.map((line) => /^ {4}answer-file (.+)$/.exec(line)?.[1]).find(Boolean) ?? null;
/** The tests that a file tells for the place at `line`, by its numbers. */
function testsAt(text, line) {
  const names = new Map([...text.matchAll(/^ {2}T(\d+) (.+)$/gm)].map(([, at, name]) => [Number(at), name]));
  const [, spans] = new RegExp(`^ {2}${line}: .*, for (T[\\dT -]+)$`, 'm').exec(text);
  return spans.split(' ').flatMap((span) => {
    const [from, to = from] = span.split('-').map((each) => Number(each.slice(1)));
    return Array.from({ length: to - from + 1 }, (_, at) => names.get(from + at));
  });
}

test('a short answer stands in the dispatch as it did, and no file is written', () => {
  const [proof, one] = [cache(), entry(goneOf(2), [placed(7, [named(1), named(2)])])];
  assert.deepEqual(handedLines(one, proof), readerLines(one, proof));
  assert.ok(!fs.existsSync(path.join(path.dirname(proof), '..', '..', 'review-answers')));
  assert.deepEqual(handedLines({ file: JS }, proof), []);
});

test('a long answer goes whole into a file, and the dispatch keeps to its room and names what is surely lost first', () => {
  const tests = Array.from({ length: 60 }, (_, at) => named(at));
  const may = [placed(4, [tests[7]], { lost: true }), placed(5, tests, { lost: true }), ...Array.from({ length: 300 }, (_, at) => placed(at + 10, tests.filter((one, by) => (by + at) % 3 > 0)))];
  const [proof, gone] = [cache(), goneOf(80)];
  const lines = handedLines(entry(gone, may), proof);
  const file = fileOf(lines);
  assert.match(lines[0], /Read the whole answer-file below before the verdict: 80 tests told as gone, 2 steps surely lost by a test, and 300 places where a step only may be a lost one/);
  assert.ok(lines.join('\n').length < ROOM + 1500, `${lines.join('\n').length} signs`);
  const [lost, first] = [lines.findIndex((line) => line.includes(`stands under that skip at ${HELP}:4: `)), lines.findIndex((line) => line.includes('gone: '))];
  assert.ok(lost > 0 && lost < first, lines.join('\n'));
  assert.ok(lines.some((line) => line.includes(`stands under that skip at ${HELP}:5: `) && line.endsWith('and 55 more, each in the answer-file')));
  assert.ok(lines.every((line) => !line.includes('may stand under that skip')));
  const told = lines.filter((line) => line.includes('gone: ')).length;
  assert.ok(told > 0 && told < 80 && lines.some((line) => line.endsWith(`is a finding. The first ${told} of 80:`)), lines.join('\n'));
  const text = fs.readFileSync(file, 'utf8');
  for (const { title } of gone) assert.ok(text.includes(`"${title}": `), title);
  for (const { at, tests: some } of may) assert.deepEqual(testsAt(text, at.line).sort(), some.map((one) => `${one.file}: "${one.title}"`).sort(), `line ${at.line}`);
  assert.ok(text.indexOf('  5: "waits ( 5 )"') < text.indexOf('  10: "waits ( 10 )"'));
});

test('what stands there in the words of a step that a test may have lost comes behind what is surely lost, in the dispatch, in the file and in a short answer', () => {
  const [first, next, then] = [placed(50, [named(1)], { lost: true }), placed(40, [named(1), named(2)], { very: true }), placed(30, [named(3)])];
  const rows = [`stands under that skip at ${HELP}:50: "waits ( 50 )", for 1 test that does it no more`, `stands under that skip at ${HELP}:40: "waits ( 40 )", for 2 tests that may have lost it`];
  const inOrder = (text, ...parts) => assert.deepEqual(parts.map((part) => text.indexOf(part)), parts.map((part) => text.indexOf(part)).filter((at) => at >= 0).sort((one, two) => one - two), text);
  inOrder(readerLines(entry([], [first, next, then]), 'a.json').join('\n'), 'read these first', rows[0], 'read these next', rows[1], 'only may be one', `may stand under that skip at ${HELP}:30: `);
  const lines = handedLines(entry(goneOf(80), [first, next, then]), cache());
  assert.match(lines[0], /1 step surely lost by a test, 1 step in the words of one that a test may have lost, and 1 place where a step only may be a lost one/);
  inOrder(lines.join('\n'), rows[0], rows[1], 'gone: ');
  inOrder(fs.readFileSync(fileOf(lines), 'utf8'), '  50: ', 'Steps in the words of one', '  40: ', 'Steps that only may be', '  30: ');
});

test('the file is named by what it holds: the same answer has one, and another leaves it as it was', () => {
  const [proof, may] = [cache(), Array.from({ length: 90 }, (_, at) => placed(at, [named(1), named(2)]))];
  const [one, again, other] = [entry([], may), entry([], may), entry([], may.slice(1))].map((each) => fileOf(handedLines(each, proof)));
  assert.equal(one, again);
  assert.notEqual(one, other);
  assert.ok(testsAt(fs.readFileSync(one, 'utf8'), 0).length === 2 && !/^ {2}0: /m.test(fs.readFileSync(other, 'utf8')));
});

test('the lines of an item\'s guards give a long answer by its file', () => {
  const [file, one] = [cache(), entry([], Array.from({ length: 90 }, (_, at) => placed(at, [named(1), named(2)])))];
  const lines = guardLines({ state: 'current', file, paths: [JS], guarded: [one] });
  assert.ok(fs.existsSync(fileOf(lines)), lines.join('\n'));
  assert.equal(lines.length, 3);
});

test('a long reason stands whole in the file and cut in the dispatch', () => {
  const lines = handedLines(entry(goneOf(2), [], 'r'.repeat(20000)), cache());
  assert.ok(lines.join('\n').length < ROOM, `${lines.join('\n').length} signs`);
  assert.ok(fs.readFileSync(fileOf(lines), 'utf8').includes('r'.repeat(20000)));
});

test('where the file cannot be written the dispatch gives the whole answer', () => {
  const [proof, one] = [cache(), entry(goneOf(80), [])];
  writeFile(path.join(path.dirname(proof), '..', '..', 'review-answers'), 'a file by that name');
  assert.deepEqual(handedLines(one, proof), readerLines(one, proof));
});
