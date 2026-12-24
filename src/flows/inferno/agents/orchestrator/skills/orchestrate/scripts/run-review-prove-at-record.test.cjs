'use strict';

// An item that owns a journey file walks one real-app prove, on the commit its clean review
// reads. Its first review goes out on verify-item's cheap half (`--no-prove`), the record of a
// clean verdict and the settle of a minor-only fix owe the prove at HEAD, and `integrate --item`
// refuses the item without it. The prove double notes the commit each run walked, so each case
// counts the proves and names the commit they walked. The plain verify-item's order, a fold after
// the prove and an item that owns no journey: run-item-prove-order.test.cjs.

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { proofAtHead, proofPath, readItemProof } = require('./run-item-proof.cjs');
const { writeFile } = require('./test-write.cjs');
const { HOST, ITEMS, JOURNEY, PATHS, configure, integrateCall, lensFiles, owedReview, record, review, setup, verifyCall, work } = require('./run-real-app-prove-fixture.cjs');

const RUN = path.join(__dirname, 'run.cjs');
const head = (f) => f.git('rev-parse', 'HEAD');
const ledger = (f) => fs.readFileSync(path.join(f.root, '.specs-inferno/state.yaml'), 'utf8');
const integrate = (f) => f.human('integrate', '--item', 'a', '--tree', f.root);
const cheap = (f) => f.human('verify-item', 'a', '--no-prove', '--tree', f.root);
const whole = (f, item = 'a') => f.human('verify-item', item, '--tree', f.root);
// The record as its own process, the way the dispatch sent it, and the wait on it.
const RECORD = (f) => `then run\\.cjs review --item a --reviewer <agent-id> --quality-reviewer <quality-agent-id> --detach --tree ${f.root} records both files ` +
  `as its own process, and node \\S+run\\.cjs review --item a --wait --tree ${f.root} blocks on it`;

/** Item a built and committed on a host whose prove exits `code`, and its cheap half proven. */
function built(t, code = 0) {
  const f = setup(t, HOST);
  configure(f, `${HOST}${PATHS}  ${f.prove(code)}`);
  work(f, JOURNEY);
  const proven = cheap(f);
  assert.equal(proven.code, 0, proven.out);
  return f;
}

/** The first review recorded fix, of `severity`, and the correction committed: returns the corrected commit. */
function corrected(f, severity = 'major') {
  lensFiles(f, owedReview(f), 'fix', { severity });
  const recorded = record(f);
  assert.equal(recorded.code, 2, recorded.out);
  work(f, { 'a.cjs': 'module.exports = 3;\n' });
  return head(f);
}

/** Item a through its fix round, the prove walked on the corrected commit and the delta recorded clean: returns that commit. */
function clean(t) {
  const f = built(t);
  const at = corrected(f);
  assert.equal(whole(f).code, 0);
  lensFiles(f, owedReview(f), 'clean');
  const recorded = record(f);
  assert.equal(recorded.code, 0, recorded.out);
  return { f, at };
}

