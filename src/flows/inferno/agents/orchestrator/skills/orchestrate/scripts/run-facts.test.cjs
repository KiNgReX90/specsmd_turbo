'use strict';

/**
 * A criterion over facts the code combines (run-facts.cjs): how its mark reads, which combinations no test names as its reviewer's dispatch says
 * them, what its builder is told, and the one owner a rule gets that came back in several files.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { NEW, OLD, SPEC, commit, finding, goesOut, linesOf, onRecord, shop } = require('./run-correction-fixture.cjs');
const { factFindings, factsIn, namedIn } = require('./run-facts.cjs');
const lib = require('./run-lib.cjs');
const { nextLines } = require('./run-review-ladder.cjs');
const { git, write } = require('./review-fixture.cjs');

const PAID = ['in full', 'in part', 'not paid', 'paid back', 'waived'];
const PARCEL = ['packed', 'sent', 'delivered', 'not delivered yet', 'lost', 'returned'];
const MARK = `(facts: paid = ${PAID.join(' | ')}; parcel = ${PARCEL.join(' | ')})`;
const CRITERION = `The page says how an order stands ${MARK}`;
const TEST = 'src/a.test.ts';
const EDITABLE = ['src/a.ts', 'src/b.ts', 'src/c.ts', TEST];
/** The table of a test over `parcels`, a row per combination, and the loop that reads it. */
const table = (parcels) => `const SAYS = {\n${PAID.flatMap((paid) => parcels.map((parcel) => `  '${paid} + ${parcel}': 'a sentence',\n`)).join('')}};\n`;
const MISSING = PAID.map((paid) => `${paid} + not delivered yet`);

/** The host of an item with `criteria`, whose test reads `text`. */
function host(text, { criteria = ['The page opens', CRITERION], ...options } = {}) {
  const h = shop({ spec: { criteria }, editable: EDITABLE, ...options });
  write(h.tree, TEST, text);
  commit(h.tree, 'the test of a-one\n\nItem: a-one');
  return h;
}
const contractOf = (result) => goesOut(result).out.split(/^(?=dispatch )/m).find((text) => /^dispatch specsmd-inferno-reviewer /.test(text));
const says = (text, words) => text.split('\n').filter((line) => line.startsWith(`  ${words}`));

test('the reviewer hears which combinations of two facts no test names, and what its mutant takes away', () => {
  const h = host(table(PARCEL.filter((one) => one !== 'not delivered yet')));
  const sent = contractOf(h.review());
  const [facts, ...more] = says(sent, 'facts of criterion');
  assert.equal(more.length, 0);
  assert.ok(facts.startsWith(`  facts of criterion 2: paid (${PAID.join(', ')}) by parcel (${PARCEL.join(', ')}) make 30 combinations. Hold each set to the code or the schema first. `), facts);
  assert.match(facts, /a list picked by hand is a finding, ground: check\. Your mutant for it takes one value out of one of these sets where the code gives it, and the test has to go red$/);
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
  quiet(host(table([]), { state: OLD }));
});

test('the table is read in the test a criterion names, else in every test the item owns, and a criterion a gate proves asks no mutant', () => {
  const two = '(facts: open = yes | no; paid = yes | no)';
  const rows = "it.each([\n  ['yes', 'yes'],\n  ['yes', 'no'],\n  ['no', 'yes'],\n  ['no', 'no'],\n])";
  const h = host(rows, { criteria: [`The bill says so in \`src/a2.test.ts\` ${two}`, `The bill is red ${two} (gate: verification.finalize)`], editable: [...EDITABLE, 'src/a2.test.ts'], files: { 'src/a2.test.ts': "it('yes, no')\n" } });
  const sent = contractOf(h.review());
  const facts = says(sent, 'facts of criterion');
  assert.deepEqual(facts.map((line) => / Your mutant /.test(line)), [true, false]);
  assert.deepEqual(says(sent, 'not named').map((line) => line.replace(/\. Each .*/, '')), ['  not named for criterion 1: src/a2.test.ts names 1 of the 4, and not yes + yes, no + yes and no + no']);
  fs.rmSync(path.join(h.tree, TEST));
  fs.rmSync(path.join(h.tree, 'src/a2.test.ts'));
  commit(h.tree, 'no test at all\n\nItem: a-one');
  assert.match(contractOf(h.review()), /^ {2}not named for criterion 1: no test file of the item names a combination\. Each /m);
});

