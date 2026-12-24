'use strict';

/**
 * What an orchestrator runs before a builder goes out, for a test about something else: the probes and
 * the slice check of each item a dispatch-log covers, whose receipts its door asks for
 * (run-dispatch-receipts.cjs). The door itself is proved in run-dispatch-receipts.test.cjs, which
 * never comes through here.
 */

const path = require('node:path');

/** `act` with this process's cache at `cache`, the one the CLI of a fixture runs on, and no build of a test queued on the machine. */
function onCache(cache, act) {
  const kept = { XDG_CACHE_HOME: process.env.XDG_CACHE_HOME, CLAUDE_BUILD_WRAPPED: process.env.CLAUDE_BUILD_WRAPPED };
  Object.assign(process.env, { XDG_CACHE_HOME: cache, CLAUDE_BUILD_WRAPPED: '1' });
  try {
    return act();
  } finally {
    for (const [name, value] of Object.entries(kept)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

/**
 * Run the probes and the slice check of every item a dispatch-log of `named` covers in `tree`, a scanner that finds
 * nothing for one with a predecessor. What the dispatch-log refuses by itself, as an item no ledger holds, is left to it.
 */
function measured(tree, intent, named, cache = process.env.XDG_CACHE_HOME, config = undefined) {
  const { RunError } = require('./run-lib.cjs');
  const { scope } = require('./run-dispatch-overlap.cjs');
  const { probes } = require('./run-probes.cjs');
  const { itemDir } = require('./run-scan.cjs');
  const { itemCollect, itemDispatch } = require('./run-scan-item.cjs');
  onCache(cache, () => {
    try {
      for (const item of scope(tree, intent, named).items) {
        probes(item, { tree, intent, config });
        const context = { intent, config: {}, options: { item }, dir: itemDir(tree, item) };
        if (!itemDispatch(tree, context).done) itemCollect(tree, context, [{ lines: [] }]);
      }
    } catch (error) {
      if (!(error instanceof RunError)) throw error;
    }
  });
}

/** The same before the call `args` names, when it is a dispatch-log that sends a builder out. */
function measuredBefore(args, cwd, cache) {
  const { isOracleDispatch } = require('./run-oracle-route.cjs');
  const at = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
  const named = String(at('--items') || at('--item') || '').split(',').map((id) => id.trim()).filter(Boolean);
  if (args[0] !== 'dispatch-log' || named.length === 0 || args.includes('--no-builder') || isOracleDispatch({ tier: at('--tier'), agent: at('--agent') })) return;
  measured(path.resolve(cwd, at('--tree') || '.'), args[1], named, cache, at('--config'));
}

module.exports = { measured, measuredBefore };
