'use strict';

/**
 * A `verify-item --items` in two parts: the items whose checks wait for no machine, then the rest.
 *
 * A host's wrapper takes a check to another machine, and there it waits in a queue. A joint call wrote one
 * proof after its last check, so an item whose own check ran here in seconds waited for a queue that was
 * none of its business, and with it its review and its landing. So where some items of a call have a check
 * that goes to a machine (`sentAway` in run-item-check.cjs), an own one or one of the host's `item_checks`,
 * and others have none, the others are checked first and their proof is written. Each part is what a call
 * over its items alone is, run one after the other: its own reading of the tree, its own ownership and
 * proof, and its items as the unit that proof names. Nothing is asked per item.
 *
 * The lines of the first part are out before the second one starts: on stdout, and on stderr where stdout
 * holds one JSON answer, which for a job is its log, where the next `--wait` finds them (`aheadIn`). Their last
 * line names the call for the rest, since a run that ends in between leaves the first proof standing.
 *
 * The exit is the worse of the two, where a red is worse than no verdict: that one runs again by itself,
 * and a red nobody read stays. A refusal of the first part ends the call before anything ran, as it did. One
 * of the second is a line behind the first part's. Under --detach either refuses the start.
 *
 * One unit as before (`partsOf`): a call that names a baseline or a dispatch by hand, answers for a test put back or says how far it reads for one, one whose items all go
 * one way, and items that only a proof of both sides can answer for (`oneUnit`).
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { sentAway } = require('./run-item-check.cjs');
const { itemChecks } = require('./run-config-gates.cjs');
const { PREFLIGHT } = require('./run-jobs.cjs');
const { journeysOf, proving } = require('./run-real-app-prove.cjs');
const { dispatchClaims, ownedOrNamed } = require('./run-review-span.cjs');
const { isTestFile } = require('./run-test-files.cjs');
const { verifyItemCall, verifyItemCheapCall } = require('./run-call.cjs');

/** How the last line of a first part starts. */
const AHEAD = 'checked ahead, exit ';

/**
 * Whether the correction of `entry`'s minor fix review changed a file an item of `others` owns, by its spec or a grant that
 * names it: its settle rests on a proof of both, which this very call was printed to write (run-settle-proof.cjs).
 */
function correctedIn(tree, ledger, entry, others) {
  const item = lib.findIntent(ledger, entry.intent).items.find((one) => one.id === entry.id);
  if (item.review_weight !== 'minor' || !item.review_commit) return false;
  const theirs = others.flatMap((other) => ownedOrNamed(tree, other.intent, other.id));
  const files = lib.gitLines(tree, ['diff', '--name-only', '--no-renames', `${item.review_commit}..HEAD`], { tolerate: true })
    .filter((file) => lib.ownedBy(file, theirs, tree));
  // Required here, not at the top: it loads the review steps, which load run-item-proof and so this file.
  return require('./run-review-answer.cjs').ownChange(tree, entry.id, item.review_commit, 'HEAD', files);
}

/**
 * Whether the two `sides` need one proof: both changed a journey, so they owe one real-app walk between
 * them; a test file one of them had is gone, a Rust file among those, and what it switched off may stand in a
 * file of the other, where it reads as carried only in the diff that holds both; or a settle asks for it.
 */
function oneUnit(tree, config, ledger, sides, claims) {
  const host = proving(config);
  const files = sides.map((side) => side.flatMap((entry) => claims.get(entry.id)));
  if (host && files.every((list) => journeysOf(tree, list, host.globs).length > 0)) return true;
  if (files.flat().some((file) => (isTestFile(file) || /\.rs$/i.test(file)) && !fs.existsSync(path.join(tree, file)))) return true;
  return sides.some((side, at) => side.some((entry) => correctedIn(tree, ledger, entry, sides[1 - at])));
}

/**
 * The ids of `items`, as verify-item read them, in the two parts they are proven in, the ones that wait for
 * no machine first, or null where the call is one unit.
 */
