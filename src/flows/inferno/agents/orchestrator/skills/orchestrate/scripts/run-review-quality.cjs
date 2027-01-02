'use strict';

/**
 * The quality lens beside the contract review of an item (P6 of the improvement plan).
 *
 * The contract reviewer asks whether the item does what its spec says and its tests prove it.
 * The quality reviewer, `reviewer-quality`, asks whether the production code is correct, safe
 * and well written beyond what those tests reach, against the project's rule files that apply.
 * Both read the same change at the same time and each writes its own file:
 *
 *   .specs-inferno/intents/<intent>/reviews/<item>.yaml           the contract lens
 *   .specs-inferno/intents/<intent>/reviews/quality/<item>.yaml   the quality lens
 *
 * The step reads the two as one review (mergeReviews): `fix` when either says so, the files of
 * both, and the same fault from both lenses, the same file and line, once at the higher
 * severity. Every reader of an item's review reads that one reading (readItemReview), so the
 * ledger's hash, the weight on the ladder, the settle rule and the builder's findings agree.
 *
 * At the first review of an item the breaker attacks beside them, in a file of its own that the one reading holds too
 * (run-review-breaker.cjs).
 *
 * The lens is owed by an item with production code in its change (qualityLens), and by an item
 * whose quality file exists, so a lens that read the item once re-reads it in every delta. The
 * review step notes which lenses it dispatched (noteDispatched) in the machine's run cache,
 * beside the dispatch log, and the record step waits for each of them.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { bad, boundFiles, entries, isMap, listOf, parseItemReview, readDoc, readerIds, recordedReviewer, reviewPath, runnerKeys, verdictParts, RECORDED_KEYS, READ_KEY } =
  require('./run-review-file.cjs');
const { deltaProblem, listedIn, previousReview } = require('./run-review-delta.cjs');
const { NOTES_KEY, groundsOf, notesIn, takesNotes } = require('./run-review-asks.cjs');
const { breakerPath, owedBy, standing, withAttacks } = require('./run-review-breaker.cjs');
const { lightSecret } = require('./run-review-ground.cjs');
const { EVERY_ROUND, LENSES, fileOf, filesOf, lensPath } = require('./run-review-lenses.cjs');
const { OLD, isNew } = require('./run-rules.cjs');
const { itemRecordCall } = require('./run-call.cjs');
const { standardsFor } = require('./run-standards.cjs');
const { sweptLines } = require('./run-review-copy.cjs');
const { dropParts } = require('./run-review-cut.cjs');
const { changedSince, heldFrom, itemFiles } = require('./run-review-span.cjs');

const { RunError } = lib;

const QUALITY_KEYS = ['item', 'verdict', 'files', 'standards', 'findings', 'lint'];
const QUALITY_FINDING_KEYS = ['id', 'check', 'file', 'line', 'evidence', 'fix', 'severity'];
const QUALITY_OPTIONAL = ['rule', 'oracle', 'repeat'];
const CHECKS = ['correctness', 'errors', 'security', 'fit', 'readability', 'cost', 'leftovers', 'rule', 'lint'];
/** The fields that make a quality finding the one its previous review held (run-review-delta.cjs). */
const SAME_QUALITY = ['id', 'check', 'file', 'evidence', 'fix'];
const RANK = { minor: 1, major: 2, blocker: 3 };

/** The line under the rule files of a quality dispatch, whose record holds the file to them (run-review-read.cjs). */
const NAME_STANDARDS = '  name under standards: in the file each rule file above that you read whole, by its path; the record refuses a file that leaves one out';

/** The line printed under two dispatches: the lenses read the change side by side. */
const ONE_MESSAGE = 'send both dispatches in one message: the two lenses read the change side by side, and each writes its own file';
/** The line under the dispatches of `lenses`. */
const oneMessage = (lenses) => (lenses.length > 2 ? 'send all three dispatches in one message: the lenses and the breaker read the change side by side, and each writes its own file' : ONE_MESSAGE);

const qualityPath = (intentId, itemId) => lensPath(intentId, itemId, 'quality');

// --- which items the lens reads ------------------------------------------------------------

