'use strict';

/**
 * A criterion over facts the code combines (run-facts.cjs): how its mark reads, which combinations no test names as its reviewer's dispatch says
 * them, what its builder is told, and the one owner a rule gets that came back in several files.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { OLD, SPEC, commit, finding, goesOut, linesOf, onRecord, shop } = require('./run-correction-fixture.cjs');
const { factFindings, factsIn, namedIn, ownerLines, toBuilder, toReader } = require('./run-facts.cjs');
const lib = require('./run-lib.cjs');
const { nextLines } = require('./run-review-ladder.cjs');
const parts = require('./run-review-parts-fixture.cjs');
const { write } = require('./review-fixture.cjs');

const PAID = ['in full', 'in part', 'not paid', 'paid back', 'waived'];
const PARCEL = ['packed', 'sent', 'delivered', 'not delivered yet', 'lost', 'returned'];
const MARK = `(facts: paid = ${PAID.join(' | ')}; parcel = ${PARCEL.join(' | ')})`;
const CRITERION = `The page says how an order stands ${MARK}`;
const TEST = 'src/a.test.ts';
const EDITABLE = ['src/a.ts', 'src/b.ts', 'src/c.ts', TEST];
/** The table of a test over `parcels`, a row per combination, and the loop that reads it. */
const table = (parcels) => `const SAYS = {\n${PAID.flatMap((paid) => parcels.map((parcel) => `  '${paid} + ${parcel}': 'a sentence',\n`)).join('')}};\n`;
const MISSING = PAID.map((paid) => `${paid} + not delivered yet`);

/** An item that owns `src/a.ts`, `src/b.ts`, `src/c.ts` and its test. The host of one with `criteria`, whose test reads `text`. */
function host(text, { criteria = ['The page opens', CRITERION], ...options } = {}) {
  const h = shop({ spec: { criteria }, editable: EDITABLE, ...options });
  write(h.tree, TEST, text);
  commit(h.tree, 'the test of a-one\n\nItem: a-one');
  return h;
}
const contractOf = (result) => goesOut(result).out.split(/^(?=dispatch )/m).find((text) => /^dispatch specsmd-inferno-reviewer /.test(text));
const itemIn = (h) => lib.readLedger(h.tree).intents[0].items[0];
/** What the contract reader is told, as its dispatch asks for it: of a first review, unless `also` says otherwise. */
const told = (h, also = {}) => toReader(h.tree, { intent: lib.readLedger(h.tree).intents[0], item: itemIn(h) }, { changed: () => [TEST], ...also });
const says = (text, words) => text.split('\n').filter((line) => line.startsWith(`  ${words}`));

test('the reviewer hears which combinations of two facts no test names, and what its mutant takes away', () => {
  const h = host(table(PARCEL.filter((one) => one !== 'not delivered yet')));
  const sent = contractOf(h.review());
  const [facts, ...more] = says(sent, 'facts of criterion');
  assert.equal(more.length, 0);
  assert.ok(facts.startsWith(`  facts of criterion 2: paid (${PAID.join(', ')}) by parcel (${PARCEL.join(', ')}) make 30 combinations. Hold the sets to the code and the schema first: they are the inputs the code reads, `), facts);
  assert.match(facts, / an input they lack, a value one lacks, the absent and the failed one of a read among them, and a fact two sources answer where no sentence of the plan says which wins\. /);
  assert.match(facts, / records what the code reads on the real store, red on an input outside the sets: a list picked by hand and a read it does not see are findings, ground: check\. Your mutant for it takes one value out of one of these sets where the code gives it, and the test has to go red$/);
  assert.deepEqual(says(sent, 'not named'), [`  not named for criterion 2: ${TEST} names 25 of the 30, and not ${MISSING.slice(0, -1).join(', ')} and ${MISSING.at(-1)}. ` +
    'Each is a finding, ground: check, unless the test builds it and holds an outcome for it']);
  assert.doesNotMatch(h.review().out.split(/^(?=dispatch )/m).filter((text) => !/^dispatch specsmd-inferno-reviewer /.test(text)).join(''), /facts of criterion|not named for/, 'the contract reader alone');

  write(h.tree, TEST, table(PARCEL));
  commit(h.tree, 'the whole table\n\nItem: a-one');
  const whole = contractOf(h.review());
  assert.deepEqual([says(whole, 'facts of criterion').length, says(whole, 'not named').length], [1, 0]);
});

