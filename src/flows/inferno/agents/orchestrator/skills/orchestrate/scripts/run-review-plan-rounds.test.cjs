'use strict';

// Rounds that change only the plan end too. A reading of such a change counts no miss, as no builder touched the code, and
// without a bound a plan that promises one thing more each time it is rewritten is read for good. So the second reading that
// leaves the plan open goes to the oracle, and each one from the third on counts as a miss, which ends at the cause. One that
// leaves a minor finding there keeps the count, and a builder's turn whose review counts no miss does not stop it. A miss
// behind such a turn, a review that leaves nothing on the plan and a cause begin it anew.

const assert = require('node:assert/strict');
const test = require('node:test');

const { RULED, STATE, git, write } = require('./review-fixture.cjs');
const { SPEC, WHY, code, commitAll, dated, field, peer, printed, recorded, turn } = require('./run-review-answer-fixture.cjs');
const { CLEAN, QCLEAN, QUALITY, REVIEW, contractFix, ledger, shown } = require('./run-review-quality-fixture.cjs');
const lib = require('./run-lib.cjs');
const { loadItems } = require('./run-frontier.cjs');
const { nextLines } = require('./run-review-ladder.cjs');
const { CAUSE, causeOf, yamlOf } = require('./run-review-cause-fixture.cjs');

const REPEAT = '    repeat: true\n';
const WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const promise = (n) => `- [ ] The value reads every row of list ${WORDS[n]}`;
/** The spec of a-one promises over another list, in a commit that changes no code. */
function promised(h, n) {
  const text = `${git(h.tree, ['show', `HEAD:${SPEC}`])}\n`;
  write(h.tree, SPEC, /^- \[ \] The value/m.test(text) ? text.replace(/^- \[ \] The value.*$/m, promise(n))
    : text.replace('## Execution Manifest', `## Acceptance Criteria\n\n${promise(n)}\n\n## Execution Manifest`));
  commitAll(h.tree, `the plan promises list ${WORDS[n]}`);
}
const lineOf = (h) => git(h.tree, ['show', `HEAD:${SPEC}`]).split('\n').findIndex((line) => line.startsWith('- [ ] The value')) + 1;
/** A finding on the promise as it stands, a new one each time, with `also` under it. */
const onPromise = (h, n, { also = '', severity = 'major', ground = 'plan' } = {}) => '  - criterion: AC1 the value reads two\n' +
  `    file: ${SPEC}\n    line: ${lineOf(h)}\n    evidence: list ${WORDS[n]} has no end\n    fix: name the values\n    severity: ${severity}\n${ground ? `    ground: ${ground}\n` : ''}${also}`;
const onCode = (also = '') => `${contractFix('major')}    ground: check\n${also}`;
const FIX = `${CLEAN.replace('clean', 'fix')}findings:\n`;
const counted = (h, key) => (new RegExp(`${key}: (\\d+)`).exec(ledger(h.tree)) || [])[1];
const stands = (h) => [Number(field(h, 'review_misses')), counted(h, 'plan_readings')];
const nexts = (out) => out.split('\n').filter((line) => line.startsWith('next ')).map((line) => line.split(/[ :]/)[1]);

/** A minor finding on that promise, the same at every reading, since a delta brings in no new one. */
const nit = (h) => onPromise(h, 9, { severity: 'minor', ground: 'check' });
/** The record is there: exit 2 alone is also what a file no rule reads gets. */
const fixed = (result) => assert.match(result.out, /^review a-one fix, recorded at /m, shown(result));

