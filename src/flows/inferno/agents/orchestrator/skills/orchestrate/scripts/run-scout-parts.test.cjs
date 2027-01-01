'use strict';

/**
 * What a statement reaches in the code, measured by a script: the parts of the app it names, the lines of each, and the
 * cut of those parts into what one scout reads.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { CONFIG, repo, write } = require('./review-fixture.cjs');
const { cutParts, cutWithin, partsOf } = require('./run-scout-parts.cjs');
const lib = require('./run-lib.cjs');

const lines = (count, text = 'line') => `${text}\n`.repeat(count);

/** The parts a statement reaches in a shop of `files`, as `{ <part>: [<file>, ...] }`, and what the reading notes beside them. */
function reached(files, statement, config = {}) {
  const { root } = repo({ files });
  const { parts, notes, cited } = partsOf(root, statement, config);
  return { parts: Object.fromEntries(parts.map((part) => [part.name, part.files.map((one) => one.file)])), notes, cited, raw: parts, root };
}

const SHOP = {
  'src/checkout/form.ts': lines(40, 'import { PayButton } from "../ui/pay-button";'),
  'src/checkout/steps/address.ts': lines(20),
  'src/gift-cards/store.ts': lines(30, 'export const balance_of = 1;'),
  'src/ui/pay-button.tsx': lines(10, 'export const PayButton = 1;'),
  'src/ui/table.tsx': lines(10),
  'src/stock/count.ts': lines(10),
};

test('a folder the statement names is a part with every file under it, and the lines of each are counted', () => {
  const { parts, raw } = reached(SHOP, 'Redo the steps in src/checkout/ please.');
  assert.deepEqual(parts, { 'src/checkout': ['src/checkout/form.ts', 'src/checkout/steps/address.ts'] });
  assert.deepEqual(raw[0].files, [{ file: 'src/checkout/form.ts', lines: 40 }, { file: 'src/checkout/steps/address.ts', lines: 20 }]);
  assert.equal(raw[0].lines, 60);
});

test('a file the statement names brings the files that name it, and none of its neighbours', () => {
  for (const named of ['src/ui/pay-button.tsx', '`src/ui/pay-button.tsx:4`', '(src/ui/pay-button.tsx).', '[it](src/ui/pay-button.tsx)', 'ui/pay-button.tsx']) {
    assert.deepEqual(reached(SHOP, `The click is lost: ${named}`).parts,
      { 'src/checkout': ['src/checkout/form.ts'], 'src/ui': ['src/ui/pay-button.tsx'] }, named);
  }
});

test('a file that is still to come brings the files of its folder', () => {
  assert.deepEqual(reached(SHOP, 'Add src/ui/badge.tsx').parts, { 'src/ui': ['src/ui/pay-button.tsx', 'src/ui/table.tsx'] });
  assert.deepEqual(reached(SHOP, 'Read and/or write, see https://example.com/src/ui/table.tsx').parts, {});
});

test('a path counts as a person writes it: a pattern, one from the root of the disk, a folder in a folder, a name with no folder before it', () => {
  const { root } = repo({ files: SHOP });
  assert.deepEqual(partsOf(root, `${root}/src/ui/table.tsx`, {}).parts.map((one) => one.files[0].file), ['src/ui/table.tsx']);
  assert.deepEqual(reached(SHOP, 'Every src/**/table.tsx').parts, { 'src/ui': ['src/ui/table.tsx'] });
  assert.deepEqual(reached(SHOP, 'src/checkout/steps/ and src/checkout/').parts, { 'src/checkout': ['src/checkout/form.ts', 'src/checkout/steps/address.ts'] });
  assert.deepEqual(reached(SHOP, 'table.tsx jumps').parts, { 'src/ui': ['src/ui/table.tsx'] });
  const many = Object.fromEntries(Array.from({ length: 31 }, (_, at) => [`src/pages/p${at}/view.ts`, lines(2)]));
  assert.deepEqual(reached(many, 'view.ts jumps').parts, {});
});

