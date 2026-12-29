'use strict';

// A joint verify-item over items whose checks go to a machine and items whose checks do not
// (run-item-split.cjs): the second kind is proven first and its proof written before the first kind
// waits in the machine's queue, each part as a call over its items alone. Where a check runs:
// run-item-check.test.cjs.

const assert = require('node:assert/strict');
const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');
const { aheadIn, inParts } = require('./run-item-split.cjs');
const jobs = require('./run-jobs.cjs');
const { RunError } = require('./run-lib.cjs');
const { tempDir } = require('./test-temp.cjs');
const { writeFile } = require('./test-write.cjs');
const { CHECK, MACHINE, REFUSED, WRAPPER, configOf, hostOf, placed, queueUp, refuse, wrapCalls } = require('./run-item-check-fixture.cjs');

const RUN = path.join(__dirname, 'run.cjs');
const CONFIG = '.specs-inferno/config.yaml';
/** A check the host's wrapper runs here, outside the machine's session. */
const GREP = 'git grep -q module -- a.cjs';
const SESSION = configOf({ session: MACHINE, refused: REFUSED });
/** `config` with `extra` as the first keys of its verification block. */
const withKeys = (config, extra) => config.replace('verification:\n', `verification:\n${extra}`);

/** Items of `checks`, each its finalize_check or its spec, dispatched together, or each `apart`, built and accepted on the host `config` describes. */
function host(t, checks, config = SESSION, { apart = false } = {}) {
  const ids = Object.keys(checks);
  const specs = Object.fromEntries(ids.map((id) => [id, { editable: [`${id}.cjs`], ...(typeof checks[id] === 'object' ? checks[id] : { check: checks[id] }) }]));
  const f = hostOf(fixture(t, specs));
  f.write(CONFIG, config);
  if (f.git('status', '--porcelain')) f.land(CONFIG);
  for (const group of apart ? ids.map((id) => [id]) : [ids]) {
    const dispatch = f.start(...(group.length > 1 ? ['--items', group.join(',')] : ['--item', group[0]]));
    const files = group.flatMap((id) => specs[id].editable);
    for (const file of files) f.write(file, `module.exports = 2; // ${file}\n`);
    f.accepted(dispatch, files);
  }
  return f;
}

const proofFile = (f, id) => path.join(f.cache, 'specsmd-inferno', 'repo', 'item-proofs', 'alpha', `${id}.json`);
const proofText = (f, id) => (fs.existsSync(proofFile(f, id)) ? fs.readFileSync(proofFile(f, id), 'utf8') : null);
const proofOf = (f, id) => JSON.parse(proofText(f, id));
const units = (f, ...ids) => ids.map((id) => proofOf(f, id).items);
const joint = (f, ids, ...rest) => f.human('verify-item', '--items', ids, ...rest, '--tree', f.root);
/** What the wrapper was asked, but for the session's close. */
const asked = (f) => wrapCalls(f).filter(({ mode }) => mode !== 'close').map(({ mode, test: check }) => (mode === 'open' ? 'open' : check));

async function until(what, holds) {
  for (let i = 0; i < 1200; i += 1) {
    if (holds()) return;
    await new Promise((resolve) => { setTimeout(resolve, 50); });
  }
  assert.fail(`waited a minute for ${what}`);
}

/** A joint call that goes on beside the test: what it printed so far, and its exit once it ended. */
function beside(t, f, ids, ...rest) {
  const child = spawn(process.execPath, [RUN, 'verify-item', '--items', ids, ...rest, '--tree', f.root],
    { cwd: f.root, env: { ...process.env, CLAUDE_BUILD_WRAPPED: '1', XDG_CACHE_HOME: f.cache } });
  const call = { out: '', err: '' };
  child.stdout.on('data', (text) => { call.out += text; });
  child.stderr.on('data', (text) => { call.err += text; });
  call.done = new Promise((resolve) => { child.on('close', resolve); });
  t.after(() => { child.kill('SIGKILL'); });
  return call;
}

/** The same as a job of its own, stopped by its pid when the test ends. */
function detached(t, f, ids) {
  const started = f.call('verify-item', '--items', ids, '--detach', '--tree', f.root);
  assert.equal(started.code, 0, started.out);
  t.after(() => stop(started.data.pid));
  return started.data;
}

