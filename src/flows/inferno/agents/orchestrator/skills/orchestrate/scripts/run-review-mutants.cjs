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
 * place of an entry that read no verdict (`answersOf`). A caught
 * entry the tree as it is can no longer place is kept as recorded and printed: it counts for
 * nothing (run-mutant-coverage.cjs), so its criterion is the intent review's. A released
 * flow's `{criterion, test, caught}` entry is carried while caught; one that survived names no line
 * to break again, so it is dropped and its criterion is the intent review's.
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
 * A carried entry that read no verdict takes `check: true` the same way (rearm below), in an item's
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
  ITEM_KEYS, isMap, itemCriterion, mutantsOf, pinsOf, proposalsOf, readDoc, refuseComments, refuseNew, sameMutant, samePin, bad, withSays,
  READ_KEY,
  isCarried,
} = require('./run-review-file.cjs');
const { saysProblem } = require('./run-criterion-says.cjs');
const { MOVE_HOW, carryMoves } = require('./run-mutant-moves.cjs');
const { carryAside, itemWithdrawn, without } = require('./run-review-aside.cjs');
const { correctedLines } = require('./run-review-delta.cjs');
const { answerLine } = require('./run-review-copy.cjs');
const { checkPins, pinProblem, previousPins, testPaths } = require('./run-review-pins.cjs');
const { caughtChecks } = require('./run-mutant-checks.cjs');
const { checkEnded } = require('./run-mutate-check.cjs');
const { NO_TEST } = require('./run-mutate-verdict.cjs');
const { INTENT_KEYS, parseIntentReview } = require('./run-intent-review-file.cjs');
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

/** An item review's entry as its file keeps it: the words it repeats of its criterion stay with it. */
const keptSaid = (entry) => withSays(kept(entry), entry.says);

const sameKeys = (keys, a, b) => keys.every((key) => String(a[key]) === String(b[key]));

/** An entry still to run: a proposal that never ran, or one whose test stayed green. */
const due = (entry) => entry.find !== undefined && (entry.caught === undefined || entry.caught === 'no');

/** An entry that takes another test: one still to run, a caught one, and one whose test selected no test. */
const takesTest = (entry) => due(entry) || (entry.find !== undefined && (entry.caught === 'yes' || (entry.caught === 'none' && entry.why === NO_TEST)));

/** The review file as the runner leaves it, in the schema's key order. */
function rewrite(abs, doc, order, changes) {
  const next = { ...doc, ...changes };
  fs.writeFileSync(abs, dump(Object.fromEntries(order.filter((key) => next[key] !== undefined).map((key) => [key, next[key]]))));
}

/**
 * A delta item review's pins: the last review's, carried, each one that no longer stands dropped
 * with a line. The reviewer writes none of its own.
 */
