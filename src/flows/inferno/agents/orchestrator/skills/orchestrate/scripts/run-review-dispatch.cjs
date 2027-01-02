'use strict';

/**
 * The dispatch of one review: the lines that go out to the reader of one lens over an item, and those an
 * intent review shares with it (run-intent-review.cjs).
 *
 * Split from run-review.cjs, which decides what an item owes and records what its readers wrote. What a
 * reader is told of it is said here.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { resolveBase } = require('./run-base.cjs');
const { realAppCall } = require('./run-call.cjs');
const { caseWordsLines } = require('./run-case-words.cjs');
const { criteriaLines } = require('./run-criterion-says.cjs');
const { readerHandle } = require('./run-describe.cjs');
const { readBy, toldKeys, toldLines } = require('./run-answer-read.cjs');
const { resolvedLines } = require('./run-fold-hand.cjs');
const { listLines, staysLines } = require('./run-correction.cjs');
const facts = require('./run-facts.cjs');
const { greenLines } = require('./run-green.cjs');
const { acceptanceCriteria } = require('./run-mutant-coverage.cjs');
const { redPast } = require('./run-prove-owed.cjs');
const { stoppedRanges } = require('./run-red-range.cjs');
const { realAppPaths } = require('./run-real-app.cjs');
const { forkPoint } = require('./run-review-commits.cjs');
const { itemCopy } = require('./run-review-copy.cjs');
const { struckNote } = require('./run-review-cause.cjs');
const { explainLines } = require('./run-review-explain.cjs');
const { handLines } = require('./run-review-fold.cjs');
const { hostActor } = require('./run-review-ladder.cjs');
const { formOf } = require('./run-closed-form.cjs');
const { attempted, brokenAt } = require('./run-review-answer.cjs');
const { breakerBody, standing, takenLines } = require('./run-review-breaker.cjs');
const { listedIn, previousReview } = require('./run-review-delta.cjs');
const { groundLines } = require('./run-review-ground.cjs');
const { toReader } = require('./run-owed-say.cjs');
const { fileOf } = require('./run-review-lenses.cjs');
const { isNew } = require('./run-rules.cjs');
const lens = require('./run-review-quality.cjs');
const { itemStart, readLine } = require('./run-review-read.cjs');
const { excusedLine, goneLine, itemFiles, rangeLines, splitGone } = require('./run-review-span.cjs');
const { removedLines } = require('./run-test-removed.cjs');

/**
 * The lines that reach the reviewer of a review owed, `subject` naming the item or the intent.
 * Every review is a fresh dispatch: a resumed reviewer carries the context of every round before
 * into the next, and a delta review reads the fix and nothing else. `previous` is the review file
 * a delta review answers, the one at `write`, named so the reviewer reads its findings first; a
 * first review has none. `actor` is `quality` for the quality lens, `breaker` for the breaker, and `again` says the review has a
 * print since the last record already (readLine).
 */
function reviewerLines(config, subject, previous, body, actor = 'reviewer', again = false) {
  const { agent, model } = hostActor(actor, config);
  return [`dispatch ${agent}${model ? ` model ${model}` : ''} ${subject}`, ...(previous ? [`  previous ${previous}`] : []), ...body, ...readLine(previous, body, again)];
}

const short = (tree, ref) => lib.git(tree, ['rev-parse', '--short', ref]);

/** Where the item's work starts (run-review-read.cjs): the intent's fork only for an item no signed dispatch names. */
const startOf = (tree, context) => itemStart(tree, context, () => forkPoint(tree, context.config, context.intent));

/** The real-app check a reviewer runs, on a host that names its real-app helpers. */
function realAppLine(tree, config, range, id = null) {
  return realAppPaths(config, path.join(lib.SPECS_DIR, 'config.yaml')).length > 0 ? [`  real-app ${realAppCall(tree, range, id)}`] : [];
}

function itemProof(tree, context) {
  // Required here, not at the top: run-item-proof loads run-intents, which loads run-review and so this file.
  const { proofAtHead } = require('./run-item-proof.cjs');
  return proofAtHead(tree, context.intent.id, context.item.id, context.config);
}

