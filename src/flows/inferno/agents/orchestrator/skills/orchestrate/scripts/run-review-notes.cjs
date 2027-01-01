'use strict';

/**
 * The notes of an intent: what a reviewer saw that has no ground (run-review-ground.cjs), such as a fault on an input nobody
 * can say who writes. A note sends no item back and opens no round, and none is lost: the intent review answers every one.
 *
 * A reviewer writes them under `notes:` in its lens file. They cannot stay there, since a delta review writes that file anew,
 * so the record of the item moves them into `notes/<item>.yaml` of the intent and commits both together. One file per item,
 * since two records may run at once. Each note gets an id there, `<item>:N<n>`, and keeps it.
 *
 * `harm: high` is built in the same run, before the intent review. A secret at a new place is an item of its own, appended.
 * The intent review's file answers each open note: `struck` with why it is none, or `follow-up`. For a high one that names the
 * commit that built it, and for a low one it goes, in the same commit, to the file the host names for follow-ups, and on a
 * host that names none a low note can only be struck. The answer stands beside its note from there on, so a later delta of
 * the intent review answers only what came since.
 *
 * Only an intent under the new rules (run-rules.cjs) has notes, and each caller asks that first. A file of notes that does
 * not read is refused by name, never taken for one without notes.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { bad, entries, isMap, readDoc, relativePath } = require('./run-review-file.cjs');
const { HARMS, WHERES } = require('./run-review-ground.cjs');
const { dump } = require('./run-mutant-runs.cjs');
const { atomicWrite } = require('./state-store.cjs');

const { RunError } = lib;

/** The keys of a note as its reviewer writes it, `where` for a secret alone. */
const NOTE_KEYS = ['file', 'line', 'evidence', 'harm', 'where'];
const ANSWER_KEYS = ['id', 'answer', 'reason'];
const ANSWERS = ['struck', 'follow-up'];
/** The keys of a note on record: who wrote it and the commit it was read at, then the note, then its answer. */
const RECORD_KEYS = ['id', 'lens', 'commit', ...NOTE_KEYS, 'answer', 'reason'];

const oneLine = (text) => String(text).replace(/\s+/g, ' ').trim();
const posix = (file) => file.split(path.sep).join('/');
const isPending = (tree, rel) => fs.existsSync(path.join(tree, rel)) && lib.gitLines(tree, ['status', '--porcelain', '--', rel]).length > 0;

/** Where the notes of an intent lie, live and archived. */
const folders = (intentId) => [[], ['archive']].map((under) => path.posix.join(lib.SPECS_DIR, ...under, 'intents', intentId, 'notes'));
const folderOf = (tree, intentId) => folders(intentId).find((dir) => fs.existsSync(path.join(tree, dir))) || folders(intentId)[0];

/** The notes the text of a file of notes holds. */
function notesIn(text, rel) {
  let doc;
  try {
    doc = lib.parseYaml(text);
  } catch (error) {
    if (!(error instanceof RunError)) throw error;
  }
  const notes = isMap(doc) && doc.notes;
  if (Array.isArray(notes) && notes.every((note) => isMap(note) && typeof note.id === 'string')) return notes;
  throw new RunError(`${rel} does not read as the notes of an item, and a note nobody can read would be one nobody answers: put it back as git holds it ` +
    `(git checkout HEAD -- ${rel}), then run the same command again.`, 'BAD_NOTES', 2);
}

const readNotes = (tree, rel) => (fs.existsSync(path.join(tree, rel)) ? notesIn(fs.readFileSync(path.join(tree, rel), 'utf8'), rel) : []);

function writeNotes(tree, rel, itemId, notes) {
  const inOrder = (note) => Object.fromEntries(RECORD_KEYS.filter((key) => note[key] !== undefined).map((key) => [key, note[key]]));
  fs.mkdirSync(path.dirname(path.join(tree, rel)), { recursive: true });
  atomicWrite(path.join(tree, rel), dump({ item: itemId, notes: notes.map(inOrder) }));
}

/** Every note of an intent on record, oldest first per item, each with its `item`. */
function allNotes(tree, intentId) {
  const dir = folderOf(tree, intentId);
  const abs = path.join(tree, dir);
  const files = fs.existsSync(abs) ? fs.readdirSync(abs).filter((name) => name.endsWith('.yaml')).sort() : [];
  return files.flatMap((name) => readNotes(tree, `${dir}/${name}`).map((note) => ({ item: path.basename(name, '.yaml'), ...note })));
}

