'use strict';

// A record runs a mutant's test in the tree its commit is proven in. A test that names the intent tree by its
// path read that tree there and not the mutant, so it is refused. But the last review may hold such a test from
// before there was a tree beside, and its reviewer of this round never wrote it: that one is carried with . in
// place of the path.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { INTENT_TREE, READY, git, run, worktree, write } = require('./review-fixture.cjs');
const { CAUGHT_ONE, CONFIG, REVIEW, STRONG_TWO, SURVIVES_TWO, itemReview, mutantRepo, read, record, withMutants } = require('./run-review-mutants-fixture.cjs');

const STATE = '.specs-inferno/state.yaml';
const QUALITY = REVIEW.replace('a-one', 'quality/a-one');
const shown = (result) => result.out + result.err;
const quoted = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** An intent's own worktree of the mutants' host, whose checks run in place until its config names a bootstrap. */
function host(config = CONFIG) {
  const fixture = mutantRepo({ config });
  const tree = worktree(fixture, INTENT_TREE);
  return {
    fixture, tree, proof: `${fs.realpathSync(tree)}.proof`,
    beside: (name) => path.join(path.dirname(fixture.root), name),
    at: (...args) => run(fixture, [...args, '--tree', tree]),
    commit: (rel, body) => {
      write(tree, rel, body);
      git(tree, ['add', '--', rel]);
      git(tree, ['commit', '-qm', `change ${rel}\n\nItem: a-one`, '--', rel]);
    },
  };
}

/** The entry with its test run in `dir`, which it names, and where it ran written beside the tree. */
const from = (dir, entry) => entry.replace('test: node', `test: cd ${dir} && pwd >> ../where && node`);

/** A host whose first review was recorded in place by tests that name the tree, its survivor corrected since and a tree beside for the next record. */
function recordedInPlace() {
  const h = host();
  write(h.tree, REVIEW, withMutants(from(h.tree, CAUGHT_ONE), from(h.tree, SURVIVES_TWO)));
  const first = record(h.fixture, [], h.tree);
  assert.match(first.out, /^mutants: 2 ran, 1 caught, 1 survived/m, shown(first));
  h.commit('.specs-inferno/config.yaml', `${CONFIG}${READY}`);
  h.commit('checks/two.expect', 'src/a.ts a2 = 2\n');
  fs.rmSync(h.beside('where'));
  const owed = h.at('review', '--item', 'a-one');
  assert.equal(owed.code, 3, shown(owed));
  const range = `read: ${/write read: (\S+) into/.exec(owed.out)[1]}\n`;
  write(h.tree, QUALITY, `item: a-one\nverdict: clean\nfiles: [src/a.ts]\n${range}`);
  return { ...h, range, last: read(h.tree, REVIEW) };
}

const second = (h) => record(h.fixture, ['--quality-reviewer', 'rev-q'], h.tree);

test('a mutant recorded by the tree\'s own path is carried with . in its place and runs on the commit', () => {
  const h = recordedInPlace();
  write(h.tree, REVIEW, `${itemReview('')}${h.range}`);
  const again = second(h);
  assert.equal(again.code, 0, shown(again));
  assert.match(again.out, /^mutants: 1 ran, 1 caught, 0 survived/m);
  assert.deepEqual([...new Set(fs.readFileSync(h.beside('where'), 'utf8').trim().split('\n'))], [h.proof]);
  const file = read(h.tree, REVIEW);
  assert.equal(file.split('test: "cd . && pwd').length, 3, file);
  assert.doesNotMatch(file, new RegExp(quoted(h.tree)));
});

test('what this round\'s reviewer wrote by that path is refused, and a copy of what the last record holds is not', () => {
  const h = recordedInPlace();
  write(h.tree, REVIEW, `${withMutants(from(h.tree, STRONG_TWO))}${h.range}`);
  const refused = second(h);
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, new RegExp(`TREE_PATH\\] this step runs in ${quoted(h.proof)}, and "cd .*a2\\.expect.*" names ${quoted(h.tree)} by its path`));
  assert.ok(!fs.existsSync(h.beside('where')));
  const entries = /^mutants:\n(?: .*\n)+/m.exec(h.last)[0].replace(/^ {4}(?:caught|why|at): .*\n/gm, '');
  write(h.tree, REVIEW, `${itemReview(entries)}${h.range}`);
  const again = second(h);
  assert.equal(again.code, 0, shown(again));
  assert.match(again.out, /^mutants: 1 ran, 1 caught, 0 survived/m);
  assert.match(read(h.tree, STATE), /id: a-one\n(?:.*\n)*?\s*review: clean\n/);
});
