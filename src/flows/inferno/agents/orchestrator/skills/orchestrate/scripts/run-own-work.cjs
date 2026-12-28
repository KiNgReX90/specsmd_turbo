'use strict';

/**
 * Whose the commits are that a branch holds beyond its base. They are this branch's work where a record tells so: a reflog
 * that saw them made here, an `Item:` trailer that names an item of its intent, or the branch such an item was built on,
 * `inferno-item/<intent>/<item>`. They are another branch's where the reflog saw this one take them over whole: at its
 * birth, by a fast-forward, a rebase or a reset onto that branch. A commit on this branch's own line of which nothing tells
 * may be either: a reflog lives in one clone, and git drops its entries in time.
 *
 * run-integrate-start.cjs holds the start of a landing to it.
 */

const lib = require('./run-lib.cjs');
const { ITEM_BRANCH } = require('./run-landing.cjs');
const { intentOf } = require('./run-worktrees.cjs');

const { RunError } = lib;

const told = (tree, ...args) => lib.git(tree, args, { tolerate: true });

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

/** Where the branches lie that the items of the intent `id` are built on. */
const folderOf = (id) => `${ITEM_BRANCH}${id}/`;
/** Whether `name`, here or on a remote, is a run branch of the intent `id` or the branch of an item of it. */
const sameIntent = (name, id) => name.includes(folderOf(id)) || intentOf(name.replace(/^.*(?=inferno-intent\/)/, '')) === id;

/**
 * What the reflog of `branch` says of where its commits came from: those `made` on it, `picked` those among them that a
 * cherry-pick brought; `taken`, the commits it took over whole; and `gained`, what a reset to another branch brought that it
 * did not hold before. What came from the branch's own copy on origin, or from one of the same `intent`, came from no other
 * branch. One born from such a branch, and one whose log no longer reaches its birth, says nothing about what it was born with.
 */
function originsOf(tree, branch, intent) {
  const entries = lib.gitLines(tree, ['log', '-g', '--format=%H %gs', `refs/heads/${branch}`], { tolerate: true })
    .map((line) => ({ commit: line.slice(0, line.indexOf(' ')), how: line.slice(line.indexOf(' ') + 1) }));
  const [made, picked, gained, taken] = [new Set(), new Set(), new Set(), []];
  const other = (name) => name !== branch && !name.endsWith(`/${branch}`) && !(intent && sameIntent(name, intent.id));
  /** What a fold read, by its entry: the name `merge` gives, or `pull` after its remote, else the upstream. A rebase gives none. */
  const source = (how) => {
    const [verb, ...words] = how.replace(/(?: \(\w+\))?: .*$/, '').split(' ').filter((word) => !word.startsWith('-'));
    if (verb === 'merge') return words[0];
    return verb === 'pull' ? words[1] || branchNamed(tree, `${branch}@{upstream}`) || branch : '';
  };
  entries.forEach(({ commit, how }, index) => {
    const [, onto] = /^(?:rebase|pull) .* onto ([0-9a-f]+)$/.exec(how) || [];
    const forward = /^(?:merge|pull)\b.*: Fast-forward$/.test(how);
    if ((onto || forward) && other(source(how))) taken.push(onto || commit);
    if (!forward && commit !== onto && !/^(?:$|(?:branch|reset|clone|fetch)\b)/i.test(how)) made.add(commit);
    if (/^cherry-pick:/.test(how)) picked.add(commit);
    const to = /^(?:reset: moving|branch: Reset) to (.+)$/.exec(how);
    if (!to || !other(branchNamed(tree, to[1]) || branch)) return;
    const before = entries.slice(index + 1, index + 2).map((entry) => entry.commit);
    for (const one of lib.gitLines(tree, ['rev-list', commit, '--not', ...before], { tolerate: true })) gained.add(one);
  });
  const birth = entries[entries.length - 1];
  const [, from] = /^branch: Created from (.+)$/.exec(birth ? birth.how : '') || [];
  if (from && other(from)) taken.push(birth.commit);
  return { made, picked, taken, gained };
}

/** The intent this call lands items of, or its tree belongs to, as the ledger has it beside the `others`, or null: a host may keep no ledger. */
function intentHere(tree, ids, options) {
  try {
    const { intents } = lib.readLedger(tree);
    const named = options.intent || intentOf(lib.currentBranch(tree));
    const here = intents.find((intent) => (named ? intent.id === named : intent.items.some((item) => ids.includes(item.id))));
    return here ? { ...here, others: intents.filter((intent) => intent !== here) } : null;
  } catch (error) {
    if (error instanceof RunError || error.code === 'STATE_MISSING') return null;
    throw error;
  }
}