/** The notes no intent review answered yet, each as its file holds it, with its `item`. */
const openNotes = (tree, intentId) => allNotes(tree, intentId).filter((note) => note.answer === undefined);

// --- the record of an item ---------------------------------------------------------------------

/** The notes of `doc`, the lens file `rel` as data, held to their shape. */
function notesOf(rel, doc) {
  return entries(rel, doc, 'notes', NOTE_KEYS.slice(0, 4), ['where']).map((note, index) => {
    const at = `notes entry ${index + 1}`;
    if (!/^\d+$/.test(note.line)) throw bad(rel, `${at} line must be a line number, not ${note.line}`);
    if (!HARMS.includes(note.harm)) throw bad(rel, `${at} harm reads ${note.harm}; it must be high, which is built in this run, or low`);
    if (note.where !== undefined && !WHERES.includes(note.where)) throw bad(rel, `${at} where reads ${note.where}; for a secret it is ${WHERES.join(', ')}`);
    if (note.where !== undefined && note.harm !== 'high') throw bad(rel, `${at} is a secret, by its where, and its harm reads low; a secret that gets out is harm: high`);
    return { ...note, file: relativePath(rel, note.file, at) };
  });
}

/** `text`, a lens file, without its `notes:` and with every other byte as it was. */
function withoutNotes(text) {
  const lines = text.split('\n');
  const passed = (line) => /^\s*(?:#|$)/.test(line);
  const indent = (line) => /^ */.exec(line)[0].length;
  const top = indent(lines.find((line) => !passed(line)) || '');
  const first = lines.findIndex((line) => indent(line) === top && /^ *(["']?)notes\1 *:/.test(line));
  if (first === -1) return text;
  let end = first + 1;
  for (let at = end; at < lines.length; at += 1) {
    if (passed(lines[at])) continue;
    if (indent(lines[at]) <= top) break;
    end = at + 1;
  }
  return [...lines.slice(0, first), ...lines.slice(end)].join('\n');
}

/** The lens whose file `rel` is, by the folder it lies in: `reviews/<item>.yaml` is the contract's. */
const lensOf = (rel) => (/\/reviews\/([^/]+)\/[^/]+\.yaml$/.exec(posix(rel)) || [null, 'contract'])[1];

/**
 * Move the notes of `rels`, the lens files a record signs, into the item's file of notes, each under the next id and with
 * `commit`, the commit its reviewer read. That file is written first, so a record cut off in between finds each note in one
 * of the two, and one it holds already, by its file and its evidence, goes in no second time. Returns what it added.
 */
function takeNotes(tree, intentId, itemId, rels, commit) {
  const rel = `${folderOf(tree, intentId)}/${itemId}.yaml`;
  const notes = readNotes(tree, rel);
  const added = [];
  const key = (note) => JSON.stringify([note.file, oneLine(note.evidence)]);
  const known = new Set(notes.map(key));
  let last = Math.max(0, ...notes.map(({ id }) => Number((/:N(\d+)$/.exec(id) || [])[1]) || 0));
  const held = rels.filter((file) => isPending(tree, file)).map((file) => [file, notesOf(file, readDoc(tree, file))]).filter(([, own]) => own.length > 0);
  for (const [file, note] of held.flatMap(([from, own]) => own.map((one) => [from, one]))) {
    if (known.has(key(note))) continue;
    known.add(key(note));
    last += 1;
    added.push({ id: `${itemId}:N${last}`, lens: lensOf(file), commit, ...note, evidence: oneLine(note.evidence) });
  }
  if (added.length > 0) writeNotes(tree, rel, itemId, [...notes, ...added]);
  for (const file of rels.filter((one) => isPending(tree, one))) {
    const abs = path.join(tree, file);
    const text = fs.readFileSync(abs, 'utf8');
    const bare = withoutNotes(text);
    if (bare !== text) atomicWrite(abs, bare);
  }
  return added;
}

/** What a high note owes the run before the intent review. */
function directLine({ id, evidence, where }) {
  return where === 'new-place'
    ? `DIRECT ${id}: ${evidence}, an item of its own at high, appended and built in this run before the intent review, whose answer names it`
    : `DIRECT ${id}: ${evidence}, built in this run before the intent review`;
}

/**
 * What the record of an item commits and says of its notes: under `paths` the file of notes while git reads it as changed, also
 * where an earlier try of the record left it, and under `out` a line for each high note HEAD does not hold yet.
 */
function keepNotes(tree, intentId, itemId) {
  const rel = `${folderOf(tree, intentId)}/${itemId}.yaml`;
  if (!isPending(tree, rel)) return { paths: [], out: [] };
  const before = lib.git(tree, ['show', `HEAD:${rel}`], { tolerate: true });
  const known = new Set((before === null ? [] : notesIn(before, `${rel} at HEAD`)).map(({ id }) => id));
  return { paths: [rel], out: readNotes(tree, rel).filter(({ id, harm }) => harm === 'high' && !known.has(id)).map(directLine) };
}

// --- the intent review ---------------------------------------------------------------------------

/** The lines of an intent review's dispatch for its open notes, and how it answers them. `followUps` is the host's file for them, or null. */
function noteLines(tree, intentId, followUps) {
  const open = openNotes(tree, intentId);
  if (open.length === 0) return [];
  const low = followUps ? `follow-up puts a low one in ${followUps} for a later plan, and for a high one` : 'a low one is struck, since this host names no file for follow-ups. For a high one follow-up';
  return [
    ...open.map(({ id, harm, file, line, evidence, where }) => `  note ${id} ${harm} ${file}:${line}: ${evidence}${where ? ` (a secret, where: ${where})` : ''}`),
    `  answer each note under notes: with id, answer and reason; one without an answer is refused. struck says why it is no fault. ${low} names in reason the commit that built it` +
      `${open.some(({ where }) => where === 'new-place') ? '. One at new-place is struck, with the id of the item appended for it in reason' : ''}`,
  ];
}

/** Whether `reason` names a commit of this branch, made once the note stood on record, that changes a file outside the ledger. */
function builtSince(tree, intentId, note, reason) {
  return (reason.match(/\b[0-9a-f]{7,40}\b/gi) || []).some((rev) => {
    const commit = lib.git(tree, ['rev-parse', '--verify', '--quiet', `${rev}^{commit}`], { tolerate: true });
    if (!commit || lib.git(tree, ['merge-base', '--is-ancestor', commit, 'HEAD'], { tolerate: true }) === null) return false;
    // By the note in its tree and not by the commit the note was read at, which a rebase takes out of the history.
    const stood = folders(intentId).map((dir) => lib.git(tree, ['show', `${commit}:${dir}/${note.item}.yaml`], { tolerate: true })).find((text) => text !== null);
    if (!stood || !notesIn(stood, `the notes of ${note.item} at ${rev}`).some(({ id }) => id === note.id)) return false;
    return lib.gitLines(tree, ['diff-tree', '--no-commit-id', '--name-only', '-r', commit]).some((file) => !lib.inLedger(file));
  });
}

/** Whether `reason` names an item the ledger holds, another one than the note's own. */
function namesItem(tree, note, reason) {
  const ids = lib.readLedger(tree).intents.flatMap(({ items }) => items.map(({ id }) => id)).filter((id) => id !== note.item);
  return ids.some((id) => new RegExp(`(?<![\\w-])${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`).test(reason));
}

/** Refuse a file for follow-ups no commit could take, before anything is recorded. */
function refuseFile(tree, file) {
  const stat = fs.statSync(path.join(tree, file), { throwIfNoEntry: false });
  const ignored = lib.git(tree, ['check-ignore', '--', file], { tolerate: true }) !== null;
  if (!ignored && (!stat || stat.isFile())) return;
  throw new RunError(`review.follow_ups names ${file}, which ${ignored ? 'git ignores' : 'is no file'}: name a file the tree can commit, such as docs/FOLLOW-UPS.md, or drop the key.`, 'BAD_CONFIG');
}

/** What is wrong with the answer to `note`, or null. */
function answerProblem(tree, intentId, note, { answer, reason }, followUps) {
  if (note.where === 'new-place') {
    return answer === 'struck' && namesItem(tree, note, reason) ? null
      : 'is a secret at a new place, which is an item of its own: append that item, then answer struck with its id in reason';
  }
  if (answer === 'struck') return null;
  if (note.harm === 'high') {
    return builtSince(tree, intentId, note, reason) ? null
      : 'is harm: high, which is built in this run: a follow-up names in reason the commit of this branch that built it, made since the note and with a file outside the ledger';
  }
  if (!followUps) return 'is answered follow-up, and the host config names no file for one under review.follow_ups: answer it struck, with why';
  refuseFile(tree, followUps);
  return null;
}

/**
 * The answers of `doc`, the intent review `rel` being recorded, held to the notes of its intent: each open note answered
 * once, and no answer to one it does not hold. An answer that stands on record may stand in the file again.
 */
function noteAnswers(tree, rel, doc, followUps) {
  const intentId = path.basename(path.dirname(rel));
  const notes = allNotes(tree, intentId);
  const told = new Set();
  const answers = entries(rel, doc, 'notes', ANSWER_KEYS);
  for (const answer of answers) {
    const { id } = answer;
    const note = notes.find((one) => one.id === id);
    if (!ANSWERS.includes(answer.answer)) throw bad(rel, `note ${id} answer must be struck or follow-up`);
    if (!note) throw bad(rel, `notes answers ${id}, a note this intent does not hold`);
    if (told.has(id)) throw bad(rel, `note ${id} is answered twice`);
    told.add(id);
    const problem = note.answer === answer.answer ? null : answerProblem(tree, intentId, note, answer, followUps);
    if (problem) throw bad(rel, `note ${id} ${problem}`);
  }
  const open = notes.filter((note) => note.answer === undefined && !told.has(note.id));
  if (open.length > 0) {
    const high = open.filter(({ harm }) => harm === 'high').map(({ id }) => id);
    throw bad(rel, `note ${open.slice(0, 5).map(({ id }) => id).join(', ')} has no answer; answer every note struck or follow-up` +
      `${high.length > 0 ? `, and where ${high.slice(0, 5).join(', ')} is not built yet, have it built and committed first` : ''}`);
  }
  return answers;
}

/** Add the low notes of `notes` to the host's file for follow-ups, each on a line of its own, and none it names already. */
function fileFollowUps(tree, intentId, file, notes) {
  const abs = path.join(tree, file);
  const text = fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : '';
  const lines = notes.filter(({ id }) => !text.includes(`- ${intentId} ${id} `)).map(({ id, file: at, line, evidence, lens, commit, reason }) =>
    `- ${intentId} ${id} ${at}:${line}: ${evidence.replace(/\.$/, '')}. ${oneLine(reason)} (${lens} review at ${String(commit).slice(0, 7)})`);
  if (lines.length === 0) return;
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, `${text}${text === '' || text.endsWith('\n') ? '' : '\n'}${lines.join('\n')}\n`);
}

/**
 * Put the answers of `doc`, an intent review the schema passed, beside their notes, and each low follow-up into `followUps`.
 * Returns the paths it changed, for the commit of that record. The record calls it before it hashes its tree, since the file
 * for follow-ups lies outside the ledger.
 */
function answerNotes(tree, intentId, doc, followUps = null) {
  const given = new Map((doc.notes || []).map((answer) => [answer.id, answer]));
  // Without an answer nothing is read: an intent planned before the rules gives none, and the folder may be the host's own.
  if (given.size === 0) return [];
  const notes = allNotes(tree, intentId);
  const fresh = notes.filter(({ id, answer }) => given.has(id) && given.get(id).answer !== answer)
    .map((note) => ({ ...note, answer: given.get(note.id).answer, reason: oneLine(given.get(note.id).reason) }));
  if (fresh.length === 0) return [];
  const low = fresh.filter(({ answer, harm }) => answer === 'follow-up' && harm === 'low');
  if (low.length > 0) fileFollowUps(tree, intentId, followUps, low);
  const dir = folderOf(tree, intentId);
  const items = [...new Set(fresh.map(({ item }) => item))];
  for (const item of items) {
    writeNotes(tree, `${dir}/${item}.yaml`, item, notes.filter((note) => note.item === item).map((note) => fresh.find(({ id }) => id === note.id) || note));
  }
  return [...items.map((item) => `${dir}/${item}.yaml`), ...(low.length > 0 ? [followUps] : [])];
}

module.exports = { ANSWER_KEYS, NOTE_KEYS, answerNotes, keepNotes, noteAnswers, noteLines, notesOf, openNotes, takeNotes };
