'use strict';

// A proof of an item that owns a journey can be red over something no builder has to clear first: a
// switched-off line, which may be a guard, or a path no dispatch claims. The prove walks beside such a
// red, and the clean record and `integrate --item` let the item on and name it. A failed check, a path
// a dispatch claimed outside the ownership and a red prove stop the item at both doors. The proof keeps
// which of the two it is in `void`. What stops the walk itself: run-real-app-prove.test.cjs.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const lib = require('./run-lib.cjs');
const { proofPath, readItemProof } = require('./run-item-proof.cjs');
const { proveOwed } = require('./run-prove-owed.cjs');
const { writeFile } = require('./test-write.cjs');
const { HOST, ITEMS, JOURNEY, PATHS, configure, integrateCall, lensFiles, owedReview, record, review, setup, verifyCall, work } = require('./run-real-app-prove-fixture.cjs');

const GUARD = { 'integration/a.test.mjs': "test('needs a display', { skip: await noDisplay() }, async () => {});\n" };
const OFF = 'it switched off a test at integration/a\\.test\\.mjs:1';
const PAST = (why) => `red in the proof of a that stops neither its prove nor its landing, for its contract reviewer to judge: ${why}, at [0-9a-f]{7}`;

const ledger = (f) => fs.readFileSync(path.join(f.root, '.specs-inferno/state.yaml'), 'utf8');
const verify = (f, ...flags) => f.human('verify-item', 'a', ...flags, '--tree', f.root);
const integrate = (f) => f.human('integrate', '--item', 'a', '--tree', f.root);
const proofOf = (f) => readItemProof(f.root, 'alpha', 'a');
const owes = (f) => proveOwed(f.root, 'alpha', 'a', lib.readConfig(f.root));

/** Item a on a host whose prove exits `code`, its check red while a file `red` lies beside the repository, `more` over what its spec says. */
function host(t, { code = 0, ...more } = {}) {
  const f = setup(t, HOST, { a: { ...ITEMS.a, check: `node -e "process.exit(require('fs').existsSync('../red') ? 1 : 0)"`, ...more } });
  configure(f, `${HOST}${PATHS}  ${f.prove(code)}`);
  return { ...f, redden: () => writeFile(path.join(f.outside, 'red'), '') };
}

/** A clean verdict of both lenses on item a as HEAD holds it. */
const judged = (f) => lensFiles(f, owedReview(f), 'clean');

/** Item a built green, its prove walked and its clean review on record. */
function recorded(t) {
  const f = host(t);
  work(f, JOURNEY);
  assert.equal(verify(f).code, 0);
  judged(f);
  const done = record(f);
  assert.equal(done.code, 0, done.out);
  assert.doesNotMatch(done.out, /red in the proof/);
  return f;
}

/** The refusal of a landing over what `why` names. */
function refusesLanding(f, why) {
  const refused = integrate(f);
  assert.equal(refused.code, 3, refused.out);
  assert.match(refused.out, new RegExp(`\\[ITEM_PROOF_OWED\\] item prove owed, nothing integrated: a: ${why}, at [0-9a-f]{7}, ` +
    `so send the red to its builder, then run ${verifyCall(f)}; then ${integrateCall(f, 'a')}$`, 'm'));
  assert.doesNotMatch(ledger(f), /status: completed/);
}

/** The refusal of a clean record over what `why` names. */
function refusesRecord(f, why, what = 'verify-item') {
  const refused = record(f);
  assert.equal(refused.code, 2, refused.out);
  assert.match(refused.out, new RegExp(`^${what} red for a, so its clean review does not record: ${why}, at [0-9a-f]{7}$`, 'm'));
  assert.doesNotMatch(ledger(f), /review: clean/);
}

const CHECK = 'node -e "[^\\n]*" exited 1 -> \\S+';

