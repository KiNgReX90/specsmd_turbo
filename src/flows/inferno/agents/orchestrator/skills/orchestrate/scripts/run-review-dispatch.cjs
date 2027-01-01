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
const { groundLines } = require('./run-review-ground.cjs');
const { isNew } = require('./run-rules.cjs');
const lens = require('./run-review-quality.cjs');
const { itemStart, readLine } = require('./run-review-read.cjs');
const { excusedLine, goneLine, itemFiles, rangeLines, splitGone } = require('./run-review-span.cjs');

/**
 * The lines that reach the reviewer of a review owed, `subject` naming the item or the intent.
 * Every review is a fresh dispatch: a resumed reviewer carries the context of every round before
 * into the next, and a delta review reads the fix and nothing else. `previous` is the review file
 * a delta review answers, the one at `write`, named so the reviewer reads its findings first; a
 * first review has none. `actor` is `quality` for the quality lens, and `again` says the review has a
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

/**
 * The dispatch of one lens and its payload. A lens with a file on record reads `span`, the fix,
 * and names that file as its previous one. A first review reads the proof's own diff when one is
 * current, else `span`; the quality lens reading an item for the first time beside a contract
 * delta, as after a review the released flow recorded, reads the whole item from where it starts. A lens that read
 * the item clean reads `context.hand` alone, where the step gives it (run-review-fold.cjs).
 * Each lens gets a copy of the tree at the range's end to read, break and run in, or the one `copyOf`
 * gives, and the intent tree stands in its `write` line alone (run-review-copy.cjs). `proven` holds the green lines of one print.
 * For an intent under the new rules (run-rules.cjs) it says what a finding has to rest on, by the item's closed form.
 */
function lensDispatch(tree, context, which, span, proof) {
  const { intent, item, config } = context;
  // Before the copy is made: it refuses a host whose writing rules are not there.
  const explain = explainLines(tree, config);
  const quality = which === 'quality';
  const rel = quality ? context.qualityRel : context.rel;
  const { agent, model } = hostActor(quality ? 'quality' : 'reviewer', config);
  const named = proof.state === 'current' ? proof.file : null;
  const previous = item.review && fs.existsSync(path.join(tree, rel)) ? rel : null;
  const own = named && !previous && proof.paths.length > 0;
  const whole = quality && !previous && Boolean(item.review);
  const start = own ? proof.from : whole ? startOf(tree, context) : span.from;
  const range = `${short(tree, start)}..${short(tree, 'HEAD')}`;
  // A path the range deleted is gone, never among the paths the reviewer copies into its files.
  const { paths, gone } = splitGone(tree, start, own ? [...new Set([...proof.paths, ...context.committed])] : whole ? itemFiles(context) : span.paths);
  const specFile = lib.readItemSpec(tree, intent.id, item.id).file;
  const spec = path.relative(tree, specFile);
  const brief = path.join(lib.SPECS_DIR, 'intents', intent.id, 'brief.md');
  const ranged = rangeLines(tree, context, which, range, paths, gone);
  const lines = [
    ...ranged.lines,
    ...goneLine(gone),
    ...(previous ? struckNote(item) : []),
    ...staysLines(tree, context),
    ...(previous && context.hand ? handLines(context.hand) : resolvedLines(tree, start, resolveBase(config, intent, tree), [...paths, ...itemFiles(context)])),
  ];
  const copy = context.copyOf ? context.copyOf(which) : itemCopy(tree, context, which, start, paths);
  // After a red stopped its readers too, so that no file of theirs passes for one of these.
  const again = lens.notedRanges(tree, intent.id, item.id).length > 0 || stoppedRanges(tree, context).length > 0;
  const proven = greenLines(tree, config, start, copy.dir, item.id, context.proven);
  const payload = { agent, model, describe: readerHandle(tree, intent.id, item.id, agent), green: proven.green, range, previous, paths, paths_file: ranged.file, gone, spec, brief, write: rel, copy: copy.dir };
  const grounds = isNew(item) ? groundLines({ lens: quality ? 'quality' : 'contract', form: formOf(tree, intent.id, item.id) }) : [];
  const last = [...grounds, `  describe ${payload.describe}`, copy.line, `  write ${path.join(tree, rel)}`, ...explain];
  const note = (standards) => [which, range, standards, toldKeys(proof), !previous && !again];
  if (quality) {
    const body = lens.qualityBody(tree, context, { ranged: lines, read: paths, spec, brief, last: [...toldLines(proof, start, readBy(tree, intent.id, item.id, which), true), ...proven.lines, ...last] });
    return { note: note(body.standards), payload: { ...payload, standards: body.standards, lint: body.lint }, lines: reviewerLines(config, `item ${item.id}`, previous, body.lines, 'quality', again) };
  }
  return {
    note: note(), payload: { ...payload, proof: named },
    lines: reviewerLines(config, `item ${item.id}`, previous, [
      ...lines,
      ...listLines(tree, context),
      ...(named ? [`  proof ${named}`, ...excusedLine(proof), ...redPast(tree, context).map((line) => `  ${line}`)] : []),
      ...toldLines(proof, start, readBy(tree, intent.id, item.id, which)),
      ...proven.lines,
      ...realAppLine(copy.dir || tree, config, range, item.id),
      ...caseWordsLines(tree, resolveBase(config, intent, tree), start),
      `  spec ${spec}`,
      // A first review numbers its mutants and pins by these, and repeats their words (run-criterion-says.cjs).
      ...(item.review ? [] : criteriaLines(acceptanceCriteria(fs.readFileSync(specFile, 'utf8')))),
      `  brief ${brief}`,
      ...last,
    ], 'reviewer', again),
  };
}

module.exports = { itemProof, lensDispatch, realAppLine, reviewerLines, short, startOf };
