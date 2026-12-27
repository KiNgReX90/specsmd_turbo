'use strict';

// An item's reviewers list what they read, and that may be a file an item after it owns. That item's builder
// goes out at the commit of the one before it, so its own work moved such a file while the review stood, and
// the review was owed again: over the next item's change, once per commit of it, and in the middle of the
// landing. Those commits leave the review standing now. Any other change of a listed file owes it as before.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { CONFIG, INTENT_TREE, READY, STATE, git, repo, run, worktree, write } = require('./review-fixture.cjs');
const { foreignSince, withoutDependents } = require('./run-review-hash.cjs');
const lib = require('./run-lib.cjs');
const { writeFile } = require('./test-write.cjs');

const shown = (result) => result.out + result.err;
const entry = (id, after) => `      - id: ${id}\n        title: "${id}"\n        kind: docs-only\n        complexity: medium\n        status: pending\n        depends_on: [${after}]\n`;
const spec = (id, after, editable) => `---\nid: ${id}\ntitle: "${id}"\nintent: alpha\nstatus: pending\ndepends_on: [${after}]\n---\n\n# Work Item: ${id}\n\n` +
  `## Execution Manifest\n\ncontext:\n  required:\n    - path: src/a.ts\n      reason: why\nownership:\n  editable:\n    - ${editable}\n`;
const REVIEW = '.specs-inferno/intents/alpha/reviews/a-one.yaml';
const QUALITY = '.specs-inferno/intents/alpha/reviews/quality/a-one.yaml';
const LISTED = 'src/a.ts, src/b.ts, src/c.ts, src/d.ts, src/e.ts';
const CLEAN = `item: a-one\nverdict: clean\nfiles: [${LISTED}]\n`;
const MINOR = CLEAN.replace('clean', 'fix') +
  'findings:\n  - criterion: AC1 the value reads two\n    file: src/a.ts\n    line: 1\n    evidence: the name a reads as nothing\n    fix: name it count\n    severity: minor\n';

/** a-one, built, with a-two after it, a-three after that one, and a-four beside them; each owns one file and a-one's reviewers read them all. */
function host(config = `${CONFIG}${READY}`) {
  const more = { 'a-three': ['a-two', 'src/c.ts'], 'a-four': ['', 'src/d.ts'] };
  const fixture = repo({
    config, state: `${STATE}${Object.entries(more).map(([id, [after]]) => entry(id, after)).join('')}`,
    files: {
      'src/c.ts': 'export const c = 1;\n', 'src/d.ts': 'export const d = 1;\n', 'src/e.ts': 'export const e = 1;\n',
      ...Object.fromEntries(Object.entries(more).map(([id, [after, editable]]) => [`.specs-inferno/intents/alpha/work-items/${id}.md`, spec(id, after, editable)])),
    },
  });
  const tree = worktree(fixture, INTENT_TREE);
  const at = (...args) => run(fixture, [...args, '--tree', tree]);
  /** The commit of `items` over `files`, each given another line. */
  const commit = (items, ...files) => {
    for (const file of files) write(tree, file, `${fs.readFileSync(path.join(tree, file), 'utf8')}// ${items.join(' and ') || 'nobody'}\n`);
    git(tree, ['commit', '-qm', `change ${files.join(', ')}${items.length > 0 ? `\n\n${items.map((id) => `Item: ${id}`).join('\n')}` : ''}`, '--', ...files]);
  };
  /** A builder's turn of `item` over `file`, with what it was granted, proved and committed. */
  const build = (item, file, grant = null) => {
    const sent = at('dispatch-log', 'alpha', '--item', item, '--tier', 'strong', '--agent', 'builder', '--json');
    assert.equal(sent.code, 0, shown(sent));
    const id = JSON.parse(sent.out).dispatch_id;
    if (grant) assert.equal(at('grant', id, '--path', grant).code, 0);
    write(tree, file, `${fs.readFileSync(path.join(tree, file), 'utf8')}// built by ${item}\n`);
    assert.equal(at('accept-dispatch', id, '--changed-paths', JSON.stringify([file])).code, 0);
    assert.equal(at('verify-item', item).code, 0);
    git(tree, ['commit', '-qm', `${item} built\n\nItem: ${item}`, '--', file]);
  };
  /** Both lenses' files as their reviewers write them, over the range the dispatch printed. */
  const written = (body) => {
    assert.equal(at('review', '--item', 'a-one').code, 3);
    write(tree, REVIEW, body);
    write(tree, QUALITY, CLEAN);
  };
  let round = 0;
  const record = () => {
    round += 1;
    return at('review', '--item', 'a-one', '--reviewer', `rev-${round}`, '--quality-reviewer', `rev-q${round}`);
  };
  return { fixture, tree, at, commit, build, written, record, beside: (name) => path.join(path.dirname(fixture.root), name) };
}

