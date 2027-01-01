'use strict';

/**
 * The host of the suites on what answers an item's review (run-review-answer.test.cjs and
 * run-review-named.test.cjs): a-one built with its first review printed, and what may change its files
 * after that, a builder's turn, a peer's commit, a spec commit and a fold of the base.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { git, write } = require('./review-fixture.cjs');
const { acceptedPast, loggedPast } = require('./run-attribution-fixture.cjs');
const { QCLEAN, QUALITY, REVIEW, host, ledger, shown } = require('./run-review-quality-fixture.cjs');

const SPEC = '.specs-inferno/intents/alpha/work-items/a-one.md';
const LEDGER = '.specs-inferno/state.yaml';
const GUARD = 'src/gift-card-guard.ts';
const OTHER = 'src/a2.test.ts';
const code = (a, z = 1) => `export const a = ${a};\n//\n//\n//\n//\nexport const z = ${z};\n`;
const field = (h, key) => new RegExp(`${key}: (\\S+)`).exec(ledger(h.tree))[1];
const verify = (h) => assert.equal(h.at(['verify-item', 'a-one']).code, 0);
const commitAll = (tree, message) => { git(tree, ['add', '-A']); git(tree, ['commit', '-qm', message]); };

/** The peer a-two changes src/a.ts in a dispatch of its own, and commits it under its own trailer. */
function peer(h, body = code(3, 5)) {
  const id = loggedPast(h.tree, h.fixture.cache, 'a-two');
  write(h.tree, 'src/a.ts', body);
  acceptedPast(h.tree, h.fixture.cache, id, ['src/a.ts']);
  commitAll(h.tree, 'a peer\n\nItem: a-two');
}

/** The dispatch id of a dispatch-log of a-one with `flags`. */
const logged = (h, ...flags) => {
  const result = h.at(['dispatch-log', 'alpha', '--item', 'a-one', ...flags, '--json']);
  assert.equal(result.code, 0, shown(result));
  return JSON.parse(result.out).dispatch_id;
};
const accept = (h, id, files) => {
  const accepted = h.at(['accept-dispatch', id, '--changed-paths', JSON.stringify(files)]);
  assert.equal(accepted.code, 0, shown(accepted));
};

/** Why a builder goes out while a review is printed and not recorded (run-dispatch-round.cjs). */
const WHY = ['--why', 'the user asked for it'];

/** One builder's turn on a-one, logged, its grants, and accepted, and committed when it wrote a file. */
function turn(h, files, { granted = [], why = [] } = {}) {
  const id = logged(h, '--tier', 'cheap', '--agent', 'b', ...why);
  for (const file of granted) assert.equal(h.at(['grant', id, '--path', file]).code, 0);
  for (const [file, body] of Object.entries(files)) write(h.tree, file, body);
  accept(h, id, Object.keys(files));
  if (Object.keys(files).length > 0) commitAll(h.tree, 'a turn\n\nItem: a-one');
}

function recorded(h, body, files = ['src/a.ts']) {
  const list = `files: [${files.join(', ')}]`;
  write(h.tree, REVIEW, body.replace('files: [src/a.ts]', list));
  write(h.tree, QUALITY, QCLEAN.replace('files: [src/a.ts]', list));
  return h.review();
}

/** The spec changed in one commit that changes no code. */
function specChanged(h) {
  write(h.tree, SPEC, fs.readFileSync(path.join(h.tree, SPEC), 'utf8').replace(/^(# .*)$/m, '$1\n\nThe spec line.'));
  git(h.tree, ['commit', '-qam', 'the spec']);
}

/** The record of the last review moved to the moment `at`, in the commit that made it, so that a later one shows its own. */
function dated(h, at) {
  write(h.tree, LEDGER, ledger(h.tree).replace(/reviewed_at: \S+/, `reviewed_at: ${at}`));
  git(h.tree, ['commit', '-qa', '--amend', '--no-edit']);
}

/** A fold of main that changes src/a.ts. */
function folded(h) {
  write(h.fixture.root, 'src/a.ts', code(1, 9));
  git(h.fixture.root, ['commit', '-qam', 'a change on main']);
  git(h.tree, ['merge', '-q', '--no-edit', 'main']);
}

/** a-one built and its first review printed; `files` are more the base holds, `options` more of the host (repo in review-fixture.cjs). */
function printed(files = {}, options = {}) {
  const h = host({ ...options, files: { 'src/a.ts': code(1), [OTHER]: '// t\n', ...files }, change: { 'src/a.ts': code(2) } });
  turn(h, { 'src/a.ts': code(3) });
  assert.equal(h.review().code, 3);
  return h;
}

/** `review --item` prints the recorded findings and who takes them, and neither a delta nor a settle. */
function open(h) {
  const result = h.review();
  assert.equal(result.code, 2, shown(result));
  assert.match(result.out, /^FINDING .*\n(?:.*\n)*next /m);
  assert.match(result.out, /^review a-one fix, read at [0-9a-f]+: no correction of its findings since$/m);
  assert.doesNotMatch(result.out, /settle owed|^dispatch /m);
  return result;
}

module.exports = { GUARD, OTHER, SPEC, WHY, accept, code, commitAll, dated, field, folded, logged, open, peer, printed, recorded, specChanged, turn, verify };
