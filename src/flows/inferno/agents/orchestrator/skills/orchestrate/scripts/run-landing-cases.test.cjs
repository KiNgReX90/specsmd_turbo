'use strict';

/**
 * The tester cases of a run a landing rides in (`delivery.landings`, run-landing.cjs). A landing answers
 * for its own change, so the run's own part is asked alone too: what the landing answered never answers
 * for the run, and what the landing changed is never asked of the run.
 */

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

const cases = require('./run-cases.cjs');
const lib = require('./run-lib.cjs');
const lanes = require('./run-lanes-fixture.cjs');
const { tempDir } = require('./test-temp.cjs');
const { writeFile } = require('./test-write.cjs');

const { BRANCH, commit, git, write } = lanes;
const CASES = `cases:
  files:
    - path: integration/TEST-CASES.md
      case: '^### (TC-\\d+)'
  tests: ["integration/*.test.mjs"]
  sources: ["src/**"]
`;
const CARD = 'integration/card.test.mjs';
const SHOP = 'integration/shop.test.mjs';
/** A test of case `id` that wants `value`. */
const block = (id, value) => `test("${id} the page shows the balance", () => {\n  shows("${value}");\n});\n`;

/** A run beside a main that holds the cases TC-1 and TC-2, each with its test, on a host that names its landings. */
function opened(t) {
  const f = lanes.fixture(t, `${lanes.config({ smoke: '0' })}${CASES}`.replace('base_branch: main', 'base_branch: main\n  landings: ["direct/**"]'));
  git(f.tree, 'checkout', '-q', 'main');
  write(f.tree, 'integration/TEST-CASES.md', '### TC-1 The gift card balance\nThe card page shows 25.\n\n### TC-2 The shop balance\nThe shop page shows 25.\n');
  for (const [file, id] of [[CARD, 'TC-1'], [SHOP, 'TC-2']]) write(f.tree, file, block(id, '25'));
  commit(f.tree, 'the cases and their tests');
  git(f.tree, 'checkout', '-q', BRANCH);
  git(f.tree, 'merge', '-q', '--ff-only', 'main');
  return f;
}

/** Commit `files` on the branch checked out, answering `answered` when it is given. */
function change(f, files, answered) {
  for (const [file, body] of Object.entries(files)) write(f.tree, file, body);
  git(f.tree, 'add', '-A');
  git(f.tree, 'commit', '-q', '--allow-empty', '-m', 'a change', ...(answered ? ['-m', `Cases: ${answered}`] : []));
}

/** The landing `name`, cut from `from` with one commit, merged into the run unless `merged` is false. */
function ride(f, name, from, files, answered, merged = true) {
  git(f.tree, 'checkout', '-q', '-b', name, from);
  change(f, files, answered);
  git(f.tree, 'checkout', '-q', BRANCH);
  if (merged) git(f.tree, 'merge', '-q', '--no-ff', '-m', 'the landing rides', name);
}

/** What the check of an integrate or a gate refuses the run for, or null. */
const refused = (f) => cases.refusal(f.tree, lib.readConfig(f.tree), `${git(f.tree, 'merge-base', 'HEAD', 'main')}..HEAD`, null, 'main');

/** The cases that check asks the run to answer, or null. */
function asked(f) {
  const result = refused(f);
  return result && result.payload.unanswered.map((entry) => entry.case);
}

test('a landing\'s Cases line answers nothing for the run it rides in, at integrate and at the gate', (t) => {
  const f = opened(t);
  change(f, { [CARD]: block('TC-1', '30') });
  ride(f, 'direct/x', 'main', { [SHOP]: block('TC-2', '30') }, 'TC-1, TC-2');
  const tip = git(f.tree, 'rev-parse', '--short', 'direct/x');
  for (const step of ['integrate', 'gate']) {
    const result = lanes.run(f, step);
    assert.equal(result.code, 2, `${step}: ${result.out}${result.err}`);
    assert.match(result.out, new RegExp(`^without what the landing ${tip} in this branch answered for its own change:\\nunanswered TC-1 `, 'm'), step);
    assert.doesNotMatch(result.out, /unanswered TC-2/, step);
  }
  change(f, {}, 'TC-1');
  for (const step of ['integrate', 'gate']) lanes.passed(lanes.run(f, step));
});

test('nor does one cut from the run after the change it would answer for', (t) => {
  const f = opened(t);
  change(f, { [CARD]: block('TC-1', '30') });
  ride(f, 'direct/x', 'HEAD', { 'docs/landing.md': 'the landing\n' }, 'TC-1');
  assert.deepEqual(asked(f), ['TC-1']);
  change(f, {}, 'TC-1');
  assert.equal(asked(f), null);
});

