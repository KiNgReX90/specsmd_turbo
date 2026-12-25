'use strict';
// A plan checked on the base and repaired in its intent's own tree has its fix round there, never a
// second pass over the whole plan.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { git, repo, run, write } = require('./review-fixture.cjs');
const { READER_WORDS } = require('./run-scan-slices.cjs');
const rounds = require('./run-scan-rounds.cjs');
const { planDir, repoMark } = require('./run-state-dir.cjs');
const { writeFile } = require('./test-write.cjs');

const PLAN = '.specs-inferno/intents/beta';
const RUN_BRANCH = 'inferno-intent/beta-20260101T120000Z';
const item = (id, words, after = '') => `---\nid: ${id}\ntitle: "${id}"\nintent: beta\nstatus: pending\ndepends_on: [${after}]\n---\n\n# Work Item: ${id}\n\n` +
  `${Array.from({ length: words }, (_, index) => `w${index}`).join(' ')}\n`;
const briefs = (out) => [...out.matchAll(/^dispatch \S+(?: model \S+)? scan \S+ brief (\S+)$/gm)].map((line) => line[1]);
const answer = (brief, lines) => write(path.dirname(brief), path.basename(brief).replace(/\.md$/, '.yaml'), `question: cross-check\nlines:${lines}\n`);

/** The pass on main, collected with one finding; then the intent's tree on its own branch, with the plan repaired there. */
function repairedInItsTree() {
  const words = Math.floor(READER_WORDS / 2) + 100;
  const fixture = repo({ files: {
    '.claude/agents/specsmd-inferno-scanner.md': '---\nname: specsmd-inferno-scanner\n---\n',
    [`${PLAN}/brief.md`]: 'b b b', [`${PLAN}/work-items/b-one.md`]: item('b-one', words), [`${PLAN}/work-items/b-two.md`]: item('b-two', words),
  } });
  const pass = run(fixture, ['scan', '--plan', 'beta', '--tree', fixture.root]);
  const sent = briefs(pass.out);
  assert.equal(sent.length, 2, pass.out + pass.err);
  answer(sent[0], '\n  - file: src/a.ts\n    line: 1\n    kind: gap\n    claim: nobody owns the producer\n    proof: "rg -n producer src"');
  answer(sent[1], ' []');
  const collected = run(fixture, ['scan', '--collect', '--plan', 'beta', '--tree', fixture.root]);
  assert.equal(collected.code, 2, collected.out + collected.err);
  const tree = path.join(path.dirname(fixture.root), 'beta-tree');
  git(fixture.root, ['worktree', 'add', '-q', '-b', RUN_BRANCH, tree]);
  fs.appendFileSync(path.join(tree, PLAN, 'work-items/b-one.md'), 'the producer is owned here\n');
  git(tree, ['commit', '-qam', 'the plan repaired']);
  return { fixture, tree };
}

test('a plan repaired in its intent\'s tree gets its fix round there, over the earlier findings and the repair', () => {
  const { fixture, tree } = repairedInItsTree();
  const again = run(fixture, ['scan', '--plan', 'beta', '--tree', tree]);
  assert.match(again.out, /fix round 1 of 2, one cross-checker over the earlier findings and the repair/);
  const [brief] = briefs(again.out);
  const text = fs.readFileSync(brief, 'utf8');
  assert.match(text, /^- earlier r1-1 gap src\/a\.ts:1: nobody owns the producer/m);
  assert.match(text, /^- changed work-items\/b-one\.md: read only the hunks of diff -u /m);
  assert.doesNotMatch(text, /b-two\.md: read/);
});

/** Another repository checked out under the same folder name on the same cache, with an intent of the same name. */
function namesake(fixture) {
  const other = repo({ files: {
    '.claude/agents/specsmd-inferno-scanner.md': '---\nname: specsmd-inferno-scanner\n---\n',
    [`${PLAN}/brief.md`]: 'another plan', [`${PLAN}/work-items/b-one.md`]: item('b-one', 5),
  } });
  assert.equal(path.basename(other.root), path.basename(fixture.root));
  return { ...other, cache: fixture.cache };
}
const recordOf = (fixture) => path.join(fixture.cache, 'specsmd-inferno', path.basename(fixture.root), '.plans', 'beta', 'plan-rounds.json');

test('the rounds of another repository that shares the cache folder are none of this plan, and its pass takes the folder', () => {
  const { fixture, tree } = repairedInItsTree();
  const other = namesake(fixture);
  const pass = run(other, ['scan', '--plan', 'beta', '--tree', other.root]);
  assert.match(pass.out, /cross-check of beta: the pass over its whole plan, 1 cross-checker/);
  assert.equal(fs.existsSync(recordOf(fixture)), false);
  const [brief] = briefs(pass.out);
  answer(brief, '\n  - file: src/a.ts\n    line: 1\n    kind: gap\n    claim: another gap\n    proof: "rg -n x src"');
  assert.equal(run(other, ['scan', '--collect', '--plan', 'beta', '--tree', other.root]).code, 2);
  assert.match(run(other, ['scan', '--plan', 'beta', '--tree', other.root]).out, /fix round 1 of 2/);
  assert.equal(JSON.parse(fs.readFileSync(recordOf(fixture), 'utf8')).repo, repoMark(other.root));
  assert.match(run(fixture, ['scan', '--plan', 'beta', '--tree', tree]).out, /the pass over its whole plan/);
});

test('a record of another repository outlives this one\'s clean collect and its ship, and one that names none counts', () => {
  const { fixture, tree } = repairedInItsTree();
  const other = namesake(fixture);
  const held = fs.readFileSync(recordOf(fixture), 'utf8');
  const cache = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = fixture.cache;
  try {
    const dir = planDir(other.root, 'beta');
    rounds.clearRounds(other.root, dir);
    rounds.clearPlan(other.root, 'beta', { intents: [] });
    assert.equal(fs.readFileSync(recordOf(fixture), 'utf8'), held);
    assert.deepEqual(rounds.readRounds(other.root, dir, 'beta'), []);
    assert.equal(rounds.readRounds(tree, dir, 'beta').length, 1);
    const { repo: mark, ...unmarked } = JSON.parse(held);
    assert.ok(mark);
    writeFile(recordOf(fixture), JSON.stringify(unmarked));
    assert.equal(rounds.readRounds(other.root, dir, 'beta').length, 1);
    writeFile(recordOf(fixture), held);
    rounds.clearPlan(fixture.root, 'beta', { intents: [] });
    assert.equal(fs.existsSync(path.dirname(recordOf(fixture))), false);
  } finally {
    if (cache === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = cache;
  }
});

test('all there is of a plan stands under one folder of its intent, and the slice check of an item stays with its tree\'s branch', () => {
  const { fixture, tree } = repairedInItsTree();
  const cache = path.join(fixture.cache, 'specsmd-inferno', path.basename(fixture.root));
  assert.deepEqual(fs.readdirSync(path.join(cache, '.plans')), ['beta']);
  assert.deepEqual(fs.readdirSync(path.join(cache, '.plans', 'beta')).sort(), ['plan', 'plan-gaps.txt', 'plan-rounds', 'plan-rounds.json']);
  assert.equal(fs.existsSync(path.join(cache, 'main', 'scan')), false, 'no plan folder is left under the branch');
  write(tree, `${PLAN}/work-items/b-three.md`, item('b-three', 3, 'b-one'));
  const [brief] = briefs(run(fixture, ['scan', '--item', 'b-three', '--tree', tree]).out);
  assert.equal(path.dirname(brief), path.join(cache, RUN_BRANCH, 'scan', 'item-b-three'));
});
