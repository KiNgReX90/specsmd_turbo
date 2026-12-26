'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const jobs = require('./run-jobs.cjs');
const {
  branchFile, calls, host, lives, proven, run, start, started, step, steps, until, wrapped,
} = require('./run-check-groups-fixture.cjs');

// The groups of a step run in processes of their own, so whatever ends the step has to end them too: a
// suite left running holds its machine and writes in the tree under the next step, whose greens it voids.

const [HOLD_ONE, HOLD_TWO] = [step('one', 'hold'), step('two', 'hold')];
const GROUPS = { rust: [HOLD_ONE, step('three')], node: [HOLD_TWO] };
const LISTED = [HOLD_ONE, HOLD_TWO, step('three')];
const pids = (f) => steps(f).filter((entry) => entry.at === 'start').map((entry) => entry.pid);
const running = (f, count = 2) => until(() => started(f).length >= count);
/** Start the integrate as a job of its own; returns the job. */
function detached(f) {
  const result = run(f, 'integrate', '--detach', '--json', '--tree', f.tree);
  assert.equal(result.code, 0, result.out + result.err);
  return JSON.parse(result.out);
}
const allGone = (f) => until(() => pids(f).every((pid) => !lives(pid)));

for (const [name, target, signal] of [
  ['the step alone gets SIGTERM', (pid) => pid, 'SIGTERM'],
  ['the step alone gets SIGKILL', (pid) => pid, 'SIGKILL'],
  ['its process group gets SIGTERM', (pid) => -pid, 'SIGTERM'],
  ['its process group gets SIGINT', (pid) => -pid, 'SIGINT'],
  ['its process group gets SIGKILL', (pid) => -pid, 'SIGKILL'],
]) {
  test(`no command of a group runs on once ${name}`, async (t) => {
    const f = host(t, { integrate: LISTED, groups: GROUPS });
    const { child, ended } = start(f, 'integrate', '--tree', f.tree);
    assert.ok(await running(f), 'both groups are at work');
    process.kill(target(child.pid), signal);
    assert.equal((await ended).signal, signal);
    assert.ok(await allGone(f), 'both commands ended');
    assert.deepEqual(started(f).sort(), ['one', 'two'], 'no group went on to its next command');
    assert.deepEqual(proven(f), []);
    assert.ok(!fs.existsSync(branchFile(f, 'gate-verdict.json')), 'a killed step writes no verdict');
  });
}

for (const signal of ['SIGTERM', 'SIGKILL']) {
  test(`a detached integrate that gets ${signal}, as a teardown sends its process, takes its groups with it and reads as no verdict`, async (t) => {
    const f = host(t, { integrate: LISTED, groups: GROUPS });
    const job = detached(f);
    assert.ok(await running(f), 'both groups are at work');
    process.kill(job.pid, signal);
    assert.ok(await allGone(f), 'both commands ended');
    const waited = run(f, 'integrate', '--wait', '--minutes', '1', '--tree', f.tree);
    assert.equal(waited.code, 5, waited.out + waited.err);
    assert.match(waited.out, /^integrate of this tree ended without a result, so it reached no verdict: /m);
    assert.deepEqual([started(f).sort(), proven(f)], [['one', 'two'], []]);
  });
}

test('the wait on a detached integrate names the red of every group, as the call in the foreground does', (t) => {
  const reds = [step('one', 'red', 'two'), step('two', 'red', 'one')];
  const f = host(t, { integrate: reds, groups: { rust: [reds[0]], node: [reds[1]] } });
  detached(f);
  const waited = run(f, 'integrate', '--wait', '--minutes', '2', '--tree', f.tree);
  assert.equal(waited.code, 2, waited.out + waited.err);
  for (const [at, name] of ['one', 'two'].entries()) assert.match(waited.out, new RegExp(`^FAIL \\d+s ${reds[at]} -> \\S+\\.log\\n${name} found a mistake$`, 'm'));
  assert.match(waited.out, /^2 of 2 integrate command\(s\) failed; send every failure above to the builder in one correction\.$/m);
});

test('a command that shrugs off the signal is ended all the same', async (t) => {
  const stubborn = `for i in 1 2 3 4; do ${step('one', 'daemon')} & done; wait`;
  const f = host(t, { integrate: [stubborn, HOLD_TWO], groups: { rust: [stubborn], node: [HOLD_TWO] } });
  const { child, ended } = start(f, 'integrate', '--tree', f.tree);
  assert.ok(await running(f, 5));
  process.kill(-child.pid, 'SIGTERM');
  await ended;
  assert.ok(await allGone(f));
  // Once: a runner that ends tidily on the first signal often drops everything on the second.
  const asked = steps(f).filter((entry) => entry.at === 'term').map((entry) => entry.pid);
  assert.deepEqual([asked.length, new Set(asked).size], [4, 4], 'each process was asked to stop, once, before it was killed');
});

