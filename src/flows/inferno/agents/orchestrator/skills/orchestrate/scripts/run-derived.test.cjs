'use strict';

/**
 * A closed set that mirrors the code or the schema (run-derived.cjs): the line under its criterion that gives the command, what plan lint says of
 * it, and what the builder and the contract reader are told, over an Acme Shop whose order page may read a few columns and nothing else.
 */

const assert = require('node:assert/strict');
const test = require('node:test');

const { copiesIn, derivedFindings, derivedIn, setsOf } = require('./run-derived.cjs');
const { toBuilder, toReader } = require('./run-facts.cjs');
const lib = require('./run-lib.cjs');
const { OLD: OLD_STATE, commit, finding, goesOut, onRecord, shop } = require('./run-correction-fixture.cjs');
const { acceptanceCriteria } = require('./run-criterion-marks.cjs');
const { keptIn } = require('./run-kept.cjs');
const { NEW_ITEMS, assertOneFinding, findings, lint, plan } = require('./run-plan-lint-fixture.cjs');
const { write } = require('./review-fixture.cjs');
const { OLD } = require('./run-rules.cjs');

const TEST = 'src/a.test.ts';
const READS = `The page reads \`total\`, \`paid\`, \`parcel\` and \`sent_at\` of an order and nothing else (\`${TEST}\` :: reads nothing else)`;
const COMMAND = 'npx tsx tools/members.ts Order';
const LINE = `  Derived: \`${COMMAND}\``;
const section = (...lines) => `\n# Work Item\n\n## Acceptance Criteria\n\n${lines.join('\n')}\n\n## Edge Cases\n\nDerived: \`nothing\`\n`;
const read = (...lines) => derivedIn(section(...lines)).map(({ criterion, command, problem }) => [criterion, command, problem]);

test('the line stands under its criterion, renumbers none, and ends at the line of another word', () => {
  const both = section('- [ ] The page opens', `- [ ] ${READS}`, LINE, '- [ ] An import says again what it left out', '  Kept: the sum of', '    imports.left_out', '  **Derived:** the types of a value,', '    from ``select `name` from types``', '  Kept: imports.made_at');
  assert.deepEqual(derivedIn(both).map(({ criterion, command, problem }) => [criterion, command, problem]), [[2, COMMAND, null], [3, 'select `name` from types', null]]);
  assert.deepEqual(keptIn(both).map(({ criterion, says, problem }) => [criterion, says, problem]), [[3, 'the sum of imports.left_out', null], [3, 'imports.made_at', null]]);
  assert.equal(acceptanceCriteria(both).length, 3);
  assert.deepEqual(read(`- [ ] ~~${READS}~~ (struck)`, LINE), []);
});

test('a line that gives no command, types the set itself, or stands where nothing reads it, is named', () => {
  const problem = (...lines) => read(`- [ ] ${READS}`, ...lines).map(([criterion, , why]) => `${criterion} ${why}`);
  for (const line of ['  Derived:', '  Derived: by hand', '  Derived: `<command>`', '  Derived: ` `', '  Derived: the columns of `orders`', '  Derived: `shop.orders`']) assert.deepEqual(problem(line), ['1 gives no command in a code span, where a name alone is none'], line);
  for (const line of ['  Derived: `echo total paid parcel`', '  Derived: `echo total; echo paid`', '  Derived: `echo "total|paid"`', "  Derived: `printf '%s' total`"]) assert.deepEqual(problem(line), ['1 types the set itself'], line);
  assert.deepEqual(problem('  Derived: `node a.cjs` and `node b.cjs`'), ['1 gives more than one command, and each has a line of its own']);
  // What hands its words to another command asks that one, and a name beside the command is none.
  for (const [line, command] of [['`echo ".schema orders" | sqlite3 shop.db`', 'echo ".schema orders" | sqlite3 shop.db'], ['`echo $(node a.cjs)`', 'echo $(node a.cjs)'], ['the members of `Order`, by `node a.cjs Order`', 'node a.cjs Order'], ['`node a.cjs`, run in `tools/`', 'node a.cjs'], ['`./members`', './members'], ['`tools/members.sh` in `tools/`', 'tools/members.sh'], ['`echo "$(node a.cjs)"`', 'echo "$(node a.cjs)"']]) {
    assert.deepEqual(read(`- [ ] ${READS}`, `  Derived: ${line}`), [[1, command, null]], line);
  }
  assert.deepEqual(read(`- [ ] ${READS}`, '  Derived:`node a.cjs`', '  `Derived:` `node b.cjs`', '  **Derived:**`node c.cjs`', '  **`Derived:`** `node d.cjs`').map(([, command]) => command), ['node a.cjs', 'node b.cjs', 'node c.cjs', 'node d.cjs']);
  assert.deepEqual(problem(`  - Derived: \`${COMMAND}\``), ['2 is read as a criterion of its own']);
  assert.deepEqual(problem(`  derived: \`${COMMAND}\``), ['1 is written another way, so nothing reads it,']);
  assert.deepEqual(read(`- [ ] ${READS}. Derived: \`${COMMAND}\``).map(([, , why]) => why), ['stands in the sentence, where nothing reads it,']);
  assert.deepEqual(read(`Derived: \`${COMMAND}\``, `- [ ] ${READS}`).map(([, , why]) => why), ['stands above every criterion']);
  for (const word of ['What the page derived: nothing', 'The page shows "Derived: 3"', 'The price is derived: see the terms']) assert.deepEqual(read(`- [ ] ${word}`), [], word);
});

