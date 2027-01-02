'use strict';

/**
 * The records of an item's review as its branch tells them (run-review-rounds.cjs), and what reads them: the decision a
 * repeat asks for, which a reading of it does not undo, the ask for a cause, which names each plan reading, and what stays
 * open as a repeat: its weight over a reading that leaves the mark out, and the closed-list test it asks for.
 */

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

const { STATE, git, write } = require('./review-fixture.cjs');
const { shop, sweeps } = require('./run-correction-fixture.cjs');
const { LEDGER, QUALITY, REVIEW, SPEC, asYaml, commit, finding, onRecord, parcel, say } = require('./run-review-decided-fixture.cjs');
const { CAUSE, causeOf, missed, wrote } = require('./run-review-cause-fixture.cjs');
const { correctionLines } = require('./run-correction.cjs');
const { causeAsk } = require('./run-review-cause.cjs');
const { decisionOwed } = require('./run-review-decided.cjs');
const { roundStart, roundsOf } = require('./run-review-rounds.cjs');
const { reviewItem } = require('./state-transition.cjs');
const lib = require('./run-lib.cjs');

const AT = '2026-10-02T00:00:00Z';
const LATER = '2026-10-03T00:00:00Z';
const BRANCH = 'inferno-intent/alpha-00000000T000000Z';
const BACK = { misses: 2, weight: 'repeat', findings: [finding({ repeat: 'true' })], at: AT };
const CRITERIA = ['The page shows the whole name on the parcel'];
const itemOf = (tree) => lib.readLedger(tree).intents[0].items[0];
const owed = (tree) => decisionOwed(tree, 'alpha', itemOf(tree));
const decide = (tree, spec, message = 'the plan alone') => {
  say(tree, spec);
  return commit(tree, message);
};
const clone = (fixture, name, ...flags) => {
  const at = path.join(path.dirname(fixture.root), name);
  git(path.dirname(fixture.root), ['clone', '-q', ...flags, '--branch', BRANCH, `file://${fixture.root}`, at]);
  return at;
};

test('each record of the review reads newest first, and a plan reading that counted no miss kept the round before it', () => {
  const { fixture, tree } = parcel();
  assert.deepEqual(roundsOf(tree, 'alpha', 'a-one'), []);
  assert.equal(roundStart(tree, REVIEW), null);
  const first = onRecord(tree, { misses: 1 });
  const minor = onRecord(tree, { misses: 1, weight: 'minor', at: AT });
  const second = onRecord(tree, { ...BACK, at: LATER });
  const same = onRecord(tree, { misses: 3, at: LATER });
  decide(tree, { more: ' As decided.' });
  const reading = onRecord(tree, { misses: 3, weight: 'repeat', at: LATER });
  const last = onRecord(tree, { misses: 3, weight: 'serious', at: LATER });
  const shape = (commitOf) => [
    { commit: commitOf(last), misses: 3, weight: 'serious', counted: false, plan: true },
    { commit: commitOf(reading), misses: 3, weight: 'repeat', counted: false, plan: true },
    { commit: commitOf(same), misses: 3, weight: 'serious', counted: true, plan: false },
    { commit: commitOf(second), misses: 2, weight: 'repeat', counted: true, plan: false },
    { commit: commitOf(minor), misses: 1, weight: 'minor', counted: false, plan: false },
    { commit: commitOf(first), misses: 1, weight: 'serious', counted: true, plan: false },
  ];
  assert.deepEqual(roundsOf(tree, 'alpha', 'a-one'), shape((sha) => sha));
  assert.equal(roundStart(tree, REVIEW), same, 'a miss of the same second is a round of its own');
  assert.deepEqual(roundsOf(tree, 'alpha', 'a-two'), []);
  write(fixture.root, 'docs/b.md', 'the base moved\n');
  commit(fixture.root, 'main moves');
  git(tree, ['rebase', '-q', 'main']);
  const moved = roundsOf(tree, 'alpha', 'a-one');
  assert.deepEqual(moved.map(({ plan }) => plan), [true, true, false, false, false, false], 'after a rebase');
});

