'use strict';

/**
 * Which acceptance criteria still owe a caught mutant or a checked pin before an intent review may
 * say clean.
 *
 * The item's manifest decides by its test paths. An item with any test path owes, for every
 * criterion, a caught mutant or a checked pin that names it, whatever language the tests are in:
 * the batch mutate builds every Rust mutant of a review once. An item with no test path owes none, but
 * for a criterion whose mutant nothing judged or its review withdrew (run-review-aside.cjs): neither closes a gap.
 * A mutant counts from the item's own review or from the intent review, and only when it reads
 * caught yes, so an entry the batch gave no verdict never counts. A proposal an item review
 * recorded without `caught` never ran: the intent review's record runs it (run-review-mutants.cjs).
 * An item review's caught mutant counts only while it can still be placed on the tree as it is, as
 * an owed proposal is placed (`placed` below): one whose line a correction or a fold rewrote proves
 * nothing about the code that replaced it, so its criterion is the intent review's again.
 * One the intent review gave another test, its entry written again with only `test` changed, counts by
 * that entry alone (`retaken` below), so a test that selects nothing any more never counts beside it.
 * A pin counts from either review too (run-review-pins.cjs): the intent review's once its record
 * checked it, an item review's while it still stands in the tree as it is.
 *
 * A criterion whose line ends in a gate mark, `(gate: <name>)`, owes neither: the gate proves it
 * (run-criterion-marks.cjs). It keeps its number, so every recorded mutant names what it named,
 * unless its mark came after the item's first review outside a commit of its spec alone, or names
 * a command or lane the config the call runs with does not hold (`gateHeld`), or an integrate
 * command with no green proof for the tree (`markGap`). The plan lint holds an open item's marks to
 * the config; this holds every mark that counts, a completed item's too, so a mark added to it later
 * in a commit of its spec alone counts only when the gate, or integrate, runs what it names. Nor does a
 * mark prove a count its command never runs (run-criterion-count.cjs).
 *
 * A criterion whose line ends in a proof mark, `(proof: external)` or `(proof: code)`, not late, is
 * held as well by an entry of the intent review's `criteria` of that proof that names it with no
 * problem (run-criterion-proofs.cjs held). A criterion with no proof mark is counted as before,
 * whatever `criteria` holds.
 *
 * An item mutant the intent review moved, under `moved`, counts for the criterion it was moved to
 * and no longer for the one its item review recorded (run-mutant-moves.cjs): a review recorded
 * before its entries repeated their criterion's words may have numbered them wrong. An entry that
 * repeats them, under `says`, was checked when it was recorded and is never moved.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { pinProblem, testPaths } = require('./run-review-pins.cjs');
const { gateMark, lateMarks, lookedUnder, markGap, proofMark } = require('./run-criterion-marks.cjs');
const { countCheck, unrunCount } = require('./run-criterion-count.cjs');
const { integrateAgainCall } = require('./run-call.cjs');
const { changedSince, locate } = require('./run-mutant-runs.cjs');

/** The criteria under `## Acceptance Criteria`, one per list line, checkbox or not. */
function acceptanceCriteria(content) {
  const section = /\n## Acceptance Criteria[ \t]*\n([\s\S]*?)(?=\n## |$)/.exec(content);
  if (!section) return [];
  return section[1].split('\n')
    .map((line) => /^\s*[-*]\s+(?:\[[ xX]\]\s+)?(.+?)\s*$/.exec(line))
    .filter(Boolean)
    .map((match) => match[1]);
}