const DOC_EXTENSIONS = new Set(['.md', '.mdx', '.markdown', '.rst', '.adoc', '.txt']);
const DOC_NAMES = new Set(['readme', 'license', 'licence', 'changelog', 'authors', 'notice', 'contributing', 'copying']);
const CONFIG_EXTENSIONS = new Set(['.json', '.jsonc', '.json5', '.yaml', '.yml', '.toml', '.ini', '.cfg', '.conf', '.properties', '.lock']);

/** A document: prose by its extension, or one of the plain-text files a repository names by convention. */
function isDoc(file) {
  const base = path.posix.basename(file).toLowerCase();
  return DOC_EXTENSIONS.has(path.posix.extname(base)) || DOC_NAMES.has(base);
}

/**
 * Configuration: data by its extension, a dot file with no further extension such as
 * `.gitignore`, or an env file. A config written as code, such as `vite.config.ts`, is code.
 */
function isConfig(file) {
  const base = path.posix.basename(file).toLowerCase();
  if (/^\.env(\..+)?$/.test(base)) return true;
  if (base.startsWith('.') && !base.slice(1).includes('.')) return true;
  return CONFIG_EXTENSIONS.has(path.posix.extname(base));
}

const inLedger = lib.inLedger;

/**
 * Whether an item gets the quality lens: never one of kind `test`, and else only one whose
 * changed paths hold production code, a path that is neither a document nor configuration.
 * The kind an item claims decides nothing else, and one production file among any number of
 * documents or config files keeps the lens, so no item escapes it by what it touches beside.
 */
function qualityLens(kind, paths) {
  if (String(kind || '').toLowerCase() === 'test') return false;
  return (paths || []).some((file) => !inLedger(file) && !isDoc(file) && !isConfig(file));
}

/** The paths the item changed since `from`: every changed file it owns. */
function changedPaths(tree, from, editable) {
  return lib.gitLines(tree, ['diff', '--name-only', '--no-renames', `${from}..HEAD`], { tolerate: true })
    .filter((file) => lib.ownedBy(file, editable, tree));
}

/**
 * Whether a review of the item owes the quality lens: its change since `start` holds production
 * code, or the lens read it before, so the lens re-reads its own findings in every delta, a
 * clean one too, since the fix is production code only this lens judges for soundness.
 */
function qualityOwed(tree, context, start) {
  return qualityLens(context.item.kind, changedPaths(tree, start, itemFiles(context))) ||
    fs.existsSync(path.join(tree, context.qualityRel));
}

/** Whether the breaker goes out beside the quality lens: at the first review alone, for an intent under the new rules, on a host that has the agent, at an item that names something to attack. */
function breakerOwed(tree, { intent, item, config }) {
  // Required here, not at the top: the ladder reads an item's review through this file.
  const { hostActor } = require('./run-review-ladder.cjs');
  return isNew(item) && !item.review && hostActor('breaker', config).agent !== null && owedBy(tree, intent.id, item.id).targets.length > 0;
}

/** The lenses a review of the item, whose work starts at `start`, goes out to. */
function lensesOwed(tree, context, start) {
  if (!qualityOwed(tree, context, start)) return ['contract'];
  return ['contract', 'quality', ...(breakerOwed(tree, context) ? ['breaker'] : [])];
}

// --- what the dispatch carries ---------------------------------------------------------------

/** The lint and analysis commands of the host config, `verification.lint`, one dispatch line each. */
function lintCommands(config, label) {
  const verification = config && config.verification;
  const lint = verification && typeof verification === 'object' ? verification.lint : undefined;
  if (lint === undefined || lint === null || lint === '') return [];
  if (!Array.isArray(lint) || !lint.every((command) => typeof command === 'string' && command.trim() !== '')) {
    throw new RunError(`verification.lint in ${label} must be a list of shell commands, one per line under a dash.`, 'BAD_CONFIG');
  }
  return lint;
}

/**
 * The lines under the quality dispatch line: its range and paths (`ranged`, as run-review-dispatch.cjs
 * prints them for both lenses), the spec and the brief, one `standards` line per rule file that
 * applies to those paths and the line that asks its file to name them, one `lint` line per host
 * command, and `last`, what is green on its commit, its handle, its copy and the file to write. No
 * proof and no real-app line: those are the contract lens's.
 */
