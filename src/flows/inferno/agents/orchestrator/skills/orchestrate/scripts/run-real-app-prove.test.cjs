'use strict';

// On a host whose config sets real_app.prove, the journeys an item changed run in the item:
// verify-item runs the command over the paths under real_app.paths the item's diff changed and
// the tree still holds, records the run in the item's proof, and fails on a red. The item's
// review goes out on the checks before it, and its clean record and its landing wait until its
// proof holds that run (run-review-prove-at-record.test.cjs). Without the key nothing of this
// runs and the proof is the one written before. The proof itself:
// run-item-proof.test.cjs; the review's proof rules: run-review-proof.test.cjs.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { proofPath, readItemProof } = require('./run-item-proof.cjs');
const { writeFile } = require('./test-write.cjs');
const { HOST, ITEMS, JOURNEY, PATHS, configure, review, setup, verifyCall, work } = require('./run-real-app-prove-fixture.cjs');

/** `text` as a regex reads it literally. */
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

test('on a host with real_app.prove, verify-item runs it over the journeys the item changed and records the run in the proof', (t) => {
  const f = setup(t, HOST);
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}`);
  work(f, { ...JOURNEY, 'integration/new.journey.mjs': "await open('list');\n" }, { removed: ['integration/gone.journey.mjs'], land: false });

  const human = f.human('verify-item', 'a', '--tree', f.root);
  assert.equal(human.code, 0, human.out);
  assert.match(human.out, /^PASS \d+s real_app\.prove node \S+prove\.cjs 0 over 2 journey files$/m);
  // The deleted journey is in the diff but no longer in the tree, so the command is never handed it.
  assert.equal(f.ran(), 'integration/a.journey.mjs integration/new.journey.mjs\n');

  const result = f.verify('a');
  assert.equal(result.code, 0, result.out);
  const proof = readItemProof(f.root, 'alpha', 'a');
  assert.equal(proof.passed, true);
  assert.deepEqual(proof.diff.paths, ['a.cjs', 'integration/a.journey.mjs', 'integration/gone.journey.mjs', 'integration/new.journey.mjs']);
  const run = proof.real_app;
  assert.equal(run.command, `node ${path.join(path.dirname(f.root), 'prove.cjs')} 0`);
  assert.deepEqual(run.journeys, ['integration/a.journey.mjs', 'integration/new.journey.mjs']);
  assert.equal(run.exit, 0);
  assert.ok(Number.isFinite(run.seconds) && run.seconds >= 0);
  assert.equal(run.counts, null);
  assert.deepEqual(run.tail, [`tree ${f.root}`, 'journey integration/a.journey.mjs', 'journey integration/new.journey.mjs']);
  assert.ok(fs.existsSync(run.log), run.log);
  assert.equal(proof.commands.length, 1, 'the real-app run is its own record, beside the item checks');
});

test('a red real-app proof fails verify-item, and the proof records the failed run', (t) => {
  const f = setup(t, HOST);
  configure(f, `${HOST}${PATHS}  ${f.prove(1)}`);
  work(f, JOURNEY, { land: false });
  const human = f.human('verify-item', 'a', '--tree', f.root);
  assert.equal(human.code, 2, human.out);
  assert.match(human.out, /^FAIL \d+s real_app\.prove node \S+prove\.cjs 1 -> \S+real-app-a-\d{8}T\d{6}Z\.log$/m);
  assert.match(human.out, /^journey integration\/a\.journey\.mjs$/m, 'the last lines of the run follow the FAIL line');
  assert.match(human.out, /^ownership clean since /m, 'the item checks still ran and passed');

  const result = f.verify('a');
  assert.equal(result.code, 2, result.out);
  const proof = readItemProof(f.root, 'alpha', 'a');
  assert.equal(proof.passed, false);
  assert.equal(proof.real_app.exit, 1);
  assert.deepEqual(proof.real_app.journeys, ['integration/a.journey.mjs']);
  assert.equal(proof.commands[0].exit, 0);
});

test('an item whose diff changes no journey the tree holds runs no proof, and the proof records none', (t) => {
  const f = setup(t, HOST);
  configure(f, `${HOST}${PATHS}  ${f.prove(1)}`);
  work(f, { 'a.cjs': 'module.exports = 2;\n' }, { removed: ['integration/gone.journey.mjs'], land: false });
  const result = f.verify('a');
  assert.equal(result.code, 0, result.out);
  assert.equal(f.ran(), null, 'the command never ran');
  assert.doesNotMatch(f.human('verify-item', 'a', '--tree', f.root).out, /real_app\.prove/);
  const proof = readItemProof(f.root, 'alpha', 'a');
  assert.equal(proof.passed, true);
  assert.equal(proof.real_app, null);
});

test('without real_app.prove verify-item runs nothing more and its proof holds no real-app field', (t) => {
  const f = setup(t, `${HOST}${PATHS}`);
  work(f, JOURNEY, { land: false });
  const human = f.human('verify-item', 'a', '--tree', f.root);
  assert.equal(human.code, 0, human.out);
  assert.doesNotMatch(human.out, /real_app/);
  assert.equal(f.verify('a').code, 0);
  const proof = readItemProof(f.root, 'alpha', 'a');
  assert.equal(proof.passed, true);
  assert.ok(!Object.prototype.hasOwnProperty.call(proof, 'real_app'), JSON.stringify(proof));
});

test('on a host with real_app.prove an item that changed a journey gets its review on the checks before the prove, which its dispatch says it owes, and none without a proof', (t) => {
  const f = setup(t, `${HOST}${PATHS}`);
  work(f, JOURNEY, { land: false });
  // A proof the item got before the host set the key holds no run of the journeys.
  assert.equal(f.verify('a').code, 0);
  f.git('add', '--', ...Object.keys(JOURNEY));
  f.git('commit', '-qm', 'item a');
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}`);
  const file = proofPath(f.root, 'alpha', 'a');

  const owedLine = (why) => new RegExp(`^prove owed for a before its clean record: ${why}; once no correction is owed, walk it with ${verifyCall(f)}$`, 'm');

  const before = review(f);
  assert.equal(before.code, 3, before.out);
  assert.match(before.out, /^dispatch specsmd-inferno-reviewer item a$/m);
  assert.match(before.out, new RegExp(`^ {2}proof ${file}$`, 'm'));
  assert.match(before.out, owedLine(`its proof ${file} holds no run of real_app\\.prove over integration/a\\.journey\\.mjs`));
  assert.doesNotMatch(before.out, /^verify-item owed/m);
  assert.match(f.call('review', '--item', 'a', '--tree', f.root).data.prove, /holds no run of real_app\.prove/);

  // With no proof at all nothing has checked what the reviewers would read: the checks come first, and not the prove.
  fs.rmSync(file);
  const none = review(f);
  assert.equal(none.code, 3, none.out);
  assert.doesNotMatch(none.out, /^dispatch /m);
  assert.match(none.out, /^verify-item owed for a before its review: no proof is on record, and the item owns journeys under real_app\.paths that real_app\.prove runs before its clean record$/m);
  assert.match(none.out, new RegExp(`^then ${verifyCall(f, 'a', ' --no-prove')}, then run\\.cjs review --item a --tree ${f.root}$`, 'm'));
  const { data } = f.call('review', '--item', 'a', '--tree', f.root);
  assert.deepEqual([data.owed, data.proof, data.stale], ['verify-item', null, null]);

  // A green run on record: the dispatch names the proof and owes no prove.
  assert.equal(f.verify('a').code, 0);
  const named = review(f);
  assert.equal(named.code, 3, named.out);
  assert.match(named.out, /^dispatch specsmd-inferno-reviewer item a$/m);
  assert.match(named.out, new RegExp(`^ {2}proof ${file}$`, 'm'));
  assert.doesNotMatch(named.out, /^prove owed/m);
});