function carriedPins(tree, rel, doc, owner, out) {
  const previous = previousPins(tree, rel);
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
 * review names (run-review-delta.cjs). `carried` are the entries the record carries, `elsewhere` the files one may have
 * moved into, `configFile` the config the record runs on.
 */
function onCorrection(tree, rel, doc, carried, { named, elsewhere, configFile }) {
  const corrected = correctedLines(tree, rel);
  const lineOf = (entry) => locate(tree, entry).line;
  const written = mutantsOf(rel, doc).filter((entry) => {
    if (entry.find === undefined) return false;
    const at = { file: path.posix.normalize(entry.file), line: lineOf(entry) };
    const stands = (one) => sameKeys(['file', 'line'], standing(tree, one, elsewhere) || {}, at);
    // On a line that holds its find an entry is a carried one only where that one stands. On any other line it is a copy of
    // one, or a retest of one that names the wrong line, which refuseNew answers with the right one.
    const known = (one) => (at.line === entry.line ? isCarried(one, entry) && stands(one)
      : isCarried(one, entry) || (takesTest(one) && sameKeys(['criterion', 'find', 'replace'], one, entry)));
    return !carried.some(known) && corrected(at.file, at.line || entry.line);
  });
  // An entry whose find has no place keeps the line it names, so the check of the targets says what is wrong with it.
  const proposals = proposalsOf(rel, doc, named, (entry) => !written.includes(entry)).map((entry) => ({ ...entry, line: lineOf(entry) || entry.line }));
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

/** The item review's mutants, run and written into its pending file, and its pins checked. Returns the lines to print. */
async function itemMutants(tree, context) {
  const { intent, item, rel, configFile, signs } = context;
  const doc = readDoc(tree, rel);
  const own = ownFindings(doc);
  const out = [];
  const spec = lib.readItemSpec(tree, intent.id, item.id);
  const owner = { item: item.id, tests: testPaths(spec) };
  const owes = (entry) => `the intent review owes criterion ${entry.criterion} a caught mutant or a checked pin`;
  const criteria = acceptanceCriteria(fs.readFileSync(spec.file, 'utf8'));
  const named = itemCriterion(item.id, criteria);
  const elsewhere = () => changedSince(tree, rel, spec.manifest.ownership.editable);
  const where = placed(tree, intent.id, item.id, spec);
  const withdrawn = itemWithdrawn(tree, rel, doc);
  let entries;
  let pins;
  // The caught entries that count for nothing on the tree as it is.
  const fallen = [];
  if (item.review) {
    const last = without(previousEntries(tree, rel), withdrawn);
    retest(tree, rel, doc, last, elsewhere);
    const answers = answersOf(tree, rel, doc, last, named, configFile);
    const { written: fresh, proposals } = onCorrection(tree, rel, doc, [...last, ...answers], { named, elsewhere, configFile });
    refuseNew(rel, doc, [...last, ...answers, ...fresh], (entry) => {
      const own = last.filter((one) => one.criterion === entry.criterion && takesTest(one));
      return retestHow(tree, own.find(due) || own[0], elsewhere, 'a carried mutant');
    });
    const previous = last.filter((entry) => !answers.some((one) => one.criterion === entry.criterion));
    entries = previous.filter((entry) => entry.find !== undefined || entry.caught === 'yes');
    for (const entry of previous.filter((one) => !entries.includes(one))) {
      out.push(`MUTANT ${entry.criterion} names no line to break, so the intent review owes its criterion a caught mutant or a checked pin`);
    }
    const caught = entries.filter((one) => one.caught === 'yes').map((entry) => ({ entry, gone: where(entry).why }));
    // Beside a sibling's uncommitted work a check may read that work, so it waits for the intent review's record.
    const red = busy(tree, signs).why ? () => null : await caughtChecks(tree, context.config, caught.filter(({ gone }) => !gone).map(({ entry }) => entry));
    for (const { entry, gone } of caught) {
      const why = gone || red(entry);
      if (!why) continue;
      fallen.push(entry);
      out.push(`MUTANT ${entry.criterion} (${entry.file}:${entry.line}, find ${JSON.stringify(entry.find)}) no longer stands: ${why}; ${owes(entry)}`);
    }
    rearm(rel, doc, entries);
    entries.push(...answers, ...proposals);
    pins = carriedPins(tree, rel, doc, owner, out);
  } else {
    entries = proposalsOf(rel, doc, named);
    refuseComments(tree, rel, entries);
    checkTargets(tree, rel, entries, configFile);
    pins = pinsOf(rel, doc, named);
    checkPins(tree, rel, pins, () => owner);
  }
  const written = Array.isArray(doc.findings) ? doc.findings.length : 0;
  if (entries.length === 0 && pins.length === 0 && withdrawn.length === 0 && own.length === written) return out;

  const survived = entries.filter((entry) => entry.caught === 'no');
  const result = await runEntries(tree, entries.filter(due), { configFile, rel, signs, elsewhere });
  // A survivor whose rerun never started is still one: owed, it would leave the record and read clean.
  if (result.busy && survived.length > 0) {
    throw new RunError(`no mutant could run: ${result.busy}, and the survivor of criterion ${survived[0].criterion} runs again in this record. ` +
      'Nothing is recorded: run the same command again once the tree is free', 'DIRTY');
  }
  refuseLost(survived);
  const survivors = entries.filter((entry) => entry.caught === 'no');
  rewrite(path.join(tree, rel), doc, [...ITEM_KEYS, READ_KEY], {
    verdict: own.length > 0 || survivors.length > 0 ? 'fix' : 'clean',
    findings: [...own, ...survivors.map((entry) => survivorFinding(entry))],
    mutants: entries.map(keptSaid),
    pins: pins.length > 0 ? pins.map(keptPin) : undefined,
    withdrawn: withdrawn.length > 0 ? withdrawn : undefined,
  });
  const answered = (one) => [...entries.filter((entry) => entry.caught === 'yes' && !fallen.includes(entry)), ...pins]
    .some((entry) => names(entry, { id: item.id, criteria }, Number(one.criterion) - 1, true));
  for (const entry of withdrawn.filter((one) => !answered(one))) {
    out.push(`MUTANT ${entry.criterion} (${entry.file}:${entry.line}, find ${JSON.stringify(entry.find)}) is withdrawn; ${owes(entry)}`);
  }
  const none = [...new Set(entries.filter((entry) => entry.tried && entry.caught === 'none').map((entry) => entry.criterion))]
    .filter((criterion) => entries.every((entry) => entry.criterion !== criterion || entry.caught === 'none'));
  const ask = none.length === 0 ? [] : [answerLine(tree, rel, none)];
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
      // A mutant takes another test only as its own entry with test alone changed (retest below). One this record
      // carries as caught is named only to a proposal that gives it another test on a line its find left.
      const mutant = caught ? own[0] : runs.find((entry) => entry.caught === 'no' || (entry.caught === 'yes' && retakes(proposal, entry)));
      throw bad(rel, `mutants proposes one for ${proposal.criterion}, which has a mutant ${caught ? 'its item review caught' : 'this record runs'}; ` +
        `propose only for a criterion still without one${retestHow(tree, mutant)}. ${MOVE_HOW}`);
    }
  });
}

