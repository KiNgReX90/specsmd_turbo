'use strict';

/**
 * What the code of a work item judges, and the closed form a promise without an end is held to: the one reader of
 * `input:` and of `## Closed form`, as the planner's templates/work-item.md.hbs renders them.
 *
 * A rule over a text somebody else writes, or over the order of events, has no end: each reviewer finds one more
 * form of it and each builder takes in one more. So an item says in its front matter who wrote what its code
 * judges, and one that judges anything but our `own` text holds a section that lists what may come out of it, and
 * where, with one outcome for all else. A reader asks here for either, so that plan lint, a dispatch and a review
 * never hold an item to two readings of it.
 *
 * It reads and refuses nothing: a value it does not know is given as it stands, for plan lint to refuse
 * (run-plan-lint-form.cjs), and whether an intent is held to a form at all is its caller's question (run-rules.cjs).
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');

/** The fields of the section, each a `### <field>` heading, in the order the template renders them. */
const FIELDS = ['Input', 'Out', 'Allowed', 'Else', 'Lost', 'Harm', 'Finding', 'Proof'];
/** Who wrote what the code judges. A text the code only stores or shows as it is counts as `own`. */
const INPUTS = ['own', 'person', 'program', 'events'];

/** The words an empty section of an item reads, as a whole text. */
const NOTHING = /^(?:[-*]\s+)?\(?(?:none|n\/a)?\)?\.?$/i;
/** What no reader of the item sees as its text: a comment, and a mark of the template nobody filled. Each is a text of its own inside a code span. */
const UNSEEN = /`[^`\n]*`|<!--[\s\S]*?(?:-->|$)|\{\{!--[\s\S]*?--\}\}|\{\{[\s\S]*?\}\}/g;

/** Whether a text says something: a letter or a digit that its reader sees, and not the word for nothing. */
function says(text) {
  const seen = text.replace(UNSEEN, (found) => (found.startsWith('`') ? found : '')).replace(/^[\s*_]+|[\s*_]+$/g, '');
  return /[\p{L}\p{N}]/u.test(seen) && !NOTHING.test(seen);
}

/** Whether an entry gives its name and a text that says something. */
const isWhole = ({ name, text }) => Boolean(name) && says(text);

/** A name as two of them are held together: the same one in capitals is no other. */
const sameName = (name) => name.toLowerCase();

/** The values of `input:` in the front matter. That key is read alone, since another one may hold what no reader takes. */
function inputOf(text) {
  const front = /^---\n([\s\S]*?)\n---/.exec(text);
  const block = front && /^input:.*(?:\n[ \t]+.*)*/m.exec(front[1]);
  if (!block) return [];
  const values = [lib.parseYaml(block[0]).input].flat();
  const words = values.flatMap((value) => (typeof value === 'string' ? value.split(',') : [JSON.stringify(value)]));
  return [...new Set(words.map((word) => word.trim()).filter(Boolean))];
}

/** The lines under each field of the section, by its name, or null for a text without the section. */
function fieldLines(text) {
  const lines = Object.fromEntries(FIELDS.map((name) => [name, []]));
  let present = false;
  let inside = false;
  let field = null;
  let fenced = false;
  for (const line of text.split('\n')) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    const heading = fenced ? null : /^(#{1,3})\s+(.+?)\s*$/.exec(line);
    if (heading && heading[1].length < 3) {
      inside = heading[2].toLowerCase() === 'closed form';
      present = present || inside;
      field = null;
    } else if (heading) field = inside ? FIELDS.find((name) => name.toLowerCase() === heading[2].toLowerCase()) : null;
    else if (field) lines[field].push(line);
  }
  return present ? lines : null;
}

/** The name of an entry as its readers compare it: without the marks of its code spans. */
const named = (text) => text.replace(/`/g, '').replace(/\s+/g, ' ').trim();

/** A text without the bold around its first words. */
const unbold = (text) => text.replace(/^\*\*(.+?)\*\*/, '$1');

/** A bullet as an entry: cut at its first colon before a space, outside a code span. Bold around the name is dropped. */
function entryOf(bullet) {
  const text = unbold(bullet);
  const at = text.replace(/`[^`]*`/g, (span) => '_'.repeat(span.length)).search(/:(?=\s|$)/);
  return at < 0 ? { name: named(text), text: '' } : { name: named(text.slice(0, at)), text: text.slice(at + 1).trim() };
}

const isRow = (line) => /^\s*\|/.test(line);
/** The cells of a table row, and whether they are the rule under its header. */
const cellsOf = (line) => line.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, '|').trim());
const isRule = (cells) => cells.every((cell) => /^:?-+:?$/.test(cell));

