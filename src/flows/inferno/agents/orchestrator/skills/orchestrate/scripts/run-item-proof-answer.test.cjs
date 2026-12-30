'use strict';

// verify-item takes an answer for a test put back under the base's skip that it holds and cannot prove (run-test-answer.cjs), from its
// call to the proof, the print of the item's review and the next proof: what it prints is pasted into a shell as it stands.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { fixture, write } = require('./run-attribution-fixture.cjs');
const { baseTree, fold, onBase } = require('./run-fold-fixture.cjs');
const { writeFile } = require('./test-write.cjs');

const [CART, HELP, SHOP] = ['web/cart.test.js', 'web/helpers.js', 'web/shop.js'];
const text = (...rows) => `${rows.join('\n')}\n`;
const over = (head, ...rows) => [`${head} => {`, ...rows.map((row) => `  ${row}`), '});'];
const PLAIN = "test('plain', () => { plain(); });";
const DUTCH = 'the Dutch list';
const back = (title, ...rows) => over(`test.skip(${JSON.stringify(title)}, ()`, ...rows);
const NAME = `${CART}: ${DUTCH}`;
const WHY = 'one step less, which the shop does itself';

/** Where the proof of item a lies. */
const proofFile = (f) => path.join(f.cache, fs.readdirSync(f.cache, { recursive: true }).find((file) => file.endsWith(path.join('item-proofs', 'alpha', 'a.json'))));
/** An intent where item a puts the tests `titles` of the base back, each as `put` writes it, beside a renamed one with half of its steps; item b has a file of its own. */
function atWork(t, titles = [DUTCH], put = back) {
  const f = fixture(t, { a: { editable: ['web/'], check: 'node -e "0"' }, b: { editable: ['doc/'], check: 'node -e "0"' } });
  const onMain = (files) => {
    for (const [file, body] of Object.entries(files)) write(baseTree(f), file, body);
    onBase(f, 'add', '-A');
    onBase(f, 'commit', '-qm', 'the base moved');
    fold(f);
  };
  onMain({ [CART]: text(PLAIN, ...titles.flatMap((title) => put(title, 'read();'))) });
  f.write(CART, text(...over("test('sells', ()", 'opens(shop);', 'waits(1);'), PLAIN));
  f.write(SHOP, 'module.exports = 1;\n');
  f.land('web');
  const now = (...rows) => text(...over("test('sells two', ()", 'opens(shop);'), PLAIN, ...(rows.length > 0 ? rows : titles.flatMap((title) => put(title, 'reads(desk);'))));
  /** Item a leaves `files`, on a dispatch of its own. */
  const leaves = (files) => {
    const dispatch = f.start('--item', 'a');
    for (const [file, body] of Object.entries(files)) f.write(file, body);
    f.accepted(dispatch, Object.keys(files));
  };
  leaves({ [CART]: now() });
  return { f, leaves, now, onMain, proof: () => JSON.parse(fs.readFileSync(proofFile(f), 'utf8')) };
}
const answering = (name = NAME, because = WHY) => ['--put-back', name, '--because', because];
const changed = (result) => result.data?.tests_changed;
/** The first call of a line that says how a held line is answered, with `why` in the place it leaves for that. */
const pasted = (out, why = WHY) => /answer with .*?run\.cjs (.*?), then /.exec(out)?.[1].replaceAll('"<what was compared>"', JSON.stringify(why)).replace(' --detach', '');

test('verify-item holds a test put back that it cannot prove, says how to answer, and takes the answer into the proof and both readers of the review', (t) => {
  const { f, proof } = atWork(t);
  const held = f.human('verify-item', 'a', '--tree', f.root);
  assert.equal(held.code, 2, held.out);
  assert.match(held.out, /^a skip of the base is held below: .*--put-back 'web\/cart\.test\.js: the Dutch list' --because "<what was compared>".*\nswitched off: web\/cart\.test\.js:5: .*\n {2}gone: web\/cart\.test\.js:1 in commit [0-9a-f]{12}: "sells": no test of its file runs on with more than half of its steps$/m);
  assert.equal(proof().tests_changed.switched_off.length, 1);

  const taken = f.asPrinted(pasted(held.out));
  assert.equal(taken.code, 0, taken.out);
  assert.deepEqual(changed(taken).switched_off, []);
  const [{ was, answer }] = proof().tests_changed.guarded;
  assert.deepEqual([was, answer.test, answer.because, answer.gone.map(({ title, by }) => [title, by])], [`test.skip("${DUTCH}", () => {`, DUTCH, WHY, [['sells', 'half']]]);

  f.git('add', 'web');
  f.git('commit', '-qm', 'the item landed', '-m', 'Item: a');
  const print = f.human('review', '--item', 'a', '--tree', f.root).out;
  const lines = print.split('\n');
  assert.equal(lines.filter((line) => line.includes(`answered: "${WHY}"`) && line.endsWith('is a finding')).length, 2, print);
  assert.equal(lines.filter((line) => line.trim() === `gone: ${CART}:1 in commit ${answer.gone[0].commit.slice(0, 12)}: "sells": no test of its file runs on with more than half of its steps`).length, 2, print);
  const quality = lines.findIndex((line) => line.startsWith('dispatch specsmd-inferno-reviewer-quality'));
  assert.ok(quality > 0 && [lines.slice(0, quality), lines.slice(quality)].every((some) => some.some((line) => line.includes(`answered: "${WHY}"`))), print);

  const again = f.human('verify-item', 'a', '--tree', f.root);
  assert.equal(again.code, 0, again.out);
  assert.match(again.out, new RegExp(`answered: "${WHY}", for 1 test told as gone\\n {2}gone: web/cart\\.test\\.js:1 in commit [0-9a-f]{12}: "sells"`));
});

