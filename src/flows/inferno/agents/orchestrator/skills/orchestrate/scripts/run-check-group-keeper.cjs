'use strict';

/**
 * Holds the groups of one step (run-check-groups.cjs): `<pid of the step> <stop file or -> <file>...`, a
 * file for each group. The stop file is a gate's, which a group whose process died writes too.
 *
 * The step blocks on one child, and it has several groups to wait for, so it waits for this process,
 * which starts them all and exits once the last one is gone, with how each ended on its stdout.
 *
 * It stands in the step's own process group, so a stop signal to that group reaches it, and whoever waits
 * for that group to empty (run-supersede.cjs) waits for the groups too. Each group leads a process group
 * of its own, which is what lets it be ended whole and alone. On a stop signal, or once the step itself is
 * gone, every group is told to stop, and one with a process left after the grace period is killed. A
 * group whose own process died is ended the same way, and the others run on. Killed outright, this process
 * closes the stdin of each group, and a group ends itself on that (run-check-group.cjs).
 */

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

/** Under the ten seconds a supersede gives a job's process group before it kills it. */
const GRACE_MS = 5000;
const POLL_MS = 100;

const [step, stopFile, ...files] = process.argv.slice(2);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** The groups that run, by the pid that leads each, with its end once one is asked for. */
const groups = new Map();
let stopping = false;

/** Signal `target`, a group as its negative pid, or look whether it is there with 0; false once nothing is. */
function signal(target, name) {
  try {
    process.kill(target, name);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

async function empty(pid, ms) {
  for (const deadline = Date.now() + ms; signal(-pid, 0);) {
    if (Date.now() >= deadline) return false;
    await sleep(POLL_MS);
  }
  return true;
}

/** End every process of a group. Each is told once: a runner that ends tidily on the first signal often drops everything on the second. */
function end(pid) {
  const ending = groups.get(pid) || (async () => {
    signal(-pid, 'SIGTERM');
    if (await empty(pid, GRACE_MS)) return;
    signal(-pid, 'SIGKILL');
    await empty(pid, 1000);
  })();
  groups.set(pid, ending);
  return ending;
}

function stop() {
  stopping = true;
  for (const pid of groups.keys()) end(pid);
}

const start = (file) => new Promise((resolve) => {
  const out = fs.openSync(`${file}.log`, 'a');
  const child = spawn(process.execPath, [path.join(__dirname, 'run-check-group.cjs'), file], { detached: true, stdio: ['pipe', out, out] });
  fs.closeSync(out);
  child.on('error', (error) => resolve({ code: null, signal: null, error: error.message }));
  if (!child.pid) return;
  child.stdin.on('error', () => {});
  groups.set(child.pid, null);
  fs.writeFileSync(`${file}.pid`, String(child.pid));
  child.on('exit', async (code, name) => {
    if (code !== 0 && stopFile !== '-') fs.writeFileSync(stopFile, '');
    if (code !== 0 || stopping) await end(child.pid);
    groups.delete(child.pid);
    resolve({ code, signal: name });
  });
});

for (const name of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(name, stop);
setInterval(() => {
  if (process.ppid !== Number(step) && !stopping) stop();
}, POLL_MS).unref();
process.stdout.on('error', () => process.exit(1));
Promise.all(files.map(start)).then((ends) => process.stdout.write(JSON.stringify(ends), () => process.exit(0)));
