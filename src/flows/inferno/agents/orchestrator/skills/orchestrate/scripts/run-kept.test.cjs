'use strict';

/**
 * Where a value is kept that a criterion promises at a later moment (run-kept.cjs): the line under the criterion, what plan lint
 * says of it, and the finding of a reviewer that asks for it, over an Acme Shop whose import says how many parcels it left out.
 */

const assert = require('node:assert/strict');
const test = require('node:test');

const { answers, asksKept, asksWell, columnsIn, keptAt, keptFindings, keptIn } = require('./run-kept.cjs');
const { acceptanceCriteria } = require('./run-criterion-marks.cjs');
const { NEW_ITEMS, assertOneFinding, findings, lint, plan } = require('./run-plan-lint-fixture.cjs');
const { OLD } = require('./run-rules.cjs');
const { git, write } = require('./review-fixture.cjs');

const NEW = '0.1.86';
const AGAIN = '- [ ] A second import of the same file says again how many parcels were left out (`test/store.test.ts` :: says it again)';
const section = (...lines) => `\n# Work Item\n\n## Acceptance Criteria\n\n${lines.join('\n')}\n\n## Edge Cases\n\nKept: nothing.at_all\n`;

const numbered = (text, words) => text.split('\n').findIndex((line) => line.includes(words)) + 1;

test('the line stands under its criterion and renumbers none', () => {
  const text = section('- [ ] The import runs', AGAIN, '      Kept: imports.left_out', '- [x] The page opens', '  **Kept:** the count of `parcels.left_out_at`', '    per `parcels.import_id`', '  Kept: orders.total', '', '  Kept: orders.paid');
  const read = (one) => keptIn(one).map(({ criterion, says, problem }) => [criterion, says, problem]);
  const lines = [[2, 'imports.left_out', null], [3, 'the count of `parcels.left_out_at` per `parcels.import_id`', null], [3, 'orders.total', null], [3, 'orders.paid', null]];
  assert.deepEqual(read(text), lines);
  assert.deepEqual(read(text.replace(/\n/g, '\r\n')), lines);
  assert.equal(acceptanceCriteria(text).length, 3);
  assert.deepEqual(keptAt(text), lines.map(([, says]) => says));
  assert.deepEqual(keptAt(section(AGAIN, '  Kept: imports.left_out', '  ```', '  select 1', '  ```')), ['imports.left_out'], 'a block of code ends the line');
  assert.deepEqual(keptAt(section('Kept: imports.left_out', AGAIN)), [], 'above every criterion');
  assert.deepEqual(keptAt(section(AGAIN, '  Kept:', '  Kept: the import keeps it', '  - Kept: imports.left_out')), [], 'a line without a column, and one that nothing reads, says of no value where it is');
});

test('a struck criterion keeps nothing, and a line nothing reads is named', () => {
  assert.deepEqual(keptIn(section(AGAIN.replace('- [ ] ', '- [ ] ~~'), '  Kept: imports.left_out')), []);
  const problem = (...lines) => keptIn(section(...lines)).map((one) => `${one.criterion} ${one.problem}`);
  assert.deepEqual(problem('Kept: imports.left_out', AGAIN), ['0 stands above every criterion']);
  for (const entry of ['  - Kept: imports.left_out', '* **Kept:** the sum', '- [ ] kept: imports.left_out']) assert.deepEqual(problem(AGAIN, entry), ['2 is read as a criterion of its own'], entry);
  for (const behind of ['. Kept: imports.left_out', ' Kept: imports.left_out', '; **Kept:** the sum of `imports.left_out`', ' (Kept: imports.left_out)', ' `Kept: imports.left_out`', '\n  on the page. Kept: imports.left_out']) {
    assert.deepEqual(problem(`${AGAIN}${behind}`), ['1 stands in the sentence, where nothing reads it,'], behind);
  }
  for (const other of ['kept: imports.left_out', 'Kept : imports.left_out', '+ Kept: imports.left_out', '1. Kept: imports.left_out', '> Kept: imports.left_out']) {
    assert.deepEqual(problem(AGAIN, `  ${other}`), ['1 is written another way, so nothing reads it,'], other);
  }
  // What the page shows is no line, and neither is the word.
  for (const shown of ['The page shows `Kept: 3` (`a.test.ts` :: x)', 'The page shows "Kept: 3"', 'The page shows "Sent: 2. Kept: 3"', 'It has two headings: Kept: and Removed:', 'The page shows (Kept: 3, Removed: 2)', 'The page shows `Kept: 3` (`store_test.exs` :: orders.total)', 'The page shows\n\n  ~~~\n  Kept: 3\n  ~~~', 'The link reads `Kept: report.pdf`', 'What was kept: nothing', 'The page says what it\n  kept: nothing', 'Unkept: nothing',
    'The page shows\n\n  ```\n  Kept: 3\n  ```']) assert.deepEqual(problem(`- [ ] ${shown}`), [], shown);
});