test('a decision stands over the reading of it, and a finding on the plan that came back asks for the next one', () => {
  const { fixture, tree } = parcel();
  onRecord(tree, BACK);
  assert.notEqual(owed(tree), null);
  decide(tree, { criteria: CRITERIA });
  assert.equal(owed(tree), null);
  onRecord(tree, BACK);
  assert.equal(owed(tree), null, 'read, and nobody touched the code');
  decide(tree, { criteria: CRITERIA, more: ' In words.' });
  onRecord(tree, BACK);
  assert.equal(owed(tree), null, 'read twice');
  const shallow = clone(fixture, 'shallow', '--depth', '3');
  assert.match(owed(shallow), /^this clone is cut off at the review on record, .*: run git fetch --unshallow$/, 'a clone that holds the reading and not its round');
  onRecord(tree, { ...BACK, at: LATER });
  assert.notEqual(owed(tree), null, 'a round of its own');
});

test('a finding on the plan that came back over its own change asks for a decision made since that reading', () => {
  const { tree } = parcel();
  const plan = (also) => finding({ file: SPEC, line: 18, ground: 'check', ...also });
  onRecord(tree, { misses: 1, findings: [finding(), plan()], at: AT });
  decide(tree, { criteria: CRITERIA });
  reading(tree, [finding(), plan({ repeat: 'true' })]);
  assert.match(owed(tree) || 'null', /^a finding repeats an earlier round/, 'the change it was found in again is no answer to it');
  decide(tree, { criteria: ['The page shows the name of the row'] });
  assert.equal(owed(tree), null);
});

test('a promise without an end that a reading finds in the new text is owed from that reading on', () => {
  const { tree } = parcel();
  onRecord(tree, BACK);
  decide(tree, { criteria: CRITERIA });
  const line = git(tree, ['show', `HEAD:${SPEC}`]).split('\n').findIndex((one) => one.includes(CRITERIA[0])) + 1;
  onRecord(tree, { ...BACK, findings: [finding({ repeat: 'true' }), finding({ file: SPEC, ground: 'plan', line })] });
  assert.match(owed(tree), new RegExp(`^a finding says that ${SPEC}:${line} promises over a set without an end: `));
  decide(tree, { criteria: ['The page shows the name of the row'] });
  assert.equal(owed(tree), null);
});

test('the ask for a cause names each plan reading, and the corrections behind it are those of its round', () => {
  const h = missed(3);
  const before = git(h.tree, ['rev-parse', 'HEAD']);
  decide(h.tree, { more: ' As decided.' });
  const reading = onRecord(h.tree, { misses: 3, tier: 'escalate', at: git(h.tree, ['show', `${before}:.specs-inferno/state.yaml`]).match(/reviewed_at: (\S+)/)[1] });
  write(h.tree, 'src/a.ts', 'export const a = 30;\n');
  const made = commit(h.tree, 'correction 3\n\nItem: a-one');
  const fourth = onRecord(h.tree, { misses: 4, tier: 'escalate' });
  const rounds = h.send().all.split('\n').filter((line) => /^ {2}(?:round|plan reading)/.test(line));
  assert.equal(rounds.length, 5, rounds.join('\n'));
  assert.match(rounds[2], new RegExp(`^ {2}round 3: its review stands at ${before.slice(0, 12)}, its corrections are ${made.slice(0, 7)}[0-9a-f]*$`));
  assert.equal(rounds[3], `  plan reading, no miss: its review stands at ${reading.slice(0, 12)}, and under proof it goes as round: plan`);
  assert.match(rounds[4], new RegExp(`^ {2}round 4: its review stands at ${fourth.slice(0, 12)}, and no correction was made on it$`));
  const { proof } = causeOf();
  wrote(h.tree, { proof: [...proof, { round: 'plan', finding: proof[0].finding, commit: reading }] });
  const recorded = h.record();
  assert.equal(recorded.code, 0, recorded.all);
  assert.match(git(h.tree, ['show', `HEAD:${CAUSE}`]), /round: "plan"/);
});

