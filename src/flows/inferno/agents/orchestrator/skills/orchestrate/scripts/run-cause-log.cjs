'use strict';

/**
 * The log of the causes, `.specs-inferno/causes.log`: one line for each time an item came back so often that somebody
 * looked where the fault lies (run-review-cause.cjs). Tab separated: date, intent, item, misses, fault, the step of the
 * flow that let it through, and what changes. Appended and never rewritten, so it also holds an intent that is archived.
 *
 * Two intents that each log a cause write at the end of one file, and a fold would meet that as a conflict. So the first
 * record also puts a line into `.specs-inferno/.gitattributes` by which git and run-fold.cjs keep both.
 *
 * It loads no other script, since the ledger writer prints from it too, and the writer loads nothing that loads run-lib.
 */

const fs = require('fs');
const path = require('path');

const DIR = '.specs-inferno';
const LOG = `${DIR}/causes.log`;
const ATTRIBUTES = `${DIR}/.gitattributes`;
const UNION = 'causes.log merge=union';

const textOf = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '');
const oneLine = (text) => String(text).replace(/\s+/g, ' ').trim();

/** The causes on record in the tree, the oldest first. */
function logged(tree) {
  return textOf(path.join(tree, LOG)).split(/\r?\n/).filter(Boolean).map((line) => line.split('\t'))
    .map(([date, intent, item, misses, fault, step, change]) => ({ date, intent, item, misses: Number(misses), fault, step, change }));
}

/** Append `line` to the file `rel`, behind a last line that lacks its end too. */
function append(tree, rel, line) {
  const file = path.join(tree, rel);
  const held = textOf(file);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, `${held === '' || held.endsWith('\n') ? '' : '\n'}${line}\n`, 'utf8');
}

/** Log one cause, unless the log holds it as it stands. Returns the files that a record of it commits. */
function log(tree, { intent, item, misses, fault, step, change }, now = new Date()) {
  const fields = [intent, item, String(misses), fault, step, oneLine(change)];
  const held = logged(tree).some((one) => [one.intent, one.item, String(one.misses), one.fault, one.step, one.change].join('\t') === fields.join('\t'));
  if (!held) append(tree, LOG, [now.toISOString().slice(0, 10), ...fields].join('\t'));
  if (!textOf(path.join(tree, ATTRIBUTES)).split(/\r?\n/).some((line) => oneLine(line) === UNION)) append(tree, ATTRIBUTES, UNION);
  return [LOG, ATTRIBUTES];
}

/** One line per cause of the intent, for the moment it closes. None for an intent that had none. */
const causeLines = (tree, intentId) => logged(tree).filter(({ intent }) => intent === intentId)
  .map(({ item, misses, fault, change }) => `cause ${item}: ${misses} misses, ${fault}: ${change}`);

module.exports = { LOG, causeLines, log, logged };