test('a file named by its path brings none of its folder by the words in that path, and none by a name every project has', () => {
  const files = { ...SHOP, 'src/stock/index.ts': lines(3), 'src/ui/pages.ts': lines(3, 'const index = 1;') };
  assert.deepEqual(reached(files, 'src/stock/count.ts is wrong').parts, { 'src/stock': ['src/stock/count.ts'] });
  assert.deepEqual(reached(files, 'src/stock/index.ts is wrong').parts, { 'src/stock': ['src/stock/index.ts'] });
  assert.deepEqual(reached({ ...SHOP, 'src/stock/index.ts': lines(3) }, '`index` is wrong').parts, {});
});

test('a name in the statement is looked up in the code: one written as code, one in backticks, a label in quotes', () => {
  const files = { ...SHOP, 'src/stock/count.ts': 'const left = 1;\nshow("Sold out today");\n' };
  assert.deepEqual(reached(files, 'PayButton does nothing').parts, { 'src/checkout': ['src/checkout/form.ts'], 'src/ui': ['src/ui/pay-button.tsx'] });
  assert.deepEqual(reached(files, 'balance_of is wrong').parts, { 'src/gift-cards': ['src/gift-cards/store.ts'] });
  assert.deepEqual(reached(files, 'the value of `left` is wrong').parts, { 'src/stock': ['src/stock/count.ts'] });
  assert.deepEqual(reached(files, 'it says "Sold out today" too early').parts, { 'src/stock': ['src/stock/count.ts'] });
  assert.deepEqual(reached(files, '`left(today)` is wrong').parts, { 'src/stock': ['src/stock/count.ts'] });
  assert.deepEqual(reached(files, 'as on https://example.com/PayButton').parts, {});
});

test('a statement of more names than one call looks up is told so', () => {
  const names = Array.from({ length: 61 }, (_, at) => `fieldOf${at}`);
  const { parts, notes } = reached({ 'src/first.ts': `${names[0]}\n`, 'src/last/one.ts': `${names[60]}\n` }, names.join(' '));
  assert.deepEqual(parts, { src: ['src/first.ts'] });
  assert.match(notes.join('\n'), /^the statement gives 61 names, and only the first 60 were looked up$/m);
});

test('a name that stands nearly everywhere picks the files named after it alone, and is told', () => {
  const many = Object.fromEntries(Array.from({ length: 31 }, (_, at) => [`src/pages/p${at}.ts`, 'use(AppFrame);\n']));
  const { parts, notes } = reached({ ...many, 'src/ui/app-frame.ts': 'export const AppFrame = 1;\n' }, 'AppFrame is too wide');
  assert.deepEqual(parts, { 'src/ui': ['src/ui/app-frame.ts'] });
  assert.match(notes.join('\n'), /^AppFrame stands in 32 files/m);
});

test('a plain word, or two in a row, names a folder or a file of the same name', () => {
  assert.deepEqual(reached(SHOP, 'Let a customer pay with a gift card.').parts, { 'src/gift-cards': ['src/gift-cards/store.ts'] });
  assert.deepEqual(reached(SHOP, 'The stocks are off, and the table too').parts, { 'src/stock': ['src/stock/count.ts'], 'src/ui': ['src/ui/table.tsx'] });
  assert.deepEqual(reached({ ...SHOP, 'src/cards/deck.ts': lines(3) }, 'The gift card is refused').parts, { 'src/gift-cards': ['src/gift-cards/store.ts'] });
  assert.deepEqual(reached({ ...SHOP, 'docs/refunds.md': lines(3) }, 'The refunds are late').parts, {});
});

test('a word every project has for a layer names nothing', () => {
  const files = { ...SHOP, 'tests/all.ts': lines(900), 'src/config/all.ts': lines(900) };
  assert.deepEqual(reached(files, 'Write a test with this config').parts, {});
});