/** That host with a-one built and its clean review on record. */
function reviewed(config) {
  const h = host(config);
  h.build('a-one', 'src/a.ts');
  h.written(CLEAN);
  const recorded = h.record();
  assert.equal(recorded.code, 0, shown(recorded));
  return h;
}

test('the commits of the items after it on their own files leave an item\'s review standing, at its step, before its record and at its landing', () => {
  const h = host();
  h.build('a-one', 'src/a.ts');
  h.written(CLEAN);
  h.build('a-two', 'src/b.ts', 'src/e.ts');
  const recorded = h.record();
  assert.equal(recorded.code, 0, shown(recorded));
  assert.match(recorded.out, /^then run\.cjs integrate --item a-one /m);
  h.commit(['a-two'], 'src/b.ts', 'src/e.ts');
  h.commit(['a-three'], 'src/c.ts');
  h.commit(['a-three', 'a-two'], 'src/c.ts', 'src/b.ts');
  const step = h.at('review', '--item', 'a-one');
  assert.equal(step.code, 0, shown(step));
  assert.match(step.out, /^review a-one clean for the current files/m);
  assert.match(h.at('frontier', 'alpha').out, /^built a-one owes its integrate/m);
  const landed = h.at('integrate', '--item', 'a-one');
  assert.equal(landed.code, 0, shown(landed));
});

test('such a commit made while the landing\'s checks run stops no landing', () => {
  const h = reviewed(`${CONFIG.replace('echo integrate ran', 'sh ../meanwhile.sh')}${READY}`);
  writeFile(h.beside('meanwhile.sh'), `cd '${h.tree}' && echo '// more' >> src/b.ts && git commit -qm 'a-two corrected\n\nItem: a-two' -- src/b.ts\n`);
  const landed = h.at('integrate', '--item', 'a-one');
  assert.equal(landed.code, 0, shown(landed));
  assert.match(git(h.tree, ['log', '--format=%s']), /^a-two corrected$/m);
});

test('any other change of a listed file owes the review as before', () => {
  const h = reviewed();
  const stands = () => h.at('review', '--item', 'a-one').code;
  assert.equal(stands(), 0);
  const base = git(h.tree, ['rev-parse', 'HEAD']);
  for (const [why, items, files] of [
    ['an item beside it, that does not depend on it', ['a-four'], ['src/d.ts']],
    ['a file neither item owns', ['a-two'], ['src/e.ts']],
    ['a file of another item after it', ['a-two'], ['src/c.ts']],
    ['a file this item owns', ['a-two'], ['src/a.ts', 'src/b.ts']],
    ['this item itself', ['a-one'], ['src/b.ts']],
    ['this item beside the next', ['a-one', 'a-two'], ['src/b.ts']],
    ['the next item beside one that does not depend on this one', ['a-two', 'a-four'], ['src/b.ts']],
    ['no item', [], ['src/b.ts']],
  ]) {
    h.commit(items, ...files);
    assert.equal(stands(), 3, why);
    git(h.tree, ['reset', '-q', '--hard', base]);
  }
  // A change of this item in that file after the next one's owes it, and so does what a merge brings.
  h.commit(['a-two'], 'src/b.ts');
  assert.equal(stands(), 0);
  h.commit(['a-one'], 'src/b.ts');
  assert.equal(stands(), 3);
  git(h.tree, ['reset', '-q', '--hard', base]);
  git(h.tree, ['checkout', '-qb', 'aside']);
  h.commit(['a-two'], 'src/b.ts');
  git(h.tree, ['checkout', '-q', '-']);
  git(h.tree, ['merge', '-q', '--no-ff', '-m', 'bring it in\n\nItem: a-two', 'aside']);
  assert.equal(stands(), 3);
});

