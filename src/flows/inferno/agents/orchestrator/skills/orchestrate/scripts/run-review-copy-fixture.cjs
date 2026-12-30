'use strict';

/** Test fixture for a reviewer's copy with a process in it, and for what a print or a record says of such a copy. */

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const { write } = require('./review-fixture.cjs');
const { dispatches } = require('./run-review-items-fixture.cjs');

/** Kept, since a test may answer another call's reads of a process itself. */
const { readFileSync } = fs;
const LINUX = process.platform === 'linux' && fs.existsSync('/proc/self/cwd');
const shown = (result) => result.out + result.err;

/** The copies a print hands out, in the order of its dispatches, and `none` for a dispatch without one. */
const copiesOf = (printed) => dispatches(printed.out).flat().filter((line) => line.startsWith('  copy ')).map((line) => /^ {2}copy (\S+): /.exec(line)[1]);

/**
 * A process of nobody that waits in `cwd`, as a daemon does, so it runs under no agent this test may run under, with `args` on
 * its command line. `end` ends it.
 */
function idler(t, cwd, args = []) {
  const command = [process.execPath, '-e', 'setInterval(() => {}, 1000)', ...args];
  const pid = Number(spawnSync('bash', ['-c', '"$@" > /dev/null 2>&1 < /dev/null & echo $!', 'bash', ...command], { cwd, encoding: 'utf8' }).stdout);
  const there = (words) => {
    try {
      return readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes(words);
    } catch (error) {
      return false;
    }
  };
  // The shell has yet to become it.
  for (const end = Date.now() + 20000; LINUX && !there('setInterval');) assert.ok(Date.now() < end, 'it never started');
  const kill = () => {
    if (!LINUX || there('setInterval')) process.kill(pid, 'SIGKILL');
  };
  t.after(kill);
  return { pid, end: () => until(() => { kill(); return !there('setInterval'); }) };
}

async function until(holds) {
  for (const end = Date.now() + 20000; !holds();) {
    assert.ok(Date.now() < end, 'it never came');
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

/** A process at work in `dir`, which wrote a file there nobody committed. */
function worker(t, dir) {
  write(dir, 'receipts.txt', 'a long run\n');
  return idler(t, dir);
}

const works = (dir) => fs.existsSync(path.join(dir, 'receipts.txt'));
const runs = (pids) => (pids.length > 1 ? `processes ${pids.join(', ')} run` : `process ${pids[0]} runs`);
const ends = (pids) => `End what is no work there, as a daemon a test left: kill ${pids.join(' ')}`;

/** The line for a copy that stays for `pids`, with what to do about them, and the one for a dispatch that has none for them. */
const kept = (dir, pids, advice) => `left the reviewer's copy ${dir}: ${runs(pids)} in it, it goes with a later review call. ${advice}`;
const stays = (dir, ...pids) => kept(dir, pids, ends(pids));
const without = (dir, ...pids) => `a dispatch below has no copy: ${runs(pids)} in ${dir}. ${ends(pids)}, then make this call again`;

/** What a print or a record says of the copies that stayed. */
const left = (result) => shown(result).split('\n').filter((line) => /^(?:left .*reviewer|a dispatch below)/.test(line));

/** `act` done while the call that comes next looks which processes run, as a second call beside it does it. */
function meanwhile(t, act) {
  const { readdirSync } = fs;
  let done = false;
  t.mock.method(fs, 'readdirSync', (folder, ...rest) => {
    const names = readdirSync(folder, ...rest);
    if (folder === '/proc' && !done) {
      done = true;
      act();
    }
    return names;
  });
}

module.exports = { LINUX, copiesOf, ends, idler, kept, left, meanwhile, shown, stays, until, without, worker, works };