test('an item over a single fact or none, and an old intent, hear nothing of it', () => {
  const quiet = (h) => {
    assert.doesNotMatch(contractOf(h.review()), /combination|facts of/);
    assert.doesNotMatch(h.send('--why', 'one more').all, /combination/);
  };
  quiet(host(table(PARCEL), { criteria: ['The page opens', 'The page says how an order stands: packed, sent or delivered'] }));
  quiet(host(table(PARCEL), { criteria: ['The page opens', `The page prints \`${MARK}\` as it is`] }));
  quiet(host(table(PARCEL), { criteria: ['The page opens', 'The page says whether an order is paid (facts: paid = yes | no)'] }));
  quiet(host(table([]), { state: OLD }));
  const struck = host(table([]), { criteria: ['The page opens', `~~${CRITERION}~~ (struck)`] });
  assert.deepEqual(told(struck), []);
});

test('a later review hears of the table where its range holds it, of the inputs where it holds code, and proposes no mutant but on a line of it', () => {
  const partial = table(PARCEL.slice(1));
  const h = host(partial);
  onRecord(h.tree, { findings: [finding()] });
  h.correct({ 'src/a.ts': 'export const a = 3;\n' });
  const code = contractOf(h.review());
  assert.deepEqual(says(code, 'not named'), [], 'the record takes no finding on a file outside the range');
  assert.deepEqual(says(code, 'facts of criterion'), [`  facts of criterion 2: paid (${PAID.join(', ')}) by parcel (${PARCEL.join(', ')}) are the inputs the code reads for it. ` +
    'A line this range changes that reads another input for it, or gives one of these a value its set lacks, is a finding, ground: check. ' +
    'Where this range changes a line that gives one of these sets, your mutant takes a value out of it there, and the test has to go red']);

  const more = host(table(['packed']));
  onRecord(more.tree, { findings: [finding()] });
  more.correct({ [TEST]: partial });
  const sent = contractOf(more.review());
  assert.match(says(sent, 'facts of criterion')[0], /ground: check\. Where this range changes a line that gives one of these sets, your mutant takes a value out of it there, and the test has to go red$/);
  assert.match(says(sent, 'not named')[0], /: src\/a\.test\.ts names 25 of the 30, and not .*\. Each is a finding, on a file of this range, ground: check, unless the test builds it and holds an outcome for it$/);

  const own = () => ['src/a.ts', 'src/b.test.ts', SPEC, TEST];
  const lines = (range) => told(more, { changed: own, range }).length;
  assert.deepEqual([lines(['src/a.ts']), lines([TEST]), lines(['src/b.test.ts']), lines([SPEC]), lines(['src/other.ts'])], [1, 2, 0, 0, 0]);
});

test('a guard of the item that lists what may not be read or shown is named as not closed, once, to the reader of its file', () => {
  const open = `${table(PARCEL)}const FORBIDDEN = ['note', 'door'];\nfor (const name of FORBIDDEN) assert.ok(!source.includes(name));\n`;
  const h = host(open);
  const line = (text) => text.split('\n').findIndex((one) => one.startsWith('const FORBIDDEN')) + 1;
  const sent = contractOf(h.review());
  assert.deepEqual(says(sent, 'not closed'), [`  not closed: ${TEST}:${line(open)} and ${TEST}:${line(open) + 1} look by the words like a list of what the code may not read or show. ` +
    'Judge each: such a list never ends, so a guard names what may and is red on anything else. One that is such a list is a finding, ground: check']);
  const guards = (also) => says(told(h, also).join('\n'), 'not closed').length;
  assert.deepEqual([guards(), guards({ share: [TEST], only: [] }), guards({ share: ['src/a.ts'] }), guards({ range: [TEST] }), guards({ range: [SPEC] }), guards({ changed: () => [] })], [1, 1, 0, 1, 0, 0]);
  write(h.tree, TEST, `${table(PARCEL)}const MAY = ['order', 'parcel'];\nassert.deepEqual(reads.filter((name) => !MAY.includes(name)), []);\n`);
  commit(h.tree, 'a closed guard\n\nItem: a-one');
  assert.deepEqual(says(contractOf(h.review()), 'not closed'), []);
  // An item without the mark is read as it was.
  assert.doesNotMatch(contractOf(host(open, { criteria: ['The page opens', 'The page says how an order stands'] }).review()), /^ {2}not closed: /m);
});

