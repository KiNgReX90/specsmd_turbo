'use strict';

// A correction starts with a dispatch-log of its own, right before its builder. The review that
// sends an item back, the frontier and the intent review print that call, for the builder the
// ladder names, on the line before the one that sends the findings.

const assert = require('node:assert/strict');
const test = require('node:test');

const { INTENT_TREE, STATE, git, repo, run, worktree, write } = require('./review-fixture.cjs');

const REVIEW = '.specs-inferno/intents/alpha/reviews/a-one.yaml';
const CODEX = '.specs-inferno/config.codex.yaml';
const MEDIUM = STATE.replace('        complexity: low\n', '        complexity: medium\n');

const finding = (severity, extra = '') => 'findings:\n  - criterion: AC1 the value reads two\n    file: src/a.ts\n    line: 1\n' +
  `    evidence: read src/a.ts, it exports 1\n    fix: export 2\n    severity: ${severity}\n${extra}`;

/** One more commit of src/a.ts and the fix review of it, recorded: its two last lines and the whole output. */
let round = 0;
function sentBack(fixture, severity, args = []) {
  round += 1;
  write(fixture.root, 'src/a.ts', `export const a = ${round + 10};\n`);
  git(fixture.root, ['commit', '-qam', `correction ${round}`]);
  write(fixture.root, REVIEW, `item: a-one\nverdict: fix\nfiles: [src/a.ts]\n${finding(severity)}`);
  const result = run(fixture, ['review', '--item', 'a-one', '--tree', fixture.root, '--reviewer', 'rev-1', ...args]);
  assert.equal(result.code, 2, result.out + result.err);
  return result.out.trim().split('\n').slice(-2);
}

const firstLine = (tree, id, tier, agent, config = '') => `first, right before the ${tier} builder of ${id} starts: ` +
  `run.cjs dispatch-log alpha --item ${id} --tier ${tier} --agent ${agent} --tree ${tree}${config}`;

const call = (line) => line.slice(line.indexOf('run.cjs ') + 'run.cjs '.length).split(' ');
/** The printed call run as printed from the project root, with `extra` for what the user's answer adds. */
function runs(fixture, line, extra = []) {
  const result = run(fixture, [...call(line), ...extra]);
  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /^logged a-one -> /);
}

test('every fix review prints its builder\'s dispatch-log before the line that sends the findings, and the frontier prints both', () => {
  const fixture = repo({ state: MEDIUM });
  const said = (severity) => {
    const lines = sentBack(fixture, severity);
    const frontier = run(fixture, ['frontier', 'alpha']);
    assert.ok(frontier.out.includes(lines.join('\n')), frontier.out);
    return lines;
  };
  const strong = firstLine(fixture.root, 'a-one', 'strong', 'specsmd-inferno-builder');
  const escalate = firstLine(fixture.root, 'a-one', 'escalate', 'specsmd-inferno-builder-escalate');
  for (const [severity, first, next] of [
    ['minor', strong, /^next strong .*every finding is minor/],
    ['major', strong, /^next strong .*send every finding to the warm builder of a-one/],
    ['major', escalate, /^next escalate .*a fresh builder takes a-one over/],
    ['major', escalate, /^next oracle .*its decision goes to the warm escalate builder/],
    ['major', `${escalate} --why "<the user's answer>"`, /^next user: .*The user's answer goes to the escalate builder/],
  ]) {
    const lines = said(severity);
    assert.equal(lines[0], first);
    assert.match(lines[1], next);
  }
  const early = run(fixture, call(escalate));
  assert.equal(early.code, 2, 'the ladder ended, so the call without the answer is refused');
  assert.match(early.out + early.err, /ERROR \[LADDER\] /);
  runs(fixture, escalate, ['--why', 'the user: build it as the spec says']);
});

test('a fresh builder a tier up gets its own dispatch-log, and on Codex the call names the Codex agent and config', () => {
  const fixture = repo({ files: { [CODEX]: 'host: codex\nverification:\n  integrate:\n    - echo ran\ndelivery:\n  base_branch: main\n' } });
  const [first, next] = sentBack(fixture, 'major', ['--config', CODEX]);
  assert.equal(first, firstLine(fixture.root, 'a-one', 'strong', 'specsmd_inferno_builder_strong', ` --config ${CODEX}`));
  assert.match(next, /^next strong .*a fresh builder takes a-one over/);
  runs(fixture, first);
});

test('an intent review that sends findings back prints the dispatch-log of each owner under its findings', () => {
  const fixture = repo();
  const tree = worktree(fixture, INTENT_TREE);
  write(tree, 'src/a.ts', 'export const a = 3;\n');
  write(tree, '.specs-inferno/intents/alpha/scan.yaml', 'lines: []\n');
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', 'the work']);
  run(fixture, ['review', '--tree', tree]);
  const of = (owner) => finding('major', `    owner: ${owner}\n`);
  write(tree, '.specs-inferno/intents/alpha/review.yaml', `verdict: fix\n${of('a-one')}${of('a-two').replace('findings:\n', '')}`);
  const result = run(fixture, ['review', '--tree', tree, '--reviewer', 'rev-1']);
  assert.equal(result.code, 2, result.out + result.err);
  const lines = result.out.trim().split('\n').slice(-5);
  assert.match(lines[0], /^FIX a-one: /);
  assert.equal(lines[1], firstLine(tree, 'a-one', 'cheap', 'specsmd-inferno-builder-cheap'));
  assert.match(lines[2], /^FIX a-two: /);
  assert.equal(lines[3], firstLine(tree, 'a-two', 'strong', 'specsmd-inferno-builder'));
  assert.match(lines[4], /^send each item its findings as one correction to its warm builder/);
  runs(fixture, lines[1]);
});
