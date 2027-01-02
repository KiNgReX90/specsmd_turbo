'use strict';

/**
 * The runner runs a review's mutants, once, when it records the review (P1 of the improvement plan).
 *
 * Item review. A first review proposes one mutant per acceptance criterion a test covers, under
 * `mutants`, named by the criterion's number and repeating its opening words under `says`, which
 * the record holds to the criterion at that number (run-criterion-says.cjs):
 * `{criterion, says, file, line, find, replace, test}`. The
 * record step runs them in one batch, writes `caught` (yes, no, or none with `why`) on each, and
 * writes a `major` finding per survivor, marked `mutant: <criterion>`; a survivor makes the verdict
 * fix. A delta review's record carries the last review's entries over, reruns only the survivors and
 * the entries that never ran, and keeps the rest as they read. It proposes only where its correction
 * worked (`onCorrection`), on a line the range changed or the line a finding of the last review names, or in the
 * place of an entry that read no verdict (`answersOf`). A caught entry keeps its verdict only on the
 * line it ran on, wherever the diff since carries it. One whose find stands on any other line, of its
 * own file or another, is printed with that place and runs again there at this record, as one that
 * never ran. One the tree as it is can no longer place is kept as recorded and printed: it counts for
 * nothing (run-mutant-coverage.cjs), so its criterion is the intent review's. A released flow's
 * `{criterion, test, caught}` entry is carried while caught; one that survived names no line to break
 * again, so it is dropped and its criterion is the intent review's.
 *
 * Pins. A criterion whose test pins reader-facing copy verbatim may be held by a pin instead,
 * under `pins`, which the record checks and never runs (run-review-pins.cjs): a first item review
 * and every intent review write their own, a delta item review carries the last review's and
 * drops one that no longer stands. A pin that does not stand is refused before anything runs.
 *
 * Intent review. Its record runs, in one batch, every proposal an item review left without
 * `caught`, the survivors of the last intent review, and the intent reviewer's own proposals,
 * named `<item>:<n>` and only for a criterion that has no mutant yet. Each lands in review.yaml
 * under that name, and a survivor is a `major` finding owned by its item. Every owed proposal is
 * placed before anything is judged, followed into another file when the item moved its line
 * there; one that cannot be placed reads `caught: none` with its why, holds its criterion for
 * nobody and counts as caught for nothing, so the reviewer may propose for it in the same record.
 * An item's caught mutant whose find strayed from the line it ran on runs here as an owed one, and so
 * does one of the intent review's own (run-mutant-strayed.cjs); neither holds its criterion before
 * that run, so the reviewer may propose for it as well. In both reviews one whose test lost or changed a
 * line since it caught it runs again the same way (run-mutant-tests.cjs).
 * An item mutant recorded under the wrong criterion moves under `moved` (run-mutant-moves.cjs).
 *
 * In both reviews a carried entry may take another test: a survivor, one no run has judged, one whose test
 * selected no test, and a caught one, as when a correction renamed the case its test selects. The reviewer
 * writes its entry again with only `test` changed, on the line its find stands on now, and the record runs it
 * with that test and keeps the first one as `was`; it takes the entry's `check` too. A caught one counts again
 * only once the new test caught it. The intent review writes an item's caught entry so as `<item>:<n>`, and its
 * entry counts in that one's place (run-mutant-coverage.cjs).
 * A mutant filed by mistake is withdrawn in both as well (run-review-aside.cjs).
 * A caught check runs again alone at every record (run-mutant-checks.cjs).
 * A carried entry that read no verdict takes `check: true` the same way (run-criterion-moved.cjs rearm), in an item's
 * delta review and in the intent review.
 *
 * An item's record runs its mutants beside both lens files it signs and beside another item's
 * pending review files, which are no test's input and no mutant's target (run-mutant-runs.cjs).
 * On a tree that holds any other uncommitted work, a sibling's code included, or with another
 * mutate alive, nothing runs: an item review is recorded with its proposals owed, and its next record,
 * or the intent review, which records on a clean tree only, runs them. A delta record with a survivor to
 * run is refused there, since the survivor would lose its verdict and leave the record. What
 * the runner writes into a pending file is written again on every record, so a record that was
 * cut off records the same way the next time.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const {
  ITEM_KEYS, isMap, itemCriterion, mutantsOf, pinsOf, proposalsOf, readDoc, refuseComments, refuseNew, samePin, bad, withSays,
  READ_KEY,
  isCarried,
} = require('./run-review-file.cjs');
const { renamed, saysProblem } = require('./run-criterion-says.cjs');
const { MOVE_HOW, carryMoves } = require('./run-mutant-moves.cjs');
const {
  carryItem, due, follow, intentNames, itemNames, rearm, retest, retestHow, sameBreak, sameKeys, standing, takesTest, withWords,
} = require('./run-criterion-moved.cjs');
const { carryAside, itemWithdrawn, without } = require('./run-review-aside.cjs');
const { planting } = require('./run-correction.cjs');
const { correctedLines } = require('./run-review-delta.cjs');
const { answerLine } = require('./run-review-copy.cjs');
const { carryHere, refuseCopies } = require('./run-tree-path.cjs');
const { checkPins, pinProblem, previousPins, testPaths } = require('./run-review-pins.cjs');
const { caughtChecks } = require('./run-mutant-checks.cjs');
const { standAt } = require('./run-mutant-line.cjs');
const { intentPlaces, sameButFile, strayedLine } = require('./run-mutant-strayed.cjs');
const { checkEnded } = require('./run-mutate-check.cjs');
const { INTENT_KEYS, parseIntentReview } = require('./run-intent-review-file.cjs');
const { NOTES_KEY, rulesFor } = require('./run-review-asks.cjs');
const { reviewFollowUps } = require('./run-config-gates.cjs');
const { held, recordProofs } = require('./run-criterion-proofs.cjs');
const {
  acceptanceCriteria, gapRefusal, itemProofs, mutantGaps, names, owedProposals, placed, retaken, retakes,
} = require('./run-mutant-coverage.cjs');
const {
  busy, changedSince, checkTargets, dump, kept, locate, ownFindings, previousEntries, ranLines, runEntries, survivorFinding,
} = require('./run-mutant-runs.cjs');

const { RunError } = lib;

/** A pin as a review file keeps it, in the schema's key order. */
const keptPin = (pin) => withSays({ criterion: pin.criterion, file: pin.file, test: pin.test, text: pin.text }, pin.says);