function qualityBody(tree, context, { ranged, read, spec, brief, last }) {
  const standards = standardsFor(tree, read, { config: context.configFile });
  // Run once, by the first reader of the lens where it has more (run-review-parts.cjs).
  const lint = context.part && context.part.n > 1 ? [] : lintCommands(context.config, context.configFile || path.join(lib.SPECS_DIR, 'config.yaml'));
  const lines = [
    ...ranged,
    `  spec ${spec}`,
    `  brief ${brief}`,
    ...standards.map((file) => `  standards ${file}`),
    ...(standards.length > 0 ? [NAME_STANDARDS] : []),
    ...lint.map((command) => `  lint ${command}`),
    ...last,
  ];
  return { lines, standards, lint };
}

// --- the lenses dispatched ---------------------------------------------------------------------

function dispatchRecord(tree, intentId, itemId) {
  return path.join(lib.cacheDir(tree), 'review-lenses', intentId, `${itemId}.json`);
}

/** The note of the item's last review dispatch, `{ lenses }` with no dispatch on record. */
function readNote(tree, intentId, itemId) {
  const file = dispatchRecord(tree, intentId, itemId);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { lenses: [] };
}

/**
 * Note the lenses a review dispatch printed, so the record step waits for each of them, and under
 * `ranges` each `[lens, range, standards, answers, bare, attacks, parts, beside]` of `printed`, the rule files a quality dispatch named,
 * the answers it gave (run-answer-read.cjs), whether it asked for no read line, whether it told of the breaker's tests, where
 * more readers share the lens, what each of them got (run-review-parts.cjs), and the items its reader got beside this one
 * (run-review-items.cjs), after the ranges noted since the last record
 * (run-review-read.cjs). `lenses` null keeps the lenses noted; `given`, the record's, drops the ranges, what the readers of a part
 * wrote and the breaker, which reads no later round, and holds per lens the answers its file was written with, noted under
 * `answers` beside those of earlier records.
 */
