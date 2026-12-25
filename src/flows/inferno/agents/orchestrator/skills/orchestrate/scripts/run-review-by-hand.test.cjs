'use strict';

// A merge commit holds bytes of its own where somebody finished what git could not merge, or edited what git
// had merged. No builder made them and no reviewer read them. A clean review was owed again over such a file it
// lists. A minor-only fix settled over it as if the warm builder had written it, and a file of the item no
// review lists was passed by. Both owe the review now. What git merged itself owes nothing, as before.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { CONFIG, git, repo, reviewed, run, worktree, write } = require('./review-fixture.cjs');
const { OTHER, accept, code, commitAll, field, logged, printed, recorded, turn, verify } = require('./run-review-answer-fixture.cjs');
const { CLEAN, contractFix, host, shown } = require('./run-review-quality-fixture.cjs');

const LINES = (first, last, middle = 'middle') => `${first}\n\n\n\n${middle}\n\n\n\n${last}\n`;

/** Main moves `files`. */
function moved(root, files) {
  for (const [rel, body] of Object.entries(files)) write(root, rel, body);
  commitAll(root, 'main moved');
}

/** Merge `ref` into the run and leave `files` in the merge commit, whatever git made of them. Returns the merge. */
function byHand(tree, files, { ref = 'main', conflict = false } = {}) {
  const merge = () => git(tree, ['merge', '-q', '--no-ff', '--no-commit', ref]);
  if (conflict) assert.throws(merge);
  else merge();
  assert.equal(git(tree, ['diff', '--name-only', '--diff-filter=U']) !== '', conflict);
  for (const [rel, body] of Object.entries(files)) write(tree, rel, body);
  commitAll(tree, 'the fold, by hand');
  return git(tree, ['rev-parse', '--short', 'HEAD']);
}

/** The review step and the landing both owe the review of a-one, the step for `why`. */
function owes(h, why) {
  const step = h.review();
  assert.equal(step.code, 3, shown(step));
  assert.match(step.out, new RegExp(`^review owed for a-one: ${why}$`, 'm'));
  const landing = h.at(['integrate', '--item', 'a-one']);
  assert.equal(landing.code, 3, shown(landing));
  assert.match(landing.err, /ERROR \[ITEM_REVIEW_OWED\]/);
  return step.out;
}

function stands(h, says = /^review a-one clean for the current files/m) {
  const step = h.review();
  assert.equal(step.code, 0, shown(step));
  assert.match(step.out, says);
  const landing = h.at(['integrate', '--item', 'a-one']);
  assert.equal(landing.code, 0, shown(landing));
}

/** The warm builder's correction of the minor finding, proven. `fold` ran before it and its bytes were accepted. */
function correctedOver(h, fold, body) {
  assert.equal(recorded(h, contractFix('minor')).code, 2);
  const sha = fold(h);
  if (sha) accept(h, logged(h, '--no-builder'), ['src/a.ts']);
  turn(h, { 'src/a.ts': body });
  verify(h);
  return sha;
}

for (const [what, main, kept, conflict] of [
  ['resolved by hand', code(9), code(666), true],
  ['git had merged and somebody edited', code(1, 9), code(666, 9), false],
]) {
  test(`a minor-only fix does not settle over a fold ${what}: the delta reads it`, () => {
    const h = printed();
    const sha = correctedOver(h, () => {
      moved(h.fixture.root, { 'src/a.ts': main });
      return byHand(h.tree, { 'src/a.ts': kept }, { conflict });
    }, kept.replace('//', '// corrected'));

    const out = owes(h, `src/a\\.ts was left by hand in the fold ${sha}, and a settle takes only the warm builder's correction`);

    assert.equal(field(h, 'review'), 'fix');
    // The delta's reviewer gets the call that shows what the fold did to both sides.
    assert.match(out, new RegExp(`^ {2}fold ${sha} resolved src/a\\.ts by hand: .*git show --remerge-diff ${sha} -- src/a\\.ts$`, 'm'));
    assert.equal(recorded(h, CLEAN).code, 0);
    stands(h);
  });
}

test('a minor-only fix settles over a fold git merged itself, also under merge=union', () => {
  const h = printed();
  correctedOver(h, () => {
    moved(h.fixture.root, { 'src/a.ts': code(1, 9) });
    git(h.tree, ['merge', '-q', '--no-edit', 'main']);
    return null;
  }, code(4, 9));
  stands(h, /^review a-one settled at /m);

  const union = printed({ '.gitattributes': 'src/a.ts merge=union\n' });
  correctedOver(union, () => {
    moved(union.fixture.root, { 'src/a.ts': code(9) });
    git(union.tree, ['merge', '-q', '--no-edit', 'main']);
    return null;
  }, `${code(4)}// the count\n`);
  stands(union, /^review a-one settled at /m);
});

for (const [what, conflict] of [['git had merged', false], ['git could not merge', true]]) {
  test(`a clean review owes the delta over a file of the item it does not list once a fold ${what} was left by hand there`, () => {
    const h = printed();
    assert.equal(recorded(h, CLEAN).code, 0);
    if (conflict) {
      // A peer's commit on it is the peer's to have read.
      write(h.tree, OTHER, '// the peer\n');
      commitAll(h.tree, 'a peer\n\nItem: a-two');
      stands(h);
    }
    moved(h.fixture.root, { [OTHER]: '// the base\n' });
    byHand(h.tree, { [OTHER]: '// somebody wrote this\n' }, { conflict });
    const out = owes(h, 'src/a2\\.test\\.ts changed since the last review, which does not list it');
    assert.match(out, /^ {2}range \S+ paths src\/a\.ts src\/a2\.test\.ts$/m);
  });
}

