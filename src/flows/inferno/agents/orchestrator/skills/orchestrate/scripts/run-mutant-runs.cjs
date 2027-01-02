'use strict';

/**
 * The runner's side of a review's mutants: run entries `{criterion, file, line, find, replace,
 * test}` through the batch on the tree as it stands, and write a review file back with what the
 * runs said.
 *
 * An entry runs only where the batch may run: nothing uncommitted on the tree but the review files
 * the record signs (both lenses of an item, or the one intent review) and another item's pending
 * review files, and no other mutate alive. Otherwise none runs and each stays owed, because a
 * mistake planted beside a sibling's uncommitted work could reach it and a test run there reads
 * that work. A review file is no test's input and no mutant's target, and the batch never writes
 * it. A sibling may still write during the batch: a verdict stands when the files the batch broke
 * and the paths its reseal changed are back, and any other path that moved is printed as a
 * warning (run-mutate-left.cjs). A path nobody else's work explains is the test command's own,
 * and with no other dispatch open, or in a file the item owns or the host seals, it records
 * nothing, as before. Every guard of the batch holds: the
 * journal, the restore on every exit, the signals held until the files are back
 * (run-mutate-batch.cjs). A line that moved since its entry was written is found again by the diff
 * since the commit its run read it at (run-mutant-line.cjs), else by its text when that text marks
 * exactly one line of the file; once its file holds the text nowhere, it is followed into the one
 * line, among the files the item changed since its first review, that holds it once, and never into
 * a test file, where a run breaks the test and not the code. A caught entry counts only on the line
 * the diff carries: on any other its find `strayed` to, no run judged it, so it runs again there.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const lib = require('./run-lib.cjs');
const { batch } = require('./run-mutate-batch.cjs');
const { committedFile, readBatch } = require('./run-mutate-entries.cjs');
const { journalPath } = require('./run-mutate-journal.cjs');
const { lineNow, runLines } = require('./run-mutant-line.cjs');
const { notices, reviewedBy } = require('./run-mutate-left.cjs');
const { resealed, sealCheck, sealOf } = require('./run-mutate-seal.cjs');
const { MUTANT_KEYS, bad, isMap } = require('./run-review-file.cjs');
const { refuseBusy } = require('./run-busy.cjs');
const { isTestFile } = require('./run-test-files.cjs');
const { quoted } = require('./run-yaml.cjs');

const { RunError } = lib;

/** Every path git calls changed or new, each file of a new directory by its own name. */
function changedFiles(tree) {
  const result = spawnSync('git', ['status', '--porcelain', '-z', '--untracked-files=all'],
    { cwd: tree, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (result.status !== 0) throw new RunError(`git status failed in ${tree}`, 'GIT');
  const fields = (result.stdout || '').split('\0');
  const files = [];
  for (let i = 0; i < fields.length; i += 1) {
    if (fields[i].length < 4) continue;
    files.push(fields[i].slice(3));
    if (/^[RC]/.test(fields[i])) i += 1;
  }
  return files;
}

/**
 * Whether a mutant may run on the tree now, beside the review files `signs` this record signs and
 * any other item's pending review files: `{ why }` when it may not, else `{ pending }`, the paths
 * the batch is to allow. Git names a new directory instead of the files in it, so that name is
 * allowed once every file under it proved to be one of those.
 */
function busy(tree, signs) {
  // An item's own pending lens files are always among `signs`: the record signs every lens file written.
  const allowed = (file) => signs.includes(file) || reviewedBy(file) !== null;
  const changed = changedFiles(tree);
  const dirty = changed.filter((file) => !allowed(file));
  if (dirty.length > 0) return { why: `the tree holds uncommitted work in ${dirty.slice(0, 3).join(', ')}` };
  // Every caller restored a dead run's leftover first, so a journal still there is a live mutate's.
  if (fs.existsSync(journalPath(tree))) return { why: 'another mutate is running on the tree' };
  const under = (dir) => dir.endsWith('/') && changed.some((rel) => rel.startsWith(dir));
  return { pending: lib.dirtyPaths(tree).filter((file) => allowed(file) || under(file)) };
}

/**
 * The paths among a batch's `left` that are its own for certain: a file it broke, a path the host
 * seals, or a file the item under review owns, which no sibling writes.
 */
function ownLeft(tree, payload, { runnable, configFile, rel }) {
  const broken = new Set([...runnable.map((entry) => entry.file), ...(payload.entries || []).map((row) => row.file)]);
  const sealed = sealOf(lib.readConfig(tree, configFile)).entries.flatMap((entry) => entry.paths);
  const match = /^[^/]+\/intents\/([^/]+)\/reviews\/([^/]+)\.yaml$/.exec(rel.split(path.sep).join('/'));
  const editable = match ? editableOf(tree, match[1], match[2]) : [];
  return (payload.left || []).filter((file) => broken.has(file) || lib.matchesAny(file, sealed) || lib.ownedBy(file, editable, tree));
}

/** The item's editable paths, none when its spec cannot be read. */
function editableOf(tree, intentId, itemId) {
  try {
    const { manifest } = lib.readItemSpec(tree, intentId, itemId);
    return (manifest && manifest.ownership && manifest.ownership.editable) || [];
  } catch (error) {
    if (error instanceof RunError) return [];
    throw error;
  }
}

/** The entries as the batch reads them, written beside the batch's own logs, outside the tree. */
function batchFile(tree, entries) {
  const file = path.join(path.dirname(journalPath(tree)), `review-mutants-${lib.stamp()}-${process.pid}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(entries.map((entry) => Object.fromEntries([...MUTANT_KEYS, 'check'].map((key) => [key, entry[key]])))));
  return file;
}

/** Refuse the first of `entries` that breaks a sealed file on that seal's own check; `named` says which entry it is. */
function refuseSealChecks(rel, config, entries, named) {
  entries.forEach((entry, index) => {
    const why = sealCheck(config, entry.file, entry.test);
    if (why) throw bad(rel, `mutants ${named(entry, index)} ${why}`);
  });
}

/**
 * Hold each proposal to the batch's own checks before anything runs, and to the seals of the config
 * the record runs on, `configFile`; a bad one goes back to the reviewer.
 */
function checkTargets(tree, rel, proposals, configFile) {
  if (proposals.length === 0) return;
  const file = batchFile(tree, proposals);
  try {
    readBatch(tree, file);
  } catch (error) {
    if (error instanceof RunError && (error.code === 'BAD_BATCH' || error.code === 'BAD_TARGET')) throw bad(rel, `mutants ${error.message}`);
    throw error;
  } finally {
    fs.rmSync(file, { force: true });
  }
  refuseSealChecks(rel, lib.readConfig(tree, configFile), proposals, (entry, index) => `entry ${index + 1}`);
}

function occurrences(line, find) {
  let count = 0;
  for (let at = line.indexOf(find); at !== -1; at = line.indexOf(find, at + 1)) count += 1;
  return count;
}

/**
 * The lines of a committed file that hold `find`, under `lines` as `{ file, line, text }`; none,
 * with `gone` saying why, when the file is no committed one.
 */
function holding(tree, file, find) {
  try {
    const target = committedFile(tree, file);
    const lines = target.lines.slice(0, target.count).map((text, index) => ({ file: target.rel, line: String(index + 1), text }));
    return { lines: lines.filter(({ text }) => text.includes(find)) };
  } catch (error) {
    if (error instanceof RunError) return { gone: error.message, lines: [] };
    throw error;
  }
}

/** The files changed from `commit` to HEAD that one of `owners`, each the editable paths of an item, owns, never the ledger's. */
const changedFrom = (tree, commit, owners) => lib.gitLines(tree, ['diff', '--name-only', commit, 'HEAD'])
  .filter((file) => !lib.inLedger(file) && owners.some((editable) => lib.ownedBy(file, editable, tree)));

/**
 * The files an item changed since its first review, the one review that proposes its mutants:
 * changed from the commit that first recorded its review file `rel` to HEAD, owned by the item,
 * never the ledger's. None while `rel` has no committed version.
 */
function changedSince(tree, rel, editable) {
  const [first] = lib.gitLines(tree, ['log', '--format=%H', '--reverse', '--', rel.split(path.sep).join('/')]);
  return first ? changedFrom(tree, first, [editable]) : [];
}

/**
 * Where `entry.find` is now: the line the diff since its run carries its own to, else the line at its
 * number, else the one line of its file that holds it once. Once its file holds it nowhere or is gone,
 * the one line among the files `elsewhere(entry)` names that holds it once, as `{ file, line }`, test
 * files left out unless its own file is one. Two such lines are no place. Otherwise `{ why }`. A caught
 * entry placed anywhere but on the carried line names that place under `strayed`, its own number rewritten in
 * place included: no run judged it there.
 */
function locate(tree, entry, elsewhere = () => []) {
  const own = holding(tree, entry.file, entry.find);
  const once = (one) => Boolean(one) && occurrences(one.text, entry.find) === 1;
  const lineAt = (number) => own.lines.find((one) => one.line === number);
  const carried = own.lines.length > 0 ? lineAt(lineNow(tree, entry)) : undefined;
  if (once(carried)) return { line: carried.line };
  const recorded = String(Number(entry.line));
  const place = (one, at) => {
    const inPlace = entry.at && at.file === undefined && one.line === recorded ? ', rewritten since its run' : '';
    return entry.caught === 'yes' ? { ...at, strayed: `${one.file}:${one.line}${inPlace}` } : at;
  };
  const near = [lineAt(recorded), own.lines.length === 1 ? own.lines[0] : undefined].find(once);
  if (near) return place(near, { line: near.line });
  const why = own.gone || `${entry.file}:${entry.line} changed, and find no longer marks one line of it`;
  if (own.lines.length > 0) return { why };
  const inTest = (one) => !isTestFile(entry.file) && isTestFile(one.file);
  const all = elsewhere(entry).flatMap((file) => holding(tree, file, entry.find).lines);
  const found = all.filter((one) => !inTest(one));
  if (found.length === 1 && once(found[0])) return place(found[0], { file: found[0].file, line: found[0].line });
  if (found.length > 1) return { why: `${why}; ${found.length} lines of the files the item changed since hold it, so none is its place` };
  const tests = found.length === 0 ? all.filter(inTest).map((one) => `${one.file}:${one.line}`) : [];
  return { why: tests.length > 0 ? `${why}; ${listed(tests)} of a test file ${tests.length === 1 ? 'holds' : 'hold'} it, where a run breaks the test and not the code` : why };
}

/** What one batch row says, in the words a review file keeps. */
const verdictOf = (row) => (row.caught === null ? { caught: 'none', why: row.why } : { caught: row.caught ? 'yes' : 'no', why: undefined });

/**
 * Run `toRun` in one batch and write each result onto its entry: `caught`, with `why` for none, and
 * the file and line it ran on, with `at`, the commit they were read at. `signs` are the review files
 * this record signs, `rel` alone unless named; `elsewhere` lists the files `locate` may follow a
 * moved line into. On a busy tree nothing runs and each entry loses any verdict it had, so it reads
 * owed. Returns `{ busy }` or `{ ran, builds, warned }`, `warned` the lines on paths another item's
 * work may have moved. A batch that could not put back a file of its own, or that stopped before
 * every entry had its run, records nothing: it throws, and so does an entry given another test, its
 * first kept as `was`, that is the check of the seal its file lies under. A caller that answers for its batch
 * itself (`answers`) gets what stopped it under `stopped` in the place of that, or the paths its tests left changed
 * under `left`, with what each entry says that ran. It may run more in the same call, so its session goes to no other record.
 */
async function runEntries(tree, toRun, { configFile, rel, signs = [rel], elsewhere, answers = false }) {
  const clear = (entry) => {
    delete entry.caught;
    delete entry.why;
  };
  const config = toRun.length > 0 ? lib.readConfig(tree, configFile) : {};
  refuseSealChecks(rel, config, toRun.filter((entry) => entry.was !== undefined), (entry) => `entry for ${entry.criterion}, given another test,`);
  const state = toRun.length > 0 ? busy(tree, signs.map((file) => file.split(path.sep).join('/'))) : { pending: [] };
  if (state.why) {
    toRun.forEach(clear);
    return { busy: state.why };
  }
  const runnable = [];
  const head = toRun.length > 0 ? lib.git(tree, ['rev-parse', 'HEAD']) : undefined;
  for (const entry of toRun) {
    const place = locate(tree, entry, elsewhere);
    if (place.why) Object.assign(entry, { caught: 'none', why: place.why, tried: true });
    else runnable.push(Object.assign(entry, place, { at: head, tried: true }));
  }
  if (runnable.length === 0) return { ran: 0, builds: 0 };
  // Nothing is planted under a check that reads the tree now, and nothing is recorded (run-busy.cjs).
  refuseBusy(tree, 'record');
  const file = batchFile(tree, runnable);
  let result;
  try {
    result = await batch({ tree, batch: file, config: configFile, pending: state.pending, keeps: answers });
  } catch (error) {
    if (!(error instanceof RunError) || (error.code !== 'DIRTY' && error.code !== 'MUTATE_RUNNING')) throw error;
    toRun.forEach(clear);
    return { busy: 'another mutate started on the tree' };
  } finally {
    fs.rmSync(file, { force: true });
  }
  const { payload } = result;
  const own = payload.restored === false ? ownLeft(tree, payload, { runnable, configFile, rel }) : [];
  // `beside` set: every path left may be another dispatch's work; without it, each is the batch's own.
  const spoiled = payload.restored === false && (payload.failed || !payload.beside || own.length > 0);
  if (spoiled && answers && !payload.failed) return { left: payload.left };
  if (spoiled) {
    const mine = own.length > 0 && payload.beside ? `${listed(own)} ${own.length === 1 ? 'is' : 'are'} the batch's own and not back; ` : '';
    throw new RunError(`the runner's mutants could not put every file back: ${mine}${result.out.join('; ')}. Nothing is recorded`, 'MUTATE_RESTORE', 2);
  }
  if (payload.stopped && !answers && /red with every switch off|control run of/.test(payload.stopped)) {
    throw bad(rel, `the runner's mutants stopped, every file is back and nothing is recorded: ${payload.stopped}. ` +
      'Name a test command that passes on the code as it stands, or report its red as a finding');
  }
  if (payload.stopped && !answers) {
    throw new RunError(`the runner's mutants stopped: ${payload.stopped}. Every file is back and nothing is recorded: run the same command again`,
      'MUTATE_STOPPED', 2);
  }
  // An entry whose test never ran keeps no caught and stays owed: the batch skipped it, as an earlier run of its
  // test found no command, or the host lost its session or refused its run (`unrun`).
  (payload.entries || []).forEach((row, index) => {
    const entry = runnable[index];
    if (!row.skipped && !row.unrun) return Object.assign(entry, verdictOf(row), { ran: true, log: row.log, resealed: resealed(config, entry.file) });
    clear(entry);
    return Object.assign(entry, { skipped: row.why, unrun: row.unrun });
  });
  return { ran: runnable.length, builds: payload.builds, warned: [...(payload.notes || []), ...notices(payload)], stopped: payload.stopped };
}

const listed = (items) => items.slice(0, 5).join(', ') + (items.length > 5 ? ` and ${items.length - 5} more` : '');

/**
 * The lines that say what a run did, at most one per entry without a verdict. An entry that never ran is owed to the
 * intent review; in an `item`'s record its next record comes first, so its delta reviewer can still give it another test.
 */
function ranLines(result, entries, owes, item = false) {
  const first = (them) => (item ? ` only once this item records no more: its next record runs ${them}` : '');
  if (result.busy) {
    const count = entries.filter((entry) => entry.caught === undefined && entry.find !== undefined).length;
    return [`no mutant ran: ${result.busy}, so ${count} ${count === 1 ? 'proposal stays' : 'proposals stay'} owed to the intent review` +
      first(count === 1 ? 'it' : 'them')];
  }
  const tried = entries.filter((entry) => entry.tried);
  const count = (caught) => tried.filter((entry) => entry.caught === caught).length;
  const ran = tried.filter((entry) => entry.ran).length;
  const out = tried.length > 0 ? [`mutants: ${ran} ran, ${count('yes')} caught, ${count('no')} survived, ${count('none')} without a verdict`] : [];
  for (const entry of tried.filter((item) => item.caught === 'none')) {
    out.push(`MUTANT ${entry.criterion} no verdict: ${entry.why}; ${owes(entry)}`);
  }
  for (const entry of tried.filter((item) => item.skipped)) out.push(`MUTANT ${entry.criterion} ${entry.skipped}, so it stays owed to the intent review${first('it')}`);
  return [...out, ...(result.warned || [])];
}

/** The finding a surviving mutant is: its test stays green when its line changes. */
function survivorFinding(entry, extra = {}) {
  return {
    criterion: entry.criterion,
    file: entry.file,
    line: String(entry.line),
    evidence: `the runner broke ${entry.file}:${entry.line} from \`${entry.find}\` to \`${entry.replace}\`, and \`${entry.test}\` ` +
      `stayed green, so criterion ${entry.criterion} is not really covered` +
      (entry.resealed ? '; the file is sealed and was resealed before the test, so a test that only checks the seal stays green' : ''),
    fix: 'make that test turn red on that change; leave the production line as it is. When a renamed or moved case turns red on it ' +
      'already, name that case: the next review gives the mutant that test',
    severity: 'major',
    ...extra,
    mutant: entry.criterion,
  };
}

/** A scalar this runner's YAML reads back as the same text: plain when it plainly can, else double-quoted in ASCII. */
function scalar(value) {
  const text = String(value);
  // A colon reads plain unless a space or the end follows it, which would read as a key.
  if (/^[\w./@+:-]+(?: [\w./@+:-]+)*$/.test(text) && !/:(?: |$)/.test(text)) return text;
  return quoted(text);
}

/** The line of one key of an entry, or those of a list of scalars or a flat map it holds, as an explanation (run-review-explain.cjs). */
function keyLines(name, value) {
  if (Array.isArray(value)) return [`${name}: [${value.map(scalar).join(', ')}]`];
  return isMap(value) ? [`${name}:`, ...Object.entries(value).map(([key, text]) => `  ${key}: ${scalar(text)}`)] : [`${name}: ${scalar(value)}`];
}

/** A review document as text: scalars, lists of scalars and lists of maps, in key order. */
function dump(doc) {
  const lines = [];
  for (const [key, value] of Object.entries(doc)) {
    if (value === undefined) continue;
    if (!Array.isArray(value)) {
      lines.push(`${key}: ${scalar(value)}`);
      continue;
    }
    lines.push(value.length === 0 ? `${key}: []` : `${key}:`);
    for (const entry of value) {
      if (!isMap(entry)) {
        lines.push(`  - ${scalar(entry)}`);
        continue;
      }
      Object.entries(entry).filter(([, text]) => text !== undefined)
        .flatMap(([name, value]) => keyLines(name, value)).forEach((line, index) => lines.push(`${index === 0 ? '  - ' : '    '}${line}`));
    }
  }
  return `${lines.join('\n')}\n`;
}

/**
 * The mutant entries the last recorded version of `rel` holds, each caught one with the commit its line was read at
 * (run-mutant-line.cjs), none when HEAD has no readable one.
 */
function previousEntries(tree, rel) {
  const text = lib.git(tree, ['show', `HEAD:${rel.split(path.sep).join('/')}`], { tolerate: true });
  let doc = null;
  try {
    doc = text === null ? null : lib.parseYaml(text);
  } catch (error) {
    return [];
  }
  const { based } = runLines(tree, rel);
  return isMap(doc) && Array.isArray(doc.mutants) ? doc.mutants.filter(isMap).map((entry) => ({ ...based(entry) })) : [];
}

/** The findings the reviewer wrote: the runner writes every survivor finding again itself. */
const ownFindings = (doc) => (Array.isArray(doc.findings) ? doc.findings.filter((finding) => !isMap(finding) || finding.mutant === undefined) : []);

/** The entry as a review file keeps it: the proposal, then what the runner wrote, in that order. */
const kept = (entry) => Object.fromEntries([...MUTANT_KEYS, 'check', 'was', 'caught', 'why', 'at'].map((key) => [key, entry[key]]).filter(([, value]) => value !== undefined));

module.exports = {
  busy, changedFrom, changedSince, checkTargets, dump, kept, locate, ownFindings, previousEntries, ranLines, runEntries, survivorFinding,
};
