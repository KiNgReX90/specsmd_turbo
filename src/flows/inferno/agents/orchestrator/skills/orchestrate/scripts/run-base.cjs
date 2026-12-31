'use strict';

/**
 * The base branch of an intent, its ledger there, and a tree to work on it.
 *
 * An intent names its base in the ledger (`base_branch`), and that name wins over the config's
 * `delivery.base_branch`, which is the default for an intent that names none. So an intent planned
 * for a release line runs on that line while the host pins its default branch, and the primary
 * checkout stays where the host keeps it: a step that writes to such a base works in a linked
 * worktree detached at `origin/<base>`, pushes what it committed there and removes it again, and
 * never touches the primary's branch or files. The ledger on `origin/<base>` is the one that says
 * whether such an intent is claimed or shipped, since the primary's hears of it at the forward merge.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { archivePaths } = require('./state-archive.cjs');
const { loadState, locateIntents } = require('./state-ledger.cjs');
const { configWith } = require('./run-config-gates.cjs');
const { baseRefs, newestBase } = require('./run-intent-fold.cjs');
const { homeOf } = require('./run-state-dir.cjs');
const { blobs } = require('./run-real-app.cjs');
const { intentOf } = require('./run-worktrees.cjs');

const { RunError } = lib;

/** The live ledger and the archive, as git names them. */
const LEDGERS = [`${lib.SPECS_DIR}/state.yaml`, `${lib.SPECS_DIR}/archive/state.yaml`];

/** The base the ledger of `root` records for intent `id`, live or archived, or null when it names none. */
function recordedBase(root, id) {
  const live = lib.statePath(root);
  for (const file of [live, archivePaths(live).archiveFile].filter((one) => fs.existsSync(one))) {
    const lines = loadState(file);
    const entry = locateIntents(lines).find((one) => one.id === id);
    if (entry) return lib.field(lines, entry, 'base_branch');
  }
  return null;
}

/**
 * The branch an intent merges into: its own record first, then the config's default. `intent` is a
 * ledger entry, or an id the ledger of `root` answers for; without one it is the intent whose run
 * branch `root` stands on, or the tree a side tree stands beside (run-side-tree.cjs), which is on none.
 */
function resolveBase(config, intent, root) {
  const id = intent || intentOf(standsOn(homeOf(root)));
  const own = id && typeof id === 'object' ? id.base_branch : id && recordedBase(root, id);
  if (own) return own;
  const configured = config.delivery && config.delivery.base_branch;
  if (configured) return configured;
  const head = lib.git(root, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], { tolerate: true });
  if (head) return head.replace(/^origin\//, '');
  return lib.currentBranch(root);
}

/** Where a config carries the base a call folded, which no config file can write. */
const FOLDED = Symbol('the base the call folded');

/** `config` for the readers of the intent review, which hold it to the base the call folded: a `--base` outranks both names above. */
const foldedOn = (config, base) => configWith(config, { [FOLDED]: base });

/** The base the intent review of `tree` is read against: the one the call folded, else the intent's own. */
const reviewBase = (config, tree) => (config && config[FOLDED]) || resolveBase(config || {}, null, tree);

/** Take what origin holds of `base`; an origin nobody reaches leaves what the last fetch brought. */
const fetchBase = (root, base) => lib.git(root, ['fetch', '--quiet', 'origin', base], { tolerate: true });

/**
 * What `base` is in this clone once origin is asked: `refs`, the local branch and origin's, and `ahead`, those HEAD does not hold.
 * For the fold (`foldBase` in run-gate.cjs), and for a call that only says that the base moved (run-intent-ahead.cjs).
 */