test('a proof of another prove command or over other journeys holds no run of the journeys as the host now proves them', (t) => {
  const f = setup(t, HOST);
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}`);
  work(f, JOURNEY);
  assert.equal(f.verify('a', '--since', 'HEAD~1').code, 0);
  assert.equal(review(f).code, 3);
  assert.doesNotMatch(review(f).out, /^prove owed/m);
  configure(f, `${HOST}${PATHS}  prove: "node -e 0"\n`);
  const other = review(f);
  assert.equal(other.code, 3, other.out);
  assert.match(other.out, /^dispatch /m);
  assert.match(other.out, /^prove owed for a before its clean record: its proof \S+ ran real_app\.prove as another command or over other journeys than its diff changes now; once no /m);
});

test('without real_app.prove the review of an item that changed a journey goes out as before, with or without a proof', (t) => {
  const f = setup(t, `${HOST}${PATHS}`);
  work(f, JOURNEY);
  const none = review(f);
  assert.equal(none.code, 3, none.out);
  assert.match(none.out, /^dispatch specsmd-inferno-reviewer item a$/m);
  assert.match(none.out, /^no proof for a, so its reviewer runs the item's tests itself/m);
  assert.equal(f.verify('a', '--since', 'HEAD~1').code, 0);
  const named = review(f);
  assert.match(named.out, new RegExp(`^ {2}proof ${proofPath(f.root, 'alpha', 'a')}$`, 'm'));
});

test('a real_app.prove that is no command, or that has no real_app.paths to read, is refused with the shape it needs', (t) => {
  const f = setup(t, HOST);
  work(f, JOURNEY, { land: false });
  configure(f, `${HOST}${PATHS}  prove: ["a", "b"]\n`);
  const list = f.verify('a');
  assert.equal(list.code, 2, list.out);
  assert.match(list.out, /BAD_CONFIG[\s\S]*real_app\.prove in \S+config\.yaml must be one shell command/);
  configure(f, `${HOST}real_app:\n  ${f.prove(0)}`);
  const alone = f.verify('a');
  assert.equal(alone.code, 2, alone.out);
  assert.match(alone.out, /real_app\.prove in \S+config\.yaml needs real_app\.paths/);
});

test('an edit of the item\'s file while real_app.prove runs is in no run for certain: no proof, the file named, and a rewrite listed for the command is none', (t) => {
  const f = setup(t, HOST);
  const same = 'cp a.cjs ../kept; cat ../kept > a.cjs';
  configure(f, `${HOST}${PATHS}  prove: ${JSON.stringify('echo "module.exports = 3;" > a.cjs')}\n`);
  work(f, JOURNEY, { land: false });
  const edited = f.human('verify-item', 'a', '--tree', f.root);
  assert.equal(edited.code, 2, edited.out);
  assert.match(edited.out, /^PASS \d+s real_app\.prove /m, 'the run itself was green');
  assert.match(edited.out, /^no proof: a\.cjs written while the checks of a ran/m);
  assert.equal(readItemProof(f.root, 'alpha', 'a'), null);

  f.write('a.cjs', JOURNEY['a.cjs']);
  configure(f, `${HOST}verification:\n  rewrites:\n    ${JSON.stringify(same)}: ["a.cjs"]\n${PATHS}  prove: ${JSON.stringify(same)}\n`);
  const listed = f.human('verify-item', 'a', '--tree', f.root);
  assert.equal(listed.code, 0, listed.out);
  assert.equal(readItemProof(f.root, 'alpha', 'a').passed, true);
});

const REFUSAL = 'remote-run: REFUSED [machine] m: the machine lock stayed busy past 1800s, so this ran nothing; no verdict';

/** Item a built on a host whose prove goes through a wrapper that refuses, `refusals` of its next runs ending as each names. */
function refusing(t) {
  const f = setup(t, HOST);
  configure(f, `${HOST}verification:\n  refused: '^remote-run: (REFUSED |.*no verdict$)'\n  refused_exit: 75\n${PATHS}  ${f.prove(0)}`);
  work(f, JOURNEY, { land: false });
  const refuse = (...runs) => runs.forEach((text, at) => writeFile(path.join(path.dirname(f.root), `refuse-${at + 1}`), text));
  return { f, refuse, runs: () => f.ran().split('\n').filter(Boolean).length, verify: () => f.human('verify-item', 'a', '--tree', f.root) };
}

test('a real-app prove the wrapper refused twice is no verdict: exit 5, two runs, and the last proof as it was', (t) => {
  const { f, refuse, runs, verify } = refusing(t);
  assert.equal(verify().code, 0);
  const file = proofPath(f.root, 'alpha', 'a');
  const last = fs.readFileSync(file, 'utf8');
  refuse(`75\n${REFUSAL}`, `75\n${REFUSAL}`);
  const refused = verify();
  assert.equal(refused.code, 5, refused.out);
  assert.ok(new RegExp(`^NO VERDICT real_app\\.prove node \\S+prove\\.cjs 0 -> \\S+real-app-a-\\d{8}T\\d{6}Z\\.log\\n${escaped(REFUSAL)}$`, 'm').test(refused.out), refused.out);
  assert.match(refused.out, new RegExp(`^1 of 1 item check\\(s\\) got no verdict: the host's wrapper ran nothing, twice, which is no fault of the code\\. Its own line above says why, .*; run the step again: ${verifyCall(f)}$`, 'm'));
  assert.doesNotMatch(refused.out, /^FAIL |^proof /m);
  assert.equal(runs(), 3, 'the refused prove ran once more, and the green before it once');
  assert.equal(fs.readFileSync(file, 'utf8'), last, 'the proof before it is as it was');

  refuse(`75\n${REFUSAL}`, `75\n${REFUSAL}`);
  const { code, data } = f.verify('a');
  assert.equal(code, 5);
  assert.deepEqual([data.proof, data.tests_changed, data.no_verdict], [null, null, [`real_app.prove node ${path.join(path.dirname(f.root), 'prove.cjs')} 0`]]);
  assert.deepEqual(data.checks.map((entry) => entry.code), [0], 'the item\'s own check is in the payload as it ran');
});

