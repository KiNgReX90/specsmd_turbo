'use strict';

/**
 * Fixtures for the mutants the runner runs when it records a review: a host repository whose
 * item a-one has two numbered acceptance criteria and a test per criterion, and the proposals a
 * reviewer writes.
 *
 * A test is `node checks/has.cjs <expect file> ../runs.log`: it is green while every line of the
 * expect file (`<path> <text>`) finds its text in that path, prints node --test's summary either
 * way, and logs the expect file it read to runs.log beside the tree, so a test can tell which
 * mutants ran without dirtying the tree. Its run on the tree as it is, once before its first mutant
 * (run-mutate-batch.cjs), is logged as one, so it never reads as a mutant's.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const { CONFIG, INTENT_TREE, git, nextReviewer, repo, run, worktree, write } = require('./review-fixture.cjs');

const WRITER = path.join(__dirname, 'state-transition.cjs');
const REVIEW = '.specs-inferno/intents/alpha/reviews/a-one.yaml';
const INTENT_REVIEW = '.specs-inferno/intents/alpha/review.yaml';

// The child test's own source, written into the tree. It writes nothing in the tree.
const CHECK = String.raw`'use strict';
const fs = require('fs');
const [spec, log] = process.argv.slice(2);
const asIs = () => require('child_process').spawnSync('git', ['diff', '--quiet', 'HEAD', '--', '.', ':!.specs-inferno/intents']).status === 0;
if (log) fs.appendFileSync(log, spec + (asIs() ? ' as it is' : '') + '\n');
const missed = fs.readFileSync(spec, 'utf8').split('\n').filter(Boolean).filter((line) => {
  const at = line.indexOf(' ');
  return !fs.readFileSync(line.slice(0, at), 'utf8').includes(line.slice(at + 1));
});
console.log(missed.length > 0 ? '# fail ' + missed.length : '# pass 1');
process.exit(missed.length > 0 ? 1 : 0);
`;

/** An item spec with numbered acceptance criteria and a test path, so it owes a caught mutant per criterion. */
function itemSpec(id, criteria, editable) {
  return `---\nid: ${id}\ntitle: "${id}"\nintent: alpha\nstatus: pending\ndepends_on: []\n---\n\n# Work Item: ${id}\n\n` +
    `## Acceptance Criteria\n\n${criteria.map((text) => `- [ ] ${text}`).join('\n')}\n\n## Execution Manifest\n\n` +
    `context:\n  tests:\n    - path: checks/has.cjs\n      reason: proof\nownership:\n  editable:\n${editable.map((p) => `    - ${p}`).join('\n')}\n`;
}

const A_ONE = ['a reads one', 'a2 reads two'];
const A_EDITABLE = ['src/a.ts', 'checks/one.expect', 'checks/two.expect'];

/**
 * The host on main with the check, a two-line src/a.ts, a strong test for criterion 1 and a weak
 * one for criterion 2 (it only finds `export`, so a mutant of line 2 survives it).
 */
function mutantRepo(options = {}) {
  const fixture = repo({
    ...options,
    files: {
      'checks/has.cjs': CHECK,
      'checks/one.expect': 'src/a.ts a = 1\n',
      'checks/two.expect': 'src/a.ts export\n',
      'checks/a2.expect': 'src/a.ts a2 = 2\n',
      ...(options.files || {}),
    },
  });
  write(fixture.root, 'src/a.ts', 'export const a = 1;\nexport const a2 = 2;\n');
  write(fixture.root, '.specs-inferno/intents/alpha/work-items/a-one.md', itemSpec('a-one', A_ONE, A_EDITABLE));
  git(fixture.root, ['add', '-A']);
  git(fixture.root, ['commit', '-qm', 'criteria and tests']);
  return fixture;
}

/**
 * A proposal as the reviewer writes it under `mutants`. A first item review repeats its criterion's
 * opening words under `says`: by default those of a-one's criterion at that number, none for an
 * intent review's `<item>:<n>`; `says: null` leaves the key out.
 */