/** The entries of a list: a bullet as deep as the first one, with the lines that go on under it. */
function bullets(lines) {
  const found = [];
  let depth = null;
  let apart = false; // behind an empty line only an indented one still belongs to the bullet
  for (const line of lines) {
    const bullet = /^(\s*)[-*]\s+(\S.*)$/.exec(line);
    if (line.trim() === '') apart = true;
    else if (bullet && (depth === null || bullet[1].length <= depth)) {
      depth = bullet[1].length;
      found.push([bullet[2].trim()]);
      apart = false;
    } else if (found.length > 0 && !(apart && /^\S/.test(line))) found[found.length - 1].push(line.trim());
  }
  return found.map((entry) => entryOf(entry.join(' ')));
}

/** The entries of a table with a State and an Event column, one per row. Another table names none. */
function tableRows(lines) {
  const found = [];
  let columns = null;
  for (const line of lines) {
    const cells = cellsOf(line);
    const [state, event] = ['state', 'event'].map((column) => cells.findIndex((cell) => cell.toLowerCase() === column));
    if (state >= 0 && event >= 0) columns = [state, event];
    else if (columns && !isRule(cells)) {
      const [from, on] = columns.map((column) => named(cells[column] || ''));
      found.push({ name: from && on ? `${from} + ${on}` : '', text: cells.filter((cell, index) => !columns.includes(index)).join(' | ') });
    }
  }
  return found;
}

/** The cells of the table of ways in against places, whose first column is `Input`: one per way in and place, its outcome '' where the cell is empty. */
function wayCells(lines) {
  const found = [];
  let places = null;
  for (const cells of lines.map(cellsOf)) {
    const [input, ...rest] = cells.map((cell) => named(unbold(cell)));
    if (places && !isRule(cells)) found.push(...places.map((out, at) => ({ input, out, outcome: rest[at] || '' })));
    else if (!places && input.toLowerCase() === 'input') places = rest;
  }
  return found;
}

/**
 * What the text of a work item says of its input, as a whole:
 *   - `input`, the values of the front matter's `input:`, and `judges`, whether any of them is not `own`;
 *   - `present`, whether it holds the section, and `fields`, the text under each of FIELDS, '' for one it lacks;
 *   - `entries` of Input, Out, Allowed and Else, each `{ name, text }`, from the bullets `- <name>: <text>`. For `events`
 *     a row of a table under Allowed is one too, named `<state> + <event>`;
 *   - `cells`, each `{ input, out, outcome }`, of the table under Out: what becomes of a way in at a place it can end up;
 *   - `missing`, the fields that are absent or say nothing (all of them without the section), and `complete`, whether there is none
 *     and each of Input, Out, Allowed and Else has an entry that is whole, as a dispatch and a review read them by name.
 */
function readForm(content) {
  const text = content.replace(/\r\n?/g, '\n');
  const input = inputOf(text);
  const lines = fieldLines(text);
  const under = (name) => (lines ? lines[name] : []);
  const fields = Object.fromEntries(FIELDS.map((name) => [name, under(name).join('\n').trim()]));
  const missing = FIELDS.filter((name) => !says(fields[name]));
  const listed = (name) => bullets(under(name).filter((line) => !isRow(line)));
  const entries = {
    Input: listed('Input'),
    Out: listed('Out'),
    Allowed: [...listed('Allowed'), ...(input.includes('events') ? tableRows(under('Allowed').filter(isRow)) : [])],
    Else: listed('Else'),
  };
  return {
    input,
    judges: input.some((value) => value !== 'own'),
    present: lines !== null,
    fields,
    entries,
    cells: wayCells(under('Out').filter(isRow)),
    missing,
    complete: missing.length === 0 && Object.values(entries).every((list) => list.some(isWhole)),
  };
}

/** Where an item's spec lies in its tree, live and archived. */
const places = (intentId, itemId) => [[], ['archive']].map((under) => path.posix.join(lib.SPECS_DIR, ...under, 'intents', intentId, 'work-items', `${itemId}.md`));

/** The form of an item as it stands on disk. A spec that is not there reads as an empty text: it judges nothing and holds no form. */
function formOf(tree, intentId, itemId) {
  const file = places(intentId, itemId).map((rel) => path.join(tree, rel)).find((at) => fs.existsSync(at));
  return readForm(file ? fs.readFileSync(file, 'utf8') : '');
}

/** The form of an item as the commit `rev` holds it, read like formOf: a commit that is gone, or that lacks the spec, holds no form. */
function formAt(tree, rev, intentId, itemId) {
  for (const rel of places(intentId, itemId)) {
    const text = lib.git(tree, ['show', `${rev}:${rel}`], { tolerate: true });
    if (text !== null) return readForm(text);
  }
  return readForm('');
}

module.exports = { FIELDS, INPUTS, formAt, formOf, isWhole, readForm, sameName, says };
