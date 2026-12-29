'use strict';

// An answer for a test put back (run-test-answer.cjs) reaches both readers of the item's review before the item lands, whenever
// it was given (run-answer-read.cjs).

const assert = require('node:assert/strict');
const test = require('node:test');

const { CART, CONTRACT, LIST, PLAIN, QUALITY, SHOP, WHY, answering, atWork, back, finding, given, over, text } = require('./run-answer-read-fixture.cjs');
const { BOTH, HELD, LANDS, exits, owed } = require('./run-answer-read-fixture.cjs');

test('an answer given after a clean review of the held item is read by both lenses once, and then the item lands', (t) => {
  const w = atWork(t);
  w.works();
  exits(w.verify(), 2);
  w.lands();
  exits(w.reviewed(), 0, LANDS);
  exits(w.review(), 0);
  exits(w.verify(...answering()), 0);
  const print = owed(w);
  assert.match(print.out, /^ {4}compare them outside the range as well: git diff [0-9a-f]{12}\.\.HEAD -- web\/cart\.test\.js shows .* counts as one on a line the range changed$/m);
  w.wrote(print);
  exits(w.record(), 0, LANDS);
  exits(w.review(), 0, 'review a clean for the current files');
  exits(w.verify(), 0);
  exits(w.review(), 0, 'review a clean for the current files');
  exits(w.integrate(), 0);
});

test('an answer given before the first review costs no other one, and one that is kept is read once, also where a minor fix settles', (t) => {
  const w = atWork(t);
  w.works();
  exits(w.verify(...answering()), 0);
  w.lands();
  const print = w.review();
  assert.equal(given(print), 2, print.out);
  assert.doesNotMatch(print.out, /outside the range/);
  w.wrote(print, { files: [CART, SHOP], contract: finding('criterion', 'AC1 the shop sells two', SHOP, 'minor') });
  exits(w.record(), 2);
  w.leaves({ [SHOP]: 'module.exports = 2;\n' });
  w.lands();
  exits(w.verify(), 0, 'answered:');
  exits(w.review(), 0, 'review a settled at');
  exits(w.review(), 0, 'review a settled for the current files');
  exits(w.integrate(), 0);
});

test('a minor fix does not settle while its proof holds an answer nobody read', (t) => {
  const w = atWork(t);
  w.leaves({ [CART]: text(...over("test('sells', ()", 'opens(shop);', 'waits(1);'), PLAIN, ...back('reads(desk);')) });
  exits(w.verify(), 0);
  w.lands();
  exits(w.reviewed({ contract: finding('criterion', 'AC1 the shop sells two', CART, 'minor') }), 2);
  w.works();
  exits(w.verify(...answering()), 0);
  w.lands();
  const print = exits(w.review(), 3, `review owed for a: ${BOTH}`);
  assert.equal(given(print), 2, print.out);
  exits(w.integrate(), 3, 'a has a fix review');
  w.wrote(print);
  exits(w.record(), 0, LANDS);
  exits(w.integrate(), 0);
});

test('an answer given anew since one more test is gone is read again, and a minor fix does not settle over it', (t) => {
  const w = atWork(t);
  w.works();
  exits(w.verify(...answering()), 0);
  w.lands();
  exits(w.reviewed({ contract: finding('criterion', 'AC1 the shop sells two', CART, 'minor') }), 2);
  w.leaves({ [CART]: text(...over("test('sells two', ()", 'opens(shop);'), ...back('reads(desk);')) });
  exits(w.verify(), 2, '"plain" is told as gone as well now');
  exits(w.verify(...answering()), 0);
  w.lands();
  exits(w.review(), 3, `review owed for a: ${BOTH}`);
});

test('an answer given to a settled item is read from where the correction nobody read begins', (t) => {
  const w = atWork(t);
  w.works();
  exits(w.verify(), 2);
  w.leaves({ [SHOP]: 'module.exports = 2;\n' });
  exits(w.verify(...answering()), 0);
  w.lands();
  exits(w.reviewed({ files: [CART, SHOP], contract: finding('criterion', 'AC1 the shop sells two', SHOP, 'minor') }), 2);
  w.leaves({ [SHOP]: 'module.exports = 3;\n' });
  w.lands();
  exits(w.verify(), 0);
  exits(w.review(), 0, 'review a settled at');
  exits(w.verify(...answering('compared once more')), 0);
  exits(w.integrate(), 3, BOTH);
  const print = exits(w.review(), 3, BOTH);
  assert.equal(given(print, 'compared once more'), 2, print.out);
  w.wrote(print, { files: [CART, SHOP] });
  exits(w.record(), 0, LANDS);
  exits(w.integrate(), 0);
});

test('an answer given anew after a fold asked for it again is read again, in the same words too', (t) => {
  const w = atWork(t);
  const long = (first, last) => back(first, 'one();', 'two();', 'three();', 'four();', last);
  w.moved({ [CART]: text(PLAIN, ...long('read();', 'five();')) }, '-X', 'ours');
  const works = (...rows) => w.leaves({ [CART]: text(...over("test('sells two', ()", 'opens(shop);'), PLAIN, ...rows) });
  works(...long('reads(desk);', 'five();'));
  exits(w.verify(...answering()), 0);
  w.lands();
  exits(w.reviewed(), 0, LANDS);
  w.moved({ [CART]: text(PLAIN, ...long('read();', 'five(5);')) });
  exits(w.verify(), 2, 'its answer is asked again: the test put back reads otherwise than it did');
  exits(w.verify(...answering()), 0);
  w.wrote(owed(w));
  exits(w.record(), 0, LANDS);
  exits(w.integrate(), 0);
});

