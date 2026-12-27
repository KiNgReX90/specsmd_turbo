'use strict';

// The plain verify-item of an item that owns a journey runs the real-app prove last: not beside a red
// its builder clears first, and only where the base folds into HEAD without a conflict or a change to the
// item's diff, so no walk goes to a tree that cannot land. It reads nothing over a fold nobody finished. A
// fold after the prove owes a new one only when it moved what the prove covered, a later commit of the
// item always does, and an item that owns no journey runs as it ran before this order. The order
// around the reviews: run-review-prove-at-record.test.cjs.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const lib = require('./run-lib.cjs');
const { proofPath, readItemProof } = require('./run-item-proof.cjs');
const { proveOwed } = require('./run-prove-owed.cjs');
const { writeFile } = require('./test-write.cjs');
const { HOST, ITEMS, JOURNEY, PATHS, configure, integrateCall, lensFiles, owedReview, record, setup, verifyCall, work } = require('./run-real-app-prove-fixture.cjs');

const head = (f) => f.git('rev-parse', 'HEAD');
const ledger = (f) => fs.readFileSync(path.join(f.root, '.specs-inferno/state.yaml'), 'utf8');
const whole = (f, item = 'a') => f.human('verify-item', item, '--tree', f.root);
const NOT_RUN = (why) => new RegExp(`^SKIP real_app\\.prove: ${why}, so this proof is red whatever the prove says$`, 'm');

