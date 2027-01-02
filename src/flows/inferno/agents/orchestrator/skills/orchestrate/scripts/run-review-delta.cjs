'use strict';

/**
 * The rule a delta review is held to when its file is recorded (P2 of the improvement plan): it
 * reads the fix and nothing else.
 *
 * A review file is a delta when HEAD holds a recorded version of it, one that carries the commit
 * its review read. The range is `git diff --name-only <that commit>..HEAD`, which is the fix,
 * because INFERNO commits every correction, and with it the files a merge in that range left to a
 * person (`rangeFiles`). Each finding of the file being recorded is one of:
 *
 * - The runner's: it carries `mutant`, and the runner writes it again while that mutant survives.
 *   It is left alone.
 * - An earlier one: the previous review held a finding, not the runner's, with the same
 *   `criterion`, `file`, `evidence` and `fix` (and `owner` in an intent review): what is wrong and
 *   where. It may come back whatever its severity and wherever it sits. `line` is not compared,
 *   since a fix moves lines, nor `severity`, since a still open finding may weigh otherwise after
 *   the fix, and `repeat` is a marker, not part of the finding.
 * - A new one: a `blocker` or a `major`, on a file the range lists, or on the brief or an item spec
 *   of the intent (planFile): what the spec says of the lines the fix changed is the delta's to
 *   judge, whether the range changed the spec or not. So is a test the print gives with an answer, to be
 *   compared with what stands now, and a test of the breaker the print asks for, on the file of its finding
 *   (`comparedFiles` in run-answer-read.cjs). Never a new `minor`, and never one on any
 *   other file the fix did not change.
 *
 * Only a file being recorded is held to this. A review already on record, of the released flow
 * or a delta recorded before this rule, is never read through it.
 *
 * An item's delta review may put a new mutant where that fix worked, and nowhere else
 * (`correctedLines`): on a line the range changed, or on the line a finding of the previous review
 * names, since a fix may answer a finding with a test alone.
 */

const path = require('path');

const lib = require('./run-lib.cjs');
const { carried, handFolds, hunksOf } = require('./run-fold.cjs');
const { parseAddedLines } = require('./run-test-files.cjs');

/** The fields that make a finding the one an earlier review held, per kind of review. */
const SAME_ITEM = ['criterion', 'file', 'evidence', 'fix'];
const SAME_INTENT = [...SAME_ITEM, 'owner'];

const isMap = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value) => (typeof value === 'string' ? value.trim() : '');

/** The recorded version of `rel` at HEAD, or null when there is none or it names no commit. */
function previousReview(tree, rel) {
  const body = lib.git(tree, ['show', `HEAD:${rel.split(path.sep).join('/')}`], { tolerate: true });
  if (body === null) return null;
  let doc;
  try {
    doc = lib.parseYaml(body);
  } catch (error) {
    return null;
  }
  return isMap(doc) && typeof doc.commit === 'string' && doc.commit.trim() !== '' ? doc : null;
}

/**
 * Whether `file` is the brief or an item spec of the intent whose review file is `rel`: the only
 * ledger files a finding asks to change. The ledger itself and the review files are none, since every
 * record changes them.
 */
function planFile(rel, file) {
  const dir = rel.split(path.sep).join('/').replace(/\/(reviews\/.*|review\.yaml)$/, '');
  return file === `${dir}/brief.md` || (path.posix.dirname(file) === `${dir}/work-items` && file.endsWith('.md'));
}

/**
 * The files the review files `docs` ask to be read again: those each lists and those its findings
 * name. A reviewer reads more than the range, so a correction may belong in a file no list holds.
 */
function listedIn(docs) {
  const listOf = (value) => (Array.isArray(value) ? value : []);
  const named = docs.flatMap((doc) => [...listOf(doc.files), ...listOf(doc.findings).map((finding) => isMap(finding) && finding.file)]);
  return [...new Set(named.filter((file) => typeof file === 'string').map((file) => path.posix.normalize(file)))];
}

/**
 * The files the range changed, or null when the commit the previous review read is not in this history. A file
 * a merge in the range left to a person is one of them, also where the resolution kept our side whole
 * and the diff shows nothing: what it dropped is a change (run-fold-hand.cjs).
 */
