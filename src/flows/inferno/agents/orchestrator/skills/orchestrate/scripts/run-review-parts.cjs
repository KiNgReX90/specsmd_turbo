'use strict';

/**
 * A large item gets more than one reader per lens, each over a part of its change, and they write one file together.
 *
 * run-review-cut.cjs says how many readers a lens gets and which files go to which. Here each of them gets a dispatch of its own
 * (`lensDispatches`): the whole spec and the whole range, its own share of the paths, a copy of the tree of its own, and a file of
 * its own to write, outside the tree. What is asked once of a lens goes to the first reader alone: the host's lint commands, the
 * real-app walk, the closed-list test. What names a file goes to the reader of that file: a fold, a line a sweep left standing, an
 * earlier finding, and a criterion, which goes where its test is. So one criterion gets one mutant over all the parts.
 *
 * What each reader got is noted under `parts` beside the range its lens was printed over (noteDispatched in
 * run-review-quality.cjs), with the review on record it went out `at`. The next review call joins what they wrote into the one file of the lens (run-review-join.cjs), and from
 * there on the lens is one: its mutants run, its findings go out and its record stands as with one reader.
 *
 * A delta is measured and cut by the fix it reads, so a small one has one reader again. The breaker is never cut, and neither is
 * the review of an intent planned before the rule.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { acceptanceCriteria } = require('./run-mutant-coverage.cjs');
const { CUT, changedIn, cutFiles, partName, partPath, readersFor, readingOf } = require('./run-review-cut.cjs');
const { previousReview } = require('./run-review-delta.cjs');
const { lensDispatch, spanOf } = require('./run-review-dispatch.cjs');
const { isMap } = require('./run-review-file.cjs');
const { dropEarlier, joinParts, partwise, readersOf } = require('./run-review-join.cjs');
const { oneMessage } = require('./run-review-quality.cjs');
const { heldAt } = require('./run-review-span.cjs');
const { isNew } = require('./run-rules.cjs');
const { isTestFile } = require('./run-test-files.cjs');

/** Whether `text` names the path `name`, and no longer one that holds it. */
function namesPath(text, name) {
  for (let at = text.indexOf(name); at !== -1; at = text.indexOf(name, at + 1)) {
    if (!/[\w./@-]$/.test(text.slice(0, at).replace(/\.\/$/, '')) && !/^(?:[\w/-]|\.\w)/.test(text.slice(at + name.length))) return true;
  }
  return false;
}

/** The index in `parts`, the files of each, of the one that holds the test file `text` names, else another file it names, else the first. */
function holderOf(text, parts) {
  const named = (file) => namesPath(text, file) || namesPath(text, file.slice(file.lastIndexOf('/') + 1));
  const tests = parts.findIndex((files) => files.some((file) => isTestFile(file) && named(file)));
  return Math.max(0, tests === -1 ? parts.findIndex((files) => files.some(named)) : tests);
}

/** What part `n` of `of` is told of its share, under the range line: what is its own, and what is another reader's. */
function shareLines(which, { n, of, criteria, answers }) {
  const rest = n === 1 ? 'one that names no file of the change is yours too' : 'one that names no file of the change is part 1\'s';
  return [
    `  part ${n} of ${of} of the ${which} lens: the paths above are your share, and other readers read the rest of the change beside you. Read the whole spec. Judge your share, ` +
      `also where it meets the rest, and list its paths alone under files. An Edge Cases row or a Test Plan line goes with the file it names, and ${rest}`,
    ...(criteria === null ? [] : [criteria.length > 0 ? `  criteria ${criteria.join(', ')}: a mutant or a pin of yours is for ${criteria.length > 1 ? 'these' : 'this one'} alone, and every other criterion is another part's`
      : '  criteria none: propose no mutant and no pin, since each criterion is another part\'s']),
    ...(answers === null ? [] : [answers.length > 0 ? `  answers the earlier findings at ${answers.join(', ')}; what the previous review found elsewhere is another part's`
      : '  answers no earlier finding: each one of the previous review is another part\'s']),
  ];
}

/** What one lens of an item reads over `span`, as `spanOf` says it, and the files it reads a change of, each with its lines. */
function measured(tree, context, which, span, proof) {
  const read = spanOf(tree, context, which, span, proof);
  return { read, changed: changedIn(tree, { ...context, hand: read.previous ? context.hand : null }, { start: read.start, paths: [...read.paths, ...read.gone] }) };
}

