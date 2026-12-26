'use strict';

// What may not pass as a reworded skip (run-test-changes.cjs). A line that rewords a test the base had
// switched off fails nothing, so each case here puts a live test, or a new one, where such a line stands
// and holds the reader to naming it switched off. Where the diff does not tell the two apart, it is one.
// The rows a host meets, through verify-item: run-test-changes.test.cjs.

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { testsChanged } = require('./run-test-changes.cjs');
const { tempDir } = require('./test-temp.cjs');
const { writeFile } = require('./test-write.cjs');

const JS = 'web/cart.test.js';
const DIFF = ['diff', '--cached', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv'];
const root = tempDir('inferno-reworded-');
const git = (args) => execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', ...args], { cwd: root, encoding: 'utf8' });
git(['init', '-q', '-b', 'main']);
// A commit starts git's own maintenance in the background, which packs the objects a case reads.
git(['config', 'maintenance.auto', 'false']);

/** The tree holds `files`, a path to its text, and nothing else, all of it staged. */
function hold(files) {
  for (const name of fs.readdirSync(root)) if (name !== '.git') fs.rmSync(path.join(root, name), { recursive: true });
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFile(path.join(root, file), text);
  }
  git(['add', '-A']);
}

/** The commit of `files`. */
function committed(files) {
  hold(files);
  git(['commit', '-q', '--allow-empty', '-m', 'the base']);
  return git(['rev-parse', 'HEAD']).trim();
}

let calls = 0;
const counted = (args) => { calls += 1; return git(args); };

/** What the item reads as that finds `base` and leaves `now`, with the fold `ranges` since: the lines `off` and those `reworded`. */
function read(base, now, ranges = []) {
  const from = typeof base === 'string' ? base : committed(base);
  hold(now);
  const files = git(['diff', '--cached', '--name-only', '--no-renames', from]).split('\n').filter(Boolean);
  calls = 0;
  const { switched_off: off, guarded } = testsChanged(counted, DIFF, from, files, ranges);
  const at = (entries) => entries.map(({ file, line }) => `${file}:${line}`);
  return { off: at(off), reworded: at(guarded.filter(({ was }) => was !== undefined)) };
}

const lines = (...rows) => `${rows.join('\n')}\n`;
const at = (...numbers) => numbers.map((line) => `${JS}:${line}`);
const HAND = (title, reason = 'run by hand') => `test('${title}', { skip: '${reason}' }, () => {});`;
const body = (call, title, ...rows) => [`${call}('${title}', async () => {`, ...rows.map((row) => `  ${row}`), '});'];
const FAR = Array.from({ length: 6 }, (_, n) => `const price${n} = ${n};`);

/** A skipped group named `title` that holds `rows` and then a test of its own, `inside` behind that one. */
const group = (title, rows, inside = []) => [`describe.skip('${title}', () => {`, ...rows.map((row) => `  ${row}`), "  test('sells', () => {});", ...inside.map((row) => `  ${row}`), '});'];
const PAYS = "test('pays', () => {});";

// What a group holds that shows brackets, quotes or slashes which are no code: [what, its rows].
const HELD = [
  ['steps numbered in comments', ['// 1) open the page', "// 2) press 'pay'"]],
  ['a comment over several lines', ['/* 1) open the page', '   2) press the button */']],
  ['a template over several lines', ['const page = `', '  1) open // the page', '  2) press the button`;']],
  ['a template in a template', ['const list = `', "  ${cards.map((card) => `<b>${card.name})</b>`).join(')')} )", '`;']],
  ['an address in a string', ["open('https://shop.test/a)');", 'open("//shop.test"); // 1) wait']],
  ['regular expressions', ["ok(/[/)']/.test(page));", 'if (page) /\\)"/.exec(page);', 'const half = (price + 1) / 2; // 1) or / less',
    "const says = (word) => /[('\"]/.test(word);", 'function digits() { return /[)]/; }', 'price0++ / 2;']],
  ['a string that goes on over its line', ["open('shop \\", "  1) open');"]],
];