function stop(pid) {
  if (!jobs.alive({ pid })) return;
  try {
    process.kill(-pid, 'SIGKILL');
  } catch (error) {
    if (error.code !== 'ESRCH') throw error;
  }
  for (let i = 0; i < 200 && jobs.alive({ pid }); i += 1) jobs.sleepSync(25);
}

const opened = (f) => () => asked(f).includes('open');

test('while an item waits in the machine\'s queue, the proof of the item whose check runs here stands, names it alone, and its lines are out', async (t) => {
  const f = host(t, { b: CHECK, a: GREP });
  const go = queueUp(f);
  const call = beside(t, f, 'b,a');
  await until('the open of the session', opened(f));
  assert.deepEqual(units(f, 'a'), [['a']]);
  assert.equal(proofOf(f, 'a').passed, true);
  assert.deepEqual(proofOf(f, 'a').diff.paths, ['a.cjs']);
  assert.equal(proofText(f, 'b'), null);
  assert.match(call.out, /^PASS \d+s .*git grep.*\nownership clean since \w+\nproof \S+\/a\.json\nchecked ahead, exit 0: a, [^\n]*\n$/m);
  go();
  assert.equal(await call.done, 0, call.out + call.err);
  assert.deepEqual(units(f, 'a', 'b'), [['a'], ['b']]);
  assert.deepEqual(proofOf(f, 'b').diff.paths, ['b.cjs']);
  assert.deepEqual(asked(f), [GREP, 'open', CHECK], 'each check once, and one session');
  assert.equal(call.out.match(/^proof /gm).length, 2, 'no line comes twice');
  assert.match(call.out, /^proof \S+\/b\.json$/m);
  assert.equal(call.err, '');
});

test('an item without a check waits for no machine either, and without a session every placed check does', (t) => {
  const f = host(t, { a: undefined, b: CHECK, c: undefined, d: 'echo other check ran' }, configOf());
  const shown = joint(f, 'a,b,c,d');
  assert.equal(shown.code, 0, shown.out);
  assert.deepEqual(units(f, 'a', 'b', 'c', 'd'), [['a', 'c'], ['b', 'd'], ['a', 'c'], ['b', 'd']]);
  assert.match(shown.out, /^checked ahead, exit 0: a, c, .*\. Next b, d: .* run\.cjs verify-item --items b,d --detach /m);
  assert.deepEqual(wrapCalls(f).map((call) => call.test), [CHECK, 'echo other check ran']);
  assert.match(joint(f, 'a,b', '--no-prove').out, /^checked ahead, exit 0: a, .* prove the rest with run\.cjs verify-item b --no-prove --detach /m);
});

test('--json prints one payload that holds the payload of each part, and the lines of the first go to stderr', async (t) => {
  const f = host(t, { b: CHECK, a: GREP });
  const call = beside(t, f, 'b,a', '--json');
  assert.equal(await call.done, 0, call.err);
  const data = JSON.parse(call.out);
  assert.deepEqual([data.items, data.item, data.intent], [['b', 'a'], 'b', 'alpha']);
  assert.deepEqual(data.parts.map((part) => [part.items, part.proof, part.checks.length]), [[['a'], proofFile(f, 'a'), 1], [['b'], proofFile(f, 'b'), 1]]);
  assert.match(call.err, /^proof \S+\/a\.json$/m);
});

test('under --detach a wait gives the first part\'s lines at once, the next one waits on, and the last has one exit and every line', async (t) => {
  const f = host(t, { b: CHECK, a: GREP });
  const go = queueUp(f);
  const { job, start } = detached(t, f, 'b,a');
  const early = joint(f, 'b,a', '--wait', '--minutes', '1');
  assert.equal(early.code, 4, early.out);
  assert.match(early.out, /^verify-item of b, a still running pid \d+, 0 min so far$/m);
  assert.match(early.out, /^proof \S+\/a\.json\nchecked ahead, exit 0: a, .*\ncall node \S+ verify-item --items b,a --wait --tree \S+ again$/m);
  assert.deepEqual(units(f, 'a'), [['a']]);
  assert.deepEqual([jobs.readJson(job).told, jobs.readJson(job).start], [true, start], 'the job file keeps whose process it names');
  const before = Date.now();
  const again = joint(f, 'b,a', '--wait', '--minutes', '0.05');
  assert.equal(again.code, 4, again.out);
  assert.ok(Date.now() - before >= 3000, 'what was told once keeps no wait short');
  go();
  const done = joint(f, 'b,a', '--wait', '--minutes', '2');
  assert.equal(done.code, 0, done.out);
  assert.deepEqual(done.out.match(/^proof \S+\/(\w)\.json$/gm).map((line) => line.slice(-6)), ['a.json', 'b.json']);
  assert.doesNotMatch(done.out, /checked ahead/, 'nothing is left to run once the call ended');
});

