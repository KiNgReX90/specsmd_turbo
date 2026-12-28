'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const attribution = require('./run-attribution-fixture.cjs');
const { INTENT_TREE, asPrinted, asPrintedByPath, git, repo, reviewed, run, worktree, write } = require('./review-fixture.cjs');
const busy = require('./run-busy.cjs');
const jobs = require('./run-jobs.cjs');
const { integrate: integrateStep } = require('./run-integrate.cjs');
const { verifyItem } = require('./run-item-proof.cjs');
const { writeFile } = require('./test-write.cjs');

// verify-item and integrate can run past the cap a host puts on one tool call: an item's real-app prove
// walks for hours. `--detach` starts either as its own process, as `gate --detach` starts the gate, and
// `--wait` blocks on it under the cap, then ends as the step itself does in the foreground. A job that
// died ends as no verdict, never as one still running and never as a red.

const shown = (result) => `${result.out}${result.err || ''}`;

/**
 * A check outside the tree that notes its run, prints, holds until `go` lies beside it or its folder is gone, and exits with
 * the code `go` holds. It gives up after two minutes: a step that runs it where a test expects a refusal blocks that test
 * before any assertion or clean-up, and the suite with it.
 */
const HOLD = [
  "const fs = require('fs');",
  "const path = require('path');",
  "const at = (name) => path.join(__dirname, name);",
  "fs.appendFileSync(at('ran'), `${process.argv[2]}\\n`);",
  "console.log(`checking ${process.argv[2]}`);",
  'const end = Date.now() + 120000;',
  "while (!fs.existsSync(at('go')) && fs.existsSync(__filename) && Date.now() < end) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);",
  "process.exit(fs.existsSync(at('go')) ? Number(fs.readFileSync(at('go'), 'utf8')) : 1);",
  '',
].join('\n');

/** The check of `dir`: its command, how it is let go, how often it ran, and a stop of the jobs a test started, by their own pids. */
function holder(t, dir) {
  const pids = [];
  const at = (name) => path.join(dir, name);
  writeFile(at('hold.cjs'), HOLD);
  t.after(() => pids.forEach(stop));
  return {
    command: (name) => `node ${at('hold.cjs')} ${name}`,
    go: (code = 0) => writeFile(at('go'), String(code)),
    ran: () => (fs.existsSync(at('ran')) ? fs.readFileSync(at('ran'), 'utf8').trim().split('\n') : []),
    started: (pid) => { pids.push(pid); return pid; },
  };
}

