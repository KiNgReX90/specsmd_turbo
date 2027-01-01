'use strict';

/**
 * The two lists of an intent review whose entries are set aside, and the first of them in an item's delta review.
 *
 * `withdrawn` holds a mutant its reviewer proposed by mistake, such as one that changes a line no
 * test can read: the entry as it was recorded, its `says` included when it has one, plus `reason`. The intent reviewer writes it. The
 * runner stops running it and writes no finding for it, and it never counts for its criterion, so
 * a withdrawal never closes a gap: a clean review still needs another caught mutant or a checked pin.
 * An item's delta review withdraws a mutant its last record holds the same way (itemWithdrawn), such as
 * a survivor filed under a criterion whose command should not read its line: the item may go clean, and
 * the intent review owes that criterion a caught mutant or a checked pin (run-mutant-coverage.cjs).
 *
 * `deferred` holds a finding the user put after the release: the finding as recorded, plus `to`, a
 * file in the intent folder that names the finding's file and line for the next plan, and `reason`.
 * A deferred survivor carries its mutant too (`find`, `replace`, `test`, `caught: no`, and its `says`
 * when it has one), which leaves `mutants`, so it stops running, and it answers its criterion the way
 * a checked pin does.
 * Only the orchestrator defers, with `state-transition.cjs defer-finding`, on a recorded review. A
 * reviewer's file is refused when it holds a deferred entry the last recorded review does not:
 * the command writes only there, and a reviewer never records.
 *
 * Every record carries both lists of the last recorded review over, so neither comes back.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { GROUND_KEYS } = require('./run-review-ground.cjs');
const { MUTANT_KEYS, bad, entries, isMap, mutantsOf, readDoc, sameMutant, withSays } = require('./run-review-file.cjs');
const { itemProofs, mutantGaps, owedProposals, recordedMutants, retaken } = require('./run-mutant-coverage.cjs');
const { intentNames } = require('./run-criterion-moved.cjs');
const { dump } = require('./run-mutant-runs.cjs');
const { held } = require('./run-criterion-proofs.cjs');
const { onTheirLines } = require('./run-mutant-strayed.cjs');

const DEFERRED_KEYS = ['criterion', 'file', 'line', 'evidence', 'fix', 'severity', 'owner', 'to', 'reason'];
const DEFERRED_MUTANT = ['mutant', 'says', 'find', 'replace', 'test', 'caught'];

const maps = (value) => (Array.isArray(value) ? value.filter(isMap) : []);

/** One mutant wherever its line went: the runner places an owed proposal in the file its item moved the line to. */
const sameWherever = (a, b) => sameMutant({ ...a, file: b.file }, b);

/** One mutant as recorded, or under the numbers `nameNow` gives the criteria as the spec stands (run-criterion-moved.cjs). */
const sameNow = (nameNow) => (a, b) => sameWherever(a, b) || sameWherever(nameNow(a), nameNow(b));

/** The withdrawn mutants of a review: each a mutant as recorded, plus reason. */
function withdrawnOf(rel, doc) {
  return entries(rel, doc, 'withdrawn', [...MUTANT_KEYS, 'reason'], ['says', 'check', 'was', 'caught', 'why', 'at'], ['replace']).map((entry, index) => {
    if (typeof entry.replace !== 'string') throw bad(rel, `withdrawn entry ${index + 1} has no replace: copy the mutant as recorded, then add reason`);
    return entry;
  });
}

/**
 * What is wrong with `to`, the file in the intent folder `dir` that is to hold a deferred finding,
 * or null: it lies in that folder, exists, and names the finding's file and line.
 */
function toProblem(dir, to, finding) {
  const name = path.posix.normalize(String(to));
  if (path.isAbsolute(name) || name.split('/').includes('..')) return `to names ${to}; name a file in the intent folder, relative to it`;
  const stat = fs.statSync(path.join(dir, name), { throwIfNoEntry: false });
  if (!stat || !stat.isFile()) return `to names ${to}, which is no file in ${dir}; write the findings the user put after the release there first`;
  if (!fs.readFileSync(path.join(dir, name), 'utf8').includes(`${finding.file}:${finding.line}`)) {
    return `to names ${to}, which does not name ${finding.file}:${finding.line}; write the finding there by its file and line first`;
  }
  return null;
}

