'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { git, write } = require('./review-fixture.cjs');
const { fixture } = require('./run-attribution-fixture.cjs');
const { refuseRound } = require('./run-dispatch-round.cjs');
const decided = require('./run-review-decided-fixture.cjs');
const { shop } = require('./run-correction-fixture.cjs');
const { CODEX, QCLEAN, QUALITY, QUALITY_CONFIG, REVIEW, contractFix, host, ledger, shown } = require('./run-review-quality-fixture.cjs');

const logged = (h, tier = 'strong', extra = []) => h.at(['dispatch-log', 'alpha', '--item', 'a-one', '--tier', tier, '--agent', 'specsmd-inferno-builder', ...extra]);
const asked = (h, item = 'a-one') => h.at(['dispatch-log', 'alpha', '--item', item, '--tier', 'oracle']);
const round = (h, contract) => {
  assert.equal(h.review().code, 3);
  write(h.tree, REVIEW, contract);
  write(h.tree, QUALITY, QCLEAN);
};
/** The ledger as the record of a fix leaves it: `misses` on the count, the weight of the last review and its moment. */
const recorded = (h, misses, weight, at = '2026-10-01T00:00:00Z') => {
  write(h.tree, '.specs-inferno/state.yaml', ledger(h.tree).replace('        status: pending\n', '        status: pending\n        review: fix\n' +
    `        review_hash: ${'0'.repeat(64)}\n        review_commit: ${git(h.tree, ['rev-parse', 'HEAD'])}\n        review_tier: strong\n        review_misses: ${misses}\n` +
    `        review_weight: ${weight}\n        reviewed_at: ${at}\n`));
  git(h.tree, ['commit', '-qam', 'the ledger as the record leaves it']);
};
/** The dispatch log in the fixture's cache, and its lines. */
const logFiles = (h) => fs.readdirSync(h.fixture.cache, { recursive: true }).filter((file) => /dispatch\/alpha\.log$/.test(file));
const logLines = (h) => logFiles(h).flatMap((file) => fs.readFileSync(path.join(h.fixture.cache, file), 'utf8').split('\n').filter(Boolean));

test('a builder dispatch over a printed review that no record holds is refused, and the record lifts it', () => {
  const h = host();
  assert.equal(logged(h).code, 0, 'no review printed yet');
  // The first review reads from the item's own start, so its builder changes a source file: that owes the quality lens.
  write(h.tree, 'src/a.ts', 'export const a = 3;\n');
  git(h.tree, ['commit', '-qam', 'the builder of a-one']);
  round(h, contractFix('major'));
  const refused = logged(h);
  assert.equal(refused.code, 2, shown(refused));
  assert.match(shown(refused), /REVIEW_UNRECORDED/);
  assert.match(shown(refused), /its review was printed over [0-9a-f]+\.\.[0-9a-f]+ and no record holds that round/);
  assert.match(shown(refused), /review --item a-one --reviewer <agent-id> --quality-reviewer <quality-agent-id> --tree \S+ --intent alpha/);
  assert.equal(logLines(h).length, 1, 'a refused dispatch leaves no log line');
  assert.equal(h.review().code, 2, 'the fix is recorded');
  assert.equal(logged(h).code, 0, 'the record lifts it');
});

test('the refusal over a first review names the agent of each of its three readers', () => {
  const h = shop({ spec: { input: 'program', form: {} } });
  assert.equal(h.review().code, 3);
  assert.match(h.send().all, /REVIEW_UNRECORDED.* review --item a-one --reviewer <agent-id> --quality-reviewer <quality-agent-id> --breaker <breaker-agent-id> --tree /);
});

test('a red beside the printed review goes out under --why, which the log line keeps, and blank words are none', () => {
  const h = host();
  round(h, contractFix('major'));
  assert.equal(logged(h, 'strong', ['--why', ' ']).code, 2, 'blank words send nobody out');
  const sent = logged(h, 'strong', ['--why', 'integrate red,\n .cache/integrate.log', '--json']);
  assert.equal(sent.code, 0, shown(sent));
  assert.match(JSON.parse(sent.out).line, /\twhy=integrate red, \.cache\/integrate\.log\trepo=[0-9a-f]{12}$/);
});