/** An entry as a review file keeps it: the words it repeats of its criterion stay with it. */
const keptSaid = (entry) => withSays(kept(entry), entry.says);

/** The review file as the runner leaves it, in the schema's key order. */
function rewrite(abs, doc, order, changes) {
  const next = { ...doc, ...changes };
  fs.writeFileSync(abs, dump(Object.fromEntries(order.filter((key) => next[key] !== undefined).map((key) => [key, next[key]]))));
}

/**
 * A delta item review's pins: `previous`, the last review's, carried, each one that no longer stands
 * dropped with a line. The reviewer writes none of its own.
 */
function carriedPins(tree, rel, doc, owner, out, previous) {
  pinsOf(rel, doc).forEach((pin, index) => {
    if (previous.some((one) => samePin(one, pin))) return;
    throw bad(rel, `pins entry ${index + 1} is new: a delta review writes no pin. Leave pins out: the runner carries the last ` +
      'review\'s over and checks them again');
  });
  return previous.filter((pin) => {
    const problem = pinProblem(tree, pin, owner);
    if (problem) {
      out.push(`PIN ${pin.criterion} no longer holds: ${problem}, so the intent review owes criterion ${pin.criterion} ` +
        'a caught mutant or a checked pin');
    }
    return !problem;
  });
}

/**
 * The new entries of a delta item review its record runs, as proposals held to what a first review's are, and `written`,
 * the same entries as the file holds them: each on a line its correction changed, or on the line a finding of the last
 * review names (run-review-delta.cjs), or one that plants a sentence for a closed-list test. `carried` are the entries the record carries, `elsewhere` the files one may have
 * moved into, `configFile` the config the record runs on.
 */
