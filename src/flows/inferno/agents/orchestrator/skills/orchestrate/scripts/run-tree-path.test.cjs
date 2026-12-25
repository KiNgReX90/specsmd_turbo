'use strict';

// A record runs a mutant's test in the tree its commit is proven in. A test that names the intent tree by its
// path read that tree there and not the mutant, so it is refused. But the last review may hold such a test from
// before there was a tree beside, and its reviewer of this round never wrote it: that one is carried with . in
// place of the path. A test that names the reviewer's own copy reads no mutant in any tree, so no record runs it.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { INTENT_TREE, READY, git, run, worktree, write } = require('./review-fixture.cjs');
const { CAUGHT_ONE, CONFIG, INTENT_REVIEW, REVIEW, STRONG_TWO, SURVIVES_TWO, itemReview, mutantRepo, proposal, read, record, recordedByHand, withMutants } = require('./run-review-mutants-fixture.cjs');
const { copyPath } = require('./run-review-copy.cjs');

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

/** What a record says of a mutant whose test names a reviewer's copy. */
const ofCopy = (dir, n = 1) => new RegExp(`\\[BAD_REVIEW\\] .*: mutants entry ${n} names a reviewer's copy of the tree by its path in its test, "cd ${quoted(dir)} && .*: write \\. in place of that path\\. ` +
  'send this back to the reviewer that wrote the file, then run the same command again');

test('a mutant whose test names a reviewer\'s copy is refused before anything is planted, where the record runs in place and beside', () => {
  for (const config of [CONFIG, `${CONFIG}${READY}`]) {
    const h = host(config);
    for (const name of ['a-one-contract', 'a-one-quality']) {
      const dir = copyPath(h.tree, name);
      write(h.tree, REVIEW, withMutants(from('.', CAUGHT_ONE), from(dir, STRONG_TWO)));
      const refused = record(h.fixture, [], h.tree);
      assert.equal(refused.code, 2, shown(refused));
      assert.match(refused.err, ofCopy(dir, 2));
      assert.ok(!fs.existsSync(h.beside('where')));
      assert.doesNotMatch(read(h.tree, STATE), /review: /);
    }
    write(h.tree, REVIEW, withMutants(from('.', CAUGHT_ONE), from('.', STRONG_TWO)));
    assert.equal(record(h.fixture, [], h.tree).code, 0);
  }
});

test('the intent review refuses such a test too', () => {
  const h = host();
  write(h.tree, REVIEW, withMutants(CAUGHT_ONE));
  assert.equal(record(h.fixture, [], h.tree).code, 0);
  h.commit('.specs-inferno/intents/alpha/scan.yaml', 'lines: []\n');
  assert.equal(h.at('review').code, 3);
  const dir = copyPath(h.tree, 'intent');
  write(h.tree, INTENT_REVIEW, `verdict: clean\nmutants:\n${from(dir, proposal('a-one:2', { line: 2, find: 'a2 = 2', replace: 'a2 = 8', expect: 'checks/a2.expect' }))}`);
  const refused = h.at('review', '--reviewer', 'rev-i');
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, ofCopy(dir));
  assert.ok(!fs.existsSync(h.beside('where')));
});

test('a survivor recorded by such a test is carried with . in place of the copy, in both reviews, and runs where its mutant is', () => {
  const h = host();
  const survivor = (dir, criterion) => `${from(dir, STRONG_TWO).replace('criterion: 2', `criterion: ${criterion}`)}    caught: no\n`;
  const finding = (criterion, more = '') => `findings:\n  - criterion: ${criterion}\n    file: src/a.ts\n    line: 2\n    evidence: it stayed green\n    fix: make it red\n` +
    `    severity: major\n${more}    mutant: ${criterion}\n`;
  // The copy stands, so a test that runs in it is green over the mutant planted here.
  git(h.tree, ['worktree', 'add', '-q', '--detach', copyPath(h.tree, 'a-one-contract'), 'HEAD']);
  recordedByHand(h.tree, itemReview(`${finding(2)}mutants:\n${CAUGHT_ONE}    caught: yes\n${survivor(copyPath(h.tree, 'a-one-contract'), 2)}`, 'fix'), 'fix');
  write(h.tree, REVIEW, itemReview(''));
  const item = record(h.fixture, [], h.tree);
  assert.equal(item.code, 0, shown(item));
  assert.match(item.out, /^mutants: 1 ran, 1 caught, 0 survived/m);
  assert.equal(fs.readFileSync(h.beside('where'), 'utf8').trim().split('\n').at(-1), fs.realpathSync(h.tree));

  h.commit('.specs-inferno/intents/alpha/scan.yaml', 'lines: []\n');
  h.commit(INTENT_REVIEW, `verdict: fix\n${finding('a-one:2', '    owner: a-one\n')}mutants:\n${survivor(copyPath(h.tree, 'intent'), 'a-one:2')}` +
    `tree: ${'a'.repeat(64)}\ncommit: ${git(h.tree, ['rev-parse', 'HEAD'])}\nreviewer: rev-0\n`);
  const sent = h.at('review');
  assert.equal(sent.code, 3, shown(sent));
  write(h.tree, INTENT_REVIEW, 'verdict: clean\n');
  const intent = h.at('review', '--reviewer', 'rev-i');
  assert.equal(intent.code, 0, shown(intent));
  assert.match(intent.out, /^mutants: 1 ran, 1 caught, 0 survived/m);
});