for (const [name, build, why] of [
  ['a guard skip', (f) => work(f, { ...JOURNEY, ...GUARD }), OFF],
  ['a path no dispatch claims', (f) => {
    work(f, JOURNEY);
    f.write('other.cjs', 'by hand\n');
    f.land('other.cjs');
  }, 'other\\.cjs changed outside its ownership'],
]) {
  test(`a journey item whose proof is red over ${name} alone walks its prove, records clean and lands, and each of the three names that red`, (t) => {
    const f = host(t);
    build(f);
    const cheap = verify(f, '--no-prove');
    assert.equal(cheap.code, 2, cheap.out);
    const named = new RegExp(`^ {2}${PAST(why)}$`, 'm');
    assert.match(review(f).out, named, 'the first dispatch, before the prove');
    lensFiles(f, owedReview(f), 'clean');
    const owed = record(f);
    assert.equal(owed.code, 3, owed.out);
    assert.match(owed.out, /^prove owed for a before its clean record: its proof \S+ holds no run of real_app\.prove /m, 'owed, and not red');

    const walked = verify(f);
    assert.equal(walked.code, 2, 'nothing turns green');
    assert.match(walked.out, /^PASS \d+s real_app\.prove /m);
    const proof = proofOf(f);
    assert.deepEqual([proof.passed, proof.void, proof.real_app.exit], [false, null, 0]);
    const done = record(f);
    assert.equal(done.code, 0, done.out);
    assert.match(done.out, new RegExp(`^${PAST(why)}$`, 'm'));
    assert.match(ledger(f), /review: clean/);
    const landed = integrate(f);
    assert.equal(landed.code, 0, landed.out);
    assert.match(landed.out, new RegExp(`^${PAST(why)}$`, 'm'));
    assert.match(ledger(f), /status: completed/);
    assert.equal(f.heads().length, 1, 'one prove');
  });
}

test('a failed check stops the clean record and the landing, beside a guard skip too', (t) => {
  const f = host(t);
  work(f, { ...JOURNEY, ...GUARD });
  f.redden();
  assert.equal(verify(f).code, 2);
  assert.equal(proofOf(f).void, 'the check of a failed');
  assert.doesNotMatch(review(f).out, /red in the proof/, 'no line lets it on');
  judged(f);
  refusesRecord(f, `${CHECK}; ${OFF}`);

  const g = recorded(t);
  g.redden();
  assert.equal(verify(g).code, 2);
  refusesLanding(g, CHECK);
});

test('a green prove kept beside a red check stops the clean record and the landing as that check does', (t) => {
  const f = host(t);
  work(f, JOURNEY);
  assert.equal(verify(f).code, 0);
  f.redden();
  const kept = verify(f, '--no-prove');
  assert.equal(kept.code, 2, kept.out);
  assert.match(kept.out, /^real_app\.prove kept from /m);
  assert.deepEqual([proofOf(f).passed, proofOf(f).real_app.exit], [false, 0]);
  judged(f);
  refusesRecord(f, CHECK);

  const g = recorded(t);
  assert.equal(verify(g).code, 0);
  g.redden();
  assert.match(verify(g, '--no-prove').out, /^real_app\.prove kept from /m);
  assert.equal(proofOf(g).real_app.exit, 0);
  refusesLanding(g, CHECK);
});

test('a red check under --since stops them as well, though the prove walks beside it', (t) => {
  const f = host(t);
  const from = f.git('rev-parse', 'HEAD');
  work(f, JOURNEY);
  f.redden();
  assert.equal(verify(f, '--since', from).code, 2);
  assert.deepEqual([proofOf(f).void, proofOf(f).real_app.exit], ['the check of a failed', 0]);
  judged(f);
  refusesRecord(f, CHECK);
});

test('a path its dispatch claimed outside the ownership stops the clean record and the landing', (t) => {
  const f = host(t);
  work(f, { ...JOURNEY, 'b-new.cjs': 'module.exports = 1;\n' }, { accept: f.acceptedPast });
  assert.equal(verify(f).code, 2);
  assert.equal(proofOf(f).void, "b-new.cjs lies outside the item's dispatch");
  judged(f);
  refusesRecord(f, 'b-new\\.cjs changed outside its ownership');

  const g = recorded(t);
  work(g, { 'b-new.cjs': 'module.exports = 1;\n' }, { accept: g.acceptedPast });
  assert.equal(verify(g).code, 2);
  assert.deepEqual([owes(g).red, owes(g).what], [true, 'verify-item']);
  assert.match(owes(g).why, /^b-new\.cjs changed outside its ownership, at /);
  // Its review does not list the file, so the landing asks for the delta first, and a clean one does not record over the red.
  const landing = integrate(g);
  assert.equal(landing.code, 3, landing.out);
  assert.match(landing.out, /\[ITEM_REVIEW_OWED\] .* a: b-new\.cjs changed since its review, which does not list it, run /);
  assert.doesNotMatch(ledger(g), /status: completed/);
  judged(g);
  const refused = record(g);
  assert.equal(refused.code, 2, refused.out);
  assert.match(refused.out, /^verify-item red for a, so its clean review does not record: b-new\.cjs changed outside its ownership, at /m);
});