test('a column is read as <table>.<column>, and a path, a line of a file and a call are none', () => {
  const said = (text) => columnsIn(text).map(({ name }) => name);
  assert.deepEqual(said('`imports.left_out`, "parcels"."import_id" and [shop].[orders].[total].'), ['imports.left_out', 'parcels.import_id', 'shop.orders.total']);
  assert.deepEqual(said('count(parcels.left_out_at) - parcels.sent/parcels.total-parcels.lost'), ['parcels.left_out_at', 'parcels.sent', 'parcels.total', 'parcels.lost']);
  assert.deepEqual(said("imports.summary->>'left_out' and order-lines.left_out"), ['imports.summary', 'lines.left_out']);
  assert.deepEqual(said('src/import.ts:40, import.ts:40, (schema.sql), db/schema.sql, run-kept.test.cjs, store.save(), e.g. the sum, v1.2, ./a.b, p.left_out_at'), []);
  assert.deepEqual(said('filled by `src/Import.swift`, lib/store.ex and ./schema/schema.prisma; count(parcels.left_out_at)/orders.total'), ['parcels.left_out_at', 'orders.total']);
  // Behind Kept: a column may have a name that ends a file too, unless the line names another.
  const kept = (line) => keptAt(section(AGAIN, `  Kept: ${line}`)).length;
  assert.deepEqual(['pages.html', 'public.pages.html', 'the import', 'src/pages.html'].map(kept), [1, 1, 0, 0]);
  assert.deepEqual(columnsIn('public.imports.left_out, imports.summary.left_out').map(({ tables }) => tables), [['imports'], ['summary', 'imports']]);
});

test('a finding asks for the line of a criterion of the spec, by any line of it, and never for the one that stands there', () => {
  const text = section('- [ ] The import runs', AGAIN, '      on the page of the import', '- [x] The page opens', '  Kept: orders.total', '', 'Not of any.').replace('## Edge Cases\n', '## Edge Cases\n\n- a bullet\n');
  const well = (words, fix = '"Kept: imports.left_out" under it') => asksWell(text, { line: numbered(text, words), fix });
  for (const words of ['The import runs', 'A second import', 'on the page of', 'The page opens', 'Kept: orders']) assert.equal(well(words), true, words);
  for (const words of ['Not of any', '## Edge', 'a bullet', 'Kept: nothing', '## Acceptance', 'no line has this']) assert.equal(well(words), false, words);
  for (const fix of ['Kept: the import', 'Kept: 3', 'Kept:']) assert.equal(well('The import runs', fix), false, fix);
  assert.equal(well('The import runs', 'Kept: pages.html'), true);
  assert.equal(well('The page opens', 'drop the line Kept: and say that the total is absent then'), true, 'a line that should go');
  assert.equal(well('The page opens', 'write Kept: `orders.total`'), false, 'it says so');
  for (const sum of ['orders.total less orders.paid', 'the count of orders.total']) assert.equal(well('The page opens', `Kept: ${sum}`), true, sum);
  assert.equal(asksWell(section('- [ ] ~~The import runs~~'), { line: 6, fix: 'Kept: imports.left_out' }), false, 'a struck criterion');
  assert.deepEqual([{ fix: 'Kept: a' }, { fix: 'Unkept' }, {}].map(asksKept), [true, false, false]);
});