/** Two entries are one mutant wherever its line went: a placed entry keeps all but its file. */
const sameButFile = (a, b) => sameMutant({ ...a, file: b.file }, b);

/**
 * Every proposal an item review left owed and no earlier intent review took up, named
 * `<item>:<n>` and placed on the tree as it stands (run-mutant-runs.cjs `locate`): on its line,
 * or in the file the item moved it to. One that cannot be placed reads `caught: none` with its why.
 */
function placedOwed(tree, intent, items, carried) {
  return owedProposals(tree, intent, items)
    .map(({ item, entry }) => ({ item, entry, named: { ...kept(entry), criterion: `${item}:${entry.criterion}` } }))
    .filter(({ named }) => !carried.some((one) => sameButFile(one, named)))
    .map(({ item, entry, named }) => {
      const review = path.join(lib.SPECS_DIR, 'intents', intent, 'reviews', `${item}.yaml`);
      const at = locate(tree, entry, () => changedSince(tree, review, lib.readItemSpec(tree, intent, item).manifest.ownership.editable));
      return Object.assign(named, at.why ? { caught: 'none', why: at.why, tried: true } : at);
    });
}

/** A carried entry as it stands on the tree now, on the file and line its find is at, or null when it has no place. */
function standing(tree, entry, elsewhere) {
  const at = locate(tree, entry, elsewhere);
  return at.why ? null : { ...entry, ...at };
}

/** How the reviewer gives `one`, a mutant that takes another test, that test; nothing without one that has a place. `caught` names a caught one. */
function retestHow(tree, one, elsewhere, caught = 'that mutant') {
  const now = one && standing(tree, one, elsewhere);
  const whose = now && ({ no: 'its survivor', yes: caught }[now.caught] || 'its entry no run has judged');
  return now ? `. To give ${whose} another test, write that entry again (${now.file}:${now.line}, find ${JSON.stringify(now.find)}, ` +
    `replace ${JSON.stringify(now.replace)}) with only test changed, as when a correction renamed the case its test selects` : '';
}

/**
 * A carried entry the reviewer gave another test: its entry names the criterion, find and replace of the
 * carried one, the file and line that find stands on now, and a test the carried one never ran with, whatever
 * the entry itself holds under `was`. The carried one takes that test, keeps its first one as `was`, and runs
 * again in this record: a survivor, one no run has judged, a caught one, and one whose test selected no test.
 * Any other entry for its criterion stays a second mutant.
 */