/** a-one under the rules of `state`, sent back at its first review over a promise of its spec, over its code with `both`, and over `beside`. */
function sentBack({ both = false, beside = () => '', state = RULED } = {}) {
  const h = printed({}, { state });
  promised(h, 0);
  const body = (both ? onCode() : FIX) + onPromise(h, 0, state === RULED ? {} : { ground: null }) + beside(h);
  const first = recorded(h, body);
  fixed(first.code === 3 ? recorded(h, body) : first);
  assert.deepEqual(stands(h), [1, undefined]);
  return h;
}
/** The plan promises the next thing, and its reading, printed first, is recorded with `body`, or with a new finding on that promise. */
function readAgain(h, n, also, body = () => FIX + onPromise(h, n, { also })) {
  promised(h, n);
  const owed = h.review();
  assert.equal(owed.code, 3, shown(owed));
  const result = recorded(h, body());
  fixed(result);
  return result;
}
const builder = (h, tier, ...extra) => h.at(['dispatch-log', 'alpha', '--item', 'a-one', '--tier', tier, '--agent', 'b', ...extra]);
const ask = (h, ...extra) => h.at(['dispatch-log', 'alpha', '--item', 'a-one', '--tier', 'oracle', ...extra]);
const went = (result) => assert.equal(result.code, 0, shown(result));
const refused = (result, code) => {
  assert.equal(result.code, 2, shown(result));
  assert.match(result.err, new RegExp(`^ERROR \\[${code}\\]`), shown(result));
};

/** The cause of the fourth miss, as the ask `out` names its rounds: the plan. */
function caused(h, out) {
  const proof = [...out.matchAll(/^ {2}round (\d+).*?: its review stands at (\w+)/gm)].map(([, round, commit]) => {
    const line = git(h.tree, ['show', `${commit}:.specs-inferno/intents/alpha/reviews/a-one.yaml`]).match(/line: (\d+)/)[1];
    return { round: Number(round), finding: `AC1 the value reads two ${SPEC}:${line}`, commit };
  });
  assert.equal(proof.length, 4, out);
  write(h.tree, CAUSE, yamlOf(causeOf({ proof, commit: git(h.tree, ['rev-parse', 'HEAD']), fault: 'plan', change: 'the criterion names its values' })));
  const result = h.at(['cause', '--item', 'a-one']);
  went(result);
  assert.match(result.out, /^next planner: /m);
}

test('readings of the plan alone that each find a new thing in it go to the oracle at the second, count from the third, and end at the cause', () => {
  const h = sentBack();
  const first = readAgain(h, 1);
  assert.match(first.out, /, plan reading, no miss$/m);
  assert.deepEqual(nexts(first.out), ['orchestrator']);
  assert.deepEqual(stands(h), [1, '1']);

  const second = readAgain(h, 2);
  assert.match(second.out, /, plan reading, no miss$/m);
  assert.match(second.out, /^next oracle \S+: 2 readings left the plan of a-one open, so ask it about a-one /m);
  assert.deepEqual(stands(h), [1, '2']);
  const [held] = loadItems(h.tree, lib.readLedger(h.tree).intents[0]);
  assert.ok(nextLines(h.tree, 'alpha', held, {}).some((line) => /^next oracle \S+: 2 readings left /.test(line)), 'frontier says the same');
  refused(builder(h, 'cheap'), 'LADDER');
  const asked = ask(h);
  went(asked);
  refused(builder(h, 'cheap'), 'UNDECIDED');

  const third = readAgain(h, 3);
  assert.match(third.out, /\(cheap, 2 misses\), reading 3 that left the plan open, so it counts as a miss$/m);
  assert.deepEqual(stands(h), [2, '3']);
  assert.match(third.out, /^next oracle /m, 'the answer of the oracle did not hold');
  refused(builder(h, 'cheap'), 'LADDER');
  refused(ask(h), 'ORACLE_ROUTE');
  went(ask(h, '--again', /^dispatch (\S+)$/m.exec(asked.out)[1]));

  assert.match(readAgain(h, 4).out, /^next oracle \S+: a-one missed 3 reviews, so /m);
  const last = readAgain(h, 5);
  assert.deepEqual(stands(h), [4, '5']);
  assert.match(last.out, /^next cause /m);
  refused(builder(h, 'escalate', ...WHY), 'CAUSE');
});

test('a finding that comes back marked as a repeat goes to the oracle each time and counts from the third reading on', () => {
  const h = sentBack();
  const seen = [1, 2, 3, 4, 5].map((n) => {
    const { out } = readAgain(h, n, REPEAT);
    assert.equal(field(h, 'review_weight'), 'repeat');
    const row = [stands(h)[0], nexts(out)[0]];
    if (row[1] === 'oracle') went(ask(h, ...(n === 1 ? [] : ['--new', `list ${WORDS[n]}`])));
    return row;
  });
  assert.deepEqual(seen, [[1, 'oracle'], [1, 'oracle'], [2, 'oracle'], [3, 'oracle'], [4, 'cause']]);
});

