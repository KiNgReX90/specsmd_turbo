'use strict';

/**
 * The plan lint's findings on what the code of an item judges (run-plan-lint.cjs). An item of an intent planned
 * under the new rules says in `input:` who wrote it, and one that judges anything but our own text holds the
 * closed form of run-closed-form.cjs, whole. Until a builder took the item, as its criteria.
 *
 * The brief of such an intent opens with its story (`## Goal`), which the planner's handoff shows the owner: it has to be
 * there and short enough to be read, at most GOAL_SENTENCES sentences. What it says binds nobody, only the items do.
 *
 * It holds the form alone. Whether the code bears out what `input:` says, and whether each entry has a criterion
 * of its own, is read by the cross-check (run-scan-plan.cjs): any other criterion would meet a count, and a match
 * on words would refuse good plans.
 */

const { INPUTS, isWhole, readForm, sameName, says } = require('./run-closed-form.cjs');
const { isNew } = require('./run-rules.cjs');

const VALUES = INPUTS.join(', ');

/** The sentences a story may have. */
const GOAL_SENTENCES = 4;
/** What a cell of the table under Out reads where its way in cannot reach its place, as the template says it. */
const NEVER = 'never';
/** What ends a sentence: its mark before a space or the end, with the quote or bracket behind it; else an empty line, or the bullet of the next entry. */
const ENDS = /[.!?]+["'”’)\]*_]*(?=\s|$)|\n\s*\n|\n\s*(?=[-*+]\s)/;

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
  const short = entries.flatMap((entry, index) => (isWhole(entry) ? [] : [index + 1]));
  return short.length > 0 ? [`## Closed form gives entry ${short.join(', ')} under ${field} no name or no text: ${write}`] : [];
}

/**
 * The findings on the table under Out: each way in has an outcome against each place its text can end up, and that names
 * entries of Allowed or Else, or reads `never`. Not for `events`, whose Allowed is a table of its own. Each names its pairs.
 */
function wayFindings({ input, entries, cells }) {
  const names = (field) => entries[field].filter(isWhole).map(({ name }) => name);
  const is = (one, other) => sameName(one) === sameName(other);
  const pairs = names('Input').flatMap((way) => names('Out').map((place) => ({
    pair: `${way} against ${place}`,
    outcome: (cells.find((cell) => is(cell.input, way) && is(cell.out, place) && /[\p{L}\p{N}]/u.test(cell.outcome)) || {}).outcome,
  })));
  const open = pairs.filter(({ outcome }) => !outcome);
  const known = (one) => [...names('Allowed'), ...names('Else')].some((name) => is(name, one.trim()));
  const listed = (outcome) => is(outcome, NEVER) || known(outcome) || outcome.split(',').every(known);
  const strange = input.includes('events') || entries.Allowed.length === 0 || entries.Else.length === 0 ? []
    : pairs.filter(({ outcome }) => outcome && !listed(outcome));
  const named = (some) => some.map(({ pair }) => pair).join(', ');
  return [
    ...(open.length > 0 ? [`## Closed form has no outcome for ${named(open)}: fill the table under Out, a row per entry of Input and a column per place: | Input | <place> |`] : []),
    ...(strange.length > 0 ? [`## Closed form gives ${named(strange)} an outcome that names no entry of Allowed or Else`] : []),
  ];
}

/** The findings on `item`, whose work item reads `text`. None for an intent planned before these rules. */
function formFindings(intent, item, text) {
  if (!isNew(intent)) return [];
  const form = readForm(text);
  const { input, entries, missing } = form;
  const findings = inputFindings(input);
  const owes = input.filter((value) => value !== 'own' && INPUTS.includes(value));
  if (owes.length > 0) {
    if (missing.length > 0) findings.push(`## Closed form has no ${missing.join(', ')}, which an input of ${owes.join(' and ')} owes`);
    for (const [field, listed] of Object.entries(entries)) {
      if (!missing.includes(field)) findings.push(...entryFindings(field, listed, field === 'Allowed' && owes.includes('events')));
    }
    findings.push(...wayFindings(form));
  }
  return findings.map((finding) => `${item.id}: ${finding}`);
}

/** The findings on the `brief`, as text, of an intent planned under these rules: the story under its Goal. A comment, a mark of the template and a code span are no word of it. */
function storyFindings(brief) {
  const [, goal = ''] = /^## Goal[ \t]*\n([\s\S]*?)(?=^#{1,2} |(?![\s\S]))/m.exec(brief.replace(/\r\n?/g, '\n')) || [];
  const story = goal.replace(/<!--[\s\S]*?-->|\{\{[\s\S]*?\}\}/g, '').trim();
  const sentences = story.replace(/`[^`]*`/g, '``').split(ENDS).filter((text) => /[\p{L}\p{N}]/u.test(text));
  if (sentences.length === 0 || !says(story)) return ['brief: ## Goal is empty'];
  return sentences.length > GOAL_SENTENCES ? [`brief: ## Goal has ${sentences.length} sentences, at most ${GOAL_SENTENCES}`] : [];
}

module.exports = { formFindings, storyFindings };