/** The deferred findings of a review, each held to its `to` file in the review's own folder. */
function deferredOf(tree, rel, doc) {
  return entries(rel, doc, 'deferred', DEFERRED_KEYS, DEFERRED_MUTANT, ['replace'], GROUND_KEYS).map((entry, index) => {
    const at = `deferred entry ${index + 1}`;
    const mutant = entry.find !== undefined && entry.test !== undefined && typeof entry.replace === 'string' && entry.caught === 'no';
    if (entry.mutant !== undefined && !mutant) {
      throw bad(rel, `${at} carries mutant ${entry.mutant} without the mutant as recorded: find, replace, test and caught: no`);
    }
    const problem = toProblem(path.join(tree, path.dirname(rel)), entry.to, entry);
    if (problem) throw bad(rel, `${at} ${problem}`);
    return entry;
  });
}

/**
 * The items' proofs with each deferred survivor counted for its criterion, as a pin of the item
 * counts: the user put that proof after the release, and the deferred file names it. An item's caught
 * mutant that a withdrawn entry gave another test stays uncounted: a withdrawal closes no gap. One that strayed
 * and is withdrawn runs at no next record, so nothing promises it.
 */
function answered(proofs, deferred, withdrawn = []) {
  return proofs.map((proof) => {
    const extra = deferred.map((entry) => ({ match: /^([^:\s]+):(\d+)$/.exec(entry.mutant), says: entry.says }))
      .filter(({ match }) => match && match[1] === proof.id).map(({ match, says }) => ({ criterion: match[2], says }));
    const gone = (entry) => withdrawn.some((one) => sameWherever(one, { ...entry, criterion: `${proof.id}:${entry.criterion}` }));
    return {
      ...proof, mutants: proof.mutants.filter((entry) => !retaken(proof, entry, withdrawn)),
      strayed: (proof.strayed || []).filter((entry) => !gone(entry)), pins: [...proof.pins, ...extra],
    };
  });
}

/** The last recorded version of the review file, or an empty one. */
function lastRecorded(tree, rel) {
  const text = lib.git(tree, ['show', `HEAD:${rel.split(path.sep).join('/')}`], { tolerate: true });
  const doc = text === null ? null : lib.parseYaml(text);
  return isMap(doc) ? doc : {};
}

const sameEntry = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((key) => String(a[key]) === String(b[key]));

/**
 * The withdrawn list the record of `rel` writes: `withdrawn`, the last record's, with each entry its pending
 * file `doc` adds. An added one is a mutant of `known`, else it is refused with `lesson`, and none stands under
 * mutants as well. One of `caught`, which an item review caught, is never withdrawn: it takes another test.
 * `isOne` tells one mutant under two numbers (sameNow). The words of its criterion on record stay with an added
 * one, so it stays withdrawn when a change of the spec moves that criterion.
 */
function withdrawnList(rel, doc, withdrawn, known, caught, lesson, isOne) {
  const list = [...withdrawn];
  withdrawnOf(rel, doc).forEach((entry, index) => {
    const among = (some) => some.find((one) => isOne(one, entry));
    const recorded = among([...known, ...withdrawn]);
    if (!recorded) {
      throw bad(rel, `withdrawn entry ${index + 1} names ${among(caught) ? 'a mutant its item review caught, which is never withdrawn: to give it another test, ' +
        'as when a correction renamed the case its test selects, write that entry again under mutants with only test changed'
        : `no mutant of ${lesson}, then add reason`}`);
    }
    if (!list.some((one) => isOne(one, entry))) list.push(withSays(entry, entry.says === undefined ? recorded.says : entry.says));
  });
  mutantsOf(rel, doc).forEach((mutant, index) => {
    if (list.some((one) => isOne(one, mutant))) throw bad(rel, `mutants entry ${index + 1} is withdrawn: leave it out of mutants`);
  });
  return list;
}

/**
 * The withdrawn mutants an item's record writes, each under the number `nameNow` gives it, held to its last record; a
 * first review has none to withdraw.
 */
function itemWithdrawn(tree, rel, doc, nameNow) {
  const last = lastRecorded(tree, rel);
  const [caught, known] = [true, false].map((yes) => maps(last.mutants).filter((one) => (one.caught === 'yes') === yes));
  return withdrawnList(rel, doc, maps(last.withdrawn), known, caught, 'this item: copy one as its last review recorded it', sameNow(nameNow)).map(nameNow);
}

/** `list` without every mutant of `aside`, wherever its line went. */
const without = (list, aside) => list.filter((entry) => !aside.some((one) => sameWherever(one, entry)));

/**
 * Before the intent review's record runs anything: hold the reviewer's lists to the last recorded
 * review, write both lists of that review into the pending file, and return `keep`, which leaves
 * every set-aside mutant out of a list of entries, `entries`, the set-aside mutants themselves, and
 * `answer`, which counts the deferred survivors.
 */