function noteDispatched(tree, intentId, itemId, lenses, printed = [], given = null) {
  const ranges = [...(given ? [] : notedRanges(tree, intentId, itemId)), ...printed.map(([lens, range, standards, answers = [], bare = false, attacks = false, parts = null, beside = []]) =>
    ({ lens, range: fullRange(tree, range), printed: range, standards, ...(answers.length > 0 ? { answers } : {}), ...(bare ? { bare } : {}), ...(attacks ? { attacks } : {}), ...(parts ? { parts } : {}), ...(beside.length > 0 ? { beside } : {}) }))];
  const { answers: read = {}, lenses: noted } = readNote(tree, intentId, itemId);
  for (const [lens, keys] of Object.entries(given || {})) read[lens] = [...new Set([...(read[lens] || []), ...keys])];
  if (given) dropParts(tree, intentId, itemId);
  const file = dispatchRecord(tree, intentId, itemId);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify({ lenses: lenses || (given ? noted.filter((lens) => EVERY_ROUND.includes(lens)) : noted), ranges, answers: read })}\n`, 'utf8');
}

const listed = (words) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0]);

/** A range as the full commits it names, an end this history does not hold kept as written. */
const fullRange = (tree, range) => range.split('..')
  .map((rev) => lib.git(tree, ['rev-parse', '--verify', '--quiet', `${rev}^{commit}`], { tolerate: true }) || rev).join('..');

/** The ranges the item's review dispatches printed since its last record, oldest first; a note the released flow wrote holds none. */
function notedRanges(tree, intentId, itemId) {
  const { ranges } = readNote(tree, intentId, itemId);
  return Array.isArray(ranges) ? ranges : [];
}

/**
 * The lenses the last review dispatch of the item printed. Without a record, as for a review
 * dispatched by the released flow, the contract lens alone.
 */
function dispatchedLenses(tree, intentId, itemId) {
  const { lenses } = readNote(tree, intentId, itemId);
  return LENSES.filter((lens) => lens === 'contract' || lenses.includes(lens));
}

/**
 * The refusal of a record that waits on a lens, or null when every lens the dispatch printed
 * (`context.dispatched`) has written its file since. Nothing reaches the ledger before. The
 * refusal names each missing file and its dispatch again, through `dispatch(lens, span)`, over the
 * range that dispatch read: the fix since the review on record, else the item from `start()`, also in
 * a clone that lacks the commit that review read. The range sent again is noted beside the first,
 * since its reviewer may read either.
 */
function lensesWaiting(tree, context, { start, dispatch }) {
  const { item, rel, qualityRel, dispatched } = context;
  const missing = dispatched.filter((lens) => !context.isPending(fileOf(context, lens)));
  if (missing.length === 0) return null;
  const recorded = item.review ? [rel, qualityRel].map((file) => previousReview(tree, file)).filter(Boolean) : [];
  let span = { from: start(), paths: itemFiles(context) };
  if (recorded.length > 0) {
    const from = heldFrom(tree, recorded[0].commit.trim(), start);
    const listed = listedIn(recorded);
    span = { from, paths: [...new Set([...listed, ...changedSince(tree, context, from, listed)])] };
  }
  // Required here, not at the top: it loads the intent review's readers, which load this file.
  const room = require('./run-review-room.cjs').itemRoom(tree, context, missing, itemRecordCall(tree, item.id, null, dispatched));
  if (room) return room;
  const files = missing.map((lens) => fileOf(context, lens));
  const sent = missing.map((lens) => [lens, dispatch(lens, span)]);
  noteDispatched(tree, context.intent.id, item.id, null, sent.map(([, one]) => one.note));
  return {
    exit: 3,
    whole: true,
    payload: { ok: false, item: item.id, owed: 'lens', missing: files },
    out: [
      `refusing to record the review of ${item.id}: ${listed(files)} ${files.length > 1 ? 'are' : 'is'} not written, and nothing is ` +
        'recorded before every lens dispatched has written its file. Send this dispatch again',
      ...sweptLines(tree, context.left),
      ...sent.flatMap(([, one]) => one.lines),
      `then ${itemRecordCall(tree, item.id, null, dispatched)} records ${filesOf(dispatched)}`,
    ],
  };
}

/**
 * Whether the pending contract file of an item is the answer to a mutant without a verdict alone
 * (run-review-mutants.cjs), so its record needs no new quality file: the item reads clean, nothing of it
 * changed since both lenses read it, the review on record holds an entry that read none, and the file
 * says clean over the same files with a proposal beside. Any other edit of a recorded file waits.
 */
function qualityStands(tree, context) {
  const { item, rel, qualityRel, isPending } = context;
  if (item.review !== 'clean' || !item.review_commit || !isPending(rel) || isPending(qualityRel)) return false;
  const [last, quality] = [rel, qualityRel].map((file) => previousReview(tree, file));
  const now = readDoc(tree, rel);
  if (!last || !quality || !isMap(now) || now.verdict !== 'clean' || JSON.stringify(now.files) !== JSON.stringify(last.files)) return false;
  const holds = (doc, caught) => Array.isArray(doc.mutants) && doc.mutants.some((mutant) => isMap(mutant) && mutant.caught === caught);
  if (!holds(last, 'none') || !holds(now, undefined)) return false;
  // A commit this history does not hold would list no change at all.
  if (lib.git(tree, ['merge-base', '--is-ancestor', item.review_commit, 'HEAD'], { tolerate: true }) === null) return false;
  return changedSince(tree, context, item.review_commit, [last, quality].flatMap((doc) => (Array.isArray(doc.files) ? doc.files : []))).length === 0;
}

/** The agent id the quality review is recorded under, the quality reviewer that wrote it, or each of its `readers`. */
function qualityReviewerId(value, call, readers = 1) {
  if (readers > 1) return readerIds(value, readers, 'quality', call);
  if (typeof value === 'string' && /^[\w./:-]+$/.test(value)) return value;
  throw new RunError(`refusing to record the review without the agent id of the quality reviewer that wrote its file` +
    `${value ? `, and ${value} is none` : ''}: run ${call} with <quality-agent-id> replaced by the id the host returned ` +
    'when it spawned the quality reviewer.', 'NO_REVIEWER', 2);
}

// --- the file -------------------------------------------------------------------------------

/**
 * Read and validate one quality review. `recorded` is true for a file run.cjs already recorded,
 * which may carry the tree, commit and reviewer it added; a file being recorded is held to the
 * delta rule of run-review-delta.cjs against its own previous version, and for an intent under the new
 * `rules` to the ground of each finding (run-review-asks.cjs). `doc` is what one of several readers wrote of it.
 */
function parseQualityReview(tree, rel, itemId, { recorded, rules = OLD, doc = readDoc(tree, rel) }) {
  if (!isMap(doc)) throw bad(rel, `a quality review is a map of ${QUALITY_KEYS.join(', ')}`);
  // A recorded file sent back and edited in place keeps the runner's keys, which its record writes anew (run-review-file.cjs).
  const own = recorded ? RECORDED_KEYS : runnerKeys(tree, rel, doc, RECORDED_KEYS);
  for (const key of Object.keys(doc)) {
    if (QUALITY_KEYS.includes(key) || key === READ_KEY || own.includes(key) || (key === NOTES_KEY && takesNotes({ rules }))) continue;
    if (RECORDED_KEYS.includes(key)) throw bad(rel, `${key} is written when the review is recorded, so drop it`);
    throw bad(rel, `unknown key ${key}: a quality review holds ${QUALITY_KEYS.join(', ')} only`);
  }
  if (doc.item !== itemId) throw bad(rel, `item reads ${doc.item || 'nothing'}, and this is the review of ${itemId}`);
  if (doc.verdict !== 'clean' && doc.verdict !== 'fix') throw bad(rel, 'verdict must be clean or fix');
  const files = boundFiles(tree, rel, doc, { recorded });
  if (listOf(rel, doc, 'standards').some((file) => typeof file !== 'string')) throw bad(rel, 'standards holds the paths of rule files only');
  const { findings } = verdictParts(rel, doc, QUALITY_FINDING_KEYS, QUALITY_OPTIONAL, groundsOf(tree, rel, 'quality', () => itemId, { recorded, rules }));
  const ids = new Set();
  for (const [index, finding] of findings.entries()) {
    const at = `findings entry ${index + 1}`;
    if (finding.mutant !== undefined) throw bad(rel, `${at} names a mutant; the quality lens proposes none, the contract lens does`);
    if (!/^Q\d+$/.test(finding.id)) throw bad(rel, `${at} id reads ${finding.id}; quality finding ids run Q1, Q2 and on`);
    if (ids.has(finding.id)) throw bad(rel, `${at} repeats the id ${finding.id}`);
    ids.add(finding.id);
    if (!CHECKS.includes(finding.check)) throw bad(rel, `${at} check reads ${finding.check}; it must be one of ${CHECKS.join(', ')}`);
    for (const flag of ['repeat', 'oracle']) {
      if (finding[flag] !== undefined && finding[flag] !== 'true') throw bad(rel, `${at} ${flag} reads ${finding[flag]}; write ${flag}: true or leave it out`);
    }
    if (finding.check === 'rule' && (typeof finding.rule !== 'string' || finding.rule.trim() === '')) throw bad(rel, `${at} is a rule finding and names no rule: write the standards file and the heading`);
    if (finding.check !== 'rule' && (finding.rule !== undefined || finding.oracle !== undefined)) {
      throw bad(rel, `${at} carries rule or oracle, which stand only on a rule finding`);
    }
  }
  const lint = lintEntries(rel, doc, ids);
  const delta = recorded ? null : deltaProblem(tree, rel, findings, SAME_QUALITY, takesNotes({ rules }));
  if (delta) throw bad(rel, delta);
  return { item: itemId, verdict: doc.verdict, files, findings, lint, notes: notesIn(rel, doc), reviewer: recorded ? recordedReviewer(doc) : null };
}

/** The lint commands the reviewer ran: each with its exit code and the ids of the findings it gave. */
function lintEntries(rel, doc, ids) {
  return entries(rel, doc, 'lint', ['command', 'exit'], ['taken'], ['taken']).map((entry, index) => {
    const at = `lint entry ${index + 1}`;
    if (!/^-?\d+$/.test(entry.exit)) throw bad(rel, `${at} exit must be the command's exit code, not ${entry.exit}`);
    const taken = entry.taken === undefined || entry.taken === '' ? [] : entry.taken;
    if (!Array.isArray(taken)) throw bad(rel, `${at} taken must be a list of finding ids`);
    const unknown = taken.find((id) => !ids.has(id));
    if (unknown !== undefined) throw bad(rel, `${at} taken names ${unknown}, which no finding of this file carries`);
    return { command: entry.command, exit: entry.exit, taken };
  });
}