// [what, the file at the base, the file now, its lines switched off, its lines reworded]
const CASES = [
  // What is reworded, and no more than that.
  ['two skipped tests renamed side by side', [HAND('sells a card'), HAND('returns a card')], [HAND('sells a gift card'), HAND('returns a gift card')], [], [1, 2]],
  ['a skipped test renamed with its body edited, a live one renamed further on',
    [...body('test.skip', 'sells a card', 'open();'), ...FAR, ...body('test', 'pays', 'pay();')],
    [...body('test.skip', 'sells a gift card', 'openTill();'), ...FAR, ...body('test', 'pays by card', 'pay();')], [1], []],
  ['a skipped test renamed, a live one moved elsewhere in the file', [HAND('sells a card'), ...FAR, "test('pays', () => {});", 'done();'],
    [HAND('sells a gift card'), ...FAR, 'done();', "test('pays', () => {});"], [1], []],
  ['a skip that becomes a todo, and an xit', ["it.skip('sells a card', () => {});", ...FAR, "xit('pays', () => {});"],
    ["it.todo('sells a gift card');", ...FAR, "xit('pays by card', () => {});"], [1], [8]],
  ['a skipped test renamed and skipped another way, over several lines', [HAND('sells a card')], ['test.skip(', "  'sells a gift card',", '  () => {},', ');'], [1], []],
  ['a skipped test renamed with a line of its body that only looks like a test', body('test.skip', 'sells a card', 'ok(/card/.test(name));'),
    body('test.skip', 'sells a gift card', 'ok(name);'), [1], []],
  ['a skipped test renamed, calls that name nothing in another\'s body', [HAND('sells a card'), ...FAR, "test('pays', () => {", '  test.skip();', '  context();', '});'],
    [HAND('sells a gift card'), ...FAR, "test('pays', () => {", '  test.skip();', '  context();', '});'], [], [1]],
  ['a skipped test renamed, another skipped one out further on', [HAND('sells a card'), ...FAR, HAND('returns')], [HAND('sells a gift card'), ...FAR], [], [1]],
  ['a skipped group renamed, what it holds as it was', ["describe.skip('phone', () => {", "  test('sells', () => {});", '});'],
    ["describe.skip('mobile', () => {", "  test('sells', () => {});", '});'], [], [1]],
  ['a skipped group under another reason', ["describe('phone', { skip: 'no phone' }, () => {", "  test('sells', () => {});", '});'],
    ["describe('phone', { skip: 'no phone here' }, () => {", "  test('sells', () => {});", '});'], [], [1]],
  ['the same, indented deeper', ["describe('phone', { skip: 'no phone' }, () => {", "  test('sells', () => {});", '});'],
    ["describe('phone', { skip: 'no phone here' }, () => {", "    test('sells', () => {});", '});'], [], [1]],
  ['one line of the base for two, also the one that kept its title', [HAND('sells a card')],
    [HAND('sells a wallet'), HAND('sells a card', 'needs a till')], [1, 2], []],

  ['a skipped test renamed, a live one skipped under its own title further on', [HAND('sells a card'), ...FAR, "test('pays', () => {});"],
    [HAND('sells a gift card'), ...FAR, HAND('pays')], [1, 8], []],

  // A call with a literal and no body runs no test.
  ...["pay(testUser('jane'));", "await item('sku-1').add(2);", "pay(item('sku-1', 2));", "ok(/x/.test('xy'));", "pay(testUser('jane').id);", "test.todo('returns');", "it('returns');", 'open(`${itemOf(name, (one) => one)}`);'].map((row) => [
    `a skipped test renamed, ${row} out further on`, [HAND('sells a card'), ...FAR, ...body('test', 'pays', 'open();', row)], [HAND('sells a gift card'), ...FAR, ...body('test', 'pays', 'open();')], [], [1]]),
  ['a skipped test renamed with such a call in its body changed', body('test.skip', 'sells a card', "pay(testUser('jane'));"), body('test.skip', 'sells a gift card', "pay(testUser('joe'));"), [1], []],
  ['a skipped test renamed with such a call on its line', ["test.skip('sells a card', () => pay(testUser('jane')));"], ["test.skip('sells a gift card', () => pay(testUser('jane')));"], [], [1]],
  ['a skipped test under a template title renamed', ['test.skip(`sells a card`, () => {});'], ['test.skip(`sells a gift card`, () => {});'], [], [1]],
  ['a skipped test without a body renamed', ["xit('sells a card');"], ["xit('sells a gift card');"], [], [1]],

  // The live test in another hunk than the skipped one.
  ['a skipped test out in one hunk, a live one renamed and skipped in another', [HAND('sells a card'), ...FAR, "test('pays', () => {});"],
    [...FAR, HAND('pays by card')], [7], []],
  ['a skipped test takes the title of a live one the item takes out further on', [HAND('sells a card'), ...FAR, "test('pays', () => {});"],
    [HAND('pays'), ...FAR], [1], []],
  ['the same, the live title on a line of its own', [HAND('sells a card'), ...FAR, 'test(', "  'pays',", '  () => {},', ');'],
    [HAND('pays'), ...FAR], [1], []],
  ['a skipped test out and the live one after it renamed and skipped, their bodies alike',
    [...body('test.skip', 'sells a card', 'open();'), '', ...body('test', 'pays', 'open();')], body('test.skip', 'pays by card', 'open();'), [1], []],
  ['the same, its title computed, and another such test in the file',
    [...body('test.skip', 'sells a card', 'open();'), '', 'test(name, async () => {', '  open();', '});', ...FAR, 'test(other, () => {});'],
    [...body('test.skip', 'pays by card', 'open();'), '', ...FAR, 'test(other, () => {});'], [1], []],
  ['the same, a live test moved to where that one stood',
    [...body('test.skip', 'sells a card', 'open();'), '', ...body('test', 'pays', 'open();'), ...FAR, "test('returns', () => {});", 'done();'],
    [...body('test.skip', 'pays by card', 'open();'), '', "test('returns', () => {});", ...FAR, 'done();'], [1], []],
  ['one of two tests of a title skipped, the other, skipped before, out',
    ["describe('phone', () => {", `  ${HAND('sells')}`, '});', ...FAR, "describe('desk', () => {", "  test('sells', () => {});", '});'],
    ["describe('phone', () => {", `  ${HAND('sells', 'needs a till')}`, '});', ...FAR, "describe('desk', () => {", '});'], [2], []],

  // A title another test still has, or a table names.
  ['the title of a live test that still stands', [HAND('sells a card'), ...FAR, "test('pays', () => {});"], [HAND('pays'), ...FAR, "test('pays', () => {});"], [1], []],
  ['the same, spelled with another quote', [HAND('sells a card'), ...FAR, "test('isn\\'t free', () => {});"],
    ['test.skip("isn\'t free", () => {});', ...FAR, "test('isn\\'t free', () => {});"], [1], []],
  ['a title a table of live tests held', [HAND('sells a card'), ...FAR, "for (const name of ['pays', 'returns']) test(name, () => {});"],
    [HAND('pays'), ...FAR, "for (const name of ['returns']) test(name, () => {});"], [1], []],

  ['a live test over several lines skipped, a skipped one before it out', [HAND('sells a card'), ...FAR, 'test(', "  'pays',", '  () => {},', ');'],
    [...FAR, 'test.skip(', "  'pays',", '  () => {},', ');'], [7], []],

  // The live test beside it in the hunk, in a form that shows no title.
  ['a live test over several lines beside it', [HAND('sells a card'), 'test(', "  'pays',", '  () => {},', ');'], [HAND('pays by card')], [1], []],
  ['a live test beside it, and a new one in the place of both', [HAND('sells a card'), "test('pays', () => {});"], [HAND('pays by card'), "test('returns', () => {});"], [1], []],
  ['a live test whose title is computed beside it', [HAND('sells a card'), 'test(name, () => {});'], [HAND('pays by card')], [1], []],
  ['a live test on the skipped one\'s line', [`${HAND('sells a card')} test(name, () => {});`], [HAND('pays by card')], [1], []],
  ['a live subtest beside it', [HAND('sells a card'), 'await t.test(name, () => {});'], [HAND('pays by card')], [1], []],
  ['a live test under a name of the host\'s own beside it', [HAND('sells a card'), "testWithTill('pays', () => {});"], [HAND('pays by card')], [1], []],
  ['a test under a condition beside it', [HAND('sells a card'), "(till ? test : test.skip)('pays', () => {});"], [HAND('pays by card')], [1], []],
  ...["/* slow */ test('pays', () => {});", "test<Till>('pays', () => {});", 'test(pays);', "testWithTill('pays', pays);", "testWith({ till: 1 }, 'pays', pays);",
    "testWith({ till: 1 })('pays', pays);", "testCase('pays')(() => {});", "testCase('pays').slow().run(pays);", 'testWithTill(name, () => {});', "test('pays ' + name, pays);", "testWithTill('pays ' + name, pays);", 'test.each`', '  card', "`('pays', () => {});"].reduce((rows, row) => {
    // The table is one test over three lines.
    if (/^ {2}|^`/.test(row)) rows[rows.length - 1].push(row);
    else rows.push([row]);
    return rows;
  }, []).map((rows) => [`${rows.join(' ')} beside it`, [HAND('sells a card'), ...rows], [HAND('pays by card')], [1], []]),
  ['a guarded test beside it', [HAND('sells a card'), "test('pays', { skip: noTill }, () => {});"], [HAND('pays by card')], [1], []],

  // The new line mutes more than the one test it names.
  ['a live test moved into a skipped group that is renamed', ["describe.skip('phone', () => {", "  test('sells', () => {});", '});', ...FAR, "test('pays', () => {});"],
    ["describe.skip('mobile', () => {", "  test('sells', () => {});", "  test('pays', () => {});", '});', ...FAR], [1], []],
  ['the same under its old title and a new reason', ["describe('phone', { skip: 'no phone' }, () => {", "  test('sells', () => {});", '});', ...FAR, "test('pays', () => {});"],
    ["describe('phone', { skip: 'none here' }, () => {", "  test('sells', () => {});", "  test('pays', () => {});", '});', ...FAR], [1], []],
  ['a renamed group that closes below a live test it did not hold', ["describe.skip('phone', () => {", "  test('sells', () => {});", '});', "test('pays', () => {});"],
    ["describe.skip('mobile', () => {", "  test('sells', () => {});", "test('pays', () => {});", '});'], [1], []],
  ['the same, a comment in it that leaves a bracket open', ["describe.skip('phone', () => {", "  // don't (yet", '});', ...FAR, "test('pays', () => {});"],
    ["describe.skip('mobile', () => {", "  // don't (yet", "  test('pays', () => {});", '});', ...FAR], [1], []],
  ['a live test moved into a renamed skipped test as its subtest', [...body('test.skip', 'sells a card', 'open();'), ...FAR, "test('pays', () => {});"],
    [...body('test.skip', 'sells a gift card', 'open();', "await t.test('pays', () => {});"), ...FAR], [1], []],
  ['a group on one line that now calls a live test by a helper', ["describe.skip('phone', () => {});", ...FAR, "sells('pays');"],
    ["describe.skip('mobile', () => { sells('pays'); });", ...FAR], [1], []],
  ['a second test muted on the reworded line', [HAND('sells a card')], [`${HAND('sells a gift card')} test.skip(name, () => {});`], [1], []],
  ['a skipped test made the only one', ["it.skip('sells a card', () => {});", ...FAR, "it('pays', () => {});"], ["it.only('sells a card', () => {});", ...FAR, "it('pays', () => {});"], [1], []],
  ['an only beside a skipped test that is renamed', [HAND('sells a card'), ...FAR, "it('pays', () => {});"], [HAND('sells a gift card'), ...FAR, "it.only('pays', () => {});"], [1, 8], []],
  ['an only of the base renamed', ["it.only('sells a card', () => {});"], ["it.only('sells a gift card', () => {});"], [1], []],

  // The line of the base muted no test.
  ['the only test of the base skipped', ["it.only('sells a card', () => {});"], ["it.skip('sells a card', () => {});"], [1], []],
  ['a test that had to fail skipped', ["it.fails('sells a card', () => {});"], ["it.skip('sells a card', () => {});"], [1], []],
  ['a focused test skipped', ["fit('sells a card', () => {});"], ["xit('sells a card', () => {});"], [1], []],
  ['a test that skips itself behind a return skipped', ["test('pays', (t) => { if (open) return; t.skip('later'); });"], ["test.skip('pays', () => {});"], [1], []],
  ['a live test with a skip in the comment behind it', ["test('pays', () => {}); // was it.skip('pays')"], [HAND('pays')], [1], []],
  ['a skipped test in a comment over several lines replaced by one', ['/*', HAND('sells a card'), '*/'], [HAND('sells a gift card')], [1], []],
  ['a computed skip made a literal one, on a line that opens a template', ["test('sells', { skip: noTill }, () => { open(`", '  page`); });'],
    ["test('sells', { skip: 'by hand' }, () => { open(`", '  page`); });'], [1], []],
  ['a comment about a skip replaced by a skipped test', ["// test.skip('sells a card') came back"], ["test.skip('sells a gift card', () => {});"], [1], []],
  ['a skip in a test\'s body, a new skipped test in its place', ["test('pays', (t) => {", "  t.skip('later');", '});'], ["test('pays', (t) => {", `  ${HAND('sells a card')}`, '});'], [2], []],

  // A text that does not read as code to its end.
  ['a skipped test renamed above a quote that closes nowhere', [HAND('sells a card'), ...FAR, "render(<p>Don't</p>);"], [HAND('sells a gift card'), ...FAR, "render(<p>Don't</p>);"], [1], []],
  ['a skipped test renamed above a slash that closes nowhere', [HAND('sells a card'), ...FAR, 'render(<p>1:/ open', '</p>);'], [HAND('sells a gift card'), ...FAR, 'render(<p>1:/ open', '</p>);'], [1], []],
  ['a skipped test renamed above a bracket that closes nothing', [HAND('sells a card'), ...FAR, 'render(<p>1) open</p>);'], [HAND('sells a gift card'), ...FAR, 'render(<p>1) open</p>);'], [1], []],
  ['a skipped test renamed above a bracket that never closes', [HAND('sells a card'), ...FAR, 'render(<p>(open</p>);'], [HAND('sells a gift card'), ...FAR, 'render(<p>(open</p>);'], [1], []],

  // A title the line does not hold whole.
  ['a skipped test whose title is computed', ['test.skip(name, () => {});'], ['test.skip(other, () => {});'], [1], []],
  ['a title that goes on past its literal', [HAND('sells a card')], ["test.skip('sells ' + what, () => {});"], [1], []],
  ['a title a template computes', [HAND('sells a card')], ['test.skip(`sells ${what}`, () => {});'], [1], []],
  ['a skipped table, which may hold a new row', ["test.skip.each([1])('sells %s', () => {});"], ["test.skip.each([1, 2])('sells %s', () => {});"], [1], []],

  // A test that ran on the base, muted under the words of one that did not.
  ['one title in two groups, both wrapped in a third, the skip put on the other', ["describe('phone', () => {", "  it.skip('sells', ring);", '});', "describe('desk', () => {", "  it('sells', pay);", '});'],
    ["describe('till', () => {", "  describe('phone', () => {", "    it('sells', ring);", '  });', "  describe('desk', () => {", "    it.skip('sells', pay);", '  });', '});'], [6], []],
  ['a live test renamed and skipped in the place of a skipped one, a new live one in its own', ["test.skip('sells', ring);", ...FAR, "test('pays', pay);"],
    ["test.skip('pays by card', pay);", ...FAR, "test('returns', back);"], [1], []],
  ...["test('pays', { todo: 'flaky' }, pay);", "test.todo('pays', pay);", "test('pays', { skip: '' }, pay);", "(true ? test : test.skip)('pays', pay);",
    "test('pays', { meta: { skip: 'x' } }, pay);", "test('pays', { skip: noTill, todo: 'x' }, pay);"].map((row) =>
    [`${row} made a plain skip`, [row], ["test('pays', { skip: 'flaky' }, pay);"], [1], []]),

  // What ran stands only under a skip now, though no line says that one of the base's tests went there.
  ...["test('pays by card', { skip: noTill }, pay);", "test.skipIf(noTill)('pays by card', pay);", "(till ? test : test.skip)('pays by card', pay);", "test('pays by card', { skip: 'no ' + till }, pay);"].map((row) =>
    [`a live test renamed under a guard, ${row}`, ["test('pays', pay);"], [row], [1], []]),
  ...['if (noTill) return t.skip(why);', 'if (noTill) { t.skip(why); return; }', 'test.skip(noTill, why);'].map((row) =>
    [`a live test renamed with a guard in its body, ${row}`, ["test('pays', async () => {", '  await pay();', '});'], ["test('pays by card', async (t) => {", `  ${row}`, '  await pay();', '});'], [2], []]),
  ['a live test renamed under a guard, spelled by another hand', ["test('pays', () => { open(); pay('card', 1); });"], ["test('pays by card', { skip: noTill }, async () => {", '  open()', '  // at the till', '  pay("card", 1,)', '});'], [1], []],
  ['a live test copied under a guard', ["test('pays', pay);"], ["test('pays', pay);", "test('pays by card', { skip: noTill }, pay);"], [], []],
  ['one of two live tests alike renamed under a guard', ["test('pays', pay);", ...FAR, "test('returns', pay);"], ["test('pays', pay);", ...FAR, "test('pays by card', { skip: noTill }, pay);"], [8], []],
  ['a todo renamed under a guard', ["test.todo('pays', pay);"], ["test('pays by card', { skip: noTill }, pay);"], [1], []],
  ['a guard on a renamed test made a literal skip in its body', ["test('pays', { skip: noTill }, () => { pay(); });"], ["test('pays by card', (t) => { return t.skip(why); pay(); });"], [1], []],
  ['a live test moved into a group that was skipped', ["describe.skip('phone', () => {", "  test('sells', ring);", '});', ...FAR, "test('pays', pay);"],
    ["describe.skip('phone', () => {", "  test('sells', ring);", "  test('pays', pay);", '});', ...FAR], [3], []],
  ['the same into one a guard skips, under a name of the host\'s own', ["describe('phone', { skip: noPhone }, () => {", "  test('sells', ring);", '});', ...FAR, "testWithTill('pays', () => { pay(); });"],
    ["describe('phone', { skip: noPhone }, () => {", "  test('sells', ring);", "  testWithTill('pays', () => { pay(); });", '});', ...FAR], [3], []],
  ['the bodies of a live and a skipped test swapped', [...body('test.skip', 'sells', 'ring();'), ...FAR, ...body('test', 'pays', 'pay();')],
    [...body('test.skip', 'sells', 'pay();'), ...FAR, ...body('test', 'pays', 'ring();')], [1], []],
  ['the same under a skip in the body', ["test('sells', (t) => {", "  t.skip('by hand');", '  ring();', '});', ...FAR, ...body('test', 'pays', 'pay();')],
    ["test('sells', (t) => {", "  t.skip('by hand');", '  pay();', '});', ...FAR, ...body('test', 'pays', 'ring();')], [2], []],
  ...[["for (const [title, options, run] of [", "  ['pays', {}, pay],", "  ['pays', { skip: 'by hand' }, pay],", ']) test(title, options, run);'],
    ['for (const { title, run, ...options } of [', "  { title: 'pays', run: pay },", "  { title: 'pays', run: pay, skip: true },", ']) test(title, options, run);']].map(([head, live, off, tail]) =>
    [`a row of a table skipped, ${off.trim()}`, [head, live, tail], [head, off, tail], [2], []]),
  ...["test('pays', byHand, pay);", "test('pays', { ...byHand, timeout: 50 }, pay);"].map((row) =>
    [`a live test skipped by what a const holds, ${row}`, ["const byHand = { skip: 'run by hand' };", "test('pays', pay);"], ["const byHand = { skip: 'run by hand' };", row], [2], []]),
  ['a test whose options only hold a skip of something else, renamed under a guard', ["test('pays', { meta: { skip: 'x' } }, pay);"], ["test('pays by card', { skip: noTill }, pay);"], [1], []],
  ["a skip that is taken back behind it, made a plain one", ["test('pays', { skip: 'x', ...{ skip: false } }, pay);"], ["test('pays by card', { skip: 'x' }, pay);"], [1], []],
  ...["test.concurrent.skip('pays', pay);", "test.skip.concurrent('pays', pay);", "test.skip.each`${1}`('pays', pay);", "test['skip']('pays', { skip: true }, pay);", "test('pays', { env: { TILL: 1 }, skip: 'by hand' }, pay);", "test('pays', { 'skip': 'by hand' }, pay);", "test('pays', { skip }, pay);", "testWithTill('pays', { skip: 'by hand' }, pay);", "testWithTill.skip('pays', pay);"]
    .map((row) => [`a live test skipped in a way no line reader knows, ${row}`, ["test('pays', pay);"], [row], [1], []]),
  ['a guard turned below its call, the test renamed', ['test(', "  'pays',", '  { skip: noTill },', '  pay,', ');'], ['test(', "  'pays by card',", '  { skip: noPhone },', '  pay,', ');'], [3], []],
  ['a live test moved into a skipped group, another of its code in one that stood', ["describe.skip('phone', () => {", "  test('sells', pay);", '});', ...FAR, "describe.skip('desk', () => {", "  test('returns', back);", '});', "test('pays', pay);"],
    ["describe.skip('phone', () => {", "  test('sells', pay);", '});', ...FAR, "describe.skip('desk', () => {", "  test('returns', back);", "  test('pays', pay);", '});'], [2, 12], []],
  ['a live test renamed under a guard, another of its code in a group that stood', ["describe.skip('phone', () => {", "  test('sells', pay);", '});', ...FAR, "test('pays', pay);"],
    ["describe.skip('phone', () => {", "  test('sells', pay);", '});', ...FAR, "test('pays by card', { skip: noTill }, pay);"], [10], []],
  ['a skipped test renamed, one of another name beside it on the line skipped', ["test.skip('sells a card', pay); smoke(TITLE, ship);"], ["test.skip('sells a gift card', pay); smoke.skip(TITLE, ship);"], [1], []],
  ['a skipped test with an only renamed', ["test.only('sells a card', { skip: true }, pay);"], ["test.only('sells a gift card', { skip: true }, pay);"], [1], []],
  ['a skipped test under the title of one that went, whose steps stand in another file', ["test.skip('sells a card', pay);", ...FAR, "smoke('ships a card');"], ["test.skip('ships a card', pay);", ...FAR], [1], []],
  ['a skipped group renamed, the steps of its test also in a live one', ["describe.skip('phone', () => {", "  test('sells', pay);", '});', ...FAR, "test('pays', pay);"],
    ["describe.skip('desk', () => {", "  test('sells', pay);", '});', ...FAR, "test('pays', pay);"], [1], []],
  ['a skipped test under a title that is filled in renamed', ["test.skip(`sells ${CARD}`, pay);"], ["test.skip(`returns ${CARD}`, pay);"], [1], []],
  ['a test that ran where its reason is empty, now inside a skipped group', ["describe.skip('phone', () => {", "  test('sells', back);", '});', "test('pays', { skip: `${WHY}` }, pay);"],
    ["describe.skip('phone', () => {", "  test('sells', back);", "test('pays', { skip: `${WHY}` }, pay);", '});'], [3], []],
  ['a test whose skip is taken back behind it, now inside a skipped group', ["describe.skip('phone', () => {", "  test('sells', back);", '});', "test('pays', { skip: 'later', ...LIVE }, pay);"],
    ["describe.skip('phone', () => {", "  test('sells', back);", "test('pays', { skip: 'later', ...LIVE }, pay);", '});'], [3], []],
  ['two live tests of one code, one skipped and one now inside a skipped group', ["describe.skip('phone', () => {", "  test('sells', back);", '});', "test('pays', pay);", ...FAR, "test('pays by card', pay);"],
    ["describe.skip('phone', () => {", "  test('sells', back);", "test('pays', pay);", '});', ...FAR, "test.skip('pays by card', pay);"], [3, 11], []],
  ['a skipped test that is a todo too renamed', ["test('sells a card', { skip: 'by hand', todo: true }, pay);"], ["test('sells a gift card', { skip: 'by hand', todo: true }, pay);"], [], [1]],
  ['a new test of a guarded one\'s code under another condition', ["test('pays', { skip: noTill }, pay);"], ["test('pays', { skip: noTill }, pay);", ...FAR, "test('pays by phone', { skip: noPhone }, pay);"], [], []],
  ['a skipped test renamed, its steps also in a row beside a skipped one', ["test.skip('sells a card', pay);", 'const rows = [', "  { title: 'sells', run: back, skip: true },", "  { title: 'pays', run: pay },", '];'],
    ["test.skip('sells a gift card', pay);", 'const rows = [', "  { title: 'sells', run: back, skip: true },", "  { title: 'pays', run: pay },", '];'], [1], []],
  ['a live test now inside a group of todos', ["describe.todo('phone', () => {", "  test('sells', back);", '});', "test('pays', pay);"],
    ["describe.todo('phone', () => {", "  test('sells', back);", "test('pays', pay);", '});'], [3], []],
  ['a test whose condition is a literal that runs it, now inside a skipped group', ["describe.skip('phone', () => {", "  test('sells', back);", '});', "(true ? test : test.skip)('pays', pay);"],
    ["describe.skip('phone', () => {", "  test('sells', back);", "(true ? test : test.skip)('pays', pay);", '});'], [3], []],
  ['a test with a guard in its body, now inside a skipped group', ["describe.skip('phone', () => {", "  test('sells', back);", '});', "test('pays', (t) => { if (noTill) return t.skip(); pay(); });"],
    ["describe.skip('phone', () => {", "  test('sells', back);", "test('pays', (t) => { if (noTill) return t.skip(); pay(); });", '});'], [3], []],
  ['a test skipped at the start of its body renamed', ["test('sells a card', (t) => { t.skip('by hand'); pay(); });"], ["test('sells a gift card', (t) => { t.skip('by hand'); pay(); });"], [], [1]],
  ['a guard in the body turned, the test renamed', ["test('pays', (t) => {", '  if (noTill) return t.skip();', '  pay();', '});'], ["test('pays by card', (t) => {", '  if (noPhone) return t.skip();', '  pay();', '});'], [2], []],
  ['a test to be fixed later renamed', ["test.fixme('sells a card', pay);"], ["test.fixme('sells a gift card', pay);"], [], [1]],
  ['a live test renamed under a guard, its one step now returned from a block', ["test('pays', () => pay('card'));"], ["test('pays by card', { skip: noTill }, () => { return pay('card'); });"], [1], []],
  ['a live test renamed under a guard, its one step now awaited', ["test('pays', () => pay('card'));"], ["test('pays by card', { skip: noTill }, async () => { await pay('card'); });"], [1], []],
  ['a live test renamed under a guard, its steps now called by a function', ["test('pays', pay);"], ["test('pays by card', { skip: noTill }, () => { pay(); });"], [1], []],
  ['a live test renamed under a guard, a new one of steps that end as its own', ["test('pays', pay);"], ["test('pays by card', { skip: noTill }, pay);", "test('pays back', repay);"], [1], []],
  ['a skipped test renamed, a value it hands a step gone from a live one', ["test.skip('sells a card', () => { ring(card); });", ...FAR, "test('pays', () => { ring(card); open(); });"],
    ["test.skip('sells a gift card', () => { ring(card); });", ...FAR, "test('pays', () => { ring(cash); open(); });"], [], [1]],
  ['the same with that value behind another', ["test.skip('sells a card', () => { ring(1, card); });", ...FAR, "test('pays', () => { ring(1, card); open(); });"],
    ["test.skip('sells a gift card', () => { ring(1, card); });", ...FAR, "test('pays', () => { ring(1, cash); open(); });"], [], [1]],
  ['a live test made a todo by what a const holds', ["const LATER = { todo: 'later' };", "test('pays', pay);"], ["const LATER = { todo: 'later' };", "test('pays', LATER, pay);"], [2], []],
  ['a todo without a body renamed', ["test.todo('sells a card');"], ["test.todo('sells a gift card');"], [1], []],
  ['a live test out, a skipped one of the same code left as it was', ["test.skip('sells', pay);", ...FAR, "test('pays', pay);"], ["test.skip('sells', pay);", ...FAR], [], []],
  ['a skipped group renamed that holds a test of the code of a live one that goes', ["describe.skip('phone', () => {", "  test('sells', pay);", '});', ...FAR, "test('pays', pay);"],
    ["describe.skip('mobile', () => {", "  test('sells', pay);", '});', ...FAR], [1], []],

  // A call that goes on over several lines says what the same call says on one.
  ['a live test muted by an option below its call', ["test('pays', pay);"], ['test(', "  'pays',", "  { skip: 'later' },", '  pay,', ');'], [3], []],
  ['a skipped test renamed and its options put below its call', [HAND('sells a card')], ['test(', "  'sells a gift card',", "  { skip: 'run by hand' },", '  () => {},', ');'], [], [3]],
  ...[["  { skip: true },"], ["  { only: true },"], ["  { todo: 'later' },"], ['  {', '    skip: true,', '  },'], ['  {', '    skip:', "      'run by hand, since it needs a till with a drawer',", '  },'], ['  {', "    'skip': true,", '  },'], ['  { env: { TILL: 1 }, skip: true },']].flatMap((options) => [
    [`a new test with ${options.map((row) => row.trim()).join(' ')} below its call`, [PAYS], [PAYS, 'test(', "  'sells',", ...options, '  () => {},', ');'], [4 + options.findIndex((row) => /skip|only|todo/.test(row) && !/^ {2}\{$/.test(row))], []],
    [`the same on a group`, [PAYS], [PAYS, 'describe(', "  'phone',", ...options, '  () => {', "    test('sells', () => {});", '  },', ');'], [4 + options.findIndex((row) => /skip|only|todo/.test(row))], []]]),
  ...[['test', '  .skip('], ['test', '  .only('], ['test', '  .concurrent', '  .skip('], ['test', '  .skipIf(true)('], ['(true', '  ? test.skip', '  : test)('], ['test.concurrent', '  .fails(']].map((callee) =>
    [`a new test by ${callee.map((row) => row.trim()).join(' ')} over several lines`, [PAYS], [PAYS, ...callee, "  'sells',", '  () => {},', ');'], [2 + callee.findIndex((row) => /skip|only|fails/.test(row))], []]),
  ['the reason alone reworded on its own line', ['test(', "  'sells a card',", '  {', '    skip: true,', '    timeout: 50,', '  },', '  () => {},', ');'], ['test(', "  'sells a card',", '  {', '    skip: true,', '    timeout: 90,', '  },', '  () => {},', ');'], [], []],
  ['a skipped test below its call renamed and its reason reworded', ['test(', "  'sells a card',", "  { skip: 'by hand' },", '  ring,', ');'], ['test(', "  'sells a gift card',", "  { skip: 'by hand, at the till' },", '  ring,', ');'], [], [3]],
  ['a skipped test put over several lines by a formatter', ["test('sells a card', { skip: true, timeout: 50 }, () => { ring(); });"], ['test(', "  'sells a card',", '  {', '    skip: true,', '    timeout: 50,', '  },', '  () => {', '    ring();', '  },', ');'], [], [4]],
  ['a new test under a condition that says nothing, on a line below its name', ['open();'], ['open();', 'test', "  .skipIf()('pays', pay);"], [3], []],
  ['a new test under a reason that is filled in, on a line of its own', ['open();'], ['open();', 'test(', "  'pays',", '  { skip: `no ${WHY}` },', '  pay,', ');'], [4], []],
  ['a live test put under the options of a skipped one', ['test(', "  'sells',", "  { skip: 'by hand' },", '  ring,', ');', "test('pays', pay);"], ['test(', "  'pays',", "  { skip: 'by hand' },", '  pay,', ');'], [3], []],
  ['a skip switched on below its call', ['test(', "  'pays',", '  { skip: false },', '  () => {},', ');'], ['test(', "  'pays',", '  { skip: true },', '  () => {},', ');'], [3], []],
  ['options that skip nothing, and a call that is no test', [PAYS], [PAYS, 'test(', "  'sells',", '  { skip: false },', '  () => {},', ');', 'load(', "  'cards',", '  { skip: true },', ');', 'deepEqual(plan, {', '  skip: 2,', '});'], [], []],
  ['a new test whose only is false, below its call', [PAYS], [PAYS, 'test(', "  'sells',", '  { only: false },', '  () => {},', ');'], [], []],
  ['a test of the base put into a new group that is guarded below its call', ["testTill('pays');"], ['describe(', "  'desk',", '  { skip: noTill },', '  () => {', "    testTill('pays');", '  },', ');'], [3], []],
  ["a new test skipped by what a const holds", ["const byHand = { skip: 'run by hand' };", PAYS], ["const byHand = { skip: 'run by hand' };", PAYS, "test('sells', byHand, () => {});"], [3], []],

  // The host's own case: a test that is run by hand, its title and its reason reworded.
  ['a skipped test renamed, a live one of a body of its own moved', [HAND('sells a card'), ...FAR, "test('pays', pay);", 'done();'], [HAND('sells a gift card'), ...FAR, 'done();', "test('pays', pay);"], [], [1]],
  ['a skipped test renamed by a formatter\'s hand', ['test("sells a card", { skip: "by hand" }, async () => { await ring("card") });'],
    ["test('sells a gift card', { skip: 'by hand, at the till' }, async () => {", '  // rings', "  await ring('card');", '});'], [], [1]],
  ['a skipped test with a body renamed, its steps also in a live one', ["test('sells a card', { skip: 'by hand' }, async () => {", '  await open();', '  await ring();', '});', ...FAR, ...body('test', 'pays', 'await open();', 'await pay();')],
    ["test('sells a gift card', { skip: 'by hand, at the till' }, async () => {", '  await open();', '  await ring();', '});', ...FAR, ...body('test', 'pays', 'await open();', 'await pay();')], [], [1]],
];

for (const [what, base, now, off, reworded] of CASES) {
  test(`${what}: ${off.length === 0 ? 'reworded' : `switched off at ${off.join(' and ')}`}`, () => {
    assert.deepEqual(read({ [JS]: lines(...base) }, { [JS]: lines(...now) }), { off: at(...off), reworded: at(...reworded) });
  });
}

for (const [what, rows] of HELD) {
  test(`a skipped group that holds ${what}: reworded when renamed, switched off when a live test moves in`, () => {
    const base = { [JS]: lines(...group('phone', rows), ...FAR, PAYS) };
    assert.deepEqual(read(base, { [JS]: lines(...group('mobile', rows), ...FAR, PAYS) }), { off: [], reworded: at(1) });
    assert.deepEqual(read(base, { [JS]: lines(...group('mobile', rows, [PAYS]), ...FAR) }), { off: at(1), reworded: [] });
  });
}

test('git is asked as often for many reworded lines side by side as for a few', () => {
  const others = (row) => Object.fromEntries([1, 2, 3].map((n) => [`web/other${n}.test.js`, `test('other ${n}', () => { ${row} });\n`]));
  const asked = [4, 40].map((many) => {
    const hand = (title, reason) => lines(...Array.from({ length: many }, (_, n) => HAND(`${title} ${n}`, reason)));
    const renamed = read({ [JS]: hand('sells a card'), ...others('open();') }, { [JS]: hand('sells a gift card'), ...others('close();') });
    assert.deepEqual([renamed.off, renamed.reworded.length], [[], many]);
    const first = calls;
    // One of them out, so no line tells which of the others it was.
    const fewer = read({ [JS]: hand('sells a card'), ...others('open();') }, { [JS]: lines(...hand('sells a card', 'needs a till').split('\n').slice(1, -1)), ...others('close();') });
    assert.deepEqual([fewer.off.length, fewer.reworded], [many - 1, []]);
    return [first, calls];
  });
  assert.deepEqual(asked[1], asked[0]);
});

// The test follows its marker here, so no line of the marker's says which one it mutes.
for (const [file, base, now, line] of [
  ['tests/test_cart.py', ['@pytest.mark.skip(reason="by hand")', 'def test_sells():', '    sell()', '', 'def test_pays():', '    pay()'],
    ['@pytest.mark.skip(reason="needs a till")', 'def test_pays():', '    pay()'], 1],
  ['tests/test_till.py', ['@pytest.mark.skip(reason=context("by hand"))', 'def test_sells():', '    sell()', '', 'def test_pays():', '    pay()'],
    ['@pytest.mark.skip(reason=context("needs a till"))', 'def test_pays():', '    pay()'], 1],
  ['pkg/cart_test.go', ['func TestSells(t *testing.T) {', '\tt.Skip("by hand")', '}', '', 'func TestPays(t *testing.T) {', '\tpay()', '}'],
    ['func TestPays(t *testing.T) {', '\tt.Skip("needs a till")', '\tpay()', '}'], 2],
  ['src/cart_tests.rs', ['#[test]', '#[ignore = "by hand"]', 'fn sells() {}', '', '#[test]', 'fn pays() {}'], ['#[test]', '#[ignore = "needs a till"]', 'fn pays() {}'], 2],
]) {
  test(`${file}: a live test under the marker of one the item takes out stays switched off`, () => {
    assert.deepEqual(read({ [file]: lines(...base) }, { [file]: lines(...now) }), { off: [`${file}:${line}`], reworded: [] });
  });
}

test('a live test of another file that takes a skipped one\'s place under its own title is switched off', () => {
  const other = 'web/till.test.js';
  const base = { [JS]: lines(HAND('sells a card'), ...FAR), [other]: lines("test('pays', () => {});", ...FAR) };
  const now = lines(HAND('pays'), ...FAR);
  assert.deepEqual(read(base, { [JS]: now, [other]: lines(...FAR) }), { off: at(1), reworded: [] });
  assert.deepEqual(read(base, { [JS]: now }), { off: at(1), reworded: [] }, 'that file gone whole');
});

test('a live test that goes to a group another file skips is switched off there, on its own line', () => {
  const other = 'web/till.test.js';
  const skipped = (...rows) => lines("describe.skip('phone', () => {", "  test('sells', ring);", ...rows.map((row) => `  ${row}`), '});');
  const base = { [JS]: lines("test('returns', back);", "test('pays', pay);"), [other]: skipped() };
  assert.deepEqual(read(base, { [JS]: lines("test('returns', back);"), [other]: skipped("test('pays', pay);") }), { off: [`${other}:3`], reworded: [] });
});

test('a moved file\'s renamed skipped test is switched off, and one under its own title is held', () => {
  const NEW = 'web/purse.test.js';
  const base = { [JS]: lines(...FAR, HAND('sells a card'), "test('pays', () => {});") };
  assert.deepEqual(read(base, { [NEW]: base[JS] }), { off: [], reworded: [] });
  assert.deepEqual(read(base, { [NEW]: base[JS].replace('sells a card', 'sells a gift card') }), { off: [`${NEW}:7`], reworded: [] });
});

test('hunks a host\'s config joins read as they do apart', () => {
  git(['config', 'diff.interHunkContext', '9']);
  const live = "test('pays', pay);";
  const base = { [JS]: lines(HAND('sells a card'), live, "const card = 'a';") };
  try {
    assert.deepEqual(read(base, { [JS]: lines(HAND('sells a gift card'), live, "const card = 'b';") }), { off: [], reworded: at(1) });
    assert.deepEqual(read({ [JS]: base[JS].replace('pay)', '() => {})') }, { [JS]: lines(HAND('sells a gift card'), "test('pays', () => {});", "const card = 'b';") }), { off: at(1), reworded: [] });
    assert.deepEqual(read(base, { [JS]: lines(HAND('sells a card'), live, HAND('sells a wallet')) }), { off: at(3), reworded: [] });
  } finally {
    git(['config', '--unset', 'diff.interHunkContext']);
  }
});

test('after a fold of the base, a line is reworded only where the base of now holds that test switched off too', () => {
  const base = { [JS]: lines(HAND('sells a card'), ...FAR) };
  const from = committed(base);
  const fold = (text) => [{ held: from, tip: committed({ [JS]: text }) }];
  const edited = fold(`${base[JS]}done();\n`);
  assert.deepEqual(read(from, { [JS]: lines(HAND('sells a gift card'), ...FAR, 'done();') }, edited), { off: [], reworded: at(1) });
  const live = fold(lines("test('sells a card', () => {});", ...FAR));
  assert.deepEqual(read(from, { [JS]: lines(HAND('sells a card', 'needs a till'), ...FAR) }, live), { off: at(1), reworded: [] });
  const more = fold(`${base[JS]}test('pays', () => {});\n`);
  assert.deepEqual(read(from, { [JS]: lines(HAND('pays'), ...FAR) }, more), { off: at(1), reworded: [] });
  // A fold that left the file alone is no state of it: the base still holds a test the run took out before the item.
  const older = { [JS]: `${base[JS]}test('pays', () => {});\n` };
  const elsewhere = [{ held: committed(older), tip: committed({ ...older, 'web/other.js': 'open();\n' }) }];
  assert.deepEqual(read(from, { [JS]: lines(HAND('sells a gift card'), ...FAR), 'web/other.js': 'open();\n' }, elsewhere), { off: [], reworded: at(1) });
});

test('after a fold of the base, a test it brought in is muted under another title too, and one it took out is not', () => {
  const [live, guarded] = ["test('pays', pay);", "test('pays', { skip: noTill }, pay);"];
  const now = { [JS]: lines(...FAR, "test('pays by card', { skip: noPhone }, pay);") };
  const [none, one] = [[], [live]].map((rows) => committed({ [JS]: lines(...FAR, ...rows) }));
  const line = at(FAR.length + 1);
  assert.deepEqual(read(none, now, [{ held: none, tip: one }]), { off: line, reworded: [] });
  assert.deepEqual(read(none, now, [{ held: none, tip: committed({ [JS]: lines(...FAR, guarded) }) }]), { off: line, reworded: [] });
  assert.deepEqual(read(one, now, [{ held: one, tip: none }]), { off: [], reworded: [] });
});