function carryAside(tree, rel, intent, items) {
  // Required here: run-intent-review-file loads this module for its schema.
  const { INTENT_KEYS } = require('./run-intent-review-file.cjs');
  const doc = readDoc(tree, rel);
  const last = lastRecorded(tree, rel);
  const deferred = maps(last.deferred);
  deferredOf(tree, rel, doc).forEach((entry, index) => {
    if (deferred.some((one) => sameEntry(one, entry))) return;
    throw bad(rel, `deferred entry ${index + 1} is not one the last recorded review holds: the reviewer never defers, only the orchestrator's ` +
      'defer-finding does. Leave deferred out: the runner carries the recorded entries over');
  });
  const nameNow = intentNames(tree, intent, items);
  const owed = owedProposals(tree, intent, items).map(({ item, entry }) => ({ ...entry, criterion: `${item}:${entry.criterion}` }));
  const caught = items.flatMap((item) => recordedMutants(tree, intent, item).map((one) => ({ ...one, criterion: `${item}:${one.criterion}` })))
    .filter((one) => one.caught === 'yes');
  const withdrawn = withdrawnList(rel, doc, maps(last.withdrawn), [...maps(last.mutants), ...owed], caught,
    'this intent: copy one as the last intent review or an item review recorded it', sameNow(nameNow));
  const lists = { withdrawn: withdrawn.length > 0 ? withdrawn : undefined, deferred: deferred.length > 0 ? deferred : undefined };
  if (JSON.stringify([doc.withdrawn, doc.deferred]) !== JSON.stringify([lists.withdrawn, lists.deferred])) {
    const next = { ...doc, ...lists };
    fs.writeFileSync(path.join(tree, rel), dump(Object.fromEntries(INTENT_KEYS.filter((key) => next[key] !== undefined).map((key) => [key, next[key]]))));
  }
  // A deferred finding without a mutant has no find, so it matches no entry.
  const aside = [...withdrawn, ...deferred].map(nameNow);
  return {
    entries: aside,
    keep: (list) => without(list, aside),
    answer: (proofs) => answered(proofs, deferred, withdrawn),
  };
}

/**
 * The lines a summary prints for the intent's recorded review: the deferred findings and the file
 * that holds them, and with `withdrawn` the count of withdrawn mutants. None when both are none.
 */
function asideLines(tree, intentId, { withdrawn = false } = {}) {
  // Required here: run-intent-owed loads the intent review schema, which loads this module.
  const rel = require('./run-intent-owed.cjs').intentReviewPath(tree, intentId);
  const doc = lib.parseYaml(fs.readFileSync(path.join(tree, rel), 'utf8'));
  const out = [];
  const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
  const gone = maps(doc.withdrawn).length;
  if (withdrawn && gone > 0) {
    out.push(`WITHDRAWN ${plural(gone, 'mutant')} of the intent review, each with its reason in ${rel}; none counts for its criterion`);
  }
  const files = new Map();
  for (const entry of maps(doc.deferred)) {
    const to = path.join(path.dirname(rel), String(entry.to));
    files.set(to, (files.get(to) || 0) + 1);
  }
  for (const [to, count] of files) out.push(`DEFERRED ${plural(count, 'finding')} of the intent review to ${to}: the next plan picks them up`);
  return out;
}

/**
 * The criteria that still owe a proof in the intent review `doc`, judged as the recorder judges a
 * clean one: a caught mutant, a checked pin or a deferred survivor answers a criterion. `config`
 * is the one the call runs with; without one the tree's own is read (run-mutant-coverage.cjs).
 */
function proofGaps(tree, intentId, doc, config) {
  // Required here: run-intent-owed loads the intent review schema, which loads this module.
  const items = require('./run-intent-owed.cjs').intentItems(tree, intentId);
  const proofs = itemProofs(tree, intentId, items, config);
  // A reader never runs a check: every recorded review, clean or fix, ran each at its record (run-criterion-proofs.cjs).
  return mutantGaps(answered(proofs, maps(doc.deferred), maps(doc.withdrawn)), onTheirLines(tree, intentId, items, maps(doc.mutants)), maps(doc.pins),
    held(tree, intentId, config, proofs, maps(doc.criteria)));
}

/**
 * What a recorded fix review owes when its every finding is deferred and a criterion still owes a
 * proof: its reviewer again, for those criteria only. Null for any other review.
 */
function proofOwed(tree, intentId, review, config) {
  if (review.verdict !== 'fix' || review.findings.length > 0 || review.survivors.length > 0) return null;
  const gaps = proofGaps(tree, intentId, review, config);
  return gaps.length > 0 ? `every open finding is deferred, and ${gaps.join('; ')}; propose a mutant or a pin for each` : null;
}

module.exports = { answered, asideLines, carryAside, deferredOf, itemWithdrawn, proofGaps, proofOwed, toProblem, withdrawnOf, without };