function partsOf(tree, ledger, items, options) {
  if (items.length < 2 || options.since || options.dispatch_id || options.put_backs || options.read_most) return null;
  const config = lib.readConfig(tree, options.config);
  if (!config.verification || !config.verification.run) return null;
  const claims = new Map(items.map((entry) => [entry.id, dispatchClaims(tree, entry.intent, entry.id)]));
  const added = itemChecks(config).filter((entry) => sentAway(tree, config, entry.check));
  const waits = ({ id, spec: { manifest: { finalize_check: check } } }) =>
    Boolean(check && sentAway(tree, config, check)) ||
    added.some((entry) => claims.get(id).some((file) => lib.matchesAny(file, entry.paths)));
  const sides = [items.filter((entry) => !waits(entry)), items.filter(waits)];
  if (sides.some((side) => side.length === 0) || oneUnit(tree, config, ledger, sides, claims)) return null;
  return sides.map((side) => side.map((entry) => entry.id));
}

/** The worse of the exits: a red, then no verdict, then a step owed first. */
const worse = (...exits) => (exits.includes(2) ? 2 : Math.max(...exits));

/** What a refusal of the second part leaves of it; what is no refusal is thrown on. */
function refusedPart(ids, error) {
  if (!(error instanceof lib.RunError)) throw error;
  const { code, message, exit } = error;
  return { exit, code, message, payload: { items: ids, proof: null, refused: { code, message } }, out: [`ERROR [${code}] ${message}`] };
}

/**
 * Prove the two parts of the call over `items`, one after the other, each with `verify`, verify-item
 * itself, which finds that the items of one part all go one way. The payload holds each part's own under
 * `parts`, in the order they ran.
 */
function inParts(tree, items, [first, second], options, verify) {
  const run = (ids) => verify(ids[0], { ...options, items: ids.join(',') });
  if (options[PREFLIGHT]) return { exit: 0, payload: null, out: [first, second].flatMap((ids) => run(ids).out) };
  const ahead = run(first);
  const lines = lib.capLines(ahead.out);
  const rest = (options.no_prove ? verifyItemCheapCall : verifyItemCall)(tree, second);
  // Stdout holds the one JSON answer of a job and of --json.
  const stream = options.job || options.json ? process.stderr : process.stdout;
  stream.write(`${[...lines, `${AHEAD}${ahead.exit}: ${first.join(', ')}, with no check that goes to a machine, so go on with them now. ` +
    `Next ${second.join(', ')}: should this call end before that, prove the rest with ${rest}`].join('\n')}\n`);
  let last;
  try {
    last = run(second);
  } catch (error) {
    last = refusedPart(second, error);
  }
  return {
    exit: worse(ahead.exit, last.exit),
    payload: { items: items.map((entry) => entry.id), item: items[0].id, intent: items[0].intent, parts: [ahead.payload, last.payload] },
    // Each part is cut to its own lines, so a long first one never takes the end of the second.
    out: [...(stream === process.stdout ? [] : lines), ...lib.capLines(last.out)], whole: true,
    // The refusal the journal names (run-journal.cjs), when there is one.
    code: last.code, message: last.message,
  };
}

/** What the job whose log is `log` said of the part it checked ahead, or no line while it has not. */
function aheadIn(log) {
  const lines = lib.tail(log, Infinity);
  return lines.slice(0, lines.findIndex((line) => line.startsWith(AHEAD)) + 1);
}

/** The items a verify-item `job` that died wrote no proof of since it started, or all of them when it wrote each or none. */
function unproven(tree, job, options) {
  const { readItemProof } = require('./run-item-proof.cjs');
  try {
    const { intents } = lib.readLedger(tree);
    const left = job.items.filter((id) => {
      const intent = intents.find((entry) => (!options.intent || entry.id === options.intent) && entry.items.some((item) => item.id === id));
      const proof = intent && readItemProof(tree, intent.id, id);
      return !(proof && proof.finished_at >= job.started);
    });
    return left.length > 0 ? left : job.items;
  } catch (error) {
    // That the job died is what the wait is for: a ledger that does not read now only names every item.
    if (!error.code) throw error;
    return job.items;
  }
}

module.exports = { aheadIn, inParts, partsOf, unproven };
