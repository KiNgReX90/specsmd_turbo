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

/** What the item reads as that finds `base` and leaves `now`, with the fold `ranges` since: the lines `off` and those `reworded`. */
function read(base, now, ranges = []) {
  const from = typeof base === 'string' ? base : committed(base);
  hold(now);
  const files = git(['diff', '--cached', '--name-only', '--no-renames', from]).split('\n').filter(Boolean);
  const { switched_off: off, guarded } = testsChanged(git, DIFF, from, files, ranges);
  const at = (entries) => entries.map(({ file, line }) => `${file}:${line}`);
  return { off: at(off), reworded: at(guarded.filter(({ was }) => was !== undefined)) };
}

const lines = (...rows) => `${rows.join('\n')}\n`;
const at = (...numbers) => numbers.map((line) => `${JS}:${line}`);
const HAND = (title, reason = 'run by hand') => `test('${title}', { skip: '${reason}' }, () => {});`;
const body = (call, title, ...rows) => [`${call}('${title}', async () => {`, ...rows.map((row) => `  ${row}`), '});'];
const FAR = Array.from({ length: 6 }, (_, n) => `const price${n} = ${n};`);

// [what, the file at the base, the file now, its lines switched off, its lines reworded]
const CASES = [
  // What is reworded, and no more than that.
  ['two skipped tests renamed side by side', [HAND('sells a card'), HAND('returns a card')], [HAND('sells a gift card'), HAND('returns a gift card')], [], [1, 2]],
  ['a skipped test renamed with its body edited, a live one renamed further on',
    [...body('test.skip', 'sells a card', 'open();'), ...FAR, ...body('test', 'pays', 'pay();')],
    [...body('test.skip', 'sells a gift card', 'openTill();'), ...FAR, ...body('test', 'pays by card', 'pay();')], [], [1]],
  ['a skipped test renamed, a live one moved elsewhere in the file', [HAND('sells a card'), ...FAR, "test('pays', () => {});", 'done();'],
    [HAND('sells a gift card'), ...FAR, 'done();', "test('pays', () => {});"], [], [1]],
  ['a skip that becomes a todo, and an xit', ["it.skip('sells a card', () => {});", ...FAR, "xit('pays', () => {});"],
    ["it.todo('sells a gift card');", ...FAR, "xit('pays by card', () => {});"], [], [1, 8]],
  ['a skipped test renamed and put over several lines', [HAND('sells a card')], ['test.skip(', "  'sells a gift card',", '  () => {},', ');'], [], [1]],
  ['a skipped test renamed with a line of its body that only looks like a test', body('test.skip', 'sells a card', 'ok(/card/.test(name));'),
    body('test.skip', 'sells a gift card', 'ok(name);'), [], [1]],
  ['a skipped test renamed, calls that name nothing in another\'s body', [HAND('sells a card'), ...FAR, "test('pays', () => {", '  test.skip();', '  context();', '});'],
    [HAND('sells a gift card'), ...FAR, "test('pays', () => {", '  test.skip();', '  context();', '});'], [], [1]],
  ['a skipped test renamed, another skipped one out further on', [HAND('sells a card'), ...FAR, HAND('returns')], [HAND('sells a gift card'), ...FAR], [], [1]],
  ['a skipped group renamed, what it holds as it was', ["describe.skip('phone', () => {", "  test('sells', () => {});", '});'],
    ["describe.skip('mobile', () => {", "  test('sells', () => {});", '});'], [], [1]],
  ['a skipped group under another reason', ["describe('phone', { skip: 'no phone' }, () => {", "  test('sells', () => {});", '});'],
    ["describe('phone', { skip: 'no phone here' }, () => {", "  test('sells', () => {});", '});'], [], [1]],
  ['the same, indented deeper', ["describe('phone', { skip: 'no phone' }, () => {", "  test('sells', () => {});", '});'],
    ["describe('phone', { skip: 'no phone here' }, () => {", "    test('sells', () => {});", '});'], [], [1]],
  ['one line of the base for two, the one that kept its title is the one reworded', [HAND('sells a card')],
    [HAND('sells a wallet'), HAND('sells a card', 'needs a till')], [1], [2]],

  ['a skipped test renamed, a live one skipped under its own title further on', [HAND('sells a card'), ...FAR, "test('pays', () => {});"],
    [HAND('sells a gift card'), ...FAR, HAND('pays')], [8], [1]],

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
  ['an only beside a skipped test that is renamed', [HAND('sells a card'), ...FAR, "it('pays', () => {});"], [HAND('sells a gift card'), ...FAR, "it.only('pays', () => {});"], [8], [1]],
  ['an only of the base renamed', ["it.only('sells a card', () => {});"], ["it.only('sells a gift card', () => {});"], [1], []],

  // The line of the base muted no test.
  ['the only test of the base skipped', ["it.only('sells a card', () => {});"], ["it.skip('sells a card', () => {});"], [1], []],
  ['a test that had to fail skipped', ["it.fails('sells a card', () => {});"], ["it.skip('sells a card', () => {});"], [1], []],
  ['a focused test skipped', ["fit('sells a card', () => {});"], ["xit('sells a card', () => {});"], [1], []],
  ['a test that skips itself behind a return skipped', ["test('pays', (t) => { if (open) return; t.skip('later'); });"], ["test.skip('pays', () => {});"], [1], []],
  ['a comment about a skip replaced by a skipped test', ["// test.skip('sells a card') came back"], ["test.skip('sells a gift card', () => {});"], [1], []],
  ['a skip in a test\'s body, a new skipped test in its place', ["test('pays', (t) => {", "  t.skip('later');", '});'], ["test('pays', (t) => {", `  ${HAND('sells a card')}`, '});'], [2], []],

  // A title the line does not hold whole.
  ['a skipped test whose title is computed', ['test.skip(name, () => {});'], ['test.skip(other, () => {});'], [1], []],
  ['a title that goes on past its literal', [HAND('sells a card')], ["test.skip('sells ' + what, () => {});"], [1], []],
  ['a title a template computes', [HAND('sells a card')], ['test.skip(`sells ${what}`, () => {});'], [1], []],
  ['a skipped table, which may hold a new row', ["test.skip.each([1])('sells %s', () => {});"], ["test.skip.each([1, 2])('sells %s', () => {});"], [1], []],
];

for (const [what, base, now, off, reworded] of CASES) {
  test(`${what}: ${off.length === 0 ? 'reworded' : `switched off at ${off.join(' and ')}`}`, () => {
    assert.deepEqual(read({ [JS]: lines(...base) }, { [JS]: lines(...now) }), { off: at(...off), reworded: at(...reworded) });
  });
}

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

test('a moved file\'s renamed skipped test is switched off, and one under its own title is held', () => {
  const NEW = 'web/purse.test.js';
  const base = { [JS]: lines(...FAR, HAND('sells a card'), "test('pays', () => {});") };
  assert.deepEqual(read(base, { [NEW]: base[JS] }), { off: [], reworded: [] });
  assert.deepEqual(read(base, { [NEW]: base[JS].replace('sells a card', 'sells a gift card') }), { off: [`${NEW}:7`], reworded: [] });
});

test('hunks a host\'s config joins read as they do apart', () => {
  git(['config', 'diff.interHunkContext', '9']);
  const live = "test('pays', () => {});";
  const base = { [JS]: lines(HAND('sells a card'), live, "const card = 'a';") };
  try {
    assert.deepEqual(read(base, { [JS]: lines(HAND('sells a gift card'), live, "const card = 'b';") }), { off: [], reworded: at(1) });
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