test('verify-item --no-prove writes a proof without real_app, and the review dispatch goes out on it with the prove owed', (t) => {
  const f = setup(t, HOST);
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}`);
  work(f, JOURNEY);
  const proven = cheap(f);
  assert.equal(proven.code, 0, proven.out);
  assert.match(proven.out, new RegExp(`^real_app\\.prove not run over 1 journey file \\(--no-prove\\), so the clean record owes it: ${verifyCall(f)}$`, 'm'));
  assert.deepEqual(f.heads(), [], 'the cheap half walks no prove');
  const proof = readItemProof(f.root, 'alpha', 'a');
  assert.equal(proof.passed, true);
  assert.ok(!Object.prototype.hasOwnProperty.call(proof, 'real_app'), JSON.stringify(proof));
  const at = proofAtHead(f.root, 'alpha', 'a');
  assert.equal(at.state, 'current');
  assert.match(at.prove, /holds no run of real_app\.prove over integration\/a\.journey\.mjs$/);

  const dispatch = review(f);
  assert.equal(dispatch.code, 3, dispatch.out);
  assert.match(dispatch.out, /^dispatch specsmd-inferno-reviewer item a$/m);
  assert.match(dispatch.out, /^dispatch specsmd-inferno-reviewer-quality item a$/m);
  assert.match(dispatch.out, new RegExp(`^ {2}proof ${proofPath(f.root, 'alpha', 'a')}$`, 'm'));
  assert.match(dispatch.out, new RegExp(`^prove owed for a before its clean record: .*; once no correction is owed, walk it with ${verifyCall(f)}$`, 'm'));
});

test('a first review that says fix records with no prove, and the one prove walks the corrected commit its clean review reads', (t) => {
  const f = built(t);
  const at = corrected(f);
  assert.deepEqual(f.heads(), [], 'no prove ran before the first review, nor for its fix record');
  // The correction owes no prove until its own head walks it.
  assert.equal(whole(f).code, 0);
  assert.deepEqual(f.heads(), [at]);

  const delta = review(f);
  assert.equal(delta.code, 3, delta.out);
  assert.doesNotMatch(delta.out, /^prove owed/m);
  lensFiles(f, owedReview(f), 'clean');
  const recorded = record(f);
  assert.equal(recorded.code, 0, recorded.out);
  const landed = integrate(f);
  assert.equal(landed.code, 0, landed.out);
  assert.match(ledger(f), /status: completed/);
  assert.deepEqual(f.heads(), [at], 'one prove, on the commit the clean review read');
});

test('a first review whose lens files both say clean is refused at the record with no mutant run, and records once verify-item walked the prove', (t) => {
  const f = setup(t, HOST);
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}`);
  // A criterion whose mutant notes each run beside the repository, so the case sees whether any ran.
  const spec = fs.readFileSync(path.join(f.root, '.specs-inferno/intents/alpha/work-items/a.md'), 'utf8')
    .replace('## Execution Manifest', '## Acceptance Criteria\n\n- [ ] a reads two\n\n## Execution Manifest');
  f.write('.specs-inferno/intents/alpha/work-items/a.md', spec);
  f.land('.specs-inferno/intents/alpha/work-items/a.md');
  writeFile(path.join(f.outside, 'mutest.cjs'), "const fs = require('fs');\nfs.appendFileSync(__dirname + '/mutants.log', 'ran\\n');\n" +
    "const red = fs.readFileSync('a.cjs', 'utf8').includes('= 7');\nconsole.log(red ? '# fail 1' : '# pass 1');\nprocess.exit(red ? 1 : 0);\n");
  work(f, JOURNEY);
  assert.equal(cheap(f).code, 0);
  const mutant = 'mutants:\n  - criterion: 1\n    says: a reads two\n    file: a.cjs\n    line: 1\n    find: "= 2"\n    replace: "= 7"\n    test: node ../mutest.cjs\n';
  lensFiles(f, owedReview(f), 'clean', { extra: mutant });
  const before = head(f);

  const refused = record(f);
  assert.equal(refused.code, 3, refused.out);
  assert.match(refused.out, /^prove owed for a before its clean record: its proof \S+ holds no run of real_app\.prove over integration\/a\.journey\.mjs$/m);
  assert.match(refused.out, new RegExp(`^then ${verifyCall(f)}, ${RECORD(f)}$`, 'm'));
  assert.equal(fs.existsSync(path.join(f.outside, 'mutants.log')), false, 'no mutant ran');
  assert.equal(head(f), before, 'nothing recorded');
  assert.doesNotMatch(ledger(f), /review: clean/);

  assert.equal(whole(f).code, 0);
  const recorded = record(f);
  assert.equal(recorded.code, 0, recorded.out);
  assert.match(ledger(f), /review: clean/);
  assert.ok(fs.existsSync(path.join(f.outside, 'mutants.log')), 'the record ran its mutant once the prove was on record');
  assert.deepEqual(f.heads(), [before]);
});

