'use strict';

/**
 * The cause of an item that missed its review four times or more (run-review-cause.cjs): what its file must hold, its record
 * and its log, and that no builder takes the item before it, whatever --why says.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { git, write } = require('./review-fixture.cjs');
const { NEW, QUALITY, REVIEW, SPEC, asYaml, commit, finding, onRecord, say } = require('./run-review-decided-fixture.cjs');
const { BREAKER, breaking, broken } = require('./run-review-breaker-fixture.cjs');
const { ATTRIBUTES, CAUSE, LOG, NAMED, causeOf, filesOf, missed, missedAgain, wrote, yamlOf } = require('./run-review-cause-fixture.cjs');
const { FAULTS, STEPS, allStruck, causeProblem } = require('./run-review-cause.cjs');
const { nextLines } = require('./run-review-ladder.cjs');
const { causeLines } = require('./run-cause-log.cjs');
const lib = require('./run-lib.cjs');
const { DEPENDS, NEW_ITEMS, plan, run: runPlan } = require('./run-plan-lint-fixture.cjs');

const text = (tree, rel) => fs.readFileSync(path.join(tree, rel), 'utf8');
const itemOf = (tree) => lib.readLedger(tree).intents[0].items[0];
const logged = (tree) => text(tree, LOG).trim().split('\n').map((line) => line.split('\t').slice(1).join(' '));
const refused = (result, code, pattern) => {
  assert.equal(result.code, 2, result.all);
  assert.match(result.all, new RegExp(`^ERROR \\[${code}\\] `), result.all);
  assert.match(result.all, pattern);
};
/** A cause as the YAML reader hands it over: every number a text. */
const asRead = (doc) => JSON.parse(JSON.stringify(doc), (key, value) => (typeof value === 'number' ? String(value) : value));
const problem = (also, asked) => causeProblem(asRead(causeOf(also)), asked);