test('the ask for a cause names a plan reading whose finding came back too, and says which miss one counted', () => {
  const { tree } = parcel();
  const plan = (also) => finding({ file: SPEC, line: 18, ground: 'check', ...also });
  onRecord(tree, { misses: 1, findings: [finding(), plan()], at: AT });
  const read = (word, findings) => {
    decide(tree, { more: ` ${word}.` });
    reading(tree, findings);
    return git(tree, ['rev-parse', 'HEAD']).slice(0, 12);
  };
  const kept = read('Once', [finding(), plan({ evidence: 'another promise' })]);
  const back = read('Twice', [finding(), plan({ evidence: 'another promise', repeat: 'true' })]);
  for (const misses of [2, 3, 4]) onRecord(tree, { misses, at: `2026-10-1${misses}T00:00:00Z` });
  const asked = () => causeAsk(tree, 'alpha', itemOf(tree)).filter((line) => /^ {2}(?:round|plan reading)/.test(line)).map((line) => line.replace(/, (?:and under proof|and no correction).*/, ''));
  const line = (commitOf) => `  plan reading, no miss: its review stands at ${commitOf}`;
  const rounds = asked();
  assert.deepEqual(rounds.slice(1, 3), [line(kept), line(back)], rounds.join('\n'));
  assert.deepEqual(rounds.map((one) => one.split(':')[0]), ['  round 1', '  plan reading, no miss', '  plan reading, no miss', '  round 2', '  round 3', '  round 4']);
  const other = parcel().tree;
  onRecord(other, { misses: 3, findings: [plan()], at: AT });
  for (const word of ['one', 'two', 'three']) {
    decide(other, { more: ` ${word}.` });
    reading(other, [plan({ evidence: `promise ${word}` })]);
  }
  const counted = git(other, ['rev-parse', 'HEAD']).slice(0, 12);
  assert.equal(causeAsk(other, 'alpha', itemOf(other)).find((one) => one.startsWith('  round 4')),
    `  round 4, which read a change of the plan alone: its review stands at ${counted}, and no correction was made on it`);
});

test('a correction made behind a reading that left minor findings alone is of the miss before that reading', () => {
  const { tree } = parcel();
  onRecord(tree, { misses: 1, findings: [finding({ severity: 'minor' }), finding({ file: SPEC, line: 18, ground: 'check' })], at: AT });
  decide(tree, { more: ' Once.' });
  reading(tree, [finding({ severity: 'minor' })]);
  assert.equal(itemOf(tree).review_weight, 'minor');
  write(tree, 'src/a.ts', 'export const a = 21;\n');
  const made = commit(tree, 'the correction\n\nItem: a-one').slice(0, 7);
  onRecord(tree, { misses: 2, at: LATER });
  const first = causeAsk(tree, 'alpha', itemOf(tree)).find((line) => line.startsWith('  round 1'));
  assert.match(first, new RegExp(`, its corrections are ${made}[0-9a-f]*$`));
});

test('a correction is of the miss it was made on over a round that counted none and left the findings of that miss open', () => {
  const { tree } = parcel();
  let value = 20;
  const corrected = () => {
    value += 1;
    write(tree, 'src/a.ts', `export const a = ${value};\n`);
    return commit(tree, `correction ${value}\n\nItem: a-one`).slice(0, 7);
  };
  const plan = (also) => finding({ file: SPEC, line: 18, ground: 'check', ...also });
  onRecord(tree, { misses: 1, findings: [finding(), plan()] });
  decide(tree, { criteria: CRITERIA });
  onRecord(tree, { misses: 1, at: AT, findings: [finding(), plan({ repeat: 'true' })] });
  decide(tree, { criteria: CRITERIA, more: ' As decided.' });
  const first = corrected();
  onRecord(tree, { misses: 2, at: LATER });
  const second = corrected();
  write(tree, 'src/b.ts', 'export const b = 20;\n');
  commit(tree, 'a peer\n\nItem: a-two');
  onRecord(tree, { misses: 2, at: '2026-10-04T00:00:00Z' });
  const third = corrected();
  onRecord(tree, { misses: 3, at: '2026-10-05T00:00:00Z' });
  onRecord(tree, { misses: 4, at: '2026-10-06T00:00:00Z' });
  const made = causeAsk(tree, 'alpha', itemOf(tree)).filter((line) => line.startsWith('  round ')).map((line) => line.replace(/^.*?, (?:its corrections are )?/, ''));
  const whole = made.map((line) => line.split(', ').map((one) => (/^[0-9a-f]+$/.test(one) ? one.slice(0, 7) : one)).join(', '));
  const none = 'and no correction was made on it';
  assert.deepEqual(whole, [first, `${second}, ${third}`, none, none]);
});

