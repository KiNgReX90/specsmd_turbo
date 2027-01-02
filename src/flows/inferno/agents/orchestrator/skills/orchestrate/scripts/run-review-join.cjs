'use strict';

/**
 * The parts of one lens, each written by its own reader (run-review-parts.cjs), become the one file of the lens.
 *
 * The review call joins them before it asks whether a review file is pending (`joinParts`), so every step after it reads one file
 * per lens. Nothing is joined while a part of any lens is missing: the call names the part and prints its dispatch as it went out.
 * Each part is held to the schema of its lens, to the rule files its own dispatch printed, and to the criteria it was given, so a
 * part that does not hold goes back to the reader that wrote it. The file of the lens then holds the files of all of them, a finding
 * two of them give on one line once, at the higher severity, and `clean` only where each of them says so.
 *
 * What the record finds wrong in the joined file is told of the part that wrote it, by the number the entry has there (`partwise`),
 * and a part written anew is joined anew. That is told by what the parts hold, noted beside them at the join, and never by a clock:
 * a file of the lens joined from these very parts is left as it is, since the runner has written into it, or a record is reading it.
 * The parts go with the record, and with a red that stops their readers.
 *
 * A dispatch may go out twice while its readers work. The parts answer the print whose range all of them name, or without a `read`
 * line the first one, which asked for none, as the file of one reader does (run-review-read.cjs): the record stamps the end of that
 * range, and the next call owes what came after it. Parts of two prints make no file, and the older one is still to come over the
 * newer range (`roundOf`). No reader is told to name a range it did not read. A print from before the review on record, as when
 * another machine recorded the round first, is over, and so is what its readers wrote.
 *
 * A file of the lens that no join made counts only where it answers a print that gave the whole lens to one reader. Any other is what
 * one reader of a part wrote in the wrong place, or a hand, and nobody can say that the rest was read: it is set aside, and every part
 * is still to come (`strayAside`). What the join made is known by its note, which stays when the parts go and leaves with the file,
 * and by what it covers: one a reader wrote over it says nothing for the rest of the lens (`standsJoined`).
 *
 * The record names a reader per part, `--reviewer a,b`, and the file keeps them as given (`readersOf`, run-review-warm.cjs).
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { forReaders, itemRecordCall, itemReviewCall } = require('./run-call.cjs');
const { reviewExplain } = require('./run-config-gates.cjs');
const { planting } = require('./run-correction.cjs');
const { dump } = require('./run-mutant-runs.cjs');
const { keepStopped, moveAside, stoppedRanges } = require('./run-red-range.cjs');
const { asksAnswer, itemCopy } = require('./run-review-copy.cjs');
const { CUT, MOST, dropParts, joinedPath, partPath } = require('./run-review-cut.cjs');
const { heldIn, previousReview } = require('./run-review-delta.cjs');
const { READ_KEY, bad, isCarried, isMap, parseItemReview, readDoc, samePin } = require('./run-review-file.cjs');
const { lightSecret } = require('./run-review-ground.cjs');
const { itemRoom } = require('./run-review-room.cjs');
const { heldAt } = require('./run-review-span.cjs');
const { LENSES, fileOf, filesOf } = require('./run-review-lenses.cjs');
const { withoutOwed } = require('./run-owed-find.cjs');
const { RANK, SAME_QUALITY, dispatchedLenses, fullRange, notedRanges, parseQualityReview, where } = require('./run-review-quality.cjs');
const { isNew } = require('./run-rules.cjs');

const { RunError } = lib;

/** The lists of a review file a criterion or a finding stands in, in the order a file holds them. */
const LISTS = ['findings', 'mutants', 'pins', 'withdrawn', 'lint', 'notes'];
/** The keys by which an entry of the joined file is known in the part that wrote it. */
const KNOWN_BY = ['criterion', 'check', 'file', 'line', 'find', 'text', 'command', 'evidence'];

const listIn = (doc, key) => (isMap(doc) && Array.isArray(doc[key]) ? doc[key] : []);
const listed = (words) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0]);
const isPending = (tree, rel) => fs.existsSync(path.join(tree, rel)) && lib.gitLines(tree, ['status', '--porcelain', '--', rel]).length > 0;
const isWritten = ({ file }) => fs.existsSync(file);

