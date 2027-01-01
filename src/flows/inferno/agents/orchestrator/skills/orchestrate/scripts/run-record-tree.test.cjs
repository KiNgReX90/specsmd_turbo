'use strict';

// A record planted its mutants in the tree the next builder edits. One uncommitted file of that builder and
// none ran, so every proposal went to the intent review; and while a record stood in the host's line, no
// verify-item could run. The mutants are planted in the tree the commit is proven in now, beside both.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { spawn } = require('node:child_process');

const { INTENT_TREE, READY, git, run, worktree, write } = require('./review-fixture.cjs');
const { CAUGHT_ONE, CONFIG, REVIEW, STRONG_TWO, SURVIVES_TWO, itemReview, itemSpec, mutantRepo, proposal, read, record, runs, withMutants } = require('./run-review-mutants-fixture.cjs');
const { mutantsDue } = require('./run-review-due.cjs');
const { REMOTE, sessionBlock } = require('./run-mutate-session-fixture.cjs');
const { writeFile } = require('./test-write.cjs');
const { stateDir } = require('./run-state-dir.cjs');
const jobs = require('./run-jobs.cjs');
const busy = require('./run-busy.cjs');

const RUN = path.join(__dirname, 'run.cjs');
const STATE = '.specs-inferno/state.yaml';
const REVIEW_TWO = '.specs-inferno/intents/alpha/reviews/a-two.yaml';
const shown = (result) => result.out + result.err;
const quoted = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The host's config, which says a fresh worktree is ready, so its mutants run in one beside. */
const BESIDE = `${CONFIG}${READY}`;

/** An intent's own worktree of the mutants' host; `beside` names a file next to it, `at` calls the runner on it. */
function host(options = {}) {
  const fixture = mutantRepo({ config: BESIDE, ...options });
  const tree = worktree(fixture, INTENT_TREE);
  return {
    fixture, tree, proof: `${fs.realpathSync(tree)}.proof`,
    beside: (name) => path.join(path.dirname(fixture.root), name),
    at: (...args) => run(fixture, [...args, '--tree', tree]),
    commit: (rel, body) => {
      write(tree, rel, body);
      git(tree, ['add', '--', rel]);
      git(tree, ['commit', '-qm', `change ${rel}`, '--', rel]);
    },
  };
}

test('an item\'s mutants run on its commit in the tree beside, over a next builder\'s uncommitted file, and nothing moves to the intent review', () => {
  const h = host();
  write(h.tree, 'src/b.ts', 'export const b = 0; // half made\n');
  write(h.tree, REVIEW, withMutants(CAUGHT_ONE.replace('node checks', 'pwd >> ../where && node checks'), SURVIVES_TWO));
  const first = record(h.fixture, [], h.tree);
  assert.equal(first.code, 2, shown(first));
  assert.match(first.out, new RegExp(`^made ${quoted(h.proof)}: `, 'm'));
  assert.match(first.out, /^mutants: 2 ran, 1 caught, 1 survived, 0 without a verdict$/m);
  assert.deepEqual([...new Set(fs.readFileSync(h.beside('where'), 'utf8').trim().split('\n'))], [h.proof]);
  assert.equal(git(h.tree, ['status', '--porcelain']), 'M src/b.ts');
  assert.equal(git(h.proof, ['status', '--porcelain']), '');
  assert.match(read(h.tree, REVIEW), /caught: yes\n(?:.*\n)*.*caught: no\n/);
  assert.match(git(h.tree, ['show', '--name-only', '--format=%s', 'HEAD']), /^specsmd\(alpha\): review a-one fix\n\n\.specs-inferno\/intents\/alpha\/reviews\/a-one\.yaml\n\.specs-inferno\/state\.yaml$/);
});