test('a real-app prove refused once runs again, and the proof reads the run that had a verdict', (t) => {
  const { f, refuse, runs, verify } = refusing(t);
  refuse(`75\n${REFUSAL}`);
  const green = verify();
  assert.equal(green.code, 0, green.out);
  assert.match(green.out, /^PASS \d+s real_app\.prove /m);
  assert.doesNotMatch(green.out, /NO VERDICT|REFUSED/);
  assert.equal(runs(), 2);
  const run = readItemProof(f.root, 'alpha', 'a').real_app;
  assert.equal(run.exit, 0);
  assert.deepEqual(run.tail, [`tree ${f.root}`, 'journey integration/a.journey.mjs'], 'only what the run that counts wrote');

  // Refused once, then red: the red's own lines follow the FAIL.
  refuse(`75\n${REFUSAL}`, '1\nTC-7 is red');
  const red = verify();
  assert.equal(red.code, 2, red.out);
  assert.match(red.out, /^FAIL \d+s real_app\.prove .*\ntree \S+\njourney integration\/a\.journey\.mjs\nTC-7 is red$/m);
  assert.doesNotMatch(red.out, /REFUSED/);
  assert.equal(readItemProof(f.root, 'alpha', 'a').passed, false);
});

test('a red real-app prove stays red: a refusal line that is not the last, another exit than the refusal\'s, or a host that names no refusal', (t) => {
  const { f, refuse, runs, verify } = refusing(t);
  const reds = [`75\n${REFUSAL}\nthe lane ended with exit 75`, `11\n${REFUSAL}`];
  for (const [at, text] of reds.entries()) {
    refuse(text);
    const red = verify();
    assert.equal(red.code, 2, red.out);
    assert.match(red.out, /^FAIL \d+s real_app\.prove /m);
    const proof = readItemProof(f.root, 'alpha', 'a');
    assert.deepEqual([proof.passed, proof.real_app.exit], [false, Number(text.split('\n')[0])]);
    assert.equal(runs(), at + 1, 'a red runs once');
  }
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}`);
  refuse(`75\n${REFUSAL}`);
  const unnamed = verify();
  assert.equal(unnamed.code, 2, unnamed.out);
  assert.match(unnamed.out, /^FAIL \d+s real_app\.prove /m);
});

test('the prove gets the commit the item\'s work starts from as INFERNO_SINCE: its dispatch baseline, kept through a correction, or the ref --since names', (t) => {
  const f = setup(t, HOST);
  configure(f, `${HOST}${PATHS}  prove: 'echo "$INFERNO_SINCE" >> ../since.txt'\n`);
  const handed = () => fs.readFileSync(path.join(path.dirname(f.root), 'since.txt'), 'utf8').split('\n').filter(Boolean);
  const baseline = f.git('rev-parse', 'HEAD');
  work(f, JOURNEY);
  assert.equal(f.verify('a').code, 0);
  // A correction has a dispatch and a baseline of its own, and the item's work still starts at the first.
  work(f, { 'a.cjs': 'module.exports = 3;\n' });
  assert.equal(f.verify('a').code, 0);
  assert.deepEqual(handed(), [baseline, baseline]);
  assert.equal(readItemProof(f.root, 'alpha', 'a').diff.from, baseline, 'the same commit the proof reads its diff from');

  f.write('integration/a.journey.mjs', "await open('list');\n");
  assert.equal(f.verify('a', '--since', 'HEAD~1').code, 0);
  assert.equal(handed().at(-1), f.git('rev-parse', 'HEAD~1'), 'a full sha, whatever the ref is called');
});

test('a path outside the signed dispatch stops the prove, and one prove walks after its grant', (t) => {
  const f = setup(t, HOST);
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}`);
  work(f, { ...JOURNEY, 'b-new.cjs': 'module.exports = 1;\n' }, { land: false, accept: f.acceptedPast });
  const first = f.verify('a');
  assert.equal(first.code, 2, first.out);
  assert.deepEqual(first.data.outside, ['b-new.cjs']);
  assert.equal(f.ran(), null, 'no prove walks on a proof its ownership check voided');
  assert.match(f.human('verify-item', 'a', '--tree', f.root).out, /^SKIP real_app\.prove: b-new\.cjs lies outside/m);
  const route = f.start('--item', 'a');
  const granted = f.call('grant', route, '--path', 'b-new.cjs', '--tree', f.root);
  assert.equal(granted.code, 0, granted.out);
  f.accepted(route, []);
  const second = f.verify('a');
  assert.equal(second.code, 0, second.out);
  assert.equal(f.ran(), 'integration/a.journey.mjs\n', 'one prove');
});

