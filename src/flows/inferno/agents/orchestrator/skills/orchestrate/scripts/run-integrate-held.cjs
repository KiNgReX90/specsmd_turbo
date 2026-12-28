'use strict';

/**
 * Whether a landing folds the base in first, or lands on the base its branch holds.
 *
 * The checks of an item run ahead, beside its review, and the landing reads the greens they left. A base that moved
 * meanwhile takes them away: the fold changes what each command reads, so the landing runs every one of them again on a
 * tree the gate proves once more. So a landing keeps the base its branch holds where that hides nothing, and folds
 * everywhere else, as it always did. It hides nothing where the fold and the checks after it would find only what the gate finds:
 *
 *   every command the landing owes is green on the commit it lands, and the fold would void one of those greens;
 *   each integrate command is a finalize command as well, so the gate and a ship hold it to the folded tree, and no
 *   browser step runs at integrate alone;
 *   the config, the plan of the intent and what the base's ledger says of it stand as the branch holds them;
 *   the fold is clean, leaves each prove of the landing standing and, counted after it, raises no double (no gate counts one);
 *   and it brings no piece of another intent that an open item waits for.
 *
 * Whatever moves the base next is folded by the next integrate that owes a run, by the one beside the next review, which
 * lands nothing and folds every time, and by the gate. A fold that voids greens says so before it starts.
 */

const path = require('path');

const lib = require('./run-lib.cjs');
const proofs = require('./run-proofs.cjs');
const { fetchBase, ledgerAt, resolveBase } = require('./run-base.cjs');
const { countDoubles } = require('./check-doubles.cjs');
const { baseScoped } = require('./run-config-gates.cjs');
const { section } = require('./run-e2e-impact.cjs');
const { autoMerge } = require('./run-fold.cjs');
const { landingRuns } = require('./run-integrate-start.cjs');
const { baseRefs } = require('./run-intent-fold.cjs');
const { foldAhead } = require('./run-prove-fold.cjs');
const { readItemProof } = require('./run-item-proof-head.cjs');
const { homeOf } = require('./run-state-dir.cjs');
const { proving } = require('./run-real-app-prove.cjs');
const { entriesOf, namePaths, readBy, readCommit, readsBase } = require('./run-tree-read.cjs');
const { entriesOf: builtOn, shippedIn } = require('./state-holds.cjs');
const { isClosed, locateIntents } = require('./state-ledger.cjs');

const { RunError } = lib;
const LEDGER = `${lib.SPECS_DIR}/state.yaml`;
/** The greens one line names before it counts the rest. */
const NAMED = 5;

const told = (tree, ...args) => lib.git(tree, args, { tolerate: true });
const took = (seconds) => (seconds < 60 ? `${seconds}s` : `${Math.round(seconds / 60)} min`);
const commits = (count) => `${count} commit${count === 1 ? '' : 's'}`;
const changed = (tree, from, to, paths) => lib.gitLines(tree, ['diff', '--name-only', '--no-renames', from, to, '--', ...paths], { tolerate: true });

/** The proof each of `commands` has of the tree as `reading` holds it, by its command: a green an integrate would read there. */
function greensIn(tree, config, selected, commands, reading) {
  const found = commands.map((command) => {
    const proof = proofs.commandProof(tree, config, selected, command, undefined, reading);
    return [command, proof.rerun ? null : proofs.readProof(proof)];
  });
  return new Map(found.filter(([, record]) => record));
}

/** The tree the fold of `tips` leaves, as `readCommit` reads one: each path as `merged` holds it, and the merge base from there. */
function readFolded(tree, config, merged, tips) {
  const bound = baseScoped(config).length > 0 ? readsBase(tree, config) : null;
  if (bound && !bound.rerun) bound.base = told(tree, 'merge-base', resolveBase(config, null, homeOf(tree)), 'HEAD', ...tips);
  return { entries: entriesOf(tree, readBy(config), merged), stamps: new Map(), bound };
}