test('an uncommitted edit of a file the review lists and another item owns stops no record and no review call, and the item\'s own does', () => {
  const h = host();
  const listing = withMutants(CAUGHT_ONE, STRONG_TWO).replace('files: [src/a.ts,', 'files: [src/a.ts, src/b.ts,');
  write(h.tree, REVIEW, listing);
  write(h.tree, 'src/b.ts', 'export const b = 0; // half made\n');
  write(h.tree, 'src/a.ts', 'export const a = 1;\nexport const a2 = 2; // half made\n');
  const own = record(h.fixture, [], h.tree);
  assert.equal(own.code, 2, shown(own));
  assert.match(own.err, /DIRTY\] refusing to review a-one over uncommitted work in src\/a\.ts:/);
  git(h.tree, ['checkout', '-q', '--', 'src/a.ts']);
  const first = record(h.fixture, [], h.tree);
  assert.equal(first.code, 0, shown(first));
  assert.match(first.out, /^mutants: 2 ran, 2 caught/m);
  const again = h.at('review', '--item', 'a-one');
  assert.equal(again.code, 0, shown(again));
  assert.match(again.out, /^review a-one clean for the current files/m);
});

const installing = `${CONFIG}worktree:\n  bootstrap:\n    - echo install >> ../runs.log\n`;

test('a carried catch that rests on a check is read again on the commit too, with nothing else to run there', () => {
  const h = host();
  const check = CAUGHT_ONE.replace(/test: .*\n/, 'test: "grep -q \'a = 1\' src/a.ts && pwd >> ../where"\n    check: true\n');
  write(h.tree, REVIEW, withMutants(check, SURVIVES_TWO));
  assert.equal(record(h.fixture, [], h.tree).code, 2);
  h.commit('checks/two.expect', 'src/a.ts a2 = 2\n');
  fs.rmSync(h.beside('where'));
  write(h.tree, 'src/b.ts', 'export const b = 0; // half made\n');
  assert.equal(h.at('review', '--item', 'a-one').code, 3);
  const range = `${git(h.tree, ['rev-parse', '--short', 'HEAD~2'])}..${git(h.tree, ['rev-parse', '--short', 'HEAD'])}`;
  write(h.tree, REVIEW, `${itemReview('')}read: ${range}\n`);
  write(h.tree, REVIEW.replace('a-one', 'quality/a-one'), `${itemReview('')}read: ${range}\n`);
  const second = record(h.fixture, ['--quality-reviewer', 'rev-q'], h.tree);
  assert.equal(second.code, 0, shown(second));
  assert.match(second.out, /^mutants: 1 ran, 1 caught, 0 survived/m);
  assert.equal(fs.readFileSync(h.beside('where'), 'utf8').trim(), h.proof);

  // Every mutant is caught by now, so the check alone has the tree beside installed and stood at the commit.
  fs.rmSync(h.beside('where'));
  h.commit('.specs-inferno/config.yaml', installing);
  h.commit('checks/two.expect', 'src/a.ts a2 = 2\n\n');
  assert.equal(h.at('review', '--item', 'a-one').code, 3);
  runs(h.fixture); // each reviewer's own copy was installed by then
  write(h.tree, REVIEW, itemReview(''));
  write(h.tree, REVIEW.replace('a-one', 'quality/a-one'), itemReview(''));
  const third = record(h.fixture, ['--quality-reviewer', 'rev-q2'], h.tree);
  assert.equal(third.code, 0, shown(third));
  assert.equal(fs.readFileSync(h.beside('where'), 'utf8').trim(), h.proof);
  assert.deepEqual(runs(h.fixture), ['install']);
});

test('a caught mutant whose test changed since runs again on the commit too, and the call knows it before the record starts', () => {
  const h = host();
  write(h.tree, REVIEW, withMutants(CAUGHT_ONE.replace('node checks', 'pwd >> ../where && node checks'), STRONG_TWO));
  assert.equal(record(h.fixture, [], h.tree).code, 0);
  h.commit('checks/one.expect', 'src/a.ts const a = 1\n');
  fs.rmSync(h.beside('where'));
  write(h.tree, 'src/b.ts', 'export const b = 0; // half made\n');
  assert.equal(h.at('review', '--item', 'a-one').code, 3);
  write(h.tree, REVIEW, itemReview(''));
  write(h.tree, REVIEW.replace('a-one', 'quality/a-one'), itemReview(''));
  assert.equal(mutantsDue(h.tree, { item: 'a-one' }), true);
  const again = record(h.fixture, ['--quality-reviewer', 'rev-q'], h.tree);
  assert.equal(again.code, 0, shown(again));
  assert.match(again.out, /^MUTANT 1 .* in checks\/one\.expect: it runs again at this record$/m);
  assert.match(again.out, /^mutants: 1 ran, 1 caught, 0 survived/m);
  assert.deepEqual([...new Set(fs.readFileSync(h.beside('where'), 'utf8').trim().split('\n'))], [h.proof]);
});

