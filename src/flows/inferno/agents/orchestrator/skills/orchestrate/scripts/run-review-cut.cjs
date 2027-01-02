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
const { EVERY_ROUND, lensPath } = require('./run-review-lenses.cjs');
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

/** Whether the review file `rel` stands in the tree as no commit holds it: somebody wrote it, and nobody recorded it. */
const isPending = (tree, rel) => fs.existsSync(path.join(tree, rel)) && lib.gitLines(tree, ['status', '--porcelain', '--', rel]).length > 0;

/**
 * Remove what the readers of the item's parts wrote, of every lens that is ever cut, and the note of their join. The note of a
 * joined file that still waits for its record stays, since nothing else tells that file from one a hand put there.
 */
function dropParts(tree, intentId, itemId) {
  for (const lens of CUT) {
    for (let n = 1; n <= MOST; n += 1) fs.rmSync(partPath(tree, itemId, lens, n), { force: true });
    const note = joinedPath(tree, itemId, lens);
    if (fs.existsSync(note) && !isPending(tree, lensPath(intentId, itemId, lens))) fs.rmSync(note);
  }
}

// --- the measure -----------------------------------------------------------------------------------

/**
 * The lines git counts per file in the output of `--numstat -z`, added and removed together, none for a binary one. Each name stands
 * as it is: without `-z` git puts one that holds a quote or a backslash in quotes of its own, and no path matches that.
 */
const countedIn = (out) => new Map((out || '').split('\0').map((row) => /^\s*(\d+|-)\t(\d+|-)\t([^]+)$/.exec(row)).filter(Boolean)
  .map(([, added, removed, file]) => [file, (Number(added) || 0) + (Number(removed) || 0)]));

/**
 * The files a reader of `span` reads a change of, each with its changed lines: those of its range on its `paths`, and of a round
 * that reads the folds a hand resolved alone (`context.hand`, run-review-fold.cjs) what the hand made of them. No file of the ledger is one.
 * Git names them and counts them apart, so one it counts no line of is there all the same, and no reader's share is short of it in silence.
 */