function baseNow(tree, base) {
  if (lib.git(tree, ['remote'], { tolerate: true })) fetchBase(tree, base);
  const refs = [base, `origin/${base}`].filter((ref) => lib.git(tree, ['rev-parse', '--verify', '--quiet', ref], { tolerate: true }));
  // Neither here nor on origin: its bare name, which git refuses to merge.
  if (refs.length === 0) refs.push(base);
  return { refs, ahead: refs.filter((ref) => lib.git(tree, ['merge-base', '--is-ancestor', ref, 'HEAD'], { tolerate: true }) === null) };
}

/** The entry of intent `id` in the ledgers `base` holds, a taken or shipped one first where local and origin differ, or null. */
function entryOn(root, base, id) {
  const found = baseRefs(root, base).flatMap((ref) => LEDGERS.flatMap((rel) => {
    const text = lib.git(root, ['show', `${ref}:${rel}`], { tolerate: true });
    return text ? lib.readLedger(root, text).intents.filter((entry) => entry.id === id) : [];
  }));
  return found.find((entry) => entry.status !== 'pending') || found[0] || null;
}

/** The branch the checkout `root` stands on, or null outside git and before the first commit, where no other branch can be read. */
function standsOn(root) {
  try {
    return lib.currentBranch(root);
  } catch (error) {
    if (error instanceof RunError) return null;
    throw error;
  }
}

/** Fetch `base` once for all who share `fetched`, the bases of one call. */
function fetchOnce(root, base, fetched) {
  if (!fetched.has(base)) fetchBase(root, base);
  fetched.add(base);
}

/**
 * The entries of `intents`, each as the ledger of its own base holds it: as given for a base the
 * primary checkout stands on, and for one that base's ledger does not know.
 */
function onTheirBases(root, config, intents, fetched = new Set()) {
  const on = standsOn(root);
  if (on === null) return intents;
  return intents.map((intent) => {
    const base = resolveBase(config, intent, root);
    if (base === on) return intent;
    fetchOnce(root, base, fetched);
    return entryOn(root, base, intent.id) || intent;
  });
}

/** The live ledger of `root`, each intent in it as its own base holds it: what says whether one is taken or shipped. */
function ledgerOnBases(root, config, fetched) {
  const ledger = lib.readLedger(root);
  return { ...ledger, intents: onTheirBases(root, config, ledger.intents, fetched) };
}

/** The base of `intent` where a line has to name it: null for the one the config names, which goes without saying. */
function otherBase(config, intent, root) {
  const base = resolveBase(config, intent, root);
  return base === resolveBase(config, {}, root) ? null : base;
}

/** The ledger as the commit `ref` holds it, with its archive's ids as `archived`, or null when it holds none. */
function ledgerAt(root, ref) {
  const [live, archive] = LEDGERS.map((rel) => lib.git(root, ['show', `${ref}:${rel}`], { tolerate: true }));
  if (!live) return null;
  return { ...lib.readLedger(root, live), archived: new Set(archive ? lib.readLedger(root, archive).intents.map((entry) => entry.id) : []) };
}

/** The ledger as `base` holds it, and the reader of its specs (readItemSpec), or null when it holds none. */
function sideOn(root, base) {
  const ref = newestBase(root, base);
  const ledger = ledgerAt(root, ref);
  if (!ledger) return null;
  let specs = null;
  /** Every spec in one read, as `select` asks for those of every open item. */
  const read = (rel) => {
    if (!specs) {
      const files = lib.git(root, ['ls-tree', '-r', '--name-only', '-z', ref, '--', `${lib.SPECS_DIR}/intents`]).split('\0').filter(Boolean);
      specs = new Map(blobs(root, files.map((file) => `${ref}:${file}`)).map(({ file, text }) => [file, { file, content: text }]));
    }
    return specs.get(rel) || null;
  };
  return { ledger, specs: read };
}

/**
 * Where an intent waits for another: on its own base, since its claim reads that ledger and a fold brings its tree no more
 * than that branch holds. Returns what gives an intent's `base`; `ledger` and `specs`, that base's, for heldItems (state-holds.cjs);
 * and `other`, the base where a line has to name it. The files of `root` stand for a base it is on, and for one whose
 * ledger does not know the intent. A claimed intent takes no claim any more, only that fold, so origin's copy of the base stands
 * for it where `root` is behind.
 */