test('the bootstrap runs there before the first mutant, and a record with nothing to run makes no tree and asks for none', () => {
  const h = host({ config: installing });
  write(h.tree, REVIEW, withMutants(CAUGHT_ONE, STRONG_TWO));
  const first = record(h.fixture, [], h.tree);
  assert.equal(first.code, 0, shown(first));
  assert.match(first.err, new RegExp(`^worktree\\.bootstrap runs in ${quoted(h.proof)} since \\S+: echo install`, 'm'));
  assert.equal(runs(h.fixture)[0], 'install');

  const other = host({ config: installing });
  write(other.tree, REVIEW, itemReview(''));
  assert.equal(record(other.fixture, [], other.tree).code, 0);
  assert.ok(!fs.existsSync(other.proof));
});

test('a mutant whose test, or a wrapper whose command, spells the intent tree\'s path is refused before anything is planted', () => {
  for (const [config, entry] of [
    [BESIDE, (tree) => CAUGHT_ONE.replace('test: node', `test: cd ${tree} && node`)],
    [`${BESIDE}mutate:\n  sealed:\n    - paths: [docs/b.md]\n      reseal: touch HERE/docs/b.md\n`, () => CAUGHT_ONE],
  ]) {
    const h = host({ config });
    if (config.includes('HERE')) h.commit('.specs-inferno/config.yaml', config.replace('HERE', h.tree));
    write(h.tree, REVIEW, withMutants(entry(h.tree)));
    const refused = record(h.fixture, [], h.tree);
    assert.equal(refused.code, 2, shown(refused));
    assert.match(refused.err, new RegExp(`TREE_PATH\\] this step runs in ${quoted(h.proof)}, and ".*" names ${quoted(h.tree)} by its path`));
    assert.deepEqual(runs(h.fixture), []);
    assert.doesNotMatch(read(h.tree, STATE), /review: /);
  }
});

const HOST = `${BESIDE}mutate:\n${sessionBlock()}`;
const through = (entry) => entry.replace('test: node checks', 'test: node remote.cjs direct node checks');
const TWO = 'item: a-two\nverdict: clean\nfiles: [src/b.ts, checks/b.expect]\nmutants:\n' +
  through(proposal(1, { file: 'src/b.ts', find: 'b = 2', replace: 'b = 9', expect: 'checks/b.expect', says: 'b reads two' }));