test('under --since a grant is the item\'s own, so the prove walks on a proof that passed and the review goes out on it', (t) => {
  const f = setup(t, HOST);
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}`);
  const base = f.git('rev-parse', 'HEAD').toString().trim();
  const one = f.start('--item', 'a');
  const files = { ...JOURNEY, 'b-new.cjs': 'module.exports = 1;\n' };
  for (const [file, body] of Object.entries(files)) f.write(file, body);
  assert.equal(f.call('grant', one, '--path', 'b-new.cjs', '--tree', f.root).code, 0);
  f.accepted(one, Object.keys(files));
  f.land(...Object.keys(files));
  const result = f.verify('a', '--since', base);
  assert.equal(result.code, 0, result.out);
  assert.deepEqual([result.data.outside, result.data.explained.granted], [[], ['b-new.cjs']]);
  const printed = review(f);
  assert.doesNotMatch(printed.out, /verify-item owed/, printed.out);
  assert.match(printed.out, /review owed for a/);
  assert.equal(f.ran(), 'integration/a.journey.mjs\n');
});

test('a guard on a new test does not stop the prove, and a test switched off does', (t) => {
  const f = setup(t, HOST);
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}`);
  work(f, { 'integration/a.test.mjs': "test('needs a display', { skip: await noDisplay() }, async () => {});\n" });
  const result = f.verify('a');
  assert.equal(result.code, 0, result.out);
  assert.deepEqual([result.data.tests_changed.switched_off, result.data.tests_changed.guarded.length], [[], 1]);
  assert.equal(f.ran(), 'integration/a.test.mjs\n');
  work(f, { 'integration/a.test.mjs': "test('needs a display', { skip: true }, async () => {});\n" });
  const muted = f.verify('a');
  assert.equal(muted.code, 2, muted.out);
  assert.equal(muted.data.tests_changed.switched_off.length, 1);
  assert.equal(f.ran(), 'integration/a.test.mjs\n', 'no second walk');
});