/** The line before a fold that takes greens away, with why the landing does not keep them where somebody can do something about it. */
function voidLine(base, ahead, greens, why, sure) {
  const slowest = [...greens].sort(([, a], [, b]) => b.seconds - a.seconds);
  const named = slowest.slice(0, NAMED).map(([command, { seconds }]) => `"${command}" (${took(seconds)})`).join(', ');
  return `${base} moved ${commits(ahead)} since this branch took it in: the fold ${sure ? 'voids' : 'may void'} the green of ${named}` +
    `${slowest.length > NAMED ? ` and ${slowest.length - NAMED} more` : ''}${why ? `; it is folded all the same, since ${why}` : ''}`;
}

/** The line of a landing that keeps the base it holds. */
const heldLine = (base, ahead) => `kept the base this branch holds: ${base} is ${commits(ahead)} ahead, each check of this landing is green here already, ` +
  'and the gate folds those commits in and reads each command on the folded tree';

/** What the ledger at `ref` says of intent `id`, as its lines, or null where it is not live there. */
function entryAt(tree, ref, id) {
  const text = told(tree, 'show', `${ref}:${LEDGER}`);
  const lines = text ? text.split('\n') : [];
  const entry = text ? locateIntents(lines).find((one) => one.id === id) : null;
  return entry ? lines.slice(entry.start, entry.end).join('\n').trimEnd() : null;
}

/** The intents a landing of `ids` belongs to. */
const intentsOf = (tree, ids, options) => lib.readLedger(tree).intents
  .filter((intent) => (!options.intent || intent.id === options.intent) && intent.items.some((item) => ids.includes(item.id)));

/** Why the plan of `intents` is another one at `tip`, or null: its folder, or its entry in the ledger. */
function planMoved(tree, intents, fork, tip) {
  const other = intents.find(({ id }) => changed(tree, fork, tip, [`${lib.SPECS_DIR}/intents/${id}`]).length > 0 || entryAt(tree, fork, id) !== entryAt(tree, tip, id));
  return other ? `the base changed the plan or the ledger entry of ${other.id}` : null;
}

/** Why an open item of `intents` goes on once `tip` is folded, or null: it reads a piece of an intent that shipped there and not here. */
function pieceBrought(tree, intents, tip) {
  const [here, there] = ['HEAD', tip].map((ref) => ledgerAt(tree, ref)).map((ledger) => (ledger ? shippedIn(ledger) : () => false));
  for (const intent of intents) {
    for (const item of intent.items.filter(({ status }) => !isClosed(status))) {
      const brought = piecesOf(tree, intent.id, item.id).find((id) => !here(id) && there(id));
      if (brought) return `${item.id} waits for the piece of ${brought} the base now holds`;
    }
  }
  return null;
}

function piecesOf(tree, intentId, itemId) {
  try {
    return builtOn(lib.readItemSpec(tree, intentId, itemId).manifest || {}).map(({ intent }) => intent);
  } catch (error) {
    if (error instanceof RunError) return []; // whoever takes the item itself is refused over its spec
    throw error;
  }
}

/** Why the fold owes an item of the landing another prove, or null: it changes what the item's own walk read (run-prove-owed.cjs). */
function walkVoided(tree, config, base, intents, ids) {
  if (!proving(config)) return null;
  for (const intent of intents) {
    for (const { id } of intent.items.filter((item) => ids.includes(item.id))) {
      const proof = readItemProof(tree, intent.id, id);
      const paths = (proof && proof.diff && proof.diff.paths) || [];
      const ahead = paths.length > 0 ? foldAhead(tree, base, paths) : null;
      if (ahead) return `it ${ahead.what} of ${id}, which owes another prove`;
    }
  }
  return null;
}

/** The configs a call reads, as paths of the tree. One outside it moves with no fold. */
const configsOf = (tree, options) => [`${lib.SPECS_DIR}/config.yaml`, ...(options.config ? [path.relative(tree, path.resolve(tree, options.config))] : [])]
  .filter((file) => !file.startsWith('..') && !path.isAbsolute(file));

/**
 * Why the landing folds, as text for the line or '' where there is nothing to say of it, or null when it keeps the base it holds.
 * The order is that of what a host can change first, and of what costs most last.
 */