/** The files of the item that hold what it changed, where a test a correction took in stands. */
const changedFiles = (tree, context) => lens.changedPaths(tree, startOf(tree, context), itemFiles(context));

/**
 * The lines on the breaker's tests for the contract reader of a delta. None while no correction was tried since they came on
 * record, as in a reading of the plan alone: what the breaker found stays open then without a reader (`stillOpen`). A
 * correction that came in between a print and its record lies before the last record, and the next reader is told all the same.
 */
function attackLines(tree, context) {
  const { item, rel, qualityRel, breakerRel } = context;
  const found = standing(tree, rel, breakerRel, item.id, { rules: item.rules });
  if (!found || found.findings.length === 0) return [];
  const asked = listedIn([rel, qualityRel].map((file) => previousReview(tree, file)).filter(Boolean));
  return attempted(tree, context, asked, brokenAt(tree, context)) ? takenLines(tree, breakerRel, found, changedFiles(tree, context)) : [];
}

/** The role that reads for each lens (run-review-ladder.cjs). */
const ACTORS = { contract: 'reviewer', quality: 'quality', breaker: 'breaker' };

/**
 * What the reader of one lens reads, from the commit `start`: the `paths` HEAD holds and the ones the range deleted, `gone`, never
 * among the paths the reviewer copies into its files. A lens with a file on record reads `span`, the fix, and names that file as
 * its `previous` one. A first review reads the proof's own diff when one is current, else `span`; the quality lens reading an item
 * for the first time beside a contract delta, as after a review the released flow recorded, reads the whole item from where it starts.
 */
function spanOf(tree, context, which, span, proof) {
  const { item } = context;
  const rel = fileOf(context, which);
  const previous = item.review && fs.existsSync(path.join(tree, rel)) ? rel : null;
  const own = proof.state === 'current' && proof.file && !previous && proof.paths.length > 0;
  const whole = which === 'quality' && !previous && Boolean(item.review);
  const start = own ? proof.from : whole ? startOf(tree, context) : span.from;
  return { start, previous, ...splitGone(tree, start, own ? [...new Set([...proof.paths, ...context.committed])] : whole ? itemFiles(context) : span.paths) };
}

/**
 * The dispatch of one lens and its payload, over what `spanOf` says it reads, or over `context.part` of that, the share of one
 * reader of several (run-review-parts.cjs). A lens that read the item clean reads `context.hand` alone, where the step gives it
 * (run-review-fold.cjs).
 * Each lens gets a copy of the tree at the range's end to read, break and run in, or the one `copyOf`
 * gives, and the intent tree stands in its `write` line alone (run-review-copy.cjs). `proven` holds the green lines of one print.
 * For an intent under the new rules (run-rules.cjs) it says what a finding has to rest on, by the item's closed form, and which lines wait on a run (run-owed-say.cjs),
 * and to the contract reader which combinations of facts no test names (run-facts.cjs).
 * The breaker reads as a lens does and gets its targets and its budget (run-review-breaker.cjs), and nothing that asks a reader to judge.
 */