test('each reader of a cut lens hears of the criterion and of the guard in its own share', () => {
  const [cart, mail, name] = parts.CRITERIA;
  const h = parts.shop({
    spec: { criteria: [`${cart} ${MARK}`, mail, name] },
    built: { [parts.MAIL_TEST]: `const FORBIDDEN = ['note', 'door'];\n${parts.rows('of', 20)}` },
  });
  const heard = h.print().contract.map(({ lines, paths }) => [paths.includes(parts.CART_TEST) ? 'cart' : 'mail', ['facts of', 'not named', 'not closed'].filter((words) => lines.some((line) => line.startsWith(`  ${words}`)))]);
  assert.deepEqual(Object.fromEntries(heard), { cart: ['facts of', 'not named'], mail: ['not closed'] });
});

test('a cut lens, a set of files without end and a product without end', () => {
  const h = host(table([]));
  assert.deepEqual(told(h, { only: [1] }), []);
  const [, all] = told(h, { only: [2] });
  assert.match(all, /names 0 of the 30, and not (?:[^,]+, ){19}[^,]+ and 10 more\. Each is a finding, ground/);
  const files = ['one', 'two', 'three', 'four', 'five', 'six', 'seven'].map((name) => `src/${name}.test.ts`);
  for (const file of files) write(h.tree, file, "it('opens')\n");
  commit(h.tree, 'seven tests');
  assert.match(told(h, { changed: () => files })[1], /: src\/one\.test\.ts, .*src\/five\.test\.ts and 2 more name 0 of the 30, /);
  // A test the item never changed is not the one it owes, whoever owns it, and neither is a file that is gone or no test.
  assert.match(told(h, { changed: () => ['src/a.ts', 'src/gone.test.ts'] })[1], /^ {2}not named for criterion 2: no test of the item was found that names a combination\. That is a finding, ground: check, unless the test builds them all$/);

  const many = (name) => `${name} = ${Array.from({ length: 50 }, (_, index) => `${name}${index}`).join(' | ')}`;
  const wide = host(table([]), { criteria: [`It says so (facts: ${many('a')}; ${many('b')})`] });
  const [sets, none] = told(wide);
  assert.match(sets, / make more than 2000 combinations\. /);
  assert.equal(none, '  not held for criterion 1: its combinations are too many to name here. See yourself that its test builds them all');
});

test('the table is read in the test a criterion names, else in every test the item owns, and a criterion a gate proves asks no mutant', () => {
  const two = '(facts: open = yes | no; paid = yes | no)';
  const rows = "it.each([\n  ['yes', 'yes'],\n  ['yes', 'no'],\n  ['no', 'yes'],\n  ['no', 'no'],\n])";
  const h = host(rows, { criteria: [`The bill says so in \`src/a2.test.ts\` ${two}`, `The bill is red ${two} (gate: verification.finalize)`, `The bill is right ${two} (proof: external)`], editable: [...EDITABLE, 'src/a2.test.ts'], files: { 'src/a2.test.ts': "it('yes, no')\n" } });
  const sent = contractOf(h.review());
  const facts = says(sent, 'facts of criterion');
  assert.deepEqual(facts.map((line) => / Your mutant /.test(line)), [true, false, false]);
  assert.deepEqual(says(sent, 'not named').map((line) => line.replace(/\. Each .*/, '')), ['  not named for criterion 1: src/a2.test.ts names 1 of the 4, and not yes + yes, no + yes and no + no']);
  fs.rmSync(path.join(h.tree, TEST));
  fs.rmSync(path.join(h.tree, 'src/a2.test.ts'));
  commit(h.tree, 'no test at all\n\nItem: a-one');
  assert.match(contractOf(h.review()), /^ {2}not named for criterion 1: no test of the item was found that names a combination\. That /m);
  // The test a criterion names is read whatever its ending is.
  const other = host('', { criteria: [`The bill says so in \`src/BillTest.kt\` ${two}`], files: { 'src/BillTest.kt': rows } });
  assert.equal(told(other, { changed: () => [] }).length, 1);
});

