'use strict';

/**
 * Where a value is kept that a criterion promises at a later moment (run-kept.cjs): the line under the criterion, what plan lint
 * says of it, and the finding of a reviewer that asks for it, over an Acme Shop whose import says how many parcels it left out.
 */

const assert = require('node:assert/strict');
const test = require('node:test');

const { columnsIn, keeps, keptFindings, keptIn, unkeptAt } = require('./run-kept.cjs');
const { acceptanceCriteria } = require('./run-criterion-marks.cjs');
const { NEW_ITEMS, assertOneFinding, findings, lint, plan } = require('./run-plan-lint-fixture.cjs');
const { OLD } = require('./run-rules.cjs');
const { git, write } = require('./review-fixture.cjs');

const NEW = '0.1.86';
const AGAIN = '- [ ] A second import of the same file says again how many parcels were left out (`test/store.test.ts` :: says it again)';
const section = (...lines) => `\n# Work Item\n\n## Acceptance Criteria\n\n${lines.join('\n')}\n\n## Edge Cases\n\nKept: nothing.at_all\n`;

test('the line stands under its criterion and renumbers none', () => {
  const text = section('- [ ] The import runs', AGAIN, '      Kept: imports.left_out', '- [x] The page opens', '  **Kept:** the count of `parcels.left_out_at` per `parcels.import_id`', '  Kept: orders.total');
  assert.deepEqual(keptIn(text).map(({ criterion, says, problem }) => [criterion, says, problem]), [
    [2, 'imports.left_out', null], [3, 'the count of `parcels.left_out_at` per `parcels.import_id`', null], [3, 'orders.total', null],
  ]);
  assert.equal(acceptanceCriteria(text).length, 3);
  const at = (words) => text.split('\n').findIndex((line) => line.includes(words)) + 1;
  assert.equal(unkeptAt(text, at('The import runs')), 'The import runs');
  for (const words of ['A second import', 'The page opens', 'Kept: imports', '## Edge', 'Kept: nothing']) assert.equal(unkeptAt(text, at(words)), null, words);
  assert.equal(unkeptAt(text, 999), null);
  assert.equal(unkeptAt(text.replace('## Edge Cases\n', '## Edge Cases\n\n- a bullet\n'), at('## Edge') + 2), null, 'a bullet of another section is no criterion');
  assert.equal(keeps(text.replace(/\n/g, '\r\n'), 'The page opens'), true);
});

test('a struck criterion keeps nothing, and a line nothing reads is named', () => {
  assert.deepEqual(keptIn(section(AGAIN.replace('- [ ] ', '- [ ] ~~'), '  Kept: imports.left_out')), []);
  const problem = (...lines) => keptIn(section(...lines)).map((one) => `${one.criterion} ${one.problem}`);
  assert.deepEqual(problem('Kept: imports.left_out', AGAIN), ['0 stands above every criterion']);
  assert.deepEqual(problem(AGAIN, '  - Kept: imports.left_out'), ['2 is read as a criterion of its own']);
  for (const behind of ['. Kept: imports.left_out', ' Kept: imports.left_out', '; **Kept:** the sum', ' `Kept: imports.left_out`']) assert.deepEqual(problem(`${AGAIN}${behind}`), ['1 stands in the sentence, where nothing reads it,'], behind);
  // What the page shows is no line, and neither is the word.
  for (const shown of ['- [ ] The page shows `Kept: 3` (`a.test.ts` :: x)', '- [ ] What was kept: nothing', '- [ ] Unkept: nothing']) assert.deepEqual(problem(shown), [], shown);
});

test('a column is read as <table>.<column>, and a path, a line of a file and a call are none', () => {
  const said = (text) => columnsIn(text).map(({ table, column }) => `${table}.${column}`);
  assert.deepEqual(said('`imports.left_out`, "parcels"."import_id" and [shop].[orders].[total].'), ['imports.left_out', 'parcels.import_id', 'orders.total']);
  assert.deepEqual(said('count(parcels.left_out_at)'), ['parcels.left_out_at']);
  assert.deepEqual(said('src/import.ts:40, import.ts:40, store.save(), e.g. the sum, v1.2, ./a.b'), []);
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
const NOBODY = /^FINDING card-store: the Kept: line of criterion 2 names imports\.left_out, which no item of this intent writes and the code does not have: say it in a criterion of the item that writes it, or /;

test('plan lint names a column that no item writes and the code does not have, in a new intent alone', () => {
  assertOneFinding(planOf(KEPT), NOBODY);
  clean(planOf(KEPT, { flow: '0.1.85' }), 'an old intent');
  clean(planOf([AGAIN]), 'a criterion without the line is the cross-check\'s to see');
  // An item that writes it says so, whichever of the plan it is, and a Kept: line of its own says nothing of who writes.
  clean(planOf(KEPT, { also: ', and the import fills `imports.left_out`' }), 'another item writes it');
  clean(planOf([...KEPT, '- [ ] An import fills the column `left_out` of `imports` (`test/store.test.ts` :: fills it)']), 'the item itself');
  const both = findings(lint(planOf(KEPT, { also: '\n  Kept: the sum of imports.left_out' })).out);
  assert.deepEqual(both.map((line) => line.replace(/, which .*/, '')), ['FINDING card-store: the Kept: line of criterion 2 names imports.left_out', 'FINDING show-balance: the Kept: line of criterion 1 names imports.left_out']);
});

test('a column the code has is the cross-check\'s to judge, and one that only a test, a document or the plan names is none', () => {
  for (const [file, text] of [
    ['db/schema.sql', 'create table imports (id integer, left_out integer);\n'], ['src/import.ts', 'class Import {\n  leftOut = 0;\n}\n'], ['src/model.py', 'class Imports:\n    LEFT_OUT = 0\n'],
  ]) clean(planOf(KEPT, { files: { [file]: text } }), file);
  for (const [file, text] of [
    ['test/import.test.ts', 'imports.left_out\n'], ['docs/import.md', 'imports.left_out\n'], ['src/import.ts', 'const imports = all.left_outside;\n'], ['src/orders.ts', 'const left_out = 0;\n'],
  ]) assertOneFinding(planOf(KEPT, { files: { [file]: text } }), NOBODY);
});

test('plan lint holds the line to its form, and leaves an item a builder took', () => {
  const none = /^FINDING card-store: the Kept: line of criterion 2 names no stored column: write the line Kept: <table>\.<column>, or the sum over stored rows that gives the value, or drop it and say in the criterion that the value is absent then, and what shows instead$/;
  assertOneFinding(planOf([AGAIN, '  Kept: the import keeps it']), none);
  assertOneFinding(planOf([AGAIN, '  Kept:']), none);
  assertOneFinding(planOf([`${AGAIN}. Kept: imports.left_out`]), /^FINDING card-store: a Kept: line stands in the sentence, where nothing reads it, at criterion 2: write it on a line of its own under its criterion, without a dash$/);
  const took = planOf(KEPT);
  write(took.root, '.specs-inferno/intents/gift-cards/reviews/card-store.yaml', 'item: card-store\nverdict: fix\n');
  clean(took, 'a builder took it');
  assert.deepEqual(keptFindings('/nowhere', { rules: OLD }, [{ id: 'a-one', content: section(AGAIN, 'Kept:') }], []), []);
});
