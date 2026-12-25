'use strict';

// An item waited for the integrate of the one before it, and so its builder stood still through that
// one's review, mutants, prove and checks. Where those read the commit in a tree beside, the next builder
// goes out at the commit; items still land in the order they depend on each other.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { CONFIG, INTENT_TREE, READY, STATE, git, repo, reviewed, run, worktree, write } = require('./review-fixture.cjs');

const shown = (result) => result.out + result.err;
const entry = (id, after) => `      - id: ${id}\n        title: "${id}"\n        kind: docs-only\n        complexity: medium\n        status: pending\n        depends_on: [${after}]\n`;
const spec = (id, after, editable, required = 'src/a.ts') => `---\nid: ${id}\ntitle: "${id}"\nintent: alpha\nstatus: pending\ndepends_on: [${after}]\n---\n\n# Work Item: ${id}\n\n` +
  `## Execution Manifest\n\ncontext:\n  required:\n    - path: ${required}\n      reason: why\nownership:\n  editable:\n    - ${editable}\n`;
const read = (tree, rel) => fs.readFileSync(path.join(tree, rel), 'utf8');
const SPEC = (id) => `.specs-inferno/intents/alpha/work-items/${id}.md`;

/** The plan of a-one and a-two after it, with each item of `more` as `{ after, editable, required }`, on a host whose fresh worktree is ready. */
function plan({ more = {}, config = `${CONFIG}${READY}` } = {}) {
  const ids = Object.keys(more);
  const fixture = repo({
    config, state: `${STATE}${ids.map((id) => entry(id, more[id].after)).join('')}`,
    files: Object.fromEntries(ids.map((id) => [SPEC(id), spec(id, more[id].after, more[id].editable, more[id].required)])),
  });
  const tree = worktree(fixture, INTENT_TREE);
  const at = (...args) => run(fixture, [...args, '--tree', tree]);
  const send = (id, ...extra) => at('dispatch-log', 'alpha', '--item', id, '--tier', 'strong', '--agent', 'builder', ...extra);
  const sent = (id, ...extra) => {
    const result = send(id, '--json', ...extra);
    assert.equal(result.code, 0, shown(result));
    return JSON.parse(result.out).dispatch_id;
  };
  /** One build of `id` over `file`: dispatched, accepted, its check and proof, and committed unless told not to. */
  const build = (id, file, body, { grant = null, proof = true, landed = true } = {}) => {
    const dispatch = sent(id);
    if (grant) assert.equal(at('grant', dispatch, '--path', grant).code, 0);
    write(tree, file, body);
    assert.equal(at('accept-dispatch', dispatch, '--changed-paths', JSON.stringify([file])).code, 0);
    if (proof) assert.equal(at('verify-item', id).code, 0);
    if (landed) git(tree, ['commit', '-qam', `${id} built`]);
  };
  const lines = () => at('frontier', 'alpha').out.split('\n');
  const line = (id) => lines().filter((one) => new RegExp(`^(?:ready|waiting|dispatched|built|blocked) ${id}\\b`).test(one)).join('\n');
  return { fixture, tree, at, send, sent, build, lines, line, payload: () => JSON.parse(at('frontier', 'alpha', '--json').out) };
}

test('an item is ready at the commit of the one before it, once that commit is what its proof read, and its builder goes out beside the review', () => {
  const h = plan();
  const refused = (stage) => {
    assert.equal(h.line('a-two'), 'waiting a-two on a-one', stage);
    assert.match(h.send('a-two').err, /\[WAITING\] refusing to dispatch a-two: it waits on a-one, which is neither integrated nor committed with a verify-item proof of what HEAD holds\. Verify and commit a-one, then run frontier\.$/m, stage);
  };
  refused('nobody took it');
  h.build('a-one', 'src/a.ts', 'export const a = 2;\n', { landed: false });
  refused('proved and not committed');
  git(h.tree, ['commit', '-qam', 'a-one built']);
  assert.equal(h.line('a-one'), 'built a-one owes its review record');
  assert.match(h.line('a-two'), /^ready a-two medium docs-only /);
  assert.deepEqual(h.payload().dispatch, ['a-two']);

  h.build('a-one', 'src/a.ts', 'export const a = 3;\n', { proof: false, landed: false });
  refused('edited after its commit');
  git(h.tree, ['commit', '-qam', 'a-one corrected']);
  refused('committed as no proof read it');
  assert.equal(h.at('verify-item', 'a-one').code, 0);
  h.sent('a-two');
  assert.match(h.line('a-two'), /^dispatched a-two: /);
  write(h.tree, 'src/a.ts', 'export const a = 4;\n');
  assert.match(h.line('a-two'), /^dispatched a-two: /, 'an item with a builder stands where it stands while the one before it is corrected');
});

test('a red proof and a ladder that ended at the user release nothing, and neither does a commit on a host whose steps read the tree itself', () => {
  const red = plan();
  red.build('a-one', 'src/a.ts', 'export const a = 2;\n');
  assert.match(red.line('a-two'), /^ready /);
  const state = '.specs-inferno/state.yaml';
  write(red.tree, state, read(red.tree, state).replace('- id: a-one\n', '- id: a-one\n        review: fix\n        review_misses: 9\n'));
  assert.match(red.line('a-one'), /^blocked a-one/);
  assert.equal(red.line('a-two'), 'waiting a-two on a-one');

  const failing = plan();
  write(failing.tree, SPEC('a-one'), read(failing.tree, SPEC('a-one')).replace('ownership:', 'finalize_check: "false"\nownership:'));
  git(failing.tree, ['commit', '-qam', 'a check that fails']);
  failing.build('a-one', 'src/a.ts', 'export const a = 2;\n', { proof: false });
  assert.equal(failing.at('verify-item', 'a-one').code, 2);
  assert.equal(failing.line('a-two'), 'waiting a-two on a-one');

  const inPlace = plan({ config: CONFIG });
  inPlace.build('a-one', 'src/a.ts', 'export const a = 2;\n');
  assert.equal(inPlace.line('a-two'), 'waiting a-two on a-one');
  assert.match(inPlace.send('a-two').err, /it waits on a-one, which is not integrated\. Integrate a-one, then run frontier\.$/m);
});

