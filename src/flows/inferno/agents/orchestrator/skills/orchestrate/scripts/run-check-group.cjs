'use strict';

/**
 * One group of `verification.groups` (run-check-groups.cjs), as a process of its own: its commands in
 * order, in a host session of its own, and what they ended as in a file the step reads.
 *
 * The process leads a process group that holds every command it starts. Its checks run in a worker
 * thread, since each blocks its thread until it ends, and the main thread waits for the word to stop:
 * a signal from the keeper that started it (run-check-group-keeper.cjs), or the end of its stdin, which
 * the keeper holds open, so a keeper killed outright still reaches it. Either way the thread is ended, so
 * no command starts after it. The keeper's signal went to the whole group, and it kills what outlives a
 * grace period. With the keeper gone nobody else is left to do either, so this process then signals the
 * group and kills it, itself with it. A session it had open is closed by the next step that reads the tree
 * (`closeLeft`, run-check-session.cjs), as one of a killed step is.
 */

const { Worker, isMainThread, workerData } = require('worker_threads');

/** How long the commands have to end once the keeper is gone. */
const GRACE_MS = 3000;

function lead(file) {
  const worker = new Worker(__filename, { workerData: file });
  let ending = false;
  let alone = false;
  const signal = (name) => {
    try {
      process.kill(-process.pid, name);
    } catch (error) {
      // The group is this process's own, so it holds at least this one.
    }
  };
  const end = () => {
    if (ending) return;
    ending = true;
    worker.terminate();
  };
  const orphaned = () => {
    if (alone) return;
    alone = true;
    end();
    signal('SIGTERM');
    setTimeout(() => signal('SIGKILL'), GRACE_MS);
  };
  for (const name of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(name, end);
  for (const event of ['end', 'error', 'close']) process.stdin.on(event, orphaned);
  process.stdin.resume();
  worker.on('error', (error) => process.stderr.write(`${error.stack || error}\n`));
  worker.on('exit', (code) => {
    if (!alone) process.exit(ending ? 1 : code);
  });
}

function run(file) {
  const fs = require('fs');
  const { RunError } = require('./run-error.cjs');
  const { atomicWrite } = require('./state-store.cjs');
  const { runList } = require('./run-check-groups.cjs');
  const { tree, config, step, list, group, others, pid, stop, result } = JSON.parse(fs.readFileSync(`${file}.json`, 'utf8'));
  // The step that started this group reads the tree as this process does, so it is no other step here.
  require('./run-busy.cjs').partOf(pid);
  const checks = require('./run-journal.cjs').part(tree, { config: step.selected });
  const halt = () => fs.writeFileSync(stop, '');
  let answer;
  try {
    answer = runList(tree, config, step, list, { group, others, halted: () => fs.existsSync(stop), halt });
  } catch (error) {
    if (!(error instanceof RunError)) throw error;
    if (step.stop) halt();
    answer = { error: { message: error.message, code: error.code, exit: error.exit } };
  }
  atomicWrite(result, JSON.stringify({ ...answer, checks }));
}

if (isMainThread) lead(process.argv[2]);
else run(workerData);