test('a lens that is owed no review of the item is asked for none, and one that is read alone leaves the other owed', (t) => {
  const w = atWork(t, { kind: 'test' });
  w.works();
  w.lands();
  exits(w.verify(), 2);
  exits(w.reviewed({ lenses: ['contract'] }), 0, LANDS);
  exits(w.verify(...answering()), 0);
  exits(w.integrate(), 3, `${HELD} the contract lens was given`);
  const print = exits(w.review(), 3, `${HELD} the contract lens was given`);
  assert.equal(given(print), 1, print.out);
  w.wrote(print, { lenses: ['contract'] });
  exits(w.record(), 0, LANDS);
  exits(w.integrate(), 0);
});

test('the record waits for the quality lens of such a review as for any, and its print again gives it the answer', (t) => {
  const w = atWork(t);
  w.works();
  w.lands();
  exits(w.verify(), 2);
  exits(w.reviewed(), 0);
  exits(w.verify(...answering()), 0);
  w.wrote(owed(w), { lenses: ['contract'] });
  const waits = exits(w.record(), 3, `${QUALITY} is not written`);
  assert.equal(given(waits), 1, waits.out);
  w.wrote(waits, { lenses: ['quality'] });
  exits(w.record(), 0, LANDS);
  exits(w.integrate(), 0);
});

test('a reader may find what the old test did in the file that is answered for, though nothing changed since the last review', (t) => {
  for (const [lens, compared, apart] of [['contract', CART, true], ['quality', CART], ['quality', LIST, true]]) {
    const w = atWork(t, { apart });
    w.works();
    w.lands();
    exits(w.verify(), 2);
    const files = [CART, SHOP, ...(apart ? [LIST] : [])];
    exits(w.reviewed({ files }), 0);
    exits(w.verify(...answering()), 0);
    const print = owed(w);
    const found = (file) => ({ files, [lens]: lens === 'contract' ? finding('criterion', 'AC1 the shop waits', file, 'major') : finding('id', 'Q1', file, 'major') });
    const write = (file) => {
      w.wrote(print, { files });
      w.wrote(print, { lenses: [lens], ...found(file) });
    };
    write(SHOP);
    exits(w.record(), 2, `names ${SHOP}, which the range`);
    write(compared);
    exits(w.record(), 2, 'review a fix, recorded at');
    exits(w.integrate(), 3, 'a has a fix review');
  }
});

test('a chain holds each item to the answers for its own files, in one print and one landing', (t) => {
  const w = atWork(t);
  w.works();
  w.lands();
  w.leaves({ 'doc/b.md': 'The list.\n' }, 'b');
  w.lands('b');
  exits(w.reviewed(), 0);
  const b = w.review('b');
  w.f.write(CONTRACT.replace('a.yaml', 'b.yaml'), 'item: b\nverdict: clean\nfiles: [doc/b.md]\n');
  exits(w.review('b', '--reviewer', 'reader-b'), 0, `review b clean${b.code === 3 ? '' : '!'}`);
  exits(w.say('verify-item', '--items', 'a,b', ...answering()), 0);
  const refused = exits(w.integrate('--items', 'a,b'), 3, `a: ${BOTH}`);
  assert.doesNotMatch(refused.out, /b: its proof/);
  exits(w.review('b'), 0, 'review b clean for the current files');
  exits(w.say('review', '--items', 'a,b'), 2, 'b owes no review of a change');
  w.leaves({ 'doc/b.md': 'The other list.\n' }, 'b');
  w.lands('b');
  exits(w.say('verify-item', '--items', 'a,b'), 0);
  const print = exits(w.say('review', '--items', 'a,b'), 3, `review owed for a: ${BOTH}`);
  assert.equal(given(print), 2, print.out);
  const reads = [...print.out.matchAll(/write (read: \S+) into the file/g)].map(([, read]) => read);
  for (const file of [CONTRACT, QUALITY]) w.f.write(file, `item: a\nverdict: clean\nfiles: [${CART}]\n${reads[0]}\n`);
  exits(w.record(), 0, LANDS);
  assert.doesNotMatch(w.integrate('--items', 'a,b').out, /a: its proof/);
});

test('a record that runs as a job owes the answer as the step does, and frees the item with it', (t) => {
  const w = atWork(t);
  w.works();
  w.lands();
  exits(w.verify(), 2);
  const first = exits(w.review(), 3);
  exits(w.verify(...answering()), 0);
  const job = () => {
    const started = w.record('--detach');
    assert.equal(started.code, 0, started.out);
    return w.review('a', '--wait');
  };
  w.wrote(first);
  exits(job(), 3, BOTH);
  w.wrote(owed(w));
  exits(job(), 0, LANDS);
  exits(w.integrate(), 0);
});

test('an answer for a title that is no plain text is owed to both lenses as well, though no test is told as gone with it', (t) => {
  const w = atWork(t);
  const title = '`the ${kind} list`';
  const listed = text(PLAIN, ...over(`test.skip(${title}, ()`, 'read();'));
  w.moved({ [LIST]: listed });
  w.f.write(LIST, text(PLAIN));
  w.f.land('web');
  w.leaves({ [LIST]: listed });
  w.lands();
  exits(w.verify(), 2, 'switched off');
  exits(w.reviewed({ files: [LIST] }), 0, LANDS);
  exits(w.verify(...answering(WHY, `${LIST}:2: ${title}`)), 0);
  exits(w.integrate(), 3, 'ITEM_REVIEW_OWED');
  const print = exits(w.review(), 3, `its proof holds an answer for "${LIST}: `);
  assert.equal(given(print), 2, print.out);
  w.wrote(print, { files: [LIST] });
  exits(w.record(), 0, LANDS);
  exits(w.integrate(), 0);
});