test('a fold git merged itself owes no delta over a file of the item its clean review does not list', () => {
  const h = host({ files: { [OTHER]: LINES('one', 'two') }, change: { 'src/a.ts': 'export const a = 4;\n', [OTHER]: LINES('one', 'the item') } });
  assert.equal(h.review().code, 3);
  assert.equal(recorded(h, CLEAN).code, 0);
  moved(h.fixture.root, { [OTHER]: LINES('the base', 'two') });
  git(h.tree, ['merge', '-q', '--no-edit', 'main']);
  assert.equal(fs.readFileSync(path.join(h.tree, OTHER), 'utf8'), LINES('the base', 'the item'));
  stands(h);
});

test('a merge by hand counts on whatever line of the run it was made, and one the base made itself is the base\'s', () => {
  const branched = printed();
  assert.equal(recorded(branched, CLEAN).code, 0);
  git(branched.tree, ['checkout', '-q', '-b', 'inferno-item/alpha/a-one']);
  moved(branched.fixture.root, { [OTHER]: '// the base\n' });
  byHand(branched.tree, { [OTHER]: '// somebody wrote this\n' });
  git(branched.tree, ['checkout', '-q', '-']);
  git(branched.tree, ['merge', '-q', '--no-ff', '--no-edit', 'inferno-item/alpha/a-one']);
  owes(branched, 'src/a2\\.test\\.ts changed since the last review, which does not list it');

  const based = printed();
  assert.equal(recorded(based, CLEAN).code, 0);
  const { root } = based.fixture;
  git(root, ['checkout', '-q', '-b', 'side']);
  moved(root, { [OTHER]: '// the side\n' });
  git(root, ['checkout', '-q', 'main']);
  moved(root, { [OTHER]: '// main\n' });
  byHand(root, { [OTHER]: '// main and the side\n' }, { ref: 'side', conflict: true });
  git(based.tree, ['merge', '-q', '--no-edit', 'main']);
  stands(based);
});

test('a landing merged cleanly owes nothing there, nor does a merge its own branch holds, and one somebody edited in its merge owes the delta', () => {
  const landing = (merge, own = () => {}) => {
    const h = host({ config: CONFIG.replace('  base_branch: main\n', '  base_branch: main\n  landings: ["direct/**"]\n'), files: { [OTHER]: LINES('one', 'two') } });
    assert.equal(h.review().code, 3);
    assert.equal(recorded(h, CLEAN).code, 0);
    git(h.fixture.root, ['checkout', '-q', '-b', 'direct/x', 'main']);
    moved(h.fixture.root, { [OTHER]: LINES('the landing', 'two') });
    own(h.fixture.root);
    git(h.fixture.root, ['checkout', '-q', 'main']);
    merge(h.tree);
    return h;
  };
  const cleanly = (tree) => git(tree, ['merge', '-q', '--no-ff', '--no-edit', 'direct/x']);
  stands(landing(cleanly));
  stands(landing(cleanly, (root) => {
    git(root, ['checkout', '-q', '-b', 'side', 'main']);
    moved(root, { [OTHER]: LINES('the side', 'two') });
    git(root, ['checkout', '-q', 'direct/x']);
    byHand(root, { [OTHER]: LINES('the landing and the side', 'two') }, { ref: 'side', conflict: true });
  }));
  owes(landing((tree) => byHand(tree, { [OTHER]: LINES('the landing', 'by hand') }, { ref: 'direct/x' })),
    'src/a2\\.test\\.ts changed since the last review, which does not list it');
});

// --- the case registry, which every item owns and every fold touches ----------------------------

const REGISTRY = 'integration/TEST-CASES.md';
const block = (id, step) => `### ${id} A case\n1. ${step}\n`;
const CASES = `# Tester cases\n\n${block('TC-001', 'Open a gift card.')}\n${block('TC-002', 'Refund a gift card.')}`;

test('in a case registry only the item\'s own case left by hand owes the delta, and a sibling\'s case does not', () => {
  for (const [id, code_] of [['TC-002', 0], ['TC-001', 3]]) {
    const config = `${CONFIG}cases:\n  files:\n    - path: ${REGISTRY}\n      case: '^### (TC-\\d+)'\n`;
    const fixture = repo({ config, editable: ['src/a.ts', REGISTRY], files: { [REGISTRY]: CASES } });
    for (const [item, own] of [['a-one', 'TC-001'], ['a-two', 'TC-002']]) {
      const rel = `.specs-inferno/intents/alpha/work-items/${item}.md`;
      const text = fs.readFileSync(path.join(fixture.root, rel), 'utf8');
      write(fixture.root, rel, text.replace(/(?=## Execution Manifest)/, `## Notes\n\nThe tester proves ${own}.\n\n`));
    }
    commitAll(fixture.root, 'the cases');
    const tree = worktree(fixture);
    write(tree, 'src/a.ts', 'export const a = 4;\n');
    commitAll(tree, 'a-one');
    reviewed(run, fixture, tree, ['a-one'], ['src/a.ts']);
    const with_ = (step) => CASES.replace(block(id, id === 'TC-001' ? 'Open a gift card.' : 'Refund a gift card.'), block(id, step));
    write(tree, REGISTRY, with_('The run says this.'));
    commitAll(tree, 'a peer\n\nItem: a-two');
    moved(fixture.root, { [REGISTRY]: with_('Main says that.') });
    byHand(tree, { [REGISTRY]: with_('Somebody says both.') }, { conflict: true });
    const result = run(fixture, ['review', '--item', 'a-one', '--tree', tree]);
    assert.equal(result.code, code_, `${id}: ${shown(result)}`);
  }
});
