'use strict';

// `verify-item --read-most` from its call to the proof, the next calls and the review: what is printed where an answer's read came to its limit
// (run-answer-most.cjs) is pasted into a shell as it stands.

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const test = require('node:test');

const { configOf, hostOf } = require('./run-item-check-fixture.cjs');
const { CART, NAME, PLAIN, SHOP, WHY, answering, atWork, back, exits, finding, given, over, text } = require('./run-answer-read-fixture.cjs');

/** A file of tests that weighs some 42 million: four for each of its statements that stands before another. */
const LARGE = text(...over("test('sells two', ()", 'opens(shop);'), PLAIN, ...back('reads(desk);'), ...Array(4600).fill('opens();'));
const LIMIT = 'its files are too large to judge within 40 million';
/** Item a leaves the file of its tests that large. */
const atLarge = (t, config) => {
  const w = atWork(t, config);
  w.leaves({ [CART]: LARGE });
  return { ...w, proof: () => JSON.parse(fs.readFileSync(w.cached('item-proofs', 'alpha', 'a.json'), 'utf8')) };
};
/** The first call that lets a read go on, as it is printed, up to its wait. */
const readsOn = (out) => /to let one call read on.*?: run\.cjs (.*?), then /.exec(out)?.[1];

test('an answer that is too large to weigh prints the call that reads on, that call is taken by its own process, and its limit stands for the next', (t) => {
  const w = atLarge(t);
  const refused = exits(w.verify(...answering(), '--no-prove'), 2, `not answered: ${LIMIT}`);
  const call = readsOn(refused.out);
  assert.match(call ?? refused.out, new RegExp(`^verify-item a --put-back '${NAME}' --because '${WHY}' --no-prove --read-most 400 --detach --tree `));
  assert.equal(w.proof().read_most, undefined);

  exits(w.f.asPrinted(call), 0);
  exits(w.say('verify-item', 'a', '--wait', '--minutes', '2'), 0, 'answered: ');
  const { read_most: most, load, tests_changed: { guarded } } = w.proof();
  assert.deepEqual([most, load.weight > 40e6, guarded.filter(({ answer }) => answer).map(({ answer }) => answer.because)], [400, true, [WHY]]);

  w.lands();
  const print = exits(w.review(), 3);
  assert.equal(given(print), 2, print.out);
  const told = print.out.split('\n').filter((line) => line.includes('went past the usual limit'));
  assert.deepEqual([told.length, new Set(told).size], [2, 1], print.out);
  assert.match(told[0], /^ {4}the read behind it went past the usual limit of 40 million: 4\d\.\d million$/);

  // Who read the answer gets the range of a fix, and no word on that read.
  w.wrote(print, { files: [CART, SHOP], contract: finding('criterion', 'AC1 the shop sells two', SHOP, 'major') });
  exits(w.record(), 2, 'recorded at');
  w.leaves({ [SHOP]: 'module.exports = 2;\n' });
  w.lands();
  exits(w.verify(), 0, 'answered: ');
  const delta = exits(w.review(), 3);
  assert.deepEqual([given(delta), /went past the usual limit/.test(delta.out)], [0, false], delta.out);

  // A rebase gives the item's commits other names.
  w.moved({ 'doc/base.md': 'The base.\n' }, '--no-ff');
  w.f.git('rebase', '-q', 'main');
  exits(w.verify(), 0, 'answered: ');
  assert.equal(w.proof().read_most, 400);
  const own = exits(w.verify('--read-most', '41'), 2, 'not answered: its files are too large to judge within 41 million');
  assert.match(readsOn(own.out), /^verify-item a --read-most 410 --detach --tree /);
  exits(w.f.asPrinted(readsOn(own.out).replace(' --detach', '')), 0);
});

test('a batch reads as far as the call says and as the highest of its items did, and says so in JSON as well', (t) => {
  // The check of item b goes to a machine and item a has none, so without the flag each is proven by itself.
  const w = atLarge(t, { check: '', config: configOf().replace(/^[^]*?(?=verification:)/, '') });
  hostOf(w.f);
  w.leaves({ 'doc/b.md': 'The list.\n' }, 'b');
  const both = ['--items', 'a,b'];
  const refused = w.f.verify(...both, ...answering());
  assert.equal(refused.code, 2, refused.out);
  assert.match(refused.data.tests_changed.switched_off[0].unanswered, new RegExp(`^${LIMIT}`));
  const call = /run\.cjs (verify-item --items a,b --put-back .* --read-most 400 --detach .*), then /.exec(refused.data.read_on)?.[1];
  assert.ok(call, refused.out);
  const taken = w.f.asPrinted(call.replace(' --detach', ''));
  assert.deepEqual([taken.code, taken.data.read_on], [0, undefined], taken.out);
  // Each by itself, and then as one, since the flag is for an answer that only one of them has.
  for (const args of [['--items', 'b,a'], ['--items', 'b,a', '--read-most', '400']]) {
    const { data } = exits(w.f.verify(...args), 0);
    assert.deepEqual([data.parts?.length, w.proof().read_most, w.proof().items], args.length > 2 ? [undefined, 400, ['b', 'a']] : [2, 400, ['a']]);
  }
});