test('another line with a column answers it, or the criterion gone, and nothing else', () => {
  const then = section(AGAIN, '  on the page', '  Kept: imports.skipped', '- [ ] The page opens');
  const line = numbered(then, 'A second');
  const fix = 'Kept: imports.left_out';
  const now = (...lines) => answers(then, section(...lines, '- [ ] The page opens'), { line, fix });
  assert.equal(now(AGAIN, '  on the page', '  Kept: imports.left_out'), true);
  assert.equal(now(AGAIN.replace('[ ]', '[x]'), '  on  The page', '  Kept: `imports.skipped`'), false, 'the line it had');
  for (const empty of ['  Kept:', '  Kept: the import', '  - Kept: imports.left_out']) assert.equal(now(AGAIN, '  on the page', empty), false, empty);
  assert.equal(now(AGAIN, '  on the page'), false, 'the line alone gone');
  assert.equal(now(AGAIN, '  on the page (gate: lint)'), false, 'a mark that came in');
  assert.equal(now(AGAIN.replace('- [ ] ', '- [ ] ~~'), '  on the page'), true, 'struck');
  assert.equal(now(AGAIN, '  is absent on the page, which shows `unknown`'), true, 'another sentence');
  assert.equal(now(AGAIN, '  on the page', '  Kept: imports.skipped', '  Kept: orders.total'), false, 'another line beside the wrong one');
  assert.equal(now(AGAIN, '  on the page', '  Kept: imports.skipped', '  Kept: imports.left_out'), true, 'the one asked for beside it');
  assert.equal(now(AGAIN, '  on the page', '  Kept: the count of imports.skipped'), true, 'a sum over the same column');
  const count = { line, fix: 'Kept: the count of imports.skipped' };
  assert.equal(answers(then, section(AGAIN, '  on the page', '  Kept: imports.skipped', '  Kept: orders.total', '- [ ] The page opens'), count), false, 'the column of the fix was there');
  assert.equal(answers(then, then, { line: numbered(then, '## Edge'), fix }), null, 'no criterion there');
  assert.equal(answers(section(AGAIN), section(AGAIN, '  Kept: orders.total'), { line: 6, fix }), true, 'a line where none stood');
});

/** The plan of two items under the new rules, whose first says `criteria` and whose second says `also`. */
function planOf(lines, { also = '', flow = NEW, files = {} } = {}) {
  const items = {
    'card-store': NEW_ITEMS['card-store'].replace(/^(- \[ \] .*)$/m, `$1\n${lines.join('\n')}`),
    'show-balance': NEW_ITEMS['show-balance'].replace(/^(- \[ \] .*)$/m, `$1${also}`),
  };
  const tree = plan({ items, flow });
  for (const [file, text] of Object.entries(files)) write(tree.root, file, text);
  if (Object.keys(files).length > 0) {
    git(tree.root, ['init', '-q']);
    git(tree.root, ['add', '-A']);
  }
  return tree;
}
const clean = (tree, why) => {
  const result = lint(tree);
  assert.deepEqual([result.code, findings(result.out)], [0, []], `${why}: ${result.err}`);
};
const KEPT = [AGAIN, '  Kept: imports.left_out'];
const NOBODY = /^FINDING card-store: the Kept: line of criterion 2 names imports\.left_out, which no item of this intent writes and the code does not have: say it in a criterion of the item that writes it, one without this line, or /;