function onCorrection(tree, rel, doc, carried, { named, elsewhere, configFile, plants }) {
  const corrected = correctedLines(tree, rel);
  const lineOf = (entry) => locate(tree, entry).line;
  const written = mutantsOf(rel, doc).filter((entry) => {
    if (entry.find === undefined) return false;
    const at = { file: path.posix.normalize(entry.file), line: lineOf(entry) };
    const stands = (one) => sameKeys(['file', 'line'], standing(tree, one, elsewhere) || {}, at);
    // On a line that holds its find an entry is a carried one only where that one stands. On any other line it is a copy of
    // one, or a retest of one that names the wrong line, which refuseNew answers with the right one.
    const known = (one) => (at.line === entry.line ? isCarried(one, entry) && stands(one)
      : isCarried(one, entry) || (takesTest(one) && sameBreak(one, entry)));
    return !carried.some(known) && (corrected(at.file, at.line || entry.line) || plants(entry));
  });
  // An entry whose find has no place keeps the line it names, so the check of the targets says what is wrong with it.
  const proposals = proposalsOf(rel, doc, named, (entry) => !written.includes(entry), plants).map((entry) => ({ ...entry, line: lineOf(entry) || entry.line }));
  refuseComments(tree, rel, proposals);
  checkTargets(tree, rel, proposals, configFile);
  return { written, proposals };
}

/** Whether `why` is a reason run-mutate-verdict.cjs or run-mutate-check.cjs gives a run that a kill or its time limit ended. */
const endedByMachine = (why) => /^killed\b|\bas a killed test file does\b/.test(why || '') || checkEnded(why);

/** Whether `why` is the reason run-mutate-check.cjs gives a test or a check that is red before any mistake. */
const redAlready = (why) => /^the (?:test|check) is red on the tree as it is\b/.test(why || '');

/**
 * A survivor leaves a record by a catch or with its line, never by a rerun the machine ended, the host never
 * started, or a test that is red on the tree as it is held back.
 */
function refuseLost(survived) {
  const red = survived.find((entry) => entry.caught === 'none' && redAlready(entry.why));
  if (red) {
    throw new RunError(`the rerun of the survivor for ${red.criterion} read nothing: ${red.why}. Its finding stands and nothing is recorded: ` +
      'send it back to the builder, whose test has to be green on the tree as it is and red on that change, commit, then run the same command again', 'MUTATE_STOPPED', 2);
  }
  const lost = survived.find((entry) => entry.unrun || (entry.caught === 'none' && endedByMachine(entry.why)));
  if (!lost) return;
  throw new RunError(`the rerun of the survivor for ${lost.criterion} read nothing: ${lost.why || lost.skipped}. Its finding stands and nothing is recorded: ` +
    'run the same command again; ended so twice, its finding goes back to the builder, whose test has to end and turn red on that change', 'MUTATE_STOPPED', 2);
}

/** The refusal of a record whose mutants the host never ran, where an owed entry would not do. */
const neverRan = (unrun) => `the host ran no test for ${unrun.map((entry) => entry.criterion).join(', ')}: ${unrun[0].skipped}. ` +
  'Nothing is recorded: run the same command again';

/**
 * The new entries a delta review may hold on any line: each answers a carried one that read no verdict, for a
 * criterion whose every carried entry read none, and takes its place. They are held to what a first review's are.
 */
function answersOf(tree, rel, doc, previous, named, configFile) {
  const open = (criterion) => {
    const own = previous.filter((one) => one.criterion === criterion);
    return own.length > 0 && own.every((one) => one.caught === 'none');
  };
  // The same mutant again is an answer only where the machine ended its run: written without a verdict, it runs once more.
  const again = (one, entry) => entry.caught === undefined && endedByMachine(one.why);
  const carried = (entry) => !open(entry.criterion) || previous.some((one) => isCarried(one, entry) && !again(one, entry));
  const answers = proposalsOf(rel, doc, named, carried);
  refuseComments(tree, rel, answers);
  checkTargets(tree, rel, answers, configFile);
  return answers;
}