test('a word that is the name of the whole app picks no part, and is told', () => {
  const app = Object.fromEntries(Array.from({ length: 40 }, (_, at) => [`shop/area${at}/one.ts`, lines(2)]));
  const { parts, notes } = reached({ ...app, 'shop/checkout/form.ts': lines(2) }, 'In the shop the checkout hangs');
  assert.deepEqual(parts, { 'shop/checkout': ['shop/checkout/form.ts'] });
  assert.match(notes.join('\n'), /^shop names the folder shop, which holds 41 of/m);
  const small = reached({ 'till/one.ts': lines(2), 'till/two.ts': lines(2) }, 'The till hangs');
  assert.deepEqual([small.parts, small.notes], [{ till: ['till/one.ts', 'till/two.ts'] }, []]);
});

test('a path to most of the app counts where it is all the statement says, and beside something closer it is a note', () => {
  const files = Object.fromEntries(Array.from({ length: 40 }, (_, at) => [`lib/area${at}/one.ts`, lines(2)]));
  assert.equal(reached(files, 'Reformat lib/').raw[0].files.length, 40);
  const { parts, notes } = reached(files, 'In lib/ the file lib/area7/one.ts is wrong');
  assert.deepEqual(parts, { 'lib/area7': ['lib/area7/one.ts'] });
  assert.match(notes.join('\n'), /^lib holds 40 of the \d+ files of the tree/m);
});

test('a path to most of the app is not lost to a plain word beside it, nor to one the code map answers', () => {
  const files = { ...Object.fromEntries(Array.from({ length: 40 }, (_, at) => [`lib/area${at}/one.ts`, lines(2)])), 'tools/report/print.ts': lines(3) };
  const both = reached(files, 'Reformat lib/ and say so in the report');
  assert.deepEqual([Object.keys(both.parts), both.parts.lib.length, both.notes], [['lib', 'tools/report'], 40, []]);
  const mapped = { ...files, 'docs/map/index.md': '# Map\n- Layout: lib/\n- Report: tools/report/\n' };
  const asked = { knowledge: { index: 'docs/map/index.md' } };
  const twice = reached(mapped, 'Reformat lib/ and the layout', asked);
  assert.deepEqual([Object.keys(twice.parts), twice.notes], [['lib'], []]);
  // Where a word alone leads to most of the app, what is closer comes first as before.
  assert.deepEqual(Object.keys(reached(mapped, 'The layout is late in the report', asked).parts), ['tools/report']);
  assert.deepEqual(Object.keys(reached(mapped, 'The layout is late', asked).parts), ['lib']);
});

test('what no scout reads is counted nowhere: lock files, minified code, docs, bytes, and the files of the flow', () => {
  const files = {
    'src/stock/count.ts': lines(5, 'PayLater'), 'src/stock/package-lock.json': lines(9000, 'PayLater'), 'src/stock/all.min.js': lines(50, 'PayLater'),
    'src/stock/blob.bin': 'PayLater\0\n', 'docs/pay.md': lines(70, 'PayLater'), '.claude/agents/x.md': 'PayLater\n', '.specsmd/x.cjs': 'PayLater\n',
  };
  assert.deepEqual(reached(files, 'PayLater fails').parts, { 'src/stock': ['src/stock/count.ts'] });
  assert.deepEqual(reached(files, 'all of src/stock/').parts, { 'src/stock': ['src/stock/count.ts'] });
});

test('a doc the statement names is read as part of it, and is no part of the code', () => {
  const files = { ...SHOP, 'docs/plans/cards.md': 'The form is in `src/stock/count.ts`. Customers meet a table of every order.\n' };
  const { parts, cited } = reached(files, 'Plan what docs/plans/cards.md asks');
  assert.deepEqual(parts, { 'src/stock': ['src/stock/count.ts'] });
  assert.deepEqual(cited, ['docs/plans/cards.md']);
  const named = { ...SHOP, 'docs/plans/cards.md': 'It is about `balance_of`.\n', 'src/ui/notes.md': lines(9) };
  assert.deepEqual(reached(named, 'Plan what docs/plans/cards.md asks').parts, { 'src/gift-cards': ['src/gift-cards/store.ts'] });
  assert.deepEqual(reached(named, 'all of src/ui/').parts, { 'src/ui': ['src/ui/pay-button.tsx', 'src/ui/table.tsx'] });
});

