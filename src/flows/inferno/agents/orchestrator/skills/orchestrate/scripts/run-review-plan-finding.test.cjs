'use strict';

// A finding on the brief or an item spec: no builder edits the ledger, so the orchestrator commits
// its fix, below the oracle's rung with no builder named at all. A delta may find one the range left
// alone, since what the spec says of the lines the fix changed is the delta's to judge. A file of the
// ledger that is neither the brief nor a spec is no such finding.

const assert = require('node:assert/strict');
const test = require('node:test');

const { RULED, STATE, git, write } = require('./review-fixture.cjs');
const { listedIn, planFile } = require('./run-review-delta.cjs');
const { QCLEAN, QUALITY, REVIEW, contractFix, firstRound, host, ledger, shown } = require('./run-review-quality-fixture.cjs');
const { recordedByHand } = require('./run-review-mutants-fixture.cjs');
const { writeFile } = require('./test-write.cjs');

const ALPHA = '.specs-inferno/intents/alpha';
const SPEC = `${ALPHA}/work-items/a-one.md`;
const own = /^next orchestrator: a finding asks to change \S+a-one\.md, which no builder may edit: /m;
const nexts = (out) => out.split('\n').filter((line) => /^(next|first,) /.test(line));

test('the brief and the item specs of the intent are its plan, and no other file of the ledger is', () => {
  const rels = [`${ALPHA}/reviews/a-one.yaml`, `${ALPHA}/reviews/quality/a-one.yaml`, `${ALPHA}/review.yaml`];
  for (const rel of rels) {
    for (const file of [`${ALPHA}/brief.md`, SPEC]) assert.equal(planFile(rel, file), true, `${rel} ${file}`);
    for (const file of ['src/a.ts', 'brief.md', '.specs-inferno/state.yaml', `${ALPHA}/review.yaml`, `${ALPHA}/reviews/a-one.yaml`,
      `${ALPHA}/work-items/a-one.yaml`, '.specs-inferno/intents/beta/brief.md', '.specs-inferno/intents/beta/work-items/b-one.md']) {
      assert.equal(planFile(rel, file), false, `${rel} ${file}`);
    }
  }
});

test('the files a review asks to be read again are those it lists and those its findings name, once each', () => {
  assert.deepEqual(listedIn([{ files: ['src/a.ts'], findings: [{ file: './src/b.ts' }, { file: 'src/a.ts' }] }, { files: 'none', findings: null }, {}]), ['src/a.ts', 'src/b.ts']);
});

/** The recorded review of a-one with the ledger at `misses` under `tier`, committed. */
function standing(h, tier, misses) {
  writeFile(`${h.tree}/.specs-inferno/state.yaml`, ledger(h.tree).replace(/review_tier: \S+/, `review_tier: ${tier}`).replace(/review_misses: \d+/, `review_misses: ${misses}`));
  git(h.tree, ['commit', '-qam', 'the ledger']);
}

test('below the oracle a finding on the spec alone names the orchestrator and no builder, in the review and the frontier', () => {
  const h = host();
  const recorded = firstRound(h, contractFix('major', SPEC, 3), QCLEAN);
  assert.equal(recorded.code, 2, shown(recorded));
  assert.equal(nexts(recorded.out).length, 1, shown(recorded));
  assert.match(recorded.out, own);
  const [line] = nexts(recorded.out);
  assert.ok(h.at(['frontier', 'alpha']).out.split('\n').includes(line));
  standing(h, 'strong', 2);
  assert.deepEqual(nexts(h.review().out), [line], 'at the escalate rung as well');
});

test('the oracle and the user keep their rung over a finding on the spec, and the orchestrator is told its fix beside it', () => {
  for (const [misses, actor] of [[3, 'oracle'], [4, 'user']]) {
    const h = host();
    assert.equal(firstRound(h, contractFix('major', SPEC, 3), QCLEAN).code, 2);
    standing(h, 'escalate', misses);
    const again = h.review();
    assert.equal(again.code, 2, shown(again));
    assert.match(again.out, new RegExp(`^next ${actor}\\b.*\\nnext orchestrator: `, 'm'));
    assert.equal(JSON.parse(h.review(['--json']).out).next.actor, actor);
  }
});