test('a job killed while the second part waits leaves the first proof, and the call its wait prints proves the rest alone', async (t) => {
  const f = host(t, { b: CHECK, a: GREP });
  const go = queueUp(f);
  const job = detached(t, f, 'b,a');
  await until('the open of the session', opened(f));
  const first = proofText(f, 'a');
  stop(job.pid);
  const died = joint(f, 'b,a', '--wait', '--minutes', '1');
  assert.equal(died.code, 5, died.out);
  assert.match(died.out, /^the proof of a was written before that; start the rest with: run\.cjs verify-item b --detach --tree \S+$/m);
  go();
  const rest = f.verify('b');
  assert.equal(rest.code, 0, rest.out);
  assert.deepEqual(units(f, 'b'), [['b']]);
  assert.equal(proofText(f, 'a'), first, 'the first proof is as the killed run left it');
});

test('a job killed before it wrote a proof starts whole again, a proof of an earlier run on record or not', async (t) => {
  const f = host(t, { b: CHECK, a: `${GREP} && while [ -f ../stay ]; do sleep 0.1; done` });
  assert.equal(f.verify('a').code, 0);
  writeFile(path.join(path.dirname(f.root), 'stay'), '');
  const job = detached(t, f, 'b,a');
  await until('the first check', () => asked(f).length === 2);
  stop(job.pid);
  const again = () => {
    const died = joint(f, 'b,a', '--wait', '--minutes', '1');
    assert.equal(died.code, 5, died.out);
    assert.match(died.out, /^start it again with: run\.cjs verify-item --items b,a --detach --tree \S+$/m);
  };
  again();
  // Nor does a ledger that does not read hide that the job died.
  f.write('.specs-inferno/state.yaml', 'intents: [\n');
  again();
});

test('a red of the first part does not keep the second from its machine, and the exit is the worse of the two', (t) => {
  const f = host(t, { a: 'git grep -q nowhere -- a.cjs', b: CHECK });
  const red = joint(f, 'a,b');
  assert.equal(red.code, 2, red.out);
  assert.match(red.out, /^FAIL \d+s .*nowhere/m);
  assert.match(red.out, /^checked ahead, exit 2: a, /m);
  assert.deepEqual([proofOf(f, 'a').passed, proofOf(f, 'b').passed], [false, true]);

  // Twice refused, the machine gave the second part no verdict: its proof stays, and the red is still what the caller reads.
  const [first, second] = [proofText(f, 'a'), proofText(f, 'b')];
  refuse(f, 2, CHECK);
  const both = joint(f, 'a,b');
  assert.equal(both.code, 2, both.out);
  assert.match(both.out, /^FAIL \d+s .*nowhere/m);
  assert.match(both.out, /^1 of 1 item check\(s\) got no verdict: .*; run the step again: run\.cjs verify-item b --detach /m);
  assert.notEqual(proofText(f, 'a'), first);
  assert.equal(proofText(f, 'b'), second);

  const g = host(t, { a: GREP, b: CHECK });
  refuse(g, 2, CHECK);
  assert.equal(joint(g, 'a,b').code, 5, 'a green beside no verdict is no verdict');
  assert.deepEqual([proofOf(g, 'a').passed, proofText(g, 'b')], [true, null]);
});

test('a second part verify-item refuses is a line behind the first part\'s, whose proof stands, and a detach refuses it at once', (t) => {
  const f = host(t, { a: GREP, b: CHECK }, SESSION, { apart: true });
  f.start('--item', 'b');
  const shown = joint(f, 'a,b');
  assert.equal(shown.code, 2, shown.out);
  assert.match(shown.out, /^proof \S+\/a\.json\nchecked ahead, exit 0: a, .*\nERROR \[DISPATCH_PROOF\] item verification needs an accepted dispatch snapshot$/m);
  assert.deepEqual(asked(f), [GREP], 'the refused part asked the machine nothing');
  assert.deepEqual([units(f, 'a'), proofText(f, 'b')], [[['a']], null]);
  const { data } = f.verify('--items', 'a,b');
  assert.deepEqual(data.parts[1], { items: ['b'], proof: null, refused: { code: 'DISPATCH_PROOF', message: data.parts[1].refused.message } });
  const before = asked(f).length;
  const refused = joint(f, 'a,b', '--detach');
  assert.equal(refused.code, 2, refused.out);
  assert.match(refused.out, /^ERROR \[DISPATCH_PROOF\] /m);
  assert.equal(asked(f).length, before, 'and started nothing');
  // The first part refused, nothing ran yet: the call ends there, as it did.
  f.start('--item', 'a');
  const none = joint(f, 'b,a');
  assert.match(none.out, /^ERROR \[DISPATCH_PROOF\] /);
  assert.equal(asked(f).length, before);
});