function whyFold(tree, config, { ids, options, base, own, owed, greens, tips, merge }) {
  const { integrate = [], finalize = [] } = config.verification || {};
  const branch = lib.currentBranch(tree);
  if (ids.length === 0 || options.since || base !== own || [base, 'HEAD'].includes(branch)) return '';
  const alone = integrate.find((command) => !(finalize || []).includes(command));
  if (alone) return `"${alone}" is no command of verification.finalize, so no gate would run it on the folded tree: list it there as well and a landing keeps its greens`;
  if (section(config)) return 'the browser step of verification.integrate_e2e runs at integrate alone';
  const unproven = owed.find((command) => !greens.has(command));
  if (unproven) return `"${unproven}" has no green here and runs in any case`;
  if (tips.length > 1) return `${base} and origin/${base} went apart`;
  if (!merge) return 'this git does not tell what a fold leaves (git 2.38 does)';
  if (merge.conflicted.size > 0) return `it conflicts in ${namePaths([...merge.conflicted])}`;
  const [tip] = tips;
  const fork = told(tree, 'merge-base', 'HEAD', tip);
  const configs = configsOf(tree, options);
  const edited = lib.gitLines(tree, ['diff', '--name-only', 'HEAD', '--', ...configs], { tolerate: true });
  if (!fork || changed(tree, fork, tip, configs).length > 0 || edited.length > 0) return 'the config is another one there or has edits here';
  const intents = intentsOf(tree, ids, options);
  return planMoved(tree, intents, fork, tip) || pieceBrought(tree, intents, tip) || walkVoided(tree, config, base, intents, ids) ||
    moreDoubles(tree, config, options, tip, merge.merged);
}

/** Why the doubles ratchet refuses the landing once folded, or null. It is read here since no gate reads it. */
function moreDoubles(tree, config, options, tip, merged) {
  if (config.doubles === undefined) return null;
  const [before, now] = countDoubles(tree, config, options.config, [tip, merged]);
  return now > before ? `it leaves ${now} files that match doubles.pattern where ${tip} holds ${before}` : null;
}

/**
 * What a landing does about a base that moved: `{ ahead, out }`, with `ahead` the commits it leaves for the gate when it keeps
 * the base it holds, 0 when it folds, and `out` the line that says so, none where no green is at stake.
 */
function heldBase(tree, config, options, { ids, base: read, named }) {
  const folds = { ahead: 0, out: [] };
  const commands = (config.verification && config.verification.integrate) || [];
  if (commands.length === 0) return folds;
  const { runs } = landingRuns(tree, config, read, named);
  const owed = commands.filter(runs);
  const greens = greensIn(tree, config, options.config, owed, readCommit(tree, 'HEAD', config));
  if (greens.size === 0) return folds;
  fetchBase(tree, read);
  const tips = baseRefs(tree, read).filter((ref) => told(tree, 'rev-parse', '--verify', '--quiet', `${ref}^{commit}`) !== null &&
    told(tree, 'merge-base', '--is-ancestor', ref, 'HEAD') === null);
  const merges = tips.map((tip) => autoMerge(tree, 'HEAD', tip));
  // The folded tree is read once for all of them: in a large one that listing is most of what this question costs.
  const kept = merges.map((merge) => (merge ? greensIn(tree, config, options.config, [...greens.keys()], readFolded(tree, config, merge.merged, tips)) : new Map()));
  const voided = new Map([...greens].filter(([command]) => kept.some((standing) => !standing.has(command))));
  if (voided.size === 0) return folds;
  const ahead = Number(lib.git(tree, ['rev-list', '--count', ...tips, '--not', 'HEAD']));
  const own = resolveBase(config, options.intent, tree);
  const why = whyFold(tree, config, { ids, options, base: read, own, owed, greens, tips, merge: merges[0] });
  return why === null ? { ahead, out: [heldLine(read, ahead)] } : { ahead: 0, out: [voidLine(read, ahead, voided, why, merges.every(Boolean))] };
}

module.exports = { heldBase, heldLine };