test('a file this item\'s own commits changed is its own, whoever\'s spec holds it', () => {
  const h = host();
  h.build('a-one', 'src/a.ts');
  h.commit(['a-one'], 'src/b.ts');
  h.written(CLEAN);
  assert.equal(h.record().code, 0);
  h.commit(['a-two'], 'src/b.ts');
  assert.equal(h.at('review', '--item', 'a-one').code, 3);
});

test('a minor fix settles beside such a commit, and the settled review stands over the next one', () => {
  const h = host();
  h.build('a-one', 'src/a.ts');
  h.written(MINOR);
  const recorded = h.record();
  assert.equal(recorded.code, 2, shown(recorded));
  h.build('a-two', 'src/b.ts');
  const open = h.at('review', '--item', 'a-one');
  assert.equal(open.code, 2, shown(open));
  h.build('a-one', 'src/a.ts');
  // A commit of an item that does not depend on this one is still nobody's correction here.
  const corrected = git(h.tree, ['rev-parse', 'HEAD']);
  h.commit(['a-four'], 'src/d.ts');
  assert.match(h.at('review', '--item', 'a-one').out, /^review owed for a-one: commit [0-9a-f]+ of a-four changed a file the review lists/m);
  git(h.tree, ['reset', '-q', '--hard', corrected]);
  const settled = h.at('review', '--item', 'a-one');
  assert.equal(settled.code, 0, shown(settled));
  assert.match(settled.out, /^review a-one settled at [0-9a-f]+: the warm builder corrected every minor finding inside src\/a\.ts, the files/m);
  h.commit(['a-two'], 'src/b.ts');
  const step = h.at('review', '--item', 'a-one');
  assert.equal(step.code, 0, shown(step));
  assert.equal(h.at('integrate', '--item', 'a-one').code, 0);
});

test('a real-app prove reads those commits as it did', () => {
  const h = reviewed();
  const from = git(h.tree, ['rev-parse', 'HEAD']);
  h.commit(['a-two'], 'src/b.ts');
  const [intent] = lib.readLedger(h.tree).intents;
  assert.equal(foreignSince(h.tree, { intent, item: intent.items[0], config: lib.readConfig(h.tree) }, from, ['src/b.ts']), false);
});

test('over a line that does not start at the commit asked from, no change is taken for the next item\'s', () => {
  const h = reviewed();
  const from = git(h.tree, ['rev-parse', 'HEAD']);
  h.commit(['a-two'], 'src/b.ts');
  const [intent] = lib.readLedger(h.tree).intents;
  const left = () => withoutDependents(h.tree, { intent, item: intent.items[0], config: lib.readConfig(h.tree) }, from, ['src/b.ts']);
  assert.deepEqual(left(), []);
  // The same commits, which HEAD now reaches by the second side of a merge alone.
  const line = git(h.tree, ['rev-parse', 'HEAD']);
  git(h.tree, ['reset', '-q', '--hard', `${from}~1`]);
  git(h.tree, ['merge', '-q', '--no-ff', '-m', 'bring the line in', line]);
  assert.deepEqual(left(), ['src/b.ts']);
});

test('a listed file another builder moved away, uncommitted, is bound by the record, and no dispatch calls it gone', () => {
  const h = host();
  h.build('a-one', 'src/a.ts');
  h.written(CLEAN);
  fs.renameSync(path.join(h.tree, 'src/b.ts'), path.join(h.tree, 'src/b2.ts'));
  const recorded = h.record();
  assert.equal(recorded.code, 0, shown(recorded));
  assert.match(fs.readFileSync(path.join(h.tree, REVIEW), 'utf8'), /src\/b\.ts/);

  // Two files changed since: a-four's builder has one away now, and has back the other, which its commit deleted.
  h.commit(['a-four'], 'src/d.ts');
  git(h.tree, ['rm', '-q', 'src/e.ts']);
  git(h.tree, ['commit', '-qm', 'e goes\n\nItem: a-four', '--', 'src/e.ts']);
  fs.rmSync(path.join(h.tree, 'src/d.ts'));
  write(h.tree, 'src/e.ts', 'export const e = 2;\n');
  const sent = h.at('review', '--item', 'a-one', '--json');
  assert.equal(sent.code, 3, shown(sent));
  const { paths, gone } = JSON.parse(sent.out);
  assert.ok(paths.includes('src/d.ts') && paths.includes('src/b.ts'), paths.join(' '));
  assert.deepEqual(gone, ['src/e.ts']);
});