test('a combination is named where its values stand behind each other in the order of the mark, and a longer value is no shorter one', () => {
  const [{ facts }] = factsIn(`\n## Acceptance Criteria\n\n- [ ] It says so (facts: paid = paid | not paid; parcel = sent | not sent | sent back)\n`);
  const named = (text) => [...namedIn(text, facts)];
  assert.deepEqual(named("[\"not paid\", 'not  sent'], `Paid/sent back`"), ['not paid + not sent', 'paid + sent back']);
  assert.deepEqual(named("{ paid: 'paid', parcel: 'sent' },\n| not paid | sent back |\n[\n  'paid',\n  'not sent',\n]"), ['paid + sent', 'not paid + sent back', 'paid + not sent']);
  assert.deepEqual(named("const PAID = ['paid', 'not paid'];\nconst PARCEL = ['sent', 'not sent'];\n'sent + paid', 'unpaid + sent', 'paid + sentence', 'paid and sent'"), []);
  const three = factsIn('\n## Acceptance Criteria\n\n- a (facts: a = 1 | 2; b = x | y; c = on | off)\n')[0].facts;
  assert.deepEqual([...namedIn("[1, 'x', 'on'], [2, 'y'], [11, 'x', 'on'], [2, 'y', 'off']", three)], ['1 + x + on', '2 + y + off']);
  // A mark is read as it is meant, and so is the name of a fact in the code.
  const [loose] = factsIn('\r\n## Acceptance Criteria\r\n\r\n- [ ] It says so (facts: `order  paid` = "yes" | `no`; parcel = not   sent | sent)\r\n');
  assert.deepEqual(loose.facts, [{ name: 'order paid', values: ['yes', 'no'] }, { name: 'parcel', values: ['not sent', 'sent'] }]);
  assert.deepEqual([...namedIn("{ parcel: 'sent', orderPaid: 'yes' }, { no: 1 }", [loose.facts[1], loose.facts[0]])], ['sent + yes']);
  // The name of a stored column: whole, as one word, or the column alone.
  const columns = factsIn('\n## Acceptance Criteria\n\n- It says so (facts: order.paid = yes | no; parcel.status = sent | absent)\n')[0].facts;
  for (const row of ["{ paid: 'yes', status: 'sent', says: 'a' }", "{ orderPaid: 'yes', parcelStatus: 'sent' }", "{ 'order.paid': 'yes', 'parcel.status': 'sent' }", "{ order_paid: 'yes', parcel_status: 'sent' }"]) {
    assert.deepEqual([...namedIn(row, columns)], ['yes + sent'], row);
  }
  assert.deepEqual([...namedIn("{ paid: 'yes', stock: 'sent' }", columns)], []);
});