const alive = (pid) => {
  try {
    process.kill(-pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
};

/** Kill the job this test started with its whole group, when it still runs, and wait until the group is gone. */
function stop(pid) {
  if (!jobs.alive({ pid })) return;
  try {
    process.kill(-pid, 'SIGKILL');
  } catch (error) {
    if (error.code !== 'ESRCH') throw error;
  }
  for (let i = 0; i < 200 && alive(pid); i += 1) jobs.sleepSync(25);
}

/** Item a and item b on an intent branch, each with a check that holds, and their dispatches accepted. */
function items(t) {
  const checks = {};
  const f = attribution.fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
  const hold = holder(t, path.dirname(f.root));
  for (const id of ['a', 'b']) {
    f.write(`.specs-inferno/intents/alpha/work-items/${id}.md`, attribution.spec(id, [`${id}.cjs`], hold.command(id)));
    checks[id] = hold.command(id);
  }
  f.land('.specs-inferno');
  for (const id of ['a', 'b']) {
    const dispatch = f.start('--item', id);
    f.write(`${id}.cjs`, 'module.exports = 2;\n');
    f.accepted(dispatch, [`${id}.cjs`]);
    f.land(`${id}.cjs`);
  }
  const verify = (...args) => f.human('verify-item', ...args, '--tree', f.root);
  return { ...f, hold, checks, verify };
}

const jobOf = (f, hold, ...args) => {
  const started = f.call('verify-item', ...args, '--tree', f.root, '--detach');
  assert.equal(started.code, 0, started.out);
  hold.started(started.data.pid);
  return started.data;
};

/** What a step printed, without its times and the log names of its own run. */
const same = (text) => text.replace(/\d+s /g, 'Ns ').replace(/\d{8}T\d{6}Z/g, '<stamp>');

test('verify-item --detach returns at once, --wait exits 4 while the check runs, and then ends as the step does', (t) => {
  const f = items(t);
  const job = jobOf(f, f.hold, 'a');
  assert.ok(Number.isInteger(job.pid) && job.pid > 1);
  assert.equal(job.step, 'verify-item');
  assert.deepEqual(job.items, ['a']);

  const early = f.verify('a', '--wait', '--minutes', '0.02');
  assert.equal(early.code, 4, early.out);
  assert.match(early.out, new RegExp(`^verify-item of a still running pid ${job.pid}, 0 min so far$`, 'm'));
  assert.match(early.out, /^log \S+\/verify-item-item-a-job\.log$/m);
  assert.match(early.out, new RegExp(`^call node \\S+/run\\.cjs verify-item a --wait --tree ${f.root} again$`, 'm'));

  // The same step of the same item, in either form, is refused while the job runs, and starts nothing.
  for (const form of [['--detach'], []]) {
    const second = f.verify('a', ...form);
    assert.equal(second.code, 2, second.out);
    assert.match(second.out, new RegExp(`^ERROR \\[STEP_RUNNING\\] verify-item of a is already running in this tree \\(pid ${job.pid}, started \\S+\\); ` +
      `wait for it: node \\S+/run\\.cjs verify-item a --wait --tree ${f.root}$`, 'm'));
  }
  // Another item's step runs beside it.
  const other = jobOf(f, f.hold, 'b');
  assert.notEqual(other.pid, job.pid);

  f.hold.go(0);
  const done = f.verify('a', '--wait', '--minutes', '2');
  assert.equal(done.code, 0, done.out);
  assert.match(done.out, new RegExp(`^PASS \\d+s ${f.checks.a.replace(/[.*+?^$()|[\]\\]/g, '\\$&')}$`, 'm'));
  assert.match(done.out, /^proof \S+$/m);
  // The foreground form prints the same lines and gives the same payload, but for the times and the log of its own run.
  assert.equal(same(f.verify('a').out), same(done.out));
  const waited = f.call('verify-item', 'a', '--wait', '--tree', f.root);
  assert.equal(waited.code, 0, waited.out);
  assert.deepEqual(waited.data.items, ['a']);
  assert.ok(fs.existsSync(waited.data.proof), waited.out);
  assert.equal(f.verify('b', '--wait', '--minutes', '2').code, 0);
});

test('a red check comes back through --wait with the exit and the lines of the step', (t) => {
  const f = items(t);
  jobOf(f, f.hold, 'a');
  f.hold.go(1);
  const red = f.verify('a', '--wait', '--minutes', '2');
  assert.equal(red.code, 2, red.out);
  assert.match(red.out, /^FAIL \d+s node \S+hold\.cjs a -> \S+\.log\nchecking a$/m);
  // The job runs with the flags of its start: read from the commit before, item b's file lies outside item a.
  f.hold.go(0);
  const plain = f.verify('a', '--since', 'HEAD~1');
  assert.equal(plain.code, 2, plain.out);
  jobOf(f, f.hold, 'a', '--since', 'HEAD~1');
  const flagged = f.verify('a', '--wait', '--minutes', '2');
  assert.equal(flagged.code, 2, flagged.out);
  assert.equal(same(flagged.out), same(plain.out));
});

test('a batch is one job, whatever order a wait names its items in', (t) => {
  const f = items(t);
  const job = jobOf(f, f.hold, '--items', 'a,b');
  f.hold.go(0);
  const done = f.verify('--items', 'b,a', '--wait', '--minutes', '2');
  assert.equal(done.code, 0, done.out);
  assert.equal(done.out.match(/^PASS /gm).length, 2, done.out);
  const alone = f.verify('a', '--wait');
  assert.equal(alone.code, 2, alone.out);
  assert.match(alone.out, /^ERROR \[NO_STEP_JOB\] no verify-item of a has been started as a job in this tree; start one with run\.cjs verify-item a --detach --tree /m);
  // A job another checkout of this branch left in the shared folder does not answer for this tree.
  writeFile(job.job, `${JSON.stringify({ ...job, tree: path.dirname(f.root) })}\n`);
  assert.match(f.verify('--items', 'a,b', '--wait').out, /^ERROR \[NO_STEP_JOB\] /m);
});

test('a job killed outright reads as no verdict with exit 5, and the call it prints starts it again', (t) => {
  const f = items(t);
  const job = jobOf(f, f.hold, 'a', '--since', 'HEAD');
  assert.equal(f.verify('a', '--wait', '--minutes', '0.02').code, 4);
  for (let i = 0; i < 400 && f.hold.ran().length === 0; i += 1) jobs.sleepSync(25);
  stop(job.pid);
  const died = f.verify('a', '--wait', '--minutes', '1');
  assert.equal(died.code, 5, died.out);
  assert.match(died.out, new RegExp(`^verify-item of a ended without a result, so it reached no verdict: pid ${job.pid} -> \\S+/verify-item-item-a-job\\.log$`, 'm'));
  const [, again] = /^start it again with: run\.cjs (.+)$/m.exec(died.out);
  assert.equal(again, `verify-item a --since HEAD --detach --tree ${f.root}`);
  assert.deepEqual(f.call('verify-item', 'a', '--wait', '--tree', f.root).data, { ok: false, step: 'verify-item', items: ['a'], died: true });
  f.hold.go(0);
  const restarted = f.asPrinted(again);
  assert.equal(restarted.code, 0, restarted.out);
  f.hold.started(restarted.data.pid);
  assert.equal(f.verify('a', '--wait', '--minutes', '2').code, 0);
});

test('verify-item --detach refuses what the step refuses before its check, and starts nothing', (t) => {
  const f = items(t);
  const refusals = [
    [['ghost', '--detach'], 2, /^ERROR \[ITEM_NOT_FOUND\] work item not found in the live ledger: ghost$/m],
    [['a', '--dispatch-id', 'no-such', '--detach'], 2, /^ERROR \[/m],
    [['a', '--detach', '--wait'], 1, /^ERROR \[BAD_ARGS\] verify-item takes --detach or --wait, not both$/m],
    [['a', '--wait', '--minutes', 'soon'], 1, /^ERROR \[BAD_ARGS\] verify-item takes --minutes as a number of minutes, not soon$/m],
    [['--detach'], 1, /^ERROR \[BAD_ARGS\] usage: node run\.cjs verify-item /m],
  ];
  for (const [args, code, said] of refusals) {
    const result = f.verify(...args);
    assert.equal(result.code, code, `${args.join(' ')}\n${result.out}`);
    assert.match(result.out, said);
  }
  assert.deepEqual(f.hold.ran(), []);
  assert.equal(f.verify('a', '--wait').code, 2);
});

test('a record that started between the detach and the job is refused in the job\'s own result', (t) => {
  const f = items(t);
  // The record is played by the job of item b: a live runner process the record's job file names.
  const other = jobOf(f, f.hold, 'b');
  writeFile(path.join(path.dirname(other.job), 'review-item-a-job.json'), `${JSON.stringify({ pid: other.pid, item: 'a', started: other.started, tree: f.root })}\n`);
  const own = f.call('verify-item', 'a', '--tree', f.root, '--job');
  assert.equal(own.code, 0, own.out);
  assert.deepEqual([own.data.refused.code, own.data.refused.exit], ['RECORD_RUNNING', 2]);
  const detached = f.verify('a', '--detach');
  assert.equal(detached.code, 2, detached.out);
  assert.match(detached.out, /^ERROR \[RECORD_RUNNING\] /m);
  f.hold.go(0);
  assert.equal(f.verify('b', '--wait', '--minutes', '2').code, 0);
});

/** Item a-one built on its intent branch, whose integrate check holds. */
function landing(t) {
  const fixture = repo({ config: 'verification:\n  integrate:\n    - "@HOLD@"\ndelivery:\n  base_branch: main\n' });
  const hold = holder(t, path.dirname(fixture.root));
  write(fixture.root, '.specs-inferno/config.yaml', `verification:\n  integrate:\n    - "${hold.command('integrate')}"\ndelivery:\n  base_branch: main\n`);
  git(fixture.root, ['commit', '-qam', 'config']);
  const tree = worktree(fixture, INTENT_TREE);
  write(tree, 'src/a.ts', 'export const a = 4;\n');
  git(tree, ['commit', '-qam', 'a-one landed']);
  const integrate = (...args) => run(fixture, ['integrate', ...args, '--tree', tree]);
  const detach = (...args) => {
    const started = integrate(...args, '--detach', '--json');
    assert.equal(started.code, 0, shown(started));
    return hold.started(JSON.parse(started.out).pid);
  };
  return { fixture, hold, tree, integrate, detach };
}

const ledger = (tree) => fs.readFileSync(path.join(tree, '.specs-inferno/state.yaml'), 'utf8');

test('integrate --detach tells an owed review at once, then lands the item as a job its --wait ends with', (t) => {
  const { fixture, hold, tree, integrate, detach } = landing(t);
  const owed = integrate('--item', 'a-one', '--detach');
  assert.equal(owed.code, 3, shown(owed));
  assert.match(owed.err, /^ERROR \[ITEM_REVIEW_OWED\] /);
  const none = integrate('--item', 'a-one', '--wait');
  assert.equal(none.code, 2, shown(none));
  assert.match(none.err, /^ERROR \[NO_STEP_JOB\] no integrate of a-one has been started as a job in this tree; start one with run\.cjs integrate --item a-one --detach --tree /);
  assert.deepEqual(hold.ran(), []);

  reviewed(run, fixture, tree, ['a-one']);
  const pid = detach('--item', 'a-one');
  for (let i = 0; i < 400 && hold.ran().length === 0; i += 1) jobs.sleepSync(25);
  // The job marks the tree as the call in the foreground does, so nothing plants a mutant under its check.
  const planted = run(fixture, ['mutate', '--tree', tree, '--file', 'src/a.ts', '--line', '1', '--replace', 'x', '--test', 'true']);
  assert.match(planted.err, new RegExp(`^ERROR \\[TREE_BUSY\\] an integrate of a-one \\(pid ${pid}, `, 'm'), shown(planted));
  const early = integrate('--item', 'a-one', '--wait', '--minutes', '0.02');
  assert.equal(early.code, 4, shown(early));
  assert.match(early.out, new RegExp(`^integrate of a-one still running pid ${pid}, `, 'm'));
  // One integrate at a time folds and commits in a tree, whatever it names and in either form.
  for (const args of [['--item', 'a-one', '--detach'], ['--detach'], ['--item', 'a-one'], []]) {
    const second = integrate(...args);
    assert.equal(second.code, 2, `${args.join(' ')}\n${shown(second)}`);
    assert.match(second.err, new RegExp(`^ERROR \\[STEP_RUNNING\\] integrate of a-one is already running in this tree \\(pid ${pid}, started \\S+\\); ` +
      `wait for it: node \\S+/run\\.cjs integrate --item a-one --wait --tree ${tree}$`, 'm'));
  }
  assert.doesNotMatch(ledger(tree), /integrated_sha/);

  hold.go(0);
  const landed = integrate('--item', 'a-one', '--wait', '--minutes', '2');
  assert.equal(landed.code, 0, shown(landed));
  assert.match(landed.out, /^PASS \d+s node \S+hold\.cjs integrate$/m);
  assert.match(landed.out, /^completed a-one at [0-9a-f]+$/m);
  assert.match(ledger(tree), /integrated_sha: [0-9a-f]+/);
  assert.deepEqual(hold.ran(), ['integrate']);
});

test('an integrate without an item is the tree\'s own job, and killed it reads as no verdict', (t) => {
  const { fixture, hold, integrate, detach } = landing(t);
  const pid = detach('--since', 'HEAD~1');
  for (let i = 0; i < 400 && hold.ran().length === 0; i += 1) jobs.sleepSync(25);
  stop(pid);
  const died = integrate('--wait');
  assert.equal(died.code, 5, shown(died));
  assert.match(died.out, new RegExp(`^integrate of this tree ended without a result, so it reached no verdict: pid ${pid} -> \\S+/integrate-job\\.log$`, 'm'));
  hold.go(1);
  const started = asPrintedAgain(fixture, died.out);
  assert.equal(started.code, 0, shown(started));
  hold.started(Number(/^integrate of this tree started pid (\d+)$/m.exec(started.out)[1]));
  const waited = asPrintedByPath(fixture, started.out);
  assert.equal(waited.code, 2, shown(waited));
  assert.match(waited.out, /^1 of 1 integrate command\(s\) failed; /m);
});

test('the call that starts a died job again names the base that job read, and not a second one', (t) => {
  const { fixture, hold, integrate, detach } = landing(t);
  const pinned = git(fixture.root, ['rev-parse', 'main']);
  const pid = detach('--since', 'HEAD~1', '--base', pinned);
  for (let i = 0; i < 400 && hold.ran().length === 0; i += 1) jobs.sleepSync(25);
  stop(pid);
  const died = integrate('--wait', '--base', 'main~0');
  assert.equal(died.code, 5, shown(died));
  assert.deepEqual(/^start it again with: .*$/m.exec(died.out)[0].match(/--base \S+/g), [`--base ${pinned}`]);
});

/** The start call a died job's wait prints, run as printed. */
const asPrintedAgain = (fixture, text) => asPrinted(fixture, /^start it again with: (.*)$/m.exec(text)[1], 'integrate')[0];

test('integrate --detach refuses uncommitted files the landing owns and a --since that names nothing, before anything starts', (t) => {
  const { fixture, hold, tree, integrate } = landing(t);
  reviewed(run, fixture, tree, ['a-one']);
  const typo = integrate('--since', 'no-such-ref', '--detach');
  assert.equal(typo.code, 2, shown(typo));
  assert.match(typo.err, /^ERROR \[BAD_REF\] --since no-such-ref names no commit/);
  write(tree, 'src/z.ts', 'export const z = 1;\n');
  const sibling = integrate('--detach');
  assert.equal(sibling.code, 2, shown(sibling));
  assert.match(sibling.err, /^ERROR \[DIRTY\] refusing to integrate over uncommitted files a check this landing runs reads: src\/z\.ts\./);
  fs.rmSync(path.join(tree, 'src/z.ts'));
  write(tree, 'src/a.ts', 'export const a = 5;\n');
  const dirty = integrate('--item', 'a-one', '--detach');
  assert.equal(dirty.code, 2, shown(dirty));
  assert.match(dirty.err, /refusing to integrate over uncommitted files this landing owns or commits/);
  assert.deepEqual(hold.ran(), []);
});

test('a refusal inside the job comes back through the wait as the call itself prints it', (t) => {
  const { fixture, hold, integrate, detach } = landing(t);
  // Nothing was red on this code, which the job asks past the detach's own refusals.
  detach('--cause', 'the port was taken', '--by', 'lead');
  const waited = integrate('--wait', '--minutes', '2');
  assert.equal(waited.code, 2, shown(waited));
  assert.equal(waited.out, '');
  assert.match(waited.err, /^ERROR \[NO_RERUN\] no integrate command was red on this code of /);
  assert.deepEqual(hold.ran(), []);
  // The job's process exits 0 with the refusal in its result, and the journal keeps the exit the step stands for.
  const journal = path.join(fixture.cache, 'specsmd-inferno', 'app', 'journal');
  const entries = fs.readdirSync(journal).flatMap((name) => fs.readFileSync(path.join(journal, name), 'utf8').trim().split('\n').map((line) => JSON.parse(line)));
  const [call, end] = ['call', 'ended'].map((event) => entries.find((entry) => entry.event === event && entry.job === 'integrate'));
  assert.deepEqual([call.exit, call.code, end.exit], [2, 'NO_RERUN', 2]);
});

test('integrate --detach folds the base before it returns, and its job folds nothing more', (t) => {
  const { fixture, hold, tree, integrate } = landing(t);
  hold.go(0);
  const [before, earlier] = ['HEAD', 'HEAD~1'].map((ref) => git(tree, ['rev-parse', ref]));
  const moved = (rel) => {
    write(fixture.root, rel, 'the base moved\n');
    git(fixture.root, ['add', '-A']);
    git(fixture.root, ['commit', '-qm', `the base moved ${rel}`]);
  };
  moved('docs/one.md');
  const started = integrate('--since', 'HEAD~1', '--detach', '--json');
  assert.equal(started.code, 0, shown(started));
  const job = JSON.parse(started.out);
  hold.started(job.pid);
  const folded = git(tree, ['rev-parse', 'HEAD']);
  assert.deepEqual([job.folded, job.head], [true, folded]);
  assert.equal(git(tree, ['rev-parse', `${folded}^1`]), before);
  assert.ok(fs.existsSync(path.join(tree, 'docs/one.md')));
  assert.deepEqual(job.own, [['--since', earlier]], 'HEAD~1 is the commit it named before the fold');
  const waited = integrate('--wait', '--minutes', '2');
  assert.equal(waited.code, 0, shown(waited));
  assert.match(waited.out, new RegExp(`^folded main into inferno-intent/${INTENT_TREE}$`, 'm'), 'the wait says what the call in the foreground says');

  // The base moves on between the detach and its job: the job reads the tree the detach left.
  moved('docs/two.md');
  const own = integrate('--job', '--from', folded);
  assert.equal(own.code, 0, shown(own));
  assert.deepEqual([JSON.parse(own.out).exit, JSON.parse(own.out).payload.folded], [0, false]);
  assert.equal(git(tree, ['rev-parse', 'HEAD']), folded);
  assert.match(integrate('--from', folded).out, /^folded main into /m, 'the flag is the job\'s alone');
  assert.ok(fs.existsSync(path.join(tree, 'docs/two.md')));
  moved('docs/three.md');
  assert.match(integrate('--detach').out, new RegExp(`^folded main into inferno-intent/${INTENT_TREE}\nintegrate of this tree started pid \\d+$`, 'm'));
  assert.ok(fs.existsSync(path.join(tree, 'docs/three.md')));
  assert.equal(integrate('--wait', '--minutes', '2').code, 0);
});

test('a fold that conflicts is told at the detach, which starts nothing', (t) => {
  const { fixture, hold, tree, integrate } = landing(t);
  write(fixture.root, 'src/a.ts', 'export const a = 9;\n');
  git(fixture.root, ['commit', '-qam', 'the base moved']);
  const refused = integrate('--detach');
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, new RegExp(`^ERROR \\[FOLD_CONFLICT\\] conflict folding main into inferno-intent/${INTENT_TREE}: src/a\\.ts\\. `));
  assert.notEqual(git(tree, ['status', '--porcelain']), '');
  assert.match(integrate('--wait').err, /^ERROR \[NO_STEP_JOB\] /);
  assert.deepEqual(hold.ran(), []);
});

/** Run `work` with the cache of `cache` and with every mark run-busy.cjs is asked for noted: the steps that marked the tree. */
function markedBy(cache, work) {
  const [home, begin] = [process.env.XDG_CACHE_HOME, busy.begin];
  const steps = [];
  process.env.XDG_CACHE_HOME = cache;
  busy.begin = (tree, step, ...rest) => {
    steps.push(step);
    return begin(tree, step, ...rest);
  };
  try {
    work();
  } finally {
    busy.begin = begin;
    if (home === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = home;
  }
  return steps;
}

test('what a detach reads for its refusals marks no tree and runs no check, and only an integrate folds', (t) => {
  const { fixture, hold, tree } = landing(t);
  // Let go up front: the steps run in this process, so a check one of them ran would hold the test itself.
  hold.go();
  reviewed(run, fixture, tree, ['a-one']);
  write(fixture.root, 'src/b.ts', 'export const b = 9;\n');
  git(fixture.root, ['commit', '-qam', 'the base moved']);
  const before = git(tree, ['rev-parse', 'HEAD']);
  assert.deepEqual(markedBy(fixture.cache, () => {
    assert.deepEqual(integrateStep({ tree, cwd: tree, item: 'a-one', [jobs.PREFLIGHT]: true }),
      { exit: 0, payload: { folded: true }, out: [`folded main into inferno-intent/${INTENT_TREE}`], carried: { from: before } });
  }), []);
  assert.equal(git(tree, ['rev-parse', 'HEAD^1']), before);
  assert.deepEqual(hold.ran(), []);

  const f = items(t);
  f.hold.go();
  assert.deepEqual(markedBy(f.cache, () => {
    assert.deepEqual(verifyItem('a', { tree: f.root, cwd: f.root, [jobs.PREFLIGHT]: true }), { exit: 0, payload: null, out: [] });
  }), []);
  assert.deepEqual(f.hold.ran(), []);
});

test('the usage names both forms of each step, the exit 4 of a running one and the exit 5 of one that died', () => {
  const help = run(repo(), ['--help']).out.split('\n');
  for (const line of [
    '  node run.cjs verify-item <item-id> | --items <a,b> --detach [--tree <dir>] start that check and its real-app prove as its own process: 2 while it already runs',
    '  node run.cjs verify-item <item-id> | --items <a,b> --wait [--minutes <n>] [--tree <dir>] block on it: its exit code and output, 4 still running (default 9 min), 5 it died, start it again',
    '  node run.cjs integrate [--item <id> | --items <a,b>] [--since <ref>] --detach [--tree <dir>] fold the base in, then start the checks of that landing as their own process, one at a time in a tree: 2 a fold conflict or one already running, 3 a review owed',
    '  node run.cjs integrate [--item <id> | --items <a,b>] --wait [--minutes <n>] [--tree <dir>] block on it: its exit code and output, 4 still running (default 9 min), 5 it died, start it again',
    '                    verify-item --wait and integrate --wait: the same for the step',
    '                    verify-item and integrate: the same for the step --detach starts',
  ]) assert.ok(help.includes(line), line);
});
