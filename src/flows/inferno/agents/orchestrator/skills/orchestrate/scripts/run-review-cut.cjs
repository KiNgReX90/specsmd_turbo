'use strict';

/**
 * How many readers each lens of an item review gets, and which files each of them reads. For an intent planned under the
 * new rules (run-rules.cjs); an older one keeps one reader per lens.
 *
 * One reader of a long change reads all of it past the context in which a model still reads well, and what it missed comes
 * back as a round of its own. So the change is measured, its lines and a tenth of the words of the spec, and past
 * `review.reader_lines` of it (run-config-gates.cjs) each lens gets a reader more, at most four (`readersFor`). A delta is
 * measured as what it reads, the fix, so a small one has one reader again.
 *
 * The change is cut by its files (`cutFiles`). Files that import each other stay with one reader, and so does a test with the
 * file it is named for, since a fault between two files shows to nobody who reads one of them. A group of such files larger
 * than a share goes to one reader whole, and a change that is one group keeps one reader. The imports are read by their
 * words and resolved by path alone, for each language the same way: one missed costs a reader the other side of it, which its
 * copy of the tree still holds, and one too many costs an uneven cut.
 *
 * Each reader of a part writes a file of its own, outside the tree, under the run records of it (`partPath`). What the parts
 * hold becomes the one file of the lens in run-review-parts.cjs.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { reviewReaderLines } = require('./run-config-gates.cjs');
const { EVERY_ROUND } = require('./run-review-lenses.cjs');
const { isNew } = require('./run-rules.cjs');
const { stateDir } = require('./run-state-dir.cjs');
const { isTestFile } = require('./run-test-files.cjs');

/** The most readers one lens of an item gets. */
const MOST = 4;
/** The lenses that are cut: those that read a change. The breaker attacks what the whole item promises. */
const CUT = EVERY_ROUND;
/** The words of a spec that weigh as one line of the change. */
const WORDS_PER_LINE = 10;

// --- where the parts lie -----------------------------------------------------------------------

const partsDir = (tree) => path.join(stateDir(tree), 'review-parts');

/** The name of part `n` of a lens: its copy of the tree and its list of paths carry it, and the first one's are the lens's own. */
const partName = (lens, n) => (n === 1 ? lens : `${lens}-${n}`);

/** The names the parts of a lens may carry. */
const partNames = (lens) => Array.from({ length: MOST }, (_, index) => partName(lens, index + 1));

/** The file the reader of part `n` of `lens` writes for the item, outside the tree. */
const partPath = (tree, itemId, lens, n) => path.join(partsDir(tree), `${itemId}-${lens}-${n}.yaml`);

/** Where the join of a lens notes the parts it was made from (run-review-join.cjs). */
const joinedPath = (tree, itemId, lens) => path.join(partsDir(tree), `${itemId}-${lens}.joined`);

/** Remove what the readers of the item's parts wrote, of every lens that is ever cut, and the note of their join. */
function dropParts(tree, itemId) {
  for (const lens of CUT) {
    for (let n = 1; n <= MOST; n += 1) fs.rmSync(partPath(tree, itemId, lens, n), { force: true });
    fs.rmSync(joinedPath(tree, itemId, lens), { force: true });
  }
}

// --- the measure -----------------------------------------------------------------------------------

/** The lines git counts per file in the output of `--numstat`, added and removed together, none for a binary one. */
const countedIn = (rows) => rows.map((row) => row.split('\t')).filter((row) => row.length === 3)
  .map(([added, removed, file]) => ({ file, lines: (Number(added) || 0) + (Number(removed) || 0) }));

/**
 * The files a reader of `span` reads a change of, each with its changed lines: those of its range on its `paths`, and of a round
 * that reads the folds a hand resolved alone (`context.hand`, run-review-fold.cjs) what the hand made of them. No file of the ledger is one.
 */