function proposal(criterion, { file = 'src/a.ts', line = 1, find = 'a = 1', replace = 'a = 7', expect = 'checks/one.expect', says } = {}) {
  const said = says === undefined ? A_ONE[Number(criterion) - 1] : says;
  return `  - criterion: ${criterion}\n${said ? `    says: ${said}\n` : ''}    file: ${file}\n    line: ${line}\n    find: "${find}"\n    replace: "${replace}"\n` +
    `    test: node checks/has.cjs ${expect} ../runs.log\n`;
}

/** Criterion 1 caught by its strong test; criterion 2 survives its weak one, and is caught by its strong one. */
const CAUGHT_ONE = proposal(1);
const SURVIVES_TWO = proposal(2, { line: 2, find: 'a2 = 2', replace: 'a2 = 8', expect: 'checks/two.expect' });
const STRONG_TWO = proposal(2, { line: 2, find: 'a2 = 2', replace: 'a2 = 8', expect: 'checks/a2.expect' });

const itemReview = (body, verdict = 'clean') => `item: a-one\nverdict: ${verdict}\nfiles: [src/a.ts, checks/one.expect, checks/two.expect]\n${body}`;
const withMutants = (...entries) => itemReview(`mutants:\n${entries.join('')}`);

const record = (fixture, args = [], tree = fixture.root) =>
  run(fixture, ['review', '--item', 'a-one', '--tree', tree, '--reviewer', nextReviewer(tree), ...args]);

/**
 * The intent worktree, its scan collected, in which a-one's first review `body` was recorded on a
 * clean tree: by default a caught mutant for each of its two criteria.
 */
function caughtTree(options = {}, body = withMutants(CAUGHT_ONE, STRONG_TWO)) {
  const fixture = mutantRepo(options);
  const tree = worktree(fixture, INTENT_TREE);
  write(tree, '.specs-inferno/intents/alpha/scan.yaml', 'lines: []\n');
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', 'scan']);
  write(tree, REVIEW, body);
  const first = record(fixture, [], tree);
  assert.equal(first.code, 0, first.out + first.err);
  assert.match(first.out, /mutants: (\d) ran, \1 caught, 0 survived, 0 without a verdict/);
  runs(fixture);
  return { fixture, tree };
}

/** The expect files the mutants' tests read, in the order they ran, since the last call; with `asIs` those of the runs on the tree as it is. */
function runs(fixture, asIs = false) {
  const log = path.join(path.dirname(fixture.root), 'runs.log');
  if (!fs.existsSync(log)) return [];
  const lines = fs.readFileSync(log, 'utf8').split('\n').filter(Boolean);
  fs.rmSync(log);
  const own = (line) => line.endsWith(' as it is');
  return lines.filter((line) => own(line) === asIs).map((line) => line.replace(/ as it is$/, ''));
}

const read = (tree, rel) => fs.readFileSync(path.join(tree, rel), 'utf8');

/** Record a review for a-one straight through the writer, under the hash its files have now, and commit it. */
function recordedByHand(tree, body, verdict = 'clean', files = ['src/a.ts']) {
  const { filesHash } = require('./run-review-hash.cjs');
  const head = git(tree, ['rev-parse', 'HEAD']);
  write(tree, REVIEW, `${body}tree: ${filesHash(tree, files)}\ncommit: ${head}\nreviewer: rev-0\n`);
  execFileSync(process.execPath, [WRITER, 'review-item', '--intent', 'alpha', '--item', 'a-one', '--file', path.join(tree, '.specs-inferno/state.yaml'),
    '--verdict', verdict, '--files-hash', filesHash(tree, files), '--tier', 'cheap', '--commit', head], { env: { ...process.env, SPECSMD_INFERNO_JOURNAL: 'off' } });
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', 'a review recorded by the released flow']);
}

module.exports = {
  A_EDITABLE, A_ONE, CAUGHT_ONE, CHECK, CONFIG, INTENT_REVIEW, REVIEW, STRONG_TWO, SURVIVES_TWO, caughtTree, itemReview, itemSpec, mutantRepo,
  proposal, read, record, recordedByHand, runs, withMutants,
};
