'use strict';

/**
 * A commit of the item after its clean or settled review, on a file of the item that review does not
 * list: the delta is owed over it, and no landing passes it by.
 */

const assert = require('node:assert/strict');
const test = require('node:test');

const { git, write } = require('./review-fixture.cjs');
const { unreadFiles } = require('./run-review-answer.cjs');
const { acceptedPast, loggedPast } = require('./run-attribution-fixture.cjs');
const { CLEAN, QCLEAN, QUALITY, REVIEW, block, contractFix, host, ledger, shown } = require('./run-review-quality-fixture.cjs');

const GUARD = 'src/gift-card-guard.ts';
const OWNED = 'src/a2.test.ts';
const LENSES = ['specsmd-inferno-reviewer', 'specsmd-inferno-reviewer-quality'];
const field = (h, key) => new RegExp(`${key}: (\\S+)`).exec(ledger(h.tree))[1];
const verify = (h) => assert.equal(h.at(['verify-item', 'a-one']).code, 0);

/** One builder's turn on a-one: logged, its grants, written, accepted and committed, under a-one's trailer unless `message` says otherwise. */
function turn(h, files, granted = [], why = [], message = 'a turn\n\nItem: a-one') {
  const id = JSON.parse(h.at(['dispatch-log', 'alpha', '--item', 'a-one', '--tier', 'cheap', '--agent', 'b', ...why, '--json']).out).dispatch_id;
  for (const file of granted) assert.equal(h.at(['grant', id, '--path', file]).code, 0);
  for (const [file, body] of Object.entries(files)) write(h.tree, file, body);
  const accepted = h.at(['accept-dispatch', id, '--changed-paths', JSON.stringify(Object.keys(files))]);
  assert.equal(accepted.code, 0, shown(accepted));
  git(h.tree, ['add', '-A']);
  git(h.tree, ['commit', '-qm', message]);
}

function recorded(h, contract, quality = QCLEAN) {
  write(h.tree, REVIEW, contract);
  write(h.tree, QUALITY, quality);
  return h.review();
}

/** a-one built, its first review printed over src/a.ts alone. */
function printed() {
  const h = host();
  turn(h, { 'src/a.ts': 'export const a = 3;\n' });
  assert.equal(h.review().code, 3);
  return h;
}

/** a-one with a clean review on record that lists src/a.ts alone. */
function clean() {
  const h = printed();
  const result = recorded(h, CLEAN);
  assert.equal(result.code, 0, shown(result));
  return h;
}

/** The delta is owed for `why`, each lens is sent the file, and integrate refuses the item with `refusal`. */
function owes(h, file, why = `${file} changed since the last review, which does not list it`, refusal = `${file} changed since its review, which does not list it, run `) {
  verify(h);
  const owed = h.review();
  assert.equal(owed.code, 3, shown(owed));
  assert.ok(owed.out.split('\n').includes(`review owed for a-one: ${why}`), shown(owed));
  for (const lens of LENSES) assert.match(block(owed.out, lens).join('\n'), new RegExp(`^ {2}range \\S+ paths src/a\\.ts ${file.replace(/[.]/g, '\\.')}$`, 'm'));
  const landed = h.at(['integrate', '--item', 'a-one']);
  assert.equal(landed.code, 3, shown(landed));
  assert.ok(shown(landed).includes(`a-one: ${refusal}`), shown(landed));
}

test('a granted file committed after a clean review owes the delta, and a clean one over it lands the item', () => {
  const h = clean();
  turn(h, { [GUARD]: 'export const guard = 1;\n' }, [GUARD]);
  owes(h, GUARD);
  const read = `files: [src/a.ts, ${GUARD}]`;
  const again = recorded(h, CLEAN.replace('files: [src/a.ts]', read), QCLEAN.replace('files: [src/a.ts]', read));
  assert.equal(again.code, 0, shown(again));
  assert.equal(h.at(['integrate', '--item', 'a-one']).code, 0);
});

test('a granted file committed with no item trailer after a clean review owes the delta by the claim its dispatch signed', () => {
  const h = clean();
  turn(h, { [GUARD]: 'export const guard = 1;\n' }, [GUARD], [], 'a turn');
  owes(h, GUARD);
});

test('a file the spec owns that the item first changes after its clean review owes the delta', () => {
  const h = clean();
  turn(h, { [OWNED]: '// a new proof\n' });
  owes(h, OWNED);
});

test('the same after a settled review', () => {
  const h = printed();
  assert.equal(recorded(h, contractFix('minor')).code, 2);
  turn(h, { 'src/a.ts': 'export const a = 4;\n' });
  verify(h);
  assert.equal(h.review().code, 0);
  assert.equal(field(h, 'review'), 'settled');
  turn(h, { [GUARD]: 'export const guard = 1;\n' }, [GUARD]);
  owes(h, GUARD);
});