test('whoever waits for the process group of a stopped step to empty, as a supersede does, waits for its groups too', async (t) => {
  // The shell dies of the signal, and leaves the process it started behind in the group.
  const stubborn = `${step('one', 'daemon')} && true`;
  const f = host(t, { integrate: [stubborn, HOLD_TWO], groups: { rust: [stubborn], node: [HOLD_TWO] } });
  const { child, ended } = start(f, 'integrate', '--tree', f.tree);
  assert.ok(await running(f));
  process.kill(-child.pid, 'SIGTERM');
  await ended;
  const empty = () => {
    try {
      process.kill(-child.pid, 0);
      return false;
    } catch (error) {
      return error.code === 'ESRCH';
    }
  };
  let left = null;
  assert.ok(await until(() => {
    // The commands are read first: one that ends between the two looks makes the look no worse.
    const living = pids(f).filter(lives);
    if (empty()) left = living;
    return left !== null;
  }));
  assert.deepEqual(left, []);
});

/** The records of the host sessions open now, whose pid is the group's own process. */
const records = (f) => fs.readdirSync(branchFile(f, 'check-sessions')).map((name) => JSON.parse(fs.readFileSync(branchFile(f, `check-sessions/${name}`), 'utf8')));

test('a step whose keeper alone is killed ends only once its groups have, and with no verdict', async (t) => {
  const stubborn = wrapped(step('one', 'daemon'));
  const other = wrapped(HOLD_TWO);
  const f = host(t, { integrate: [stubborn, other], groups: { rust: [stubborn], node: [other] }, session: true });
  const { ended } = start(f, 'integrate', '--tree', f.tree);
  assert.ok(await running(f));
  const keeper = Number(execFileSync('ps', ['-o', 'ppid=', '-p', String(records(f)[0].pid)], { encoding: 'utf8' }));
  process.kill(keeper, 'SIGKILL');
  const { code, out } = await ended;
  assert.deepEqual(pids(f).filter(lives), []);
  assert.equal(steps(f).filter((entry) => entry.at === 'term').length, 1, 'the group asked its command to stop before it killed it');
  assert.equal(code, 2, out);
  assert.match(out, /ERROR \[GROUP_ENDED\] the rust group of this step ended before its checks did/);
  assert.deepEqual(proven(f), []);
});

test('the sessions the groups of a killed step had open are closed by the next one, each with its own group', async (t) => {
  const commands = [wrapped(HOLD_ONE), wrapped(HOLD_TWO)];
  const f = host(t, { integrate: commands, groups: { rust: [commands[0]], node: [commands[1]] }, session: true });
  const { child, ended } = start(f, 'integrate', '--tree', f.tree);
  assert.ok(await running(f));
  process.kill(-child.pid, 'SIGTERM');
  await ended;
  assert.ok(await allGone(f));
  const open = calls(f).filter((entry) => entry.mode === 'open');
  fs.appendFileSync(path.join(f.dir, 'go'), '');
  const next = run(f, 'integrate', '--tree', f.tree);
  assert.equal(next.code, 0, next.out + next.err);
  assert.equal(next.out.match(/^closed the host session an interrupted check run left open$/gm).length, 2);
  const closes = calls(f).filter(({ mode, session }) => mode === 'close' && open.some((entry) => entry.session === session));
  // A group the kill reached while it closed its own session has said so once already.
  const named = (entries) => [...new Set(entries.map((entry) => `${entry.group} ${entry.session}`))].sort();
  assert.deepEqual(named(closes), named(open));
});

test('a group whose own process is killed ends with its command, the step says which, and no verdict is written', async (t) => {
  const commands = [wrapped(HOLD_ONE), wrapped(HOLD_TWO)];
  const f = host(t, { integrate: commands, groups: { rust: [commands[0]], node: [commands[1]] }, session: true });
  const { ended } = start(f, 'integrate', '--tree', f.tree);
  assert.ok(await running(f));
  const [first] = calls(f).filter((entry) => entry.mode === 'open').map((entry) => entry.group);
  const victim = records(f).find((record) => record.group === first);
  process.kill(victim.pid, 'SIGKILL');
  const mine = steps(f).find((entry) => entry.name === (first === 'rust' ? 'one' : 'two'));
  assert.ok(await until(() => !lives(mine.pid)), 'the command of the killed group ended with it');
  fs.appendFileSync(path.join(f.dir, 'go'), '');
  const { code, out } = await ended;
  assert.equal(code, 2, out);
  assert.match(out, new RegExp(`ERROR \\[GROUP_ENDED\\] the ${first} group of this step ended on SIGKILL before its checks did`));
  assert.match(out, /run the step again/);
  assert.ok(!fs.existsSync(branchFile(f, 'gate-verdict.json')));
  assert.deepEqual(proven(f), [commands[first === 'rust' ? 1 : 0]], 'the group beside it ran to its end');
  assert.deepEqual(calls(f).filter((entry) => entry.mode === 'close').map((entry) => entry.group).sort(), ['node', 'rust'], 'the session of the dead group is closed too');
  assert.match(out, /closed the host session an interrupted check run left open/);
});