const MAP = `# Knowledge

## Selling
- [Checkout](checkout.md): the form, the steps and the gift card field
- Stock: \`src/stock/\`, counted per night
## Looks
- Buttons and tables: src/ui/
`;
const WITH_MAP = { ...SHOP, 'docs/map/index.md': MAP, 'docs/map/checkout.md': 'The form is `src/checkout/form.ts`.\nSee [stock](../other.md).\n' };
const USING = { knowledge: { index: 'docs/map/index.md' } };

test('the host\'s code map answers for the names and words it holds, by a path on the line or by the page it links', () => {
  const { parts, notes } = reached(WITH_MAP, 'The night count is wrong, and the gift card is refused', USING);
  assert.deepEqual(parts, { 'src/checkout': ['src/checkout/form.ts'], 'src/stock': ['src/stock/count.ts'] });
  assert.deepEqual(notes, []);
});

test('a line of the map answers for its heading, a link on it is read from its own folder, and a word on most lines says nothing', () => {
  const index = (body) => ({ ...SHOP, 'docs/map/index.md': body });
  const headed = index('## Night tally\n- [all of it](../../src/stock/)\n## Looks\n- src/ui/\n');
  assert.deepEqual(reached(headed, 'The night tally is late', USING).parts, { 'src/stock': ['src/stock/count.ts'] });
  const rows = ['src/stock/', 'src/ui/', 'src/checkout/', 'src/gift-cards/'].map((folder) => `- Acme: ${folder}\n`).join('');
  assert.deepEqual(reached(index(rows), 'The Acme colours are off', USING).parts, {});
  // Four lines of twenty are no most of them.
  const long = `${rows}${'- Night work: docs/map/index.md\n'.repeat(16)}`;
  assert.equal(Object.keys(reached(index(long), 'The Acme colours are off', USING).parts).length, 4);
});

test('what the map is silent on is looked up in the code, and so is all of it where the map is gone', () => {
  assert.deepEqual(reached(WITH_MAP, 'balance_of is wrong', USING).parts, { 'src/gift-cards': ['src/gift-cards/store.ts'] });
  const gone = reached(SHOP, 'balance_of is wrong', USING);
  assert.deepEqual(gone.parts, { 'src/gift-cards': ['src/gift-cards/store.ts'] });
  assert.match(gone.notes.join('\n'), /knowledge\.index names docs\/map\/index\.md, which is not there/);
});

test('the tree is read as it stands: a file that is gone is left out, one not committed yet and a changed one count, and an ignored one does not', () => {
  const { root } = repo({ files: { ...SHOP, '.gitignore': 'src/ui/made.ts\n' } });
  fs.rmSync(path.join(root, 'src/ui/table.tsx'));
  write(root, 'src/ui/pay-button.tsx', lines(25));
  write(root, 'src/ui/made.ts', lines(5));
  write(root, 'src/ui/new.ts', lines(3, 'PayLater'));
  write(root, 'docs/wish.md', 'The badge in `src/stock/count.ts`.\n');
  const files = (statement) => partsOf(root, statement, {}).parts.flatMap((part) => part.files);
  assert.deepEqual(files('src/ui/'), [{ file: 'src/ui/new.ts', lines: 3 }, { file: 'src/ui/pay-button.tsx', lines: 25 }]);
  assert.deepEqual(files('PayLater'), [{ file: 'src/ui/new.ts', lines: 3 }]);
  assert.deepEqual(files('as docs/wish.md asks'), [{ file: 'src/stock/count.ts', lines: 10 }]);
});

