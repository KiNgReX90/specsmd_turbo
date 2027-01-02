'use strict';

/**
 * What is said of the lines of a closed set that wait on a run (run-owed-say.cjs): to each reader, to the builder and to the intent
 * review, and where a clean review, its landing and the next builder wait on them. The refusal of the record is in run-owed-runs.test.cjs.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { BUILT, CUT, HAS, REVIEW, UPPER, expects, handedBack, item, lines, owing, passed, shop, signed, within, wrote } = require('./run-owed-runs-fixture.cjs');
const { OLD, SPEC, commit, goesOut } = require('./run-correction-fixture.cjs');
const { dispatches } = require('./run-review-items-fixture.cjs');
const { CHECK } = require('./run-review-mutants-fixture.cjs');
const { git, write } = require('./review-fixture.cjs');
const lib = require('./run-lib.cjs');
const { runsRefusal, toBuilder, toIntentReview, toReader } = require('./run-owed-say.cjs');

const intentOf = (tree) => lib.readLedger(tree).intents[0];
/** The review of `h` up to its clean record, its runs gone first. */
function recorded(h) {
  if (within(h, (tree) => runsRefusal(tree, { intent: intentOf(tree), item: intentOf(tree).items[0], config: lib.readConfig(tree) }))) passed(h.review('--run-owed'));
  goesOut(h.review());
  wrote(h.tree);
  return passed(h.review(...signed()));
}
const BY_A_RUN = '  by a run: each line of the closed form has a run or stands among the owed runs; one that was only read is a finding, ground: check';
const ANY = 'whether the command is red because that line broke: one that any change turns red, as a diff, a hash or a syntax check, proves nothing';
const JUDGE = `  judge of each owed run whether its break breaks the line it says, and ${ANY.replace('the command', 'its command')}. Where either is not so, that is a finding, ground: check, and carries no owed_run`;

// --- to the readers ----------------------------------------------------------------------------------------------

test('a line that ran is printed with its log and its break, and only the contract reader judges what no script sees', () => {
  const h = handedBack({ owes: [CUT, { ...UPPER, test: 'no-such-command x' }] });
  passed(h.review('--run-owed'), 3);
  const sent = goesOut(h.review());
  const [contract, quality, breaker] = dispatches(sent.out);
  const ran = contract.find((line) => line.startsWith('  owed run 1'));
  assert.match(ran, /^ {2}owed run 1 ran: a name of more than 30 letters is cut, log \S+ \| src\/a\.ts:3 cut = 30 to cut = 60 \| node checks\/has\.test\.cjs checks\/cut\.expect$/);
  assert.ok(contract.includes('  owed run 2: a name keeps its capitals | src/a.ts:4 upper = false to upper = true | no-such-command x'), contract.join('\n'));
  assert.deepEqual([BY_A_RUN, JUDGE].map((line) => contract.includes(line)), [true, true], contract.join('\n'));
  for (const other of [quality, breaker]) {
    assert.ok(other.includes(ran), other.join('\n'));
    assert.deepEqual([BY_A_RUN, JUDGE].map((line) => other.includes(line)), [false, false]);
  }
});

test('a plain check is told as one, with its exit alone for a verdict, to each who judges or builds the line', () => {
  const h = handedBack({ owes: [{ ...CUT, test: 'git diff --quiet', check: true }] });
  const told = (result) => lines(result, 'owed run 1').map((line) => line.split(' | ').slice(1, 4));
  const plain = ['src/a.ts:3 cut = 30 to cut = 60', 'git diff --quiet'];
  for (const line of told(goesOut(h.review()))) assert.deepEqual(line, [...plain, 'check']);
  assert.deepEqual(within(h, (tree) => toBuilder(tree, intentOf(tree), ['a-one'], 'x'))[1].split(' | ').slice(3), ['check: it never ran']);
  passed(h.review('--run-owed'));
  for (const line of told(goesOut(h.review()))) assert.deepEqual(line, [...plain, 'check']);
});