test('a job\'s last wait gives every line of a first part full of reds and of the second behind it', (t) => {
  const reds = Object.fromEntries(['a', 'c', 'd', 'e', 'g'].map((id) => [id, `git grep -q nowhere -- ${id}.cjs || (seq 1 5 && exit 1)`]));
  const f = host(t, { ...reds, b: 'echo the machine says; exit 1' });
  const ids = Object.keys({ ...reds, b: '' }).join(',');
  detached(t, f, ids);
  let done = joint(f, ids, '--wait', '--minutes', '2');
  if (done.code === 4) done = joint(f, ids, '--wait', '--minutes', '2');
  assert.equal(done.code, 2, done.out);
  assert.match(done.out, /^the machine says$/m);
  assert.match(done.out, /^proof \S+\/b\.json$/m);
});

test('what is edited, committed or folded while the second part waits is in no proof that did not read it', async (t) => {
  const f = host(t, { b: CHECK, a: GREP });
  const go = queueUp(f);
  const call = beside(t, f, 'b,a');
  await until('the open of the session', opened(f));
  const [first, head] = [proofText(f, 'a'), f.git('rev-parse', 'HEAD')];
  f.write('a.cjs', 'module.exports = 3;\n');
  f.git('add', 'a.cjs');
  f.git('commit', '-qm', 'a moved on\n\nItem: a');
  go();
  assert.equal(await call.done, 0, call.out + call.err);
  assert.equal(proofText(f, 'a'), first);
  assert.equal(JSON.parse(first).head, head);
  assert.equal(proofOf(f, 'b').head, f.git('rev-parse', 'HEAD'), 'the second part names the commit it ended on');
  const { proofAtHead } = require('./run-item-proof.cjs');
  const cache = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => { if (cache === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = cache; });
  assert.equal(proofAtHead(f.root, 'alpha', 'a').state, 'stale', 'the first proof says nothing of the later commit');

  // A fold beside the queue: the second part answers for the tree it read, folded or not.
  const h = host(t, { b: CHECK, a: GREP });
  h.moveBase('b.cjs', 'the base moved b\n');
  h.git('add', '-A');
  h.git('commit', '-qm', 'the items');
  const wait = queueUp(h);
  const folded = beside(t, h, 'b,a');
  await until('the open of the session', opened(h));
  h.git('merge', '-q', '--no-edit', '-X', 'theirs', 'main');
  wait();
  assert.equal(await folded.done, 2, folded.out);
  assert.match(folded.out, /^no proof: b\.cjs written while the checks of b ran, /m);
  assert.deepEqual([units(h, 'a'), proofText(h, 'b')], [[['a']], null]);

  const g = host(t, { b: CHECK, a: GREP });
  const free = queueUp(g);
  const other = beside(t, g, 'b,a');
  await until('the open of the session', opened(g));
  g.write('b.cjs', 'module.exports = 3;\n');
  free();
  assert.equal(await other.done, 2);
  assert.match(other.out, /^no proof: b\.cjs written while the checks of b ran, .* Run it again: run\.cjs verify-item b --detach /m);
  assert.deepEqual([units(g, 'a'), proofText(g, 'b')], [[['a']], null]);
});

