'use strict';

/**
 * What the record of a review asks of a file for an intent under the new rules (run-rules.cjs) beyond its schema: the
 * ground of each finding (run-review-ground.cjs), and in a lens file of an item the notes beside them (run-review-notes.cjs).
 *
 * The ground is asked while the file is being recorded and never of one on record, which reads as it did before, and
 * neither of an intent planned before the rules. The three parsers share these, so no lens is held to another reading
 * than the others.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { formOf } = require('./run-closed-form.cjs');
const { asksKept, asksWell } = require('./run-kept.cjs');
const { groundProblem } = require('./run-review-ground.cjs');
const { planFile } = require('./run-review-delta.cjs');
const { OLD, isNew } = require('./run-rules.cjs');

/** What a reviewer saw without a ground, in a lens file; in an intent review the answers to it. */
const NOTES_KEY = 'notes';

/** Whether a file of an intent under `rules` may hold notes. */
const takesNotes = ({ rules }) => isNew({ rules });

/**
 * The rules an intent runs under, from the live ledger, or from the archive's once it is there: a base that moved then
 * owes it one review more. An intent neither holds, or a ledger without any, reads as one from before the rules.
 */
function rulesFor(tree, intentId) {
  for (const file of [lib.statePath(tree), path.join(tree, lib.SPECS_DIR, 'archive', 'state.yaml')]) {
    const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    const intent = /^intents:\s*$/m.test(text) && lib.readLedger(tree, text).intents.find(({ id }) => id === intentId);
    if (intent) return intent.rules;
  }
  return OLD;
}

/** The notes of the lens file `rel`, held to their shape, none for a file without them. */
function notesIn(rel, doc) {
  // Required here: it loads the schema of the review files, which loads this.
  return doc[NOTES_KEY] === undefined ? [] : require('./run-review-notes.cjs').notesOf(rel, doc);
}

/**
 * What says what is wrong with the ground of one finding of `rel`, a file `lens` wrote, or null where nobody asks.
 * `itemOf` names the item a finding is of, whose closed form and spec decide.
 */
function groundsOf(tree, rel, lens, itemOf, { recorded, rules }) {
  if (recorded || !isNew({ rules })) return null;
  const [, intentId] = /\/intents\/([^/]+)\//.exec(rel.split(path.sep).join('/'));
  return (finding) => {
    const itemId = itemOf(finding);
    const inPlan = (file) => planFile(rel, file) && (path.posix.basename(file) === `${itemId}.md` || !/\/work-items\/[^/]+$/.test(file));
    const isPlan = (file) => inPlan(path.posix.normalize(String(file)));
    // Held to the whole path: the decision is looked for in the file a finding names, and one of another name is never found.
    const kept = (one) => (asksKept(one) ? isPlan(one.file) && path.posix.basename(one.file) === `${itemId}.md` &&
      asksWell(fs.readFileSync(lib.readItemSpec(tree, intentId, itemId).file, 'utf8'), one) : null);
    return groundProblem(finding, { lens, form: formOf(tree, intentId, itemId), planFile: isPlan, kept });
  };
}

module.exports = { NOTES_KEY, groundsOf, notesIn, rulesFor, takesNotes };