test('with every line run no finding is asked to carry the key, and of a cut lens the first reader alone judges', () => {
  const h = handedBack();
  passed(h.review('--run-owed'));
  within(h, (tree) => {
    const intent = intentOf(tree);
    const given = (first) => toReader(tree, { intent, item: intent.items[0] }, 'contract', first).lines;
    assert.equal(given(true).filter((line) => line.startsWith('  an owed run is no finding')).length, 0);
    assert.deepEqual(given(true).slice(-2), [BY_A_RUN, JUDGE]);
    assert.equal(given(false).length, 2, 'the two lines themselves');
  });
});

test('a closed list and the set of a cause ask for runs as a form does, and an item with none of them is not asked', () => {
  const h = shop({ editable: ['src/**'] });
  const asks = (also = {}) => within(h, (tree) => {
    const intent = intentOf(tree);
    return toReader(tree, { intent, item: { ...intent.items[0], ...also } }, 'contract', true).lines;
  });
  assert.deepEqual(asks(), []);
  write(h.tree, SPEC, `${fs.readFileSync(path.join(h.tree, SPEC), 'utf8')}\n## Closed list\n\n- "a carrier": its name\n`);
  commit(h.tree, 'the list of a-one');
  assert.deepEqual(asks(), [BY_A_RUN.replace('form', 'list')]);
  assert.deepEqual(asks({ cause: { change: 'every way in' } }), [BY_A_RUN.replace('form', 'list and set of the cause')]);
});

test('one reader over two items gets the lines of each under its own item', () => {
  const two = { ...CUT, item: 'a-two', says: 'the other line', file: 'docs/b.md', line: 1, find: 'docs', replace: 'gone', test: `node checks/has.test.cjs checks/docs.expect` };
  const h = shop({ spec: { form: {} }, editable: ['src/a.ts', 'checks/**'], files: { [HAS]: CHECK } });
  const sent = passed(h.at(['dispatch-log', 'alpha', '--items', 'a-one,a-two', '--tier', 'strong', '--agent', 'specsmd-inferno-builder']));
  const [, id] = /^dispatch (\S+)$/m.exec(sent.out);
  const built = { ...BUILT, 'docs/b.md': 'docs of two\n' };
  for (const [file, body] of Object.entries(built)) write(h.tree, file, body);
  passed(h.accept(id, Object.keys(built), ...owing(CUT, UPPER, two)));
  commit(h.tree, 'both built\n\nItem: a-one\nItem: a-two');
  const joint = passed(h.at(['review', '--items', 'a-one,a-two']), 3);
  const [contract] = dispatches(joint.out);
  const at = (words) => contract.findIndex((line) => line.startsWith(words));
  assert.ok(at('  item a-one') < at(`  owed run 1: ${CUT.says}`) && at(`  owed run 2: ${UPPER.says}`) < at('  item a-two') && at('  item a-two') < at('  owed run 1: the other line'), contract.join('\n'));
});

// --- a clean review that waits -----------------------------------------------------------------------------------

test('a fix goes on record with lines open', () => {
  const h = handedBack();
  goesOut(h.review());
  wrote(h.tree, { contract: 'item: a-one\nverdict: fix\nfiles: [src/a.ts]\nfindings:\n  - criterion: 1\n    file: src/a.ts\n    line: 1\n    evidence: the page shows no name\n    fix: show it\n    severity: major\n    ground: check\n' });
  passed(h.review(...signed()), 2);
  assert.deepEqual([item(h).review, Number(item(h).review_misses)], ['fix', 1]);
});

test('a clean review that stands waits on a line that came after it, and so does its landing', () => {
  const h = handedBack({ owes: null });
  recorded(h);
  passed(h.accept(h.first.id, Object.keys(BUILT), ...owing(CUT)));
  const owed = passed(h.review('--json'), 3);
  assert.match(owed.out, /"owed": ?"runs"/);
  const said = passed(h.review(), 3);
  assert.match(said.out, /^owed runs for a-one: 1 line has no run that stands, so it is not clean\n {2}owed run 1: .*, it never ran\nrun run\.cjs review --item a-one --run-owed --detach --tree \S+, then \S.*\nthen run\.cjs review --item a-one --tree \S+$/m);
  const landing = h.at(['integrate', '--item', 'a-one']);
  assert.notEqual(landing.code, 0);
  assert.match(landing.all, /a-one: a line of its closed set has no run that stands, run run\.cjs review --item a-one --run-owed --detach --tree /);
  passed(h.review('--run-owed'));
  assert.match(passed(h.review()).out, /^review a-one clean for the current files/m);
});