test('a path outside one part is red in its proof alone', (t) => {
  const f = hostOf(fixture(t, { a: { editable: ['a.cjs'], check: GREP }, b: { editable: ['b.cjs'], check: CHECK } }));
  f.write(CONFIG, SESSION);
  f.land(CONFIG);
  const build = (id, dispatch) => {
    f.write(`${id}.cjs`, `module.exports = 2; // ${id}\n`);
    f.accepted(dispatch, [`${id}.cjs`]);
  };
  build('a', f.start('--item', 'a'));
  // Nobody's change, made before the baseline of b.
  f.write('other.cjs', 'by nobody\n');
  build('b', f.startOverlapping('b'));
  const shown = joint(f, 'a,b');
  assert.equal(shown.code, 2, shown.out);
  assert.match(shown.out, /^outside a ownership\.editable: other\.cjs/m);
  assert.deepEqual(['a', 'b'].map((id) => [proofOf(f, id).passed, proofOf(f, id).outside]), [[false, ['other.cjs']], [true, []]]);
});

test('a call that names a baseline or a dispatch by hand, and one whose items all go one way, is one unit as before', (t) => {
  const f = host(t, { a: GREP, b: CHECK });
  assert.equal(joint(f, 'a,b', '--since', 'HEAD').code, 0);
  assert.deepEqual(units(f, 'a', 'b'), [['a', 'b'], ['a', 'b']]);
  assert.match(joint(f, 'a,b', '--dispatch-id', 'one').out, /^ERROR \[BAD_ARGS\] --dispatch-id names one item; /m);
  // A check spelled with the wrapper's own words goes to it, whatever the session's match leaves out.
  const own = `${WRAPPER} auto . '${GREP}'`;
  for (const [checks, config] of [
    [{ a: GREP, b: undefined }, SESSION], [{ a: own, b: CHECK }, SESSION], [{ a: GREP, b: CHECK }, configOf()], [{ a: undefined, b: CHECK }, configOf({ run: false, session: true })],
  ]) {
    const g = host(t, checks, config);
    joint(g, 'a,b');
    assert.deepEqual(units(g, 'a', 'b'), [['a', 'b'], ['a', 'b']], JSON.stringify(checks));
  }
});

test('a call that answers for a test put back is one unit, so the test may be of either part', (t) => {
  const f = host(t, { a: GREP, b: { check: CHECK, editable: ['b.test.cjs'] } });
  const dispatch = f.start('--item', 'b');
  f.write('b.test.cjs', "test('one', () => { one(); });\n");
  f.accepted(dispatch, ['b.test.cjs']);
  const shown = joint(f, 'a,b', '--put-back', 'b.test.cjs: one', '--because', 'held side by side');
  assert.equal(shown.code, 2, shown.out);
  assert.match(shown.out, /^--put-back "b\.test\.cjs: one" is refused: nothing is held there that an answer is for$/m);
  assert.deepEqual(['a', 'b'].map((id) => proofText(f, id)), [null, null]);
});

test('an item goes to the machine too when a check the host adds for its paths does', (t) => {
  const added = (globs, check) => withKeys(SESSION, `  item_checks:\n    - paths: ${JSON.stringify(globs)}\n      check: ${check}\n`);
  const all = host(t, { a: GREP, b: CHECK }, added(['**'], 'echo guard ran'));
  assert.equal(joint(all, 'a,b').code, 0);
  assert.deepEqual(units(all, 'a'), [['a', 'b']]);
  assert.equal(asked(all).filter((one) => one === 'open').length, 1, 'one wait in the queue, not two');

  const one = host(t, { a: GREP, b: CHECK, c: GREP }, added(['c.cjs'], 'echo guard ran'));
  assert.equal(joint(one, 'a,b,c').code, 0);
  assert.deepEqual(units(one, 'a', 'b', 'c'), [['a'], ['b', 'c'], ['b', 'c']]);

  const here = host(t, { a: GREP, b: CHECK }, added(['**'], 'git grep -q module'));
  assert.equal(joint(here, 'a,b').code, 0);
  assert.deepEqual(['a', 'b'].map((id) => proofOf(here, id).commands.map((entry) => entry.items || entry.item)), [['a', ['a']], ['b', ['b']]]);
});