test('an oracle ask passes over a printed review', () => {
  const h = host();
  round(h, contractFix('major'));
  const ask = asked(h);
  assert.equal(ask.code, 0, shown(ask));
});

test('a recorded repeat refuses a builder until the oracle is asked, and an ask before the record does not count', () => {
  const h = host();
  recorded(h, 1, 'repeat');
  const refused = logged(h);
  assert.equal(refused.code, 2, shown(refused));
  assert.match(shown(refused), /\[LADDER\] refusing a builder for a-one: next oracle specsmd-inferno-oracle: a finding repeats an earlier round/);
  assert.equal(asked(h, 'a-two').code, 0);
  assert.equal(logged(h).code, 2, 'the oracle was asked about another item');
  assert.equal(asked(h).code, 0);
  assert.equal(logged(h).code, 0, 'the oracle was asked since the record');
  const later = host();
  assert.equal(asked(later).code, 0);
  recorded(later, 1, 'repeat', '2099-01-01T00:00:00Z');
  const older = logged(later);
  assert.equal(older.code, 2, 'the ask is older than the record');
  assert.match(shown(older), /, with --again \S+ when the same question came back/);
});

test('a recorded fourth miss refuses a builder, an oracle ask lifts nothing, and the user\'s answer goes out under --why', () => {
  const h = host();
  recorded(h, 4, 'serious');
  const refused = logged(h);
  assert.equal(refused.code, 2, shown(refused));
  assert.match(shown(refused), /\[LADDER\] refusing a builder for a-one: next user: a-one missed 4 reviews/);
  assert.equal(asked(h).code, 0);
  assert.equal(logged(h).code, 2, 'the ladder ended at the user');
  assert.equal(logged(h, 'escalate', ['--why', 'the user takes the first reading']).code, 0);
});