test('a combination is named where its values stand behind each other in the order of the mark, and a longer value is no shorter one', () => {
  const [{ facts }] = factsIn(`\n## Acceptance Criteria\n\n- [ ] It says so (facts: paid = paid | not paid; parcel = sent | not sent | sent back)\n`);
  const named = (text) => [...namedIn(text, facts)];
  assert.deepEqual(named("'paid + sent', [\"not paid\", 'not  sent'], `Paid/sent back`"), ['paid + sent', 'not paid + not sent', 'paid + sent back']);
  assert.deepEqual(named("{ paid: 'paid', parcel: 'sent' },\n| not paid | sent back |\n[\n  'paid',\n  'not sent',\n]"), ['paid + sent', 'not paid + sent back', 'paid + not sent']);
  assert.deepEqual(named("const PAID = ['paid', 'not paid'];\nconst PARCEL = ['sent', 'not sent'];\n'sent + paid', 'unpaid + sent', 'paid + sentence', 'paid and sent'"), []);
  const three = factsIn('\n## Acceptance Criteria\n\n- a (facts: a = 1 | 2; b = x | y; c = on | off)\n')[0].facts;
  assert.deepEqual([...namedIn("[1, 'x', 'on'], [2, 'y'], [11, 'x', 'on'], [2, 'y', 'off']", three)], ['1 + x + on', '2 + y + off']);
});

test('plan lint holds a mark to its form, in a new intent alone', () => {
  const found = (...marks) => factFindings({ rules: '0.1.86' }, { id: 'a-one' }, `\n## Acceptance Criteria\n\n${marks.map((mark) => `- [ ] It says so ${mark}\n`).join('')}`)
    .map((line) => /^a-one: the facts mark of criterion (\d+) (.*): \(facts: <fact> = <value> \| <value>; <fact> = <value> \| <value>\)$/.exec(line).slice(1).join(' '));
  assert.deepEqual(found(MARK, `${MARK} (gate: npm test)`, `~~${MARK}~~`, 'and no mark'), []);
  assert.deepEqual(found('(facts: paid = yes | no)', '(facts: paid = yes; parcel = a | b)', '(facts: paid; parcel = a | b)', '(facts: = yes | no; parcel = a | b)',
    '(facts: a = x | y; A = x | y)', '(facts: a = x | X; b = x | y)', '(facts: a = x | y; b = x (old) | y)', '(facts: a = x | y', `${MARK} ${MARK}`), [
    '1 names fewer than two facts, which is no combination: leave the mark out', '2 gives paid one value, and a fact has two or more', '3 gives paid no values, and a fact has two or more',
    '4 names no fact before an =', '5 names A twice', '6 gives a the value X twice', '7 does not end, or holds a bracket', '8 does not end, or holds a bracket', '9 stands twice',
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
const OWNER = /^the correction of a-one gives the rule of criterion 2 one owner first: (.*) each combine paid and parcel, and a finding on that came back\. Move the rule to one place, /;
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

test('no owner is asked for one file, a first finding, a file that holds no such fact, a test, an item without the mark and an old intent', () => {
  const back = (also) => finding({ criterion: 'AC2 how an order stands', repeat: 'true', ...also });
  const none = (options) => {
    const result = ladder(cameBack(options));
    assert.match(result.out, /a-one/, result.all);
    assert.deepEqual(owners(result), [], result.all);
  };
  none({ quality: [] });
  none({ quality: [finding({ file: TEST, repeat: 'true' })] });
  none({ findings: [finding({ criterion: 'AC2 how an order stands' })], quality: [finding({ file: 'src/b.ts' })], misses: 1 });
  none({ criteria: ['The page opens', 'The page says how an order stands'] });
  none({ state: OLD });
  // One of them came back and the other is new: the rule is the same, however its path is written.
  assert.deepEqual(owners(ladder(cameBack({ findings: [back({ file: './src/a.ts' })], quality: [finding({ file: 'src/b.ts' })] }))), ['src/a.ts and src/b.ts']);
  // A file that combines nothing counts under the criterion over the facts alone.
  const plain = (quality) => {
    const h = cameBack({ findings: [back()], quality: [] });
    write(h.tree, 'src/b.ts', 'export const b = 1;\n');
    commit(h.tree, 'b combines nothing');
    onRecord(h.tree, { misses: 2, findings: quality ? [back()] : [back(), back({ file: 'src/b.ts', evidence: 'the other one' })], quality });
    return owners(ladder(h));
  };
  assert.deepEqual(plain([finding({ file: 'src/b.ts', repeat: 'true' })]), []);
  assert.deepEqual(plain(null), ['src/a.ts and src/b.ts']);
});

test('the builder hears with its first dispatch what the test of such a criterion has to be', () => {
  const h = shop({ spec: { criteria: ['The page opens', CRITERION] }, editable: EDITABLE });
  const sent = h.passed(h.send());
  const [line, ...more] = linesOf(sent, 'criterion 2 of a-one');
  assert.equal(more.length, 0);
  assert.ok(line.startsWith(`criterion 2 of a-one is over paid (${PAID.join(', ')}) by parcel (${PARCEL.join(', ')}), 30 combinations. Its test builds them from the whole set of each fact, `), line);
  assert.match(line, /It names each as <paid> \+ <parcel> beside its expected outcome, and is red on a combination without an outcome and on an outcome without a combination$/);
  assert.deepEqual(owners(sent), []);
  assert.notEqual(NEW, OLD);
  assert.ok(git(h.tree, ['show', `HEAD:${SPEC}`]).includes(MARK));
});