test('items on both sides that owe one real-app walk stay one unit and walk once, and a walk of one side alone holds up no other', (t) => {
  const config = `${SESSION}real_app:\n  paths: ["e2e/**"]\n  prove: "cat \\"$INFERNO_JOURNEYS\\" >> ../walks"\n`;
  const walks = (f) => fs.readFileSync(path.join(path.dirname(f.root), 'walks'), 'utf8').trim().split('\n');
  const both = host(t, { a: { editable: ['a.cjs', 'e2e/a.mjs'], check: GREP }, b: { editable: ['e2e/b.mjs'], check: CHECK } }, config);
  assert.equal(joint(both, 'a,b').code, 0);
  assert.deepEqual([units(both, 'a', 'b'), walks(both)], [[['a', 'b'], ['a', 'b']], ['e2e/a.mjs', 'e2e/b.mjs']]);

  const one = host(t, { a: GREP, b: { editable: ['e2e/b.mjs'], check: CHECK } }, config);
  assert.equal(joint(one, 'a,b').code, 0);
  assert.deepEqual([units(one, 'a', 'b'), walks(one)], [[['a'], ['b']], ['e2e/b.mjs']]);
  assert.deepEqual([proofOf(one, 'a').real_app, proofOf(one, 'b').real_app.exit], [null, 0]);
});

test('a switched-off test one item moved to a file of an item on the other side is no new switch-off', (t) => {
  const four = (line) => [1, 2, 3, 4].map(line).join('');
  const script = `const test = require('node:test');\n${four((n) => `test('case ${n}', () => {});\n`)}test.skip('the card is sold', () => {});\n`;
  const rust = `${four((n) => `#[test]\nfn case_${n}() {}\n`)}#[test]\n#[ignore]\nfn sells_the_card() {}\n`;
  for (const [from, to, body] of [['old.test.cjs', 'new.test.cjs', script], ['old.rs', 'new.rs', rust]]) {
    const f = hostOf(fixture(t, { a: { editable: [from] }, b: { editable: [to], check: CHECK } }));
    f.write(from, body);
    fs.rmSync(path.join(f.root, to));
    f.write(CONFIG, SESSION);
    f.git('add', '-A');
    f.git('commit', '-qm', 'one test file');
    const dispatch = f.start('--items', 'a,b');
    fs.rmSync(path.join(f.root, from));
    f.write(to, body);
    f.accepted(dispatch, [to, from]);
    const shown = joint(f, 'a,b');
    assert.equal(shown.code, 0, shown.out);
    assert.deepEqual(units(f, 'a'), [['a', 'b']]);
  }
});

test('the settle of a minor correction in a file of an item on the other side gets the proof of both it asks for', (t) => {
  const reviews = '.specs-inferno/intents/alpha/reviews';
  /** The host where `by` committed a change of `file` after the review of b weighed `severity`; with `named` the file was granted for that item before the review. */
  const corrected = (severity, file = 'a.cjs', by = 'b', named = null) => {
    const f = host(t, { a: undefined, b: CHECK }, configOf());
    const commit = (id) => { f.git('add', '-A'); f.git('commit', '-qm', `feat: ${id}\n\nItem: ${id}`); };
    if (named) {
      const granted = f.start('--items', 'a,b');
      assert.equal(f.human('grant', granted, '--path', file, '--item', named, '--tree', f.root).code, 0);
      f.write(file, 'as built\n');
      f.accepted(granted, [file]);
    }
    commit('b');
    assert.equal(joint(f, 'a,b').code, 0);
    assert.equal(f.human('review', '--item', 'b', '--tree', f.root).code, 3);
    f.write(`${reviews}/b.yaml`, `item: b\nverdict: fix\nfiles: [a.cjs, b.cjs${named ? `, ${file}` : ''}]\n` + 'findings:\n  - criterion: AC1 the card is sold\n    file: a.cjs\n    line: 1\n' +
      `    evidence: a.cjs names no card\n    fix: name the card\n    severity: ${severity}\n`);
    f.write(`${reviews}/quality/b.yaml`, 'item: b\nverdict: clean\nfiles: [b.cjs]\n');
    const recorded = f.call('review', '--item', 'b', '--reviewer', 'rev-1', '--quality-reviewer', 'rev-2', '--tree', f.root);
    assert.equal(recorded.code, 2, recorded.out);
    const dispatch = f.start('--items', 'a,b');
    f.write(file, 'the correction\n');
    f.accepted(dispatch, [file]);
    commit(by);
    return f;
  };
  // The file is a's by its spec, or by a grant that names a.
  for (const f of [corrected('minor'), corrected('minor', 'shared.cjs', 'b', 'a')]) {
    assert.equal(f.verify('b').code, 0);
    const owed = f.human('review', '--item', 'b', '--tree', f.root);
    assert.equal(owed.code, 3, owed.out);
    assert.match(owed.out, /^run run\.cjs verify-item --items b,a --detach /m);
    assert.equal(joint(f, 'b,a').code, 0);
    assert.deepEqual(units(f, 'b'), [['b', 'a']]);
    const settled = f.human('review', '--item', 'b', '--tree', f.root);
    assert.equal(settled.code, 0, settled.out);
  }

  // A correction a reviewer reads again settles on no proof, one in the item's own file on its own proof, and what a itself changed is none.
  for (const g of [corrected('major'), corrected('minor', 'b.cjs'), corrected('minor', 'a.cjs', 'a')]) {
    assert.equal(joint(g, 'b,a').code, 0);
    assert.deepEqual(units(g, 'b', 'a'), [['b'], ['a']]);
  }
});