test('a limit that is no whole number of 40 or more, or that is for no answer, is refused before a check runs, in words that say what it is for', (t) => {
  const w = atWork(t, { check: 'touch ran' });
  w.works();
  const FOR = 'how many millions verify-item reads at most to weigh an answer for a test put back';
  const ran = () => w.f.git('status', '--porcelain', '--', 'ran') !== '';
  assert.match(w.f.human('--help').out, new RegExp(`^  --read-most <n> +verify-item: ${FOR} \\(default 40, at least that\\)`.replace('verify-item reads', 'one call reads'), 'm'));
  for (const value of ['39', '0', '-1', '40.5', '4e2', 'many', '', '0400']) {
    const { out } = exits(w.verify(...answering(), '--read-most', value), 1, 'ERROR [BAD_ARGS]');
    assert.ok(out.includes(`--read-most ${JSON.stringify(value)} is no whole number of 40 or more: it says ${FOR}`), out);
  }
  for (const args of [[], ['--detach'], ['--no-prove']]) exits(w.verify('--read-most', '400', ...args), 1, `ERROR [BAD_ARGS] --read-most 400 is for no answer: it says ${FOR}`);
  exits(w.verify('--read-most', '400', '--wait'), 1, 'ERROR [BAD_ARGS] verify-item takes --read-most on the call that runs the checks, and not with --wait');
  exits(w.say('gate', '--read-most', '400'), 1, `ERROR [BAD_ARGS] gate takes no --read-most: it says ${FOR}`);
  assert.equal(ran(), false);
  exits(w.verify(...answering(), '--read-most', '40'), 0);
  assert.equal(ran(), true);
});

test('a read that comes near the end of the heap says so, and the way on is more of that', (t) => {
  const w = atLarge(t);
  const call = (...args) => { const [was, small] = [process.env.NODE_OPTIONS, '--max-old-space-size=90']; process.env.NODE_OPTIONS = small; try { return w.verify(...args); } finally { if (was === undefined) delete process.env.NODE_OPTIONS; else process.env.NODE_OPTIONS = was; } };
  // Each node keeps another part beside what the flag sets.
  const heap = Number(execFileSync(process.execPath, ['--max-old-space-size=90', '-p', "Math.round(require('node:v8').getHeapStatistics().heap_size_limit / 2 ** 20)"], { encoding: 'utf8' }));
  const HEAP = `its files are too large to judge in node's heap of ${heap} MB, which NODE_OPTIONS=--max-old-space-size=<MB> raises`;
  const { out } = exits(call(...answering(), '--read-most', '400'), 2, `not answered: ${HEAP}`);
  assert.match(out, new RegExp(`^an answer is not weighed below: ${HEAP}; to let one call read on: NODE_OPTIONS="\\$NODE_OPTIONS --max-old-space-size=<MB>" run\\.cjs verify-item a --put-back .* --read-most 400 --detach`, 'm'));
  assert.equal(w.proof().tests_changed.switched_off[0].gone[0].heap, heap);
  exits(call(), 2, `"sells": ${HEAP}`);
});

test('the call for a HEAD that moved since is taken where the run before it had a limit for an answer that stands no more', (t) => {
  const w = atWork(t);
  const holds = (...rows) => { w.leaves({ [CART]: text(...over("test('sells two', ()", 'opens(shop);'), PLAIN, ...back(...rows)) }); w.lands(); };
  holds('reads(desk);');
  exits(w.verify(...answering()), 0);
  holds('reads(desk);', 'pays();');
  exits(w.verify('--read-most', '400', '--detach'), 0);
  exits(w.say('verify-item', 'a', '--wait', '--minutes', '2'), 2, 'its answer is asked again');
  holds('reads(desk);', 'pays();', 'lends();');
  const { out } = exits(w.say('verify-item', 'a', '--wait', '--minutes', '2'), 2, 'To check HEAD: ');
  const taken = w.f.asPrinted(/To check HEAD: run\.cjs (.*)/.exec(out)[1].replace(' --detach', ''));
  assert.deepEqual([taken.code, taken.data?.tests_changed.switched_off.length], [2, 1], taken.out);
});