/** The host that proves, with item a, `more` over what its spec says. */
function host(t, more = {}) {
  const f = setup(t, HOST, { a: { ...ITEMS.a, ...more } });
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}`);
  return f;
}

test('a red finalize_check, a change its dispatch claimed outside the ownership or a red check the host adds leaves the prove of plain verify-item unwalked', (t) => {
  const red = host(t, { check: 'node -e "process.exit(1)"' });
  work(red, JOURNEY);
  const checked = whole(red);
  assert.equal(checked.code, 2, checked.out);
  assert.match(checked.out, NOT_RUN('the check of a failed'));
  assert.deepEqual(red.heads(), [], 'the prove never ran');
  const proof = readItemProof(red.root, 'alpha', 'a');
  assert.equal(proof.passed, false);
  assert.ok(!Object.prototype.hasOwnProperty.call(proof, 'real_app'), JSON.stringify(proof));

  const outside = host(t);
  work(outside, { ...JOURNEY, 'other.cjs': 'not its file\n' }, { accept: outside.acceptedPast });
  assert.equal(whole(outside).code, 2);
  assert.match(whole(outside).out, NOT_RUN("other\\.cjs lies outside the item's dispatch"));
  assert.deepEqual(outside.heads(), []);

  // A check the host adds for the path is a check of the item too.
  const added = host(t);
  configure(added, `${HOST}verification:\n  item_checks:\n    - paths: ["**"]\n      check: "exit 1"\n${PATHS}  ${added.prove(0)}`);
  work(added, JOURNEY);
  assert.match(whole(added).out, NOT_RUN('the check of a failed'));
  assert.deepEqual(added.heads(), []);
});

test('a base that conflicts with HEAD stops plain verify-item before the prove, and the prove walks the folded tree once the fold is resolved', (t) => {
  const f = host(t);
  f.moveBase('a.cjs', 'module.exports = 9;\n');
  work(f, JOURNEY);
  const before = head(f);
  const stopped = whole(f);
  assert.equal(stopped.code, 3, stopped.out);
  assert.match(stopped.out, new RegExp('^real_app\\.prove not run over 1 journey file: folding main into HEAD conflicts in a\\.cjs, and the item lands ' +
    `only on the folded tree; resolve it with ${integrateCall(f)}, then ${verifyCall(f)}$`, 'm'));
  assert.deepEqual(f.heads(), [], 'the prove never ran');
  assert.equal(head(f), before, 'the probe folds nothing');
  assert.equal(f.git('status', '--porcelain'), '');
  assert.equal(readItemProof(f.root, 'alpha', 'a').passed, true, 'the cheap half is green');

  const fold = f.human('integrate', '--tree', f.root);
  assert.match(fold.out, /FOLD_CONFLICT/);
  // The fold stands open: its conflict marks are in the item's file, and nothing reads them.
  const proof = readItemProof(f.root, 'alpha', 'a');
  for (const [flags, again] of [[[], verifyCall(f)], [['--no-prove'], verifyCall(f, 'a', ' --no-prove')], [['--detach'], verifyCall(f)]]) {
    const open = f.human('verify-item', 'a', ...flags, '--tree', f.root);
    assert.equal(open.code, 2, open.out);
    assert.match(open.out, new RegExp(`^ERROR \\[TREE_BUSY\\] the fold of ${f.git('rev-parse', '--short', 'main')} is open in this tree, unmerged in a\\.cjs, .* commit it, then ${again}$`, 'm'));
    assert.doesNotMatch(open.out, /^(PASS|FAIL) /m);
  }
  assert.deepEqual(readItemProof(f.root, 'alpha', 'a'), proof, 'the proof before it is as it was');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.git('add', 'a.cjs');
  assert.match(whole(f).out, /\[TREE_BUSY\] the fold of [0-9a-f]+ is open in this tree, so no commit holds/, 'resolved, and in no commit yet');
  f.git('commit', '-q', '--no-edit');
  assert.equal(whole(f).code, 0);
  assert.deepEqual(f.heads(), [head(f)], 'one prove, on the folded tree');

  // A path left unmerged by a step that sets no MERGE_HEAD, as a squash does, reads the same.
  f.moveBase('a.cjs', 'module.exports = 10;\n');
  assert.throws(() => f.git('merge', '--squash', 'main'));
  assert.match(whole(f).out, /^ERROR \[TREE_BUSY\] a merge is open in this tree, unmerged in a\.cjs, so no commit holds /m);
});

test('a base only the remote holds stops plain verify-item before the prove as the local one does', (t) => {
  const f = host(t);
  const before = f.git('rev-parse', 'main');
  f.moveBase('a.cjs', 'module.exports = 9;\n');
  f.git('update-ref', 'refs/remotes/origin/main', 'main');
  f.git('update-ref', 'refs/heads/main', before);
  work(f, JOURNEY);
  const stopped = whole(f);
  assert.equal(stopped.code, 3, stopped.out);
  assert.match(stopped.out, /^real_app\.prove not run over 1 journey file: folding origin\/main into HEAD conflicts in a\.cjs, /m);
  assert.deepEqual(f.heads(), []);
});

/** Item a on a host that proves, its journey and a.cjs five lines long on the base, so a base change to the last line folds in clean. */
function seeded(t) {
  const f = host(t);
  for (const file of ['integration/a.journey.mjs', 'a.cjs']) f.moveBase(file, FIVE);
  f.git('merge', '-q', '--no-edit', 'main');
  return f;
}
const FIVE = 'one\ntwo\nthree\nfour\nfive\n';
const CHANGED = { 'integration/a.journey.mjs': FIVE.replace('one', 'open'), 'a.cjs': FIVE.replace('one', 'first') };

test('a base that would move a path of the item\'s diff stops plain verify-item before the prove, so the prove walks the tree that lands', (t) => {
  const f = seeded(t);
  f.moveBase('integration/a.journey.mjs', FIVE.replace('five', 'moved'));
  work(f, CHANGED);
  const stopped = whole(f);
  assert.equal(stopped.code, 3, stopped.out);
  assert.match(stopped.out, new RegExp('^real_app\\.prove not run over 1 journey file: folding main into HEAD changes integration/a\\.journey\\.mjs of the item, ' +
    `and the item lands only on the folded tree; fold it with ${integrateCall(f)}, then ${verifyCall(f)}$`, 'm'));
  assert.deepEqual(f.heads(), []);

  assert.equal(f.human('integrate', '--tree', f.root).code, 0);
  assert.equal(whole(f).code, 0);
  assert.deepEqual(f.heads(), [head(f)], 'one prove, on the folded tree');
});

test('a base that moves only paths outside the item\'s diff, its own untouched journey among them, leaves plain verify-item to walk the prove', (t) => {
  const f = host(t);
  f.moveBase('other.cjs', 'not the item\'s\n');
  f.moveBase('integration/gone.journey.mjs', "await open('moved');\n");
  work(f, JOURNEY);
  assert.equal(whole(f).code, 0);
  assert.deepEqual(f.heads(), [head(f)]);
});

/** Why item a owes its prove, or null. */
const owes = (f) => proveOwed(f.root, 'alpha', 'a', lib.readConfig(f.root));

/** Item a built, proven, its clean review on record: returns the commit its prove walked. */
function proven(f, files) {
  work(f, files);
  assert.equal(whole(f).code, 0);
  lensFiles(f, owedReview(f), 'clean');
  assert.equal(record(f).code, 0);
  return f.heads().at(-1);
}

test('a fold that moves only an editable path the item did not change leaves its prove standing, before integrate --item and in it', (t) => {
  const f = host(t);
  const at = proven(f, JOURNEY);
  // An editable file under real_app.paths the item never changed, as a shared case registry is.
  f.moveBase('integration/gone.journey.mjs', "await open('moved');\n");
  assert.equal(f.human('integrate', '--tree', f.root).code, 0);
  f.moveBase('integration/gone.journey.mjs', "await open('moved twice');\n");
  const landed = f.human('integrate', '--item', 'a', '--tree', f.root);
  assert.equal(landed.code, 0, landed.out);
  assert.match(ledger(f), /status: completed/);
  assert.deepEqual(f.heads(), [at], 'no second prove');

  // The item's own commit on the same path after its prove is a correction the prove never saw, whether its spec lists the file or a glob that takes it.
  for (const editable of [ITEMS.a.editable, ['a.cjs', 'integration/*.mjs']]) {
    const g = host(t, { editable });
    proven(g, JOURNEY);
    assert.equal(owes(g), null);
    g.write('integration/other.journey.mjs', "await open('by hand');\n");
    g.land('integration/other.journey.mjs');
    assert.match(owes(g).why, /was taken over an older state of its paths/);
  }
});

test('an item that owns a journey it did not change lands on its green checks, over a fold of that journey too, and not on a red one', (t) => {
  const f = host(t);
  assert.equal(proven(f, { 'a.cjs': 'module.exports = 2;\n' }), undefined, 'no journey changed, none walked');
  f.moveBase('integration/gone.journey.mjs', "await open('moved');\n");
  assert.equal(f.human('integrate', '--tree', f.root).code, 0);
  assert.equal(owes(f), null);
  const landed = f.human('integrate', '--item', 'a', '--tree', f.root);
  assert.equal(landed.code, 0, landed.out);
  assert.deepEqual(f.heads(), []);

  // The same fold over a proof that failed: what it stands for was red.
  const red = host(t, { check: 'node -e "process.exit(1)"' });
  work(red, { 'a.cjs': 'module.exports = 2;\n' });
  assert.equal(whole(red).code, 2);
  assert.match(owes(red).why, /^node -e "process\.exit\(1\)" exited 1 -> /);
  red.moveBase('integration/gone.journey.mjs', "await open('moved');\n");
  assert.equal(red.human('integrate', '--tree', red.root).code, 0);
  assert.match(owes(red).why, /was taken over an older state of its paths/);
});

test('a fold leaves no prove standing that ran as another command than the host\'s now', (t) => {
  const f = host(t);
  proven(f, JOURNEY);
  f.moveBase('integration/gone.journey.mjs', "await open('moved');\n");
  assert.equal(f.human('integrate', '--tree', f.root).code, 0);
  assert.equal(owes(f), null);
  configure(f, `${HOST}${PATHS}  ${f.prove(0).replace('cjs 0', 'cjs 0 --all')}`);
  assert.match(owes(f).why, /was taken over an older state of its paths/);
});

test('a proof that failed names every red it holds, the prove first, for the session to send on', (t) => {
  const f = host(t);
  configure(f, `${HOST}${PATHS}  ${f.prove(1)}`);
  work(f, JOURNEY);
  assert.equal(whole(f).code, 2);
  assert.deepEqual([owes(f).red, owes(f).what], [true, 'prove']);
  assert.match(owes(f).why, /^real_app\.prove exited 1 -> \S+\.log, at [0-9a-f]{7}$/);

  const g = host(t, { check: 'node -e "process.exit(1)"' });
  work(g, { ...JOURNEY, 'other.cjs': 'not its file\n', 'integration/x.test.mjs': "test.skip('x', () => {});\n" }, { accept: g.acceptedPast });
  assert.equal(whole(g).code, 2);
  assert.equal(owes(g).what, 'verify-item');
  assert.match(owes(g).why, /^node -e "process\.exit\(1\)" exited 1 -> \S+\.log; other\.cjs changed outside its ownership; it switched off a test at integration\/x\.test\.mjs:1, at [0-9a-f]{7}$/);

  // A proof of the runner that walked beside a red check holds a green run: the check is its red.
  const file = proofPath(g.root, 'alpha', 'a');
  writeFile(file, JSON.stringify({ ...readItemProof(g.root, 'alpha', 'a'), outside: [], real_app: { ...readItemProof(f.root, 'alpha', 'a').real_app, exit: 0 } }));
  assert.equal(owes(g).what, 'verify-item');
  assert.match(owes(g).why, /^node -e "process\.exit\(1\)" exited 1 -> \S+\.log; it switched off /);
});

test('a fold in integrate --item that moves a journey the prove ran, or another path of its diff, owes a new prove, which lands it', (t) => {
  const f = seeded(t);
  proven(f, CHANGED);
  f.moveBase('integration/a.journey.mjs', FIVE.replace('one', 'open').replace('five', 'moved'));
  const refused = f.human('integrate', '--item', 'a', '--tree', f.root);
  assert.equal(refused.code, 3, refused.out);
  assert.match(refused.out, new RegExp('\\[ITEM_PROOF_OWED\\] folded main into intent, so item prove owed, nothing integrated: a: its proof \\S+ was taken over an older state ' +
    `of its paths, run ${verifyCall(f)}; then ${integrateCall(f, 'a')}$`, 'm'));
  assert.doesNotMatch(ledger(f), /status: completed/);
  assert.equal(whole(f).code, 0);
  const folded = head(f);
  const landed = f.human('integrate', '--item', 'a', '--tree', f.root);
  assert.equal(landed.code, 0, landed.out);
  assert.equal(f.heads().at(-1), folded, 'the prove that lands walked the folded tree');

  const g = seeded(t);
  proven(g, CHANGED);
  g.moveBase('a.cjs', FIVE.replace('one', 'first').replace('five', 'moved'));
  const owed = g.human('integrate', '--item', 'a', '--tree', g.root);
  assert.equal(owed.code, 3, owed.out);
  assert.match(owed.out, /\[ITEM_PROOF_OWED\] folded main into intent/);
});

test('an item that owns no journey runs as before on a host that proves: no prove, none owed, and its review and landing ask for no proof', (t) => {
  const f = setup(t, HOST, { a: ITEMS.a, b: { editable: ['b.cjs'], check: 'node -e "0"' } });
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}`);
  work(f, { 'b.cjs': 'module.exports = 2;\n' }, { item: 'b' });
  const dispatch = f.human('review', '--item', 'b', '--tree', f.root);
  assert.equal(dispatch.code, 3, dispatch.out);
  assert.match(dispatch.out, /^dispatch specsmd-inferno-reviewer item b$/m);
  assert.match(dispatch.out, new RegExp(`^no proof for b, so its reviewer runs the item's tests itself: ${verifyCall(f, 'b')} writes one`, 'm'));
  assert.doesNotMatch(dispatch.out, /prove owed|--no-prove/);
  lensFiles(f, owedReview(f, 'b'), 'clean', { item: 'b' });
  assert.equal(record(f, 'b').code, 0);
  const landed = f.human('integrate', '--item', 'b', '--tree', f.root);
  assert.equal(landed.code, 0, landed.out);
  for (const flags of [[], ['--no-prove']]) {
    const verified = f.human('verify-item', 'b', ...flags, '--since', 'HEAD~3', '--tree', f.root);
    assert.doesNotMatch(verified.out, /real_app/);
  }
  assert.deepEqual(f.heads(), []);

  // A landing of no item asks for no prove, in a tree that holds no ledger too.
  f.git('rm', '-q', '.specs-inferno/state.yaml');
  f.git('commit', '-qm', 'no ledger');
  const plain = f.human('integrate', '--tree', f.root);
  assert.equal(plain.code, 0, plain.out);
});

