'use strict';

// What a clean review of an intent planned since RULES_FROM owes after a fold: nothing where git merged it, and where a
// person resolved it those resolutions alone (run-review-fold.cjs), as long as nothing else changed the item. An intent
// planned before reads the whole range again, as it always did.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { spawnSync } = require('node:child_process');

const lib = require('./run-lib.cjs');
const { CONFIG, STATE, git, reviewed, run, write } = require('./review-fixture.cjs');
const { CLEAN, QCLEAN, QUALITY, REVIEW, firstRound, host, ledger, shown } = require('./run-review-quality-fixture.cjs');
const { deltas, dispatches, itemLines } = require('./run-review-items-fixture.cjs');
const { handOnly } = require('./run-review-fold.cjs');
const { RULES_FROM } = require('./run-rules.cjs');

const A = 'src/a.ts';
const OTHER = 'src/a2.test.ts';
/** What a-two owns, the item after a-one. */
const [NEXT, DOC] = ['src/b.ts', 'docs/b.md'];
const planned = (state) => state.replace('    status: in_progress\n', `    status: in_progress\n    flow: ${RULES_FROM}\n`);

/** Five lines of `name`, those of `edits` (from one) with the value it gives. */
const lines = (name, edits = {}) => [1, 2, 3, 4, 5].map((n) => `export const ${name}${n} = ${edits[n] ?? n};\n`).join('');
/** What the item makes of the two files it owns, over the base's. */
const BUILT = { [A]: lines('a', { 5: 50 }), [OTHER]: lines('t', { 5: 50 }) };

function commit(tree, files, message) {
  for (const [file, text] of Object.entries(files)) write(tree, file, text);
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', message]);
}

/** a-one built and read clean by both lenses, or as `round` records it, its files listed as `files`, in an intent planned `since` the rule or before it. */
function clean({ since = true, config = CONFIG, files = A, more = {}, round = null } = {}) {
  const h = host({ config, state: since ? planned(STATE) : STATE, files: { [A]: lines('a'), [OTHER]: lines('t'), ...more }, change: BUILT });
  const list = (body) => body.replace(`[${A}]`, `[${files}]`);
  const first = round ? round(h) : firstRound(h, list(CLEAN), list(QCLEAN));
  if (first) assert.equal(first.code, 0, shown(first));
  return h;
}

/** Merge `side` and finish the merge with `kept`, the files a hand wrote, where it does not finish itself; returns its short sha. */
function merged(tree, side, kept = null) {
  const done = spawnSync('git', ['merge', '-q', '--no-ff', '--no-edit', side], { cwd: tree, encoding: 'utf8' });
  assert.equal(done.status === 0, kept === null, done.stdout + done.stderr);
  if (kept) commit(tree, kept, `merge ${side}, resolved by hand`);
  return git(tree, ['rev-parse', '--short', 'HEAD']);
}

/** A fold of main, which changed `files`. */
function folded(h, files, kept = null) {
  commit(h.fixture.root, files, 'main moved');
  return merged(h.tree, 'main', kept);
}

const handLine = (sha, file) => `  hand ${sha} ${file}: read only what git show --remerge-diff ${sha} -- ${file} shows; the rest stands as the clean review read it`;
const foldLine = (sha, files) => `  fold ${sha} resolved ${files} by hand: read it as part of the change, and judge whether both sides' goals survive: ` +
  `git show --remerge-diff ${sha} -- ${files}`;
/** The lines of each dispatch of `out` that say what of a fold to read. */
const told = (out) => dispatches(out).map((sent) => sent.filter((line) => /^ {2}(hand|fold) /.test(line)));

/** The review is owed, and each of its `lenses` readers is told `expected` of the folds. */
function owes(h, expected, lenses = 2) {
  const sent = h.review();
  assert.equal(sent.code, 3, shown(sent));
  assert.match(sent.out, /^review owed for a-one: /m);
  assert.deepEqual(told(sent.out), Array(lenses).fill(expected), sent.out);
  return sent;
}

/** What `handOnly` says of a-one as the ledger has it, or as `changed` has it, in this process. */
function asked(h, changed = {}) {
  const config = lib.readConfig(h.tree);
  const intent = lib.readLedger(h.tree).intents.find(({ id }) => id === 'alpha');
  const item = { ...intent.items.find(({ id }) => id === 'a-one'), ...changed };
  return handOnly(h.tree, { intent, item, config, files: [A], editable: [A, OTHER], rel: REVIEW, qualityRel: QUALITY });
}