/** What a record of a-one's review leaves over `findings` that nobody tried to correct, over the last record of `tree`, and committed unless `held`. */
function reading(tree, findings, { quality = null, held = false, ...also } = {}) {
  const body = (own) => `item: a-one\nverdict: fix\nfiles: [src/a.ts]\nfindings:\n${asYaml(own)}`;
  write(tree, REVIEW, body(findings));
  if (quality) write(tree, QUALITY, body(quality));
  const { misses, weight, reviewed_at: at } = reviewItem({
    file: path.join(tree, LEDGER), intent: 'alpha', item: 'a-one', verdict: 'fix', files_hash: 'a'.repeat(64), tier: 'strong',
    commit: git(tree, ['rev-parse', 'HEAD']), now: '2026-10-09T00:00:00Z', untried: true, plan: true, ...also,
  });
  if (held) git(tree, ['checkout', '-q', '--', '.']);
  else commit(tree, 'a reading');
  return [misses, weight, at];
}

test('an open repeat keeps its weight while its finding comes back, also where the reader left the mark out', () => {
  const { tree } = parcel();
  onRecord(tree, BACK);
  decide(tree, { more: ' In words.' });
  const other = finding({ evidence: 'a name of one letter is cut' });
  assert.deepEqual(reading(tree, [other], { held: true }), [2, 'serious', AT], 'another finding of the same line');
  assert.deepEqual(reading(tree, [other, finding({ line: 7, severity: 'minor' })], { held: true }), [2, 'repeat', AT], 'on another line, and lighter');
  assert.deepEqual(reading(tree, [finding()], { held: true, plan: false }), [2, 'repeat', '2026-10-09T00:00:00Z'], 'over a change that is none of the plan');
  assert.deepEqual(reading(tree, [finding()], { held: true, untried: false, plan: false }), [3, 'serious', '2026-10-09T00:00:00Z'], 'a correction was tried');
  assert.deepEqual(reading(tree, [finding()]), [2, 'repeat', AT]);
  assert.deepEqual(reading(tree, [finding()]), [2, 'repeat', AT], 'left out twice');
  assert.deepEqual(reading(tree, [other]), [2, 'serious', AT]);
  assert.deepEqual(reading(tree, [finding()]), [2, 'serious', AT], 'it was gone in between');
  onRecord(tree, { ...BACK, misses: 3, at: LATER });
  onRecord(tree, { ...BACK, misses: 4, at: LATER, findings: [finding({ ...other, repeat: 'true' })] });
  assert.deepEqual(reading(tree, [finding()]), [4, 'serious', LATER], 'the miss before the last one');
});

test('a miss a reading of the plan counted tried nothing in the code: what stood open there as a repeat still does, and no more', () => {
  const plan = (n, also) => finding({ file: SPEC, line: 18, ground: 'check', evidence: `promise ${n}`, ...also });
  const rows = (tree, code) => [1, 2, 3].map((n) => {
    decide(tree, { more: ` Promise ${n}.` });
    return reading(tree, [code(n), plan(n)]).slice(0, 2);
  });
  const back = parcel().tree;
  onRecord(back, BACK);
  assert.deepEqual(rows(back, () => finding()), [[2, 'repeat'], [2, 'repeat'], [3, 'repeat']]);
  assert.deepEqual(reading(back, [finding()], { held: true }).slice(0, 2), [3, 'repeat'], 'its builder never went out');
  const untried = parcel().tree;
  onRecord(untried, { misses: 1, findings: [finding(), plan(0)] });
  const marked = (tree) => [1, 2, 3].map((n) => reading(tree, [finding({ repeat: 'true' }), plan(0, { repeat: 'true' })]).slice(0, 2));
  assert.deepEqual(marked(untried), [[1, 'repeat'], [1, 'repeat'], [2, 'repeat']]);
  assert.deepEqual(reading(untried, [finding()], { held: true }).slice(0, 2), [2, 'serious'], 'marked beside the one on the plan, and nobody tried it');
});