test('an item that owns a file a correction of one before it may need waits for that integrate, by the spec, by a grant and through another item', () => {
  const h = plan({ more: { 'a-three': { after: 'a-one', editable: 'docs/guides/' }, 'a-four': { after: 'a-two', editable: 'src/a.ts' } } });
  h.build('a-one', 'src/a.ts', 'export const a = 2;\n', { grant: 'docs/guides/cards.md' });
  assert.match(h.line('a-two'), /^ready /);
  assert.equal(h.line('a-three'), 'waiting a-three on a-one (shares docs/guides/cards.md)');
  assert.match(h.send('a-three').err, /\[WAITING\] refusing to dispatch a-three: it waits on a-one \(shares docs\/guides\/cards\.md\), whose correction may need that file\. Integrate a-one, then run frontier\.$/m);
  assert.equal(h.line('a-four'), 'waiting a-four on a-two, a-one (shares src/a.ts)');
  h.build('a-two', 'src/b.ts', 'export const b = 3;\n');
  assert.equal(h.line('a-four'), 'waiting a-four on a-one (shares src/a.ts)', 'the item two before it');
  assert.deepEqual(h.payload().waiting.map(({ id, on }) => [id, on]), [
    ['a-three', [{ id: 'a-one', shares: 'docs/guides/cards.md' }]], ['a-four', [{ id: 'a-one', shares: 'src/a.ts' }]]]);

  reviewed(run, h.fixture, h.tree, ['a-one']);
  const landed = h.at('integrate', '--item', 'a-one');
  assert.equal(landed.code, 0, shown(landed));
  assert.match(h.line('a-three'), /^ready /);
  assert.match(h.line('a-four'), /^ready /);
});

test('a path the plan let an item cite because the one before it makes it has to be there at that one\'s commit', () => {
  const h = plan({ more: { 'a-three': { after: 'a-one', editable: 'src/c.ts', required: 'src/a2.test.ts' } } });
  assert.equal(h.line('a-three'), 'waiting a-three on a-one');
  h.build('a-one', 'src/a.ts', 'export const a = 2;\n');
  assert.match(h.at('frontier', 'alpha').out, /^INVALID a-three: context\.required path does not exist: src\/a2\.test\.ts, and a-one, which owns it, was committed without creating it$/m);
});

test('items land in the order they depend on each other, alone or in one landing', () => {
  const h = plan();
  h.build('a-one', 'src/a.ts', 'export const a = 2;\n');
  h.build('a-two', 'src/b.ts', 'export const b = 3;\n');
  reviewed(run, h.fixture, h.tree, ['a-one', 'a-two']);
  for (const extra of [[], ['--detach']]) {
    const refused = h.at('integrate', '--item', 'a-two', ...extra);
    assert.equal(refused.code, 2, shown(refused));
    assert.match(refused.err, /\[WAITING\] refusing to integrate a-two: it depends on a-one, which is not integrated, and items land in that order\. Run run\.cjs integrate --item a-one --detach .* then integrate a-two$/m);
  }
  const both = h.at('integrate', '--items', 'a-one,a-two');
  assert.equal(both.code, 0, shown(both));
});

test('a correction that changes a file a later item\'s builder was told to read prints it until that builder is sent again', () => {
  // a-three waits on a-one too, and its builder reads another file.
  const h = plan({ more: { 'a-three': { after: 'a-one', editable: 'src/c.ts', required: 'src/b.ts' } } });
  h.build('a-one', 'src/a.ts', 'export const a = 2;\n');
  h.sent('a-three');
  h.build('a-two', 'src/b.ts', 'export const b = 3;\n');
  const deltas = () => h.lines().filter((one) => one.startsWith('delta '));
  assert.deepEqual(deltas(), [], 'the commit its builder started from holds no change since');
  h.build('a-one', 'src/a.ts', 'export const a = 5;\n');
  assert.deepEqual(deltas(), ['delta a-two src/a.ts']);
  assert.deepEqual(h.payload().delta, [{ item: 'a-two', path: 'src/a.ts' }]);

  // A dispatch no builder takes hands nobody the line.
  assert.equal(h.at('dispatch-log', 'alpha', '--item', 'a-two', '--no-builder').code, 0);
  assert.deepEqual(deltas(), ['delta a-two src/a.ts']);
  h.sent('a-two');
  assert.deepEqual(deltas(), []);
});

test('a correction is granted no file of the next item while that one\'s dispatch is open', () => {
  const h = plan();
  h.build('a-one', 'src/a.ts', 'export const a = 2;\n');
  h.sent('a-two');
  const again = h.sent('a-one');
  const refused = h.at('grant', again, '--path', 'src/b.ts');
  assert.notEqual(refused.code, 0, shown(refused));
  assert.match(shown(refused), /a-two/);
});