function changedIn(tree, context, { start, paths }) {
  if (context.hand) {
    const lines = new Map();
    for (const { sha, files } of context.hand) {
      const rows = lib.gitLines(tree, ['--literal-pathspecs', 'show', '--remerge-diff', '--numstat', '--format=', sha, '--', ...files], { tolerate: true });
      for (const one of [...files.map((file) => ({ file, lines: 0 })), ...countedIn(rows)]) lines.set(one.file, (lines.get(one.file) || 0) + one.lines);
    }
    return [...lines].map(([file, count]) => ({ file, lines: count }));
  }
  const read = lib.owner(paths, tree);
  return countedIn(lib.gitLines(tree, ['diff', '--numstat', '--no-renames', `${start}..HEAD`])).filter(({ file }) => !lib.inLedger(file) && read(file));
}

/** How many readers a lens gets that reads `span`, `{ start, paths }`: one for each `review.reader_lines` begun of its change, `changed`, and its spec. */
function readersFor(tree, context, span, changed = null) {
  const { intent, item, config } = context;
  if (!isNew(intent)) return 1;
  const words = fs.readFileSync(lib.readItemSpec(tree, intent.id, item.id).file, 'utf8').split(/\s+/).filter(Boolean).length;
  const lines = (changed || changedIn(tree, context, span)).reduce((sum, one) => sum + one.lines, 0);
  return Math.min(MOST, Math.max(1, Math.ceil((lines + words / WORDS_PER_LINE) / reviewReaderLines(config))));
}

// --- the cut -----------------------------------------------------------------------------------------

