'use strict';

/**
 * The records of an item's review as its branch tells them (run-review-rounds.cjs), and what reads them: the decision a
 * repeat asks for, which a reading of it does not undo, and the ask for a cause, which names each plan reading.
 */

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

const { git, write } = require('./review-fixture.cjs');
const { SPEC, commit, finding, onRecord, parcel, say } = require('./run-review-decided-fixture.cjs');
const { CAUSE, causeOf, missed, wrote } = require('./run-review-cause-fixture.cjs');
const { decisionOwed } = require('./run-review-decided.cjs');
const { roundStart, roundsOf } = require('./run-review-rounds.cjs');
const lib = require('./run-lib.cjs');

const REVIEW = '.specs-inferno/intents/alpha/reviews/a-one.yaml';
const AT = '2026-10-02T00:00:00Z';
const LATER = '2026-10-03T00:00:00Z';
const BRANCH = 'inferno-intent/alpha-00000000T000000Z';
const BACK = { misses: 2, weight: 'repeat', findings: [finding({ repeat: 'true' })], at: AT };
const CRITERIA = ['The page shows the whole name on the parcel'];
const owed = (tree) => decisionOwed(tree, 'alpha', lib.readLedger(tree).intents[0].items[0]);
const decide = (tree, spec, message = 'the plan alone') => {
  say(tree, spec);
  return commit(tree, message);
};
const clone = (fixture, name, ...flags) => {
  const at = path.join(path.dirname(fixture.root), name);
  git(path.dirname(fixture.root), ['clone', '-q', ...flags, '--branch', BRANCH, `file://${fixture.root}`, at]);
  return at;
};

test('each record of the review reads newest first, and a plan reading is the one that kept the round before it', () => {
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
    { commit: commitOf(last), misses: 3, weight: 'serious', plan: true },
    { commit: commitOf(reading), misses: 3, weight: 'repeat', plan: true },
    { commit: commitOf(same), misses: 3, weight: 'serious', plan: false },
    { commit: commitOf(second), misses: 2, weight: 'repeat', plan: false },
    { commit: commitOf(minor), misses: 1, weight: 'minor', plan: false },
    { commit: commitOf(first), misses: 1, weight: 'serious', plan: false },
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
