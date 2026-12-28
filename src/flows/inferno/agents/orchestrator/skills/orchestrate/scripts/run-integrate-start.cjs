'use strict';

/**
 * Where a landing starts to read what its branch changed: at a base (`--base`, else the intent's own), or at a
 * commit (`--since`). The scoped checks, the doubles count and the case check of `integrate` read the diff from there
 * to HEAD, so a start that holds work of this branch hides it, and the checks that work owes answer SKIP on a landing
 * that completes. A landing therefore reads all its branch changed, or it is refused here, before the fold.
 *
 * On the base branch itself a direct build names its landing by a commit, with either flag, and that one is its own to choose.
 */

const lib = require('./run-lib.cjs');
const dispatch = require('./run-dispatch.cjs');
const { fetchBase, resolveBase } = require('./run-base.cjs');
const { integrateAgainCall } = require('./run-call.cjs');
const { shallowEnd } = require('./run-fold.cjs');
const { newestBase } = require('./run-intent-fold.cjs');
const { branchNamed, commitsPast, intentHere, ownIn, ownLine, ownWork } = require('./run-own-work.cjs');
const { specOwned } = require('./run-review-span.cjs');
const { landingSince, sinceCommit } = require('./run-since.cjs');

const { RunError } = lib;
/** Why a run branch that stands in for its base tells no landing. */
const NO_BASE = 'no config names a base branch and origin names no HEAD';

const told = (tree, ...args) => lib.git(tree, args, { tolerate: true });
const commitAt = (tree, ref) => told(tree, 'rev-parse', '--verify', '--quiet', `${ref}^{commit}`);
const holds = (tree, ref, commit) => told(tree, 'merge-base', '--is-ancestor', commit, ref) !== null;
const short = (tree, sha) => lib.git(tree, ['rev-parse', '--short', sha]);
const refuse = (line) => new RunError(line, 'BAD_ARGS', 1);

/** `name` and origin's branch of that name, where the tree knows them. */
const refsOf = (tree, name) => [name, `origin/${name}`].filter((ref) => commitAt(tree, ref) !== null);

/** Whether the base `own` is none: no config names one, and the branch of an intent or of an item stands in for it. */
const unnamed = (tree, own) => own === lib.currentBranch(tree) && /^inferno-(?:intent|item)\//.test(own);

/** The refs of the base `own`, fetched where the tree knows none of them, and none where no config names a base. */
function baseRefsOf(tree, own) {
  if (unnamed(tree, own)) return [];
  if (refsOf(tree, own).length === 0) fetchBase(tree, own);
  return refsOf(tree, own);
}

/** Whether the base `own` holds the commit `named`, asked again over a fresh fetch: a base left behind its origin knows less than origin does. */
function heldByBase(tree, own, named) {
  const held = () => baseRefsOf(tree, own).some((ref) => holds(tree, ref, named));
  if (held()) return true;
  fetchBase(tree, own);
  return held();
}

/** What to do where this tree cannot say what `own` holds: it knows that base in part, or not at all. */
function unknown(tree, own) {
  if (unnamed(tree, own)) return '. No config names a base branch here: set delivery.base_branch';
  if (baseRefsOf(tree, own).length === 0) return `. This tree knows no ${own}: git fetch origin ${own}:refs/remotes/origin/${own}, or set delivery.base_branch to the base there is`;
  return shallowEnd(tree);
}

/** The refusal of a commit the base `own` does not hold, or, without a `commit`, of this branch by a name of its own. */
function noBase(tree, own, named, commit) {
  const none = unnamed(tree, own);
  const what = none ? `is ${commit ? 'a commit' : 'this branch itself'}, and nothing here names a base branch that holds it` : `is no commit of ${own}`;
  const hidden = holds(tree, commit || refsOf(tree, named)[0], 'HEAD') ? 'this branch changed nothing, so its scoped checks would not run'
    : `what it holds${none ? '' : ` beyond ${own}`} is no change, so the scoped checks of that would not run`;
  return refuse(`--base ${named} ${what}. Read against it ${hidden}. Name ${none ? 'another branch' : `${own}, another branch, or a commit ${own} holds`}${unknown(tree, own)}`);
}

