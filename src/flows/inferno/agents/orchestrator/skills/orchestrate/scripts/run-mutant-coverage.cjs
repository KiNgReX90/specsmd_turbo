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
 * A caught mutant of either review counts only on the line its run read, wherever the diff since
 * carries it (`placed` below, and run-mutant-strayed.cjs for the intent review's own): one whose line a
 * correction or a fold rewrote proves nothing about the code that replaced it. When its find stands on
 * any other line, of its own file or another, it `strayed` there: it counts for nothing until the next
 * record ran it there, and the intent review's record runs an item's as a proposal that never ran.
 * One whose test changed since it caught it is held the same way (run-mutant-tests.cjs).
 * With no place left, its criterion is the intent review's again.
 * One the intent review gave another test, its entry written again with only `test` changed, counts by
 * that entry alone (`retaken` below), so a test that selects nothing any more never counts beside it.
 * A pin counts from either review too (run-review-pins.cjs): the intent review's once its record
 * checked it, an item review's while it still stands in the tree as it is.
 *
 * A criterion whose line ends in a gate mark, `(gate: <name>)`, owes neither: the gate proves it
 * (run-criterion-marks.cjs). It keeps its number, so every recorded mutant names what it named,
 * unless its mark came after the item's first review outside a commit of its intent's specs alone, or names
 * a command or lane the config the call runs with does not hold (`gateHeld`), or an integrate
 * command with no green proof for the tree (`markGap`). The plan lint holds an open item's marks to
 * the config; this holds every mark that counts, a completed item's too, so a mark added to it later
 * in a commit of its intent's specs alone counts only when the gate, or integrate, runs what it names.
 * Nor does a mark prove a count its command never runs (run-criterion-count.cjs).
 * A criterion struck in place, `~~<text>~~`, as when a later item removed what it asks for, is owed
 * like any other until its line ends in such a mark, and its owed line says so.
 *
 * A criterion whose line ends in a proof mark, `(proof: external)` or `(proof: code)`, not late, is
 * held as well by an entry of the intent review's `criteria` of that proof that names it with no
 * problem (run-criterion-proofs.cjs held). A criterion with no proof mark is counted as before,
 * whatever `criteria` holds.
 *
 * An item mutant the intent review moved, under `moved`, counts for the criterion it was moved to
 * and no longer for the one its item review recorded (run-mutant-moves.cjs): a review recorded
 * before its entries repeated their criterion's words may have numbered them wrong. An entry that
 * repeats them, under `says`, was checked when it was recorded and is never moved. It counts for
 * the one criterion those words open as the spec stands, never for its number alone, so a commit
 * that inserts or removes a criterion credits nothing to a neighbour (run-criterion-says.cjs).
 *
 * An item's mutant and its pin count only for words its review read: a criterion that does not
 * stand, its mark aside, in the spec at the commit of the item's last recorded review is `rewritten`
 * since, and no entry of that review counts for it, a proposal it left owed included. It is owed
 * as one whose line of code was rewritten is, and the intent review's dispatch names it.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { pinProblem, testPaths } = require('./run-review-pins.cjs');
const { acceptanceCriteria, gateMark, homes, lateMarks, lookedUnder, markGap, proofMark, unmarked, unread } = require('./run-criterion-marks.cjs');
const { opened, renamed } = require('./run-criterion-says.cjs');
const { countCheck, unrunCount } = require('./run-criterion-count.cjs');
const { integrateAgainCall } = require('./run-call.cjs');
const { runLines } = require('./run-mutant-line.cjs');
const { changedSince, locate } = require('./run-mutant-runs.cjs');
const { heldToTest } = require('./run-mutant-tests.cjs');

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

/** The moves the intent review holds, as `{ item, from, to, says }` with both numbers 1-based; a malformed entry moves nothing. */
function intentMoves(tree, intentId) {
  const doc = reviewDoc(tree, intentId, ['review.yaml']);
  const moved = doc && Array.isArray(doc.moved) ? doc.moved : [];
  return moved.flatMap((entry) => {
    const from = entry && NAMED.exec(String(entry.from));
    const to = entry && NAMED.exec(String(entry.criterion));
    return from && to && from[1] === to[1] ? [{ item: from[1], from: Number(from[2]), to: Number(to[2]), says: entry.says }] : [];
  });
}

/**
 * The item review's mutants of `itemId`, each under the criterion it counts for as the spec stands:
 * an entry its item review recorded under a moved number, without `says`, takes the number and the
 * words of its move, and every entry with words the number they open. One whose words open none or
 * several is left out: it holds no criterion. `criteria` lets a released flow's free-text name match
 * as it does when it counts.
 */
function movedMutants(tree, intentId, itemId, criteria, moves = intentMoves(tree, intentId)) {
  const own = moves.filter((one) => one.item === itemId);
  return recordedMutants(tree, intentId, itemId).map((entry) => {
    const one = entry.says === undefined && own.find((move) => names(entry, { id: itemId, criteria }, move.from - 1, true));
    return renamed(one ? { ...entry, criterion: String(one.to), says: one.says } : entry, criteria);
  }).filter(Boolean);
}

/**
 * The 0-based indexes of the criteria that do not stand in the spec the item's last review read, as
 * the header says. Without a recorded review, or with one of a commit this clone does not hold, none is.
 */
function rewritten(tree, intentId, itemId, specFile, criteria) {
  const doc = reviewDoc(tree, intentId, ['reviews', `${itemId}.yaml`]);
  const commit = doc && doc.commit ? String(doc.commit).trim() : null;
  if (!commit) return [];
  // A review is only ever recorded before the archive, so the spec stands at its live home there.
  const [live] = homes(path.relative(tree, specFile).split(path.sep).join('/'));
  const read = lib.git(tree, ['show', `${commit}:${live}`], { tolerate: true });
  if (read === null) return [];
  const then = new Set(acceptanceCriteria(read).map(unmarked));
  return criteria.flatMap((text, index) => (then.has(unmarked(text)) ? [] : [index]));
}

/** Whether an entry of `itemId`'s review names no criterion of `fresh`, those rewritten since that review. */
const readBy = (id, criteria, fresh) => (entry) => !fresh.some((index) => names(entry, { id, criteria }, index, true));

/** Every criterion of the intent's items no item review read as it stands, as `<item>:<n>`, for the intent review's dispatch. */
const rewrittenNames = (tree, intentId, ids) => ids.flatMap((id) => {
  const { file } = lib.readItemSpec(tree, intentId, id);
  return rewritten(tree, intentId, id, file, acceptanceCriteria(fs.readFileSync(file, 'utf8'))).map((index) => `${id}:${index + 1}`);
});

/**
 * The proposals an item review recorded that no run judged where they stand, each with the item that owes it, under the
 * criterion it counts for (movedMutants): one that never ran, and a caught one whose find strayed from the line it ran
 * on, its place under `strayed`, or whose test changed since, under `tests` as well, its verdict left out.
 */
const owedProposals = (tree, intentId, ids) => {
  const moves = intentMoves(tree, intentId);
  return ids.flatMap((id) => {
    const criteria = criteriaOf(tree, intentId, id);
    const spec = lib.readItemSpec(tree, intentId, id);
    const where = placed(tree, intentId, id, spec);
    const owed = movedMutants(tree, intentId, id, criteria, moves).filter((entry) => typeof entry.find === 'string').flatMap((entry) => {
      if (entry.caught === undefined) return [{ item: id, entry }];
      const { strayed, tests } = entry.caught === 'yes' ? where(entry) : {};
      return strayed ? [{ item: id, entry: { ...entry, caught: undefined }, strayed, tests }] : [];
    });
    if (owed.length === 0) return [];
    const read = readBy(id, criteria, rewritten(tree, intentId, id, spec.file, criteria));
    return owed.filter(({ entry }) => read(entry));
  });
};

/** The acceptance criteria of an item, in order. */
const criteriaOf = (tree, intentId, itemId) => acceptanceCriteria(fs.readFileSync(lib.readItemSpec(tree, intentId, itemId).file, 'utf8'));

/**
 * Where an entry of `itemId`'s review stands on the tree now (run-mutant-runs.cjs `locate`), followed
 * into the files the item changed since its first review: `{ why }` when it has no place, and
 * `strayed`, that place, for a caught one the diff since its run does not carry there or whose test changed
 * since, those files under `tests`, which runs again at the next record and counts for nothing before. Those files are read from the live path's
 * history, which holds that review's first commit after the archive too, and only when the entry's own
 * file no longer holds it. An entry that names no line, a released flow's, stands as recorded. `spec`
 * is the item's (run-lib.cjs readItemSpec).
 */
function placed(tree, intentId, itemId, spec) {
  const rel = path.posix.join(lib.SPECS_DIR, 'intents', intentId, 'reviews', `${itemId}.yaml`);
  // The manifest's ownership is read only here: an item never reviewed may have none.
  const elsewhere = () => changedSince(tree, rel, spec.manifest.ownership.editable);
  const { based } = runLines(tree, rel);
  const where = heldToTest(tree, (entry) => locate(tree, entry, elsewhere));
  return (entry) => (typeof entry.find === 'string' ? where(based(entry)) : {});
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
 * What each item of the intent needs: its criteria, those `rewritten` since its last review, how its
 * tests prove them, its manifest's test paths, its own caught mutants that stand on the line they ran
 * on, those that `strayed` from it or whose test changed, and its own pins that still stand, all for words that review read,
 * and its marks that count for nothing: late ones, under `unheld` those the config does not hold, and
 * under `unproven` those of an integrate command with no green proof, which `integrate` runs. `config`
 * is the one the call runs with; without one the tree's own is read, and only for a mark.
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
    const fresh = rewritten(tree, intentId, id, spec.file, criteria);
    const read = readBy(id, criteria, fresh);
    const caught = movedMutants(tree, intentId, id, criteria, moves).filter((entry) => entry.caught === 'yes' && read(entry))
      .map((entry) => ({ entry, at: where(entry) }));
    return {
      id,
      criteria,
      late,
      rewritten: fresh,
      ...markGaps(tree, criteria, late, configOf),
      integrate: integrateAgainCall(tree, []),
      tested: tests.length > 0,
      unread: movedMutants(tree, intentId, id, criteria, moves).filter((entry) => entry.caught === 'none'),
      tests,
      withdrawn: recorded(tree, intentId, id, 'withdrawn'),
      mutants: caught.filter(({ at }) => !at.why && !at.strayed).map(({ entry, at }) => ({ ...entry, ...at, at: undefined })),
      strayed: caught.filter(({ at }) => at.strayed).map(({ entry, at }) => ({ ...entry, strayed: at.strayed, tests: at.tests })),
      pins: recorded(tree, intentId, id, 'pins').filter((pin) => read(pin) && pinProblem(tree, pin, { item: id, tests }) === null),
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
 * (`<item>:2`). The criterion's text names it in either. One that repeats words under `says` names
 * the one criterion they open, whatever its number, and none when they open none or several.
 */
function names(mutant, item, index, own) {
  const said = norm(mutant.criterion);
  if (said === norm(item.criteria[index])) return true;
  const number = own ? /^(?:ac-?\s*)?#?(\d+)\b/.exec(said) : new RegExp(`^${item.id.toLowerCase()}\\s*[:#]\\s*(?:ac-?\\s*)?(\\d+)\\b`).exec(said);
  if (number && mutant.says !== undefined) {
    const at = opened(item.criteria, mutant.says);
    return at.length === 1 && at[0] === index;
  }
  return Boolean(number) && Number(number[1]) === index + 1;
}

const LATE = (kind) => ` (its ${kind} mark came after the item's first review, outside a commit of its intent's specs alone)`;
const RECORD = {
  code: (name) => ` (its line ends in (proof: code): record ${name} under criteria with proof: code and where, ` +
    'a check the record runs green on the tree)',
  external: (name) => ` (its line ends in (proof: external): record ${name} under criteria with proof: external, evidence, ` +
    "a file under the intent's evidence folder, at, the commit it was taken on, and where, a check of that file the record runs green)",
};
const UNHELD = (name) => ` (its gate mark names ${name}, which the config's verification block does not hold: ` +
  "correct the mark in a commit of its intent's specs alone, or prove the criterion)";
const UNREAD = (kind) => ` (its line holds a ${kind} mark that does not end it: end the line on the mark` +
  `${kind === 'proof' ? ', (proof: external) or (proof: code),' : ''} in a commit of its intent's specs alone)`;
const STRUCK = ' (struck: end its line with the gate mark of the command that runs the pin that holds its absence, ' +
  "in a commit of its intent's specs alone, or prove it)";
const UNPROVEN = (name, call, under) => ` (its gate mark names ${name}, a command of verification.integrate with no green proof for this tree under ${under}: ` +
  `run ${call} to prove it, or prove the criterion)`;
const REWRITTEN = " (no item review read these words, so no mutant or pin of its item's review counts for it)";
const STRAYED = (entry) => (entry.tests
  ? ` (its mutant was caught at ${entry.file}:${entry.line} by a test that lost or changed a line since, in ${entry.tests.join(', ')}: the next record runs it again)`
  : ` (its mutant was caught at ${entry.file}:${entry.line} and its find stands now at ${entry.strayed}, where no run judged it: the next record runs it there)`);
const UNCOUNTED = (name, count) => ` (its gate mark names ${name}, which never runs its count ${count}: propose ${countCheck(count)}, with check: true)`;

/**
 * One line per item that still owes a caught mutant or a checked pin, naming the criteria it owes.
 * `intentPins` are the intent review's pins, which its record checked. A criterion with a gate
 * mark owes none, unless the item lists its index under `late`, `unheld`, `unproven` or `uncounted`.
 * `intentProofs` are the intent review's entries for proof marks, each with its `problem`
 * (run-criterion-proofs.cjs held): one with none holds the marked criterion it names. A caught entry of
 * `intentMutants` marked `fallen` does not stand on the line it ran on any more (run-mutant-strayed.cjs) and holds nothing.
 */
function mutantGaps(items, intentMutants, intentPins = [], intentProofs = []) {
  const lines = [];
  const caught = intentMutants.filter((entry) => entry.caught === 'yes' && !entry.fallen);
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
    // An item's strayed mutant the intent review holds an entry of is that entry's to answer.
    const taken = (entry, index) => intentMutants.some((one) => one.find === entry.find && one.replace === entry.replace && names(one, item, index, false));
    const strayed = (index) => intentMutants.find((entry) => entry.strayed && names(entry, item, index, false)) ||
      (item.strayed || []).find((entry) => names(entry, item, index, true) && !taken(entry, index));
    const why = (index) => {
      if (late(index)) return LATE(kind(index) === null ? 'gate' : 'proof');
      if (unheld(index)) return UNHELD(gateMark(item.criteria[index]));
      if (uncounted(index)) return UNCOUNTED(gateMark(item.criteria[index]), uncounted(index));
      if (unproven(index)) return UNPROVEN(gateMark(item.criteria[index]), item.integrate, item.under);
      if (kind(index) !== null) return marked(index);
      const [missed] = unread(item.criteria[index]);
      if (missed) return UNREAD(missed);
      if (item.criteria[index].startsWith('~~')) return STRUCK;
      if ((item.rewritten || []).includes(index)) return REWRITTEN;
      return strayed(index) ? STRAYED(strayed(index)) : '';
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
  recordedMutants, retaken, retakes, rewrittenNames,
};