test('a run that read a file of another item is asked again when that moved, until its own item landed', () => {
  const h = handedBack({ owes: [{ ...CUT, test: `grep -q docs docs/b.md && ${CUT.test}` }] });
  recorded(h);
  write(h.tree, 'docs/b.md', 'docs of another\n');
  commit(h.tree, 'another item');
  assert.match(passed(h.review(), 3).out, /^ {2}owed run 1: .*, docs\/b\.md changed since it ran$/m);
  const ledger = path.join(h.tree, '.specs-inferno/state.yaml');
  write(h.tree, '.specs-inferno/state.yaml', fs.readFileSync(ledger, 'utf8').replace('        status: pending\n        review: clean', '        status: completed\n        review: clean'));
  commit(h.tree, 'a-one landed');
  assert.match(passed(h.review()).out, /^review a-one clean for the current files/m);
});

test('a correction of minor findings that moved what a line read settles once the line ran again', () => {
  const h = handedBack();
  passed(h.review('--run-owed'));
  goesOut(h.review());
  wrote(h.tree, { contract: 'item: a-one\nverdict: fix\nfiles: [src/a.ts]\nfindings:\n  - criterion: 1\n    file: src/a.ts\n    line: 1\n    evidence: a word is spelt wrong\n    fix: spell it right\n    severity: minor\n' });
  passed(h.review(...signed()), 2);
  h.correct({ 'src/a.ts': `${BUILT['src/a.ts']}// spelt right\n` });
  passed(h.at(['verify-item', 'a-one']));
  const waits = passed(h.review(), 3);
  assert.match(waits.out, /^ {2}owed run 1: .*, src\/a\.ts changed since it ran$/m);
  assert.equal(item(h).review, 'fix', 'nothing is settled');
  passed(h.review('--run-owed'));
  passed(h.review());
  assert.equal(item(h).review, 'settled');
});

// --- the builder ------------------------------------------------------------------------------------------------