test('the builder that takes the oracle\'s decision begins the count anew, and its round is the miss', () => {
  const h = sentBack();
  readAgain(h, 1);
  readAgain(h, 2);
  went(ask(h));
  promised(h, 3);
  turn(h, {});
  assert.equal(h.review().code, 3);
  const result = recorded(h, FIX + onPromise(h, 3));
  assert.match(result.out, /2 misses\)$/m);
  assert.deepEqual(stands(h), [2, undefined]);
  assert.match(readAgain(h, 4).out, /, plan reading, no miss$/m);
  assert.deepEqual(stands(h), [2, '1']);
});

test('a cause begins the count anew: the reading of its rewrite is no miss, and the third in a row asks for the next cause', () => {
  const h = sentBack();
  for (const n of [1, 2, 3, 4]) readAgain(h, n);
  caused(h, readAgain(h, 5).out);
  for (const [n, misses, count] of [[6, 4, '1'], [7, 4, '2'], [8, 5, '3']]) {
    const { out } = readAgain(h, n);
    assert.deepEqual(stands(h), [misses, count]);
    assert.equal(/^next cause /m.test(out), misses === 5, out);
  }
});

test('a reading that leaves nothing on the plan ends the row, and one over a finding of the code alone never counts', () => {
  const h = sentBack({ both: true });
  readAgain(h, 1, '', () => onCode() + onPromise(h, 1));
  assert.deepEqual(stands(h), [1, '1']);
  // Once no finding names the spec, no reading of it is owed, and one that comes all the same is read like the first.
  for (const n of [2, 3, 4]) {
    promised(h, n);
    assert.match(recorded(h, onCode()).out, /, plan reading, no miss\n(?:.*\n)*next strong /m);
    assert.deepEqual(stands(h), [1, undefined]);
  }
  promised(h, 5);
  recorded(h, onCode() + onPromise(h, 5));
  assert.deepEqual(stands(h), [1, '1']);
  readAgain(h, 6, '', () => onCode() + onPromise(h, 6));
  assert.match(readAgain(h, 7, '', () => onCode() + onPromise(h, 7)).out, /reading 3 that left the plan open, so it counts as a miss/, 'beside an open finding on the code too');
  const again = recorded(h, onCode() + onPromise(h, 7));
  assert.equal(again.code, 2, shown(again));
  assert.deepEqual(stands(h), [2, '3'], 'the same text read once more is no further reading');
  promised(h, 8);
  went(ask(h));
  turn(h, { 'src/a.ts': code(4) });
  assert.equal(h.review().code, 3);
  const clean = recorded(h, CLEAN);
  assert.equal(clean.code, 0, shown(clean));
  assert.deepEqual(stands(h), [2, undefined]);
});

/** The record of `body` by both readers of the range its dispatch prints. */
function readBy(h, body) {
  const owed = h.review();
  assert.match(owed.out, /^dispatch /m, shown(owed));
  const range = `read: ${/^ {2}range (\S+)/m.exec(owed.out)[1]}\n`;
  write(h.tree, REVIEW, body + range);
  write(h.tree, QUALITY, QCLEAN + range);
  const result = h.review();
  fixed(result);
  return result;
}

/** The reading of a mend beside a peer's change of a file the review lists, as a minor finding mended alone settles and sends no reader. */
function readBeside(h, n, body) {
  promised(h, n);
  peer(h, code(3, 10 + n));
  return readBy(h, body);
}