function baseSides(root, config, fetched = new Set()) {
  const on = standsOn(root);
  let files = null;
  const here = () => files || (files = { ledger: lib.readLedger(root), specs: root });
  const known = new Map();
  const sideOf = (base) => {
    if (!known.has(base)) {
      fetchOnce(root, base, fetched);
      known.set(base, sideOn(root, base));
    }
    return known.get(base);
  };
  return (intent) => {
    if (on === null) return { ...here(), base: 'the project', other: null };
    const base = resolveBase(config, intent, root);
    const folds = intent.status === 'in_progress' && newestBase(root, base) !== base;
    const side = base === on && !folds ? null : sideOf(base);
    const knows = side && side.ledger.intents.some((entry) => entry.id === intent.id);
    return { ...(knows ? side : here()), base, other: otherBase(config, intent, root) };
  };
}

/**
 * Where a step that writes to `base` starts: null when the primary checkout stands on it, and it
 * works there, else the commit of `origin/<base>` its own worktree starts at. With no remote to
 * push to, only the primary checkout can carry the work, so it has to stand on the base.
 */
function baseStart(primary, base) {
  const on = lib.currentBranch(primary);
  if (on === base) return null;
  fetchBase(primary, base);
  const start = lib.git(primary, ['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${base}^{commit}`], { tolerate: true });
  if (start) return start;
  throw new RunError(`the primary checkout is on ${on}, not the base branch ${base}, and there is no origin/${base} to work on instead. ` +
    'Switch it back first.', 'NOT_ON_BASE');
}

/** Refuse a ledger write to origin's base while the local base holds commits origin lacks: one of them may be the claim of another session. */
function refuseUnpushed(primary, base) {
  const ahead = Number(lib.git(primary, ['rev-list', '--count', `origin/${base}..refs/heads/${base}`], { tolerate: true }) || '0');
  if (ahead === 0) return;
  throw new RunError(`the local ${base} holds ${ahead} commit(s) origin/${base} does not, and one of them may claim the intent already. ` +
    `Push ${base} first.`, 'BASE_NOT_PUSHED');
}

/**
 * Run `work` on `base` and return what it returns: in the primary checkout without a `start`, else
 * in a worktree of its own detached there, whose commits are pushed to `base` before it goes. A push
 * origin refuses throws, and then nothing `work` did stands anywhere.
 */
function onBase(primary, base, start, work) {
  if (!start) return work(primary);
  const tree = path.join(lib.cacheDir(primary), 'base', `${base.replace(/[^\w.-]/g, '-')}-${lib.stamp()}-${process.pid}`);
  try {
    lib.git(primary, ['worktree', 'add', '--quiet', '--detach', tree, start]);
    const result = work(tree);
    if (lib.git(tree, ['rev-parse', 'HEAD']) !== start) pushed(tree, base);
    return result;
  } finally {
    if (lib.git(primary, ['worktree', 'remove', '--force', tree], { tolerate: true }) === null) {
      fs.rmSync(tree, { recursive: true, force: true });
      lib.git(primary, ['worktree', 'prune'], { tolerate: true });
    }
  }
}

function pushed(tree, base) {
  try {
    lib.git(tree, ['push', '--quiet', 'origin', `HEAD:refs/heads/${base}`]);
  } catch (error) {
    throw new RunError(`${error.message}. origin/${base} took nothing, and nothing was changed here: run the same call again.`, 'PUSH_REFUSED');
  }
}

module.exports = {
  baseNow,
  baseSides, baseStart, fetchBase, foldedOn, ledgerAt, ledgerOnBases, onBase, onTheirBases, otherBase, recordedBase, refuseUnpushed, resolveBase, reviewBase,
};
