'use strict';

/**
 * The intent review file a cold reviewer writes before the gate, and the schema it is held to.
 *
 * The same contract as the item review in run-review-file.cjs: only the keys below, every
 * entry complete, and the verdict held to what the file found. On top of that, every finding
 * names the work item that owns its fix, every scan line gets an answer, and a criterion only
 * a person or another machine can prove names the evidence the merge waits for, and one only the
 * landing makes provable names the path the ship lists as owed (run-after-ship.cjs). An external
 * proof of an item criterion also names `at`, the commit its evidence was taken on, and an entry
 * for a criterion whose line ends in a proof mark holds it as run-criterion-proofs.cjs says. Its
 * entries set aside, `withdrawn` mutants and `deferred` findings, are held in run-review-aside.cjs.
 * For an intent under the new rules each heavy finding names its ground (run-review-asks.cjs), and
 * `notes` answers every open note of the item reviews (run-review-notes.cjs).
 */

const path = require('path');

const {
  FINDING_KEYS, RECORDED_KEYS, bad, entries, isMap, pinsOf, readDoc, recordedReviewer, relativePath, runnerKeys, verdictParts, withoutRunnerKeys,
  READ_KEY,
} = require('./run-review-file.cjs');
const { gapRefusal, mutantGaps } = require('./run-mutant-coverage.cjs');
const { onTheirLines } = require('./run-mutant-strayed.cjs');
const { SAME_INTENT, deltaProblem } = require('./run-review-delta.cjs');
const { answered, deferredOf, withdrawnOf } = require('./run-review-aside.cjs');
const { briefMarks, criterionId } = require('./run-after-ship.cjs');
const { held } = require('./run-criterion-proofs.cjs');
const { NOTES_KEY, groundsOf, takesNotes } = require('./run-review-asks.cjs');
const { OLD } = require('./run-rules.cjs');

const INTENT_KEYS = ['verdict', 'criteria', 'findings', 'scanner', 'mutants', 'pins', 'moved', 'withdrawn', 'deferred', NOTES_KEY];
/**
 * An intent review also records the hash that leaves out the kb the base synced (review.outside), and, when it
 * was given a `--base` that the intent's own base does not hold yet, the commit of that base it read from.
 */
const INTENT_RECORDED = [
  ...RECORDED_KEYS, 'tree_outside',
  'base_commit',
];
const CRITERION_KEYS = ['criterion', 'proof', 'where'];
const PROOFS = ['test', 'code', 'external', 'after_ship'];
/** The proofs that name an evidence path: external, which the merge waits for, and after_ship, which the ship lists as owed. */
const EVIDENCED = ['external', 'after_ship'];
const SCANNER_KEYS = ['id', 'answer', 'reason'];
const ANSWERS = ['confirmed', 'struck'];

/** `marks` are the success criteria the brief beside the review marks (after ship) (run-after-ship.cjs). */
function criteriaOf(rel, doc, marks) {
  return entries(rel, doc, 'criteria', CRITERION_KEYS, ['evidence', 'at']).map((entry, index) => {
    const at = `criteria entry ${index + 1}`;
    if (!PROOFS.includes(entry.proof)) throw bad(rel, `${at} proof must be test, code, external or after_ship`);
    if (entry.proof === 'external' && entry.evidence === undefined) {
      throw bad(rel, `${at} is proven externally and names no evidence path; the merge waits for that path`);
    }
    if (entry.proof === 'after_ship') afterShipProblem(rel, at, entry, marks);
    if (!EVIDENCED.includes(entry.proof) && entry.evidence !== undefined) {
      throw bad(rel, `${at} carries evidence, which is for an external proof only, or an after_ship one`);
    }
    if (entry.at !== undefined && entry.proof !== 'external') throw bad(rel, `${at} carries at, which is for an external proof only`);
    const commit = entry.at === undefined ? {} : { at: String(entry.at) };
    return entry.evidence === undefined ? { ...entry, ...commit } : { ...entry, ...commit, evidence: relativePath(rel, entry.evidence, at) };
  });
}

/** An after_ship proof names its evidence path and a criterion the plan marked, never one the merge could wait for. */
function afterShipProblem(rel, at, entry, marks) {
  if (entry.evidence === undefined) {
    throw bad(rel, `${at} is proven after the ship and names no evidence path; the ship lists that path as owed`);
  }
  const id = criterionId(entry.criterion);
  if (id === null) {
    throw bad(rel, `${at} is proven after_ship and names no SC-<n> of the brief; start its criterion with the id the brief marks (after ship)`);
  }
  if (!marks.has(id)) {
    throw bad(rel, `${at} is proven after_ship for ${id}, which the brief does not mark (after ship): only a criterion ` +
      'whose instrument the plan said runs after the landing waits past the merge, so prove this one as test, code or external');
  }
}