/** Take the verdict of a caught entry whose find strayed from the line it ran on, or whose test changed: it is due as one that never ran. */
const runAgain = (entry) => ['caught', 'why'].forEach((key) => delete entry[key]);

/**
 * The item review's mutants, run and written into its pending file, and its pins checked. Returns the lines to print.
 * They are placed and run in `tree`; the review's files lie in `home`, which is another tree where the item's commit is
 * proven beside it, and `ready` then installs what they need there (run-record-tree.cjs).
 */
async function itemMutants(tree, context) {
  const { intent, item, rel, configFile, signs, home = tree, ready = () => {} } = context;
  const doc = readDoc(home, rel);
  const own = ownFindings(doc);
  const out = [];
  const spec = lib.readItemSpec(home, intent.id, item.id);
  const owner = { item: item.id, tests: testPaths(spec) };
  const owes = (entry) => `the intent review owes criterion ${entry.criterion} a caught mutant or a checked pin`;
  const criteria = acceptanceCriteria(fs.readFileSync(spec.file, 'utf8'));
  const named = itemCriterion(item.id, criteria);
  const elsewhere = () => changedSince(tree, rel, spec.manifest.ownership.editable);
  const where = placed(tree, intent.id, item.id, spec);
  const withdrawn = itemWithdrawn(home, rel, doc, itemNames(criteria));
  let entries;
  let pins;
  // The last review's entries under the numbers their words open now, before anything reads a number (run-criterion-moved.cjs).
  const recorded = carryHere(home, doc, previousEntries(home, rel));
  refuseCopies(home, rel, doc);
  const carry = carryItem(doc, item.review ? { mutants: recorded, pins: previousPins(home, rel) } : {}, item.id, criteria);
  out.push(...carry.lines);
  // The caught entries that count for nothing on the tree as it is.
  const fallen = [];
  if (item.review) {
    const last = without(carry.mutants, withdrawn);
    retest(tree, rel, doc, last, elsewhere);
    const answers = answersOf(tree, rel, doc, last, named, configFile);
    const { written: fresh, proposals } = onCorrection(tree, rel, doc, [...last, ...answers], { named, elsewhere, configFile, plants: planting(home, context) });
    refuseNew(rel, doc, [...last, ...answers, ...fresh], (entry) => {
      const own = last.filter((one) => one.criterion === entry.criterion && takesTest(one));
      return retestHow(tree, own.find(due) || own[0], elsewhere, 'a carried mutant');
    });
    const previous = last.filter((entry) => !answers.some((one) => one.criterion === entry.criterion));
    entries = previous.filter((entry) => entry.find !== undefined || entry.caught === 'yes');
    for (const entry of previous.filter((one) => !entries.includes(one))) {
      out.push(`MUTANT ${entry.criterion} names no line to break, so the intent review owes its criterion a caught mutant or a checked pin`);
    }
    const waits = busy(tree, signs).why;
    const caught = entries.filter((one) => one.caught === 'yes' && !carry.homeless.has(one)).map((entry) => ({ entry, at: where(entry) }))
      .filter(({ entry, at }) => {
        if (!at.strayed) return true;
        out.push(strayedLine(entry, at, waits ? 'the next' : 'this'));
        runAgain(entry);
        return false;
      }).map(({ entry, at }) => ({ entry, gone: at.why }));
    if (caught.some(({ entry, gone }) => !gone && entry.check === 'true')) ready();
    // Beside a sibling's uncommitted work a check may read that work, so it waits for the intent review's record.
    const red = waits ? () => null : await caughtChecks(tree, context.config, caught.filter(({ gone }) => !gone).map(({ entry }) => entry));
    for (const { entry, gone } of caught) {
      const why = gone || red(entry);
      if (!why) continue;
      fallen.push(entry);
      out.push(`MUTANT ${entry.criterion} (${entry.file}:${entry.line}, find ${JSON.stringify(entry.find)}) no longer stands: ${why}; ${owes(entry)}`);
    }
    rearm(rel, doc, entries);
    entries.push(...answers, ...proposals);
    pins = carriedPins(tree, rel, doc, owner, out, carry.pins);
  } else {
    entries = proposalsOf(rel, doc, named, undefined, planting(home, context));
    refuseComments(tree, rel, entries);
    checkTargets(tree, rel, entries, configFile);
    pins = pinsOf(rel, doc, named);
    checkPins(tree, rel, pins, () => owner);
  }
  const written = Array.isArray(doc.findings) ? doc.findings.length : 0;
  if (entries.length === 0 && pins.length === 0 && withdrawn.length === 0 && own.length === written) return out;

  const survived = entries.filter((entry) => entry.caught === 'no');
  // A proposal that never ran and holds no criterion any more stays as recorded; a survivor runs again whatever it holds.
  const runs = entries.filter((entry) => due(entry) && (entry.caught === 'no' || !carry.homeless.has(entry)));
  if (runs.length > 0) ready();
  const result = await runEntries(tree, runs, { configFile, rel, signs, elsewhere });
  // A survivor whose rerun never started is still one: owed, it would leave the record and read clean.
  if (result.busy && survived.length > 0) {
    throw new RunError(`no mutant could run: ${result.busy}, and the survivor of criterion ${survived[0].criterion} runs again in this record. ` +
      'Nothing is recorded: run the same command again once the tree is free', 'DIRTY');
  }
  refuseLost(survived);
  const survivors = entries.filter((entry) => entry.caught === 'no');
  // The notes stay in the file until its record moves them out (run-review-notes.cjs).
  rewrite(path.join(home, rel), doc, [...ITEM_KEYS, NOTES_KEY, READ_KEY], {
    verdict: own.length > 0 || survivors.length > 0 ? 'fix' : 'clean',
    findings: [...own, ...survivors.map((entry) => survivorFinding(entry))],
    mutants: entries.map(keptSaid),
    pins: pins.length > 0 ? pins.map(keptPin) : undefined,
    withdrawn: withdrawn.length > 0 ? withdrawn : undefined,
  });
  const answered = (one) => [...entries.filter((entry) => entry.caught === 'yes' && !fallen.includes(entry)), ...pins]
    .some((entry) => names(entry, { id: item.id, criteria }, Number(one.criterion) - 1, true));
  // One whose words open no criterion any more, or several alike, names none to owe.
  for (const entry of withdrawn.filter((one) => renamed(one, criteria) !== null && !answered(one))) {
    out.push(`MUTANT ${entry.criterion} (${entry.file}:${entry.line}, find ${JSON.stringify(entry.find)}) is withdrawn; ${owes(entry)}`);
  }
  const none = [...new Set(entries.filter((entry) => entry.tried && entry.caught === 'none').map((entry) => entry.criterion))]
    .filter((criterion) => entries.every((entry) => entry.criterion !== criterion || entry.caught === 'none'));
  const ask = none.length === 0 ? [] : [answerLine(home, rel, none)];
  return [...out, ...ranLines(result, entries, owes, true), ...ask];
}