async function until(done, what) {
  for (let i = 0; i < 1200; i += 1) {
    if (done()) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail(what);
}

function signal(pid, name) {
  try {
    process.kill(-pid, name);
  } catch (error) {
    assert.equal(error.code, 'ESRCH');
  }
}

/** The host with a session whose first open waits, and a pending review of each of its two items, the first one's record started. */
async function queue(t) {
  process.env.FAKE_ACT = 'open@1=hold';
  process.env.FAKE_WATCH = 'src/a.ts,src/b.ts,docs/c.md';
  const h = host({ config: HOST, files: { 'remote.cjs': REMOTE, 'checks/b.expect': 'src/b.ts b = 2\n' } });
  const pids = [];
  t.after(() => {
    writeFile(h.beside('release'), '');
    pids.forEach((pid) => signal(pid, 'SIGKILL'));
  });
  h.commit('.specs-inferno/intents/alpha/work-items/a-two.md', itemSpec('a-two', ['b reads two'], ['src/b.ts', 'checks/b.expect']));
  write(h.tree, REVIEW, withMutants(through(CAUGHT_ONE), through(STRONG_TWO)));
  write(h.tree, REVIEW_TWO, TWO);
  const calls = (mode) => (fs.existsSync(h.beside('calls.log')) ? fs.readFileSync(h.beside('calls.log'), 'utf8') : '')
    .split('\n').filter(Boolean).map((line) => JSON.parse(line)).filter((call) => call.call === mode && !call.asIs);
  const start = (item) => {
    const started = h.at('review', '--item', item, '--reviewer', `rev-${item}`, ...(item === 'a-two' ? ['--quality-reviewer', 'rev-q'] : []), '--detach');
    assert.equal(started.code, 0, shown(started));
    pids.push(Number(/^record of item \S+ started pid (\d+)$/m.exec(started.out)[1]));
    return started;
  };
  write(h.tree, '.specs-inferno/intents/alpha/reviews/quality/a-two.yaml', 'item: a-two\nverdict: clean\nfiles: [src/b.ts]\n');
  const first = start('a-one');
  await until(() => calls('open').length === 1, 'the first record never asked for its session');
  return { ...h, pids, first, calls, start, go: () => writeFile(h.beside('release'), ''), wait: (item) => h.at('review', '--item', item, '--wait', '--minutes', '2') };
}

test('while a record\'s job runs beside, a verify-item goes on here, and an integrate, a gate and a foreground record wait for that job', async (t) => {
  const h = await queue(t);
  assert.match(h.first.out, new RegExp(`^made ${quoted(h.proof)}: `));
  for (const args of [['verify-item', 'a-two', '--since', 'HEAD'], ['verify-item', 'a-one', '--since', 'HEAD']]) {
    const beside = h.at(...args);
    assert.doesNotMatch(shown(beside), /RECORD_RUNNING|TREE_BUSY/, args.join(' '));
    assert.match(beside.out, /^proof /m, shown(beside));
  }
  assert.equal(h.at('verify-item', 'a-two', '--since', 'HEAD', '--detach').code, 0);
  const job = h.at('verify-item', 'a-two', '--wait', '--minutes', '2');
  assert.match(job.out, /^proof /m, shown(job));
  const waits = new RegExp(`^ERROR \\[RECORD_RUNNING\\] a record of item a-one is running in this tree \\(pid ${h.pids[0]}, started \\S+\\); ` +
    `wait for it: node \\S+/run\\.cjs review --item a-one --wait --tree ${quoted(h.tree)}$`, 'm');
  for (const args of [
    ['integrate', '--item', 'a-one'], ['integrate'], ['integrate', '--detach'], ['gate'], ['gate', '--detach'], ['review', '--reviewer', 'rev-i'],
    ['review', '--item', 'a-two', '--reviewer', 'rev-2', '--quality-reviewer', 'rev-q'],
  ]) {
    const refused = h.at(...args);
    assert.equal(refused.code, 2, `${args.join(' ')}\n${shown(refused)}`);
    assert.match(refused.err, waits, args.join(' '));
  }
  h.go();
  const done = h.wait('a-one');
  assert.equal(done.code, 0, shown(done));
  assert.match(done.out, /^mutants: 2 ran, 2 caught/m);
});

test('a record that waited its turn runs in the session before it, also past a commit of a third item here, on the commit that session copied', async (t) => {
  const h = await queue(t);
  const copied = git(h.tree, ['rev-parse', 'HEAD']);
  const second = h.start('a-two');
  assert.match(second.out, /^it runs after the record of item a-one, in the same host session when no commit changes what it reads meanwhile$/m);
  h.commit('docs/c.md', 'a third item\'s file\n');
  h.go();
  assert.equal(h.wait('a-one').code, 0);
  const done = h.wait('a-two');
  assert.equal(done.code, 0, shown(done));
  assert.match(done.out, /^mutants: 1 ran, 1 caught, 0 survived/m);
  assert.deepEqual([h.calls('open').length, h.calls('close').length], [1, 1]);
  assert.equal(h.calls('run').at(-1).held['docs/c.md'], null);
  assert.equal(git(h.proof, ['rev-parse', 'HEAD']), copied);
  assert.match(read(h.tree, STATE), /id: a-two\n(?:.*\n)*?\s*review: clean\n/);
  assert.equal(git(h.tree, ['status', '--porcelain']), '');
});

test('a commit that changes a file the waiting record reads ends the session, and its mutants run on that commit', async (t) => {
  const h = await queue(t);
  h.start('a-two');
  h.commit('src/b.ts', 'export const b = 2; // corrected\n');
  h.go();
  assert.equal(h.wait('a-one').code, 0);
  const done = h.wait('a-two');
  assert.match(done.out, /^mutants: 1 ran, 1 caught, 0 survived/m, shown(done));
  assert.deepEqual([h.calls('open').length, h.calls('close').length], [2, 2]);
  assert.equal(h.calls('run').at(-1).held['src/b.ts'], 'export const b = 9; // corrected\n');
});

test('the file of the breaker is one the waiting record reads too, and a commit of it is what its mutants run on', async (t) => {
  const h = await queue(t);
  h.start('a-two');
  h.commit('.specs-inferno/intents/alpha/reviews/breaker/a-two.yaml', 'item: a-two\n');
  h.go();
  assert.equal(h.wait('a-one').code, 0);
  const done = h.wait('a-two');
  assert.match(done.out, /^mutants: 1 ran, 1 caught, 0 survived/m, shown(done));
  assert.equal(git(h.proof, ['cat-file', '-t', 'HEAD:.specs-inferno/intents/alpha/reviews/breaker/a-two.yaml']), 'blob');
});

test('a record killed there leaves its mutant and its session to its own wait, which puts both back', async (t) => {
  const h = await queue(t);
  h.go();
  process.env.FAKE_ACT = '';
  signal(h.pids[0], 'SIGKILL');
  await until(() => !jobs.alive({ pid: h.pids[0] }), 'the record never ended');
  const died = h.wait('a-one');
  assert.equal(died.code, 2, shown(died));
  assert.match(died.out, /^closed the host session an interrupted mutate left open$/m);
  assert.match(died.out, /^start it again with: /m);
  assert.equal(git(h.proof, ['status', '--porcelain']), '');
});

test('a record called in the foreground is seen there too: an integrate waits until its process has ended', async (t) => {
  const h = host();
  write(h.tree, REVIEW, withMutants(CAUGHT_ONE.replace('test: node', 'test: touch ../held; until [ -f ../go ] || [ ! -d ../app ] || [ $((n+=1)) -gt 600 ]; do sleep 0.05; done; node'), STRONG_TWO));
  const child = spawn(process.execPath, [RUN, 'review', '--item', 'a-one', '--tree', h.tree, '--reviewer', 'rev-1'], {
    cwd: h.tree, stdio: 'ignore', env: { ...process.env, CLAUDE_BUILD_WRAPPED: '1', XDG_CACHE_HOME: h.fixture.cache },
  });
  const done = new Promise((resolve) => child.on('close', resolve));
  t.after(() => writeFile(h.beside('go'), ''));
  await until(() => fs.existsSync(h.beside('held')), 'the mutant never ran');
  const refused = h.at('integrate');
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, new RegExp(`RECORD_RUNNING\\] a record of item a-one is running in this tree \\(pid ${child.pid}, started \\S+\\); wait until that process has ended$`, 'm'));
  writeFile(h.beside('go'), '');
  assert.equal(await done, 0);
  assert.equal(h.at('integrate').code, 0);
});

