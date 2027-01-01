'use strict';

/**
 * Test fixture for one reader over the deltas of several items: an intent worktree with three items of
 * production code and one of documents, each reviewed clean once and changed since, so each owes a delta.
 * a-five is built and never reviewed.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { CONFIG, INTENT_TREE, STATE, git, repo, run, worktree, write } = require('./review-fixture.cjs');
const { reviewItem } = require('./state-review.cjs');

/** Each item with the one file it owns. */
const OWNS = { 'a-one': 'src/a.ts', 'a-two': 'src/b.ts', 'a-three': 'src/c.ts', 'a-four': 'docs/d.md', 'a-five': 'src/e.ts' };
const DELTAS = ['a-one', 'a-two', 'a-three', 'a-four'];
const lensFile = (id, lens = 'contract') => `.specs-inferno/intents/alpha/reviews/${lens === 'quality' ? 'quality/' : ''}${id}.yaml`;
const body = (id, more = '') => `item: ${id}\nverdict: clean\nfiles: [${OWNS[id]}]\n${more}`;

const spec = (id) => `---\nid: ${id}\ntitle: "${id}"\nintent: alpha\nstatus: pending\ndepends_on: []\n---\n\n# Work Item: ${id}\n\n## Execution Manifest\n\n` +
  `context:\n  required:\n    - path: src/a.ts\n      reason: why\n  patterns:\n    - path: src/b.ts\n      reason: why\n  tests:\n    - path: src/a.test.ts\n      reason: why\n` +
  `ownership:\n  editable:\n    - ${OWNS[id]}\n`;
const entry = (id) => `      - id: ${id}\n        title: "${id}"\n        kind: behavior\n        complexity: low\n        status: pending\n        depends_on: []\n`;

/** What the runner prints of `id`, one word per flag, for the reviewers its lenses have. */
const signs = (id, round) => ['--reviewer', `rev-${round}`, ...(id === 'a-four' ? [] : ['--quality-reviewer', `revq-${round}`])];

/**
 * The host, with `config` after the shared one, `files` beside its own and its ledger as `state` gives it back. `call` runs a review call in the
 * tree, `wrote` writes what the lenses of an item say, and `record` records it.
 */
function deltas({ config = '', files = {}, reviewed = DELTAS, state = (text) => text } = {}) {
  const f = repo({
    config: `${CONFIG}${config}`,
    state: state(`${STATE.slice(0, STATE.indexOf('      - id:'))}${Object.keys(OWNS).map(entry).join('')}`),
    files: { ...Object.fromEntries(Object.entries(OWNS).map(([id, file]) => [file, `of ${id}\n`])), ...files },
  });
  for (const id of Object.keys(OWNS)) write(f.root, `.specs-inferno/intents/alpha/work-items/${id}.md`, spec(id));
  git(f.root, ['add', '-A']);
  git(f.root, ['commit', '-qm', 'the plan']);
  const tree = worktree(f, INTENT_TREE);
  const commit = (changes, message) => {
    for (const [file, text] of Object.entries(changes)) write(tree, file, text);
    git(tree, ['add', '-A']);
    git(tree, ['commit', '-qm', message]);
  };
  const changed = (ids, text) => commit(Object.fromEntries(ids.map((id) => [OWNS[id], `${text} ${id}\n`])), text);
  const call = (...args) => run(f, ['review', ...args, '--tree', tree]);
  const wrote = (id, more = '') => {
    for (const lens of id === 'a-four' ? ['contract'] : ['contract', 'quality']) write(tree, lensFile(id, lens), body(id, more));
  };
  const record = (id, round) => call('--item', id, ...signs(id, round));
  changed(Object.keys(OWNS), 'built');
  for (const id of reviewed) {
    wrote(id);
    const first = record(id, `first-${id}`);
    assert.equal(first.code, 0, first.out + first.err);
  }
  if (reviewed.length > 0) changed(reviewed, 'corrected');
  return { f, tree, call, wrote, record, commit, changed };
}

/** What a record writes under a review file, as one at `commit` does. */
const signature = (commit, by) => `tree: ${'a'.repeat(64)}\ncommit: ${commit}\nreviewer: ${by}\n`;

/** A record of `id` as the HEAD of `tree` holds one whose call was killed before it let a copy go: in the ledger, and under the file of each lens. */
function recordedOnly(tree, id, by = 'rev-killed') {
  const commit = git(tree, ['rev-parse', 'HEAD']);
  reviewItem({ file: path.join(tree, '.specs-inferno/state.yaml'), intent: 'alpha', item: id, verdict: 'clean', files_hash: 'a'.repeat(64), tier: 'cheap', commit });
  for (const lens of id === 'a-four' ? ['contract'] : ['contract', 'quality']) {
    const file = path.join(tree, lensFile(id, lens));
    const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/^(tree|commit|reviewer): .*\n/gm, '') : body(id);
    write(tree, lensFile(id, lens), `${text}${signature(commit, by)}`);
  }
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', `a record of ${id}`]);
}

const NOTE = 'inferno-review-copy.json';
const noteFile = (copy) => path.join(git(copy, ['rev-parse', '--absolute-git-dir']), NOTE);
const noteOf = (copy) => JSON.parse(fs.readFileSync(noteFile(copy), 'utf8'));

/** The detached worktrees of the repository, sorted. */
const detached = (tree) => git(tree, ['worktree', 'list', '--porcelain']).split('\n\n').filter((one) => /^detached$/m.test(one))
  .map((one) => /^worktree (.*)$/m.exec(one)[1]).sort();

/** The dispatches of a print, each its own lines. */
const dispatches = (out) => out.split(/^(?=dispatch )/m).slice(1).map((text) => text.split('\n').filter((line, at) => at === 0 || line.startsWith('  ')));

/** The lines a print holds of one item in one dispatch of several. */
function itemLines(lines, id) {
  const at = lines.indexOf(`  item ${id}`);
  const end = lines.findIndex((line, index) => index > at && line.startsWith('  item '));
  return at < 0 ? [] : lines.slice(at + 1, end < 0 ? undefined : end);
}

module.exports = { DELTAS, OWNS, deltas, detached, dispatches, itemLines, lensFile, noteFile, noteOf, recordedOnly, signature };