/** The quality review of an item, or null when the lens never wrote one. */
function readQuality(tree, rel, itemId, options) {
  return fs.existsSync(path.join(tree, rel)) ? parseQualityReview(tree, rel, itemId, options) : null;
}

// --- one reading of both -------------------------------------------------------------------------

const where = (finding) => `${path.posix.normalize(finding.file)}:${finding.line}`;

/**
 * The two files as one review. `fix` when either says so; the files of both; the contract
 * lens's findings, mutants, survivors and pins, then the quality lens's findings, a finding on
 * the same file and line as one of the contract lens's going out once, at the higher severity,
 * marked a repeat when either was. For an intent under the new `rules` a secret that weighs minor
 * (weightOf) is one fault with another such secret alone, so it never takes the place or the repeat of a
 * finding that counts. Without a quality file it is the contract review itself.
 */
function mergeReviews(contract, quality, rules = OLD) {
  if (!quality) return contract;
  const findings = [...contract.findings];
  const light = (finding) => isNew({ rules }) && lightSecret(finding);
  for (const finding of quality.findings) {
    const index = findings.findIndex((one) => where(one) === where(finding) && light(one) === light(finding));
    if (index === -1) {
      findings.push(finding);
      continue;
    }
    const kept = RANK[finding.severity] > RANK[findings[index].severity] ? finding : findings[index];
    const repeat = findings[index].repeat === 'true' || finding.repeat === 'true';
    findings[index] = repeat ? { ...kept, repeat: 'true' } : kept;
  }
  return {
    ...contract,
    verdict: contract.verdict === 'fix' || quality.verdict === 'fix' ? 'fix' : 'clean',
    files: [...new Set([...contract.files, ...quality.files])],
    findings,
  };
}

