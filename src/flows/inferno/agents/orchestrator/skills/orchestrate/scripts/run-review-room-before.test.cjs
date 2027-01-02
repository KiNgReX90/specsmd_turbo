'use strict';

// A host that takes in this flow holds copies of reviewers the flow before it made, whose notes name their tree and their HEAD and
// no review. Their names say whose review each is for, so `--clear-copies` removes those of a recorded one, and no other.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { git, run, write } = require('./review-fixture.cjs');
const { LINUX, worker } = require('./run-review-copy-fixture.cjs');
const { copyPath } = require('./run-review-copy.cjs');
const { deltas, detached, lensFile, noteFile, noteOf, recordedOnly, signature } = require('./run-review-items-fixture.cjs');
const { writeFile } = require('./test-write.cjs');

const shown = (result) => result.out + result.err;
const copiesOf = (tree, id) => ['contract', 'quality'].map((lens) => copyPath(tree, `${id}-${lens}`));
/** The note of the copy at `dir` as the flow before this one wrote it. */
const asBefore = (dir) => {
  const { tree, head } = noteOf(dir);
  writeFile(noteFile(dir), JSON.stringify({ tree, idle: [], head, failed: '' }));
};
/** A host with the copies of the reviewers of `ids`, all from before. */
function before(ids, options) {
  const h = deltas(options);
  for (const id of ids) assert.equal(h.call('--item', id).code, 3);
  for (const dir of detached(h.tree)) asBefore(dir);
  return h;
}
/** What `--clear-copies` says of each copy, by its folder. */
function cleared(h) {
  const result = run(h.f, ['review', '--clear-copies', '--tree', h.tree]);
  assert.equal(result.code, 0, shown(result));
  return (dir) => result.out.split('\n').find((line) => line.includes(` ${dir}: `)) || '';
}
/** The item `id` reads `status` in the ledger of the tree. */
function nowReads(h, id, status) {
  const state = path.join(h.tree, '.specs-inferno/state.yaml');
  const text = fs.readFileSync(state, 'utf8');
  const at = text.indexOf(`- id: ${id}`);
  writeFile(state, text.slice(0, at) + text.slice(at).replace('status: pending', `status: ${status}`));
}

test('a copy of before whose review is recorded goes, and one whose review nobody recorded stays, also where its file is written', () => {
  const h = before(['a-one', 'a-two', 'a-three']);
  recordedOnly(h.tree, 'a-one');
  h.wrote('a-three', '# of this round\n');
  const line = cleared(h);
  const [contract, quality] = copiesOf(h.tree, 'a-one');
  assert.equal(line(contract), `removed ${contract}: the contract review of a-one (alpha), recorded`);
  assert.equal(line(quality), `removed ${quality}: the quality review of a-one (alpha), recorded`);
  const kept = [...copiesOf(h.tree, 'a-three'), ...copiesOf(h.tree, 'a-two')];
  assert.deepEqual(detached(h.tree), [...kept].sort());
  for (const dir of kept) assert.match(line(dir), /^left .*, not recorded yet$/);
  // The record of a review removes its copies, as it did.
  h.wrote('a-two');
  assert.equal(h.record('a-two', 'two').code, 0);
  assert.deepEqual(detached(h.tree), copiesOf(h.tree, 'a-three').sort());
});

test('one whose reader is asked for an answer stays until that is recorded, and one of an item that landed since its print goes', () => {
  const h = before(['a-one', 'a-two', 'a-three']);
  const mutants = (caught) => `mutants:\n  - criterion: 1\n    file: src/b.ts\n    line: 1\n    find: a\n    replace: b\n    caught: ${caught}\n`;
  const text = fs.readFileSync(path.join(h.tree, lensFile('a-two')), 'utf8').replace(/^mutants:[^]*?(?=^\S|(?![^]))/m, '');
  write(h.tree, lensFile('a-two'), `${text}${mutants('none')}`);
  recordedOnly(h.tree, 'a-two');
  nowReads(h, 'a-three', 'completed');
  const [answers] = copiesOf(h.tree, 'a-two');
  const line = cleared(h);
  assert.equal(line(answers), `left ${answers}: the contract review of a-two (alpha), recorded, and its reader may still answer a criterion`);
  assert.deepEqual(detached(h.tree), [...copiesOf(h.tree, 'a-one'), answers].sort());
  write(h.tree, lensFile('a-two'), `${text}${mutants('yes')}`);
  recordedOnly(h.tree, 'a-two', 'rev-answers');
  assert.match(cleared(h)(answers), /^removed .*, recorded$/);
});