test('a clean review owed again over a listed file names the new file beside it', () => {
  const h = clean();
  turn(h, { 'src/a.ts': 'export const a = 5;\n', [GUARD]: 'export const guard = 1;\n' }, [GUARD]);
  owes(h, GUARD, 'the item changed since the last review', 'a file it lists changed since its review, run ');
});

test('a commit between the read and a clean record takes the place of the landing line', () => {
  const h = printed();
  turn(h, { [OWNED]: '// while its reviewers read\n' }, [], ['--why', 'the user asked for it']);
  const result = recorded(h, CLEAN);
  assert.equal(result.code, 3, shown(result));
  assert.match(result.out, /the item changed after its reviewer read it at \S+, and that change is read before the item lands$/m);
});

test('a sibling\'s commit, a fold of main and a commit of the ledger owe nothing', () => {
  const changes = {
    sibling: (h) => { write(h.tree, OWNED, '// a peer\n'); git(h.tree, ['add', '-A']); git(h.tree, ['commit', '-qm', 'a peer\n\nItem: a-two']); },
    fold: (h) => {
      write(h.fixture.root, OWNED, '// main\n');
      git(h.fixture.root, ['add', '-A']);
      git(h.fixture.root, ['commit', '-qm', 'main']);
      git(h.tree, ['merge', '-q', '--no-edit', 'main']);
    },
    'fold of a base only origin holds': (h) => {
      write(h.fixture.root, OWNED, '// origin\n');
      git(h.fixture.root, ['add', '-A']);
      git(h.fixture.root, ['commit', '-qm', 'main']);
      git(h.fixture.root, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
      git(h.fixture.root, ['reset', '-q', '--hard', 'HEAD~1']);
      git(h.tree, ['merge', '-q', '--no-edit', 'origin/main']);
    },
    ledger: (h) => { write(h.tree, '.specs-inferno/intents/alpha/notes.md', 'a note\n'); git(h.tree, ['add', '-A']); git(h.tree, ['commit', '-qm', 'a note\n\nItem: a-one']); },
  };
  for (const [name, change] of Object.entries(changes)) {
    const h = clean();
    change(h);
    const still = h.review();
    assert.equal(still.code, 0, `${name}: ${shown(still)}`);
    assert.equal(h.at(['integrate', '--item', 'a-one']).code, 0, name);
  }
});

test('a commit that reaches the branch through a merge of the item\'s own branch owes the delta', () => {
  const h = clean();
  git(h.tree, ['checkout', '-q', '-b', 'inferno-item/alpha/a-one']);
  write(h.tree, OWNED, '// on the item\'s own branch\n');
  git(h.tree, ['add', '-A']);
  git(h.tree, ['commit', '-qm', 'a turn\n\nItem: a-one']);
  git(h.tree, ['checkout', '-q', '-']);
  git(h.tree, ['merge', '-q', '--no-ff', '--no-edit', 'inferno-item/alpha/a-one']);
  owes(h, OWNED);
});

test('the delta names the file the item changed and not the one its sibling changed beside it', () => {
  const h = clean();
  write(h.tree, OWNED, '// a peer\n');
  git(h.tree, ['add', '-A']);
  git(h.tree, ['commit', '-qm', 'a peer\n\nItem: a-two']);
  const id = loggedPast(h.tree, h.fixture.cache, 'a-one');
  write(h.tree, GUARD, 'export const guard = 1;\n');
  acceptedPast(h.tree, h.fixture.cache, id, [GUARD]);
  git(h.tree, ['add', '-A']);
  git(h.tree, ['commit', '-qm', 'a turn\n\nItem: a-one']);
  const owed = h.review();
  assert.equal(owed.code, 3, shown(owed));
  assert.match(owed.out, new RegExp(`^review owed for a-one: ${GUARD} changed since the last review, which does not list it$`, 'm'));
});

test('the files a review leaves unread are read from the item\'s claims only once a file it does not list changed', () => {
  const h = clean();
  const context = { intent: { id: 'alpha' }, config: {}, rel: REVIEW, item: { id: 'a-one', review_commit: field(h, 'review_commit') }, get claimed() { throw new Error('the claims were read'); } };
  assert.deepEqual(unreadFiles(h.tree, context, ['src/a.ts']), []);
  write(h.tree, 'src/a.ts', 'export const a = 9;\n');
  git(h.tree, ['commit', '-qam', 'a turn\n\nItem: a-one']);
  assert.deepEqual(unreadFiles(h.tree, context, ['src/a.ts']), []);
  assert.throws(() => unreadFiles(h.tree, context, []), /the claims were read/);
});