/** The ids of the collected scan's lines, as the intent review answers them. */
function scanIds(tree, intent, owed) {
  const file = path.join(tree, owed.scanPath(tree, intent));
  const doc = fs.existsSync(file) ? lib.parseYaml(fs.readFileSync(file, 'utf8')) : null;
  return isMap(doc) && Array.isArray(doc.lines) ? doc.lines.map((line) => line && line.id).filter((id) => typeof id === 'string') : [];
}

/**
 * How the intent review names a criterion: `<item>:<n>`, an item of the intent and one of its
 * criteria. An entry that repeats the criterion's words under `says` is held to them.
 */
const intentCriterion = (proofs) => (text, entry = {}) => {
  const match = /^([^:\s]+):(\d+)$/.exec(text);
  if (!match) return `criterion reads ${text}; name it <item>:<n>, the work item and the number of its acceptance criterion`;
  const item = proofs.find((proof) => proof.id === match[1]);
  if (!item) return `names ${match[1]}, which is no work item of this intent`;
  const n = Number(match[2]);
  if (n < 1 || n > item.criteria.length) return `names criterion ${n}, and ${item.id} has ${item.criteria.length} acceptance criteria`;
  return entry.says === undefined ? null : saysProblem(item.id, item.criteria, n, entry.says);
};