test('an outcome that reads as a value is never taken for the next row', () => {
  const [{ facts }] = factsIn('\n## Acceptance Criteria\n\n- It says so (facts: open = yes | no; paid = yes | no)\n');
  const three = ['yes + yes', 'yes + no', 'no + yes'];
  for (const text of [
    "{\n  'yes + yes': 'no',\n  'yes + no': 'no',\n  'no + yes': 'yes',\n}",
    "it.each([['yes', 'yes', 'no'], ['yes', 'no', 'no'], ['no', 'yes', 'yes']])",
    "[{ open: 'yes', paid: 'yes', says: 'no' }, { open: 'yes', paid: 'no', says: 'no' }, { open: 'no', paid: 'yes', says: 'yes' }]",
    '| open | paid | says |\n| --- | --- | --- |\n| yes | yes | no |\n| yes | no | no |\n| no | yes | yes |\r\n',
    // One written out in a comment or a title says nothing of the rows beside it.
    "// as yes + yes\nit.each([\n  ['yes', 'yes', 'no'],\n  ['yes', 'no', 'no'],\n  ['no', 'yes', 'yes'],\n])",
  ]) assert.deepEqual([...namedIn(text, facts)], three, text);
});

test('plan lint holds a mark to its form, in a new intent alone', () => {
  const found = (...marks) => factFindings({ rules: '0.1.86' }, { id: 'a-one' }, `\n## Acceptance Criteria\n\n${marks.map((mark) => `- [ ] It says so ${mark}\n`).join('')}`)
    .map((line) => /^a-one: the facts mark of criterion (\d+) (.*): \(facts: <fact> = <value> \| <value>; <fact> = <value> \| <value>\)$/.exec(line).slice(1).join(' '));
  assert.deepEqual(found(MARK, `${MARK} (gate: npm test)`, 'and no mark'), []);
  assert.deepEqual(found('(facts: paid = yes | no)', '(facts: paid = yes; parcel = a | b)', '(facts: paid; parcel = a | b)', '(facts: = yes | no; parcel = a | b)',
    '(facts: a = x | y; A = x | y)', '(facts: a = x | X; b = x | y)', '(facts: a = x | y; b = x (old) | y)', '(facts: a = x | y', `${MARK} ${MARK}`,
    '( facts: a = x | y; b = x | y)', '(fact: a = x | y; b = x | y)', '(facts a = x | y; b = x | y)', '(facts of the page, as they are)'), [
    '1 names fewer than two facts, which is no combination: leave the mark out', '2 gives paid one value, and a fact has two or more', '3 gives paid no values, and a fact has two or more',
    '4 names no fact before an =', '5 names A twice', '6 gives a the value X twice', '7 does not end, or holds a bracket', '8 does not end, or holds a bracket', '9 stands twice',
    ...[10, 11, 12].map((n) => `${n} is spelled another way, and nothing reads it`),
  ]);
  assert.deepEqual(factFindings({ rules: 'old' }, { id: 'a-one' }, '\n## Acceptance Criteria\n\n- [ ] x (facts: a = b)\n'), []);
});

const COMBINES = (name) => `export const ${name} = (order) => (order.isPaid ? say(order.parcel) : 'x');\n`;
const SPREAD = { 'src/a.ts': COMBINES('a'), 'src/b.ts': COMBINES('b'), 'src/c.ts': COMBINES('c') };
/** The host of a rule that stands in three files, with a review on record that holds `findings`, and `quality` of the other lens. */
function cameBack({ findings = [finding({ criterion: 'AC2 how an order stands', repeat: 'true' })], quality = [finding({ file: 'src/b.ts', repeat: 'true' }), finding({ file: 'src/c.ts', repeat: 'true' })], misses = 2, ...options } = {}) {
  const h = host(table(PARCEL), options);
  for (const [file, text] of Object.entries(SPREAD)) write(h.tree, file, text);
  commit(h.tree, 'the pages\n\nItem: a-one');
  onRecord(h.tree, { misses, findings, quality });
  return h;
}
const OWNER = /^the correction of a-one gives the rule of criterion 2 one owner first: (.*) each name paid and parcel, and a finding on that came back\. Where they decide over these facts, move the rule to one place, /;
const owners = (result) => linesOf(result, 'the correction').map((line) => (OWNER.exec(line) || [])[1]).filter(Boolean);
/** The ladder's lines of a-one, as frontier and its review print them. */
const ladder = (h) => {
  const out = nextLines(h.tree, 'alpha', lib.readLedger(h.tree).intents[0].items[0], {}).join('\n');
  return { out, all: out };
};

