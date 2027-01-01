'use strict';

/**
 * A scout's dossier: what it owes before a planner may rest on it (run-scout.cjs).
 *
 * The planner spot-checks two or three citations of it and takes the rest as read, so an entry without a place in the
 * code is worth nothing to it: each key file and each thing to reuse names a file the tree holds and a line that file
 * has. The open intents came out of a script, and so did the rule files, so the dossier holds those; a rule file beside
 * them has to be one the host puts on a file the dossier names, as a scout that was given no file finds its own. What
 * the scout could not answer stands under `unanswered`, and the planner reads that in the code itself. A text without a
 * letter in it says nothing.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { linesOf } = require('./run-scout-parts.cjs');

/** The lists a dossier holds beside its `part`, each with the texts an entry owes, and whether it owes a file and a line. */
const LISTS = {
  files: { owes: ['fact'], place: 'owed' },
  entry_points: { owes: ['change', 'where'], place: 'given' },
  reuse: { owes: ['need', 'fact'], place: 'owed' },
  rules: null,
  open_intents: { owes: ['intent', 'fact'], place: null },
};
/** The keys of a dossier. */
const DOSSIER_KEYS = ['part', ...Object.keys(LISTS)];
/** The keys of an entry of `files`, which every other place in a dossier names the same way. */
const FILE_KEYS = ['file', 'line', 'fact'];

const wordsOf = (text) => text.split(/\s+/).filter(Boolean).length;
const filled = (value) => typeof value === 'string' && value.trim() !== '';
const says = (value) => filled(value) && /\p{L}/u.test(value);
const isMap = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/** What is wrong with the place an entry names, or null. */
function placeProblem(tree, { file, line }) {
  if (!filled(file)) return 'has no file';
  if (!filled(line)) return 'has no line';
  const away = path.isAbsolute(file) || path.posix.normalize(file).startsWith('..');
  const count = away ? null : linesOf(path.join(tree, file));
  if (count === null) return 'names a file the tree does not hold, or one without text';
  const [, from, to = from] = /^(\d+)(?:-(\d+))?$/.exec(line.trim()) || [];
  if (!from) return `names line ${line}, which is no line number and no range as 12-40`;
  return Number(from) < 1 || Number(to) < Number(from) || Number(to) > count ? `names line ${line}, and the file has ${count}` : null;
}

function entryProblems(tree, key, entry, index) {
  const at = `${key} entry ${index + 1}${isMap(entry) && filled(entry.file) ? ` (${entry.file})` : ''}`;
  const { owes, place } = LISTS[key];
  if (!isMap(entry)) return [`${at} is no map of ${[...(place === 'owed' ? ['file', 'line'] : []), ...owes].join(', ')}: write each entry on lines of its own, a key a line`];
  const asked = place === 'owed' || (place === 'given' && entry.file !== undefined);
  return [asked ? placeProblem(tree, entry) : null, ...owes.filter((text) => !(text === 'intent' ? filled : says)(entry[text])).map((text) => `has no ${text}`)]
    .filter(Boolean).map((problem) => `${at} ${problem}`);
}

/** What is wrong with what a scout left open: a list of questions, each with words in it. */
function openProblems(unanswered) {
  if (!Array.isArray(unanswered)) return ['unanswered is no list'];
  return unanswered.flatMap((entry, index) => (says(entry) ? [] : [`unanswered entry ${index + 1} says nothing: write the question`]));
}

/**
 * The dossier in `file` as its dispatch `sent` asked for it: `{ n, rules, open }`, the rule files and the open intents it
 * named. `rulesOn` gives the host's rule files on a list of files. Gives its words and every problem with it, none for one
 * that holds.
 */
function readDossier(tree, file, sent, rulesOn) {
  const text = fs.readFileSync(file, 'utf8');
  const words = wordsOf(text);
  let doc;
  try {
    doc = lib.parseYaml(text);
  } catch (error) {
    if (!(error instanceof lib.RunError)) throw error;
    return { words, problems: [`it cannot be read: ${error.message}`] };
  }
  if (!isMap(doc)) return { words, problems: [`a dossier is a map of ${DOSSIER_KEYS.join(', ')}`] };
  const problems = [];
  if (String(doc.part) !== String(sent.n)) problems.push(`part is ${filled(doc.part) ? doc.part : 'missing'}, and this is the dossier of part ${sent.n}`);
  const held = {};
  for (const key of Object.keys(LISTS)) {
    const value = doc[key] === '' ? [] : doc[key];
    held[key] = Array.isArray(value) ? value : [];
    if (value === undefined) problems.push(`${key} is missing: write \`${key}: []\` where there is none`);
    else if (!Array.isArray(value)) problems.push(`${key} is no list`);
    else if (LISTS[key]) problems.push(...value.flatMap((entry, index) => entryProblems(tree, key, entry, index)));
  }
  const unanswered = doc.unanswered === undefined || doc.unanswered === '' ? [] : doc.unanswered;
  problems.push(...openProblems(unanswered));
  if (Array.isArray(doc.files) && doc.files.length === 0 && unanswered.length === 0) {
    problems.push('files is empty: name the key files, or say under unanswered why this part has none');
  }
  if (held.files.length > 0 && Array.isArray(doc.entry_points) && doc.entry_points.length === 0) {
    problems.push('entry_points is empty: say where a user sees each change, or `no screen, route or log shows it`');
  }
  const named = [held.files, held.entry_points, held.reuse].flat().map((entry) => entry.file);
  const rules = [...sent.rules, ...rulesOn(named)];
  problems.push(
    ...held.rules.filter((rule) => !rules.includes(rule)).map((rule) => `rules names ${isMap(rule) ? Object.keys(rule)[0] : rule}, which the dispatch did not name and the host's standards put on no file of this dossier`),
    ...sent.rules.filter((rule) => !held.rules.includes(rule)).map((rule) => `rules leaves out ${rule}`),
    ...sent.open.filter((id) => !held.open_intents.some((entry) => isMap(entry) && entry.intent === id)).map((id) => `open_intents leaves out ${id}`),
  );
  return { words, problems };
}

module.exports = { DOSSIER_KEYS, FILE_KEYS, LISTS, readDossier };