/** The item and the criterion index an intent entry names, or null for a released flow's free text. */
function namedBy(proofs, entry) {
  const match = /^([^:\s]+):(\d+)$/.exec(String(entry.criterion));
  const item = match && proofs.find((proof) => proof.id === match[1]);
  return item ? { item, index: Number(match[2]) - 1 } : null;
}

/**
 * Refuse a proposal for a criterion that has a mutant: a caught one, or one this record runs. A caught
 * mutant of its item written again with only `test` changed is no second one.
 */
function refuseSecond(tree, rel, proofs, proposals, held) {
  proposals.forEach((proposal) => {
    const { item, index } = namedBy(proofs, proposal);
    const own = item.mutants.filter((mutant) => names(mutant, item, index, true));
    const caught = own.length > 0 && !own.some((one) => retakes(proposal, one) && sameKeys(['file', 'line'], proposal, one));
    const runs = held.filter((entry) => names(entry, item, index, false));
    if (caught || runs.length > 0) {
      // A mutant takes another test only as its own entry with test alone changed (run-criterion-moved.cjs retest). One this record
      // carries as caught is named only to a proposal that gives it another test on a line its find left.
      const mutant = caught ? own[0] : runs.find((entry) => entry.caught === 'no' || (entry.caught === 'yes' && retakes(proposal, entry)));
      throw bad(rel, `mutants proposes one for ${proposal.criterion}, which has a mutant ${caught ? 'its item review caught' : 'this record runs'}; ` +
        `propose only for a criterion still without one${retestHow(tree, mutant)}. ${MOVE_HOW}`);
    }
  });
}

/**
 * Every proposal an item review left owed and no earlier intent review took up, named
 * `<item>:<n>` with its words and placed on the tree as it stands (run-mutant-runs.cjs `locate`): on its line,
 * or in the file the item moved it to. One that cannot be placed reads `caught: none` with its why. A caught one
 * that strayed from the line it ran on carries under `told` the line the record prints of it.
 */
function placedOwed(tree, intent, items, carried) {
  return owedProposals(tree, intent, items)
    .map(({ item, entry, strayed, tests }) => {
      const named = { ...keptSaid(entry), criterion: `${item}:${entry.criterion}` };
      return { item, entry, named: strayed ? { ...named, told: strayedLine(named, { strayed, tests }) } : named };
    })
    .filter(({ named }) => !carried.some((one) => sameButFile(one, named)))
    .map(({ item, entry, named }) => {
      const review = path.join(lib.SPECS_DIR, 'intents', intent, 'reviews', `${item}.yaml`);
      const at = locate(tree, entry, () => changedSince(tree, review, lib.readItemSpec(tree, intent, item).manifest.ownership.editable));
      return at.why ? Object.assign(named, { caught: 'none', why: at.why, tried: true }) : standAt(named, at);
    });
}

/**
 * The recorded intent review written back as its reviewer left it, so a record runs its survivors
 * again: its own findings and pins, its verdict without the survivors, and no mutant, since the
 * record carries every one from the committed file.
 */
function reopenIntentReview(tree, rel) {
  const doc = readDoc(tree, rel);
  const own = ownFindings(doc);
  rewrite(path.join(tree, rel), doc, INTENT_KEYS, { verdict: own.length > 0 ? 'fix' : 'clean', findings: own, mutants: undefined });
}

