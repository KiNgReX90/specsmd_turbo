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
const { specOwned } = require('./run-review-span.cjs');
const { landingSince, sinceCommit } = require('./run-since.cjs');
const { intentOf } = require('./run-worktrees.cjs');

const { RunError } = lib;

const told = (tree, ...args) => lib.git(tree, args, { tolerate: true });
const commitAt = (tree, ref) => told(tree, 'rev-parse', '--verify', '--quiet', `${ref}^{commit}`);
const holds = (tree, ref, commit) => told(tree, 'merge-base', '--is-ancestor', commit, ref) !== null;
const short = (tree, sha) => lib.git(tree, ['rev-parse', '--short', sha]);
const refuse = (line) => new RunError(line, 'BAD_ARGS', 1);

/** `name` and origin's branch of that name, where the tree knows them. */
const refsOf = (tree, name) => [name, `origin/${name}`].filter((ref) => commitAt(tree, ref) !== null);

/** Whether the base `own` is none: no config names one, and the run branch of an intent stands in for it. */
const unnamed = (tree, own) => own === lib.currentBranch(tree) && intentOf(own) !== null;

/** The refs of the base `own`, fetched where the tree knows none of them, and none where no config names a base. */
function baseRefsOf(tree, own) {
  if (unnamed(tree, own)) return [];
  if (refsOf(tree, own).length === 0) fetchBase(tree, own);
  return refsOf(tree, own);
}

/** The branch `named` is, origin's read by its own name, or null for a commit, a tag and a name git does not know. */
function branchNamed(tree, named) {
  const full = told(tree, 'rev-parse', '--symbolic-full-name', named) || '';
  const [, branch] = /^refs\/(?:heads|remotes\/[^/]+)\/(.+)$/.exec(full) || [];
  if (branch) return branch;
  return !full && told(tree, 'show-ref', '--verify', '--quiet', `refs/remotes/origin/${named}`) !== null ? named : null;
}

/** The commits `tips` hold and `refs` lack, each with the items its `Item:` trailers name. */
function commitsPast(tree, tips, refs) {
  const format = '--format=%H %(trailers:key=Item,valueonly,separator=%x20)';
  return lib.gitLines(tree, ['log', format, ...tips, '--not', ...refs]).map((line) => {
    const [commit, ...items] = line.split(/\s+/).filter(Boolean);
    return { commit, items };
  });
}

/** The branch's own line from `head`, the newest first: its commits and folds since `refs`, and no commit a fold brought in. */
const ownLine = (tree, head, refs) => lib.gitLines(tree, ['rev-list', '--ignore-missing', '--first-parent', head, '--not', ...refs]);

/**
 * What the reflog of `branch` says of where its commits came from: those `made` on it, and the commits it took over
 * whole, at its birth, by a fast-forward or as what a rebase went onto. A branch born from its own copy on origin,
 * and one whose log no longer reaches its birth, says nothing about what it was born with.
 */
function originsOf(tree, branch) {
  const entries = lib.gitLines(tree, ['log', '-g', '--format=%H %gs', `refs/heads/${branch}`], { tolerate: true })
    .map((line) => ({ commit: line.slice(0, line.indexOf(' ')), how: line.slice(line.indexOf(' ') + 1) }));
  const made = new Set();
  const taken = [];
  for (const { commit, how } of entries) {
    const [, onto] = /^(?:rebase|pull) .* onto ([0-9a-f]+)$/.exec(how) || [];
    if (onto) taken.push(onto);
    if (/^(?:merge|pull)\b.*: Fast-forward$/.test(how)) taken.push(commit);
    else if (commit !== onto && !/^(?:branch|reset|clone|fetch)\b/i.test(how)) made.add(commit);
  }
  const birth = entries[entries.length - 1];
  const [, from] = /^branch: Created from (.+)$/.exec(birth ? birth.how : '') || [];
  if (from && from !== branch && !from.endsWith(`/${branch}`)) taken.push(birth.commit);
  return { made, taken };
}

/** The intent this call lands items of, or its tree belongs to, as the ledger has it beside the `others`, or null. */
function intentHere(tree, ids, options) {
  try {
    const { intents } = lib.readLedger(tree);
    const named = options.intent || intentOf(lib.currentBranch(tree));
    const here = intents.find((intent) => (named ? intent.id === named : intent.items.some((item) => ids.includes(item.id))));
    return here ? { ...here, others: intents.filter((intent) => intent !== here) } : null;
  } catch (error) {
    if (error instanceof RunError) return null;
    throw error;
  }
}

/** The ids of that intent that name no item of another one: whom an `Item:` trailer speaks of. */
function itemsHere(tree, ids, options) {
  const { items, others } = intentHere(tree, ids, options) || { items: [], others: [] };
  const theirs = new Set(others.flatMap((intent) => intent.items.map((item) => item.id)));
  return new Set(items.map((item) => item.id).filter((id) => !theirs.has(id)));
}

/**
 * The newest commit of this branch the branch at `tips` holds and the base at `refs` lacks, or null. The branch of an
 * intent ahead holds none: what a fold of it brought in lies off this branch's own line. One that shares commits of
 * that line is a copy of this branch, but for those this branch took over from it. Without a base to say which commits
 * landed, those that name an item say nothing.
 */
