'use strict';

/**
 * A caught check, run again on the tree as it is at every later record.
 *
 * A mutant whose test is a plain check (`check: true`, run-mutate-check.cjs) was caught by a check that
 * was green before the mistake. A later item may change what that check counts, and then the check is
 * red with no mistake at all, so its catch says nothing about the tree the review binds. A caught entry
 * never runs again, so each record of the item and of the intent runs the check alone, each distinct one
 * once, the way a batch runs it before its first mutant: in place, or through `mutate.run` when the host
 * names it with `exit: true` (run-check-exit.cjs). Red there, its entry counts for nothing, as one
 * whose line is gone does: the record prints it and its criterion is owed until the entry takes the
 * corrected check (run-review-mutants.cjs).
 *
 * A check a runner starts, or one written behind the host's wrapper, was recorded before the batch
 * refused such a mark. It never runs here, so its catch stands as recorded.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { journalPath } = require('./run-mutate-journal.cjs');
const { sendCheck } = require('./run-check-exit.cjs');
const { askHere, baselines, placed, unsaid } = require('./run-mutate-check.cjs');
const { commandOf, hostOf } = require('./run-mutate-host.cjs');
const { askAsIs } = require('./run-mutate-session.cjs');

const { RunError } = lib;

/**
 * Why each check of `entries`, the caught mutants a record counts, is not green on the tree as it is, by
 * the check: `why(entry)`, null for one that is green or no check. A run the machine ended, or one the
 * host never started, says nothing of the check, so it throws and nothing is recorded.
 */
async function caughtChecks(tree, config, entries) {
  const host = hostOf(config);
  const place = (test) => commandOf(host, tree, test);
  const checks = entries.filter((entry) => entry.check === 'true' && entry.caught === 'yes')
    .map((entry) => sendCheck(host, placed(host, { check: true, test: entry.test }, place), place));
  if (checks.length === 0) return () => null;
  const dir = path.dirname(journalPath(tree));
  fs.mkdirSync(dir, { recursive: true });
  const session = { tree, log: (label) => path.join(dir, `mutate-${lib.stamp()}-${process.pid}-caught-${label}.log`) };
  // No entry is served by a `mutate.session` here: the wrapper alone carries a lone check.
  const alone = { config, session, tests: new Map() };
  const { base, stopped } = await baselines(session, checks, async () => null, (e, label) => (e.exit ? askAsIs(alone, e, label) : askHere(session, e, label)));
  const ended = stopped || ([...base.values()].find(unsaid) || {}).why;
  if (ended) throw new RunError(`a caught mutant's check could not be read again: ${ended}. Nothing is recorded: run the same command again`, 'MUTATE_STOPPED', 2);
  return (entry) => ((entry.check === 'true' && base.get(entry.test)) || { why: null }).why;
}

module.exports = { caughtChecks };
