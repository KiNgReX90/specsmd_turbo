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
 * Two reviewers may note one secret in other words, and it is one item then: the item appended for either note ends both, and the
 * intent reviewer, who is shown both, judges whether they are one.
 * The intent review's file answers each open note: `struck` with why it is none, or `follow-up`. For a high one that names the
 * commit that built it, and for a low one it goes, in the same commit, to the file the host names for follow-ups, and on a
 * host that names none a low note can only be struck. The answer stands beside its note from there on, so a later delta of
 * the intent review answers only what came since. A low one that asks for a stronger guard goes there as the criterion the next item on
 * those facts owes, so its answer names them: the scouts, the planner and the cross-check of a later plan read that file.
 *
 * Only an intent under the new rules (run-rules.cjs) has notes, and each caller asks that first. A file of notes that does
 * not read is refused by name, never taken for one without notes, and the refusal names the copy to put back. The record of
 * an item asks that before it counts anything (`checkNotes`), so a refused one counts no miss.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { bad, entries, isMap, readDoc, relativePath } = require('./run-review-file.cjs');
const { HARMS, WHERES } = require('./run-review-ground.cjs');
const { dump } = require('./run-mutant-runs.cjs');
const { atomicWrite } = require('./state-store.cjs');

const { RunError } = lib;

/** The keys of a note as its reviewer writes it, `where` for a secret alone, and `guard` for one that asks for a stronger guard (run-review-ground.cjs). */
const NOTE_KEYS = ['file', 'line', 'evidence', 'harm', 'where', 'guard'];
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

/** The notes the text of a file of notes holds, or null where it does not read as one. */
function notesIn(text) {
  let doc;
  try {
    doc = lib.parseYaml(text);
  } catch (error) {
    if (!(error instanceof RunError)) throw error;
  }
  const notes = isMap(doc) && doc.notes;
  return Array.isArray(notes) && notes.every((note) => isMap(note) && typeof note.id === 'string') ? notes : null;
}

const objectAt = (tree, rev, rel) => lib.git(tree, ['rev-parse', '--verify', '--quiet', `${rev}:${rel}`], { tolerate: true });

/**
 * The last commit up to `rev` whose copy of the file of notes `rel` reads, as `{ commit, notes }`, or null. A record writes
 * no other copy, so that one holds every note on record.
 */
function lastRead(tree, rel, rev = 'HEAD') {
  for (const commit of lib.gitLines(tree, ['log', '--format=%H', rev, '--', rel], { tolerate: true })) {
    const text = lib.git(tree, ['show', `${commit}:${rel}`], { tolerate: true });
    const notes = text === null ? null : notesIn(text);
    if (notes) return { commit, notes };
  }
  return null;
}

/** The notes `rev` holds in `rel`, none without the file. Where its copy does not read, those of the last one before it that does. */
function notesAt(tree, rel, rev) {
  const last = objectAt(tree, rev, rel) ? lastRead(tree, rel, rev) : null;
  return last ? last.notes : [];
}