test('a mutant a killed record left there is put back by the next step that stands the tree, before it runs a check', async (t) => {
  const h = host();
  write(h.tree, REVIEW, withMutants(CAUGHT_ONE.replace('test: node', 'test: grep -q "a = 1" src/a.ts || touch ../held; until [ ! -f ../held ] || [ -f ../go ] || [ ! -d ../app ] || [ $((n+=1)) -gt 600 ]; do sleep 0.05; done; node'), STRONG_TWO));
  const child = spawn(process.execPath, [RUN, 'review', '--item', 'a-one', '--tree', h.tree, '--reviewer', 'rev-1'], {
    cwd: h.tree, stdio: 'ignore', detached: true, env: { ...process.env, CLAUDE_BUILD_WRAPPED: '1', XDG_CACHE_HOME: h.fixture.cache },
  });
  const done = new Promise((resolve) => child.on('close', resolve));
  t.after(() => writeFile(h.beside('go'), ''));
  await until(() => fs.existsSync(h.beside('held')), 'the mutant never ran');
  signal(child.pid, 'SIGKILL');
  await done;
  assert.equal(git(h.proof, ['status', '--porcelain']), 'M src/a.ts');
  const next = h.at('integrate');
  assert.equal(next.code, 0, shown(next));
  assert.match(next.out, /^restored src\/a\.ts/m);
  assert.equal(git(h.proof, ['status', '--porcelain']), '');
});

