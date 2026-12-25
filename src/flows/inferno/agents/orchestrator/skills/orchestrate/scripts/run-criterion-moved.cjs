'use strict';

/**
 * A review's recorded entries as its next record carries them: under the numbers their criteria have
 * now, and with what the reviewer wrote for one, another test (retest) or `check: true` (rearm).
 *
 * A commit of the spec that inserts or removes a criterion renumbers every one after it. An entry
 * that repeats its criterion's words under `says` counts by them wherever it is counted
 * (run-criterion-says.cjs), and the next record writes the number they open, so a review file never
 * names a neighbour. A copy of a recorded entry the reviewer wrote into its pending file, as to give
 * a mutant another test, carries the recorded number and follows it. An entry that repeats other words
 * is no copy: a delta's new mutant names the spec as it stands, and keeps the number it was given.
 *
 * The intent reviewer may leave the words out, since its record is made on the spec it read. That
 * record writes them then (`withWords`), so its own entries keep their criterion too. An entry
 * without `says`, as a released flow recorded it, goes by its number.
 */

const { gateMark } = require('./run-criterion-marks.cjs');
const { agree, opened, opening, renamed } = require('./run-criterion-says.cjs');
const { NAMED, criteriaOf, names } = require('./run-mutant-coverage.cjs');
const { standAt } = require('./run-mutant-line.cjs');
const { locate } = require('./run-mutant-runs.cjs');
const { NO_TEST } = require('./run-mutate-verdict.cjs');
const { isCarried, mutantsOf, samePin } = require('./run-review-file.cjs');

const sameKeys = (keys, a, b) => keys.every((key) => String(a[key]) === String(b[key]));

/** Whether two entries make the same mistake for one criterion, whatever test each runs and wherever its line went. */
const sameBreak = (a, b) => sameKeys(['criterion', 'find', 'replace'], a, b) && agree(a, b);

/** An entry still to run: a proposal that never ran, or one whose test stayed green. */
const due = (entry) => entry.find !== undefined && (entry.caught === undefined || entry.caught === 'no');

/** An entry that takes another test: one still to run, a caught one, and one whose test selected no test. */
const takesTest = (entry) => due(entry) || (entry.find !== undefined && (entry.caught === 'yes' || (entry.caught === 'none' && entry.why === NO_TEST)));

/** The entries of `last` as `name` names them now, each copy of one under `key` of the pending `doc` renamed with it. */
function follow(doc, key, last, name) {
  const now = last.map(name);
  // A mutant's copy may name the file its line moved to; a pin on another text or file is another pin.
  const isCopy = (one, written) => (key === 'pins' ? samePin(one, written) && agree(one, written) : sameBreak(one, written));
  if (Array.isArray(doc[key])) {
    doc[key] = doc[key].map((written) => {
      const at = last.findIndex((one) => written && isCopy(one, written));
      return at < 0 ? written : { ...written, criterion: now[at].criterion };
    });
  }
  return now;
}

/** Names an entry of an item's own review by the number its words open now; one whose words open none or several stays. */
const itemNames = (criteria) => (entry) => renamed(entry, criteria) || entry;

/**
 * What an item's record carries of its last review, nothing on the first: `mutants` and `pins` under the numbers
 * their words open, those whose words open none or several as recorded and under `homeless`, and
 * `lines`, one per entry whose number moved or that holds no criterion.
 */
function carryItem(doc, { mutants: lastMutants = [], pins: lastPins = [] }, itemId, criteria) {
  const lines = [];
  const homeless = new Set();
  const name = (entry) => {
    const now = renamed(entry, criteria);
    if (now === null) homeless.add(entry);
    return now || entry;
  };
  const mutants = follow(doc, 'mutants', lastMutants, name);
  const pins = follow(doc, 'pins', lastPins, name);
  const held = (index) => [...mutants, ...pins].some((entry) => names(entry, { id: itemId, criteria }, index, true));
  const say = (kind, was, now) => {
    if (!homeless.has(was)) {
      if (now.criterion !== was.criterion) lines.push(`${kind} ${was.criterion} is criterion ${now.criterion} now: the spec moved it`);
      return;
    }
    const at = opened(criteria, was.says);
    const why = `its says ${JSON.stringify(was.says)} opens ${at.length === 0 ? `no criterion of ${itemId}` : `criteria ${at.map((index) => index + 1).join(' and ')} alike`}`;
    // Words that open none leave the criterion now at its number, unless another entry or a gate mark holds it.
    const owed = (at.length > 0 ? at : [Number(was.criterion) - 1])
      .filter((index) => criteria[index] !== undefined && gateMark(criteria[index]) === null && !held(index)).map((index) => index + 1);
    lines.push(`${kind} ${was.criterion} holds no criterion as the spec stands: ${why}` +
      (owed.length > 0 ? `; the intent review owes criteria ${owed.join(', ')} a caught mutant or a checked pin` : ''));
  };
  lastMutants.forEach((was, index) => say('MUTANT', was, mutants[index]));
  lastPins.forEach((was, index) => say('PIN', was, pins[index]));
  return { mutants, pins, homeless, lines };
}

/** Names an entry of the intent review, `<item>:<n>`, by the number its words open now; one whose words open none or several stays. */
const intentNames = (tree, intent, items) => (entry) => {
  const named = NAMED.exec(String(entry.criterion));
  return (named && entry.says !== undefined && items.includes(named[1]) && renamed(entry, criteriaOf(tree, intent, named[1]))) || entry;
};

/** The intent reviewer's own `list`, each entry without words given those that open the criterion it names and no other. */
function withWords(proofs, list) {
  for (const entry of list.filter((one) => one.says === undefined)) {
    const [, id, n] = NAMED.exec(entry.criterion);
    const { criteria } = proofs.find((proof) => proof.id === id);
    const says = opening(criteria, Number(n) - 1);
    // Two criteria of one text are told apart by their number alone.
    if (opened(criteria, says).length === 1) entry.says = says;
  }
  return list;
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
    const now = carried.filter((one) => takesTest(one) && sameBreak(one, entry) && ![one.test, one.was].includes(entry.test))
      .map((one) => ({ one, at: standing(tree, one, elsewhere) })).find(({ at }) => at && sameKeys(['file', 'line'], at, entry));
    if (!now) continue;
    const { one, at } = now;
    Object.assign(standAt(one, at), { was: one.was || one.test, test: entry.test, check: entry.check });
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

module.exports = {
  carryItem, due, follow, intentNames, itemNames, rearm, retest, retestHow, sameBreak, sameKeys, standing, takesTest, withWords,
};