test('under the new rules the oracle asked about the plan alone names a builder for what the code lacks, and the review at once where it lacks nothing', () => {
  for (const [state, body, alone] of [[RULED, `${contractFix('major', SPEC, 3)}    ground: check\n`, true], [STATE, contractFix('major', SPEC, 3), false],
    [RULED, `${contractFix('major')}    ground: check\n${contractFix('major', SPEC, 3).replace(/^[\s\S]*findings:\n/, '')}    ground: check\n`, false]]) {
    const h = host({ state });
    assert.equal(firstRound(h, body, QCLEAN).code, 2);
    standing(h, 'escalate', 3);
    const lines = nexts(h.review().out);
    assert.deepEqual(lines.map((line) => line.split(/[ ,]/).slice(0, 2).join(' ')), ['first ', 'next oracle', 'next orchestrator:'], lines.join('\n'));
    assert.match(lines[1], /its decision goes to the warm escalate builder as a correction, then commit and run review again/);
    assert.equal(/; where the code does what that decision says already, no builder goes: run review again at once$/.test(lines[1]), alone, lines[1]);
    assert.equal(/in one commit that changes no code, before that builder, or that review, starts$/.test(lines[2]), alone, lines[2]);
  }
});

test('a minor finding on the spec names the orchestrator and no builder past the last miss too, as the count ends nothing there', () => {
  for (const state of [STATE, RULED]) {
    const h = host({ state });
    assert.equal(firstRound(h, contractFix('minor', SPEC, 3), QCLEAN).code, 2);
    for (const misses of [3, 4, 5]) {
      standing(h, 'escalate', misses);
      const again = h.review();
      assert.equal(again.code, 2, shown(again));
      assert.equal(nexts(again.out).length, 1, `${misses}: ${shown(again)}`);
      assert.match(again.out, own);
      assert.equal(JSON.parse(h.review(['--json']).out).next.actor, 'orchestrator');
    }
  }
});

test('a delta may find a line of the spec the range left alone, a blocker or a major, and still no other unchanged file', () => {
  const h = host();
  assert.equal(firstRound(h, contractFix('major'), QCLEAN).code, 2);
  write(h.tree, 'src/a.ts', 'export const a = 3;\n');
  git(h.tree, ['commit', '-qam', 'the correction\n\nItem: a-one']);
  const range = /^ {2}range (\S+)/m.exec(h.review().out)[1];
  write(h.tree, QUALITY, `${QCLEAN}read: ${range}\n`);
  const refused = (body, why) => {
    write(h.tree, REVIEW, `${body.replace('AC1 the value reads two', 'AC2 the value is checked')}read: ${range}\n`);
    const result = h.review();
    assert.equal(result.code, 2, shown(result));
    assert.match(result.err, why);
  };
  refused(contractFix('major', 'src/b.ts'), /names src\/b\.ts, which the range \S+ did not change/);
  refused(contractFix('major', '.specs-inferno/config.yaml'), /names \.specs-inferno\/config\.yaml, which the range \S+ did not change/);
  refused(contractFix('minor', SPEC, 3), /is new and minor: a delta review adds no minor/);
  write(h.tree, REVIEW, `${contractFix('major', SPEC, 3).replace('AC1 the value reads two', 'AC2 the value is checked')}read: ${range}\n`);
  const recorded = h.review();
  assert.equal(recorded.code, 2, shown(recorded));
  assert.match(recorded.out, own);
});

test('a finding on the ledger itself is not answered by the ledger commits every record makes', () => {
  const h = host();
  assert.equal(firstRound(h, contractFix('major', '.specs-inferno/state.yaml'), QCLEAN).code, 2);
  const again = h.review();
  assert.equal(again.code, 2, shown(again));
  assert.match(again.out, /^next strong /m);
  assert.doesNotMatch(again.out, /^next orchestrator/m);
});

test('a released flow\'s survivor beside a finding on the spec keeps its builder, and a review file that no longer reads keeps the ladder\'s line', () => {
  const h = host();
  recordedByHand(h.tree, `${contractFix('major', SPEC, 3)}mutants:\n  - criterion: "1"\n    test: node checks/has.cjs\n    caught: no\n`, 'fix');
  const recorded = h.review();
  assert.equal(recorded.code, 2, shown(recorded));
  assert.match(recorded.out, /^first, right before the strong builder .*\nnext strong .*\nnext orchestrator: /m);
  write(h.tree, REVIEW, contractFix('someday', SPEC, 3));
  git(h.tree, ['commit', '-qam', 'a review file no rule reads']);
  const frontier = h.at(['frontier', 'alpha']);
  assert.match(frontier.out, /^next strong /m, shown(frontier));
  assert.doesNotMatch(frontier.out, /^next orchestrator/m);
});