/** The review file at `parts` under the intent's folder, live or archived, as data; null when there is none. */
function reviewDoc(tree, intentId, parts) {
  for (const base of [['intents'], ['archive', 'intents']]) {
    const file = path.join(tree, lib.SPECS_DIR, ...base, intentId, ...parts);
    if (!fs.existsSync(file)) continue;
    try {
      return lib.parseYaml(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      return null;
    }
  }
  return null;
}

/** Every `key` entry (mutants or pins) an item review recorded; none when it has no review file yet. */
function recorded(tree, intentId, itemId, key) {
  const doc = reviewDoc(tree, intentId, ['reviews', `${itemId}.yaml`]);
  return doc && Array.isArray(doc[key]) ? doc[key].filter((entry) => entry && typeof entry === 'object') : [];
}

const recordedMutants = (tree, intentId, itemId) => recorded(tree, intentId, itemId, 'mutants');

const NAMED = /^([^:\s]+):(\d+)$/;

/** The moves the intent review holds, as `{ item, from, to }` with both numbers 1-based; a malformed entry moves nothing. */
function intentMoves(tree, intentId) {
  const doc = reviewDoc(tree, intentId, ['review.yaml']);
  const moved = doc && Array.isArray(doc.moved) ? doc.moved : [];
  return moved.flatMap((entry) => {
    const from = entry && NAMED.exec(String(entry.from));
    const to = entry && NAMED.exec(String(entry.criterion));
    return from && to && from[1] === to[1] ? [{ item: from[1], from: Number(from[2]), to: Number(to[2]) }] : [];
  });
}

/**
 * The item review's mutants of `itemId` with every move applied: an entry its item review recorded
 * under a moved number, without `says`, reads the number it was moved to. `criteria` lets a released
 * flow's free-text name match as it does when it counts.
 */
function movedMutants(tree, intentId, itemId, criteria, moves = intentMoves(tree, intentId)) {
  const own = moves.filter((one) => one.item === itemId);
  return recordedMutants(tree, intentId, itemId).map((entry) => {
    const one = entry.says === undefined && own.find((move) => names(entry, { id: itemId, criteria }, move.from - 1, true));
    return one ? { ...entry, criterion: String(one.to) } : entry;
  });
}

/** The proposals an item review recorded that never ran, each with the item that owes it, under the number a move gave it. */
const owedProposals = (tree, intentId, ids) => {
  const moves = intentMoves(tree, intentId);
  return ids.flatMap((id) => movedMutants(tree, intentId, id, criteriaOf(tree, intentId, id), moves)
    .filter((entry) => entry.caught === undefined && typeof entry.find === 'string')
    .map((entry) => ({ item: id, entry })));
};

/** The acceptance criteria of an item, in order. */
const criteriaOf = (tree, intentId, itemId) => acceptanceCriteria(fs.readFileSync(lib.readItemSpec(tree, intentId, itemId).file, 'utf8'));

/**
 * Where an entry of `itemId`'s review stands on the tree now (run-mutant-runs.cjs `locate`), followed
 * into the files the item changed since its first review: `{ why }` when it has no place. Those files
 * are read from the live path's history, which holds that review's first commit after the archive
 * too, and only when the entry's own file no longer holds it. An entry that names no line, a released
 * flow's, stands as recorded. `spec` is the item's (run-lib.cjs readItemSpec).
 */
function placed(tree, intentId, itemId, spec) {
  const rel = path.posix.join(lib.SPECS_DIR, 'intents', intentId, 'reviews', `${itemId}.yaml`);
  // The manifest's ownership is read only here: an item never reviewed may have none.
  const elsewhere = () => changedSince(tree, rel, spec.manifest.ownership.editable);
  return (entry) => (typeof entry.find === 'string' ? locate(tree, entry, elsewhere) : {});
}

/**
 * The 0-based indexes of the criteria whose mark, not late, counts for nothing on the tree, under `unheld`
 * or `unproven` (markGap), and with one unproven, `under`: the config its proof was looked for under. A mark
 * on a count its command never runs is under `uncounted`, the count by the index.
 */
function markGaps(tree, criteria, late, configOf) {
  const gaps = { unheld: [], unproven: [], uncounted: {} };
  criteria.forEach((text, index) => {
    if (late.includes(index) || gateMark(text) === null) return;
    const count = unrunCount(text, configOf());
    const gap = count ? null : markGap(tree, configOf(), gateMark(text));
    if (count) gaps.uncounted[index] = count;
    if (gap) gaps[gap].push(index);
  });
  return gaps.unproven.length > 0 ? { ...gaps, under: lookedUnder(tree, configOf()) } : gaps;
}

/**
 * What each item of the intent needs: its criteria, how its tests prove them, its manifest's test
 * paths, its own caught mutants that can still be placed, its own pins that still stand, and its
 * marks that count for nothing: late ones, under `unheld` those the config does not hold, and under
 * `unproven` those of an integrate command with no green proof, which `integrate` runs. `config` is
 * the one the call runs with; without one the tree's own is read, and only for a mark.
 */
function itemProofs(tree, intentId, ids, config) {
  const configOf = () => config || lib.readConfig(tree);
  const moves = intentMoves(tree, intentId);
  return ids.map((id) => {
    const spec = lib.readItemSpec(tree, intentId, id);
    const tests = testPaths(spec);
    const criteria = acceptanceCriteria(fs.readFileSync(spec.file, 'utf8'));
    const where = placed(tree, intentId, id, spec);
    const late = lateMarks(tree, intentId, id, spec.file, criteria);
    return {
      id,
      criteria,
      late,
      ...markGaps(tree, criteria, late, configOf),
      integrate: integrateAgainCall(tree, []),
      tested: tests.length > 0,
      unread: movedMutants(tree, intentId, id, criteria, moves).filter((entry) => entry.caught === 'none'),
      tests,
      withdrawn: recorded(tree, intentId, id, 'withdrawn'),
      mutants: movedMutants(tree, intentId, id, criteria, moves).filter((entry) => entry.caught === 'yes')
        .map((entry) => ({ ...entry, ...where(entry) })).filter((entry) => !entry.why),
      pins: recorded(tree, intentId, id, 'pins').filter((pin) => pinProblem(tree, pin, { item: id, tests }) === null),
    };
  });
}

/** Whether `one` is the mutant `entry` with a test that `entry` never ran with. */
const retakes = (one, entry) => one.find === entry.find && one.replace === entry.replace && ![entry.test, entry.was].includes(one.test);

/** Whether an entry of the intent review's `list` gave `entry`, a mutant of `item`'s own review, another test. */
const retaken = (item, entry, list) => list.some((one) => retakes(one, entry) &&
  item.criteria.some((text, index) => names(entry, item, index, true) && names(one, item, index, false)));

const norm = (text) => String(text).trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Whether a mutant names criterion `index` (0-based) of `item`. In the item's own review a leading
 * number names it (`2`, `AC2`, `AC-2 the total`); in the intent review it carries the item
 * (`<item>:2`). The criterion's text names it in either.
 */
function names(mutant, item, index, own) {
  const said = norm(mutant.criterion);
  if (said === norm(item.criteria[index])) return true;
  const number = own ? /^(?:ac-?\s*)?#?(\d+)\b/.exec(said) : new RegExp(`^${item.id.toLowerCase()}\\s*[:#]\\s*(?:ac-?\\s*)?(\\d+)\\b`).exec(said);
  return Boolean(number) && Number(number[1]) === index + 1;
}

const LATE = (kind) => ` (its ${kind} mark came after the item's first review, outside a commit of its spec alone)`;
const RECORD = {
  code: (name) => ` (its line ends in (proof: code): record ${name} under criteria with proof: code and where, ` +
    'a check the record runs green on the tree)',
  external: (name) => ` (its line ends in (proof: external): record ${name} under criteria with proof: external, evidence, ` +
    "a file under the intent's evidence folder, at, the commit it was taken on, and where, a check of that file the record runs green)",
};
const UNHELD = (name) => ` (its gate mark names ${name}, which the config's verification block does not hold: ` +
  'correct the mark in a commit of its spec alone, or prove the criterion)';
const UNPROVEN = (name, call, under) => ` (its gate mark names ${name}, a command of verification.integrate with no green proof for this tree under ${under}: ` +
  `run ${call} to prove it, or prove the criterion)`;
const UNCOUNTED = (name, count) => ` (its gate mark names ${name}, which never runs its count ${count}: propose ${countCheck(count)}, with check: true)`;

/**
 * One line per item that still owes a caught mutant or a checked pin, naming the criteria it owes.
 * `intentPins` are the intent review's pins, which its record checked. A criterion with a gate
 * mark owes none, unless the item lists its index under `late`, `unheld`, `unproven` or `uncounted`.
 * `intentProofs` are the intent review's entries for proof marks, each with its `problem`
 * (run-criterion-proofs.cjs held): one with none holds the marked criterion it names.
 */
function mutantGaps(items, intentMutants, intentPins = [], intentProofs = []) {
  const lines = [];
  const caught = intentMutants.filter((entry) => entry.caught === 'yes');
  for (const item of items) {
    const own = [...item.mutants.filter((entry) => !retaken(item, entry, intentMutants)), ...item.pins];
    const named = (index) => own.some((entry) => names(entry, item, index, true)) ||
      [...caught, ...intentPins].some((entry) => names(entry, item, index, false));
    const late = (index) => (item.late || []).includes(index);
    const unheld = (index) => (item.unheld || []).includes(index);
    const unproven = (index) => (item.unproven || []).includes(index);
    const uncounted = (index) => (item.uncounted || {})[index];
    const gated = (index) => gateMark(item.criteria[index]) !== null && !late(index) && !unheld(index) && !unproven(index) && !uncounted(index);
    const kind = (index) => proofMark(item.criteria[index]);
    const entries = (index) => (kind(index) === null || late(index) ? []
      : intentProofs.filter((entry) => entry.proof === kind(index) && names(entry, item, index, false)));
    const proven = (index) => entries(index).some((entry) => !entry.problem);
    const marked = (index) => {
      const problem = entries(index).map((entry) => entry.problem).find(Boolean);
      return problem ? ` (${problem})` : RECORD[kind(index)](`${item.id}:${index + 1}`);
    };
    const why = (index) => {
      if (late(index)) return LATE(kind(index) === null ? 'gate' : 'proof');
      if (unheld(index)) return UNHELD(gateMark(item.criteria[index]));
      if (uncounted(index)) return UNCOUNTED(gateMark(item.criteria[index]), uncounted(index));
      if (unproven(index)) return UNPROVEN(gateMark(item.criteria[index]), item.integrate, item.under);
      return kind(index) === null ? '' : marked(index);
    };
    // An item with no test path owes only the criteria a review proposed a mutant for that nothing judged, or that was withdrawn.
    const asked = (index) => item.tested || [...(item.unread || []), ...(item.withdrawn || [])].some((entry) => names(entry, item, index, true)) ||
      intentMutants.some((entry) => entry.caught !== 'yes' && names(entry, item, index, false));
    const owed = item.criteria
      .map((text, index) => (!asked(index) || gated(index) || proven(index) || named(index) ? null : `${index + 1} "${text}"${why(index)}`))
      .filter(Boolean);
    if (owed.length > 0) lines.push(`${item.id} owes a caught mutant or a checked pin for criteria ${owed.join(', ')}`);
  }
  return lines;
}

/** The refusal of a clean intent review while criteria owe: the reviewer proposes, the runner runs or checks. */
const gapRefusal = (gaps) => `verdict clean while ${gaps.join('; ')}. Propose one mutant for each under mutants, ` +
  'its criterion written <item>:<n>, or a pin under pins where its test pins reader-facing copy verbatim, ' +
  'or for a criterion whose line ends in (proof: external) or (proof: code) write the entry its line names under criteria; ' +
  'the runner runs or checks each when it records this file';

module.exports = {
  NAMED, acceptanceCriteria, criteriaOf, gapRefusal, intentMoves, itemProofs, mutantGaps, names, owedProposals, placed,
  recordedMutants, retaken, retakes,
};
