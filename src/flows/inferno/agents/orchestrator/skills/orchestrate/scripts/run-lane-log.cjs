'use strict';

/** What a lane's log says of its reds, by the lane's `red_line` pattern (run-lane-config.cjs). */

const fs = require('fs');

const { lineReader } = require('./run-read-on.cjs');

/**
 * A reader of a walking lane's log over the passes of one wait: `(file, pattern)` gives the first line
 * that matches, or null, and reads only what the log gained. A line still being written counts as it
 * stands, and is read again whole.
 */
function redReader() {
  const gained = lineReader();
  let red = null;
  return function read(file, pattern) {
    const log = gained(file);
    if (!log) return null;
    if (log.anew) red = null;
    if (red !== null) return red;
    const matches = new RegExp(pattern);
    const line = log.lines.find((entry) => matches.test(entry));
    if (line !== undefined) red = line;
    if (red !== null) return red;
    return log.open.length > 0 && matches.test(log.open) ? log.open : null;
  };
}

/**
 * What an ended walk found, for a verdict that is not read from it: the first `most` lines of its log
 * that match the lane's `red_line`, none without one, then the log's last `last` lines, each line once.
 */
function foundLines(file, pattern, { most = 10, last = 5 } = {}) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    return [];
  }
  const lines = text.split(/\r?\n/).map((line, at) => ({ line, at })).filter((entry) => entry.line.length > 0);
  const matches = pattern ? new RegExp(pattern) : null;
  const reds = matches ? lines.filter((entry) => matches.test(entry.line)).slice(0, most) : [];
  const tail = lines.slice(-last).filter((entry) => !reds.includes(entry));
  return [...reds, ...tail].map((entry) => entry.line);
}

module.exports = { foundLines, redReader };
