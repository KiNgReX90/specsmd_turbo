'use strict';

/**
 * The kernel's count of the processes it ended for want of memory, read around a run on this
 * machine. A test runner outlives a test file, a worker or a browser the kernel killed and prints its
 * failing summary, so a red run during which the count rose proves nothing (run-mutate-verdict.cjs).
 * The count is the whole machine's, so a kill beside the run takes its verdict too: it runs again.
 *
 * It sees the kernel's kills alone. A memory guard that sends the signal itself leaves the count as
 * it was, and a wrapper that carries the test to another machine has that machine's count: such a
 * host's wrapper says so by exiting 137. A machine without `/proc/vmstat` has no count, and its runs
 * read as they did.
 */

const fs = require('fs');

const lib = require('./run-lib.cjs');

/** The processes the kernel ended for want of memory since this machine started, or null where nothing says it. */
function oomKills() {
  try {
    const count = /^oom_kill (\d+)$/m.exec(fs.readFileSync('/proc/vmstat', 'utf8'));
    return count ? Number(count[1]) : null;
  } catch (error) {
    return null;
  }
}

/** `lib.runShell` on this machine, its run with `oom`: how many processes the kernel ended meanwhile, 0 when nothing says it. */
function runHere(command, cwd, log, options) {
  const before = oomKills();
  const run = lib.runShell(command, cwd, log, options);
  const after = oomKills();
  return { ...run, oom: before !== null && after !== null ? Math.max(0, after - before) : 0 };
}

module.exports = { runHere };