/** Every scan line answered once, and no answer to a line the scan does not hold. */
function scannerOf(rel, doc, scanIds) {
  const answers = entries(rel, doc, 'scanner', SCANNER_KEYS);
  const answered = new Set();
  for (const answer of answers) {
    if (!ANSWERS.includes(answer.answer)) throw bad(rel, `scan line ${answer.id} answer must be confirmed or struck`);
    if (!scanIds.includes(answer.id)) throw bad(rel, `scanner answers ${answer.id}, a line the scan does not hold`);
    if (answered.has(answer.id)) throw bad(rel, `scan line ${answer.id} is answered twice`);
    answered.add(answer.id);
  }
  const open = scanIds.filter((id) => !answered.has(id));
  if (open.length > 0) {
    throw bad(rel, `scan line ${open.slice(0, 5).join(', ')} has no answer; answer every line confirmed or struck`);
  }
  return answers;
}

/**
 * Read and validate the intent review. `items` are the ids of the intent's work items,
 * `scanIds` the ids of the collected scan's lines (none when no scan ran). `recorded` is
 * true for a file run.cjs already recorded, which carries the tree and commit it added; a file
 * being recorded may still carry them as the runner wrote them, when it was sent back.
 * `proofs` holds what each item owes in mutants or pins (run-mutant-coverage.cjs itemProofs). A
 * pin's text is checked against the tree when the review is recorded (run-review-mutants.cjs).
 * `config` is the one the call runs with, which an external proof's binding reads; no check runs here.
 * `whole` is true for a review dispatched over the whole intent: it is no delta, whatever is on record.
 * `rules` are those the intent runs under, and `followUps` the host's file for the notes it puts off, or null.
 * A file on record keeps its answers, whatever they answer now.
 */
function parseIntentReview(tree, rel, { recorded, items, scanIds, proofs = [], config, whole = false, rules = OLD, followUps = null }) {
  const doc = readDoc(tree, rel);
  const known = takesNotes({ rules }) ? INTENT_KEYS : INTENT_KEYS.filter((key) => key !== NOTES_KEY);
  if (!isMap(doc)) throw bad(rel, `an intent review is a map of ${known.join(', ')}`);
  // A recorded file sent back and edited in place keeps the runner's keys, which its record writes anew (run-review-file.cjs).
  const own = recorded ? INTENT_RECORDED : runnerKeys(tree, rel, doc, INTENT_RECORDED);
  for (const key of Object.keys(doc)) {
    if (known.includes(key) || key === READ_KEY || own.includes(key)) continue;
    if (INTENT_RECORDED.includes(key)) throw bad(rel, `${key} is written when the review is recorded, so drop it`);
    throw bad(rel, `unknown key ${key}: an intent review holds ${known.join(', ')} only`);
  }
  if (doc.verdict !== 'clean' && doc.verdict !== 'fix') throw bad(rel, 'verdict must be clean or fix');
  const criteria = criteriaOf(rel, doc, briefMarks(tree, rel));
  const { findings, mutants, survivors } = verdictParts(rel, doc, [...FINDING_KEYS, 'owner'], [],
    groundsOf(tree, rel, 'intent', ({ owner }) => owner, { recorded, rules }));
  for (const finding of findings) {
    if (!items.includes(finding.owner)) {
      throw bad(rel, `finding at ${finding.file}:${finding.line} names owner ${finding.owner}, which is no work item of this intent`);
    }
  }
  // A delta review being recorded reads the fix and nothing else (run-review-delta.cjs).
  const delta = recorded || whole ? null : deltaProblem(tree, rel, findings, SAME_INTENT);
  if (delta) throw bad(rel, delta);
  const scanner = scannerOf(rel, doc, scanIds);
  // Required here: it loads the schema of the item review, and only an intent that has notes needs it.
  const notes = recorded || !takesNotes({ rules }) ? [] : require('./run-review-notes.cjs').noteAnswers(tree, rel, doc, followUps);
  const pins = pinsOf(rel, doc);
  const withdrawn = withdrawnOf(rel, doc);
  const deferred = deferredOf(tree, rel, doc);
  const intent = path.basename(path.dirname(rel));
  const counted = () => (proofs.length > 0 ? onTheirLines(tree, intent, items, mutants) : mutants);
  const gaps = doc.verdict === 'clean'
    ? mutantGaps(answered(proofs, deferred, withdrawn), counted(), pins, held(tree, intent, config, proofs, criteria)) : [];
  if (gaps.length > 0) throw bad(rel, gapRefusal(gaps));
  return {
    verdict: doc.verdict, criteria, findings, mutants, survivors, pins, scanner, withdrawn, deferred, notes,
    tree: typeof doc.tree === 'string' ? doc.tree : null,
    tree_outside: typeof doc.tree_outside === 'string' ? doc.tree_outside : null,
    commit: typeof doc.commit === 'string' ? doc.commit : null,
    base_commit: typeof doc.base_commit === 'string' ? doc.base_commit : null,
    reviewer: recorded ? recordedReviewer(doc) : null,
  };
}

/** The pending intent review's text without the keys the runner wrote at its last record, which this record writes anew. */
const unrecorded = (tree, rel) => withoutRunnerKeys(tree, rel, INTENT_RECORDED);

module.exports = { CRITERION_KEYS, INTENT_KEYS, SCANNER_KEYS, parseIntentReview, unrecorded };