test('nor does one whose copy the base holds by now, once the run folded that base', (t) => {
  const f = opened(t);
  change(f, { [CARD]: block('TC-1', '30') });
  ride(f, 'direct/x', 'main', { 'docs/landing.md': 'the landing\n' }, 'TC-1');
  git(f.tree, 'checkout', '-q', 'main');
  git(f.tree, 'cherry-pick', '-x', 'direct/x');
  git(f.tree, 'checkout', '-q', BRANCH);
  git(f.tree, 'merge', '-q', '--no-edit', 'main');
  assert.deepEqual(asked(f), ['TC-1']);
});

test('what landings changed and answered is asked of them alone, also once main moved past them, and the run\'s own answer holds beside theirs', (t) => {
  const f = opened(t);
  ride(f, 'direct/x', 'main', { [CARD]: block('TC-1', '30') }, 'TC-1');
  ride(f, 'direct/y', 'main', { [SHOP]: block('TC-2', '30') }, 'TC-2');
  git(f.tree, 'checkout', '-q', 'main');
  change(f, { 'docs/main.md': 'main moved\n' });
  git(f.tree, 'checkout', '-q', BRANCH);
  git(f.tree, 'merge', '-q', '--no-edit', 'main');
  assert.equal(asked(f), null);
  // Cut from the main the run folded and never merged, so that fold is no landing of it.
  git(f.tree, 'branch', '-q', 'direct/z', 'main');
  change(f, { [SHOP]: block('TC-2', '35') });
  assert.deepEqual(asked(f), ['TC-2']);
  const tips = ['direct/x', 'direct/y'].map((name) => git(f.tree, 'rev-parse', name));
  assert.deepEqual(refused(f).payload.landings, tips);
  assert.equal(refused(f).out[0], `without what the landings ${tips.map((tip) => git(f.tree, 'rev-parse', '--short', tip)).join(', ')} in this branch answered for their own change:`);
  change(f, {}, 'TC-2');
  assert.equal(asked(f), null);
});

test('of two landings that conflict the run answers for what it resolved, and for nothing else they changed', (t) => {
  const f = opened(t);
  ride(f, 'direct/x', 'main', { [CARD]: block('TC-1', '30') }, 'TC-1');
  ride(f, 'direct/y', 'main', { [CARD]: block('TC-1', '35'), [SHOP]: block('TC-2', '35') }, 'TC-1, TC-2', false);
  assert.throws(() => git(f.tree, 'merge', '-q', '--no-ff', 'direct/y'));
  change(f, { [CARD]: block('TC-1', '35') });
  assert.deepEqual(asked(f), ['TC-1']);
  change(f, {}, 'TC-1');
  assert.equal(asked(f), null);
});

test('with a git too old to tell a landing\'s change from a base that moved past it, the run answers for that change too', (t) => {
  const f = opened(t);
  ride(f, 'direct/x', 'main', { [CARD]: block('TC-1', '30') }, 'TC-1');
  const bin = tempDir('inferno-old-git-');
  const real = process.env.PATH;
  writeFile(path.join(bin, 'git'), `#!/bin/sh\n[ "$1" = merge-tree ] && { echo no tree; exit 129; }\nPATH='${real}' exec git "$@"\n`, { mode: 0o755 });
  process.env.PATH = `${bin}${path.delimiter}${real}`;
  t.after(() => { process.env.PATH = real; });
  assert.equal(asked(f), null);
  git(f.tree, 'checkout', '-q', 'main');
  change(f, { 'docs/main.md': 'main moved\n' });
  git(f.tree, 'checkout', '-q', BRANCH);
  git(f.tree, 'merge', '-q', '--no-edit', 'main');
  assert.deepEqual(asked(f), ['TC-1']);
  change(f, {}, 'TC-1');
  assert.equal(asked(f), null);
});

test('a merged branch the key does not name answers for the run as the run\'s own commits do', (t) => {
  const f = opened(t);
  change(f, { [CARD]: block('TC-1', '30') });
  ride(f, 'side', 'main', { 'docs/side.md': 'no landing\n' }, 'TC-1');
  assert.equal(asked(f), null);
});

test('an unanswered change of the landing itself is refused as before, and one merged on the base itself is asked once, with its answer', (t) => {
  const f = opened(t);
  ride(f, 'direct/x', 'main', { [CARD]: block('TC-1', '30') });
  assert.deepEqual([asked(f), refused(f).payload.landings], [['TC-1'], undefined]);
  const g = opened(t);
  ride(g, 'direct/x', 'main', { [CARD]: block('TC-1', '30') }, 'TC-1', false);
  git(g.tree, 'checkout', '-q', 'main');
  const from = git(g.tree, 'rev-parse', 'HEAD');
  git(g.tree, 'merge', '-q', '--no-ff', '-m', 'the landing lands', 'direct/x');
  assert.equal(cases.refusal(g.tree, lib.readConfig(g.tree), `${from}..HEAD`, null, 'main'), null);
});