function lensDispatch(tree, context, which, span, proof) {
  const { intent, item, config, part = null } = context;
  // Before the copy is made: it refuses a host whose writing rules are not there.
  const explain = explainLines(tree, config);
  const quality = which === 'quality';
  const rel = fileOf(context, which);
  const { agent, model } = hostActor(ACTORS[which], config);
  const named = proof.state === 'current' ? proof.file : null;
  const { start, previous, paths, gone } = part || spanOf(tree, context, which, span, proof);
  const mine = part ? part.takes : () => true;
  const first = !part || part.n === 1;
  const range = `${short(tree, start)}..${short(tree, 'HEAD')}`;
  const specFile = lib.readItemSpec(tree, intent.id, item.id).file;
  const spec = path.relative(tree, specFile);
  const brief = path.join(lib.SPECS_DIR, 'intents', intent.id, 'brief.md');
  const name = part ? part.name : which;
  const ranged = rangeLines(tree, context, which, range, paths, gone, name);
  const read = part ? part.whole : paths;
  const base = resolveBase(config, intent, tree);
  const lines = [
    ...ranged.lines,
    ...(part ? part.lines : []),
    ...goneLine(gone),
    ...(previous ? struckNote(item) : []),
    ...staysLines(tree, context, mine),
    ...(previous && context.hand ? handLines(context.hand.map((one) => ({ ...one, files: one.files.filter(mine) })))
      : resolvedLines(tree, start, base, (file) => mine(file) && lib.ownedBy(file, [...read, ...itemFiles(context)], tree))),
  ];
  const copy = context.copyOf ? context.copyOf(which) : itemCopy(tree, context, which, start, read, name);
  // After a red stopped its readers too, so that no file of theirs passes for one of these.
  const again = lens.notedRanges(tree, intent.id, item.id).length > 0 || stoppedRanges(tree, context).length > 0;
  const proven = greenLines(tree, config, start, copy.dir, item.id, context.proven);
  const describe = `${readerHandle(tree, intent.id, item.id, agent)}${part ? ` ${part.n}/${part.of}` : ''}`;
  const payload = { agent, model, describe, green: proven.green, range, previous, paths, paths_file: ranged.file, gone, spec, brief, write: part ? part.file : rel, copy: copy.dir };
  const grounds = isNew(item) ? groundLines({ lens: which, form: formOf(tree, intent.id, item.id) }) : [];
  const write = part ? [copy.line.replace('the tree in the write line', 'the folder in the write line'), `  write ${part.file}`] : [copy.line, `  write ${path.join(tree, rel)}`];
  const owes = toReader(tree, context, which, first);
  const last = [...grounds, ...owes.lines, `  describe ${describe}`, ...write, ...explain];
  if (which === 'breaker') {
    const body = breakerBody(tree, context, { ranged: [...ranged.lines, ...goneLine(gone)], spec, brief, last: [...proven.lines, ...last] });
    return { note: [which, range, undefined, owes.keys, !again], payload: { ...payload, targets: body.targets, attacks: body.budget }, lines: reviewerLines(config, `item ${item.id}`, null, body.lines, which, again) };
  }
  const note = (standards) => [which, range, standards, [...toldKeys(proof), ...owes.keys], !previous && !again];
  if (quality) {
    const body = lens.qualityBody(tree, context, { ranged: lines, read: paths, spec, brief, last: [...toldLines(proof, start, readBy(tree, intent.id, item.id, which), true), ...proven.lines, ...last] });
    return { note: note(body.standards), payload: { ...payload, standards: body.standards, lint: body.lint }, lines: reviewerLines(config, `item ${item.id}`, previous, body.lines, 'quality', again) };
  }
  const attacks = previous ? attackLines(tree, context) : [];
  return {
    note: [...note(), attacks.length > 0], payload: { ...payload, proof: named },
    lines: reviewerLines(config, `item ${item.id}`, previous, [
      ...lines,
      ...(first ? [...listLines(tree, context), ...attacks] : []),
      ...(named ? [`  proof ${named}`, ...excusedLine(proof), ...redPast(tree, context).map((line) => `  ${line}`)] : []),
      ...toldLines(proof, start, readBy(tree, intent.id, item.id, which)),
      ...removedLines(tree, proof, start, mine),
      ...proven.lines,
      ...(first ? [...realAppLine(copy.dir || tree, config, range, item.id), ...caseWordsLines(tree, base, start)] : []),
      `  spec ${spec}`,
      // A first review numbers its mutants and pins by these, and repeats their words (run-criterion-says.cjs).
      ...(item.review ? [] : criteriaLines(acceptanceCriteria(fs.readFileSync(specFile, 'utf8')), part ? part.criteria : undefined)),
      ...facts.toReader(tree, context, { only: part && part.criteria, share: part && paths, range: previous ? read : null, changed: () => changedFiles(tree, context) }),
      `  brief ${brief}`,
      ...last,
    ], 'reviewer', again),
  };
}

module.exports = { changedFiles, itemProof, lensDispatch, realAppLine, reviewerLines, short, spanOf, startOf };