test('a record with a mutant to run waits for an integrate that works there, at the call, and one with nothing to run goes on beside it', async (t) => {
  const h = host({ config: BESIDE.replace('- echo integrate ran', '- "touch ../held; until [ -f ../go ] || [ ! -d ../app ] || [ $((n+=1)) -gt 600 ]; do sleep 0.05; done"') });
  t.after(() => writeFile(h.beside('go'), ''));
  const started = h.at('integrate', '--detach');
  assert.equal(started.code, 0, shown(started));
  await until(() => fs.existsSync(h.beside('held')), 'the integrate never ran');
  write(h.tree, REVIEW, withMutants(CAUGHT_ONE, STRONG_TWO));
  for (const args of [['--detach'], []]) {
    const refused = h.at('review', '--item', 'a-one', '--reviewer', 'rev-1', ...args);
    assert.equal(refused.code, 2, shown(refused));
    assert.match(refused.err, new RegExp(`TREE_BUSY\\] an integrate \\(pid \\d+, started \\S+\\) .*wait for it with node \\S+/run\\.cjs integrate --wait --tree ${quoted(h.tree)}, then run this again$`, 'm'));
  }
  write(h.tree, REVIEW, itemReview(''));
  const free = record(h.fixture, [], h.tree);
  assert.equal(free.code, 0, shown(free));
  writeFile(h.beside('go'), '');
  assert.equal(h.at('integrate', '--wait', '--minutes', '2').code, 0);
});

test('a record is started beside a verify-item that runs here, and beside no gate that does', async (t) => {
  const h = host();
  const hold = 'touch ../held; until [ -f ../go ] || [ ! -d ../app ] || [ $((n+=1)) -gt 600 ]; do sleep 0.05; done';
  h.commit('.specs-inferno/intents/alpha/work-items/a-two.md', itemSpec('a-two', ['b reads two'], ['src/b.ts']).replace('ownership:', `finalize_check: ${JSON.stringify(hold)}\nownership:`));
  write(h.tree, REVIEW, withMutants(CAUGHT_ONE, STRONG_TWO));
  const start = () => h.at('review', '--item', 'a-one', '--reviewer', 'rev-1', '--detach');
  const verify = spawn(process.execPath, [RUN, 'verify-item', 'a-two', '--since', 'HEAD', '--tree', h.tree], {
    cwd: h.tree, stdio: 'ignore', env: { ...process.env, CLAUDE_BUILD_WRAPPED: '1', XDG_CACHE_HOME: h.fixture.cache },
  });
  const verified = new Promise((resolve) => verify.on('close', resolve));
  t.after(() => writeFile(h.beside('go'), ''));
  for (let i = 0; i < 400 && !fs.existsSync(h.beside('held')); i += 1) await new Promise((resolve) => setTimeout(resolve, 25));

  const cache = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = h.fixture.cache;
  const folder = stateDir(h.tree);
  // The intent review plants its mutants here, so its record waits for it as before.
  assert.throws(() => busy.refuseBusy(h.tree, 'record'), { code: 'TREE_BUSY' });
  if (cache === undefined) delete process.env.XDG_CACHE_HOME;
  else process.env.XDG_CACHE_HOME = cache;
  const [mark] = fs.readdirSync(folder).filter((name) => /verify-item.*\.json$/.test(name));
  const gate = path.join(folder, mark.replace('verify-item', 'gate'));
  writeFile(gate, fs.readFileSync(path.join(folder, mark), 'utf8').replace('"verify-item"', '"gate"'));
  const refused = start();
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, /TREE_BUSY\] a gate.* reads? this tree now/);
  fs.rmSync(gate);

  const started = start();
  assert.equal(started.code, 0, shown(started));
  const ended = h.at('review', '--item', 'a-one', '--wait');
  assert.equal(ended.code, 0, shown(ended));
  assert.match(ended.out, /^mutants: 2 ran, 2 caught/m);
  assert.equal(verify.exitCode, null);
  writeFile(h.beside('go'), '');
  assert.equal(await verified, 0);
});