test('plan lint holds the line to its form, in a new intent alone', () => {
  const planOf = (line, flow = '0.1.86') => plan({ items: { ...NEW_ITEMS, 'card-store': NEW_ITEMS['card-store'].replace('## Edge Cases', `- [ ] ${READS.replace(TEST, 'test/store.test.ts')}\n${line}\n\n## Edge Cases`).replace(/\n\n(- \[ \] The page reads)/, '\n$1') }, ...(flow === null ? {} : { flow }) });
  assertOneFinding(planOf('  Derived: by hand'), /^FINDING card-store: the Derived: line of criterion 2 gives no command in a code span, where a name alone is none: write Derived: `<command>`, the one that prints the set from the code or the schema of this tree, or drop the line where the set is a decision, and give each entry its source$/);
  assertOneFinding(planOf('  Derived: `echo total`'), /: the Derived: line of criterion 2 types the set itself: write /);
  assertOneFinding(planOf(`  - ${LINE.trim()}`), /^FINDING card-store: a Derived: line is read as a criterion of its own at criterion 3: write it as Derived: `<command>` on a line of its own under its criterion, without a dash$/);
  assert.deepEqual(findings(lint(planOf(LINE)).out), []);
  assert.deepEqual(derivedFindings({ rules: OLD }, { id: 'a-one' }, section(`- [ ] ${READS}`, '  Derived: by hand')), []);
});

// --- what its test owes ------------------------------------------------------------------------------------------

const EDITABLE = ['src/a.ts', 'src/b.ts', TEST];
/** An item whose second criterion is over the set, whose test reads `text`. */
function host(text, { line = LINE, more = [], ...options } = {}) {
  const h = shop({ spec: { criteria: ['The page opens', `${READS}${line ? `\n${line}` : ''}`, ...more] }, editable: EDITABLE, ...options });
  write(h.tree, TEST, text);
  commit(h.tree, 'the test of a-one\n\nItem: a-one');
  return h;
}
const intentOf = (h) => lib.readLedger(h.tree).intents[0];
const told = (h, also = {}) => toReader(h.tree, { intent: intentOf(h), item: intentOf(h).items[0] }, { changed: () => [TEST], ...also });
const COPY = "test('opens', () => {});\nconst MAY = ['total', 'paid', 'parcel'];\nassert.deepEqual(reads.filter((name) => !MAY.includes(name)), []);\n";
const DERIVES = `const MAY = membersOf('Order');\nassert.deepEqual(reads.filter((name) => !MAY.includes(name)), []);\n`;
const SET = `  set of criterion 2: it mirrors the code, and \`${COMMAND}\` prints it. Its test derives the set the same way each time it runs. One that holds a typed copy of the set or of a part of it, ` +
  'or derives it some other way that stops short of a member, is a finding, ground: check';

test('the contract reader hears that the set mirrors the code, and where its test looks like a typed copy of it', () => {
  const typed = `  typed: ${TEST}:2 looks by the words like a typed copy of that set. Judge each: what the test expects of an entry is none, a list it holds the code to is one`;
  const h = host(COPY);
  assert.deepEqual(told(h), [SET, typed]);
  const sent = goesOut(h.review()).out.split(/^(?=dispatch )/m);
  const heard = sent.filter((text) => text.includes(SET) && text.includes(typed));
  assert.deepEqual(heard.map((text) => text.split(' ')[1]), ['specsmd-inferno-reviewer'], 'the contract reader alone');
  assert.deepEqual(told(host(DERIVES)), [SET]);
  assert.match(told(host(`${COPY}const AGAIN = new Set(["order.total", "order.sent_at"]);\n`))[1], /^ {2}typed: src\/a\.test\.ts:2, src\/a\.test\.ts:4 look by the words /);
  // The values of a fact are a set as well, where its criterion has the line. An open guard is told of beside a facts mark alone, as it was.
  const SAYS = `The page says how a parcel stands (facts: parcel = sent | lost; order.paid = yes | no) (\`${TEST}\` :: says it)`;
  assert.match(told(host("const WAYS = ['sent', 'lost'];\n", { more: [`${SAYS}\n${LINE}`] })).at(-1), /^ {2}typed: src\/a\.test\.ts:1 looks /);
  assert.deepEqual(told(host("const FORBIDDEN = ['note', 'door'];\nfor (const name of FORBIDDEN) assert.ok(!source.includes(name));\n")), [SET]);
  // A set without the line is the cross-check's to see, and a decision has none.
  assert.deepEqual(told(host(COPY, { line: '' })), []);
  assert.deepEqual(told(host(COPY, { line: '  Derived: by hand' })), []);
});