function changedIn(tree, context, { start, paths }) {
  if (context.hand) {
    const lines = new Map();
    for (const { sha, files } of context.hand) {
      const counted = countedIn(lib.git(tree, ['--literal-pathspecs', 'show', '--remerge-diff', '--numstat', '-z', '--format=', sha, '--', ...files], { tolerate: true }));
      for (const file of files) lines.set(file, (lines.get(file) || 0) + (counted.get(file) || 0));
    }
    return [...lines].map(([file, count]) => ({ file, lines: count }));
  }
  const read = lib.owner(paths, tree);
  const changed = (how) => lib.git(tree, ['diff', how, '-z', '--no-renames', `${start}..HEAD`]);
  const counted = countedIn(changed('--numstat'));
  const names = changed('--name-status').split('\0').filter((_, at) => at % 2 === 1);
  return names.filter((file) => !lib.inLedger(file) && read(file)).map((file) => ({ file, lines: counted.get(file) || 0 }));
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

// None of these three reads a stretch of blanks or of one long word twice, so a file a program wrote costs its length and no more.
/** A path in quotes behind a word that takes a file: JS, TS, CSS, C, PHP and Ruby. */
const QUOTED = /(?:\b(?:from|import|require|require_relative|require_once|include|include_once)|@(?:use|forward|import)|#\s{0,9}include)\s{0,40}\(?\s{0,40}(?:url\(\s{0,9})?['"<]([^'"<>\n]+)['">]/g;
/** A line of a Go import block. */
const GO_LINE = /^[ \t]*(?:import[ \t]+)?(?:[\w.]+[ \t]+)?"([^"\s]+)"[ \t\r]*$/gm;
/** A name of parts behind a word that takes one: Python, Java, Kotlin, Scala, C#, Rust and PHP. */
const NAMED = /^[ \t]*(?:pub(?:\([\w:]+\))?[ \t]+)?(from|import|use|using|mod)[ \t]+(?:static[ \t]+)?([\w.:\\]+)(?:[ \t]+import[ \t]+\(?([\w, \t]+))?/gm;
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
  for (const [, spec] of text.matchAll(GO_LINE)) if (spec.includes('/')) folders.add(spec);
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

/** The ends of the path `name`, from each folder on and the whole of it first. */
const endsOf = (name) => name.split('/').map((_, at, parts) => parts.slice(at).join('/'));

/** A list of places by name: `put` adds one, `of` gives those of a name. */
function places() {
  const held = new Map();
  const put = (name, place) => (held.has(name) ? held.get(name).push(place) : held.set(name, [place]));
  return { put, of: (name) => held.get(name) || [] };
}

/**
 * `files` as groups, each of those that import one another or a test and the file it is named for, in the order given. Each name an
 * import gives is looked up, and no file is held against every other: that took twenty seconds a lens on a change of 2,500 files.
 */
function groupsOf(tree, files) {
  const head = files.map((_, index) => index);
  const top = (index) => {
    let at = index;
    while (head[at] !== at) at = head[at] = head[head[at]];
    return at;
  };
  const join = (one, other) => {
    const [first, last] = [top(one), top(other)].sort((a, b) => a - b);
    head[last] = first;
  };
  const dir = (file) => path.posix.dirname(file);
  const kin = (file, stem) => `${stem}${path.posix.extname(file)}`;
  const [byName, byEnd, byFolder, byStem] = [places(), places(), places(), places()];
  files.forEach(({ file }, index) => {
    for (const name of answersTo(file)) {
      byName.put(name, index);
      for (const end of endsOf(name)) byEnd.put(end, index);
    }
    if (file.endsWith('.go') && dir(file) !== '.') byFolder.put(dir(file), index);
    if (!isTestFile(file)) byStem.put(kin(file, stemOf(path.posix.basename(file))), index);
  });
  const text = ({ file }) => {
    try {
      return fs.readFileSync(path.join(tree, file), 'utf8');
    } catch (error) {
      return ''; // A file somebody moved away since, or a folder git holds as a link, takes nothing of another.
    }
  };
  files.forEach((one, by) => {
    const { at, ends, folders } = takenIn(one.file, text(one));
    const taken = [...[...at].flatMap(byName.of), ...ends.flatMap(byEnd.of), ...folders.flatMap((folder) => endsOf(folder).flatMap(byFolder.of))];
    for (const index of taken) join(by, index);
    if (!isTestFile(one.file)) return;
    const its = byStem.of(kin(one.file, namedFor(one.file)));
    const beside = its.find((index) => dir(files[index].file) === dir(one.file)) ?? (its.length === 1 ? its[0] : null);
    if (beside !== null) join(by, beside);
  });
  const groups = new Map();
  files.forEach((one, index) => (top(index) === index ? groups.set(index, [one]) : groups.get(top(index)).push(one)));
  return [...groups.values()];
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
  for (const { group, weight } of groupsOf(tree, files).map((one) => ({ group: one, weight: weightOf(one) })).sort((a, b) => b.weight - a.weight)) {
    let into = parts.find((part) => part.weight + weight <= share);
    if (!into && parts.length < count && left >= share / 2) parts.push(into = { files: [], weight: 0 });
    into = into || parts.reduce((least, part) => (part.weight < least.weight ? part : least));
    for (const one of group) into.files.push(one);
    into.weight += weight;
    left -= weight;
  }
  const place = new Map(files.map((one, index) => [one, index]));
  return parts.map((part) => part.files.sort((a, b) => place.get(a) - place.get(b))).sort((a, b) => place.get(a[0]) - place.get(b[0])).map((part) => part.map(({ file }) => file));
}

module.exports = { CUT, MOST, changedIn, cutFiles, dropParts, isPending, joinedPath, partName, partNames, partPath, readersFor };