test('a fold resolved by hand in one hunk owes that hunk alone, and once it is read clean the item lands', () => {
  const h = clean();
  const from = git(h.tree, ['rev-parse', '--short', `${/review_commit: (\S+)/.exec(ledger(h.tree))[1]}`]);
  const sha = folded(h, { [A]: lines('a', { 1: 10, 5: 500 }) }, { [A]: lines('a', { 1: 10, 5: 550 }) });

  const sent = owes(h, [handLine(sha, A)]);
  for (const one of dispatches(sent.out)) {
    assert.ok(one.includes(`  range ${from}..${sha} paths ${A}`), 'the record binds every file of the last review');
    assert.ok(one.includes("  in what a hand line shows, judge whether both sides' goals survive: a side it dropped is a finding unless a spec or the brief says that side goes"));
  }
  const prints = spawnSync('git', ['show', '--remerge-diff', sha, '--', A], { cwd: h.tree, encoding: 'utf8' }).stdout;
  assert.deepEqual(prints.split('\n').filter((line) => /^[-+ ] *export/.test(line) && !line.startsWith(' ')),
    ['-export const a5 = 50;', '-export const a5 = 500;', '+export const a5 = 550;'], 'what main changed in line 1 is git\'s own and not shown');
  assert.match(run(h.fixture, ['integrate', '--item', 'a-one', '--tree', h.tree]).err, /a-one: a file it lists changed since its review/);

  write(h.tree, REVIEW, `${CLEAN}read: ${from}..${sha}\n`);
  // One lens wrote its file: the dispatch of the other goes out again as it was.
  const waits = h.review();
  assert.equal(waits.code, 3, shown(waits));
  assert.deepEqual(told(waits.out), [[handLine(sha, A)]], waits.out);
  write(h.tree, QUALITY, `${QCLEAN}read: ${from}..${sha}\n`);
  const recorded = h.review();
  assert.equal(recorded.code, 0, shown(recorded));
  const lands = run(h.fixture, ['integrate', '--item', 'a-one', '--tree', h.tree]);
  assert.equal(lands.code, 0, shown(lands));
});

test('a fold git merged by itself owes no reading, and the checks run on the folded tree', () => {
  const config = CONFIG.replace('echo integrate ran', 'sh check.sh');
  const h = clean({ config, more: { 'check.sh': '! grep -q "a1 = 10" src/a.ts\n' } });
  folded(h, { [A]: lines('a', { 1: 10 }) });
  const stands = h.review();
  assert.equal(stands.code, 0, shown(stands));
  assert.match(stands.out, /^review a-one clean for the current files/m);
  const red = run(h.fixture, ['integrate', '--item', 'a-one', '--tree', h.tree]);
  assert.notEqual(red.code, 0, shown(red));
  assert.match(shown(red), /sh check\.sh/);
  assert.doesNotMatch(shown(red), /changed since its review/);
});

test('an intent planned before the rule reads the whole range after a hand resolution, as it did', () => {
  const h = clean({ since: false });
  const sha = folded(h, { [A]: lines('a', { 1: 10, 5: 500 }) }, { [A]: lines('a', { 1: 10, 5: 550 }) });
  const sent = owes(h, [foldLine(sha, A)]);
  assert.doesNotMatch(sent.out, /hand line/);
});

test('a resolution that kept the item\'s side whole is told beside one that did not, and so is one in a file no list holds', () => {
  const h = clean();
  const both = folded(h, { [A]: lines('a', { 5: 500 }), [OTHER]: lines('t', { 5: 500 }) }, { [A]: lines('a', { 5: 550 }), [OTHER]: BUILT[OTHER] });
  owes(h, [handLine(both, A), handLine(both, OTHER)]);

  const late = clean();
  const sha = folded(late, { [OTHER]: lines('t', { 5: 500 }) }, { [OTHER]: lines('t', { 5: 550 }) });
  const sent = owes(late, [handLine(sha, OTHER)]);
  assert.match(sent.out, /^review owed for a-one: src\/a2\.test\.ts changed since the last review, which does not list it$/m);
  write(late.tree, REVIEW, `${CLEAN}read: ${/^ {2}range (\S+)/m.exec(sent.out)[1]}\n`);
  assert.deepEqual(told(late.review().out), [[handLine(sha, OTHER)]], 'the reader that is waited for is told the same');
});

test('the reader sent again is told the same where a sibling changed an owned file that the review does not list', () => {
  const h = clean();
  const sha = folded(h, { [A]: lines('a', { 5: 500 }) }, { [A]: lines('a', { 5: 550 }) });
  commit(h.tree, { [OTHER]: lines('t', { 1: 10, 5: 50 }) }, 'a-two built\n\nItem: a-two');
  const sent = owes(h, [handLine(sha, A)]);
  write(h.tree, REVIEW, `${CLEAN}read: ${/^ {2}range (\S+)/m.exec(sent.out)[1]}\n`);
  assert.deepEqual(told(h.review().out), [[handLine(sha, A)]]);
});