/** The parts of one lens of an item over `span`, each as `lensDispatch` takes it under `context.part`, none where the lens has one reader. */
function partsOf(tree, context, which, span, proof) {
  const { intent, item } = context;
  if (!CUT.includes(which) || !isNew(intent)) return [];
  const { read, changed } = measured(tree, context, which, span, proof);
  const count = readersFor(tree, context, read, changed);
  if (count < 2) return [];
  const stands = new Set(heldAt(tree, 'HEAD', changed.map(({ file }) => file)));
  const shares = cutFiles(tree, changed.filter(({ file }) => stands.has(file)), count);
  if (shares.length < 2) return [];
  const linesIn = (files) => changed.filter(({ file }) => files.includes(file)).reduce((sum, { lines }) => sum + lines, 0);
  const lightest = shares.reduce((least, files, index) => (linesIn(files) < linesIn(shares[least]) ? index : least), 0);
  const gone = [...new Set([...read.gone, ...changed.map(({ file }) => file).filter((file) => !stands.has(file))])];
  // A folder or a glob the item owns stands for the files it changed there, which the cut names. What the range left as it was goes to the first.
  const cut = new Set(shares.flat());
  const left = read.paths.filter((entry) => !cut.has(entry) && ![...cut].some((file) => lib.ownedBy(file, [entry], tree)));
  const own = shares.map((files, index) => ({ paths: index === 0 ? [...files, ...left] : files, gone: index === lightest ? gone : [] }));
  const holds = own.map(({ paths, gone: dropped }) => [...paths, ...dropped]);
  const at = (file) => Math.max(0, holds.findIndex((files) => files.includes(file)));
  const texts = which === 'contract' ? acceptanceCriteria(fs.readFileSync(lib.readItemSpec(tree, intent.id, item.id).file, 'utf8')) : null;
  const earlier = read.previous ? ((previousReview(tree, read.previous) || {}).findings || []).filter((one) => isMap(one) && one.mutant === undefined) : null;
  return own.map((files, index) => {
    const part = {
      n: index + 1, of: own.length, name: partName(which, index + 1), file: partPath(tree, item.id, which, index + 1),
      start: read.start, previous: read.previous, whole: read.paths, ...files,
      takes: (file) => at(file) === index,
      criteria: texts && texts.map((text, number) => [holderOf(text, holds), number + 1]).filter(([holder]) => holder === index).map(([, number]) => number),
      answers: earlier && earlier.filter(({ file }) => at(file) === index).map(({ file, line }) => `${file}:${line}`),
    };
    return { ...part, lines: shareLines(which, part) };
  });
}

/**
 * The dispatches of `lenses` over `span`, one of each lens or one per part of it, each lens with its `lines`, its `payload`, its one
 * `note` and how many `readers` it has. What the readers of an earlier print wrote of a part goes first.
 */
function lensDispatches(tree, context, lenses, span, proof) {
  if (isNew(context.intent)) dropEarlier(tree, context);
  return lenses.map((which) => {
    const parts = partsOf(tree, context, which, span, proof);
    if (parts.length === 0) return { ...lensDispatch(tree, context, which, span, proof), readers: 1 };
    fs.mkdirSync(path.dirname(parts[0].file), { recursive: true });
    const sent = parts.map((part) => lensDispatch(tree, { ...context, part }, which, span, proof));
    const noted = sent.map(({ lines, payload, note }, index) => {
      const { name, paths, gone, criteria } = parts[index];
      return { name, paths, gone, criteria, standards: note[2], copy: payload.copy, lines, at: context.item.review_commit || null };
    });
    const [lens, range, standards, told, bare, attacks] = sent[0].note;
    const all = standards && [...new Set(sent.flatMap(({ note }) => note[2]))];
    return {
      lines: sent.flatMap(({ lines }) => lines), readers: parts.length, note: [lens, range, all, told, bare, attacks, noted],
      payload: { ...sent[0].payload, ...(all ? { standards: all } : {}), paths: parts.flatMap(({ paths }) => paths), gone: parts.flatMap(({ gone }) => gone), parts: sent.map(({ payload }) => payload) },
    };
  });
}

/** The line under the dispatches of a print, one of each of `lenses` as `lensDispatches` gives it: they go out together, and how the record names their readers. */
function sentTogether(sent, lenses) {
  if (sent.every(({ readers }) => readers === 1)) return sent.length > 1 ? [oneMessage(lenses)] : [];
  const many = sent.reduce((sum, { readers }) => sum + readers, 0);
  return [`send all ${many} dispatches in one message: the readers of one lens each read a part of the change, beside those of the others, and each writes its own file. ` +
    'The review call joins them. Name the ids of the readers of one lens in the order of their parts, with a comma between'];
}

/** Whether a lens that reads `delta`, as `review` gathers it (run-review-items.cjs), gets more than one reader for the item, a first review by its `proof`. */
const cutDelta = (tree, { context, lenses, ...span }, proof = { state: 'none', paths: [] }) => lenses.some((which) => partsOf(tree, context, which, span, proof).length > 0);

/** The lines one reader of the lens `which` has to read for the item of `delta`, as `cutDelta` takes it: its change and its spec (run-review-cut.cjs). */
const readingFor = (tree, { context, lenses, ...span }, which, proof = { state: 'none', paths: [] }) => readingOf(tree, context, measured(tree, context, which, span, proof).changed);

/** The name of each reader `lensDispatches` sends, which its copy is named by. */
const readerNames = (tree, context, lenses, span, proof) => lenses.flatMap((which) => {
  const parts = partsOf(tree, context, which, span, proof);
  return parts.length > 0 ? parts.map(({ name }) => name) : [which];
});

module.exports = { cutDelta, cutFiles, joinParts, lensDispatches, partPath, partwise, readerNames, readersFor, readingFor, readersOf, sentTogether };