function rangeFiles(tree, commit) {
  if (lib.git(tree, ['rev-parse', '--verify', '--quiet', `${commit}^{commit}`], { tolerate: true }) === null) return null;
  const changed = lib.gitLines(tree, ['diff', '--name-only', `${commit}..HEAD`]);
  return [...new Set([...changed, ...handFolds(tree, commit).flatMap(({ files }) => files)])];
}

/** Whether two findings are one: each field of `same` holds the same text in both. */
const sameFinding = (same) => (a, b) => same.every((key) => text(a[key]) === text(b[key]));

/** Whether a finding is one its reviewer wrote in `previous`, the recorded review or null for none, by the fields `same`. */
function heldIn(previous, same) {
  const earlier = (previous && Array.isArray(previous.findings) ? previous.findings : []).filter((one) => isMap(one) && one.mutant === undefined);
  return (finding) => earlier.some((one) => sameFinding(same)(one, finding));
}

/**
 * What is wrong with the findings of the review file `rel` as a delta, or null when nothing is or
 * it is no delta. `findings` are the entries the schema already checked; `same` names the fields
 * compared. The problem names the first finding that breaks the rule. `notes` says the file may hold
 * notes (run-review-notes.cjs), so what may be no finding goes there and is not lost.
 */
function deltaProblem(tree, rel, findings, same, notes = false) {
  const previous = previousReview(tree, rel);
  if (!previous) return null;
  const held = heldIn(previous, same);
  const verbatim = `repeat an earlier finding verbatim, its ${same.join(', ')} as the previous review wrote them`;
  const instead = notes ? 'or write it under notes, with its harm' : 'or drop it';
  let range;
  for (const [index, finding] of findings.entries()) {
    if (finding.mutant !== undefined || held(finding)) continue;
    const at = `findings entry ${index + 1}`;
    if (finding.severity === 'minor') {
      return `${at} is new and minor: a delta review adds no minor. ${verbatim}, ${instead}`;
    }
    if (range === undefined) range = rangeFiles(tree, previous.commit.trim());
    if (range === null) continue;
    const named = path.posix.normalize(finding.file);
    if (range.includes(named) || planFile(rel, named)) continue;
    // Required here, not at the top: it loads the review files, which load this one.
    const compared = require('./run-answer-read.cjs').comparedFiles(tree, rel);
    if (!compared.includes(named)) {
      const span = `${previous.commit.trim().slice(0, 7)}..${lib.git(tree, ['rev-parse', '--short', 'HEAD'])}`;
      const listed = [...range, ...compared].filter((file) => !lib.inLedger(file));
      return `${at} names ${finding.file}, which the range ${span} did not change: a new finding sits on a line the fix ` +
        `changed, in ${listed.join(', ') || 'no file outside the ledger'}. ${verbatim}, ${instead}`;
    }
  }
  return null;
}

/**
 * Whether a line of the tree, `(file, line)` with the number it has at HEAD, is one the correction
 * since the previous review of `rel` worked on: the range changed it, or a finding its reviewer wrote
 * names it, followed through the range to where it stands now. A survivor's finding names none, since
 * the runner breaks that line again itself. Every line is one when history no longer holds the commit
 * that review read, and none is without a previous review.
 */
function correctedLines(tree, rel) {
  const previous = previousReview(tree, rel);
  if (!previous) return () => false;
  const commit = previous.commit.trim();
  if (rangeFiles(tree, commit) === null) return () => true;
  const named = (Array.isArray(previous.findings) ? previous.findings : []).filter((one) => isMap(one) && one.mutant === undefined);
  return (file, line) => {
    const diff = lib.git(tree, ['diff', '-U0', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv', `${commit}..HEAD`, '--', `:(literal)${file}`]);
    const hunks = hunksOf(diff);
    return parseAddedLines(diff).some((added) => added.line === Number(line)) ||
      named.some((finding) => path.posix.normalize(text(finding.file)) === file && carried(hunks, Number(finding.line)) === Number(line));
  };
}

module.exports = {
  SAME_INTENT, SAME_ITEM, correctedLines, deltaProblem, previousReview,
  heldIn,
  listedIn,
  planFile,
  sameFinding,
};