test('a whole cause holds under each fault and each step, and one that lacks or bends a field is refused with that field named', () => {
  const struck = [{ finding: NAMED, reason: 'no criterion asks for a dash' }];
  const at = causeOf().missed_at;
  const last = { step: 'none', why: 'the fault came in with the last correction', review: 4 };
  for (const fault of FAULTS) assert.equal(problem({ fault, ...(fault === 'reading' ? { struck } : {}) }), null, fault);
  for (const step of STEPS) assert.equal(problem({ missed_at: { ...at, step } }), null, step);
  assert.equal(problem({ missed_at: last }), null, 'none, with its proof');
  const rounds = causeOf().proof;
  assert.equal(problem({ proof: [...rounds, { ...rounds[0], round: 'plan' }] }), null, 'a reading of the plan beside the misses');
  for (const [also, pattern] of [
    [{ misses: '' }, /^misses reads nothing, and the item missed 4 reviews/],
    [{ misses: 3 }, /^misses reads 3, and the item missed 4 reviews/],
    [{ fault: 'builder' }, /^fault reads builder; it must be plan, approach, reading or flow$/],
    [{ missed_at: undefined }, /^missed_at reads nothing; it is a map of step, why and line, whatever the fault/],
    [{ missed_at: 'the builder' }, /^missed_at reads the builder; it is a map/],
    [{ missed_at: { ...at, step: 'user' } }, /^missed_at step reads user; it must be planner, .* or none$/],
    [{ missed_at: { ...at, why: '' } }, /^missed_at has no why/],
    [{ missed_at: { ...at, line: '' } }, /^missed_at has no line: the line of the quality-reviewer's text or script/],
    [{ missed_at: { ...at, who: 'x' } }, /^missed_at holds the unknown key who/],
    [{ missed_at: { ...last, review: undefined } }, /^missed_at reads step: none without its proof, which is review: 4, the last round/],
    [{ missed_at: { ...last, review: 3 } }, /^missed_at reads step: none without its proof/],
    [{ missed_at: last, proof: rounds.slice(0, 3) }, /^missed_at reads step: none without its proof/],
    [{ missed_at: last, proof: undefined }, /^missed_at reads step: none without its proof/],
    [{ proof: undefined }, /^proof is empty/],
    [{ proof: rounds.slice(1) }, /^proof has no entry for round 1/],
    [{ proof: [...rounds, { ...rounds[0], round: 5 }] }, /^proof names round 5, and the item missed 4 reviews/],
    [{ proof: [...rounds.slice(0, 3), { ...rounds[3], round: 'plan' }] }, /^proof has no entry for round 4/],
    [{ proof: [...rounds, { ...rounds[0], round: 'later' }] }, /^proof names round later, and the item missed 4 reviews/],
    [{ proof: [{ ...rounds[0], commit: '' }, ...rounds.slice(1)] }, /^proof entry 1 must be a map of round, finding and commit/],
    [{ proof: [rounds[0], { ...rounds[1], finding: 'the name is cut' }, ...rounds.slice(2)] }, /^proof entry 2 must be .* <label> <file>:<line>$/],
    [{ change: ' ' }, /^change is empty/],
    [{ fault: 'reading' }, /^struck must list with fault: reading each finding/],
    [{ fault: 'reading', struck: [{ finding: NAMED }] }, /^struck must list with fault: reading each finding/],
    [{ struck }, /^struck stands with fault: reading alone$/],
    [{ repair: 'x' }, /^unknown key repair/],
  ]) assert.match(problem(also, { misses: 4 }) || 'null', pattern, JSON.stringify(also));
  assert.match(causeProblem(null), /^a cause is a map of misses, fault/);
  assert.match(problem({}, { misses: 4, second: true }), /^was_wrong is empty: an earlier cause is on record/);
  assert.equal(problem({ was_wrong: 'the row holds no name' }, { misses: 4, second: true }), null);
});

test('at the fourth miss the builder waits for the cause and no yes of the user opens it, and its record does', () => {
  const h = missed(4);
  for (const extra of [[], ['--why', 'go on']]) {
    const result = h.send(...extra);
    refused(result, 'CAUSE', /refusing a builder for a-one: next cause specsmd-inferno-oracle: a-one missed 4 reviews, so no builder takes it: ask where the fault lies, and not for a repair/);
    assert.match(result.all, /run\.cjs dispatch-log alpha --tier oracle --item a-one --cause --tree /);
  }
  const { all } = h.send();
  const records = git(h.tree, ['log', '--reverse', '--format=%H', '--', '.specs-inferno/intents/alpha/reviews/a-one.yaml']).split('\n');
  records.forEach((sha, index) => assert.match(all, new RegExp(`^  round ${index + 1}: its review stands at ${sha.slice(0, 12)}`, 'm')));
  assert.match(all, /^ {2}round 4: .*, and no correction was made on it$/m);
  assert.ok(all.includes(`  write ${path.join(h.tree, CAUSE)}: misses: 4, fault: plan (`), all);
  assert.match(all, /^ {2}missed_at: whatever the fault, step: planner, .*A cause is never made up to fill the field$/m);
  assert.doesNotMatch(all, /was_wrong/);

  wrote(h.tree);
  refused(h.send('--why', 'go on'), 'CAUSE', /before its cause is on record: run run\.cjs cause --item a-one --tree /);
  const before = git(h.tree, ['rev-parse', 'HEAD']);
  write(h.tree, 'src/b.ts', 'export const b = 9;\n');
  git(h.tree, ['add', 'src/b.ts']);
  const kept = h.record();
  assert.equal(kept.code, 0, kept.all);
  assert.match(kept.out, /^CAUSE alpha a-one misses 4 fault approach missed_at quality-reviewer\n {2}hand this line to the host's lead in this same turn: it goes to whoever owns the flow for this host\n/);
  assert.match(kept.out, /^next escalate .*the way a-one is solved can not hold its criterion.*: read the name from the row and never from the page, then commit and run review again$/m);
  assert.deepEqual(filesOf(h.tree), [ATTRIBUTES, LOG, CAUSE], 'nothing else, whatever else is staged');
  assert.deepEqual(logged(h.tree), ['alpha a-one 4 approach quality-reviewer read the name from the row and never from the page']);
  assert.equal(git(h.tree, ['rev-list', '--count', `${before}..HEAD`]), '1');
  const sent = h.send();
  assert.equal(sent.code, 0, sent.all);
});

test('the ask names each round that counted, with the corrections made on it and no other commit', () => {
  const h = missed(3);
  const change = (rel, body, message) => {
    write(h.tree, rel, body);
    return commit(h.tree, message).slice(0, 7);
  };
  onRecord(h.tree, { misses: 3, weight: 'minor', tier: 'escalate', at: '2026-10-02T00:00:00Z' });
  const own = change('src/a.ts', 'export const a = 20;\n', 'no trailer, and a file the item owns');
  change('src/b.ts', 'export const b = 20;\n', 'another item\n\nItem: a-two');
  change('docs/else.md', 'else\n', 'no trailer, and nobody\'s file');
  const fourth = onRecord(h.tree, { misses: 4, tier: 'escalate' });
  const kept = change('src/a.ts', 'export const a = 21;\n', 'its own\n\nItem: a-one');
  say(h.tree, { more: ' As decided.' });
  commit(h.tree, 'the plan alone\n\nItem: a-one');
  const rounds = h.send().all.split('\n').filter((line) => line.startsWith('  round '));
  assert.equal(rounds.length, 4);
  assert.match(rounds[2], /^ {2}round 3: its review stands at [0-9a-f]{12}, and no correction was made on it$/, 'the minor round after it is none that counted');
  assert.match(rounds[3], new RegExp(`^ {2}round 4: its review stands at ${fourth.slice(0, 12)}, its corrections are ${kept}[0-9a-f]*$`));
  assert.ok(own, 'made on the minor round');
  missedAgain(h.tree, 5);
  const without = change('src/a.ts', 'export const a = 22;\n', 'no trailer, and a file the item owns');
  const granted = change('docs/own.md', 'own\n', 'a file it was granted\n\nItem: a-one');
  change('src/a.ts', 'export const a = 23;\n', 'another item on a file this one owns\n\nItem: a-two');
  assert.match(h.send().all, new RegExp(`^ {2}round 5: .*, its corrections are ${without}[0-9a-f]*, ${granted}[0-9a-f]*$`, 'm'));
});

test('a cause counts once its record wrote it, and one that is written anew waits for a record of its own', () => {
  const h = missed(4);
  wrote(h.tree);
  commit(h.tree, 'committed by hand, and logged by nobody');
  refused(h.send(), 'CAUSE', /before its cause is on record/);
  assert.equal(h.record().code, 0);
  assert.equal(h.send().code, 0);
  wrote(h.tree, { fault: 'flow', change: 'the other way round' });
  refused(h.send('--why', 'go on'), 'CAUSE', /before its cause is on record/);
  assert.equal(h.record().code, 0);
  assert.deepEqual(logged(h.tree).map((line) => line.split(' ')[3]), ['approach', 'flow'], 'another cause of the same miss is another line');
  assert.equal(h.send().code, 0);
  const ledger = text(h.tree, '.specs-inferno/state.yaml');
  assert.equal('cause' in lib.readLedger(h.tree, ledger).intents[0].items[0], false, 'a ledger of another commit says nothing of the files here');
});

test('a proof names what the breaker broke in the round it attacked, and in no round after it', () => {
  const h = missed(1);
  const [signed] = /^tree: [^]*$/m.exec(text(h.tree, REVIEW));
  write(h.tree, BREAKER, `${breaking({ findings: [broken()] })}${signed}`);
  git(h.tree, ['add', '-A']);
  git(h.tree, ['commit', '-q', '--amend', '--no-edit']);
  for (const misses of [2, 3, 4]) missedAgain(h.tree, misses);
  const naming = (round) => ({ proof: causeOf().proof.map((one) => (one.round === round ? { ...one, finding: 'B1 criterion 1 src/a.ts:1' } : one)) });
  refused(h.cause(naming(2)), 'BAD_CAUSE', /proof entry 2 names the finding B1 criterion 1 src\/a\.ts:1, and that round's review gave AC1 the page shows the name src\/a\.ts:1/);
  const recorded = h.cause(naming(1));
  assert.equal(recorded.code, 0, recorded.all);
});

test('the same cause recorded twice logs one line, one for the next miss stands behind the first, and the old file opens nothing', () => {
  const h = missed(4);
  assert.equal(h.cause().code, 0);
  const again = h.record();
  assert.match(again.out, /^CAUSE alpha a-one misses 4 /);
  assert.equal(logged(h.tree).length, 1);
  missedAgain(h.tree, 5);
  const ask = h.send('--why', 'go on');
  refused(ask, 'CAUSE', /a-one missed 5 reviews/);
  assert.match(ask.all, /^ {2}the cause of miss 4 was approach: read the name from the row and never from the page\. The item missed again, so say under was_wrong: why/m);
  refused(h.record(), 'BAD_CAUSE', /misses reads 4, and the item missed 5 reviews/);
  refused(h.cause({ misses: 5 }), 'BAD_CAUSE', /was_wrong is empty/);
  assert.equal(h.cause({ misses: 5, was_wrong: 'the row holds no name', fault: 'flow', change: 'a review\nof the row' }).code, 0);
  assert.deepEqual(logged(h.tree), [
    'alpha a-one 4 approach quality-reviewer read the name from the row and never from the page', 'alpha a-one 5 flow quality-reviewer a review of the row',
  ]);
  assert.equal(text(h.tree, ATTRIBUTES), 'causes.log merge=union\n');
  assert.deepEqual(causeLines(h.tree, 'alpha'), [
    'cause a-one: 4 misses, approach: read the name from the row and never from the page', 'cause a-one: 5 misses, flow: a review of the row',
  ]);
  assert.deepEqual(causeLines(h.tree, 'beta'), []);
  assert.equal(h.send().code, 0);
});

test('a wrong cause file is refused at the dispatch and at its record, and no reader of the ledger trips over it', () => {
  const h = missed(4);
  wrote(h.tree, { missed_at: undefined });
  const named = /\.specs-inferno\/intents\/alpha\/causes\/a-one\.yaml: missed_at reads nothing; .* Send this back to the oracle that wrote the file, as a message, then run run\.cjs cause --item a-one/;
  refused(h.send('--why', 'go on'), 'BAD_CAUSE', named);
  refused(h.record(), 'BAD_CAUSE', named);
  write(h.tree, CAUSE, 'misses: 4\n  fault: [plan\n');
  refused(h.send(), 'BAD_CAUSE', /causes\/a-one\.yaml/);
  assert.equal(itemOf(h.tree).cause, null);
  refused(h.cause({ proof: causeOf().proof.map((entry) => ({ ...entry, finding: 'AC9 another src/a.ts:1' })) }), 'BAD_CAUSE',
    /proof entry 1 names the finding AC9 another src\/a\.ts:1, and that round's review gave AC1 the page shows the name src\/a\.ts:1/);
  refused(h.cause({ commit: 'abcdef1' }), 'BAD_CAUSE', /proof entry 1 names the commit abcdef1, which this clone does not hold/);
  refused(h.cause({ fault: 'reading', struck: [{ finding: 'AC9 another src/a.ts:1', reason: 'x' }] }), 'BAD_CAUSE', /struck names the finding AC9 another/);
  assert.equal(fs.existsSync(path.join(h.tree, LOG)), false, 'a refused cause is logged nowhere');
  fs.rmSync(path.join(h.tree, CAUSE));
  refused(h.record(), 'BAD_CAUSE', /there is no \.specs-inferno\/intents\/alpha\/causes\/a-one\.yaml: log the ask by run\.cjs dispatch-log alpha --tier oracle --item a-one --cause/);
});

test('a cause that lies in the plan waits for the spec to say it anew, and its closed form is held from the review that reads it', () => {
  const judges = { input: 'program', form: {} };
  const wide = { ...judges, form: { Input: '- carrier list: version 4\n- account list: written by the bank' } };
  const h = missed(4, { spec: judges });
  const kept = h.cause({ fault: 'plan', change: 'the page shows the name or unknown' });
  assert.match(kept.out, /^next planner: the cause of miss 4 is the plan, so rewrite the criterion in .*a-one\.md as that cause says, the page shows the name or unknown, in a commit that changes no code/m);
  refused(h.send('--why', 'go on'), 'UNDECIDED', /the cause of miss 4 is the plan, and .*a-one\.md promises what it did: rewrite the criterion/);
  say(h.tree, { ...judges, criteria: ['The page shows the name, or unknown'], form: wide.form });
  commit(h.tree, 'the plan says it anew');
  const sent = h.send();
  assert.equal(sent.code, 0, `the rewrite takes in an input more: ${sent.all}`);
  missedAgain(h.tree, 5);
  assert.equal(h.cause({ misses: 5, was_wrong: 'the builder read the page' }).code, 0);
  say(h.tree, { ...judges, criteria: ['The page shows the name, or unknown'], form: { Input: `${wide.form.Input}\n- gift list: written by a shopper` } });
  commit(h.tree, 'wider once more');
  refused(h.send(), 'FORM_WIDER', /"gift list" under Input/);
});

test('findings that ask what no criterion asks are struck for the next reviewer, and a builder takes what is left', () => {
  const struck = [{ finding: NAMED, reason: 'no criterion asks for a dash' }];
  const only = missed(4);
  const kept = only.cause({ fault: 'reading', struck });
  assert.match(kept.out, /^next reviewer: the cause of miss 4 strikes every finding of a-one, so no builder takes it: run run\.cjs review --item a-one /m);
  assert.match(kept.out, /^struck AC1 the page shows the name src\/a\.ts:1: no criterion asks for a dash$/m);
  assert.doesNotMatch(kept.out, /dispatch-log/);
  write(only.tree, REVIEW, `${text(only.tree, REVIEW)}survivors:\n  - criterion: AC1\n    test: the name shows\n`);
  commit(only.tree, 'a mutant survived beside the findings');
  assert.match(nextLines(only.tree, 'alpha', itemOf(only.tree), {})[0], /^first, right before the escalate builder/);
  assert.equal(allStruck(only.tree, 'alpha', { id: 'a-two', cause: { fault: 'approach' } }), false, 'a cause that strikes nothing');
  const two = missed(3);
  missedAgain(two.tree, 4, { findings: [finding(), finding({ line: 2 })] });
  const rest = two.cause({ fault: 'reading', struck });
  assert.match(rest.out, /^first, right before the escalate builder of a-one starts: run\.cjs dispatch-log alpha --item a-one --tier escalate/m);
  assert.match(rest.out, /^next escalate .*the findings struck here ask what no criterion asks, so a fresh builder takes the rest as one correction/m);
  assert.match(rest.out, /^struck AC1 the page shows the name src\/a\.ts:1: /m);
});

test('the next reviewer goes out after a cause that leaves no code to change, and the verdict stands after any other', () => {
  const review = (h, code, pattern) => {
    const result = h.at(['review', '--item', 'a-one']);
    assert.equal(result.code, code, result.all);
    assert.match(result.out, pattern);
    return result.out;
  };
  const h = missed(4);
  const asked = review(h, 2, /^FINDING AC1 the page shows the name src\/a\.ts:1: /m);
  assert.match(asked, /^next cause specsmd-inferno-oracle: a-one missed 4 reviews/m);
  assert.match(asked, /^ {2}then run\.cjs cause --item a-one /m);
  assert.equal(h.cause({ fault: 'reading', struck: [{ finding: NAMED, reason: 'no criterion asks for a dash' }] }).code, 0);
  const again = review(h, 3, /^review owed for a-one: the cause of miss 4 strikes every finding of the last review$/m);
  assert.match(again, /^ {2}the cause of miss 4 strikes what no criterion asks: give a finding below again only where a criterion asks for it\n {2}struck AC1 the page shows the name src\/a\.ts:1: no criterion asks for a dash$/m);
  write(h.tree, 'src/a.ts', 'export const a = 40;\n');
  commit(h.tree, 'another item on a file this one owns\n\nItem: a-two');
  review(h, 3, /^review owed for a-one: the cause of miss 4 strikes every finding of the last review$/m);
  onRecord(h.tree, { misses: 4, weight: 'repeat', tier: 'escalate', findings: [finding({ repeat: 'true' })], at: '2026-10-01T01:00:00Z' });
  assert.doesNotMatch(review(h, 2, /^review a-one fix for the current files/m), /review owed/, 'the review on record is newer than the cause');
  onRecord(h.tree, { misses: 5, tier: 'escalate', findings: Array.from({ length: 30 }, (_, index) => finding({ line: index + 1 })) });
  review(h, 2, /^ {2}then run\.cjs cause --item a-one /m);

  const planned = missed(4);
  assert.equal(planned.cause({ fault: 'plan', change: 'the name, or unknown' }).code, 0);
  review(planned, 2, /^next planner: the cause of miss 4 is the plan/m);
  say(planned.tree, { criteria: ['The page shows the name, or unknown'] });
  commit(planned.tree, 'the plan says it anew');
  const anew = review(planned, 3, /^review owed for a-one: the cause of miss 4 was the plan, which says it anew since the last review$/m);
  assert.doesNotMatch(anew, /strikes what no criterion asks/);
  // That reading found the code short of the new text. It is of the round it found, and the builder takes it from there.
  onRecord(planned.tree, { misses: 4, tier: 'escalate', findings: [finding()] });
  const short = review(planned, 2, /^next escalate model-escalate specsmd-inferno-builder-escalate: /m);
  assert.doesNotMatch(short, /review owed|^next planner/m);

  const alone = missed(3);
  missedAgain(alone.tree, 4, { findings: [finding({ file: SPEC, line: 18, ground: 'plan' })] });
  const proof = causeOf().proof.map((entry) => (entry.round === 4 ? { ...entry, finding: NAMED.replace('src/a.ts:1', `${SPEC}:18`) } : entry));
  assert.equal(alone.cause({ fault: 'plan', change: 'the name, or unknown', proof }).code, 0);
  review(alone, 2, /^next planner: the cause of miss 4 is the plan.*\nwhen this correction changes .*\nnext orchestrator: a finding asks to change \S+a-one\.md, .* before that builder starts$/m);

  const other = missed(4);
  assert.equal(other.cause().code, 0);
  review(other, 2, /^next escalate .*the way a-one is solved can not hold its criterion/m);
});

test('the line over a plan written anew promises a review at once only while a reading is owed for it, and each rewrite owes one', () => {
  const AT_ONCE = /where the code does what it says already, run review again at once$/m;
  const ANEW = /^review owed for a-one: the cause of miss 4 was the plan, which says it anew since the last review$/m;
  const h = missed(4);
  const review = (code) => {
    const result = h.at(['review', '--item', 'a-one']);
    assert.equal(result.code, code, result.all);
    return result.out;
  };
  const rewrite = (criterion) => {
    say(h.tree, { criteria: [criterion] });
    commit(h.tree, criterion);
    assert.match(nextLines(h.tree, 'alpha', itemOf(h.tree), {})[1], AT_ONCE, 'the rewrite waits for its reader');
    assert.match(review(3), ANEW);
  };
  const read = () => onRecord(h.tree, { misses: 4, tier: 'escalate' });
  assert.match(h.cause({ fault: 'plan', change: 'the name, or unknown' }).out, AT_ONCE, 'the rewrite it asks for will owe a reading');
  rewrite('The page shows the name, or unknown');
  read();
  const line = /^next escalate .*the spec says it anew: a fresh builder takes a-one over with the new text, then commit and run review again$/m;
  assert.match(review(2), line, 'the code is short of the new text, so a review at once would say the same');
  const [, id] = /^dispatch (\S+)$/m.exec(h.send('--why', 'recorded by hand').out);
  assert.equal(h.at(['accept-dispatch', id, '--changed-paths', '[]']).code, 0);
  assert.match(review(2), line, 'a builder found nothing to change');
  say(h.tree, { criteria: ['The page shows the name, or unknown'], more: ' As decided.' });
  commit(h.tree, 'another word, and the same promise');
  assert.match(review(2), line);
  rewrite('The page shows the name up to its dash, or unknown');
  read();
  assert.match(review(2), line);
});

test('a cause strikes what the last review holds, also what a reading of the plan found after the miss, and nothing it let go', () => {
  const h = missed(4);
  say(h.tree, { more: ' As decided.' });
  commit(h.tree, 'the plan alone');
  onRecord(h.tree, { misses: 4, tier: 'escalate', findings: [finding({ line: 2 })] });
  const strikes = (named) => h.cause({ fault: 'reading', struck: [{ finding: named, reason: 'no criterion asks for a dash' }] });
  refused(strikes(NAMED), 'BAD_CAUSE', /struck names the finding AC1 the page shows the name src\/a\.ts:1, and the last review gave AC1 the page shows the name src\/a\.ts:2\. /);
  const kept = strikes(NAMED.replace(/1$/, '2'));
  assert.equal(kept.code, 0, kept.all);
  assert.match(kept.out, /^next reviewer: the cause of miss 4 strikes every finding of a-one/m);
});

test('a struck finding that the next reader gives again counts a miss, and a new cause is asked that says why the last was wrong', () => {
  const read = (given) => {
    const h = missed(4);
    assert.equal(h.cause({ fault: 'reading', struck: [{ finding: NAMED, reason: 'no criterion asks for a dash' }] }).code, 0);
    const lenses = /reviewer-quality/.test(h.at(['review', '--item', 'a-one']).out);
    write(h.tree, REVIEW, `item: a-one\nverdict: fix\nfiles: [src/a.ts]\nfindings:\n${asYaml(given)}`);
    if (lenses) write(h.tree, QUALITY, 'item: a-one\nverdict: clean\nfiles: [src/a.ts]\n');
    return h.at(['review', '--item', 'a-one', '--reviewer', 'rev-x', ...(lenses ? ['--quality-reviewer', 'rev-y'] : [])]);
  };
  const again = read([finding({ repeat: 'true', ground: 'check' })]);
  assert.match(again.out, /^review a-one fix, recorded at [0-9a-f]+ \(\S+, 5 misses\)$/m, again.all);
  assert.match(again.out, /^next cause specsmd-inferno-oracle: a-one missed 5 reviews/m);
  // One that is not struck was never tried, so it is no miss, and a builder takes it.
  const other = read([finding({ repeat: 'true', ground: 'check' }), finding({ line: 2, ground: 'check' })]);
  assert.match(other.out, /^review a-one fix, recorded at [0-9a-f]+ \(\S+, 4 misses\)$/m, other.all);
  assert.match(other.out, /^next escalate /m);
});

test('the oracle is asked for a cause beside its two asks of a question, and only where one is owed', () => {
  const h = missed(3);
  const nothing = h.ask('--cause');
  refused(nothing, 'ORACLE_ROUTE', /a-one waits for no cause/);
  assert.equal(h.ask().code, 0);
  missedAgain(h.tree, 4);
  const asked = h.ask('--cause');
  assert.match(asked.out, /^oracle cause ask: dispatch specsmd-inferno-oracle model \S+ effort xhigh\n/);
  const log = fs.readFileSync(/^logged a-one -> (.+)$/m.exec(asked.out)[1], 'utf8').trim().split('\n');
  assert.match(log.pop(), /\toracle\tspecsmd-inferno-oracle\t\t[0-9a-f-]+\tcause=4\trepo=/);
  const { oracleAsks } = require('./run-oracle-route.cjs');
  for (const wrong of [['--again', 'x'], ['--new', 'x']]) {
    const result = h.ask('--cause', ...wrong);
    assert.equal(result.code, 1, result.all);
    assert.match(result.all, /--cause goes with --item and with neither --again nor --new/);
  }
  wrote(h.tree);
  refused(h.ask('--cause'), 'ORACLE_ROUTE', /the cause of a-one is written: run run\.cjs cause --item a-one/);
  assert.equal(h.record().code, 0);
  refused(h.ask('--cause'), 'ORACLE_ROUTE', /a-one waits for no cause: the one of this miss is on record/);
  const held = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = h.fixture.cache;
  try {
    assert.equal(oracleAsks(h.tree, 'alpha').length, 1, 'the cause is none of the asks');
  } finally {
    if (held === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = held;
  }
});

test('below the fourth miss, after a minor review and in an old intent no cause is asked for or taken', () => {
  const three = missed(3);
  refused(three.record(), 'NO_CAUSE_OWED', /a-one waits for no cause: it missed 3 reviews/);
  assert.equal(three.send('--why', 'go on').code, 0, 'the third miss as it was');
  assert.equal(itemOf(three.tree).cause, undefined);
  onRecord(three.tree, { misses: 4, weight: 'minor', tier: 'escalate' });
  refused(three.record(), 'NO_CAUSE_OWED', /a-one waits for no cause/);
  assert.equal(three.send().code, 0, 'a minor review goes to the warm builder');
  const old = missed(4, { state: NEW.replace('0.1.86', '0.1.85') });
  refused(old.send(), 'LADDER', /next user: a-one missed 4 reviews, so the ladder ends and no builder takes it: put it before the user in two sentences/);
  refused(old.record(), 'NO_CAUSE_OWED', /a-one is of an intent planned before causes were asked for/);
  refused(old.ask('--cause'), 'ORACLE_ROUTE', /a-one waits for no cause/);
  assert.equal(old.send('--why', 'go on').code, 0);
  assert.equal(itemOf(old.tree).cause, undefined);
});

test('two branches that each log a cause fold into one log that holds both', () => {
  const h = missed(4);
  const base = git(h.tree, ['rev-parse', 'HEAD']);
  assert.equal(h.cause().code, 0);
  git(h.tree, ['branch', 'one']);
  git(h.tree, ['reset', '-q', '--hard', base]);
  assert.equal(h.cause({ fault: 'flow', change: 'the other way round' }).code, 0);
  // The cause files differ here as those of two intents never do; the log alone is what this asks about.
  git(h.tree, ['rm', '-q', '--cached', CAUSE]);
  fs.rmSync(path.join(h.tree, CAUSE));
  git(h.tree, ['commit', '-q', '--amend', '--no-edit']);
  git(h.tree, ['merge', '-q', '--no-edit', 'one']);
  assert.deepEqual(logged(h.tree).map((line) => line.split(' ')[3]).sort(), ['approach', 'flow']);
  assert.equal(text(h.tree, ATTRIBUTES), 'causes.log merge=union\n');
});

test('frontier holds the item back with its whole question, then until its cause is on record, and no longer', () => {
  const review = `\n        review: fix\n        review_hash: ${'a'.repeat(64)}\n        review_commit: abc1234\n        review_tier: escalate\n        review_misses: 4\n        review_weight: serious`;
  const tree = plan({ items: NEW_ITEMS, flow: '0.1.86', state: { ...DEPENDS, 'card-store': { extra: review } } });
  const held = runPlan(tree, ['frontier', 'gift-cards']);
  assert.equal(held.code, 0, held.out + held.err);
  assert.match(held.out, /^blocked card-store: miss 4 waits for its cause, so no builder takes it until causes\/card-store\.yaml names it$/m);
  assert.match(held.out, /^next cause specsmd-inferno-oracle: card-store missed 4 reviews/m);
  assert.match(held.out, /^ {2}then run\.cjs cause --item card-store /m);
  assert.match(held.out, /^waiting show-balance on card-store$/m);
  assert.deepEqual(JSON.parse(runPlan(tree, ['frontier', 'gift-cards', '--json']).out).blocked, ['card-store']);

  git(tree.root, ['init', '-q', '-b', 'main']);
  for (const [key, value] of [['user.name', 'Test'], ['user.email', 'test@example.com'], ['maintenance.auto', 'false']]) git(tree.root, ['config', key, value]);
  commit(tree.root, 'the plan');
  const file = CAUSE.replace('alpha', 'gift-cards').replace('a-one', 'card-store');
  write(tree.root, file, yamlOf(causeOf({ proof: causeOf().proof.map((entry) => ({ ...entry, finding: 'AC1 a balance test/store.test.ts:1' })) })));
  const written = runPlan(tree, ['frontier', 'gift-cards']);
  assert.match(written.out, /^next cause: no builder takes card-store before its cause is on record: run run\.cjs cause --item card-store /m);
  assert.doesNotMatch(written.out, /^ {2}missed_at: /m, 'the question is asked and answered');
  const kept = runPlan(tree, ['cause', '--item', 'card-store']);
  assert.equal(kept.code, 0, kept.out + kept.err);
  const free = runPlan(tree, ['frontier', 'gift-cards']);
  assert.doesNotMatch(free.out, /^blocked /m);
  assert.match(free.out, /^next escalate specsmd-inferno-builder-escalate: the way card-store is solved/m);
});

test('closing the intent prints one line per cause of it and of no other', () => {
  const h = missed(4);
  assert.equal(h.cause().code, 0);
  fs.appendFileSync(path.join(h.tree, LOG), '2026-10-01\tbeta\tb-one\t4\tflow\tladder\tanother way\n');
  const ledger = path.join(h.tree, '.specs-inferno/state.yaml');
  const done = '        status: completed\n        completed_at: 2026-10-01T00:00:00Z\n        integrated_sha: abc1234\n        review: clean\n';
  write(h.tree, '.specs-inferno/state.yaml', text(h.tree, '.specs-inferno/state.yaml')
    .replace(/ {8}status: pending\n(?: {8}(?:review\w*|reviewed_at): .*\n)*/g, done));
  for (const id of ['a-one', 'a-two']) {
    const rel = SPEC.replace('a-one', id);
    write(h.tree, rel, text(h.tree, rel).replace('\nstatus: pending', '\nstatus: completed'));
  }
  const { spawnSync } = require('node:child_process');
  const closed = spawnSync(process.execPath, [path.join(__dirname, 'state-transition.cjs'), 'close-intent', '--intent', 'alpha', '--file', ledger], { cwd: h.tree, encoding: 'utf8' });
  assert.equal(closed.status, 0, closed.stdout + closed.stderr);
  assert.deepEqual(closed.stdout.trim().split('\n').slice(1), ['cause a-one: 4 misses, approach: read the name from the row and never from the page']);
});