test('plan lint names a column that no item writes and the code does not have, in a new intent alone', () => {
  assertOneFinding(planOf(KEPT), NOBODY);
  clean(planOf(KEPT, { flow: '0.1.85' }), 'an old intent');
  clean(planOf([AGAIN]), 'a criterion without the line is the cross-check\'s to see');
  // An item that writes it says so, whichever of the plan it is, and a Kept: line of its own says nothing of who writes.
  clean(planOf(KEPT, { also: ', and the import fills `imports.left_out`' }), 'another item writes it');
  clean(planOf([...KEPT, '- [ ] An import fills the column `left_out` of `imports` (`test/store.test.ts` :: fills it)']), 'the item itself');
  // The criterion that has the line reads the column, by whatever words, in this item and in another.
  assertOneFinding(planOf([AGAIN.replace('says again', 'says `imports.left_out` again'), '  Kept: imports.left_out']), NOBODY);
  assertOneFinding(planOf([AGAIN, '  from the `left_out` of its import', '  Kept: the sum of', '    imports.left_out']), NOBODY);
  clean(planOf([...KEPT, '- [ ] The import fills `imports.left_out`, and the page shows its time (`test/store.test.ts` :: both)', '  Kept: imports.made_at'], { also: ', and sets `imports.made_at`' }), 'a criterion that reads another column writes this one');
  // Nor does the command that derives a set (run-derived.cjs), on either of its lines.
  for (const command of ['`select left_out from imports', '`select id from orders']) {
    assertOneFinding(planOf([...KEPT, '- [ ] The page reads `id` and nothing else (`test/store.test.ts` :: reads it)', `  Derived: ${command}`, '    union select imports.left_out`']), NOBODY);
  }
  for (const line of ['pages.html', 'pages.html (schema.sql)', 'pages.title (schema.sql)']) {
    clean(planOf([AGAIN, `  Kept: ${line}`], { also: ', and the import fills `pages.html` and `pages.title`' }), `a column that reads as a file, and a file beside one: ${line}`);
  }
  const both = findings(lint(planOf(KEPT, { also: '\n  Kept: the sum of imports.left_out' })).out);
  assert.deepEqual(both.map((line) => line.replace(/, which .*/, '')), ['FINDING card-store: the Kept: line of criterion 2 names imports.left_out', 'FINDING show-balance: the Kept: line of criterion 1 names imports.left_out']);
});

test('a column the code has is the cross-check\'s to judge, and one that only a test, a document or the plan names is none', () => {
  for (const [file, text] of [
    ['db/schema.sql', 'create table imports (id integer, left_out integer);\n'], ['src/import.ts', 'class Import {\n  leftOut = 0;\n}\n'], ['src/model.py', 'class Imports:\n    LEFT_OUT = 0\n'],
    ['db/imports.ts', 'export const columns = ["id", "left_out"];\n'],
  ]) clean(planOf(KEPT, { files: { [file]: text } }), file);
  for (const name of ['shop_import.left_out', 'public.imports.left_out', 'imports.summary.left_out']) clean(planOf([AGAIN, `  Kept: ${name}`], { files: { 'src/model.py': 'class Import:\n    left_out = 0\n' } }), name);
  for (const [file, text] of [
    ['test/import.test.ts', 'imports.left_out\n'], ['docs/import.md', 'imports.left_out\n'], ['src/import.ts', 'const imports = all.left_outside;\n'], ['src/orders.ts', 'const left_out = 0;\n'],
  ]) assertOneFinding(planOf(KEPT, { files: { [file]: text } }), NOBODY);
});

test('plan lint holds the line to its form, and leaves an item a builder took', () => {
  const none = /^FINDING card-store: the Kept: line of criterion 2 names no stored column: write each one as <table>\.<column>, also in a sum over stored rows, or drop the line and say in the criterion that the value is absent then, and what shows instead$/;
  assertOneFinding(planOf([AGAIN, '  Kept: the import keeps it']), none);
  assertOneFinding(planOf([AGAIN, '  Kept:']), none);
  assertOneFinding(planOf([`${AGAIN}. Kept: imports.left_out`]), /^FINDING card-store: a Kept: line stands in the sentence, where nothing reads it, at criterion 2: write it as Kept: <table>\.<column> on a line of its own under its criterion, without a dash$/);
  const took = planOf(KEPT);
  write(took.root, '.specs-inferno/intents/gift-cards/reviews/card-store.yaml', 'item: card-store\nverdict: fix\n');
  clean(took, 'a builder took it');
  assert.deepEqual(keptFindings('/nowhere', { rules: OLD }, [{ id: 'a-one', content: section(AGAIN, 'Kept:') }], []), []);
});