test('a repeat whose findings name three files that combine the same facts gets one owner before its fix, at the ladder and with the dispatch', () => {
  const h = cameBack();
  assert.deepEqual(owners(ladder(h)), ['src/a.ts, src/b.ts and src/c.ts'], ladder(h).all);
  h.decide();
  const sent = h.passed(h.send());
  assert.deepEqual(owners(sent), ['src/a.ts, src/b.ts and src/c.ts']);
  assert.ok(sent.out.indexOf('paste this into the dispatch:') < sent.out.indexOf('one owner first'), sent.out);
  assert.equal(linesOf(sent, 'criterion 2 of a-one').length, 1);
});

test('no owner is asked for one file, a first finding, a rule that did not come back itself, an item without the mark and an old intent', () => {
  const back = (also) => finding({ criterion: 'AC2 how an order stands', repeat: 'true', ...also });
  const ownersOf = (options) => {
    const result = ladder(cameBack(options));
    assert.match(result.out, /a-one/, result.all);
    return owners(result);
  };
  const none = (options) => assert.deepEqual(ownersOf(options), []);
  none({ quality: [] });
  none({ findings: [finding({ criterion: 'AC2 how an order stands' })], quality: [finding({ file: 'src/b.ts' })], misses: 1 });
  none({ criteria: ['The page opens', 'The page says how an order stands'] });
  none({ state: OLD });
  // One of them came back and the other is new: the rule is the same, however its path is written.
  assert.deepEqual(ownersOf({ findings: [back({ file: './src/a.ts' })], quality: [finding({ file: 'src/b.ts' })] }), ['src/a.ts and src/b.ts']);
  // What came back is another criterion, in a file that combines them too, or in one that does not.
  const fresh = [finding({ criterion: 'AC2 how an order stands' }), finding({ criterion: 'AC2 how an order stands', file: 'src/b.ts' })];
  none({ findings: [...fresh, finding({ criterion: 'AC1 the page opens', file: 'src/c.ts', repeat: 'true' })], quality: [] });
  const { criterion, ...unnumbered } = finding({ id: 'Q1', check: 'security', file: 'src/d.ts', repeat: 'true' });
  assert.ok(criterion);
  none({ findings: fresh, quality: [unnumbered], files: { 'src/d.ts': 'export const d = 1;\n' } });
  assert.deepEqual(ownersOf({ findings: fresh, quality: [{ ...unnumbered, file: 'src/c.ts' }] }), ['src/a.ts, src/b.ts and src/c.ts']);
});