test('integrate --item refuses a journey item with no passed prove at HEAD before the fold, and lands it once the prove is on record', (t) => {
  const { f, at } = clean(t);
  // A commit of no file: the clean review holds, and the cheap half at the new HEAD has no prove of it to keep.
  f.git('commit', '--allow-empty', '-qm', 'the intent moved');
  assert.equal(cheap(f).code, 0);
  f.moveBase('other.cjs', 'the base moved\n');
  const before = head(f);

  const refused = integrate(f);
  assert.equal(refused.code, 3, refused.out);
  assert.match(refused.out, new RegExp(`ERROR \\[ITEM_PROOF_OWED\\] item prove owed, nothing integrated: a: its proof \\S+ holds no run of real_app\\.prove over ` +
    `integration/a\\.journey\\.mjs, run ${verifyCall(f)}; then ${integrateCall(f, 'a')}$`, 'm'));
  assert.equal(head(f), before, 'refused before the fold');
  const detached = f.human('integrate', '--item', 'a', '--detach', '--tree', f.root);
  assert.equal(detached.code, 3, detached.out);
  assert.match(detached.out, /\[ITEM_PROOF_OWED\] /, 'told at the detach, before any job starts');
  assert.doesNotMatch(ledger(f), /status: completed/);

  fs.rmSync(proofPath(f.root, 'alpha', 'a'));
  const none = integrate(f);
  assert.equal(none.code, 3, none.out);
  assert.match(none.out, /\[ITEM_PROOF_OWED\] item prove owed, nothing integrated: a: no proof is on record/);
  assert.equal(head(f), before);

  assert.equal(whole(f).code, 0);
  // The cheap half on the commit the prove walked keeps that prove.
  const kept = cheap(f);
  assert.equal(kept.code, 0, kept.out);
  assert.match(kept.out, new RegExp(`^real_app\\.prove kept from ${before.slice(0, 7)}, the same commit and the same bytes$`, 'm'));
  const landed = integrate(f);
  assert.equal(landed.code, 0, landed.out);
  assert.match(landed.out, /^folded main into intent$/m);
  assert.deepEqual(f.heads(), [at, before], 'the second prove walked the commit the record left, before the fold');

  // The item is completed: a landing named again asks no prove of it.
  fs.rmSync(proofPath(f.root, 'alpha', 'a'));
  assert.doesNotMatch(integrate(f).out, /ITEM_PROOF_OWED/);
});

test('verify-item --no-prove keeps the prove of the same commit, a red one as a red, and none of other bytes or of another command', (t) => {
  const f = built(t);
  // From a baseline named by hand, which reads the tree as it stands: accepted bytes changed since are refused before any check.
  const from = f.git('rev-parse', 'HEAD~1');
  const verify = (...flags) => f.human('verify-item', 'a', '--since', from, ...flags, '--tree', f.root);
  const NOT_KEPT = /^real_app\.prove not run over 1 journey file \(--no-prove\)/m;
  assert.equal(verify().code, 0);
  assert.equal(verify('--no-prove').code, 0);
  assert.equal(readItemProof(f.root, 'alpha', 'a').real_app.exit, 0, 'kept');

  // An edit nobody committed: the same HEAD, and not the bytes the prove walked.
  f.write('a.cjs', 'module.exports = 4;\n');
  assert.match(verify('--no-prove').out, NOT_KEPT);
  f.write('a.cjs', JOURNEY['a.cjs']);
  assert.match(verify('--no-prove').out, NOT_KEPT, 'the proof before it holds no run');

  assert.equal(verify().code, 0);
  const other = path.join(f.outside, 'other.yaml');
  writeFile(other, `${HOST}${PATHS}  ${f.prove(1)}`);
  assert.match(verify('--no-prove', '--config', other).out, NOT_KEPT, 'another command proves another thing');
  assert.equal(verify('--config', other).code, 2);
  const red = verify('--no-prove', '--config', other);
  assert.equal(red.code, 2, red.out);
  assert.match(red.out, /^real_app\.prove kept from [0-9a-f]{7}, the same commit and the same bytes: it exited 1 -> \S+\.log$/m);
  assert.equal(readItemProof(f.root, 'alpha', 'a').passed, false);
  assert.equal(f.heads().length, 3, 'and no --no-prove walked');

  // A proof whose baseline named no commit holds no diff, so nothing says which bytes its run walked.
  writeFile(proofPath(f.root, 'alpha', 'a'), JSON.stringify({ ...readItemProof(f.root, 'alpha', 'a'), diff: null }));
  assert.match(verify('--no-prove', '--config', other).out, NOT_KEPT);
});

test('a clean contract review beside a fix of the quality lens records as the fix it is, with no prove', (t) => {
  const f = built(t);
  lensFiles(f, owedReview(f), 'clean', { quality: 'fix' });
  const recorded = record(f);
  assert.equal(recorded.code, 2, recorded.out);
  assert.match(recorded.out, /^review a fix, recorded at /m);
  assert.deepEqual(f.heads(), []);
});

