'use strict';

/**
 * `run.cjs intents`: the ledger as an outline, one line per intent, for a reader who needs the list,
 * one entry and an anchor, such as the planner. `state.yaml` outgrows one Read on a busy host, so a
 * planner that opened it whole paged through every item of every intent, or cut a slice of its own.
 *
 * Each line gives the entry's first and last line in the file, where the ledger reader itself starts and
 * ends it, so the reader opens that range and nothing else, then its id, status and title and what it
 * waits on. An ON HOLD banner between the entries gets its own line, since a runnable intent goes above it.
 * It reads the ledger of the tree it runs in, whose lines the caller edits, never another checkout's.
 */

const fs = require('fs');

const lib = require('./run-lib.cjs');
const { indentOf } = require('./state-ledger.cjs');
const { locateIntents } = require('./state-transition.cjs');

/** The comment lines between the entries that say ON HOLD; one inside an entry's own prose is no banner. */
function banners(lines, entries) {
  return lines.map((text, index) => ({ line: index + 1, text: text.trim() }))
    .filter(({ line, text }) => /^#.*\bON HOLD\b/.test(text) && entries.every((entry) => indentOf(lines[line - 1]) < entry.keyIndent));
}

function outline(options) {
  const tree = options.tree || lib.repoRoot(options.cwd);
  // The first plan of a repository has no ledger to read yet.
  if (!fs.existsSync(lib.statePath(tree))) return { exit: 0, payload: { intents: [], banners: [] }, out: ['no ledger yet'] };
  const ledger = lib.readLedger(tree);
  const entries = locateIntents(ledger.lines);
  const intents = ledger.intents.map(({ id, status, title, depends_on_intents: after }, index) =>
    ({ first: entries[index].start + 1, last: entries[index].end, id, status, title, after }));
  const held = banners(ledger.lines, entries);
  const rows = [
    ...intents.map((entry) => [entry.first, [`${entry.first}-${entry.last}`, entry.id, entry.status || 'unset', entry.title,
      ...entry.after.map((id) => `after ${id}`)].join('  ')]),
    ...held.map((banner) => [banner.line, `${banner.line}  ${banner.text}`]),
  ].sort(([a], [b]) => a - b);
  // Every entry: an outline the line cap cut would hide the intents it exists to list.
  return { exit: 0, whole: true, payload: { intents, banners: held }, out: rows.length > 0 ? rows.map(([, text]) => text) : ['no intent in the ledger'] };
}

module.exports = { outline };