test('an answer lasts while another file of the item changes, over a fold of the base and a landing, and is asked again where the test put back changed', (t) => {
  const { f, leaves, now, onMain, proof } = atWork(t);
  assert.equal(f.verify('a', ...answering()).code, 0);
  assert.equal(proof().tests_changed.guarded.length, 1);
  leaves({ [SHOP]: 'module.exports = 2;\n' });
  const second = f.verify('a');
  assert.equal(second.code, 0, second.out);
  assert.equal(proof().tests_changed.guarded[0].answer.because, WHY);

  f.git('add', 'web');
  f.git('commit', '-qm', 'the item landed', '-m', 'Item: a');
  onMain({ 'doc/base.md': 'The base.\n' });
  leaves({ [HELP]: 'module.exports = 3;\n' });
  const folded = f.verify('a');
  assert.equal(folded.code, 0, folded.out);

  leaves({ [CART]: now(...back(DUTCH, 'reads(two);')) });
  const third = f.verify('a');
  assert.equal(third.code, 2, third.out);
  assert.equal(changed(third).switched_off[0].unanswered, 'its answer is asked again: the test put back reads otherwise than it did');
  const told = f.human('verify-item', 'a', '--tree', f.root);
  assert.equal(told.code, 2, told.out);
  assert.match(told.out, /--put-back/);
});

test('an answer that was asked again is taken from no older proof than the last', (t) => {
  const { f, leaves, now } = atWork(t);
  assert.equal(f.verify('a', ...answering()).code, 0);
  leaves({ [CART]: now(...back(DUTCH, 'reads(two);')) });
  assert.equal(f.verify('a').code, 2);
  assert.equal(f.verify('a').code, 2);
  assert.equal(f.verify('a', ...answering(NAME, 'compared again')).code, 0);
});

