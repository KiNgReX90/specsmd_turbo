'use strict';

// An item is built and reviewed beside the one it depends on, and lands after it. Its review and `frontier` named its
// integrate as the next step all the same, and that call, run as printed, was refused. Both say now what lands first.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { CONFIG, INTENT_TREE, READY, STATE, git, repo, run, worktree, write } = require('./review-fixture.cjs');
const { landLine, landsAfter } = require('./run-release.cjs');

const shown = (result) => result.out + result.err;
const reviews = (item) => ['', 'quality/'].map((folder) => `.specs-inferno/intents/alpha/reviews/${folder}${item}.yaml`);
const FILES = { 'a-one': 'src/a.ts', 'a-two': 'src/b.ts' };

/** Both items built, a-two after a-one, and neither landed. */
function host() {
  const fixture = repo({ config: `${CONFIG}${READY}`, state: STATE });
  const tree = worktree(fixture, INTENT_TREE);
  const at = (...args) => run(fixture, [...args, '--tree', tree]);
  const build = (item) => {
    const sent = at('dispatch-log', 'alpha', '--item', item, '--tier', 'strong', '--agent', 'builder', '--json');
    assert.equal(sent.code, 0, shown(sent));
    write(tree, FILES[item], `${fs.readFileSync(path.join(tree, FILES[item]), 'utf8')}// built by ${item}\n`);
    assert.equal(at('accept-dispatch', JSON.parse(sent.out).dispatch_id, '--changed-paths', JSON.stringify([FILES[item]])).code, 0);
    assert.equal(at('verify-item', item).code, 0);
    git(tree, ['commit', '-qm', `${item} built\n\nItem: ${item}`, '--', FILES[item]]);
  };
  let round = 0;
  /** The record of a review of `item`, both lenses `verdict` clean, or the contract's one minor finding. */
  const review = (item, minor = '') => {
    round += 1;
    assert.equal(at('review', '--item', item).code, 3);
    const [contract, quality] = reviews(item);
    const clean = `item: ${item}\nverdict: clean\nfiles: [${FILES[item]}]\n`;
    write(tree, contract, minor ? `${clean.replace('clean', 'fix')}${minor}` : clean);
    write(tree, quality, clean);
    return at('review', '--item', item, '--reviewer', `rev-${round}`, '--quality-reviewer', `rev-q${round}`);
  };
  build('a-one');
  build('a-two');
  return { fixture, tree, at, review };
}

const MINOR = 'findings:\n  - criterion: AC1 the value reads two\n    file: src/b.ts\n    line: 1\n    evidence: the name b reads as nothing\n    fix: name it count\n    severity: minor\n';

test('a clean review and frontier say which item lands before the next one, and name its integrate alone once that one has', () => {
  const h = host();
  const recorded = h.review('a-two');
  assert.equal(recorded.code, 0, shown(recorded));
  assert.match(recorded.out, /^then, once a-one is integrated, run\.cjs integrate --item a-two /m);
  assert.match(h.at('review', '--item', 'a-two').out, /^then, once a-one is integrated, run\.cjs integrate --item a-two /m);
  assert.match(h.at('frontier', 'alpha').out, /^built a-two owes its integrate, after a-one$/m);

  assert.match(h.review('a-one').out, /^then run\.cjs integrate --item a-one /m);
  assert.match(h.at('frontier', 'alpha').out, /^built a-one owes its integrate$/m);
  const landed = h.at('integrate', '--item', 'a-one');
  assert.equal(landed.code, 0, shown(landed));
  assert.match(h.at('review', '--item', 'a-two').out, /^then run\.cjs integrate --item a-two /m);
  assert.match(h.at('frontier', 'alpha').out, /^built a-two owes its integrate$/m);
});

test('a settled review says so too', () => {
  const h = host();
  assert.equal(h.review('a-two', MINOR).code, 2);
  const sent = h.at('dispatch-log', 'alpha', '--item', 'a-two', '--tier', 'strong', '--agent', 'builder', '--json');
  assert.equal(sent.code, 0, shown(sent));
  write(h.tree, 'src/b.ts', 'export const count = 2;\n');
  assert.equal(h.at('accept-dispatch', JSON.parse(sent.out).dispatch_id, '--changed-paths', '["src/b.ts"]').code, 0);
  assert.equal(h.at('verify-item', 'a-two').code, 0);
  git(h.tree, ['commit', '-qm', 'a-two corrected\n\nItem: a-two', '--', 'src/b.ts']);
  const settled = h.at('review', '--item', 'a-two');
  assert.equal(settled.code, 0, shown(settled));
  assert.match(settled.out, /settled[^]*^then, once a-one is integrated, run\.cjs integrate --item a-two /m);
});

test('a completed item that lands again to be proved waits on nothing', () => {
  const tree = repo().root;
  const intent = (status) => ({ id: 'alpha', items: [{ id: 'a-one', status: 'pending', depends_on: [] }, { id: 'a-two', status, depends_on: ['a-one'] }] });
  assert.deepEqual(landsAfter(tree, intent('in_progress'), 'a-two'), ['a-one']);
  assert.deepEqual(landsAfter(tree, intent('completed'), 'a-two'), []);
  assert.match(landLine(tree, intent('completed'), 'a-two'), /^then run\.cjs integrate --item a-two /);
});