test('a file counts where it holds each fact as a word of its own, or where a finding on the criterion names it', () => {
  const back = (also) => finding({ criterion: 'AC2 how an order stands', repeat: 'true', ...also });
  const other = (file) => finding({ file, evidence: 'the other one', repeat: 'true' });
  /** The owners asked for where `b` reads `text`, or is gone for null, and `findings` stand beside the one on `a`. */
  const beside = (text, findings, quality = []) => {
    const h = cameBack({ findings: [back()], quality: [] });
    if (text === null) fs.rmSync(path.join(h.tree, 'src/b.ts'));
    else write(h.tree, 'src/b.ts', text);
    write(h.tree, 'src/orders/paid.ts', 'export const parcel = 1;\n');
    commit(h.tree, 'b as it is now');
    onRecord(h.tree, { misses: 2, findings: [back(), ...findings], quality });
    return { h, owners: owners(ladder(h)) };
  };
  const plain = 'export const b = 1;\n';
  assert.deepEqual(beside(plain, [], [other('src/b.ts')]).owners, []);
  assert.deepEqual(beside(plain, [back({ file: 'src/b.ts', evidence: 'the other one' })]).owners, ['src/a.ts and src/b.ts']);
  assert.deepEqual(beside('const b = (order) => order.paid_at && PARCEL_STATES;\n', [], [other('src/b.ts')]).owners, ['src/a.ts and src/b.ts']);
  for (const text of ['const b = (order) => order.isPaid;\n', 'const b = unpaid && parcelled;\n']) assert.deepEqual(beside(text, [], [other('src/b.ts')]).owners, [], text);
  // Of a stored column the column alone counts, unless two tables have one of that name.
  const columns = (one, two) => {
    const h = cameBack({ criteria: ['The page opens', `The page says how an order stands (facts: ${one} = yes | no; ${two} = yes | no)`], quality: [] });
    write(h.tree, 'src/b.ts', `export const b = ({ ${one.split('.')[1]} }, { ${two.split('.')[1]}: other }) => say(other);\n`);
    commit(h.tree, 'b as it is now');
    onRecord(h.tree, { misses: 2, findings: [back()], quality: [other('src/b.ts')] });
    return linesOf(ladder(h), 'the correction').filter((line) => line.includes(`src/a.ts and src/b.ts each name ${one} and ${two}, `)).length;
  };
  assert.deepEqual([columns('order.paid', 'parcel.status'), columns('order.id', 'parcel.id')], [1, 0]);
  // Neither a file that is gone, a folder, a test nor the plan combines a fact.
  assert.deepEqual(beside(null, [back({ file: 'src/b.ts', evidence: 'the other one' })]).owners, []);
  for (const file of ['src/orders', TEST, SPEC]) assert.deepEqual(beside(plain, [back({ file, evidence: 'the other one' })]).owners, [], file);
  // A struck finding asks for nothing.
  const { h } = beside(plain, [back({ file: 'src/b.ts', evidence: 'the other one' })]);
  const item = itemIn(h);
  assert.equal(ownerLines(h.tree, 'alpha', item).length, 1);
  assert.deepEqual(ownerLines(h.tree, 'alpha', { ...item, cause: { struck: [{ finding: 'AC2 how an order stands src/b.ts:1', reason: 'no criterion asks it' }] } }), []);
});

test('a file of the rule that the dispatch does not own comes with the call that grants it', () => {
  const h = cameBack({ editable: ['src/a.ts', 'src/c.ts', TEST] });
  h.decide();
  const sent = h.passed(h.send());
  assert.match(sent.out, /^src\/b\.ts is not its own: grant each that has to change, run\.cjs grant \S+ --path '?<file>'? --tree /m, sent.out);
  assert.doesNotMatch(cameBack().at(['frontier', 'alpha']).out, /is not its own/);
});

test('the builder hears with its first dispatch what the test of such a criterion has to be', () => {
  const h = shop({ spec: { criteria: ['The page opens', CRITERION] }, editable: EDITABLE });
  const sent = h.passed(h.send());
  const [line, ...more] = linesOf(sent, 'criterion 2 of a-one');
  assert.equal(more.length, 0);
  assert.ok(line.startsWith(`criterion 2 of a-one is over paid (${PAID.join(', ')}) by parcel (${PARCEL.join(', ')}), 30 combinations. These are the inputs the code reads, each stored column, file or call with its absent and its failed value, `), line);
  assert.match(line, /It names each as <paid> \+ <parcel> beside its expected outcome, and is red on a combination without an outcome and on an outcome without a combination\. It runs on the real store with every read recorded, and is red on a read of anything else, which it names\. A read fails there by a real cause, as a dropped table, a closed handle, a file that is gone or, for one column alone, a column a migration has not added yet, and never by a double of the store$/);
  const [, example] = /^the shape of such a test, to write in the language of this repo: (.*)$/m.exec(sent.out);
  assert.equal(typeof require(example).problemsOf, 'function');
  assert.deepEqual(owners(sent), []);
  assert.doesNotMatch(sent.out, /is not its own/);
  // A batch hears it of each of its items.
  const intent = lib.readLedger(h.tree).intents[0];
  const record = { dispatchId: 'd-1', assignment: { ownership: { editable: EDITABLE } } };
  const [head, ...batch] = toBuilder(h.tree, { ...intent, items: [intent.items[0], intent.items[0]] }, ['a-one'], record);
  assert.deepEqual([head, batch.length], ['paste this into the dispatch:', 3]);
});