/** A path in quotes behind a word that takes a file: JS, TS, CSS, C, PHP and Ruby. */
const QUOTED = /(?:\b(?:from|import|require|require_relative|require_once|include|include_once)|@(?:use|forward|import)|#\s*include)\s*\(?\s*(?:url\(\s*)?['"<]([^'"<>\n]+)['">]/g;
/** A line of a Go import block. */
const GO_LINE = /^\s*(?:import\s+)?(?:[\w.]+\s+)?"([^"\s]+\/[^"\s]+)"\s*$/gm;
/** A name of parts behind a word that takes one: Python, Java, Kotlin, Scala, C#, Rust and PHP. */
const NAMED = /^\s*(?:pub(?:\([\w:]+\))?\s+)?(from|import|use|using|mod)\s+(?:static\s+)?([\w.:\\]+)(?:\s+import\s+\(?([\w, \t]+))?/gm;
/** What a path of an alias or a crate opens with, which is no folder. */
const ROOTS = new Set(['@', '~', '#', '$lib', 'crate', 'self', 'super', '']);

const stemOf = (file) => file.slice(0, file.length - path.posix.extname(file).length);

/**
 * What `text`, the file `by`, takes of others: `at`, the paths it names from its own folder, `ends`, those it names from a root
 * nobody told us, and `folders`, the packages of Go. Each without its ending.
 */
function takenIn(by, text) {
  const dir = path.posix.dirname(by);
  const [at, ends, folders] = [new Set(), new Set(), new Set()];
  const add = (spec) => {
    const from = path.posix.join(dir, spec);
    at.add(from).add(stemOf(from));
    if (spec.startsWith('.')) return;
    const parts = spec.split('/');
    const named = parts.slice(ROOTS.has(parts[0]) ? 1 : 0).join('/');
    if (named.includes('/')) ends.add(named).add(stemOf(named));
  };
  for (const [all, spec] of text.matchAll(QUOTED)) if (/[./]|require_relative/.test(`${spec}${all}`)) add(spec);
  for (const [, spec] of text.matchAll(GO_LINE)) folders.add(spec);
  for (const [, word, name, more] of text.matchAll(NAMED)) {
    const up = /^\.*/.exec(name)[0].length;
    const parts = name.split(/[.:\\]+/).filter((part) => !ROOTS.has(part));
    const names = [parts, parts.slice(0, -1), ...(more || '').split(',').map((one) => [...parts, one.trim().split(/\s/)[0]])].map((one) => one.join('/')).filter(Boolean);
    for (const one of names) {
      if (up > 0) at.add(path.posix.join(dir, '../'.repeat(up - 1), one));
      else if (word === 'mod') at.add(path.posix.join(dir, one)).add(path.posix.join(stemOf(by), one));
      else if (one.includes('/')) ends.add(one);
      else if (word !== 'using') at.add(path.posix.join(dir, one));
    }
  }
  return { at, ends: [...ends], folders: [...folders] };
}

/** The names a file answers to in an import: with its ending, without it, and its folder where it stands for that. */
const answersTo = (file) => [file, stemOf(file), ...(/^(?:index|mod|__init__)$/.test(stemOf(path.posix.basename(file))) ? [path.posix.dirname(file)] : [])];

/** The name of the file a test is named for, its marks taken off. */
const namedFor = (file) => stemOf(path.posix.basename(file)).replace(/(?:[._-](?:test|tests|spec)|(?<=[a-z0-9])(?:Tests?|IT))$/, '').replace(/^test_/, '');

/** `files` as groups, each of those that import one another or a test and the file it is named for, in the order given. */
function groupsOf(tree, files) {
  const head = files.map((_, index) => index);
  const top = (index) => (head[index] === index ? index : top(head[index]));
  const join = (one, other) => {
    const [first, last] = [top(one), top(other)].sort((a, b) => a - b);
    head[last] = first;
  };
  const names = files.map(({ file }) => answersTo(file));
  const text = ({ file }) => {
    try {
      return fs.readFileSync(path.join(tree, file), 'utf8');
    } catch (error) {
      return ''; // A file somebody moved away since, or a folder git holds as a link, takes nothing of another.
    }
  };
  files.forEach((one, by) => {
    const { at, ends, folders } = takenIn(one.file, text(one));
    const dir = (file) => path.posix.dirname(file);
    files.forEach(({ file }, index) => {
      if (index === by) return;
      const taken = names[index].some((name) => at.has(name) || ends.some((end) => `/${name}`.endsWith(`/${end}`))) ||
        (file.endsWith('.go') && dir(file) !== '.' && folders.some((folder) => `/${folder}`.endsWith(`/${dir(file)}`)));
      if (taken) join(by, index);
    });
    if (!isTestFile(one.file)) return;
    const its = files.map(({ file }, index) => ({ file, index }))
      .filter(({ file }) => !isTestFile(file) && path.posix.extname(file) === path.posix.extname(one.file) && stemOf(path.posix.basename(file)) === namedFor(one.file));
    const beside = its.find(({ file }) => dir(file) === dir(one.file)) || (its.length === 1 ? its[0] : null);
    if (beside) join(by, beside.index);
  });
  return [...new Set(head.map((_, index) => top(index)))].map((first) => files.filter((_, index) => top(index) === first));
}

const weightOf = (files) => files.reduce((sum, { lines }) => sum + Math.max(1, lines), 0);

/**
 * `files`, each `{ file, lines }`, cut for at most `count` readers, as the paths of each: the heaviest group first, into the first
 * part it still fits by an even share, else one of its own, else the lightest. Fewer than `count` where the groups are fewer, or
 * where what is left is under half a share: a reader of its own, who reads the whole spec too, costs more than it takes off another.
 */
function cutFiles(tree, files, count) {
  const share = weightOf(files) / count;
  const parts = [];
  let left = weightOf(files);
  for (const group of groupsOf(tree, files).sort((a, b) => weightOf(b) - weightOf(a))) {
    const into = parts.find((part) => weightOf(part) + weightOf(group) <= share);
    if (into) into.push(...group);
    else if (parts.length < count && left >= share / 2) parts.push([...group]);
    else parts.reduce((least, part) => (weightOf(part) < weightOf(least) ? part : least)).push(...group);
    left -= weightOf(group);
  }
  const place = (one) => files.indexOf(one);
  return parts.map((part) => part.sort((a, b) => place(a) - place(b))).sort((a, b) => place(a[0]) - place(b[0])).map((part) => part.map(({ file }) => file));
}

module.exports = { CUT, MOST, changedIn, cutFiles, dropParts, joinedPath, partName, partNames, partPath, readersFor };
