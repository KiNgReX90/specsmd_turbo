'use strict';

/**
 * Whether the closed form of an item (run-closed-form.cjs) got wider since its first review, asked before a builder of
 * an intent planned under the new rules goes out (run-dispatch-round.cjs).
 *
 * A repair answers a finding inside the form. One that takes in an input or an output more gives the next reviewer a
 * larger promise to judge, whose findings widen it again, and the item holds up all that waits on it. So the names
 * under Input, Out and Else and the values of `input:` stay those of the first form a review read: the one in the first
 * record of the item's review whose spec had it whole. A form no reader saw holds nobody, also where a decision came in
 * over several commits. What may come out, and what becomes of all else, is free to change: that is the decision a repair asks for.
 *
 * That form is read from the history and stored nowhere: a fold and a rebase keep the commit of the record in the branch
 * under whatever id, where a recorded one would be lost.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { formAt, formOf, sameName } = require('./run-closed-form.cjs');
const { planRewritten } = require('./run-review-cause.cjs');
const { reviewPath } = require('./run-review-file.cjs');

/** The fields whose entries are what an item takes in and puts out. */
const HELD = ['Input', 'Out', 'Else'];

const specPath = (intentId, itemId) => `${lib.SPECS_DIR}/intents/${intentId}/work-items/${itemId}.md`;

/**
 * The first form of the item that a review on record read whole, as `{ commit, form }`, or null where none did. Once a
 * cause says that the plan is the fault, its rewrite is the promise a repair is held to, so the reviews from there on count.
 */
function firstForm(tree, intentId, itemId) {
  const review = reviewPath(intentId, itemId);
  // Most dispatches are a first one, and the walk below reads every commit of the repository.
  if (!fs.existsSync(path.join(tree, review))) return null;
  const caused = planRewritten(tree, intentId, itemId);
  for (const commit of lib.gitLines(tree, ['rev-list', '--reverse', caused ? `${caused}..HEAD` : 'HEAD', '--', review])) {
    const form = formAt(tree, commit, intentId, itemId);
    if (form.judges && form.complete) return { commit, form };
  }
  return null;
}

/** What `now` takes in or puts out and `before` did not, each as the refusal names it. Our own text, `own`, is nothing a code judges. */
function added(before, now) {
  // The table under Out names a way in by its row and a place by its column, also one that stands in no list.
  const names = (form, field) => [...new Map([...form.entries[field].map(({ name }) => name), ...form.cells.map((cell) => cell[field.toLowerCase()]).filter(Boolean)]
    .map((name) => [sameName(name), name])).entries()];
  const fresh = (field) => {
    const had = new Map(names(before, field));
    return names(now, field).filter(([key]) => !had.has(key));
  };
  return [
    ...HELD.flatMap((field) => fresh(field).map(([, name]) => `"${name}" under ${field}`)),
    ...now.input.filter((value) => value !== 'own' && !before.input.includes(value)).map((value) => `${value} in input:`),
  ];
}

/** Why no builder takes the item while its form, as the tree holds it, is wider than the first one, or null. */
function widened(tree, intentId, itemId) {
  const first = firstForm(tree, intentId, itemId);
  const names = first ? added(first.form, formOf(tree, intentId, itemId)) : [];
  if (names.length === 0) return null;
  return `its closed form got wider since its first review: ${names.join(', ')}. ` +
    'A new input or output is an item of its own: append it, and take it out of this form. ' +
    `One that only got another name takes back the one it had: git show ${first.commit.slice(0, 12)}:${specPath(intentId, itemId)}`;
}

module.exports = { widened };
