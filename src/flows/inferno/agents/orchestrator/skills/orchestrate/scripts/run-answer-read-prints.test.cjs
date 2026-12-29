'use strict';

// Which answers for a test put back a review file was written with (givenBy in run-answer-read.cjs): what the note of the prints holds,
// from the print to the record, and a note of the version before.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { BOTH, CART, CONTRACT, HELD, LANDS, NAME, QUALITY, SHOP, answering, atWork, exits, finding, given, owed } = require('./run-answer-read-fixture.cjs');
const { writeFile } = require('./test-write.cjs');

test('an answer given between the print and the record is owed by that record, and a second print asks for it by its read line', (t) => {
  const w = atWork(t);
  w.works();
  w.lands();
  exits(w.verify(), 2);
  const first = exits(w.review(), 3);
  exits(w.verify(...answering()), 0);
  w.wrote(first);
  const record = exits(w.record(), 3, `${BOTH}, and it is read before the item lands`);
  assert.match(record.out.trim().split('\n').at(-1), /^then .*run\.cjs review --item a/);
  assert.doesNotMatch(record.out, /run\.cjs integrate --item a .*\nthen/);
  w.wrote(owed(w));
  exits(w.record(), 0, LANDS);
});

test('a fix review recorded without the answer sends its findings to the builder first, and does not settle on the correction', (t) => {
  const w = atWork(t);
  w.works();
  w.lands();
  exits(w.verify(), 2);
  const first = exits(w.review(), 3);
  exits(w.verify(...answering()), 0);
  w.wrote(first, { files: [CART, SHOP], contract: finding('criterion', 'AC1 the shop sells two', SHOP, 'minor') });
  assert.doesNotMatch(exits(w.record(), 2, 'review a fix, recorded at').out, /its proof holds an answer/);
  assert.doesNotMatch(exits(w.review(), 2, 'FINDING AC1').out, /its proof holds an answer/);
  w.leaves({ [SHOP]: 'module.exports = 2;\n' });
  w.lands();
  exits(w.verify(), 0);
  assert.equal(given(exits(w.review(), 3, `review owed for a: ${BOTH}`)), 2);
});

test('a first review printed again after the answer is a review with it, once its files name the range that print asked for', (t) => {
  for (const [read, code] of [[true, 0], [false, 3]]) {
    const w = atWork(t);
    w.works();
    w.lands();
    exits(w.verify(), 2);
    exits(w.review(), 3);
    exits(w.verify(...answering()), 0);
    const again = exits(w.review(), 3);
    assert.equal(given(again), 2, again.out);
    w.wrote(again, { read });
    exits(w.record(), code, code ? BOTH : LANDS);
  }
});

test('a delta printed before the answer and after it counts for the print without it, since both ask for one range', (t) => {
  const w = atWork(t);
  w.works();
  w.lands();
  exits(w.reviewed(), 0);
  w.leaves({ [SHOP]: 'module.exports = 2;\n' });
  w.lands();
  exits(w.verify(), 2);
  exits(w.review(), 3, 'review owed for a');
  exits(w.verify(...answering()), 0);
  w.wrote(exits(w.review(), 3), { files: [CART, SHOP] });
  exits(w.record(), 3, BOTH);
  w.wrote(exits(w.review(), 3, BOTH), { files: [CART, SHOP] });
  exits(w.record(), 0, LANDS);
});

test('a delta printed again on a newer commit counts for the print whose range its files name', (t) => {
  for (const [at, code] of [[1, 0], [0, 3]]) {
    const w = atWork(t);
    w.works();
    w.lands();
    exits(w.reviewed({ files: [CART, SHOP] }), 0);
    w.leaves({ [SHOP]: 'module.exports = 2;\n' });
    w.lands();
    exits(w.verify(), 2);
    const prints = [exits(w.review(), 3)];
    exits(w.verify(...answering()), 0);
    w.leaves({ 'doc/b.md': 'The list.\n' }, 'b');
    w.lands('b');
    prints.push(exits(w.review(), 3, 'review owed for a: the item changed since the last review'));
    w.wrote(prints[at], { files: [CART, SHOP] });
    exits(w.record(), code, code ? BOTH : LANDS);
  }
});

test('a file that names no range counts for every print of its lens, one without the answer between them too', (t) => {
  const w = atWork(t);
  w.works();
  w.lands();
  exits(w.verify(...answering()), 0);
  const first = exits(w.review(), 3);
  fs.rmSync(w.cached('item-proofs', 'alpha', 'a.json'));
  assert.equal(given(exits(w.review(), 3)), 0);
  exits(w.verify(...answering()), 0);
  w.wrote(first);
  exits(w.record(), 3, BOTH);
});

test('a lens is held to its own prints: the other one that is printed again with the answer gives it nothing', (t) => {
  const w = atWork(t);
  w.works();
  w.lands();
  exits(w.verify(), 2);
  const first = exits(w.review(), 3);
  const [, range] = /^ {2}range (\S+)/m.exec(first.out);
  w.wrote(first, { lenses: ['contract'] });
  fs.appendFileSync(path.join(w.f.root, CONTRACT), `read: ${range}\n`);
  exits(w.verify(...answering()), 0);
  const waits = exits(w.record(), 3, `${QUALITY} is not written`);
  w.wrote(waits, { lenses: ['quality'] });
  exits(w.record(), 3, `${HELD} the contract lens was given`);
});