/** The intent review's mutants, run and written into its pending file. Returns the lines to print. */
async function intentMutants(tree, context) {
  // Required here, not at the top: run-intent-owed loads run-intents, which loads run-frontier and run-review.
  const owed = require('./run-intent-owed.cjs');
  const { intent, rel } = context;
  const items = owed.intentItems(tree, intent);
  const asks = { rules: rulesFor(tree, intent), followUps: reviewFollowUps(context.config) };
  const { criteria } = parseIntentReview(tree, rel, { recorded: false, items, scanIds: scanIds(tree, intent, owed), whole: context.whole, ...asks });
  const abs = path.join(tree, rel);
  // The withdrawn mutants and the deferred findings, carried over and left out of what runs (run-review-aside.cjs).
  const aside = carryAside(tree, rel, intent, items);
  // The moves, held to their criteria and carried over, before any entry is counted (run-mutant-moves.cjs).
  const moves = carryMoves(tree, rel, intent, items, INTENT_KEYS);
  const text = fs.readFileSync(abs, 'utf8');
  const doc = readDoc(tree, rel);
  const own = ownFindings(doc);
  const counted = aside.answer(itemProofs(tree, intent, items, context.config));
  const nameNow = intentNames(tree, intent, items);
  const recorded = carryHere(tree, doc, previousEntries(tree, rel));
  refuseCopies(tree, rel, doc);
  const carried = moves.rename(aside.keep(follow(doc, 'mutants', recorded, nameNow)
    .filter((entry) => entry.find !== undefined || entry.caught === 'yes')));
  const { elsewhere, where } = intentPlaces(tree, intent, items);
  retest(tree, rel, doc, carried, elsewhere);
  // The review's own caught entries off the line each ran on: where its find stands now, or why it has no place.
  const off = new Map(carried.map((entry) => [entry, where(entry)]).filter(([, at]) => at.why || at.strayed));
  // One an earlier intent review gave another test counts by that entry alone, and a check a later item turned red on
  // the tree as it is holds its criterion no more, an item's caught one or the intent's.
  const live = counted.map((proof) => proof.mutants.filter((entry) => !retaken(proof, entry, carried)));
  const red = await caughtChecks(tree, context.config || lib.readConfig(tree), [...live.flat(), ...carried.filter((entry) => !off.has(entry))]);
  const stands = (entry) => entry.caught !== 'yes' || (red(entry) === null && !off.has(entry));
  const proofs = counted.map((proof, at) => ({ ...proof, mutants: live[at].filter(stands) }));
  const fallen = [...counted.flatMap((proof, at) => live[at].map((entry) => ({ ...entry, criterion: `${proof.id}:${entry.criterion}` }))), ...carried]
    .map((entry) => ({ entry, why: off.has(entry) ? off.get(entry).why : !stands(entry) && red(entry) })).filter(({ why }) => why)
    .map(({ entry, why }) => `MUTANT ${entry.criterion} (${entry.file}:${entry.line}, find ${JSON.stringify(entry.find)}) no longer stands: ${why}`);
  rearm(rel, doc, carried);
  // Placed before anything is judged: an owed proposal its item's code no longer holds is held by nothing and counts for nothing.
  // A set-aside one is left out before it is placed, as a carried one is.
  const fromItems = placedOwed(tree, intent, items, [...carried, ...aside.entries]);
  // One that strayed from the line it ran on takes another test where it stands now, as a carried one does.
  retest(tree, rel, doc, fromItems.filter((entry) => entry.told));
  const known = (entry) => [...carried, ...fromItems].some((one) => isCarried(one, entry) || (off.has(one) && isCarried({ ...one, ...off.get(one) }, entry)));
  const proposals = withWords(proofs, proposalsOf(rel, doc, intentCriterion(proofs), known));
  // A strayed one holds its criterion for nobody before it ran where it stands now.
  refuseSecond(tree, rel, proofs, proposals, [...carried, ...fromItems].filter((entry) => entry.caught !== 'none' && stands(entry) && !entry.told));
  const strayed = fromItems.flatMap((entry) => entry.told || []);
  for (const [entry, at] of [...off].filter(([, one]) => one.strayed)) {
    strayed.push(strayedLine(entry, at));
    runAgain(standAt(entry, at));
    off.delete(entry);
  }
  const entries = [...carried, ...fromItems, ...proposals];
  // An item's caught mutant given another test keeps its first one as `was`, as a carried entry does.
  for (const proposal of proposals) {
    const { item, index } = namedBy(counted, proposal);
    const first = item.mutants.find((mutant) => names(mutant, item, index, true) && retakes(proposal, mutant));
    if (first) proposal.was = first.was || first.test;
  }
  // The intent reviewer's own pins, checked against the item each names; the last intent review's are carried while they stand.
  const ownerOf = (pin) => {
    const { item } = namedBy(proofs, pin);
    return { item: item.id, tests: item.tests };
  };
  const lastPins = follow(doc, 'pins', previousPins(tree, rel), nameNow);
  const written = withWords(proofs, pinsOf(rel, doc, intentCriterion(proofs)));
  checkPins(tree, rel, written, ownerOf);
  const pins = [...written, ...lastPins.filter((pin) => !written.some((one) => samePin(one, pin)))
    .filter((pin) => pinProblem(tree, pin, ownerOf(pin)) === null)];
  // Each check of an item criterion runs once, before the first count, whatever the verdict reads: a file that reads
  // fix may end clean here or by a deferral, and a red check refuses before any mutant runs (run-criterion-proofs.cjs).
  const { verdicts, refused } = recordProofs(tree, intent, context.config, criteria);
  const intentProofs = held(tree, intent, context.config, proofs, criteria, verdicts);
  const gaps = (list) => (doc.verdict === 'clean' ? mutantGaps(proofs, list, pins, intentProofs) : []);
  const before = gaps(entries.filter((entry) => (entry.caught === 'yes' && stands(entry)) || due(entry)).map((entry) => ({ ...entry, caught: 'yes' })));
  if (before.length > 0) throw bad(rel, [...fallen, gapRefusal(before)].join('. '));
  if (refused.length > 0) throw bad(rel, `${refused.join('; ')}. Correct each or leave it out: a record holds no such entry whose check is not green`);
  refuseComments(tree, rel, proposals);
  checkTargets(tree, rel, proposals, context.configFile);
  if (entries.length === 0 && pins.length === 0 && own.length === (Array.isArray(doc.findings) ? doc.findings.length : 0)) return [];

  const survived = entries.filter((entry) => entry.caught === 'no');
  const result = await runEntries(tree, entries.filter(due), { configFile: context.configFile, rel });
  if (result.busy) throw new RunError(`no mutant could run: ${result.busy}. Nothing is recorded: run the same command again`, 'DIRTY');
  refuseLost(survived);
  const survivors = entries.filter((entry) => entry.caught === 'no');
  const ownedBy = (entry) => ({ owner: entry.criterion.split(':')[0] });
  const verdict = own.length > 0 || survivors.length > 0 ? 'fix' : 'clean';
  rewrite(abs, doc, [...INTENT_KEYS, READ_KEY], {
    verdict,
    findings: [...own, ...survivors.map((entry) => survivorFinding(entry, ownedBy(entry)))],
    mutants: entries.map(keptSaid),
    pins: pins.length > 0 ? pins.map(keptPin) : undefined,
  });
  const after = verdict === 'clean'
    ? mutantGaps(proofs, entries.filter(stands), pins, held(tree, intent, context.config, proofs, criteria, verdicts)) : [];
  if (after.length > 0) {
    fs.writeFileSync(abs, text);
    const unrun = entries.filter((entry) => entry.unrun);
    if (unrun.length > 0) throw new RunError(neverRan(unrun), 'MUTATE_STOPPED', 2);
    throw bad(rel, gapRefusal(after));
  }
  const owes = (entry) => (proposals.some((one) => one.criterion === entry.criterion)
    ? `this record's own proposal for ${entry.criterion} stands in its place` : `propose another for ${entry.criterion} in the next intent review`);
  return [...fallen, ...strayed, ...ranLines(result, entries, owes)];
}

module.exports = { endedByMachine, intentMutants, itemMutants, redAlready, reopenIntentReview };