test('a later review hears of the set where its range holds the test, and each reader of a cut lens in its own share', () => {
  const h = host(COPY);
  const heard = (also) => told(h, also).length;
  assert.deepEqual([heard({ only: [2] }), heard({ only: [1] }), heard({ range: [TEST] }), heard({ range: ['src/a.ts'] })], [2, 0, 2, 0]);
  assert.match(told(h, { range: [TEST] })[0], / is a finding on a line of this range, ground: check$/);
  onRecord(h.tree, { findings: [finding()] });
  h.correct({ [TEST]: DERIVES });
  assert.ok(goesOut(h.review()).out.includes(SET.replace('is a finding', 'is a finding on a line of this range')));
});

test('the builder hears what the test of the set owes, and an old intent hears nothing', () => {
  const h = host(DERIVES);
  const lines = h.passed(h.send()).out.split('\n');
  const at = lines.findIndex((line) => line.startsWith('criterion 2 of a-one'));
  assert.match(lines[at], new RegExp(`^criterion 2 of a-one is over a set that mirrors the code: \`${COMMAND}\` prints it\\. Its test derives the set the same way each time it runs, down to the members behind each name, and holds no typed copy of it or of a part, so that a member added later joins by itself\\. Where that command does not run here .* say so in the notes of the hand-back$`));
  assert.ok(lines.slice(0, at).includes('paste this into the dispatch:'));
  assert.doesNotMatch(lines.join('\n'), /the shape of such a test/, 'the table of facts is another test');
  const old = host(COPY, { state: OLD_STATE });
  assert.deepEqual(told(old), []);
  assert.deepEqual(toBuilder(old.tree, intentOf(old), ['a-one'], { dispatchId: 'd-1', assignment: { ownership: { editable: EDITABLE } } }), []);
});

test('the set is what the criterion shows in code spans, or a fact with its values, and a copy holds half of it or more', () => {
  assert.deepEqual(setsOf(READS, []), [['total', 'paid', 'parcel', 'sent_at']], 'the path of its test is no member');
  assert.deepEqual(setsOf('The page says it (facts: `paid` = yes | no)', [{ name: 'paid', values: ['yes', 'no'] }]), [['yes', 'no']]);
  assert.deepEqual(setsOf('The page says it (facts: `paid` = yes | no; `parcel` = sent | lost)', []), [], 'the names of the facts are no set');
  assert.deepEqual(setsOf('The page reads `total`', []), []);
  const sets = [['total', 'paid', 'parcel', 'sent_at']];
  for (const text of ["['total', 'paid']", 'new Set(["total", "paid"])', "{ total: 'total', p: 'paid' }", "{'a': 'total', 'b': 'paid'}", "[['total' 12] ['paid' 13]]", "[['total', '12'], ['paid', 'yes']]", "[\n  ('total', 12),\n  ('paid', True),\n]", 'listOf("order.total", "order.paid")', "(\n  'total',\n  'paid',\n)", '[`total`, `paid`]']) assert.deepEqual(copiesIn(`\nconst A = ${text};`, sets), [2], text);
  for (const text of ["['total', 'door']", "['total']", "membersOf('total', order)", "{ a: 'totals', b: 'unpaid' }", "['total'], ['paid']", "[['12', 'total'], ['yes', 'paid']]", "{'total': 12, 'paid': True}", "['total' => 12, 'paid' => true]"]) assert.deepEqual(copiesIn(`const A = ${text};`, sets), [], text);
  assert.deepEqual(copiesIn("const A = ['total', 'paid'];", [['order.total', 'order.paid']]), [1], 'a name with its table in front');
  // Rows with no comma between them, and a deeper bracket behind them, are read in no time.
  const rows = `[${'["order" 1]\n'.repeat(190)}["last" (sum 1 2)]]`;
  const start = process.hrtime.bigint();
  assert.deepEqual(copiesIn(rows.repeat(20), sets), []);
  assert.ok(process.hrtime.bigint() - start < 2_000_000_000n, 'a table that ends otherwise hangs no review');
  assert.deepEqual(copiesIn("expect(row).toHaveProperty('id');", [['order.id', 'parcel.id']]), [], 'two that end alike are one');
  assert.deepEqual(copiesIn("const A = ['yes', 'maybe'];", [['yes', 'no']]), [], 'one of two is none');
});