/** The ids of `intent` that name no item of another one: whom an `Item:` trailer speaks of. */
function itemsOf(intent) {
  const theirs = new Set(intent.others.flatMap((other) => other.items.map((item) => item.id)));
  return new Set(intent.items.map((item) => item.id).filter((id) => !theirs.has(id)));
}

/**
 * The work of this branch beyond the base at `refs`, up to `head`: `made`, what a reflog saw made on it or on an item's branch,
 * and `picked` of those; `built`, by the name of each item's branch, what that one holds on its own line and took over from
 * none; `items`, whose trailers speak of it; and `line`, what lies on its own line and came from no other branch by its reflog.
 */
function ownWork(tree, refs, head, ids, options) {
  const intent = intentHere(tree, ids, options);
  const folder = intent && folderOf(intent.id);
  const here = originsOf(tree, lib.currentBranch(tree), intent);
  const [made, picked, built] = [new Set(here.made), new Set(here.picked), new Map()];
  const lineOf = (tip, from) => ownLine(tree, tip, [...refs, ...from.flatMap(({ taken }) => taken)]).filter((commit) => !from.some(({ gained }) => gained.has(commit)));
  for (const ref of folder ? lib.gitLines(tree, ['for-each-ref', '--format=%(refname)', `refs/heads/${folder}`, `refs/remotes/origin/${folder}`]) : []) {
    const branch = ref.replace(/^refs\/(?:heads|remotes\/origin)\//, '');
    const from = originsOf(tree, branch, intent);
    // With no commit to stop at, its line runs to the first of the repository and says nothing.
    const bounded = refs.length + here.taken.length + from.taken.length > 0;
    const name = branch.slice(folder.length);
    built.set(name, new Set([...(built.get(name) || []), ...from.made, ...(bounded ? lineOf(ref, [here, from]) : [])]));
    from.made.forEach((commit) => made.add(commit));
    from.picked.forEach((commit) => picked.add(commit));
  }
  return { made, picked, built, items: intent ? itemsOf(intent) : new Set(), line: new Set(lineOf(head, [here])) };
}

/** The newest commit of `own` below `head` whose change a commit of `tips` beyond `refs` makes under another sha, by git's own test of patches, or null. An empty commit makes none. */
function copiedIn(tree, tips, refs, head, own) {
  for (const tip of tips) {
    const marked = lib.gitLines(tree, ['rev-list', '--cherry-mark', `${tip}...${head}`, '--not', ...refs, '--', '.']);
    const copied = marked.filter((line) => line.startsWith('=')).map((line) => line.slice(1)).find((commit) => own.has(commit));
    if (copied) return copied;
  }
  return null;
}

/**
 * The newest work of this branch the branch at `tips` holds and the base at `refs` lacks, as `{ commit, as }`, or null. `as` says how
 * that is known: `work`, by a record; `line`, since it is on this branch's own line and nothing tells that it came from elsewhere;
 * `copy`, since that branch holds it under another sha. The branch of an intent ahead holds none: what a fold of it brought in lies
 * off that line. A commit this branch picked from it is that one's. Without a base to say which commits landed, those that name an item say nothing.
 */
function ownIn(tree, tips, refs, head, ids, options) {
  const { made, picked, built, items, line } = ownWork(tree, refs, head, ids, options);
  const theirs = commitsPast(tree, tips, refs);
  const known = (commit) => made.has(commit) || [...built.values()].some((commits) => commits.has(commit));
  const work = theirs.find(({ commit, items: named }) => known(commit) || (refs.length > 0 && named.some((id) => items.has(id))));
  if (work) return { commit: work.commit, as: 'work' };
  const unsure = theirs.find(({ commit }) => line.has(commit));
  if (unsure) return { commit: unsure.commit, as: 'line' };
  const copied = copiedIn(tree, tips, refs, head, new Set([...made].filter((commit) => !picked.has(commit))));
  return copied ? { commit: copied, as: 'copy' } : null;
}

module.exports = { branchNamed, commitsPast, intentHere, ownIn, ownLine, ownWork };