test('a line that does not hold lets its builder out without a word, who gets its log, and the files of the readers stay for their record', () => {
  const h = handedBack({ owes: [{ ...CUT, test: expects('shown') }] });
  goesOut(h.review());
  const held = h.send();
  assert.match(held.all, /REVIEW_UNRECORDED/, 'a line that never ran opens nothing');
  wrote(h.tree);
  passed(h.review(...signed()), 3);
  passed(h.review('--run-owed'), 2);
  const refused = passed(h.review(...signed()), 3);
  assert.match(refused.out, /^ {2}owed run 1: .*, its test stayed green on the break \(log \S+\)\na line that does not hold is its builder's to correct.*: run\.cjs dispatch-log alpha --item a-one /m);
  const sent = passed(h.send());
  assert.match(sent.out, /^paste this into the dispatch:\nowed run 1 of a-one: a name of more than 30 letters is cut \| src\/a\.ts:3 cut = 30 to cut = 60 \| \S.*: its test stayed green on the break \(log \S+\)$/m);
  const [, id] = /^dispatch (\S+)$/m.exec(sent.out);
  write(h.tree, 'checks/shown.expect', `${BUILT['checks/shown.expect']}src/a.ts cut = 30\n`);
  passed(h.accept(id, ['checks/shown.expect']));
  // By its path, as a correction is committed: the files of the readers wait beside it.
  git(h.tree, ['commit', '-qm', 'the check holds the cut\n\nItem: a-one', '--', 'checks/shown.expect']);
  passed(h.review('--run-owed'));
  const late = passed(h.review(...signed()), 3);
  assert.match(late.out, /^review a-one clean, recorded at \S+ \(.*, 0 misses\)$/m);
  assert.match(late.out, /^then run\.cjs review --item a-one --tree \S+: the item changed after its reviewer read it at /m, 'and the correction owes its delta');
  assert.equal(item(h).review, 'clean');
  assert.match(goesOut(h.review()).out, /^review owed for a-one: /m);
});

test('a command that is red on the code lets its builder out too, since its log may show the fault is the code\'s', () => {
  const h = handedBack({ owes: [{ ...CUT, test: expects('wrong') }], built: { 'checks/wrong.expect': 'src/a.ts cut = never\n' } });
  goesOut(h.review());
  passed(h.review('--run-owed'), 3);
  assert.match(passed(h.send()).out, /^owed run 1 of a-one: .*: it is red on the code as it stands \(log \S+\), yours to correct only where that shows a fault of the code or of the test$/m);
});

test('a builder of an item with a closed set is told to hand back what it cannot run, and how its accept takes that', () => {
  const h = handedBack({ owes: null });
  const sent = passed(h.send());
  const told = lines(sent, 'each line of the closed form of a-one is closed by a run, red on a planted break and green on the code, never by reading. ');
  assert.equal(told.length, 1, sent.out);
  const [, id] = /^dispatch (\S+)$/m.exec(sent.out);
  const [call] = lines(sent, `its accept takes those: run.cjs accept-dispatch ${id} --changed-paths '<changed_files as JSON>' --owed-runs '[{"item":"a-one","says":"<the line of the set>",`);
  assert.ok(call, sent.out);
  const plain = shop({ editable: ['src/**'] });
  assert.doesNotMatch(passed(plain.send()).out, /owed|by a run/);
});

// --- the intent review ------------------------------------------------------------------------------------------

test('a break that no contract reader of the item saw goes to the intent review, and one that a record read does not', () => {
  const h = handedBack();
  recorded(h);
  const unseen = () => within(h, (tree) => toIntentReview(tree, 'alpha'));
  assert.deepEqual(unseen(), []);
  passed(h.accept(h.first.id, Object.keys(BUILT), ...owing({ ...CUT, replace: 'cut = 90' })));
  assert.deepEqual(unseen(), [], 'nothing is said of one that never ran');
  passed(h.review('--run-owed'));
  const said = `  owed run 1 of a-one ran: ${CUT.says} | src/a.ts:3 cut = 30 to cut = 90 | ${CUT.test}: judge whether that break breaks the line, and ${ANY}`;
  assert.deepEqual(unseen(), [said]);
  write(h.tree, '.specs-inferno/intents/alpha/scan.yaml', 'lines: []\n');
  commit(h.tree, 'the scan is read');
  const sent = h.at(['review']);
  assert.ok(sent.out.split('\n').includes(said), sent.all);
});

test('so does another command for a break its reader saw, which may be one that any change turns red', () => {
  const h = handedBack();
  recorded(h);
  passed(h.accept(h.first.id, Object.keys(BUILT), ...owing({ ...CUT, test: 'git diff --quiet', check: true })));
  passed(h.review('--run-owed'));
  assert.deepEqual(within(h, (tree) => toIntentReview(tree, 'alpha')), [
    `  owed run 1 of a-one ran: ${CUT.says} | src/a.ts:3 cut = 30 to cut = 60 | git diff --quiet | check: judge whether that break breaks the line, and ${ANY}`]);
});

// --- an old intent ----------------------------------------------------------------------------------------------

test('an old intent is told nothing and refused nothing, by its reader, its builder, its record and its intent review', () => {
  const h = handedBack({ state: OLD });
  const sent = h.review();
  assert.doesNotMatch(sent.out, /owed run|by a run/);
  within(h, (tree) => {
    const intent = intentOf(tree);
    const context = { intent, item: intent.items[0], config: lib.readConfig(tree) };
    assert.deepEqual(toReader(tree, context, 'contract', true), { keys: [], lines: [] });
    assert.deepEqual([runsRefusal(tree, context), toBuilder(tree, intent, ['a-one'], 'x'), toIntentReview(tree, 'alpha')], [null, [], []]);
  });
  wrote(h.tree, { breaker: null });
  passed(h.review(...signed(1, ['reviewer', 'quality-reviewer'])));
  assert.equal(item(h).review, 'clean');
  assert.equal(git(h.tree, ['status', '--porcelain', '--', REVIEW]), '');
});
