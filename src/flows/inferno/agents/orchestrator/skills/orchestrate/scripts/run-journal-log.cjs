'use strict';

/**
 * What the journal (run-journal.cjs) keeps of the log of one check, since that log goes with its branch, or
 * under the next run that writes to it.
 *
 * `waited`, of the lines the host's `verification.waited` matches, the first, which says where the check stood
 * in the queue, and the last two, which say how long it waited: a wrapper that prints one every ten minutes was
 * read as a wait of twenty when the first three were kept.
 *
 * `said`, of a check that did not end 0, the first three lines that open as a test runner marks a failed test,
 * each once. Such a line names what failed, and what a runner prints last often does not. Where there is none,
 * as in a build that broke or a wrapper that refused, the last three lines that hold text. A wait line is
 * neither.
 *
 * A log may be hundreds of MB, so of one past twice `EDGE_BYTES` only the start and the end are read: a wrapper
 * waits before the check prints, and most runners name their failures again at their end.
 */

const fs = require('fs');

const EDGE_BYTES = 4 * 1024 * 1024;
const LINES = 3;

/** How a line opens on which a runner names a failed test. */
const FAILED = [
  // Vitest, and the file it could not load.
  /^\s*FAIL {2,}\S/,
  // Cargo.
  /^\s*test .+ \.\.\. FAILED/,
  // Node's spec reporter, but for the heading over the failures it names again.
  /^\s*✖ (?!failing tests:)/,
  // Node's TAP reporter. A test that is still to do is no failure.
  /^\s*not ok \d+\b(?!.* # TODO)/,
  // Playwright.
  /^\s*\d+\) \[/,
];

/** The lines `log` holds from byte `from` on, colour codes cut and a carriage return read as a line's end; past twice `edge` bytes those of its start and its end, without the line either cut goes through. None of a pipe, since opening one waits for its writer. */
function linesOf(log, from, edge = EDGE_BYTES) {
  if (!fs.statSync(log).isFile()) return [];
  const handle = fs.openSync(log, 'r');
  const read = (start, end) => {
    const bytes = Buffer.alloc(Math.max(0, end - start));
    const got = fs.readSync(handle, bytes, 0, bytes.length, start);
    return bytes.toString('utf8', 0, got).replace(/\x1b\[[0-9;]*m/g, '').split(/[\r\n]+/);
  };
  try {
    const { size } = fs.fstatSync(handle);
    if (size - from <= 2 * edge) return read(from, size);
    return [...read(from, from + edge).slice(0, -1), ...read(size - edge, size).slice(1)];
  } finally {
    fs.closeSync(handle);
  }
}

/** The lines that say what a red check failed on. */
function saidIn(lines) {
  const failed = new Map();
  for (const line of lines) {
    const text = line.trim();
    if (!failed.has(text) && FAILED.some((mark) => mark.test(line))) failed.set(text, line);
  }
  return failed.size > 0 ? [...failed.values()].slice(0, LINES) : lines.filter((line) => line.trim() !== '').slice(-LINES);
}

/** What the journal keeps of what a check wrote to `log` from byte `from` on: `waited`, the lines `wait` matches, and `said` of a `red` one, each left out when it holds no line. */
function kept(log, from, { wait, red }) {
  if (!wait && !red) return {};
  const lines = linesOf(log, from);
  const waits = wait ? lines.filter((line) => wait.test(line)) : [];
  const waited = waits.length > LINES ? [waits[0], ...waits.slice(1 - LINES)] : waits;
  const said = red ? saidIn(wait ? lines.filter((line) => !wait.test(line)) : lines) : [];
  return { ...(waited.length > 0 ? { waited } : {}), ...(said.length > 0 ? { said } : {}) };
}

module.exports = { kept, linesOf };