test('a path no dispatch claims does not stop the prove, since no grant clears it', (t) => {
  const f = setup(t, HOST);
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}`);
  work(f, JOURNEY);
  f.write('other.cjs', 'by hand\n');
  f.land('other.cjs');
  const result = f.verify('a');
  assert.equal(result.code, 2, result.out);
  assert.deepEqual(result.data.outside, ['other.cjs']);
  assert.equal(f.ran(), 'integration/a.journey.mjs\n');
  assert.match(review(f).out, /review owed for a/);
});

test('a failed check stops the prove too, a diff with no journey prints no line, and a red under --since walks as before', (t) => {
  const f = setup(t, HOST, { ...ITEMS, a: { ...ITEMS.a, check: 'grep -q ready a.cjs' } });
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}`);
  const base = f.git('rev-parse', 'HEAD');
  work(f, { 'a.cjs': 'module.exports = 2;\n' });
  assert.doesNotMatch(f.human('verify-item', 'a', '--tree', f.root).out, /real_app\.prove/);
  assert.equal(readItemProof(f.root, 'alpha', 'a').real_app, null);
  work(f, JOURNEY);
  const red = f.human('verify-item', 'a', '--tree', f.root);
  assert.equal(red.code, 2, red.out);
  assert.match(red.out, /^SKIP real_app\.prove: the check of a failed, so this proof is red whatever the prove says$/m);
  assert.equal(f.ran(), null);
  assert.ok(!('real_app' in readItemProof(f.root, 'alpha', 'a')));
  assert.equal(f.verify('a', '--since', base).code, 2);
  assert.equal(f.ran(), 'integration/a.journey.mjs\n');
  work(f, { 'a.cjs': 'ready\n' });
  assert.equal(f.verify('a').code, 0);
  assert.equal(readItemProof(f.root, 'alpha', 'a').real_app.exit, 0);
});