/** The refusal of a branch that holds the work of this one ownIn found, in words that hold for how it is known. */
function holdsOwn(tree, own, named, { commit, as }) {
  const lacks = baseRefsOf(tree, own).length > 0 ? ` that ${own} lacks` : '';
  const which = as === 'line' ? `${short(tree, commit)}, a commit on this branch's own line${lacks}, and no reflog here says that it came from another branch`
    : `${as === 'copy' ? 'a copy of ' : ''}${short(tree, commit)}, work of this branch${lacks}`;
  return refuse(`--base ${named} holds ${which}. Read against it ${as === 'line' ? 'such' : 'that'} work is no change, so its scoped checks would not run. ` +
    `Leave --base out to ${unnamed(tree, own) ? 'run every scoped check' : `read all this branch holds beyond ${own}`}, or name a branch without it${unknown(tree, own)}`);
}

/**
 * The base a landing is read against: the configured one, or what `--base` names, a branch or a commit of the configured base.
 * This branch, a commit of its own and a branch that holds one are refused: read against them its work is no change, so no scoped
 * check of it would run. `head` is where the branch stood before this call folded anything. A name that is no branch is
 * read once, as the commit it stands for when the call is made: a fetch moves FETCH_HEAD, and the fold itself ORIG_HEAD.
 */
function baseOf(tree, config, options, ids, head) {
  const own = resolveBase(config, options.intent, tree);
  const { base: named } = options;
  if (!named || named === own) return own;
  const pinned = commitAt(tree, named);
  fetchBase(tree, named);
  const branch = branchNamed(tree, named);
  if (branch === null) {
    if (pinned === null) throw new RunError(`--base ${named} names no branch and no commit in ${tree}`, 'BAD_REF');
    if (!heldByBase(tree, own, pinned)) throw noBase(tree, own, named, pinned);
    return pinned;
  }
  if (branch === own && !unnamed(tree, own)) return named;
  if (branch === lib.currentBranch(tree)) throw noBase(tree, own, named);
  const mine = ownIn(tree, refsOf(tree, named), baseRefsOf(tree, own), head, ids, options);
  if (mine) throw holdsOwn(tree, own, named, mine);
  return named;
}

/** Where every dispatch of the item `id` on record started, those of a chain it joined with them, or null where the records do not reach back to the first. */
function startsOf(tree, id) {
  try {
    const records = dispatch.currentRecords(tree).filter((record) => dispatch.itemsOf(record).includes(id));
    const heads = records.flatMap((record) => dispatch.lineage(tree, record)).map((record) => record.beforeSnapshot.head_sha);
    return heads.length > 0 ? heads : null;
  } catch (error) {
    if (error instanceof RunError) return null;
    throw error;
  }
}

/** Whether the branch changed a path the item `id` owns between its base at `refs` and `commit`: where no dispatch tells, that is work on it. */
function touches(tree, id, refs, commit, ids, options) {
  const intent = intentHere(tree, ids, options);
  const owned = intent ? specOwned(tree, intent.id, id) : [];
  const fork = refs.length > 0 ? told(tree, 'merge-base', commit, refs[refs.length - 1]) : null;
  return !fork || owned.length === 0 ||
    lib.gitLines(tree, ['diff', '--name-only', '--no-renames', fork, commit]).some((file) => lib.ownedBy(file, owned, tree));
}

/**
 * Where a landing starts to read, `since`, the commit its `--since` names, or null without one. A call that lands items on an
 * intent's branch is refused where the start hides work of the branch, unless it lies before the first dispatch of each item it
 * lands: what those built is then read. An item without a dispatch on record is held to the paths it owns: the start hides no
 * change to one. What a fold brought in hides none, but for the work of an item, which merge-request mode merges from a branch
 * of its own. The base holds every commit a direct build on it can start from.
 */