/** The refusal's code for a-one with `options`, called as dispatch-log calls it on the fixture's cache; null when nothing is refused. */
function refusal(h, options) {
  const old = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = h.fixture.cache;
  try {
    refuseRound(h.fixture.root, h.tree, 'alpha', ['a-one'], options);
    return null;
  } catch (error) {
    return error.code;
  } finally {
    if (old === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = old;
  }
}

test('a dispatch no builder takes is held back by neither an open round nor the ladder', () => {
  const open = host();
  round(open, contractFix('major'));
  assert.equal(refusal(open, {}), 'REVIEW_UNRECORDED');
  assert.equal(refusal(open, { no_builder: true }), null);
  const repeated = host();
  recorded(repeated, 1, 'repeat');
  assert.equal(refusal(repeated, {}), 'LADDER');
  assert.equal(refusal(repeated, { no_builder: true }), null);
});

test('the log line of a dispatch no builder took is no oracle ask, so the ladder still refuses the builder', () => {
  const h = host();
  assert.equal(logged(h).code, 0, 'the log exists');
  recorded(h, 1, 'repeat');
  const log = path.join(h.fixture.cache, logFiles(h)[0]);
  write(path.dirname(log), 'alpha.log', `${fs.readFileSync(log, 'utf8')}${[new Date().toISOString(), 'alpha', 'a-one', 'none', 'orchestrator', '', 'd-join'].join('\t')}\n`);
  assert.equal(logLines(h).length, 2);
  const refused = logged(h);
  assert.equal(refused.code, 2, shown(refused));
  assert.match(shown(refused), /\[LADDER\]/);
});

test('on Codex the refusal names the Codex oracle', () => {
  const h = host({ files: { [CODEX]: `host: codex\n${QUALITY_CONFIG}` }, args: ['--config', CODEX] });
  recorded(h, 1, 'repeat');
  const refused = logged(h);
  assert.equal(refused.code, 2, shown(refused));
  assert.match(shown(refused), /next oracle specsmd_inferno_oracle: /);
});

test('a correction of one item of a chain is refused while the review of another is printed and not recorded', (t) => {
  const f = fixture(t, { a: { editable: ['a.cjs'], check: 'node -e "0"' }, b: { editable: ['b.cjs'], check: 'node -e "0"' } });
  const chain = f.start('--items', 'a,b');
  for (const file of ['a.cjs', 'b.cjs']) f.write(file, 'module.exports = 2;\n');
  f.accepted(chain, ['a.cjs', 'b.cjs']);
  assert.equal(f.verify('--items', 'a,b').code, 0);
  f.land('a.cjs', 'b.cjs');
  const printed = f.human('review', '--item', 'b', '--tree', f.root);
  assert.equal(printed.code, 3, printed.out);
  const send = (...extra) => f.human('dispatch-log', 'alpha', '--item', 'a', '--tier', 'strong', '--agent', 'builder', '--tree', f.root, ...extra);
  const refused = send();
  assert.equal(refused.code, 2, refused.out);
  assert.match(refused.out, /refusing a builder for b: its review was printed/);
  assert.equal(send('--why', 'integrate red on a, b still in review').code, 0);
});

// --- an intent planned under the new rules: the decision stands in the item before the next builder ---------

const { NEW, finding, onRecord, parcel, say } = decided;
const { missed } = require('./run-review-cause-fixture.cjs');
const JUDGES = { input: 'program', form: {} };
const OTHER = { ...JUDGES, form: { Allowed: '- nothing: a fixed word' } };
const REPEAT = { misses: 1, weight: 'repeat', findings: [finding({ repeat: 'true' })] };
const PLAN = { findings: [finding(), finding({ file: decided.SPEC, line: 18, ground: 'plan' })] };
const held = (result, code, text) => {
  assert.equal(result.code, 2, result.all);
  assert.ok(result.all.includes(`[${code}] refusing a builder for a-one: ${text}`), result.all);
};

test('after a repeat --why sends no builder out before the decision stands in the item, and the commit of it does', () => {
  const h = parcel({ spec: JUDGES });
  onRecord(h.tree, REPEAT);
  held(h.send(), 'LADDER', 'next oracle specsmd-inferno-oracle: a finding repeats an earlier round');
  held(h.send('--why', 'go on'), 'UNDECIDED', 'a finding repeats an earlier round, and its decision does not stand in the item: commit what may come out into ## Closed form of ');
  assert.equal(h.ask().code, 0);
  held(h.send(), 'UNDECIDED', 'a finding repeats an earlier round, and its decision');
  say(h.tree, OTHER);
  held(h.send(), 'UNDECIDED', 'a finding repeats an earlier round, and its decision');
  decided.commit(h.tree, 'the decision stands in the item');
  const sent = h.send();
  assert.equal(sent.code, 0, sent.all);
});

test('after a repeat one case more sends no builder out, and a new outcome or a criterion does, with a closed form and without', () => {
  const dash = '| A name with a dash | It is shown whole | `src/a.test.ts` :: dash |';
  const edges = [...decided.EDGES, dash];
  const proof = `${decided.FORM.Proof}\n\`src/a.test.ts\` :: a name with a dash`;
  for (const [spec, more, through] of [
    [JUDGES, { ...JUDGES, form: { Proof: proof }, edges }, { ...JUDGES, form: { Else: decided.FORM.Else.replace('unknown', 'no name'), Proof: proof } }],
    [JUDGES, { ...JUDGES, form: { Proof: proof } }, { ...JUDGES, criteria: ['The name comes from the row, and never from the page'] }],
    [{}, { edges }, { edges, criteria: ['The page shows the whole name, a dash too'] }],
  ]) {
    const h = parcel({ spec });
    onRecord(h.tree, REPEAT);
    assert.equal(h.ask().code, 0);
    say(h.tree, more);
    decided.commit(h.tree, 'one case more');
    for (const extra of [[], ['--why', 'the form is right']]) held(h.send(...extra), 'UNDECIDED', 'a finding repeats an earlier round, and its decision does not stand in the item');
    say(h.tree, through);
    decided.commit(h.tree, 'the decision');
    const sent = h.send();
    assert.equal(sent.code, 0, sent.all);
  }
});

test('a first review with a finding of ground plan holds the builder back, whatever --why says, until the item has its closed form', () => {
  const h = parcel();
  onRecord(h.tree, PLAN);
  for (const extra of [[], ['--why', 'integrate red, .cache/integrate.log']]) {
    held(h.send(...extra), 'UNDECIDED', `a finding says that ${decided.SPEC}:18 promises over a set without an end: commit what may come out into ## Closed form`);
  }
  say(h.tree, { form: {} });
  decided.commit(h.tree, 'the item has its closed form');
  const sent = h.send();
  assert.equal(sent.code, 0, sent.all);
});

test('one refusal at a time: the open round, the ask, the decision, the wider form, and --why opens the first two', () => {
  const h = parcel({ spec: JUDGES });
  onRecord(h.tree, REPEAT);
  const noted = path.join(h.fixture.cache, 'specsmd-inferno', path.basename(h.fixture.root), 'review-lenses', 'alpha');
  write(noted, 'a-one.json', JSON.stringify({ lenses: ['contract'], ranges: [{ lens: 'contract', range: 'a..b', printed: 'a..b' }] }));
  const wide = { ...OTHER, form: { ...OTHER.form, Input: '- carrier list: version 4\n- account list: written by the bank' } };
  held(h.send(), 'REVIEW_UNRECORDED', 'its review was printed over a..b');
  held(h.send('--why', 'a red'), 'UNDECIDED', 'a finding repeats');
  fs.rmSync(path.join(noted, 'a-one.json'));
  held(h.send(), 'LADDER', 'next oracle');
  assert.equal(h.ask().code, 0);
  held(h.send(), 'UNDECIDED', 'a finding repeats');
  say(h.tree, { ...JUDGES, form: { Input: wide.form.Input } });
  held(h.send(), 'UNDECIDED', 'a finding repeats');
  say(h.tree, wide);
  decided.commit(h.tree, 'decided, and wider');
  held(h.send(), 'FORM_WIDER', 'its closed form got wider since its first review: "account list" under Input');
  held(h.send('--why', 'a red'), 'FORM_WIDER', 'its closed form got wider');
  say(h.tree, OTHER);
  assert.equal(h.send('--why', 'a red').code, 0);
});

test('a chain waits for the decision of one of its items, and a dispatch no builder takes for none', () => {
  const h = parcel({ spec: JUDGES });
  onRecord(h.tree, REPEAT);
  const round = (items, options) => refuseRound(h.fixture.root, h.tree, 'alpha', items, options);
  assert.throws(() => round(['a-two', 'a-one'], { why: 'a red' }), { code: 'UNDECIDED', message: /^refusing a builder for a-one: / });
  round(['a-two'], { why: 'a red' });
  round(['a-two', 'a-one'], { no_builder: true });
});

test('at the fourth miss the open round comes first, then the cause, and a repeat asks for nothing beside it', () => {
  const h = missed(4, { spec: JUDGES, also: { weight: 'repeat', findings: [finding({ repeat: 'true' })] } });
  const noted = path.join(h.fixture.cache, 'specsmd-inferno', path.basename(h.fixture.root), 'review-lenses', 'alpha');
  write(noted, 'a-one.json', JSON.stringify({ lenses: ['contract'], ranges: [{ lens: 'contract', range: 'a..b', printed: 'a..b' }] }));
  held(h.send(), 'REVIEW_UNRECORDED', 'its review was printed over a..b');
  held(h.send('--why', 'go on'), 'CAUSE', 'next cause specsmd-inferno-oracle: a-one missed 4 reviews');
  fs.rmSync(path.join(noted, 'a-one.json'));
  held(h.send('--why', 'go on'), 'CAUSE', 'next cause');
  const kept = h.cause();
  assert.equal(kept.code, 0, kept.all);
  const sent = h.send();
  assert.equal(sent.code, 0, sent.all);
});

test('an old intent goes out after a repeat and after a finding on the plan as it did', () => {
  const h = parcel({ state: NEW.replace('0.1.86', '0.1.85'), spec: JUDGES });
  onRecord(h.tree, REPEAT);
  held(h.send(), 'LADDER', 'next oracle');
  assert.equal(h.send('--why', 'go on').code, 0);
  assert.equal(h.ask().code, 0);
  assert.equal(h.send().code, 0, 'the oracle was asked since the record');
  onRecord(h.tree, PLAN);
  assert.equal(h.send().code, 0);
});
