'use strict';

/**
 * Which commits since an item's start put the title of a test in its file and took it out, and whose they are, by their `Item:` trailers
 * (run-test-went.cjs). One without a trailer tells nobody.
 *
 * A rebase writes each commit of a branch anew, so git names those from before the item's start among those since. One is left out where a
 * commit from before the start is known that the same person wrote at the same time, for the same items and with the same lines in that file.
 * One that the rebase changed there counts as since the start, and so does each where the old start's history is gone. What the base holds is
 * since the start as well, and what it left is no state to hold the item to, unless it names an item of the proof: by decision, also where the
 * branch stood there between two folds. But what a commit of the branch itself was made on is such a state, whoever brought that.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { blobAt } = require('./run-test-moves.cjs');
const { held } = require('./run-test-states.cjs');

/** A text with each quote as it is said. */
const spoken = (text) => text.replace(/\\(['"`])/g, '$1');
/** How often a text, as `spoken` gives it, says `title` between quotes. */
const quoted = (text, title) => ['\'', '"', '`'].reduce((sum, quote) => sum + text.split(`${quote}${title}${quote}`).length - 1, 0);

/** Reads through `git` what was committed since `from`, the start of an item, for the proof of the items `items`, with the fold `ranges` since (run-fold.cjs). */
function commitsOver({ git, from, items, ranges }) {
  const [logs, heads, once] = [new Map(), new Map(), new Map()];
  const ours = ({ items: ids }) => ids.some((id) => items.includes(id));
  /** The commits of `range` that changed `file`, the newest first: each the `items` it `names`, the commit it was made `on`, who wrote it and when, `by`, the lines it put in, `came`, and took out, `went`. */
  const logOf = (range, file) => git(['log', '-p', '-U0', '--topo-order', '--no-merges', '--no-follow', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv', '--no-show-signature',
    '--format=%x01%H%x02%P%x02%at %an <%ae>%x02%(trailers:key=Item,valueonly,unfold,separator=%x20)', range, '--', `:(literal)${file}`]).split(/^(?=\x01)/m).filter(Boolean).map((said) => {
    const [head, ...lines] = said.slice(1).split('\n');
    const [sha, on, by, names] = head.split('\x02');
    return { sha, on, by, names, items: names.split(/[\s,]+/).filter(Boolean), ...Object.fromEntries([['came', '+'], ['went', '-']].map(([way, sign]) => [way, spoken(lines.filter((line) => line.startsWith(sign)).join('\n'))])) };
  });
  /** The commits from before the start that changed `file` and that the branch holds no more, the oldest first: none where it was not rebased, or where they cannot be read. */
  const leftOf = (file) => {
    try {
      const isRebased = held(once, 'rebased', () => git(['rev-list', '--max-count=1', `HEAD..${from}`]) !== '');
      return isRebased ? logOf(`HEAD..${from}`, file).reverse() : [];
    } catch {
      return [];
    }
  };
  /** The commits since the item's start that changed `file`, the newest first, as `logOf` gives them. */
  const commitsOf = (file) => held(logs, file, () => {
    const [since, left] = [logOf(`${from}..HEAD`, file), leftOf(file)];
    // Of two that are the same the first is the one from before the start: a rebase keeps their order.
    const anew = new Set(since.toReversed().filter((commit) => {
      const at = left.findIndex((was) => ['by', 'names', 'came', 'went'].every((part) => was[part] === commit[part]));
      return at >= 0 && left.splice(at, 1).length > 0;
    }));
    return since.filter((commit) => !anew.has(commit));
  });
  /** The commits that the base holds and the start did not. A landing, and a base that was rewritten since, is none of them: no base holds it. */
  const ofBase = () => held(once, 'base', () => new Set(ranges.filter(({ landing, merge }) => !landing && !merge).flatMap(({ tip }) => git(['rev-list', tip, '--not', from]).split('\n'))));
  /** The commits that left a state to hold the item to, by their hashes: those of `commitsOf` that the base does not hold, each with the one it was made on, and those that name the item. */
  const statesOf = (file) => [...new Set(commitsOf(file).flatMap((commit) => {
    // No merge is among them, so each was made on one commit, or on none.
    if (!ofBase().has(commit.sha)) return [commit.sha, commit.on].filter(Boolean);
    return ours(commit) ? [commit.sha] : [];
  }))];
  /** The last commit that put `title` in `file`, `came`, and those that took it out since, `outs`. */
  const handsOf = (file, title) => {
    const outs = [];
    for (const commit of commitsOf(file)) {
      const more = quoted(commit.came, title) - quoted(commit.went, title);
      if (more > 0) return { outs, came: commit };
      if (more < 0) outs.push(commit);
    }
    return { outs, came: null };
  };
  const inHead = (file, title) => quoted(held(heads, file, () => spoken(blobAt(git, 'HEAD', file))), title) > 0;

  /** Whether the item brought the test `title` in, or the commit that took the test `gone` out. */
  const broughtBy = (gone, title) => {
    if (!inHead(gone.file, title)) return true;
    const { came } = handsOf(gone.file, title);
    return came !== null && (ours(came) || handsOf(gone.file, gone.title).outs.includes(came));
  };
  /** Whether other items took the title of a test out. What HEAD still has, this item took out itself, whoever named the title last. */
  const theirs = ({ file, title }) => {
    const { outs } = handsOf(file, title);
    return !inHead(file, title) && outs.length > 0 && outs.every((commit) => commit.items.length > 0 && !ours(commit));
  };
  return { commitsOf, statesOf, ours, broughtBy, theirs };
}

module.exports = { commitsOver };