/** The document of a part, or null where it does not read. */
function docOf({ file }) {
  try {
    return lib.parseYaml(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (error instanceof RunError) return null;
    throw error;
  }
}

/**
 * The note of the join that made the file of `lens` waiting for its record, or null: what the parts held (`from`), the range and the
 * files it covers, and how many `readers` wrote it. A file that no longer covers that, but for what left the tree since, is none the join
 * made: a reader of one part wrote over it. One that does not read is left to the record, which refuses it, and a note of an earlier version holds no more than `from`.
 */
function standsJoined(tree, context, lens) {
  const [rel, file] = [fileOf(context, lens), joinedPath(tree, context.item.id, lens)];
  if (!fs.existsSync(file) || !isPending(tree, rel)) return null;
  const [from, covers] = fs.readFileSync(file, 'utf8').split('\n');
  const note = { from, ...(covers ? JSON.parse(covers) : {}) };
  const doc = docOf({ file: path.join(tree, rel) });
  if (!note.files || !isMap(doc)) return note;
  const left = note.files.filter((one) => !listIn(doc, 'files').includes(one));
  const gone = left.every((one) => !fs.existsSync(path.join(tree, one))) && (left.length === 0 || heldAt(tree, 'HEAD', left).length === 0);
  return (doc[READ_KEY] ?? null) === note.read && gone ? note : null;
}

/** Remove what the readers of an earlier print wrote of the parts of the item, but for the note of a joined file that still waits for its record. */
const dropEarlier = (tree, context) => dropParts(tree, context.item.id, CUT.filter((lens) => standsJoined(tree, context, lens)));

/** Every file of a part of `lens` that somebody wrote. */
const writtenOf = (tree, { item }, lens) => Array.from({ length: MOST }, (_, index) => ({ n: index + 1, file: partPath(tree, item.id, lens, index + 1) })).filter(isWritten);

/**
 * The print among `prints`, those that went out in parts, that a part answers: the newest over the range it names, or without a line
 * the one that asked for none. Undefined where nothing tells.
 */
function answered(tree, prints, part) {
  const doc = docOf(part);
  if (!isMap(doc)) return undefined;
  const { [READ_KEY]: read } = doc;
  if (read === undefined) return prints.find(({ bare }) => bare);
  return prints.filter(({ range }) => typeof read === 'string' && range === fullRange(tree, read)).at(-1);
}

/**
 * The print of `lens` its file is made from, `print`, or undefined: the newest that a part written so far answers, and else the newest
 * there is. One that went out to one reader gives way to an older one only where each part of that one is written, and the one reader
 * wrote nothing. `cut` holds every print in parts since the last record here, and `past` whether those are from before the review on record.
 */
function roundOf(tree, context, lens) {
  const { intent, item } = context;
  const noted = notedRanges(tree, intent.id, item.id).filter((one) => one.lens === lens);
  const cut = noted.filter(({ parts }) => parts);
  const standing = noted.filter(({ parts }) => !parts || parts.every(({ at = null }) => at === (item.review_commit || null)));
  const newest = standing.at(-1);
  const by = new Map(writtenOf(tree, context, lens).map((part) => [part.n, answered(tree, cut, part)]));
  const older = standing.filter((one) => [...by.values()].includes(one)).at(-1);
  const whole = () => older.parts.every((_, index) => (by.get(index + 1) || {}).range === older.range);
  const alone = () => isPending(tree, fileOf(context, lens)) && !standsJoined(tree, context, lens);
  const print = older && (newest.parts || (whole() && !alone())) ? older : newest;
  return { cut, print, by, sends: newest && newest.parts ? newest : print, past: cut.length > 0 && !cut.some((one) => standing.includes(one)) };
}

/**
 * The lenses whose file is made of parts: the file of the lens, the print, every one in parts (`cut`), the one whose dispatches go out
 * again (`sends`), and each part with its file and its reader, where the call names one. A part is `late` where what lies there answers a print over another range.
 */
function cutLenses(tree, context) {
  if (!isNew(context.intent)) return [];
  return CUT.flatMap((lens) => {
    const { print, by, ...round } = roundOf(tree, context, lens);
    if (!print || !print.parts) return [];
    const ids = String((lens === 'quality' ? context.qualityReviewer : context.reviewer) || '').split(',');
    const parts = print.parts.map((part, index) => {
      const other = by.get(index + 1);
      return { ...part, n: index + 1, of: print.parts.length, file: partPath(tree, context.item.id, lens, index + 1), by: ids.length === print.parts.length ? ids[index] : null,
        late: other && other.range !== print.range ? other : null };
    });
    return [{ ...round, lens, rel: fileOf(context, lens), print, parts }];
  });
}

/** The line for each lens whose parts were read before the review on record: nobody joins them, and the next print drops them. */
function passedOver(tree, context) {
  if (!isNew(context.intent)) return [];
  return CUT.filter((lens) => roundOf(tree, context, lens).past).map((lens) => writtenOf(tree, context, lens).map(({ file }) => file)).filter((files) => files.length > 0)
    .map((files) => `passed over ${listed(files)}: ${files.length > 1 ? 'their readers were' : 'its reader was'} sent before the review on record, which another machine recorded since. ` +
      'That one stands, and a new dispatch of this item starts without them');
}

/** How many readers the record of a lens names: one per part that wrote it, also once its parts are gone. Where nobody noted what was printed, as many as it does name. */
function readersOf(tree, context, lens) {
  if (!isNew(context.intent)) return 1;
  const { print } = roundOf(tree, context, lens);
  const { readers } = standsJoined(tree, context, lens) || {};
  if (readers) return readers;
  if (print && !print.parts) return 1;
  if (print && print.parts.some((_, index) => fs.existsSync(partPath(tree, context.item.id, lens, index + 1)))) return print.parts.length;
  return Math.min(MOST, String((lens === 'quality' ? context.qualityReviewer : context.reviewer) || '').split(',').length);
}

// --- one part --------------------------------------------------------------------------------------

/** How a refusal names a part: its file, and its reader where the record names one. */
const nameOf = ({ lens }, { file, n, of, by }) => `${file}: part ${n} of ${of} of the ${lens} lens${by ? `, by ${by}` : ''}`;

/** Without what a reader wrote for the owner, which the joined file still holds and the review call takes off it (run-review-explain.cjs). */
const unexplained = (doc) => (Array.isArray(doc.findings)
  ? { ...doc, findings: doc.findings.map((one) => (isMap(one) ? Object.fromEntries(Object.entries(one).filter(([key]) => key !== 'explain')) : one)) } : doc);

/**
 * Hold the entries of a contract part to the criteria it was given, and leave out the last review's entries of another part's, which
 * that part carries. A sentence planted for a closed-list test is the first part's, whatever its criterion.
 */
function ownEntries(tree, context, cut, part, doc, refuse) {
  const previous = previousReview(tree, cut.rel);
  const holder = (criterion) => cut.parts.find(({ criteria }) => criteria.includes(Number(criterion)));
  const plants = part.n === 1 ? planting(tree, context) : () => false;
  const carried = (key, entry) => (key === 'pins' ? listIn(previous, 'pins').some((one) => samePin(one, entry)) : listIn(previous, 'mutants').some((one) => isCarried(one, entry)));
  const own = (key) => listIn(doc, key).filter((entry, index) => {
    const other = holder(entry.criterion);
    if (!other || other.n === part.n || (key === 'mutants' && plants(entry))) return true;
    if (key !== 'withdrawn' && carried(key, entry)) return false;
    throw refuse(`${key} entry ${index + 1} is of criterion ${entry.criterion}, which is part ${other.n}'s: this part proposes for ` +
      `${part.criteria.length > 0 ? `criteria ${part.criteria.join(', ')} alone` : 'none'}`);
  });
  return { ...doc, ...Object.fromEntries(['mutants', 'pins', 'withdrawn'].map((key) => [key, own(key)])) };
}

/** What the reader of `part` wrote, held to its lens's own schema and to what its dispatch printed. Refused by the name of the part. */
function readPart(tree, context, cut, part) {
  const { lens, rel, print, cut: prints } = cut;
  const refuse = (problem) => bad(nameOf(cut, part), problem);
  let doc;
  try {
    doc = lib.parseYaml(fs.readFileSync(part.file, 'utf8'));
  } catch (error) {
    throw error instanceof RunError ? refuse(error.message.replace(/\.$/, '')) : error;
  }
  // A finding on a line that waits on a run leaves each part as it leaves a whole file, so one another part gives there without the key stays.
  doc = withoutOwed(tree, context, lens, doc, refuse);
  const parse = lens === 'quality' ? parseQualityReview : parseItemReview;
  try {
    parse(tree, rel, context.item.id, { recorded: false, rules: context.item.rules, doc: isMap(doc) && reviewExplain(context.config) ? unexplained(doc) : doc });
  } catch (error) {
    throw error.refused ? refuse(error.refused.slice(`${rel}: `.length)) : error;
  }
  const named = doc[READ_KEY];
  if (answered(tree, prints, part) === undefined) {
    const shown = [...new Set(prints.map(({ printed }) => printed))].join(' or ');
    throw refuse(named === undefined ? `it has no ${READ_KEY} line, and nobody can tell which print it answers: write under ${READ_KEY} the range its own dispatch printed, ${shown}`
      : `${READ_KEY} names ${JSON.stringify(named)}, and its dispatch printed ${shown}: write the range its own dispatch printed`);
  }
  const missing = (part.standards || []).filter((rule) => !listIn(doc, 'standards').includes(rule));
  if (missing.length > 0) {
    throw refuse(`standards leaves out ${missing.join(', ')}, which its dispatch printed: read each of them whole, judge your share by it, and name every rule file you read under standards`);
  }
  return lens === 'contract' ? ownEntries(tree, context, cut, part, doc, refuse) : doc;
}

// --- one file ----------------------------------------------------------------------------------------

/** The findings of `docs` as one list: one that two parts give on a line once, at the higher severity. Each keeps the index of its part under `of`. */
function joinFindings(docs) {
  const kept = [];
  docs.forEach((doc, of) => listIn(doc, 'findings').forEach((finding) => {
    const same = kept.find((one) => !one.from.includes(of) && where(one.finding) === where(finding) && Boolean(lightSecret(one.finding)) === Boolean(lightSecret(finding)));
    if (!same) {
      kept.push({ finding, from: [of], ids: [[of, finding.id]] });
      return;
    }
    const repeat = same.finding.repeat === 'true' || finding.repeat === 'true';
    const worst = RANK[finding.severity] > RANK[same.finding.severity] ? finding : same.finding;
    same.finding = repeat ? { ...worst, repeat: 'true' } : worst;
    same.from.push(of);
    same.ids.push([of, finding.id]);
  }));
  return kept;
}

/** Number the quality findings of `kept` anew, since each part counts from one: an earlier finding keeps the id the review on record gave it. Returns what each part's id is now. */
function numberAnew(kept, previous) {
  const standing = heldIn(previous, SAME_QUALITY);
  const taken = new Set([...listIn(previous, 'findings'), ...kept.map(({ finding }) => finding).filter(standing)].map(({ id }) => id));
  const now = new Map();
  let next = 1;
  for (const one of kept) {
    if (!standing(one.finding)) {
      while (taken.has(`Q${next}`)) next += 1;
      taken.add(`Q${next}`);
      one.finding = { ...one.finding, id: `Q${next}` };
    }
    for (const [of, id] of one.ids) now.set(`${of} ${id}`, one.finding.id);
  }
  return now;
}

/** The parts of one lens, `docs`, as its one document. */
function joined(tree, { lens, rel }, docs) {
  const all = (key) => docs.flatMap((doc) => listIn(doc, key));
  const kept = joinFindings(docs);
  const quality = lens === 'quality';
  const now = quality ? numberAnew(kept, previousReview(tree, rel)) : null;
  const read = docs.map((doc) => doc[READ_KEY]).find((range) => range !== undefined);
  const lint = docs.flatMap((doc, of) => listIn(doc, 'lint').map((entry) => (Array.isArray(entry.taken) ? { ...entry, taken: entry.taken.map((id) => now.get(`${of} ${id}`)) } : entry)));
  const lists = { findings: kept.map(({ finding }) => finding), mutants: all('mutants'), pins: all('pins'), withdrawn: all('withdrawn'), lint, notes: all('notes') };
  return {
    item: docs[0].item, verdict: docs.every(({ verdict }) => verdict === 'clean') ? 'clean' : 'fix', files: [...new Set(all('files').map((file) => path.posix.normalize(file)))],
    ...(quality && all('standards').length > 0 ? { standards: [...new Set(all('standards'))] } : {}),
    ...Object.fromEntries(LISTS.filter((key) => lists[key].length > 0).map((key) => [key, lists[key]])),
    ...(read === undefined ? {} : { [READ_KEY]: read }),
  };
}

/** The parts to send again while a lens waits: those of its newest print that nobody answered over that range. */
const owedOf = (tree, context, { lens, cut, sends }) => sends.parts.filter((_, index) => {
  const part = { file: partPath(tree, context.item.id, lens, index + 1) };
  return !isWritten(part) || (answered(tree, cut, part) || sends).range !== sends.range;
});

/** What the call says while parts are missing, each `{ cut, part }`: which, and the dispatches that go out again (`owed`), as they went out. */
function waiting(tree, context, missing, owed) {
  const { item } = context;
  const lenses = dispatchedLenses(tree, context.intent.id, item.id);
  return {
    exit: 3, whole: true,
    payload: { ok: false, item: item.id, owed: 'part', missing: missing.map(({ part }) => part.file) },
    out: [
      ...missing.map(({ cut, part }) => `waiting on part ${part.n} of ${part.of} of the ${cut.lens} lens of ${item.id}${part.late
        ? `: what lies there ${part.late.bare ? `has no ${READ_KEY} line, so it ` : ''}is of an earlier print, over ${part.late.printed}` : ''}`),
      `nothing is joined and nothing is recorded before every part is written. Where ${missing.length > 1 ? 'a reader of these' : 'its reader'} is no longer at work, send its dispatch again`,
      ...owed.flatMap(({ part }) => part.lines),
      `then ${itemRecordCall(tree, item.id, null, lenses)} joins the parts and records ${filesOf(lenses)}`,
    ],
  };
}

/**
 * Take the file of `lens` out of the way of its record where no join made it and no print to one reader asked for it, and say so, or null.
 * One whose parts are all there, by `lenses`, is joined over whatever stands.
 */
function strayAside(tree, context, lens, lenses) {
  const { intent, item } = context;
  const [rel, note] = [fileOf(context, lens), joinedPath(tree, item.id, lens)];
  const noted = notedRanges(tree, intent.id, item.id).filter((one) => one.lens === lens);
  if (!noted.some(({ parts }) => parts) || lenses.some((cut) => cut.lens === lens && cut.parts.every((part) => isWritten(part) && !part.late))) return null;
  if (!isPending(tree, rel)) {
    fs.rmSync(note, { force: true });
    return null;
  }
  if (standsJoined(tree, context, lens)) return null;
  const whole = noted.filter(({ parts }) => !parts);
  const doc = docOf({ file: path.join(tree, rel) });
  // The record refuses what does not read, and a range nobody printed.
  if (whole.length > 0 && !isMap(doc)) return null;
  const { [READ_KEY]: read } = doc || {};
  if (whole.length > 0 && read === undefined && noted[0].parts) {
    throw bad(rel, `it has no ${READ_KEY} line, and the first dispatch of the ${lens} lens went out in parts: its reviewer names the range its own dispatch printed under ${READ_KEY}, ${whole.at(-1).printed}`);
  }
  const answers = read === undefined ? noted.slice(0, 1) : noted.filter(({ range }) => typeof read === 'string' && range === fullRange(tree, read));
  if (whole.length > 0 && (answers.length === 0 || answers.some(({ parts }) => !parts))) return null;
  return moveAside(tree, rel, context, `the ${lens} lens of ${item.id} went out in parts, and no join wrote this file, so nobody can say that each part was read`);
}

/** What the parts of a lens hold, in one word. */
const holds = ({ parts }) => crypto.createHash('sha256').update(JSON.stringify(parts.map(({ file }) => fs.readFileSync(file, 'utf8')))).digest('hex');

/**
 * Put the copy of a part that goes out again back where somebody took it away, and say whether its dispatch still holds: a copy is
 * made at HEAD, which its range has to end at.
 */
function stillSends(tree, context, { lens, sends }, { name, copy }) {
  if (!copy || fs.existsSync(copy)) return true;
  const [start, end] = sends.range.split('..');
  if (lib.git(tree, ['rev-parse', 'HEAD']) !== end) return false;
  itemCopy(tree, { ...context, waits: true, left: [] }, lens, start, sends.parts.flatMap(({ paths }) => paths), name);
  return true;
}

/** The refusal of the parts that would go out again while the disk has no room for the copies they lack (run-review-room.cjs), or null. */
function noRoom(tree, context, owed) {
  const gone = owed.filter(({ part }) => part.copy && !fs.existsSync(part.copy));
  const head = gone.length > 0 && lib.git(tree, ['rev-parse', 'HEAD']);
  const holdsStill = gone.length > 0 && gone.every(({ cut }) => cut.sends.range.split('..')[1] === head);
  return holdsStill ? itemRoom(tree, context, gone.map(({ part }) => part.name), itemReviewCall(tree, context.item.id)) : null;
}

/**
 * Join the parts of each lens of the item into its file, once each of them is written. Returns null where the review call goes on: no
 * lens was printed in parts, none has written yet, or the files stand joined. While a part is missing, and with `gather` where
 * one call asks for several items, it returns the result of that call. `held` is what `partwise` tells of it all.
 */
function joinParts(tree, context, held) {
  const whole = cutLenses(tree, context);
  for (const lens of isNew(context.intent) && !context.gather ? CUT : []) {
    const said = strayAside(tree, context, lens, whole);
    if (said) held.out.push(said);
  }
  const lenses = cutLenses(tree, context);
  Object.assign(held, { tree, context, lenses });
  held.out.push(...passedOver(tree, context));
  if (lenses.length === 0) return null;
  const stopped = stoppedRanges(tree, context);
  for (const { lens, parts } of stopped.length > 0 ? lenses : []) {
    for (const part of parts.filter(isWritten)) {
      const { [READ_KEY]: read } = docOf(part) || {};
      if (typeof read === 'string' && stopped.includes(fullRange(tree, read))) held.out.push(keepStopped(tree, context.intent, part.file, `${context.item.id}-${lens}-${part.n}`));
    }
  }
  const pending = (rel) => isPending(tree, rel);
  if (!lenses.some(({ parts }) => parts.some(isWritten)) && !LENSES.some((lens) => pending(fileOf(context, lens)))) return null;
  // A file that waits without its parts is one the join made before they went.
  const open = lenses.filter(({ rel, parts }) => parts.some(isWritten) || !pending(rel));
  const missing = open.flatMap((cut) => cut.parts.filter((part) => !isWritten(part) || part.late).map((part) => ({ cut, part })));
  if (context.gather) return { out: [], pending: { lenses: dispatchedLenses(tree, context.intent.id, context.item.id) } };
  const owed = [...new Set(missing.map(({ cut }) => cut))].flatMap((cut) => owedOf(tree, context, cut).map((part) => ({ cut, part })));
  const room = noRoom(tree, context, owed);
  if (room) return room;
  if (missing.length > 0) return owed.every(({ cut, part }) => stillSends(tree, context, cut, part)) ? waiting(tree, context, missing, owed) : null;
  const stale = open.map((cut) => ({ cut, from: holds(cut) })).filter(({ cut, from }) => (standsJoined(tree, context, cut.lens) || {}).from !== from);
  const made = stale.map(({ cut, from }) => ({ cut, from, doc: joined(tree, cut, cut.parts.map((part) => readPart(tree, context, cut, part))) }));
  for (const { cut: { lens, rel, parts }, from, doc } of made) {
    fs.mkdirSync(path.dirname(path.join(tree, rel)), { recursive: true });
    fs.writeFileSync(path.join(tree, rel), dump(doc));
    fs.writeFileSync(joinedPath(tree, context.item.id, lens), `${from}\n${JSON.stringify({ read: doc[READ_KEY] ?? null, files: doc.files, readers: parts.length })}\n`);
  }
  return null;
}

// --- what the call says of them --------------------------------------------------------------------

/** The part that wrote entry `index` of the list `key` of the joined file, and its index there, or null. */
function wroteIt(tree, cut, key, index) {
  const entry = listIn(readDoc(tree, cut.rel), key)[index];
  const same = (one) => isMap(one) && KNOWN_BY.every((name) => one[name] === entry[name]);
  for (const part of isMap(entry) ? cut.parts : []) {
    const at = listIn(docOf(part), key).findIndex(same);
    if (at !== -1) return { part, at };
  }
  return null;
}

/** A refusal of the joined file of `cut` as one of the part it is about, or of each of them where nothing tells which. */
function ofPart(tree, cut, problem) {
  const [, key, number] = new RegExp(`\\b(${LISTS.join('|')}) entry (\\d+)\\b`).exec(problem) || [];
  const wrote = key && wroteIt(tree, cut, key, Number(number) - 1);
  if (wrote) return bad(nameOf(cut, wrote.part), problem.replace(`${key} entry ${number}`, `${key} entry ${wrote.at + 1}`));
  const [, criterion] = /^criterion (\d+)\b/.exec(problem) || [];
  const part = criterion ? cut.parts.find(({ criteria }) => criteria && criteria.includes(Number(criterion))) : problem.includes('closed-list test') ? cut.parts[0] : null;
  return bad(part ? nameOf(cut, part) : `${listed(cut.parts.map(({ file }) => file))}: the parts of the ${cut.lens} lens${cut.parts[0].by ? `, by ${listed(cut.parts.map(({ by }) => by))}` : ''}`, problem);
}

/** The error of a review call, told of the parts where it is about a file they were joined into. */
function toldError(error, { tree, lenses = [] }, call) {
  if (!(error instanceof RunError)) return error;
  const cut = lenses.find(({ rel, parts }) => parts.every(isWritten) && (error.refused || '').startsWith(`${rel}: `));
  if (cut) return ofPart(tree, cut, error.refused.slice(`${cut.rel}: `.length));
  error.message = call(error.message);
  const warm = error.code === 'WARM_REVIEWER' ? lenses.filter(({ rel }) => error.message.includes(rel)).flatMap(({ parts }) => parts.filter(isWritten).map(({ file }) => file)) : [];
  if (warm.length > 0) error.message += ` Its parts go first, since each call joins them anew: remove ${listed(warm)}.`;
  return error;
}

/**
 * Who may answer a mutant without a verdict, where more readers wrote the file: the one each criterion went to. The record is of all
 * of them (`refuseAlone` in run-review-warm.cjs), since the file holds what each found.
 */
function whoAnswers(lines, lenses) {
  const contract = lenses.find(({ lens }) => lens === 'contract');
  return !contract ? lines : lines.flatMap((line) => {
    const [, asked] = asksAnswer([line]) ? /criterion ([\d, ]+) now/.exec(line) || [] : [];
    if (!asked) return [line];
    const ids = contract.parts.map(({ by }) => by).join(',');
    const together = `have each of them answer in that file first, then record once under every reader that wrote it, --reviewer ${ids}: the file holds what each of them found, and none signs for another`;
    return [line, together, ...asked.split(', ').flatMap((criterion) => contract.parts.filter(({ criteria }) => criteria.includes(Number(criterion)))
      .map(({ n, of, by, copy }) => `criterion ${criterion} was part ${n}'s of ${of}${by ? `, whose reader is ${by}` : ''}, and its copy ${copy} stays for the answer`))];
  });
}

/** `review`, which joins the parts through the `held` it is given: what it prints and what it refuses names a reader per part, and the part a refusal is about. */
const partwise = (review) => (options) => {
  const held = { out: [] };
  const call = (text) => {
    const count = (lens) => (held.context ? ((roundOf(held.tree, held.context, lens).print || {}).parts || [null]).length : 1);
    return forReaders(text, { contract: count('contract'), quality: count('quality') });
  };
  const done = (result) => ({ ...result, out: [...held.out, ...whoAnswers(result.out, held.lenses || [])].map(call) });
  const failed = (error) => {
    const told = toldError(error, held, call);
    // What this call set aside is told with its refusal too, since nothing else says where it is kept.
    if (error instanceof RunError) told.message = [told.message, ...held.out].join('\n');
    throw told;
  };
  try {
    const result = review({ ...options, held });
    return result && typeof result.then === 'function' ? result.then(done).catch(failed) : done(result);
  } catch (error) {
    return failed(error);
  }
};

module.exports = { dropEarlier, joinParts, partwise, readersOf };