/**
 * The one reading of an item's review, both lenses and what the breaker found beside them, as every reader of it takes it. The
 * breaker's file counts as long as it is of the round of the contract file, or as `attacks` says, its record's word for it (`standing`).
 */
function readItemReview(tree, intentId, itemId, { attacks, ...options }) {
  const rel = reviewPath(intentId, itemId);
  const review = mergeReviews(parseItemReview(tree, rel, itemId, options), readQuality(tree, qualityPath(intentId, itemId), itemId, options), options.rules);
  return withAttacks(review, standing(tree, rel, breakerPath(intentId, itemId), itemId, { ...options, stands: attacks }));
}

/** How a finding of a lens, or of the breaker, names itself to the builder. */
function findingLabel(finding) {
  if (finding.criterion !== undefined) return finding.criterion;
  if (finding.target !== undefined) return `${finding.id} ${finding.target}`;
  return `${finding.id} ${finding.check}${finding.rule ? ` (${finding.rule})` : ''}`;
}

module.exports = {
  CHECKS, LENSES, ONE_MESSAGE, RANK, QUALITY_FINDING_KEYS, QUALITY_KEYS, SAME_QUALITY, changedPaths, dispatchedLenses, findingLabel, isConfig, isDoc,
  lensesWaiting, lintCommands, mergeReviews, noteDispatched, parseQualityReview, qualityBody, qualityLens, qualityOwed, qualityPath,
  qualityReviewerId, qualityStands, readItemReview, readQuality,
  fullRange,
  lensesOwed,
  notedRanges,
  oneMessage,
  readNote,
  where,
};