test('a reader that is waited for is sent again in a clone without the commit the clean review read', () => {
  const h = clean();
  git(h.tree, ['filter-branch', '-f', '--msg-filter', 'cat; echo; echo Reworded', 'main..HEAD']);
  const clone = path.join(path.dirname(h.fixture.root), 'clone');
  git(h.fixture.root, ['clone', '-q', '--no-local', '--branch', git(h.tree, ['rev-parse', '--abbrev-ref', 'HEAD']), h.tree, clone]);
  const review = () => run(h.fixture, ['review', '--item', 'a-one', '--tree', clone], clone);
  const sent = review();
  assert.equal(sent.code, 3, shown(sent));
  assert.match(sent.out, /^review owed for a-one: this clone does not hold /);
  write(clone, REVIEW, `${CLEAN}read: ${/^ {2}range (\S+)/m.exec(sent.out)[1]}\n`);
  const again = review();
  assert.equal(again.code, 3, shown(again));
  assert.equal(dispatches(again.out).length, 1, shown(again));
});

test('each of two folds a hand resolved is told, and no clean one, no work of the item after it and no resolution in that item\'s file', () => {
  const h = clean({ files: `${A}, ${NEXT}` });
  commit(h.tree, { [NEXT]: 'export const b = 3;\n', [DOC]: 'ours\n' }, 'a-two built\n\nItem: a-two');
  const first = folded(h, { [A]: lines('a', { 5: 500 }), [DOC]: 'theirs\n' }, { [A]: lines('a', { 5: 550 }), [DOC]: 'both\n' });
  folded(h, { [A]: lines('a', { 1: 10, 5: 500 }) });
  folded(h, { [DOC]: 'theirs again\n' }, { [DOC]: 'both again\n' });
  const last = folded(h, { [A]: lines('a', { 1: 10, 5: 600 }) }, { [A]: lines('a', { 1: 10, 5: 650 }) });
  owes(h, [handLine(first, A), handLine(last, A)]);
});

test('a lens that never read the item reads it whole beside the one that reads the resolution', () => {
  const h = clean({ round: ({ fixture, tree }) => reviewed(run, fixture, tree, ['a-one'], [A]) });
  const sha = folded(h, { [A]: lines('a', { 5: 500 }) }, { [A]: lines('a', { 5: 550 }) });
  assert.deepEqual(told(h.review().out), [[handLine(sha, A)], [foldLine(sha, A)]]);
});

test('a commit of the item beside the fold, a merge that is no fold and one of more than two sides owe the whole range', () => {
  const h = clean();
  const sha = folded(h, { [A]: lines('a', { 5: 500 }) }, { [A]: lines('a', { 5: 550 }) });
  owes(h, [handLine(sha, A)]);
  commit(h.tree, { [A]: lines('a', { 2: 20, 5: 550 }) }, 'a-one again');
  owes(h, [foldLine(sha, A)]);

  const side = clean();
  const sides = folded(side, { [A]: lines('a', { 5: 500 }) }, { [A]: lines('a', { 5: 550 }) });
  git(side.tree, ['checkout', '-q', '-b', 'side', 'HEAD^']);
  commit(side.tree, { [A]: lines('a', { 5: 51 }) }, 'beside the run');
  git(side.tree, ['checkout', '-q', '-']);
  merged(side.tree, 'side', { [A]: lines('a', { 5: 551 }) });
  owes(side, [foldLine(sides, A)]);

  const three = clean();
  commit(three.fixture.root, { [DOC]: 'of a third side\n' }, 'main moved');
  git(three.fixture.root, ['branch', 'third']);
  git(three.fixture.root, ['reset', '-q', '--hard', 'HEAD^']);
  commit(three.fixture.root, { [A]: lines('a', { 1: 10 }) }, 'main moved elsewhere');
  git(three.tree, ['merge', '-q', '--no-edit', 'main', 'third']);
  write(three.tree, A, lines('a', { 1: 10, 5: 51 }));
  git(three.tree, ['commit', '-qa', '--amend', '--no-edit']);
  owes(three, [foldLine(git(three.tree, ['rev-parse', '--short', 'HEAD']), A)]);
});