function ownIn(tree, tips, refs, head, ids, options) {
  const { made, taken } = originsOf(tree, lib.currentBranch(tree));
  const theirs = commitsPast(tree, tips, refs);
  const items = refs.length > 0 ? itemsHere(tree, ids, options) : new Set();
  const line = new Set(ownLine(tree, head, [...refs, ...taken]));
  const own = theirs.find(({ commit, items: named }) => made.has(commit) || line.has(commit) || named.some((id) => items.has(id)));
  return own ? own.commit : null;
}

/** Whether the base `own` holds the commit `named`, asked again over a fresh fetch: a base left behind its origin knows less than origin does. */
function heldByBase(tree, own, named) {
  const held = () => baseRefsOf(tree, own).some((ref) => holds(tree, ref, named));
  if (held()) return true;
  fetchBase(tree, own);
  return held();
}

/** Why `own` may hold a commit all the same: this tree knows the base in part, or not at all. */
function unknown(tree, own) {
  if (unnamed(tree, own)) return '. No config names a base branch here: set delivery.base_branch';
  if (baseRefsOf(tree, own).length === 0) return `. This tree knows no ${own}: git fetch origin ${own}:refs/remotes/origin/${own}, or set delivery.base_branch to the base there is`;
  return shallowEnd(tree);
}

/**
 * The base a landing is read against: the configured one, or what `--base` names, a branch or a commit of the configured base.
 * This branch, a commit of its own and a branch that holds one are refused: read against them its work is no change, so no scoped
 * check of it would run. `head` is where the branch stood before this call folded anything.
 */
function baseOf(tree, config, options, ids, head) {
  const own = resolveBase(config, options.intent, tree);
  const { base: named } = options;
  if (!named || named === own) return own;
  if (branchNamed(tree, named) !== null || commitAt(tree, named) === null) fetchBase(tree, named);
  const branch = branchNamed(tree, named);
  const current = lib.currentBranch(tree);
  if (branch === own || (branch === null && commitAt(tree, named) === null)) return named;
  if (branch === null ? !heldByBase(tree, own, named) : branch === current) {
    throw refuse(`--base ${named} is no commit of ${own}. Read against it this branch changed nothing, so its scoped checks would not run. ` +
      `Name ${own}, another branch, or a commit ${own} holds${branch === null ? unknown(tree, own) : ''}`);
  }
  if (branch === null) return named;
  const mine = ownIn(tree, refsOf(tree, named), baseRefsOf(tree, own), head, ids, options);
  if (mine) {
    throw refuse(`--base ${named} holds ${short(tree, mine)}, work of this branch that ${own} lacks. Read against it that work is no change, so its scoped checks ` +
      `would not run. Leave --base out to read all this branch changed since ${own}, or name a branch without it${unknown(tree, own)}`);
  }
  return named;
}

/** Where every dispatch of the item `id` on record started, or null where the records do not reach back to its first. */
function startsOf(tree, id) {
  try {
    const records = dispatch.currentRecords(tree).filter((record) => dispatch.itemsOf(record).includes(id));
    const heads = records.flatMap((record) => dispatch.lineage(tree, record)).filter((record) => dispatch.itemsOf(record).includes(id))
      .map((record) => record.beforeSnapshot.head_sha);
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
 * The commit `--since` names, or null without it. A call that lands items on an intent's branch is refused where the
 * start hides work of the branch, unless it lies before the first dispatch of each item it lands: what those built is then read.
 * An item without a dispatch on record is held to the paths it owns: the start hides no change to one.
 */
function sinceOf(tree, config, base, ids, options) {
  if (!options.since) return null;
  const since = sinceCommit(tree, options.since);
  const own = resolveBase(config, options.intent, tree);
  if (ids.length === 0 || (lib.currentBranch(tree) === own && !unnamed(tree, own))) return since;
  const refs = [...new Set([...(base === own ? [] : refsOf(tree, base)), ...baseRefsOf(tree, own)])];
  if (refs.some((ref) => holds(tree, ref, since))) return since;
  const inPast = new Set(commitsPast(tree, [since], refs).map(({ commit }) => commit));
  if (refs.length > 0 && holds(tree, 'HEAD', since) && !ownLine(tree, 'HEAD', refs).some((commit) => inPast.has(commit))) return since;
  const starts = new Map(ids.map((id) => [id, startsOf(tree, id)]));
  /** The first item whose work `commit` may lie in or after, or undefined when it lies before that of each. */
  const late = (commit) => ids.find((id) => (starts.get(id) ? !starts.get(id).every((head) => holds(tree, head, commit)) : touches(tree, id, refs, commit, ids, options)) ||
    commitsPast(tree, [commit], refs).some(({ items }) => items.includes(id)));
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
 * inside its scope (2026-11-09); with no diff to read there every scoped command runs. Only committed paths count, so a
 * sibling's uncommitted file never selects a check.
 */
function landingRuns(tree, config, base, named) {
  const landing = landingSince(tree, base, named);
  const since = landing ? landing.ref : told(tree, 'merge-base', 'HEAD', newestBase(tree, base)) || base;
  const scopes = (config.verification && config.verification.finalize_scopes) || {};
  const changed = landing && landing.all ? null : lib.gitLines(tree, ['diff', '--name-only', '--no-renames', since, 'HEAD'], { tolerate: true });
  return { landing, since, runs: (command) => !scopes[command] || !changed || changed.some((file) => lib.matchesAny(file, scopes[command])) };
}

module.exports = { baseOf, landingRuns, sinceOf };