function retest(tree, rel, doc, carried, elsewhere) {
  for (const entry of mutantsOf(rel, doc)) {
    const now = carried.filter((one) => takesTest(one) && sameKeys(['criterion', 'find', 'replace'], one, entry) && ![one.test, one.was].includes(entry.test))
      .map((one) => ({ one, at: standing(tree, one, elsewhere) })).find(({ at }) => at && sameKeys(['file', 'line'], at, entry));
    if (!now) continue;
    const { one, at } = now;
    Object.assign(one, { file: at.file, line: at.line, was: one.was || one.test, test: entry.test, check: entry.check });
    // A survivor reads caught no, so it is due as it stands; any other loses its verdict and is due without one.
    if (one.caught !== 'no') ['caught', 'why'].forEach((key) => delete one[key]);
  }
}

/**
 * A carried entry that read no verdict, its test a bare check the runner could not read, written
 * again with `check: true`: it takes the key and runs again in this record as a check. `sameMutant`
 * stays blind to the key, since the key says how a test's exit is read and not which mistake it
 * catches, so the entry is the one carried and never a second mutant, and a withdrawn or deferred
 * copy recorded without the key still names it. An entry recorded caught yes or no never takes the
 * key: a caught one stays as recorded, and a survivor reruns as the survivor it is.
 */
function rearm(rel, doc, carried) {
  for (const entry of mutantsOf(rel, doc).filter((one) => one.check === 'true')) {
    const none = carried.find((one) => one.caught === 'none' && isCarried(one, entry));
    // Without caught it is due again; the run writes its caught and its why anew.
    if (none) delete Object.assign(none, { check: 'true' }).caught;
  }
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
  const { criteria } = parseIntentReview(tree, rel, { recorded: false, items, scanIds: scanIds(tree, intent, owed), whole: context.whole });
  const abs = path.join(tree, rel);
  // The withdrawn mutants and the deferred findings, carried over and left out of what runs (run-review-aside.cjs).
  const aside = carryAside(tree, rel, intent, items);
  // The moves, held to their criteria and carried over, before any entry is counted (run-mutant-moves.cjs).
  const moves = carryMoves(tree, rel, intent, items, INTENT_KEYS);
  const text = fs.readFileSync(abs, 'utf8');
  const doc = readDoc(tree, rel);
  const own = ownFindings(doc);
  const counted = aside.answer(itemProofs(tree, intent, items, context.config));
  const carried = moves.rename(aside.keep(previousEntries(tree, rel).filter((entry) => entry.find !== undefined || entry.caught === 'yes')));
  retest(tree, rel, doc, carried);
  // One an earlier intent review gave another test counts by that entry alone, and a check a later item turned red on
  // the tree as it is holds its criterion no more, an item's caught one or the intent's.
  const live = counted.map((proof) => proof.mutants.filter((entry) => !retaken(proof, entry, carried)));
  const red = await caughtChecks(tree, context.config || lib.readConfig(tree), [...live.flat(), ...carried]);
  const stands = (entry) => entry.caught !== 'yes' || red(entry) === null;
  const proofs = counted.map((proof, at) => ({ ...proof, mutants: live[at].filter(stands) }));
  const fallen = [...counted.flatMap((proof, at) => live[at].map((entry) => ({ ...entry, criterion: `${proof.id}:${entry.criterion}` }))), ...carried]
    .filter((entry) => !stands(entry))
    .map((entry) => `MUTANT ${entry.criterion} (${entry.file}:${entry.line}, find ${JSON.stringify(entry.find)}) no longer stands: ${red(entry)}`);
  rearm(rel, doc, carried);
  // Placed before anything is judged: an owed proposal its item's code no longer holds is held by nothing and counts for nothing.
  // A set-aside one is left out before it is placed, as a carried one is.
  const fromItems = placedOwed(tree, intent, items, [...carried, ...aside.entries]);
  const proposals = proposalsOf(rel, doc, intentCriterion(proofs), (entry) => [...carried, ...fromItems].some((one) => isCarried(one, entry)));
  refuseSecond(tree, rel, proofs, proposals, [...carried, ...fromItems].filter((entry) => entry.caught !== 'none' && stands(entry)));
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
  const written = pinsOf(rel, doc, intentCriterion(proofs));
  checkPins(tree, rel, written, ownerOf);
  const pins = [...written, ...previousPins(tree, rel).filter((pin) => !written.some((one) => samePin(one, pin)))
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
    mutants: entries.map(kept),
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
  return [...fallen, ...ranLines(result, entries, owes)];
}

module.exports = { intentMutants, itemMutants, reopenIntentReview };