test('a gate whose group is killed stops the other group after the command it runs, and names the red that one found', async (t) => {
  const commands = [wrapped(HOLD_ONE), 'node step.cjs two hold && exit 1', step('three')];
  const f = host(t, { finalize: commands, groups: { rust: [commands[0]], node: commands.slice(1) }, session: true });
  const { ended } = start(f, 'gate', '--tree', f.tree);
  assert.ok(await running(f));
  process.kill(records(f)[0].pid, 'SIGKILL');
  const mine = steps(f).find((entry) => entry.name === 'one');
  assert.ok(await until(() => !lives(mine.pid)));
  // The keeper writes the stop before it ends the rest of the group.
  fs.appendFileSync(path.join(f.dir, 'go'), '');
  const { code, out } = await ended;
  assert.equal(code, 2, out);
  assert.ok(out.includes(`; ${commands[1]} failed beside it -> `), out);
  assert.deepEqual(started(f).sort(), ['one', 'two']);
});

test('in a gate a group whose command passes after another group was killed starts no further one', async (t) => {
  const commands = [wrapped(HOLD_ONE), HOLD_TWO, step('three')];
  const f = host(t, { finalize: commands, groups: { rust: [commands[0]], node: commands.slice(1) }, session: true });
  const { ended } = start(f, 'gate', '--tree', f.tree);
  assert.ok(await running(f));
  process.kill(records(f)[0].pid, 'SIGKILL');
  const mine = steps(f).find((entry) => entry.name === 'one');
  assert.ok(await until(() => !lives(mine.pid)));
  fs.appendFileSync(path.join(f.dir, 'go'), '');
  assert.equal((await ended).code, 2);
  assert.deepEqual(started(f).sort(), ['one', 'two']);
  assert.deepEqual(proven(f), [HOLD_TWO], 'the command it ran keeps its proof');
});

test('the marks: a mutate stays out of the tree until the last group ended', async (t) => {
  const f = host(t, { integrate: [step('one'), HOLD_TWO], groups: { rust: [step('one')], node: [HOLD_TWO] } });
  const { child, ended } = start(f, 'integrate', '--tree', f.tree);
  assert.ok(await until(() => steps(f).some((entry) => entry.name === 'one' && entry.at === 'end') && started(f).includes('two')));
  const mutate = () => run(f, 'mutate', '--tree', f.tree, '--file', 'src/a.txt', '--line', '1', '--replace', 'three', '--test', 'grep -q two src/a.txt');
  const refused = mutate();
  assert.equal(refused.code, 2, refused.out + refused.err);
  assert.match(refused.err, new RegExp(`TREE_BUSY\\] an integrate \\(pid ${child.pid}, `));
  fs.appendFileSync(path.join(f.dir, 'go'), '');
  assert.equal((await ended).code, 0);
  assert.doesNotMatch(mutate().err, /TREE_BUSY/);
});

test('under the merge slot a red gate gives its ticket up only once every group has ended', async (t) => {
  const red = step('one', 'red', 'two');
  const f = host(t, { finalize: [red, HOLD_TWO], groups: { rust: [red], node: [HOLD_TWO] }, extra: '  merge_slot: true\n' });
  const detached = run(f, 'gate', '--detach', '--tree', f.tree);
  assert.equal(detached.code, 0, detached.out + detached.err);
  assert.ok(await until(() => steps(f).some((entry) => entry.name === 'one' && entry.at === 'end')));
  const tickets = () => JSON.parse(fs.readFileSync(path.join(f.tree, '.git/inferno-merge-slot.json'), 'utf8')).tickets.length;
  const early = run(f, 'gate', '--wait', '--minutes', '0.02', '--tree', f.tree);
  assert.equal(early.code, 4, early.out + early.err);
  assert.equal(tickets(), 1, 'the gate still runs a command, so nobody else folds');
  fs.appendFileSync(path.join(f.dir, 'go'), '');
  const waited = run(f, 'gate', '--wait', '--minutes', '1', '--tree', f.tree);
  assert.equal(waited.code, 2, waited.out + waited.err);
  assert.match(waited.out, new RegExp(`^FAIL \\d+s ${red} -> `, 'm'));
  assert.match(waited.out, new RegExp(`^PASS \\d+s ${HOLD_TWO}$`, 'm'));
  assert.equal(tickets(), 0);
  assert.ok(pids(f).every((pid) => !lives(pid)));
  assert.ok(!jobs.alive(jobs.readJson(branchFile(f, 'gate-job.json'))));
});