test('a lost step under the skip is held with an answer as well, says so, and offers no call to answer it', (t) => {
  const { f, leaves, now, proof } = atWork(t);
  leaves({ [CART]: now(...back(DUTCH, 'reads(desk);', 'waits(1);')) });
  const { code, out } = f.human('verify-item', 'a', ...answering(), '--tree', f.root);
  assert.equal(code, 2, out);
  assert.match(out, /^ {2}not answered: "waits \( 1 \)" of "sells" stands under that very skip at web\/cart\.test\.js:7, and not in the base's own test$/m);
  assert.doesNotMatch(out, /--put-back/);
  assert.deepEqual([proof().tests_changed.guarded, proof().tests_changed.switched_off.length], [[], 1]);
});

test('an answer for nothing is refused by its name, and the last proof stays as it was', (t) => {
  const { f, proof } = atWork(t);
  assert.equal(f.verify('a', ...answering()).code, 0);
  const before = JSON.stringify(proof());
  for (const [args, code, said] of [
    [answering(`${CART}: plain`), 2, `--put-back "${CART}: plain" is refused: nothing is held there`], [answering(`${CART}: the French list`), 2, `--put-back "${CART}: the French list" names no test of ${CART}`],
    [answering('doc/a.test.js: the Dutch list'), 2, '--put-back "doc/a.test.js: the Dutch list" names no test file that the item changed'], [['--put-back', NAME], 1, `--put-back "${NAME}" has no --because`],
    [answering(NAME, ''), 1, `--put-back "${NAME}" has no --because`], [[...answering(), '--because', 'more'], 1, '--because "more" has no --put-back'],
  ]) {
    const result = f.human('verify-item', 'a', ...args, '--tree', f.root);
    assert.deepEqual([result.code, result.out.includes(said)], [code, true], `${said}: ${result.out}`);
    assert.equal(JSON.stringify(proof()), before, said);
  }
  const other = f.human('gate', ...answering(), '--tree', f.root);
  assert.deepEqual([other.code, other.out.includes('gate takes no --put-back')], [1, true], other.out);
});

const HARD = ["it's \"the\" `Dutch` list: $HOME $(id) \\\\ één 列表", 'the list; rm -rf "$x" & #1 *'];

test('each held line is answered by the one call that is printed, whatever its title holds, also by its own process', (t) => {
  const { f, proof } = atWork(t, HARD);
  const held = f.human('verify-item', 'a', '--tree', f.root);
  assert.equal(held.code, 2, held.out);
  const call = pasted(held.out, 'it\'s "held": `one`; $two');
  assert.equal(call?.match(/--put-back/g).length, 2, held.out);
  const started = f.asPrinted(`${call.replaceAll(JSON.stringify('it\'s "held": `one`; $two'), `'it'\\''s "held": \`one\`; $two'`)} --detach`);
  assert.equal(started.code, 0, started.out);
  const waited = f.asPrinted(`verify-item a --wait --minutes 1 --tree '${f.root}'`);
  assert.equal(waited.code, 0, waited.out);
  assert.deepEqual(proof().tests_changed.guarded.map(({ answer }) => [answer.test, answer.because]), HARD.map((title) => [title.replaceAll('\\', '\\\\'), 'it\'s "held": `one`; $two']));
});

test('a test whose title is no plain text is answered by the call that is printed for it, and stands so in the proof and in the review', (t) => {
  const [KIND, CODE] = ["const kind = 'Dutch';", '`the ${kind} "list", $(id) it\\\'s`'];
  const put = (code, step) => [KIND, ...over(`test.skip(${code}, ()`, step)];
  const { f, leaves, now, proof } = atWork(t, [CODE], put);
  leaves({ [CART]: now(...put(CODE, 'reads(desk);')).replace(KIND, "const kind = 'French';") });
  const other = f.human('verify-item', 'a', ...answering(`${CART}:6: ${CODE}`), '--tree', f.root);
  assert.deepEqual([other.code, other.out.includes('is refused: a name in its title means another text than in the base')], [2, true], other.out);
  leaves({ [CART]: now() });
  const held = f.human('verify-item', 'a', '--tree', f.root);
  assert.equal(held.code, 2, held.out);
  assert.match(held.out, /^switched off: web\/cart\.test\.js:6: .*\n {2}gone: web\/cart\.test\.js:1 in commit [0-9a-f]{12}: "sells": /m);
  const taken = f.asPrinted(pasted(held.out));
  assert.equal(taken.code, 0, taken.out);
  const [{ was, answer }] = proof().tests_changed.guarded;
  assert.deepEqual([was, answer.test, answer.code, answer.because], [`test.skip(${CODE}, () => {`, CODE, true, WHY]);
  assert.equal(f.verify('a').code, 0);
  f.git('add', 'web');
  f.git('commit', '-qm', 'the item landed', '-m', 'Item: a');
  assert.equal(f.human('review', '--item', 'a', '--tree', f.root).out.split(`answered: "${WHY}"`).length, 3);
});

test('an answer for one of two items stands in the proof of both, and is taken from either', (t) => {
  const { f, proof } = atWork(t);
  const dispatch = f.start('--item', 'b');
  f.write('doc/b.md', 'The list.\n');
  f.accepted(dispatch, ['doc/b.md']);
  const held = f.human('verify-item', '--items', 'a,b', '--tree', f.root);
  assert.equal(held.code, 2, held.out);
  const taken = f.asPrinted(pasted(held.out));
  assert.equal(taken.code, 0, taken.out);
  assert.equal(proof().tests_changed.guarded[0].answer.because, WHY);
  assert.equal(f.verify('--items', 'b,a').code, 0);
  assert.equal(f.verify('a').code, 0);
});

test('a proof of the version before is read as one with no answer', (t) => {
  const { f, proof } = atWork(t);
  assert.equal(f.verify('a', ...answering()).code, 0);
  const old = proof();
  for (const entry of old.tests_changed.guarded) delete entry.answer;
  writeFile(proofFile(f), JSON.stringify(old));
  const { code, out } = f.human('verify-item', 'a', '--tree', f.root);
  assert.equal(code, 2, out);
  assert.match(out, /--put-back/);
  assert.doesNotMatch(out, /not answered/);
});