function sinceOf(tree, config, base, ids, options, since) {
  if (!since) return null;
  const own = resolveBase(config, options.intent, tree);
  const refs = [...new Set([...(base === own ? [] : refsOf(tree, base)), ...baseRefsOf(tree, own)])];
  if (refs.some((ref) => holds(tree, ref, since))) return since;
  const { built } = ownWork(tree, refs, 'HEAD', ids, options);
  /** Whether what `commit` holds beyond the base is work on the item `id` by its own word: an `Item:` trailer, or the item's branch. */
  const named = (id, commit) => commitsPast(tree, [commit], refs).some((one) => one.items.includes(id) || (built.has(id) && built.get(id).has(one.commit)));
  const line = new Set([...ownLine(tree, 'HEAD', refs), ...[...built.values()].flatMap((commits) => [...commits])]);
  const folded = refs.length > 0 && holds(tree, 'HEAD', since) && !commitsPast(tree, [since], refs).some(({ commit }) => line.has(commit));
  if (folded && !ids.some((id) => named(id, since) || touches(tree, id, refs, since, ids, options))) return since;
  const starts = new Map(ids.map((id) => [id, startsOf(tree, id)]));
  /** The first item whose work `commit` may lie in or after, or undefined when it lies before that of each. */
  const late = (commit) => ids.find((id) => (starts.get(id) ? !starts.get(id).every((head) => holds(tree, head, commit)) : touches(tree, id, refs, commit, ids, options)) || named(id, commit));
  const id = late(since);
  if (!id) return since;
  const earliest = (heads) => heads.find((head) => heads.every((other) => holds(tree, other, head)));
  const first = [...starts.values()].flatMap((heads) => heads || []).find((head) => !late(head));
  const began = starts.get(id) && earliest(starts.get(id));
  const why = began ? `may hold work on ${id}, whose first dispatch started at ${short(tree, began)}`
    : `may hold work on ${id}, and no dispatch on record says where that began`;
  throw refuse(`--since ${options.since} ${why}. Read from it, that work is no change, so its scoped checks would not run. ` +
    `${first ? `Give --since ${short(tree, first)}, or leave` : 'Leave'} --since out: ${integrateAgainCall(tree, ids)}`);
}

/**
 * What a landing read against `base`, or from the commit `named`, runs: `landing`, its start on the base branch or at that commit
 * (run-since.cjs), null off the base; `since`, the commit its diff starts at; and `runs`, whether a command of `config` runs.
 *
 * A command with a `finalize_scopes` entry runs only when the branch touched one of its globs. Without it the cargo tree was
 * left out of this list for cost, and an item merged eight broken Rust cases through a green integrate that the next builder
 * found (2026-09-10). On the base branch the merge base is HEAD, so a direct build skipped every scoped check after a commit
 * inside its scope (2026-11-09); with no diff to read there every scoped command runs, as with one git cannot make. So it does
 * where the branch of an intent stands in for a base nobody named: what it pushed is no landing of its own yet.
 * Only committed paths count, so a sibling's uncommitted file never selects a check.
 */
function landingRuns(tree, config, base, named) {
  const start = landingSince(tree, base, named);
  const landing = !named && unnamed(tree, base) ? { ...start, all: true, why: NO_BASE,
    out: [`${NO_BASE}, so nothing tells what this branch changed: every scoped check runs. Set delivery.base_branch`] } : start;
  const since = landing ? landing.ref : told(tree, 'merge-base', 'HEAD', newestBase(tree, base)) || base;
  const scopes = (config.verification && config.verification.finalize_scopes) || {};
  const diff = landing && landing.all ? null : lib.git(tree, ['diff', '--name-only', '--no-renames', since, 'HEAD'], { tolerate: true, names: true });
  const changed = diff === null ? null : diff.split('\n').filter(Boolean);
  return { landing, since, runs: (command) => !scopes[command] || !changed || changed.some((file) => lib.matchesAny(file, scopes[command])) };
}

module.exports = { baseOf, landingRuns, sinceCommit, sinceOf };