test('an item proven in one call with an item that changed a journey owes the prove of that call', (t) => {
  const f = setup(t, HOST, { a: ITEMS.a, b: { editable: ['b.cjs'], check: 'node -e "0"' } });
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}`);
  work(f, { 'b.cjs': 'module.exports = 2;\n' }, { item: 'b' });
  work(f, JOURNEY);
  assert.equal(f.human('verify-item', '--items', 'a,b', '--no-prove', '--tree', f.root).code, 0);
  lensFiles(f, owedReview(f, 'b'), 'clean', { item: 'b' });
  const refused = record(f, 'b');
  assert.equal(refused.code, 3, refused.out);
  assert.match(refused.out, new RegExp(`^then ${verifyCall(f, '--items a,b')}, then `, 'm'));
  assert.equal(f.human('verify-item', '--items', 'a,b', '--tree', f.root).code, 0);
  assert.equal(record(f, 'b').code, 0);
});

test('an item whose dispatch was granted a journey owes the prove at its landing as an item whose spec lists one', (t) => {
  const f = setup(t, HOST, { a: ITEMS.a, b: { editable: ['b.cjs'], check: 'node -e "0"' } });
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}`);
  const dispatch = f.start('--item', 'b');
  assert.equal(f.call('grant', dispatch, '--path', 'integration/b.journey.mjs', '--tree', f.root).code, 0);
  f.write('b.cjs', 'module.exports = 2;\n');
  f.write('integration/b.journey.mjs', "await open('b');\n");
  f.accepted(dispatch, ['b.cjs', 'integration/b.journey.mjs']);
  f.land('b.cjs', 'integration/b.journey.mjs');
  assert.match(review(f, 'b').out, /^verify-item owed for b before its review: no proof is on record, and the item owns journeys[\s\S]*^then run\.cjs verify-item b --no-prove /m);
  assert.equal(f.human('verify-item', 'b', '--no-prove', '--tree', f.root).code, 0);
  lensFiles(f, owedReview(f, 'b'), 'clean', { item: 'b' });
  const refused = record(f, 'b');
  assert.equal(refused.code, 3, refused.out);
  assert.match(refused.out, /^prove owed for b before its clean record: its proof \S+ holds no run of real_app\.prove over integration\/b\.journey\.mjs$/m);
  assert.equal(whole(f, 'b').code, 0);
  assert.equal(record(f, 'b').code, 0);
  assert.equal(f.human('integrate', '--item', 'b', '--tree', f.root).code, 0);
  assert.equal(f.heads().length, 1);
});

test('a correction after a passed prove makes it stale: the old prove counts for nothing, and a new one is owed before the record and the landing', (t) => {
  const { f, at } = clean(t);
  work(f, { 'a.cjs': 'module.exports = 4;\n' });
  const again = head(f);
  assert.equal(proofAtHead(f.root, 'alpha', 'a').state, 'stale');
  const stale = review(f);
  assert.equal(stale.code, 3, stale.out);
  assert.match(stale.out, new RegExp(`^then ${verifyCall(f)}, then run\\.cjs review --item a --tree \\S+$`, 'm'), 'a delta owes the whole verify-item');
  assert.match(integrate(f).out, /ITEM_REVIEW_OWED/);

  assert.equal(cheap(f).code, 0);
  lensFiles(f, owedReview(f), 'clean');
  const refused = record(f);
  assert.equal(refused.code, 3, refused.out);
  assert.match(refused.out, /^prove owed for a before its clean record: /m);
  assert.deepEqual(f.heads(), [at], 'the prove of the commit before counts for nothing');

  assert.equal(whole(f).code, 0);
  assert.equal(record(f).code, 0);
  assert.equal(integrate(f).code, 0);
  assert.deepEqual(f.heads(), [at, again]);
});