test('one of an item that had landed before its print waits for that review', () => {
  const h = deltas();
  nowReads(h, 'a-one', 'completed');
  git(h.tree, ['commit', '-qam', 'a-one landed']);
  assert.equal(h.call('--item', 'a-one').code, 3);
  const [dir] = copiesOf(h.tree, 'a-one');
  for (const copy of detached(h.tree)) asBefore(copy);
  assert.match(cleared(h)(dir), /^left .*: the contract review of a-one \(alpha\), not recorded yet$/);
  recordedOnly(h.tree, 'a-one');
  cleared(h);
  assert.deepEqual(detached(h.tree), []);
});

test('the copy of an intent review goes by the intent the branch builds, and a name that two intents give, or none, goes by hand', () => {
  const other = '  - id: beta\n    title: "beta"\n    status: in_progress\n    depends_on_intents: []\n    work_items:\n      - id: a-two\n        title: "a-two"\n        kind: behavior\n        complexity: low\n        status: pending\n        depends_on: []\n';
  const h = before(['a-one', 'a-two']);
  const head = git(h.tree, ['rev-parse', 'HEAD']);
  const [intent, strange] = ['intent', 'a-nine-contract'].map((name) => copyPath(h.tree, name));
  for (const dir of [intent, strange]) {
    git(h.tree, ['worktree', 'add', '-q', '--detach', dir]);
    writeFile(noteFile(dir), JSON.stringify({ tree: fs.realpathSync(h.tree), head, failed: '' }));
  }
  const twice = copiesOf(h.tree, 'a-two');
  recordedOnly(h.tree, 'a-two');
  fs.appendFileSync(path.join(h.tree, '.specs-inferno/state.yaml'), other);
  const line = cleared(h);
  assert.equal(line(intent), `left ${intent}: the intent review of alpha, not recorded yet`);
  for (const dir of [strange, ...twice]) assert.equal(line(dir), `left ${dir}: a copy whose note names no review. When it is nobody's, remove it with git worktree remove ${dir}`);
  write(h.tree, '.specs-inferno/intents/alpha/review.yaml', `verdict: clean\n${signature(head, 'rev-intent')}`);
  git(h.tree, ['add', '-A']);
  git(h.tree, ['commit', '-qm', 'the intent review']);
  assert.equal(cleared(h)(intent), `removed ${intent}: the intent review of alpha, recorded`);
  git(h.tree, ['worktree', 'add', '-q', '--detach', intent]);
  writeFile(noteFile(intent), JSON.stringify({ tree: fs.realpathSync(h.tree), head, failed: '' }));
  git(h.tree, ['checkout', '-q', '-b', 'of-no-intent']);
  assert.match(cleared(h)(intent), /: a copy whose note names no review\. /);
});

test('a copy of before stays where the plan took another name since its print, for the review that moved along is an older one', () => {
  const h = before(['a-one']);
  git(h.tree, ['mv', '.specs-inferno/intents/alpha', '.specs-inferno/intents/gamma']);
  const state = path.join(h.tree, '.specs-inferno/state.yaml');
  writeFile(state, fs.readFileSync(state, 'utf8').replace('- id: alpha', '- id: gamma'));
  git(h.tree, ['add', '-A']);
  git(h.tree, ['commit', '-qm', 'another name']);
  const line = cleared(h);
  for (const dir of copiesOf(h.tree, 'a-one')) assert.match(line(dir), /^left .*: a copy whose note names no review\. /);
});

test('a copy of before that a process is at work in, that stands on a branch or that is still being made stays', { skip: !LINUX && 'needs /proc' }, async (t) => {
  const h = before(['a-one', 'a-two']);
  const [busy, branched] = copiesOf(h.tree, 'a-one');
  const [halfway, free] = copiesOf(h.tree, 'a-two');
  for (const id of ['a-one', 'a-two']) recordedOnly(h.tree, id);
  const at = worker(t, busy);
  git(branched, ['checkout', '-q', '-b', 'kept-by-hand']);
  writeFile(noteFile(halfway), JSON.stringify({ tree: noteOf(halfway).tree }));
  const line = cleared(h);
  assert.ok(line(busy).endsWith(`, recorded, and process ${at.pid} runs in it`), line(busy));
  assert.match(line(branched), /, which stands on branch kept-by-hand\. When it is nobody's/);
  assert.match(line(halfway), /: a copy whose note names no review\. When it is nobody's/);
  assert.match(line(free), /^removed /);
  await at.end();
});