test('a fold of a base rewritten since is told only where a hand decided every file of it', () => {
  const rewritten = (theirs, kept) => {
    const h = clean({ files: `${A}, ${OTHER}` });
    const sha = folded(h, theirs, kept);
    git(h.fixture.root, ['commit', '-q', '--amend', '-m', 'main moved, in other words']);
    return { h, sha };
  };
  const whole = rewritten({ [A]: lines('a', { 5: 500 }) }, { [A]: lines('a', { 5: 550 }) });
  owes(whole.h, [handLine(whole.sha, A)]);
  const part = rewritten({ [A]: lines('a', { 5: 500 }), [OTHER]: lines('t', { 1: 10 }) }, { [A]: lines('a', { 5: 550 }) });
  owes(part.h, [foldLine(part.sha, A)]);
});

test('only a clean review that binds the bytes of its commit is owed a part, and an answer nobody read owes the whole', () => {
  const h = clean();
  const from = git(h.tree, ['rev-parse', 'HEAD']);
  assert.equal(asked(h), null, 'nothing changed');
  const sha = folded(h, { [A]: lines('a', { 5: 500 }) }, { [A]: lines('a', { 5: 550 }) });
  assert.deepEqual(asked(h), [{ sha, files: [A] }]);
  for (const review of ['fix', 'settled']) assert.equal(asked(h, { review }), null, review);
  assert.equal(asked(h, { rules: undefined }), null);
  assert.equal(asked(h, { review_commit: `${from}~2` }), null, 'the item changed since as well');
  assert.equal(asked(h, { review_hash: 'a'.repeat(64) }), null, 'the review read other bytes than its commit holds, as after a rewrite');
  commit(h.tree, { [DOC]: 'ours\n' }, 'a-two built');
  folded(h, { [DOC]: 'theirs\n' }, { [DOC]: 'both\n' });
  assert.deepEqual(asked(h), [{ sha, files: [A] }], 'a fold resolved in no file of the item is not named');

  const cache = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = h.fixture.cache;
  try {
    const proof = path.join(lib.cacheDir(h.tree), 'item-proofs', 'alpha', 'a-one.json');
    const answer = { test: 'sells', gone: [], because: 'the same steps', read: 'it' };
    write(path.dirname(proof), path.basename(proof), JSON.stringify({ items: ['a-one'], diff: { paths: [A] }, tests_changed: { guarded: [{ file: A, answer }] } }));
    assert.equal(asked(h), null);
    fs.rmSync(proof);
    assert.deepEqual(asked(h), [{ sha, files: [A] }]);
  } finally {
    if (cache === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = cache;
  }
});

test('one reader over two items is told the resolution of each under its own line', () => {
  const two = ['a-one', 'a-two'];
  const h = deltas({ reviewed: [] });
  write(h.tree, '.specs-inferno/state.yaml', planned(ledger(h.tree)));
  git(h.tree, ['commit', '-qam', 'planned since the rule']);
  for (const id of two) {
    h.wrote(id);
    assert.equal(h.record(id, id).code, 0);
  }
  commit(h.f.root, { 'src/a.ts': 'theirs\n', 'src/b.ts': 'theirs\n' }, 'main moved');
  const sha = merged(h.tree, 'main', { 'src/a.ts': 'both\n', 'src/b.ts': 'both\n' });
  const sent = h.call('--items', two.join(','));
  assert.equal(sent.code, 3, shown(sent));
  for (const reader of dispatches(sent.out)) {
    assert.deepEqual(two.map((id) => itemLines(reader, id).filter((line) => /^ {2}(hand|fold) /.test(line))), [[handLine(sha, 'src/a.ts')], [handLine(sha, 'src/b.ts')]]);
  }
});

test('beside a first review a fold counts for what the hand made of it, and not for what main brought', () => {
  // Main changes the first line, where the two meet, and adds more at the end than one reader takes.
  const text = (first, end = 0) => `${first}\n${'as it was\n'.repeat(12)}${'a line of main\n'.repeat(end)}`;
  const h = deltas({ reviewed: [], files: { 'src/a.ts': text('of a-one') } });
  write(h.tree, '.specs-inferno/state.yaml', planned(ledger(h.tree)));
  commit(h.tree, { 'src/a.ts': text('built a-one') }, 'planned since the rule, and a-one built');
  h.wrote('a-one');
  assert.equal(h.record('a-one', 'a-one').code, 0);
  commit(h.f.root, { 'src/a.ts': text('theirs', 600) }, 'main moved');
  const sha = merged(h.tree, 'main', { 'src/a.ts': text('both', 600) });
  const sent = h.call('--items', 'a-one,a-five');
  assert.equal(sent.code, 3, shown(sent));
  for (const reader of dispatches(sent.out)) assert.ok(itemLines(reader, 'a-one').includes(handLine(sha, 'src/a.ts')), sent.out);
});
