'use strict';

/**
 * The tester cases of a run a landing rides in (`delivery.landings`, run-landing.cjs). A landing answers
 * for its own change, so the run's own part is asked alone too: what the landing answered never answers
 * for the run, and what the landing changed is never asked of the run.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const cases = require('./run-cases.cjs');
const { withRange } = require('./run-landing.cjs');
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

/** The landings `direct/x` and `direct/y`, each cut from the run and holding main by a merge of its own, ride in a run that folded that main: each shares two last commits with it. */
function sharing(t) {
  const f = opened(t);
  change(f, { 'docs/run.md': 'the run\n' });
  const own = git(f.tree, 'rev-parse', 'HEAD');
  git(f.tree, 'checkout', '-q', 'main');
  change(f, { 'docs/main.md': 'main moved\n' });
  for (const name of ['x', 'y']) {
    git(f.tree, 'checkout', '-q', '-b', `cut/${name}`, own);
    git(f.tree, 'merge', '-q', '-m', `main for ${name}`, 'main');
  }
  git(f.tree, 'checkout', '-q', BRANCH);
  git(f.tree, 'merge', '-q', '--no-edit', 'main');
  ride(f, 'direct/x', 'cut/x', { [CARD]: block('TC-1', '30') }, 'TC-1');
  ride(f, 'direct/y', 'cut/y', { [SHOP]: block('TC-2', '30') }, 'TC-2');
  return f;
}

/** Put a `git` first on the PATH that runs the shell line `first` before it hands its arguments to the real one, which `real` calls. */
function shim(t, first) {
  const bin = tempDir('inferno-old-git-');
  const rest = process.env.PATH;
  writeFile(path.join(bin, 'git'), `#!/bin/sh\nreal() { PATH='${rest}' command git "$@"; }\n${first}\nPATH='${rest}' exec git "$@"\n`, { mode: 0o755 });
  process.env.PATH = `${bin}${path.delimiter}${rest}`;
  t.after(() => { process.env.PATH = rest; });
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
  shim(t, '[ "$1" = merge-tree ] && { echo no tree; exit 129; }');
  assert.equal(asked(f), null);
  git(f.tree, 'checkout', '-q', 'main');
  change(f, { 'docs/main.md': 'main moved\n' });
  git(f.tree, 'checkout', '-q', BRANCH);
  git(f.tree, 'merge', '-q', '--no-edit', 'main');
  assert.deepEqual(asked(f), ['TC-1']);
  change(f, {}, 'TC-1');
  assert.equal(asked(f), null);
});

test('with a git that merges commits and no bare tree, landings that share two last commits with the run are asked alone as well', (t) => {
  const f = sharing(t);
  shim(t, '[ "$1" = merge-tree ] && for arg; do [ "$(real cat-file -t "${arg#--merge-base=}" 2>/dev/null)" = tree ] && exit 128; done');
  assert.equal(asked(f), null);
  change(f, { [SHOP]: block('TC-2', '35') });
  assert.deepEqual(asked(f), ['TC-2']);
});

test('asking again writes no object and no ref, whoever asks, whenever, and under any git config', (t) => {
  const f = sharing(t);
  const stored = () => [git(f.tree, 'cat-file', '--batch-all-objects', '--batch-check'), git(f.tree, 'for-each-ref')];
  const [objects, refs] = stored();
  assert.equal(asked(f), null);
  const once = stored();
  assert.equal(once[1], refs);
  const written = once[0].split('\n').filter((row) => / commit /.test(row) && !objects.includes(row)).map((row) => row.split(' ')[0]);
  assert.equal(written.length, 2);
  for (const commit of written) assert.equal(git(f.tree, 'show', '-s', '--format=%an %at %cn %ct', commit), 'inferno 0 inferno 0');
  for (const [key, value] of [['user.name', 'Someone Else'], ['author.email', 'else@example.com'], ['commit.gpgSign', 'true'], ['gpg.program', 'false'], ['i18n.commitEncoding', 'latin1']]) {
    git(f.tree, 'config', key, value);
  }
  const later = { GIT_AUTHOR_DATE: '2001-01-01T00:00:00Z', GIT_COMMITTER_DATE: '2001-01-01T00:00:00Z', GIT_COMMITTER_NAME: 'Someone Else' };
  const before = Object.keys(later).map((key) => [key, process.env[key]]);
  t.after(() => { for (const [key, value] of before) if (value === undefined) delete process.env[key]; else process.env[key] = value; });
  Object.assign(process.env, later);
  assert.equal(asked(f), null);
  assert.deepEqual(stored(), once);
});

test('a git that ends a merge as a conflict and writes no tree gave no answer', (t) => {
  const f = opened(t);
  shim(t, '[ "$1" = merge-tree ] && exit 1');
  assert.equal(withRange(f.tree, 'HEAD', { held: 'HEAD~1', tip: 'main' }), null);
});

test('a script of the host that names no base gets the answer integrate gets', (t) => {
  const f = opened(t);
  const byHost = (...rest) => cases.refusal(f.tree, lib.readConfig(f.tree), `${git(f.tree, 'merge-base', 'HEAD', 'main')}..HEAD`, ...rest);
  ride(f, 'direct/x', 'main', { [CARD]: block('TC-1', '30') }, 'TC-1');
  assert.deepEqual([refused(f), byHost(), byHost(null, null)], [null, null, null]);
  change(f, { [SHOP]: block('TC-2', '35') });
  assert.deepEqual(byHost().out, refused(f).out);
  assert.match(byHost().out.join('\n'), /unanswered TC-2/);
});

test('a script that names no base gets the one the intent records before the config\'s, as integrate does', (t) => {
  const f = opened(t);
  write(f.tree, '.specs-inferno/state.yaml', 'intents:\n  - id: demo\n    status: in_progress\n    base_branch: main\n');
  ride(f, 'direct/x', 'main', { [CARD]: block('TC-1', '30') }, 'TC-1');
  const { delivery, ...config } = lib.readConfig(f.tree);
  const range = `${git(f.tree, 'merge-base', 'HEAD', 'main')}..HEAD`;
  for (const base of [{}, { base_branch: BRANCH }]) {
    assert.equal(cases.refusal(f.tree, { ...config, delivery: { landings: delivery.landings, ...base } }, range), null, JSON.stringify(base));
  }
  assert.equal(cases.refusal(f.tree, config, range), null, 'no delivery at all');
  // The run's own change, which only the landing answers: the config's base alone would read that answer as the run's.
  change(f, { [SHOP]: block('TC-2', '35') });
  ride(f, 'direct/y', 'main', { 'docs/y.md': 'y\n' }, 'TC-2');
  const own = { ...config, delivery: { landings: delivery.landings, base_branch: BRANCH } };
  assert.match(cases.refusal(f.tree, own, range).out.join('\n'), /unanswered TC-2/);
  fs.rmSync(path.join(f.tree, '.specs-inferno/state.yaml'));
  assert.equal(cases.refusal(f.tree, own, range), null);
  assert.match(cases.refusal(f.tree, own, range, null, 'main').out.join('\n'), /unanswered TC-2/, 'the base a caller names comes first');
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