test('verify-item --no-prove repeats itself in the calls it prints, and never the one that walks', (t) => {
  const f = host(t, { check: 'echo "module.exports = 3;" > a.cjs' });
  work(f, JOURNEY);
  const moved = f.human('verify-item', 'a', '--no-prove', '--tree', f.root);
  assert.equal(moved.code, 2, moved.out);
  assert.match(moved.out, new RegExp(`^no proof: a\\.cjs written while .* Run it again: ${verifyCall(f, 'a', ' --no-prove')}$`, 'm'));
});

const REGISTRY = 'integration/TEST-CASES.md';
const CASES = ['TC-001', 'TC-002', 'TC-003'].map((id) => `### ${id} A case\n1. Open.\n2. Read.\n3. Save.\n4. Close.\n`).join('\n');
/** `text` with the step `was` of the case `id` reading `now`. */
const recased = (text, id, was, now) => text.replace(new RegExp(`(### ${id} [^#]*?)${was}`), `$1${now}`);

/** Item a proven and reviewed over its journey and its own case TC-001 of a registry the host names, its spec naming TC-002; proven before its commit with `early`. */
function cased(t, early = false) {
  const f = seeded(t);
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}cases:\n  files:\n    - path: ${REGISTRY}\n      case: '^### (TC-\\d+)'\n`);
  f.moveBase(REGISTRY, CASES);
  f.git('merge', '-q', '--no-edit', 'main');
  const spec = '.specs-inferno/intents/alpha/work-items/a.md';
  f.write(spec, `${fs.readFileSync(path.join(f.root, spec), 'utf8')}\nThe tester walks TC-002.\n`);
  f.land(spec);
  const files = { ...CHANGED, [REGISTRY]: recased(CASES, 'TC-001', '1. Open.', '1. Open it.') };
  work(f, files, { land: !early });
  assert.equal(whole(f).code, 0);
  if (early) f.land(...Object.keys(files));
  lensFiles(f, owedReview(f), 'clean');
  assert.equal(record(f).code, 0);
  assert.equal(owes(f), null);
  return f;
}

/** Fold a base that holds `files` into the item's branch. */
function folded(f, files) {
  for (const [file, body] of Object.entries(files)) f.moveBase(file, body);
  f.git('merge', '-q', '--no-edit', 'main');
  return owes(f);
}

test('a fold that changes only a case of others leaves standing the prove of an item that changed the same registry, and lands it with no second one', (t) => {
  for (const early of [false, true]) {
    const f = cased(t, early);
    const walked = f.heads();
    assert.equal(folded(f, { [REGISTRY]: recased(CASES, 'TC-003', '4. Close.', '4. Quit.') }), null);
    assert.equal(folded(f, { [REGISTRY]: `Read this first.\n\n${recased(CASES, 'TC-003', '4. Close.', '4. Leave.')}\n### TC-004 A new case\n1. Open.\n` }), null);
    f.moveBase(REGISTRY, `Read this first.\n\n${CASES}`);
    const landed = f.human('integrate', '--item', 'a', '--tree', f.root);
    assert.equal(landed.code, 0, landed.out);
    assert.deepEqual(f.heads(), walked, 'no second prove');
  }
});

test('a change to a case the item changed or its spec names, to another path of the prove\'s diff, or by the item itself, owes a new prove', (t) => {
  const older = /was taken over an older state of its paths/;
  const others = recased(CASES, 'TC-003', '4. Close.', '4. Quit.');
  assert.match(folded(cased(t), { [REGISTRY]: recased(others, 'TC-001', '4. Close.', '4. Quit.') }).why, older, 'the case it changed, merged in clean');
  assert.match(folded(cased(t), { [REGISTRY]: recased(others, 'TC-002', '4. Close.', '4. Quit.') }).why, older, 'the case its spec names');
  assert.match(folded(cased(t), { [REGISTRY]: others, 'a.cjs': FIVE.replace('five', 'moved') }).why, older, 'a source beside the registry');
  const f = cased(t);
  f.write(REGISTRY, recased(fs.readFileSync(path.join(f.root, REGISTRY), 'utf8'), 'TC-003', '4. Close.', '4. Quit.'));
  f.land(REGISTRY);
  assert.match(owes(f).why, older, 'a case nobody names, by its own hand');
});
