'use strict';

/**
 * The plan lint's findings on what the code of an item judges (run-plan-lint.cjs). An item of an intent planned
 * under the new rules says in `input:` who wrote it, and one that judges anything but our own text holds the
 * closed form of run-closed-form.cjs, whole. Until a builder took the item, as its criteria.
 *
 * It holds the form alone. Whether the code bears out what `input:` says, and whether each entry has a criterion
 * of its own, is read by the cross-check (run-scan-plan.cjs): any other criterion would meet a count, and a match
 * on words would refuse good plans.
 */

const { INPUTS, readForm } = require('./run-closed-form.cjs');
const { isNew } = require('./run-rules.cjs');

const VALUES = INPUTS.join(', ');

/** The findings on the values of `input:`. */
function inputFindings(input) {
  if (input.length === 0) return [`input is missing: one or more of ${VALUES}`];
  const unknown = input.filter((value) => !INPUTS.includes(value));
  const others = input.filter((value) => value !== 'own');
  return [
    ...(unknown.length > 0 ? [`input holds ${unknown.join(', ')}, and its values are ${VALUES}`] : []),
    ...(others.length > 0 && others.length < input.length
      ? [`input holds own beside ${others.join(', ')}: own says the code judges no text of another and no order of events`] : []),
  ];
}

/** The finding on the entries of one field, which a dispatch and a review read by their names, or none. */
function entryFindings(field, entries, table) {
  const write = `write each as - <name>: <text>${table ? ', or as a row under | State | Event | Outcome |' : ''}`;
  if (entries.length === 0) return [`## Closed form lists no entry under ${field}: ${write}`];
  const short = entries.flatMap(({ name, text }, index) => (name && text ? [] : [index + 1]));
  return short.length > 0 ? [`## Closed form gives entry ${short.join(', ')} under ${field} no name or no text: ${write}`] : [];
}

/** The findings on `item`, whose work item reads `text`. None for an intent planned before these rules. */
function formFindings(intent, item, text) {
  if (!isNew(intent)) return [];
  const { input, entries, missing } = readForm(text);
  const findings = inputFindings(input);
  const owes = input.filter((value) => value !== 'own' && INPUTS.includes(value));
  if (owes.length > 0) {
    if (missing.length > 0) findings.push(`## Closed form has no ${missing.join(', ')}, which an input of ${owes.join(' and ')} owes`);
    for (const [field, listed] of Object.entries(entries)) {
      if (!missing.includes(field)) findings.push(...entryFindings(field, listed, field === 'Allowed' && owes.includes('events')));
    }
  }
  return findings.map((finding) => `${item.id}: ${finding}`);
}

module.exports = { formFindings };