test('a new contract file for a mutant without a verdict records with the quality file, while that lens was not given the answer', (t) => {
  const mutant = `mutants:\n  - criterion: "1"\n    file: ${SHOP}\n    line: 1\n    find: "exports = 1"\n    replace: "exports = 2"\n    test: node -e "0"\n`;
  for (const late of [true, false]) {
    const w = atWork(t);
    w.works();
    w.lands();
    exits(w.verify(...(late ? [] : answering())), late ? 2 : 0);
    exits(w.reviewed({ files: [CART, SHOP] }), 0);
    // As a record leaves an entry whose test read nothing.
    w.f.write(CONTRACT, fs.readFileSync(path.join(w.f.root, CONTRACT), 'utf8').replace('tree: ', `${mutant}    caught: none\n    why: "no test summary reports a failure (exit 127)"\ntree: `));
    w.f.land(CONTRACT);
    exits(w.verify(...answering()), 0);
    w.f.write(CONTRACT, `item: a\nverdict: clean\nfiles: [${CART}, ${SHOP}]\n${mutant}`);
    const { out } = w.record();
    assert.equal(out.includes(`${QUALITY} is not written`), late, out);
    // The record of the contract file alone leaves what the quality lens was given as it is.
    if (!late) assert.deepEqual(Object.values(JSON.parse(fs.readFileSync(w.cached('review-lenses', 'alpha', 'a.json'), 'utf8')).answers).map((keys) => keys.length), [1, 1]);
  }
});

test('a note, a proof and a review of the version before are read as they stand', (t) => {
  const w = atWork(t);
  w.works();
  w.lands();
  exits(w.verify(...answering()), 0);
  exits(w.reviewed(), 0, LANDS);
  const [note, proof] = [w.cached('review-lenses', 'alpha', 'a.json'), w.cached('item-proofs', 'alpha', 'a.json')];
  const { lenses, ranges } = JSON.parse(fs.readFileSync(note, 'utf8'));
  writeFile(note, JSON.stringify({ lenses, ranges }));
  exits(w.integrate(), 3, BOTH);
  const old = JSON.parse(fs.readFileSync(proof, 'utf8'));
  const [one] = old.tests_changed.guarded;
  writeFile(proof, JSON.stringify({ ...old, tests_changed: { guarded: [one, { ...one, answer: { ...one.answer, test: 'another' } }] } }));
  exits(w.integrate(), 3, `an answer for "${NAME}" and 1 more that no recorded review of`);
  delete one.answer;
  for (const each of [old, { ...old, tests_changed: undefined }, { ...old, diff: null }]) {
    writeFile(proof, JSON.stringify(each));
    exits(w.review(), 0, 'review a clean for the current files');
  }
  fs.rmSync(note);
  exits(w.integrate(), 0);
});

test('an answer that was read stays read after a review whose prints the version before noted', (t) => {
  const w = atWork(t);
  w.works();
  w.lands();
  exits(w.verify(...answering()), 0);
  exits(w.reviewed(), 0, LANDS);
  w.leaves({ [SHOP]: 'module.exports = 2;\n' });
  w.lands();
  exits(w.verify(), 0);
  const print = exits(w.review(), 3);
  const file = w.cached('review-lenses', 'alpha', 'a.json');
  const note = JSON.parse(fs.readFileSync(file, 'utf8'));
  writeFile(file, JSON.stringify({ ...note, ranges: note.ranges.map(({ answers, ...one }) => one) }));
  w.wrote(print, { files: [CART, SHOP] });
  exits(w.record(), 0, LANDS);
});

test('an answer a lens has read asks nothing more of it: a later delta does not name its files, and a new finding there is refused', (t) => {
  for (const [key, value] of [['contract', finding('criterion', 'AC1 the shop sells two', CART, 'major')], ['quality', finding('id', 'Q1', CART, 'major')]]) {
    const w = atWork(t);
    w.works();
    w.lands();
    exits(w.verify(...answering()), 0);
    exits(w.reviewed({ files: [CART, SHOP] }), 0, LANDS);
    w.leaves({ [SHOP]: 'module.exports = 2;\n' });
    w.lands();
    exits(w.verify(), 0);
    const print = exits(w.review(), 3, 'review owed for a: the item changed since the last review');
    assert.equal(given(print), 0, print.out);
    assert.doesNotMatch(print.out, /compare them outside the range/);
    w.wrote(print, { files: [CART, SHOP], [key]: value });
    exits(w.record(), 2, `names ${CART}, which the range`);
  }
});

test('an answer one lens has read and the other has not is given to the other alone, which may name its files', (t) => {
  for (const [key, value, said] of [
    ['contract', finding('criterion', 'AC1 the shop sells two', CART, 'major'), 'review a fix, recorded at'],
    ['quality', finding('id', 'Q1', CART, 'major'), `names ${CART}, which the range`],
  ]) {
    const w = atWork(t);
    w.works();
    w.lands();
    exits(w.verify(), 2);
    const first = exits(w.review(), 3);
    const [, range] = /^ {2}range (\S+)/m.exec(first.out);
    w.wrote(first, { files: [CART, SHOP], lenses: ['contract'] });
    fs.appendFileSync(path.join(w.f.root, CONTRACT), `read: ${range}\n`);
    exits(w.verify(...answering()), 0);
    w.wrote(exits(w.record(), 3, `${QUALITY} is not written`), { files: [CART, SHOP], lenses: ['quality'] });
    exits(w.record(), 3, `${HELD} the contract lens was given`);
    const print = exits(w.review(), 3);
    assert.equal(given(print), 1, print.out);
    w.wrote(print, { files: [CART, SHOP], [key]: value });
    exits(w.record(), 2, said);
  }
});

test('a review of the whole item gives both lenses an answer that others read before them', (t) => {
  const w = atWork(t);
  w.works();
  w.lands();
  exits(w.verify(...answering()), 0);
  exits(w.reviewed(), 0, LANDS);
  for (const file of [CONTRACT, QUALITY]) fs.rmSync(path.join(w.f.root, file));
  assert.equal(given(exits(w.review(), 3, 'review owed for a')), 2);
});