test('the mark left out counts for a finding of either lens and on the plan, and for no light secret nor an old intent', () => {
  const lens = (also) => ({ id: 'Q1', check: 'errors', file: 'src/b.ts', line: 1, evidence: 'the error is lost', fix: 'say it', severity: 'major', ...also });
  const first = finding({ evidence: 'a first one' });
  const quality = parcel().tree;
  onRecord(quality, { ...BACK, findings: [first], quality: [lens({ repeat: 'true' })] });
  assert.deepEqual(reading(quality, [first], { quality: [lens()] }), [2, 'repeat', AT]);
  const plan = (also) => finding({ file: SPEC, line: 18, ground: 'check', ...also });
  const spec = parcel().tree;
  onRecord(spec, { ...BACK, findings: [plan({ repeat: 'true' })] });
  decide(spec, { criteria: CRITERIA });
  assert.deepEqual(reading(spec, [plan()]), [2, 'repeat', '2026-10-09T00:00:00Z'], 'the change of the plan tried it, so it opens a round');
  const untried = parcel().tree;
  onRecord(untried, { misses: 1, findings: [first, plan()] });
  onRecord(untried, { ...BACK, misses: 1, findings: [finding({ ...first, repeat: 'true' }), plan({ repeat: 'true' })] });
  assert.deepEqual(reading(untried, [first, plan()], { held: true }), [1, 'repeat', '2026-10-09T00:00:00Z'], 'a change of the plan tried it, and counted no miss');
  assert.deepEqual(reading(untried, [first]), [1, 'serious', AT], 'marked beside the one on the plan, and nobody tried it');
  const secret = (also) => finding({ evidence: 'a key in a name', ground: 'secret', where: 'name', ...also });
  const light = parcel().tree;
  onRecord(light, { ...BACK, findings: [finding({ repeat: 'true' }), secret({ repeat: 'true' })] });
  assert.deepEqual(reading(light, [secret()]), [2, 'minor', AT]);
  const old = parcel({ state: STATE }).tree;
  onRecord(old, BACK);
  assert.deepEqual(reading(old, [finding()]), [2, 'serious', AT]);
});

test('a closed-list test is asked for what came back after a correction, and for nothing that nobody tried', () => {
  const claim = { 'src/b.ts': 'export const b = "actively exploited in it";\n' };
  const h = shop({ files: claim, editable: ['src/a.ts', 'src/b.ts'] });
  sweeps(h.tree, 'exploit');
  h.correct({ 'src/b.ts': 'export const b = "in use by a thief";\n' });
  const asks = () => correctionLines(h.tree, 'alpha', itemOf(h.tree)).some((line) => line.includes('adds a closed-list test'));
  const title = (also) => finding({ file: 'src/b.ts', evidence: 'the title says it in other words', ...also });
  const plan = (also) => finding({ file: SPEC, line: 18, ground: 'check', ...also });
  onRecord(h.tree, { misses: 1, findings: [title(), plan()] });
  assert.equal(asks(), false);
  onRecord(h.tree, { misses: 1, weight: 'serious', findings: [title({ repeat: 'true' })] });
  assert.equal(asks(), false, 'a reading of the plan marks it, and its record weighs it serious');
  onRecord(h.tree, { misses: 1, at: AT, findings: [title({ repeat: 'true' }), plan({ repeat: 'true' })] });
  assert.equal(asks(), false, 'the record weighs repeat for the finding on the plan beside it');
  h.correct({ 'src/b.ts': 'export const b = "taken by a thief";\n' });
  onRecord(h.tree, { misses: 2, at: LATER, findings: [title({ repeat: 'true' })] });
  assert.equal(asks(), true);
  onRecord(h.tree, { misses: 2, at: LATER, weight: 'repeat', findings: [title()] });
  assert.equal(asks(), true, 'a reading that left the mark out');
  onRecord(h.tree, { misses: 2, at: '2026-10-04T00:00:00Z', weight: 'minor', findings: [title({ severity: 'minor' })] });
  assert.equal(asks(), false);
  h.correct({ 'src/b.ts': 'export const b = "used by a thief";\n' });
  onRecord(h.tree, { misses: 2, at: '2026-10-05T00:00:00Z', findings: [title({ severity: 'minor', repeat: 'true' })] });
  assert.equal(asks(), true, 'a minor one that came back counts no miss');
});
