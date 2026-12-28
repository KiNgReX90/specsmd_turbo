'use strict';

/**
 * Which commits since an item's start put the title of a test in its file and took it out, and whose they are, by their `Item:` trailers
 * (run-test-went.cjs). One without a trailer tells nobody.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { blobAt } = require('./run-test-moves.cjs');
const { held } = require('./run-test-states.cjs');

/** A text with each quote as it is said. */
const spoken = (text) => text.replace(/\\(['"`])/g, '$1');
/** How often a text, as `spoken` gives it, says `title` between quotes. */
const quoted = (text, title) => ['\'', '"', '`'].reduce((sum, quote) => sum + text.split(`${quote}${title}${quote}`).length - 1, 0);

/** Reads through `git` what was committed since `from`, the start of an item, for the proof of the items `items`. */
function commitsOver({ git, from, items }) {
  const [logs, heads] = [new Map(), new Map()];
  const ours = ({ items: ids }) => ids.some((id) => items.includes(id));
  /** The commits since the item's start that changed `file`, the newest first: each the `items` it names, the lines it put in, `came`, and took out, `went`. */
  const commitsOf = (file) => held(logs, file, () => git(['log', '-p', '-U0', '--topo-order', '--no-merges', '--no-follow', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv', '--no-show-signature',
    '--format=%x01%H %(trailers:key=Item,valueonly,unfold,separator=%x20)', `${from}..HEAD`, '--', `:(literal)${file}`]).split(/^(?=\x01)/m).filter(Boolean).map((said) => {
    const [head, ...lines] = said.slice(1).split('\n');
    const [sha, ...ids] = head.split(/[\s,]+/).filter(Boolean);
    return { sha, items: ids, ...Object.fromEntries([['came', '+'], ['went', '-']].map(([way, sign]) => [way, spoken(lines.filter((line) => line.startsWith(sign)).join('\n'))])) };
  }));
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
  return { commitsOf, ours, broughtBy, theirs };
}

module.exports = { commitsOver };