/** The notes the file `rel` holds as it stands, none without the file. */
function readNotes(tree, rel) {
  if (!fs.existsSync(path.join(tree, rel))) return [];
  const notes = notesIn(fs.readFileSync(path.join(tree, rel), 'utf8'));
  if (notes) return notes;
  const last = lastRead(tree, rel);
  const from = last && (objectAt(tree, 'HEAD', rel) === objectAt(tree, last.commit, rel) ? 'HEAD' : last.commit.slice(0, 12));
  const back = last ? `put back the last copy that reads (git checkout ${from} -- ${rel})`
    : 'no commit here holds a copy that reads, so write it as one by hand, item and under notes each note with its id';
  throw new RunError(`${rel} does not read as the notes of an item, and a note nobody can read would be one nobody answers: ${back}, ` +
    'then run the same command again.', 'BAD_NOTES', 2);
}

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
  return entries(rel, doc, 'notes', NOTE_KEYS.slice(0, 4), NOTE_KEYS.slice(4)).map((note, index) => {
    const at = `notes entry ${index + 1}`;
    if (!/^\d+$/.test(note.line)) throw bad(rel, `${at} line must be a line number, not ${note.line}`);
    if (!HARMS.includes(note.harm)) throw bad(rel, `${at} harm reads ${note.harm}; it must be high, which is built in this run, or low`);
    if (note.where !== undefined && !WHERES.includes(note.where)) throw bad(rel, `${at} where reads ${note.where}; for a secret it is ${WHERES.join(', ')}`);
    if (note.where !== undefined && note.guard !== undefined) throw bad(rel, `${at} is a secret, by its where, and carries guard; a secret is no note on the strength of a guard: leave guard out, and write harm: high`);
    if (note.where !== undefined && note.harm !== 'high') throw bad(rel, `${at} is a secret, by its where, and its harm reads low; a secret that gets out is harm: high`);
    if (note.guard !== undefined && note.guard !== 'true') throw bad(rel, `${at} guard reads ${note.guard}; it is true on a note that asks for a stronger guard, and left out of any other`);
    if (note.guard !== undefined && note.harm !== 'low') throw bad(rel, `${at} asks for a stronger guard, and its harm reads ${note.harm}; where a run shows a wrong state it is a finding with guard: true and run, and else harm: low`);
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

/** Refuse a file of notes of the item that does not read, before its record counts anything. */
const checkNotes = (tree, intentId, itemId) => { readNotes(tree, `${folderOf(tree, intentId)}/${itemId}.yaml`); };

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

const atNewPlace = ({ where }) => where === 'new-place';
const onGuard = ({ guard }) => guard === 'true';
/** A fact as an answer names it: a column of its table, a file, a call, or whatever stands in a code span. */
const FACT = /[\p{L}\p{N}_$-]+\.[\p{L}_$][\p{L}\p{N}_$-]+|[\p{L}_$][\p{L}\p{N}_$]*\(|`[^`]+`/u;

/** What a high note owes the run before the intent review. `noted` are the ids of the notes at a new place before it. */
function directLine({ id, evidence, where }, noted) {
  if (!atNewPlace({ where })) return `DIRECT ${id}: ${evidence}, built in this run before the intent review`;
  return `DIRECT ${id}: ${evidence}, an item of its own at high, appended and built in this run before the intent review, whose answer names it` +
    `${noted.length > 0 ? `. Where it is the secret of ${noted.join(' or ')}, that note's item is its item too, and no second one is appended` : ''}`;
}

/** The notes of the intent that HEAD holds. One file that does not read is no reason to stop the record of another item. */
const notesOnRecord = (tree, intentId) => lib.gitLines(tree, ['ls-tree', '--name-only', 'HEAD', `${folderOf(tree, intentId)}/`])
  .filter((rel) => rel.endsWith('.yaml')).flatMap((rel) => notesAt(tree, rel, 'HEAD'));

/**
 * What the record of an item commits and says of its notes: under `paths` the file of notes while git reads it as changed, also
 * where an earlier try of the record left it, and under `out` a line for each high note HEAD does not hold yet.
 */
function keepNotes(tree, intentId, itemId) {
  const rel = `${folderOf(tree, intentId)}/${itemId}.yaml`;
  if (!isPending(tree, rel)) return { paths: [], out: [] };
  const held = notesOnRecord(tree, intentId);
  const known = new Set(held.map(({ id }) => id));
  const fresh = readNotes(tree, rel).filter(({ id, harm }) => harm === 'high' && !known.has(id));
  return { paths: [rel], out: fresh.map((note, index) => directLine(note, [...held, ...fresh.slice(0, index)].filter(atNewPlace).map(({ id }) => id))) };
}

// --- the intent review ---------------------------------------------------------------------------

/**
 * The lines of an intent review's dispatch for its open notes, and how it answers them. `followUps` is the host's file for them,
 * or null. Beside an open one at a new place stand the answered ones of that kind, since the item of one may end the other.
 */
function noteLines(tree, intentId, followUps) {
  const notes = allNotes(tree, intentId);
  const open = notes.filter((note) => note.answer === undefined);
  if (open.length === 0) return [];
  const places = open.some(atNewPlace) ? notes.filter(atNewPlace) : [];
  const said = ({ id, harm, file, line, evidence, where, guard }) => `  note ${id} ${harm} ${file}:${line}: ${evidence}${where ? ` (a secret, where: ${where})` : ''}${guard ? ' (asks for a stronger guard)' : ''}`;
  const low = followUps ? `follow-up puts a low one in ${followUps} for a later plan, and for a high one` : 'a low one is struck, since this host names no file for follow-ups. For a high one follow-up';
  return [
    ...open.map(said),
    ...places.filter((note) => !open.includes(note)).map((note) => `${said(note)}, answered ${note.answer}: ${oneLine(note.reason)}`),
    `  answer each note under notes: with id, answer and reason; one without an answer is refused. struck says why it is no fault. ${low} names in reason the commit that built it` +
      `${followUps && open.some(onGuard) ? '. One that asks for a stronger guard is answered follow-up, unless it is untrue: reason is the criterion the next item on those facts owes, and names them, each as <table>.<column> or by the file or the call that gives it' : ''}` +
      `${places.length > 0 ? '. One at new-place is struck, with the id of the item appended for it in reason' : ''}` +
      `${places.length > 1 ? ', or of the one appended for another such note here, where you judge the two to be one secret' : ''}`,
  ];
}

/** Whether the note stands on record at `commit`. */
const stoodAt = (tree, intentId, note, commit) =>
  folders(intentId).some((dir) => notesAt(tree, `${dir}/${note.item}.yaml`, commit).some(({ id }) => id === note.id));

/** Whether `reason` names a commit of this branch, made once the note stood on record, that changes a file outside the ledger. */
function builtSince(tree, intentId, note, reason) {
  return (reason.match(/\b[0-9a-f]{7,40}\b/gi) || []).some((rev) => {
    const commit = lib.git(tree, ['rev-parse', '--verify', '--quiet', `${rev}^{commit}`], { tolerate: true });
    if (!commit || lib.git(tree, ['merge-base', '--is-ancestor', commit, 'HEAD'], { tolerate: true }) === null) return false;
    // By the note in its tree and not by the commit the note was read at, which a rebase takes out of the history.
    if (!stoodAt(tree, intentId, note, commit)) return false;
    return lib.gitLines(tree, ['diff-tree', '--no-commit-id', '--name-only', '-r', commit]).some((file) => !lib.inLedger(file));
  });
}

/**
 * The ledger as it stood when the note was made: at the commit its reviewer read, or, where a rebase left a clone without
 * that one, at the commit that recorded the note. Null where this clone holds neither, or is cut off between the two.
 */
function ledgerBefore(tree, intentId, note) {
  const ledgerAt = (commit) => lib.git(tree, ['show', `${commit}:${lib.SPECS_DIR}/state.yaml`], { tolerate: true });
  const read = ledgerAt(note.commit);
  if (read !== null || lib.git(tree, ['rev-parse', '--is-shallow-repository']) === 'true') return read;
  const rels = folders(intentId).map((dir) => `${dir}/${note.item}.yaml`);
  const made = lib.gitLines(tree, ['log', '--reverse', '--format=%H', '--', ...rels]).find((commit) => stoodAt(tree, intentId, note, commit));
  return made ? ledgerAt(made) : null;
}

/** Whether `reason` names an item the ledger took in since `before`, the text of it as it stood when the note was made. */
function namesNewItem(tree, before, reason) {
  const itemsOf = (ledger) => ledger.intents.flatMap(({ id: intent, items }) => items.map(({ id }) => ({ id, key: `${intent}/${id}` })));
  const held = new Set(itemsOf(lib.readLedger(tree, before)).map(({ key }) => key));
  return itemsOf(lib.readLedger(tree)).filter(({ key }) => !held.has(key)).some(({ id }) => new RegExp(`(?<![\\w-])${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`).test(reason));
}

/** Refuse a file for follow-ups no commit could take, before anything is recorded. */
function refuseFile(tree, file) {
  const stat = fs.statSync(path.join(tree, file), { throwIfNoEntry: false });
  const ignored = lib.git(tree, ['check-ignore', '--', file], { tolerate: true }) !== null;
  if (!ignored && (!stat || stat.isFile())) return;
  throw new RunError(`review.follow_ups names ${file}, which ${ignored ? 'git ignores' : 'is no file'}: name a file the tree can commit, such as docs/FOLLOW-UPS.md, or drop the key.`, 'BAD_CONFIG');
}

/** What is wrong with the answer to `note`, one of `notes`, all of the intent, or null. */
function answerProblem(tree, intentId, notes, note, { answer, reason }, followUps) {
  if (atNewPlace(note)) {
    const ledgers = notes.filter(atNewPlace).map((one) => ledgerBefore(tree, intentId, one));
    if (answer === 'struck' && ledgers.some((before) => before !== null && namesNewItem(tree, before, reason))) return null;
    return ledgers.includes(null) ? 'is a secret at a new place, and this clone does not hold the ledger it was found under: run git fetch --unshallow, then run the same command again'
      : 'is a secret at a new place, which is an item of its own: append that item, then answer struck with its id in reason, and never with one the ledger held before the note; ' +
        'where another note at a new place saw the same secret, the item appended for that one counts';
  }
  if (answer === 'struck') return null;
  if (note.harm === 'high') {
    return builtSince(tree, intentId, note, reason) ? null
      : 'is harm: high, which is built in this run: a follow-up names in reason the commit of this branch that built it, made since the note and with a file outside the ledger';
  }
  if (!followUps) return 'is answered follow-up, and the host config names no file for one under review.follow_ups: answer it struck, with why';
  refuseFile(tree, followUps);
  if (onGuard(note) && !FACT.test(reason)) {
    return 'asks for a stronger guard, and its answer names no fact: give in reason the criterion the next item on those facts owes, and name them, each as <table>.<column> or by the file or the call that gives it';
  }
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
    const problem = note.answer === answer.answer ? null : answerProblem(tree, intentId, notes, note, answer, followUps);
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
  const lines = notes.filter(({ id }) => !text.includes(`- ${intentId} ${id} `)).map(({ id, file: at, line, evidence, lens, commit, reason, guard }) =>
    `- ${intentId} ${id} ${at}:${line}: ${evidence.replace(/\.$/, '')}. ${oneLine(reason)} (${lens} review at ${String(commit).slice(0, 7)}${guard ? ', asks for a stronger guard' : ''})`);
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

module.exports = { ANSWER_KEYS, NOTE_KEYS, answerNotes, checkNotes, keepNotes, noteAnswers, noteLines, notesOf, openNotes, takeNotes };
