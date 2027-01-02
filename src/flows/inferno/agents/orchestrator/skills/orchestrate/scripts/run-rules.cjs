'use strict';

/**
 * Which rules an intent runs under: the ones of the flow it was planned with.
 *
 * A host takes a new flow in by an install, and an intent that is planned or half built by then wrote its
 * files under the rules of its day. So each intent the planner writes carries `flow: <version>` in its entry
 * of the ledger, and a rule that came in with RULES_FROM or later asks here first. An intent without the field,
 * or with a lower version, is `old`: for it such a rule does nothing, and it runs as it did. The rules follow
 * the intent and never the item, so one appended later by a repair is as old as its intent (readLedger in
 * run-lib.cjs puts `rules` on both).
 *
 * The planner writes the field, and `state-transition.cjs check` holds it to that: it refuses a waiting entry
 * created since the install that first brought this rule (`flow` in flow-rules.json) without one, and prints the
 * line to add. Nothing else writes or changes it.
 *
 * It loads neither run-lib.cjs nor the writer, since both reach it through state-check.cjs.
 */

const path = require('path');
const { RunError } = require('./run-error.cjs');
const { findKeyLine, unquote } = require('./state-ledger.cjs');
const { lockRule, lockVersion, primaryCheckout } = require('./flow-lock-rules.cjs');

/** The first version whose rules ask for the field. An intent planned under a lower one keeps the rules of its day. */
const RULES_FROM = '0.1.86';

/** What `rules` reads for an intent planned before them. */
const OLD = 'old';

/** What a host is told whose lock holds no moment for the field, so that nothing says which entry is new. */
const UNRECORDED = `${OLD}, since flow.lock records no flow cutover: reinstall the flow`;

/** The three numbers of a version, or null for a text that is not exactly that. */
const numbersOf = (version) => (/^\d+\.\d+\.\d+$/.test(version) ? version.split('.').map(Number) : null);

/** Whether `version` holds the rules from RULES_FROM on, by its three numbers. */
function holdsNew(version) {
  const own = numbersOf(version);
  if (!own) return false;
  const from = numbersOf(RULES_FROM);
  const at = own.findIndex((number, index) => number !== from[index]);
  return at === -1 || own[at] > from[at];
}

/** The rules of an intent, read from its `flow`: that version as text, or `old` where it has none, a lower one or no version. */
function rulesOf(intent) {
  const flow = String((intent && intent.flow) || '');
  return holdsNew(flow) ? flow : OLD;
}

/** Whether an intent or an item of `readLedger` runs under the new rules. One without `rules` was read by something else, and is not. */
const isNew = (entry) => Boolean(entry && entry.rules) && entry.rules !== OLD;

/**
 * Refuse the `flags` a call gives that only an intent of the new rules has a use for, where `intent` is an older one: what
 * they say would be kept nowhere, and who gave them would think it was. `call` names the call and what it is about.
 */
function refuseFlags(intent, call, flags) {
  if (isNew(intent)) return;
  throw new RunError(`${call} takes no ${flags.join(' and no ')}: ${intent.id} runs rules: ${OLD}, those from before ${RULES_FROM}, and ` +
    `${flags.length > 1 ? 'those flags belong' : 'that flag belongs'} to intents planned after the install that brought them. Nothing is recorded: run the call again without`, 'OLD_RULES');
}

/**
 * What the dispatch of a builder of `intent` says of its rules: the line the builder's text goes by, under the word to
 * hand it on. An older intent's says nothing, so its builder works as it did, and so does one of a direct build, for
 * which nobody planned anything ahead.
 */
const builderLines = (intent) => (isNew(intent) ? ['paste this into the dispatch, since its builder goes by it:', `rules: ${intent.rules}`] : []);

/**
 * The checkout whose lock holds the moment the field came in, or null: the primary one, where the installer writes
 * it, else `root` itself, whose branch may carry a newer flow than the primary stands on.
 */
const recordedIn = (root) => [primaryCheckout(root), root].find((dir) => lockRule(dir, 'flow') !== null) || null;

/** When the host of the ledger at `stateFile` first installed a flow that asks for the field, or null when no lock says. */
function flowRuleSince(stateFile) {
  const dir = recordedIn(rootOf(stateFile));
  return dir === null ? null : lockRule(dir, 'flow');
}

const rootOf = (stateFile) => path.dirname(path.dirname(path.resolve(stateFile)));

/**
 * The version of the flow installed on the host of `root`, as an intent is stamped with it, or null when no lock says.
 * A dev build is numbered from the last release and not from its own source, so one that records the moment of the field
 * holds these rules under a lower number: it reads RULES_FROM.
 */
function installedVersion(root) {
  const dir = recordedIn(root);
  const [version] = /^\d+\.\d+\.\d+(?![.\d])/.exec(lockVersion(dir || primaryCheckout(root))) || [null];
  return dir && !holdsNew(version || '') ? RULES_FROM : version;
}

/** One field of an entry as text, or null when the entry has none. */
function fieldOf(lines, entry, key) {
  const at = findKeyLine(lines, entry.start, entry.end, entry.keyIndent, key);
  return at === -1 ? null : unquote(lines[at].slice(entry.keyIndent + key.length + 1));
}

/**
 * What `check` holds the waiting intents of the ledger at `stateFile` to. `drift` gives the refusal of one entry, or
 * null when it passes: it has to be created since the moment of the lock, and an entry that does not say when it was
 * created is not shown to be new. `note` gives what the check adds where no lock holds that moment. The lock is read
 * once, and only for an intent that reads old, since the answer costs a git call.
 */
function stampCheck(stateFile) {
  let since;
  let unrecorded = false;
  const drift = (lines, intent) => {
    const flow = fieldOf(lines, intent, 'flow');
    if (rulesOf({ flow }) !== OLD) return null;
    if (since === undefined) since = flowRuleSince(stateFile);
    if (since === null) {
      unrecorded = true;
      return null;
    }
    if (!(Date.parse(fieldOf(lines, intent, 'created') || '') >= since)) return null;
    const line = `"flow: ${installedVersion(rootOf(stateFile))}"`;
    if (flow === null) return `intent ${intent.id} has no flow: add ${line} under its created line`;
    const why = numbersOf(flow) ? `is from before ${RULES_FROM} and would keep it on the old rules` : 'is no version of three numbers';
    return `intent ${intent.id} has flow "${flow}", which ${why}: put ${line} in its place`;
  };
  return { drift, note: () => (unrecorded ? { rules: UNRECORDED } : {}) };
}

module.exports = { OLD, RULES_FROM, builderLines, flowRuleSince, installedVersion, isNew, refuseFlags, rulesOf, stampCheck };
