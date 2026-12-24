'use strict';

/**
 * A review's recorded entries under the numbers their criteria have now.
 *
 * A commit of the spec that inserts or removes a criterion renumbers every one after it. An entry
 * that repeats its criterion's words under `says` counts by them wherever it is counted
 * (run-criterion-says.cjs), and the next record writes the number they open, so a review file never
 * names a neighbour. A copy of a recorded entry the reviewer wrote into its pending file, as to give
 * a mutant another test, carries the recorded number and follows it.
 *
 * The intent reviewer may leave the words out, since its record is made on the spec it read. That
 * record writes them then (`withWords`), so its own entries keep their criterion too. An entry
 * without `says`, as a released flow recorded it, goes by its number.
 */

const { gateMark } = require('./run-criterion-marks.cjs');
const { opened, opening, renamed, wordsOf } = require('./run-criterion-says.cjs');
const { NAMED, criteriaOf, names } = require('./run-mutant-coverage.cjs');

const same = (a, b, keys) => keys.every((key) => String(a[key] || '') === String(b[key] || ''));
const sameWords = (a, b) => a === undefined || b === undefined || wordsOf(a).join(' ') === wordsOf(b).join(' ');

/** The entries of `last` as `name` names them now, each copy of one under `key` of the pending `doc` renamed with it. */
function follow(doc, key, last, name) {
  const now = last.map(name);
  if (Array.isArray(doc[key])) {
    doc[key] = doc[key].map((written) => {
      const at = last.findIndex((one) => written && same(one, written, ['criterion', 'file', 'find', 'replace', 'text']) && sameWords(one.says, written.says));
      return at < 0 ? written : { ...written, criterion: now[at].criterion };
    });
  }
  return now;
}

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

module.exports = { carryItem, follow, intentNames, withWords };