test('a folder of docs counts where the statement names it by its path, and a doc of the whole project is read for none of its paths', () => {
  const files = { ...SHOP, 'docs/guide/one.md': lines(12), 'README.md': 'See src/checkout/ and src/ui/.\n' };
  assert.deepEqual(reached(files, 'Rewrite docs/guide/').parts, { 'docs/guide': ['docs/guide/one.md'] });
  assert.deepEqual(reached(files, 'The guide is too long').parts, {});
  const line = reached(files, 'src/stock/count.ts gets a line in README.md');
  assert.deepEqual([line.parts, line.cited], [{ 'src/stock': ['src/stock/count.ts'] }, ['README.md']]);
});

test('a config a call names takes the code map of the project\'s own', () => {
  const { root } = repo({ config: `${CONFIG}knowledge:\n  index: docs/map/index.md\n` });
  write(root, '.cache/run.yaml', 'host: claude\n');
  assert.deepEqual(lib.readConfig(root, '.cache/run.yaml').knowledge, { index: 'docs/map/index.md' });
});

const part = (name, ...sizes) => ({ name, lines: sizes.reduce((sum, one) => sum + one, 0), files: sizes.map((one, at) => ({ file: `${name}/f${String(at).padStart(3, '0')}.ts`, lines: one })) });
const shape = (scouts) => scouts.map((scout) => [scout.lines, scout.parts]);

test('past the most scouts the lines of each rise until the cut fits, and a file is still never cut', () => {
  const held = (cut) => cut.scouts.flatMap((scout) => scout.files).length;
  const many = [part('a', ...Array(30).fill(1000)), part('b', 2000)];
  assert.deepEqual(cutWithin(many, 10000, 4), { scouts: cutParts(many, 10000), lines: 10000 });
  const two = cutWithin(many, 10000, 2);
  assert.deepEqual([two.scouts.length, held(two)], [2, 31]);
  assert.ok(two.lines >= 16000 && two.lines <= 18000, String(two.lines));
  const uneven = cutWithin([part('a', 9000, 9000, 9000, 50000)], 10000, 2);
  assert.deepEqual([uneven.scouts.length, held(uneven)], [2, 4]);
  assert.equal(cutWithin(many, 10000, 1).scouts.length, 1);
  assert.deepEqual(cutWithin([], 10000, 1), { scouts: [], lines: 10000 });
});

test('a part past the lines of one scout is split, and small parts go together', () => {
  assert.deepEqual(shape(cutParts([part('a', ...Array(30).fill(1000)), part('b', 2000)], 10000)),
    [[10000, ['a']], [10000, ['a']], [10000, ['a']], [2000, ['b']]]);
  assert.deepEqual(shape(cutParts([part('a', 300), part('b', 4000), part('c', 5000), part('d', 900)], 10000)), [[9300, ['a', 'b', 'c']], [900, ['d']]]);
  assert.deepEqual(shape(cutParts([part('a', 300)], 10000)), [[300, ['a']]]);
  assert.deepEqual(cutParts([], 10000), []);
});

test('the lines of a part are those of its text: a last line without an end counts, and a link does not', () => {
  const { root } = repo({ files: { 'src/ui/one.ts': 'a\nb' } });
  fs.symlinkSync('one.ts', path.join(root, 'src/ui/two.ts'));
  assert.deepEqual(partsOf(root, 'src/ui/', {}).parts[0].files, [{ file: 'src/ui/one.ts', lines: 2 }]);
});

test('a scout that gets two pieces of one part names it once', () => {
  assert.deepEqual(shape(cutParts([part('a', 9000, 9500, 900)], 10000)), [[9900, ['a']], [9500, ['a']]]);
});

test('a file is never cut, each file goes to one scout, and no scout of two files is past its lines', () => {
  const parts = [part('a', 15000, 200, 9900, 200), part('b', 9000, 9000, 50)];
  const scouts = cutParts(parts, 10000);
  assert.deepEqual(scouts.flatMap((scout) => scout.files.map((one) => one.file)).sort(), parts.flatMap((one) => one.files.map((file) => file.file)).sort());
  for (const scout of scouts) assert.ok(scout.lines <= 10000 || scout.files.length === 1, JSON.stringify(shape([scout])));
});