test('heavy and minor findings in turn on the plan end too: a minor one left alone keeps the count as it stood and does not move it', () => {
  const h = sentBack({ beside: nit });
  readBeside(h, 1, FIX + onPromise(h, 1) + nit(h));
  const seen = [2, 3, 4, 5, 6, 7, 8].map((n) => {
    const round = `2026-10-0${n}T00:00:00Z`;
    dated(h, round);
    const heavy = n % 2 === 1;
    const { out } = readBeside(h, n, FIX + (heavy ? onPromise(h, n) : '') + nit(h));
    return [...stands(h), counted(h, 'plan_stood'), nexts(out)[0], field(h, 'reviewed_at') === round];
  });
  assert.deepEqual(seen, [
    [1, undefined, '1', 'orchestrator', true], [1, '2', undefined, 'oracle', false], [1, undefined, '2', 'orchestrator', true],
    [2, '3', undefined, 'oracle', false], [2, undefined, '3', 'orchestrator', true], [3, '4', undefined, 'oracle', false],
    [3, undefined, '4', 'orchestrator', true],
  ], 'a minor one opens no round either');
  assert.match(readBeside(h, 0, FIX + onPromise(h, 0) + nit(h)).out, /^next cause /m);
});

test('a plan mended but for a minor finding asks no oracle again over what the code lacks, and one with nothing left begins the count anew', () => {
  const h = sentBack({ both: true, beside: nit });
  for (const n of [1, 2]) readAgain(h, n, '', () => onCode() + onPromise(h, n) + nit(h));
  went(ask(h));
  const { out } = readAgain(h, 3, '', () => onCode() + nit(h));
  assert.deepEqual([...stands(h), counted(h, 'plan_stood'), nexts(out)[0]], [1, undefined, '2', 'strong'], out);
  readAgain(h, 4, '', () => onCode());
  assert.deepEqual([...stands(h), counted(h, 'plan_stood')], [1, undefined, undefined]);
});

test('a minor finding on the plan that keeps coming back ends behind a builder too, whether that one changed code or had nothing to change', () => {
  for (const change of [() => ({}), (n) => ({ 'src/a.ts': code(20 + n) })]) {
    const h = sentBack();
    const back = (n) => FIX + onPromise(h, 0, { also: REPEAT, severity: 'minor' });
    readAgain(h, 1, '', () => back(1));
    const seen = [2, 3, 4, 5].map((n) => {
      went(ask(h, ...(n === 2 ? [] : ['--new', `list ${WORDS[n]}`])));
      promised(h, n);
      turn(h, change(n));
      const { out } = readBy(h, back(n));
      return [...stands(h), nexts(out)[0], /, reading \d that left the plan open, so it counts as a miss$/m.test(out)];
    });
    assert.deepEqual(seen, [[1, '2', 'oracle', false], [2, '3', 'oracle', true], [3, '4', 'oracle', true], [4, '5', 'cause', true]]);
    const { out } = h.review();
    const asked = out.split('\n').filter((line) => line.startsWith('  round ')).map((line) => line.split(': ')[0].trim());
    assert.deepEqual(asked, ['round 1', ...[2, 3, 4].map((n) => `round ${n}, counted for the plan alone`)]);
    caused(h, out);
  }
});

test('an old intent counts none of it: a minor finding on the plan that comes back goes to the oracle each time, as it did', () => {
  const h = sentBack({ state: STATE });
  for (const n of [1, 2, 3, 4]) {
    promised(h, n);
    if (n > 1) turn(h, {});
    const { out } = readBy(h, FIX + onPromise(h, 0, { also: REPEAT, severity: 'minor', ground: null }));
    assert.deepEqual([...stands(h), counted(h, 'plan_stood')], [1, undefined, undefined]);
    assert.match(out, /^next oracle \S+: a finding repeats an earlier round/m);
    went(ask(h, ...(n === 1 ? [] : ['--new', `list ${WORDS[n]}`])));
  }
});

test('a minor finding on the plan that comes back counts as well, since each of its rounds asks the oracle', () => {
  const h = sentBack();
  const back = (n) => readAgain(h, n, '', () => FIX + onPromise(h, 0, { also: REPEAT, severity: 'minor' }));
  assert.match(back(1).out, /^next oracle /m);
  back(2);
  assert.deepEqual(stands(h), [1, '2']);
  assert.match(back(3).out, /so it counts as a miss$/m);
  assert.deepEqual(stands(h), [2, '3']);
  const light = sentBack();
  readAgain(light, 1, '', () => FIX + onPromise(light, 0, { severity: 'minor' }));
  assert.deepEqual([field(light, 'review_weight'), stands(light)], ['minor', [1, undefined]]);
});