test('a red prove on the corrected commit lands nothing, and reaches the session as a red', (t) => {
  const f = built(t, 1);
  const at = corrected(f);
  const red = whole(f);
  assert.equal(red.code, 2, red.out);
  assert.match(red.out, /^FAIL \d+s real_app\.prove /m);

  lensFiles(f, owedReview(f), 'clean');
  const refused = record(f);
  assert.equal(refused.code, 2, refused.out);
  assert.match(refused.out, new RegExp(`^prove red for a, so its clean review does not record: real_app\\.prove exited 1 -> \\S+\\.log, at ${at.slice(0, 7)}$`, 'm'));
  assert.match(refused.out, new RegExp(`^send the red to its builder, and once its correction is committed run ${verifyCall(f)}, ${RECORD(f)}$`, 'm'));
  assert.doesNotMatch(refused.out, /no run|no proof|owed/);

  // The same red under a clean review on record: integrate names it as a red.
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}`);
  assert.equal(whole(f).code, 0);
  assert.equal(record(f).code, 0);
  configure(f, `${HOST}${PATHS}  ${f.prove(1)}`);
  assert.equal(whole(f).code, 2);
  const landing = integrate(f);
  assert.equal(landing.code, 3, landing.out);
  assert.match(landing.out, /\[ITEM_PROOF_OWED\] item prove owed, nothing integrated: a: real_app\.prove exited 1 -> \S+\.log, at [0-9a-f]{7}, so send the red to its builder, then run run\.cjs verify-item a /);
  assert.doesNotMatch(landing.out, /no run|no proof/);
  assert.doesNotMatch(ledger(f), /status: completed/);
});

test('a clean record over a red check names that check, never a prove that did not run', (t) => {
  const f = setup(t, HOST, { a: { ...ITEMS.a, check: 'node -e "process.exit(1)"' } });
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}`);
  work(f, JOURNEY);
  assert.equal(cheap(f).code, 2);
  lensFiles(f, owedReview(f), 'clean');
  const refused = record(f);
  assert.equal(refused.code, 2, refused.out);
  assert.match(refused.out, /^verify-item red for a, so its clean review does not record: node -e "process\.exit\(1\)" exited 1 -> \S+, at [0-9a-f]{7}$/m);
  assert.doesNotMatch(refused.out, /real_app\.prove|^prove /m);
  assert.deepEqual(f.heads(), []);
});

test('a minor-only fix settles only on a proof that holds the prove of the corrected commit', (t) => {
  const f = built(t);
  const at = corrected(f, 'minor');
  assert.equal(cheap(f).code, 0);
  const owed = review(f);
  assert.equal(owed.code, 3, owed.out);
  assert.match(owed.out, /^settle owed for a: every finding was minor and the correction stays inside the files the review lists, but its proof \S+ holds no run of real_app\.prove over integration\/a\.journey\.mjs$/m);
  assert.match(owed.out, new RegExp(`^run ${verifyCall(f)}, then run\\.cjs review --item a --tree \\S+ again$`, 'm'));
  assert.doesNotMatch(ledger(f), /review: settled/);

  assert.equal(whole(f).code, 0);
  const settled = review(f);
  assert.equal(settled.code, 0, settled.out);
  assert.match(ledger(f), /review: settled/);
  assert.equal(integrate(f).code, 0);
  assert.deepEqual(f.heads(), [at]);
});

test('a minor-only fix nobody corrected prints its finding again after a peer\'s commit, and asks for no proof and no prove', (t) => {
  const f = built(t);
  lensFiles(f, owedReview(f), 'fix', { severity: 'minor' });
  assert.equal(record(f).code, 2);
  f.write('a.cjs', 'module.exports = 5;\n');
  f.git('commit', '-qam', 'a peer', '-m', 'Item: b');
  const open = review(f);
  assert.equal(open.code, 2, open.out);
  assert.match(open.out, /^review a fix, read at \S+: no correction of its findings since$/m);
  assert.match(open.out, /^FINDING /m);
  assert.doesNotMatch(open.out, /settle owed|prove owed|verify-item owed|--no-prove/);
});

test('a clean record is refused for a warm reviewer, then for a range no dispatch printed, before the prove it owes is asked for', (t) => {
  const f = built(t);
  corrected(f);
  assert.equal(cheap(f).code, 0);
  const data = owedReview(f);
  lensFiles(f, data, 'clean', { extra: 'read: 0000000..1111111\n' });
  const warm = f.human('review', '--item', 'a', '--tree', f.root, '--reviewer', 'rev-round-1', '--quality-reviewer', 'rev-new');
  assert.equal(warm.code, 2, warm.out);
  assert.match(warm.out, /ERROR \[WARM_REVIEWER\] /);
  const wrong = record(f);
  assert.equal(wrong.code, 2, wrong.out);
  assert.match(wrong.out, /read names "0000000\.\.1111111", and its dispatch printed /);
  lensFiles(f, data, 'clean');
  assert.match(record(f).out, /^prove owed for a before its clean record: /m);
});