test('each part is cut to its own lines, a refusal of the second is named to the journal, and a defect in it is thrown on', () => {
  const printed = [];
  const parts = (error, options = {}) => {
    const stream = options.json ? process.stderr : process.stdout;
    const write = stream.write;
    stream.write = (text) => printed.push(text);
    const verify = (id) => {
      if (id === 'b' && error) throw error;
      return { exit: 0, payload: { item: id }, out: Array.from({ length: 40 }, (_, n) => `${id} ${n}`) };
    };
    try {
      return inParts('.', [{ id: 'a', intent: 'alpha' }, { id: 'b', intent: 'alpha' }], [['a'], ['b']], options, verify);
    } finally {
      stream.write = write;
    }
  };
  const cut = (id) => [...Array.from({ length: 29 }, (_, n) => `${id} ${n}`), '... 11 more lines'];
  assert.deepEqual(parts(null).out, cut('b'));
  assert.deepEqual(printed.join('').split('\n').slice(0, 30), cut('a'));
  assert.match(printed.join(''), /^checked ahead, exit 0: a, /m);
  assert.deepEqual(parts(null, { json: true }).out.filter((line) => !line.startsWith('checked ahead')), [...cut('a'), ...cut('b')]);
  const { exit, code, message } = parts(new RunError('b is refused', 'DISPATCH_PROOF', 2));
  assert.deepEqual({ exit, code, message }, { exit: 2, code: 'DISPATCH_PROOF', message: 'b is refused' });
  assert.throws(() => parts(new TypeError('a defect')), TypeError);
});

test('a wait tells the part that was checked ahead once its last line is in the log, and not a line another step left there', () => {
  const log = path.join(tempDir('inferno-ahead-'), 'job.log');
  const lines = ['a line of the runner', 'PASS a carries no finalize_check'];
  writeFile(log, `${lines.join('\n')}\n`);
  assert.deepEqual(aheadIn(log), []);
  const last = 'checked ahead, exit 0: a, with no check that goes to a machine';
  writeFile(log, `${[...lines, last, 'a line of the second part'].join('\n')}\n`);
  assert.deepEqual(aheadIn(log), [...lines, last]);
});

test('the fold, the ownership and the tree are read once per part, so a call over more items costs no more for its two parts', (t) => {
  const real = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  /** The git processes of a joint call over `count` items on each side, in two parts or, on a host without a wrapper, in one. */
  const taken = (count, config) => {
    const checks = Object.fromEntries(Array.from({ length: 2 * count }, (_, n) => [`i${n}`, n < count ? undefined : `echo ${n}`]));
    const f = host(t, checks, config, { apart: true });
    f.moveBase('base.cjs', 'the base moved\n');
    f.git('add', '-A');
    f.git('commit', '-qm', 'the items');
    f.git('merge', '-q', '--no-edit', 'main');
    const bin = path.join(path.dirname(f.root), 'bin');
    const log = path.join(bin, 'calls');
    fs.mkdirSync(bin);
    writeFile(path.join(bin, 'git'), `#!/bin/sh\necho "$1" >> '${log}'\nexec '${real}' "$@"\n`);
    fs.chmodSync(path.join(bin, 'git'), 0o755);
    const before = process.env.PATH;
    process.env.PATH = `${bin}${path.delimiter}${before}`;
    try {
      const shown = joint(f, Object.keys(checks).join(','));
      assert.equal(shown.code, 0, shown.out);
      assert.equal(shown.out.match(/^proof /gm).length, config === SESSION ? 2 : 1);
    } finally {
      process.env.PATH = before;
    }
    return fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).length;
  };
  const one = configOf({ run: false });
  const [few, more] = [1, 3].map((count) => taken(count, SESSION) - taken(count, one));
  assert.ok(few > 0, 'the git calls are seen');
  assert.equal(more, few);
});