test('a red prove beside a guard skip is a red of the item, named before the skip', (t) => {
  const f = host(t, { code: 1 });
  work(f, { ...JOURNEY, ...GUARD });
  assert.equal(verify(f).code, 2);
  assert.equal(proofOf(f).void, null);
  judged(f);
  refusesRecord(f, `real_app\\.prove exited 1 -> \\S+\\.log; ${OFF}`, 'prove');
});

test('a fix verdict over a guard skip lands nothing, so its record names no red that is let on', (t) => {
  const f = host(t);
  work(f, { ...JOURNEY, ...GUARD });
  assert.equal(verify(f, '--no-prove').code, 2);
  lensFiles(f, owedReview(f), 'fix');
  const fix = record(f);
  assert.equal(fix.code, 2, fix.out);
  assert.match(fix.out, /^review a fix, recorded at /m);
  assert.doesNotMatch(fix.out, /red in the proof/);
});

test('a proof of the runner before the field has to have passed', (t) => {
  const f = host(t);
  work(f, { ...JOURNEY, ...GUARD });
  assert.equal(verify(f).code, 2);
  assert.equal(owes(f), null);
  const { void: _void, ...older } = proofOf(f);
  writeFile(proofPath(f.root, 'alpha', 'a'), JSON.stringify(older));
  assert.equal(owes(f).red, true);
  writeFile(proofPath(f.root, 'alpha', 'a'), JSON.stringify({ ...older, passed: true }));
  assert.equal(owes(f), null);
});

test('a fold that leaves a passed prove standing leaves one beside a guard skip standing, and none beside a red check', (t) => {
  const f = host(t);
  work(f, { ...JOURNEY, ...GUARD });
  assert.equal(verify(f).code, 2);
  const proof = proofOf(f);
  f.moveBase('integration/gone.journey.mjs', "await open('moved');\n");
  assert.equal(f.human('integrate', '--tree', f.root).code, 0);
  assert.equal(owes(f), null);
  writeFile(proofPath(f.root, 'alpha', 'a'), JSON.stringify({ ...proof, void: 'the check of a failed' }));
  assert.match(owes(f).why, /was taken over an older state of its paths/);
});

test('an item that owns a journey it did not change lands over a guard skip with no prove, and an item that owns none hears no line', (t) => {
  const f = host(t, { editable: [...ITEMS.a.editable, 'a.test.cjs'] });
  work(f, { 'a.cjs': 'module.exports = 2;\n', 'a.test.cjs': GUARD['integration/a.test.mjs'] });
  assert.equal(verify(f).code, 2);
  assert.deepEqual([proofOf(f).void, proofOf(f).real_app], [null, null]);
  judged(f);
  assert.equal(record(f).code, 0);
  const landed = integrate(f);
  assert.equal(landed.code, 0, landed.out);
  assert.match(landed.out, new RegExp(`^${PAST('it switched off a test at a\\.test\\.cjs:1')}$`, 'm'));
  assert.deepEqual(f.heads(), []);

  const g = host(t, { editable: ['a.cjs', 'a.test.cjs'] });
  work(g, { 'a.cjs': 'module.exports = 2;\n', 'a.test.cjs': GUARD['integration/a.test.mjs'] });
  assert.equal(verify(g).code, 2);
  assert.doesNotMatch(review(g).out, /red in the proof/);
  judged(g);
  assert.doesNotMatch(record(g).out, /red in the proof/);
  const plain = integrate(g);
  assert.equal(plain.code, 0, plain.out);
  assert.doesNotMatch(plain.out, /red in the proof/);
});

test('detached, verify-item --no-prove walks no prove, and a job of it that died starts again with the flag', (t) => {
  const f = host(t);
  work(f, JOURNEY);
  const started = f.call('verify-item', 'a', '--no-prove', '--tree', f.root, '--detach');
  assert.equal(started.code, 0, started.out);
  const waited = verify(f, '--wait', '--minutes', '2');
  assert.equal(waited.code, 0, waited.out);
  assert.match(waited.out, /^real_app\.prove not run over 1 journey file \(--no-prove\)/m);
  assert.deepEqual(f.heads(), []);
  assert.equal(proofOf(f).passed, true);

  fs.rmSync(started.data.result);
  const died = verify(f, '--wait');
  assert.equal(died.code, 5, died.out);
  assert.match(died.out, new RegExp(`^start it again with: run\\.cjs verify-item a --no-prove --detach --tree ${f.root}$`, 'm'));
});