test('a correction committed before its round is recorded leaves the record at the commit its reviewers read, and the delta of it owed', (t) => {
  const f = built(t);
  const at = head(f);
  lensFiles(f, owedReview(f), 'fix');
  // A builder goes out over an open round only with --why.
  work(f, { 'a.cjs': 'module.exports = 3;\n' }, { flags: ['--why', 'a red of the gate beside the running review'] });
  const recorded = record(f);
  assert.equal(recorded.code, 3, recorded.out);
  assert.match(recorded.out, new RegExp(`^review a fix, recorded at ${at.slice(0, 7)} `, 'm'));
  assert.match(recorded.out.trimEnd().split('\n').at(-1), /^then run\.cjs review --item a --tree \S+: the item changed after its reviewer read it at /);
  assert.deepEqual(f.heads(), [], 'the round recorded with no prove');
  // The corrected commit owes the whole verify-item, and its delta reads from the commit the round read.
  assert.match(review(f).out, new RegExp(`^then ${verifyCall(f)}, then run\\.cjs review --item a `, 'm'));
  assert.equal(whole(f).code, 0);
  assert.match(owedReview(f).range, new RegExp(`^${at.slice(0, 7)}\\.\\.${head(f).slice(0, 7)}$`));
});

test('while a verify-item of the item walks the prove, its clean record and its settle wait for that process and send for no second walk', async (t) => {
  for (const [verdict, severity] of [['clean'], ['fix', 'minor']]) {
    const f = built(t);
    if (verdict === 'clean') lensFiles(f, owedReview(f), 'clean');
    else corrected(f, severity);
    writeFile(path.join(f.outside, 'hold'), '');
    const walking = spawn(process.execPath, [RUN, 'verify-item', 'a', '--tree', f.root],
      { cwd: f.root, env: { ...process.env, CLAUDE_BUILD_WRAPPED: '1', XDG_CACHE_HOME: f.cache }, stdio: 'ignore' });
    const ended = new Promise((resolve) => walking.on('exit', resolve));
    for (const end = Date.now() + 30000; !fs.existsSync(path.join(f.outside, 'held')) && Date.now() < end;) await new Promise((resolve) => setTimeout(resolve, 50));
    const refused = verdict === 'clean' ? record(f) : review(f);
    fs.rmSync(path.join(f.outside, 'hold'));
    assert.equal(await ended, 0, 'the prove walked to its end');
    assert.equal(refused.code, 2, refused.out);
    assert.match(refused.out, new RegExp(`ERROR \\[TREE_BUSY\\] a verify-item of a \\(pid ${walking.pid}, started \\S+\\) runs in this tree now and writes the proof this call reads: ` +
      'wait until that process has ended, then run\\.cjs review --item a '));
    assert.equal((verdict === 'clean' ? record(f) : review(f)).code, 0, 'and it goes on that walk');
    assert.equal(f.heads().length, 1);
  }
});

test('beside an integrate of the item and a verify-item of another, a clean record says the prove is owed and waits for neither', async (t) => {
  const f = built(t);
  lensFiles(f, owedReview(f), 'clean');
  const source = `const busy = require(${JSON.stringify(path.join(__dirname, 'run-busy.cjs'))}); const tree = process.argv[1];` +
    "busy.begin(tree, 'integrate', { items: ['a'] }); busy.begin(tree, 'verify-item', { items: ['b'] }); process.stdout.write('marked'); process.stdin.on('end', () => process.exit(0)).resume();";
  const beside = spawn(process.execPath, ['-e', source, f.root], { cwd: f.root, env: { ...process.env, XDG_CACHE_HOME: f.cache }, stdio: ['pipe', 'pipe', 'inherit'] });
  const ended = new Promise((resolve) => beside.on('exit', resolve));
  await new Promise((resolve) => beside.stdout.once('data', resolve));
  const refused = record(f);
  beside.stdin.end();
  assert.equal(await ended, 0);
  assert.equal(refused.code, 3, refused.out);
  assert.match(refused.out, /^prove owed for a before its clean record: /m);
});
