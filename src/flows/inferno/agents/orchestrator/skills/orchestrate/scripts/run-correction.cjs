'use strict';

/**
 * What a correction takes from a command and not from a brief: the rule files of every file it may touch, and its sweep.
 * For an intent planned under the new rules (run-rules.cjs).
 *
 * A sweep (run-sweep.cjs) stands in the item's spec as `sweep: <pattern>`, and for a correction in the signed record of
 * its dispatch, as `dispatch-log --sweep` gave it. The spec's always holds. Of the dispatches the newest that names one holds,
 * so a wrong one is replaced and a later correction without one drops nothing. Before a reader goes out, and before a
 * minor-only fix settles without one, no line of it may stand in HEAD that no hand-back named: `accept-dispatch --stays`
 * keeps the reason in the record by the file and the words of the line, and both readers get it to judge. A sentence on the
 * closed list below stands in the spec and in the test without a name.
 *
 * A finding that came back although a sweep held the round it read means that the words alone do not find the claim. The
 * next correction then adds a test that takes every sentence of the app that holds the stem, in each language, and is red
 * unless it stands on a closed list: one that searches for forbidden forms misses the next form as the sweep did, and one
 * that lists allowed parts misses a wrong sentence around them. Its proof is a planted sentence, which the contract lens
 * proposes as a mutant and without which no clean verdict is recorded. It ends where a golden file or another check holds
 * the text: a hand-back that names those for every text, under `test`, needs none. That is the one way round it, and a
 * builder sent out since that review answers it: a plan written anew asks for the test as the code does. Nothing on record
 * says whether a repeat is about the same words, so one that is not is answered there too.
 */

const path = require('path');

const lib = require('./run-lib.cjs');
const dispatch = require('./run-dispatch.cjs');
const { acceptDispatchCall, grantCall, itemReviewCall } = require('./run-call.cjs');
const { previousReview } = require('./run-review-delta.cjs');
const { isStruck } = require('./run-review-cause.cjs');
const { forkPoint } = require('./run-review-commits.cjs');
const { bad } = require('./run-review-file.cjs');
const { LENSES, lensPath } = require('./run-review-lenses.cjs');
const { isOpen, openRepeats } = require('./run-review-rounds.cjs');
const { itemFiles } = require('./run-review-span.cjs');
const { isNew } = require('./run-rules.cjs');
const { STEM, commandOf, hitsOf, patternProblem, sweepIn, timesIn } = require('./run-sweep.cjs');
const { isTestFile } = require('./run-test-files.cjs');

const { RunError } = lib;

const WHY = '<why it stays>';
const NO_TEST = '<the golden files or the checks that hold every such text, or what else came back>';
/** The section of a spec that holds its closed list. */
const LIST = '## Closed list';
const USAGE = `--stays is a JSON object of a line and why it stays: '{"<file>:<line>":"${WHY}"}'`;
/** The most hits a refusal prints, and the most files a line names. */
const [SHOWN, NAMED] = [20, 5];

const squash = (text) => String(text).replace(/\s+/g, ' ').trim();
const counted = (count, one) => `${count} ${one}${count === 1 ? '' : 's'}`;
const listed = (words, last = 'and') => (words.length > 1 ? `${words.slice(0, -1).join(', ')} ${last} ${words.at(-1)}` : words.join(''));
const filesIn = (hits) => {
  const files = [...new Set(hits.map(({ file }) => file))];
  return files.length > NAMED + 1 ? `${files.slice(0, NAMED).join(', ')} and ${files.length - NAMED} more files` : listed(files);
};
const quoted = (sweeps) => listed(sweeps.map((pattern) => `'${pattern}'`));
const holds = (tree, commit, later) => lib.git(tree, ['merge-base', '--is-ancestor', commit, later], { tolerate: true }) !== null;
const refuse = (text) => new RunError(text, 'BAD_SWEEP');

/** The dispatches that covered the item, the newest first, or the newest alone where one before it left the cache. */
function attemptsOf(tree, intentId, itemId) {
  const last = dispatch.lastRecord(tree, intentId, itemId);
  if (!last) return [];
  let members = [last];
  try {
    members = dispatch.lineage(tree, last);
  } catch (error) {
    if (!(error instanceof RunError)) throw error;
  }
  const seq = (record) => (record.beforeSnapshot || {}).seq || 0;
  return members.filter((record) => dispatch.itemsOf(record).includes(itemId)).sort((a, b) => seq(b) - seq(a));
}

/** The spec of the item as the commit `at` holds it, `{ rel, text, pattern }`, its pattern null where it names none. */
function specAt(tree, intentId, itemId, at) {
  const places = [[], ['archive']].map((under) => path.posix.join(lib.SPECS_DIR, ...under, 'intents', intentId, 'work-items', `${itemId}.md`));
  for (const rel of places) {
    const text = lib.git(tree, ['show', `${at}:${rel}`], { tolerate: true });
    if (text !== null) return { rel, text, pattern: sweepIn(text) };
  }
  return { rel: places[0], text: '', pattern: null };
}

/** The patterns that hold for the item at the commit `at`: its spec's, and `asked`, or that of the newest of `attempts` with one. */
function sweepsAt(tree, intentId, itemId, at, attempts, asked = null) {
  const newest = attempts.find((record) => record.sweep);
  return [...new Set([specAt(tree, intentId, itemId, at).pattern, asked || (newest && newest.sweep)].filter((pattern) => pattern !== null && pattern !== undefined))];
}

/** The commit the intent left its base at, where nobody had touched the item's words yet, or null in a tree without one. */
function forkOf(tree, { intent, config }) {
  try {
    return forkPoint(tree, config, intent);
  } catch (error) {
    if (error instanceof RunError) return null;
    throw error;
  }
}

/**
 * Refuse a pattern of `sweeps` that is none, or that no line matched: not at HEAD, not where a dispatch of the item or its last
 * review stood, and not at the fork of the intent, since a sibling may take a word out before this item begins.
 */
function refuseIdle(tree, context, sweeps, attempts, hits) {
  const { intent, item } = context;
  const spec = specAt(tree, intent.id, item.id, 'HEAD');
  for (const pattern of sweeps) {
    const problem = patternProblem(pattern);
    const place = pattern === spec.pattern ? `${spec.rel}: sweep: ` : '--sweep ';
    if (problem) throw refuse(`${place}${problem}`);
    const before = [...new Set([...attempts.map((record) => record.beforeSnapshot.head_sha), item.review_commit].filter(Boolean))]
      .filter((commit) => lib.git(tree, ['cat-file', '-e', `${commit}^{commit}`], { tolerate: true }) !== null);
    const held = (commit) => commit !== null && hitsOf(tree, pattern, commit).length > 0;
    if (hits(pattern).length > 0 || before.some(held) || held(forkOf(tree, context))) continue;
    throw refuse(`${place}${commandOf(pattern)} hits no line, and never did since the intent began, so it would pass whatever stands: ${STEM} the claim`);
  }
}

/** What the accept of a dispatch kept of `--stays`, nothing for one still out. */
const keptIn = (record) => (record.completion && record.completion.stays) || {};

const keyOf = ({ file, text }) => `${file}\0${squash(text)}`;

/** The sentences on the list of a spec, by their line: each entry of ## Closed list as `- "<sentence>": <why>`. */
function listIn(text) {
  const lines = text.split(/\r?\n/);
  const from = lines.indexOf(LIST) + 1;
  const to = lines.findIndex((line, index) => index >= from && line.startsWith('## '));
  const entries = from === 0 ? [] : lines.slice(from, to === -1 ? undefined : to).map((line, index) => [from + index + 1, /^\s*- "(.+)":\s*\S/.exec(line)]);
  return new Map(entries.filter(([, entry]) => entry).map(([line, [, sentence]]) => [line, sentence]));
}

/**
 * Those of `hits` that the closed list does not answer. It answers a sentence that stands both on the list of the item's own
 * spec and whole, in quotes, in a test file of the item, and in those two files alone: where the app says it, it is a hit,
 * and so is whatever else the line of either file says.
 */
function unlisted(tree, context, pattern, hits) {
  const { rel, text } = specAt(tree, context.intent.id, context.item.id, 'HEAD');
  const list = listIn(text);
  const quotes = (sentence) => ['"', "'", '`'].map((sign) => `${sign}${sentence}${sign}`);
  const inTest = ({ file }) => isTestFile(file) && !lib.inLedger(file) && lib.ownedBy(file, itemFiles(context));
  const tests = list.size > 0 ? hits.filter(inTest) : [];
  const held = new Set([...list.values()].filter((sentence) => tests.some((hit) => quotes(sentence).some((one) => hit.text.includes(one)))));
  return held.size === 0 ? hits : hits.filter((hit) => {
    const own = hit.file === rel ? [list.get(hit.line)].filter((sentence) => held.has(sentence)) : inTest(hit) ? [...held] : [];
    const rest = own.flatMap(quotes).reduce((left, one) => left.split(one).join(' '), hit.text);
    return rest === hit.text || (/[\p{L}\p{N}]/u.test(rest) && timesIn(tree, pattern, rest) > 0);
  });
}

/** The lines of `sweeps` in HEAD, each once: `open`, those no accepted hand-back named, and `stays`, the others with their reason. */
function linesLeft(tree, context, sweeps, attempts) {
  const held = new Map();
  const at = lib.git(tree, ['rev-parse', 'HEAD']);
  const hits = (pattern) => held.get(pattern) || held.set(pattern, hitsOf(tree, pattern, at)).get(pattern);
  refuseIdle(tree, context, sweeps, attempts, hits);
  const reasons = new Map();
  for (const line of [...attempts].reverse().flatMap((record) => keptIn(record).lines || [])) reasons.set(keyOf(line), line.why);
  const lines = new Map(sweeps.flatMap((pattern) => unlisted(tree, context, pattern, hits(pattern)).map((hit) => [`${hit.file}:${hit.line}`, { ...hit, pattern, why: reasons.get(keyOf(hit)) }])));
  const all = [...lines.values()];
  return { open: all.filter(({ why }) => why === undefined), stays: all.filter(({ why }) => why !== undefined) };
}

/** The findings of both lenses of the item, and the breaker's in the round it attacked, as the record wrote them. */
function findingsOf(tree, intentId, itemId) {
  const reviews = LENSES.map((lens) => [lens, previousReview(tree, lensPath(intentId, itemId, lens))]).filter(([, review]) => review);
  const [[, { commit }] = [null, {}]] = reviews;
  return reviews.filter(([lens, review]) => lens !== 'breaker' || review.commit === commit).flatMap(([, { findings }]) => (Array.isArray(findings) ? findings : []));
}

/** Whether a finding names a file of the plan, which no test of the app reads. */
const inPlan = (file) => lib.inLedger(path.posix.normalize(String(file)));

/**
 * Where a finding of the last review on the code came back after a correction, and no cause strikes it: `again`, the patterns that held the
 * round it read, none else, and `tests`, the test files such a finding names, as where the closed-list test itself let the claim through.
 * What came back says the history of its records (run-review-rounds.cjs) and not the mark alone, which a reading of the plan may also give to one nobody tried.
 */
function missed(tree, intentId, item, attempts) {
  const open = item.review === 'fix' && item.review_commit ? openRepeats(tree, intentId, item.id) : [];
  const back = open.length === 0 ? [] : findingsOf(tree, intentId, item.id)
    .filter((finding) => !inPlan(finding.file) && !isStruck(item, finding) && isOpen(open, finding)).map(({ file }) => path.posix.normalize(String(file)));
  if (back.length === 0) return { again: [], tests: [] };
  const before = attempts.filter((record) => holds(tree, record.beforeSnapshot.head_sha, item.review_commit));
  const again = sweepsAt(tree, intentId, item.id, item.review_commit, before).filter((pattern) => patternProblem(pattern) === null);
  return { again, tests: [...new Set(back.filter(isTestFile))] };
}

const specOf = (tree, intentId, id) => specAt(tree, intentId, id, 'HEAD').rel;

const askList = (tree, intentId, item, { again, tests }) => `the correction of ${item.id} ${tests.length > 0 ? `makes ${listed(tests)} a closed-list test, or adds one`
  : 'adds a closed-list test, in a test file of its own'}: a finding came back though the sweep for ${quoted(again)} held that round. The test takes every sentence that holds ` +
  'the stem, with a stem per language the app ships, out of every text that leaves the app and that no golden file and no other check holds: the catalogue of strings, the templates ' +
  `and the documents it makes. It is red unless that whole sentence stands on the list in ${specOf(tree, intentId, item.id)} under ${LIST}, as - "<sentence>": <why>: a list of allowed forms or of parts of a ` +
  `sentence is none, and no more is a search for forbidden forms. ${specOf(tree, intentId, item.id)} names the checks that hold the rest. Its proof is a planted sentence that holds ` +
  'the stem and stands on no list: the test goes red on it. Review refuses the item without that test, also where the plan alone was corrected, unless the hand-back of its next builder names the checks that hold every such text';

/** Whether a dispatch began since the last review of the item, so that its hand-back can answer that review. */
const answering = (tree, item, record) => !holds(tree, record.beforeSnapshot.head_sha, item.review_commit);

/** Why no such test came with the correction since the last review, as its hand-back says, or undefined. */
const noTest = (tree, item, attempts) => attempts.filter((record) => answering(tree, item, record))
  .map((record) => keptIn(record).test).find(Boolean);

/** Whether a commit since the last review of the item added a test file of its own that HEAD holds, or changed one of `tests`. */
function addsTest(tree, context, tests) {
  const since = (...flags) => lib.gitLines(tree, ['diff', '--name-only', '--no-renames', ...flags, context.item.review_commit, 'HEAD'], { tolerate: true });
  return since('--diff-filter=A').some((file) => isTestFile(file) && !lib.inLedger(file) && lib.ownedBy(file, itemFiles(context))) || since().some((file) => tests.includes(file));
}

/** What the item owes before a reader goes out: the lines its sweeps still hit, and the test, each null where nothing is owed. */
function left(tree, context) {
  const { intent, item } = context;
  if (!isNew(intent)) return null;
  const attempts = attemptsOf(tree, intent.id, item.id);
  const sweeps = sweepsAt(tree, intent.id, item.id, 'HEAD', attempts);
  const { open } = linesLeft(tree, context, sweeps, attempts);
  const miss = missed(tree, intent.id, item, attempts);
  const test = miss.again.length > 0 && !addsTest(tree, context, miss.tests) && !noTest(tree, item, attempts) ? miss : null;
  return open.length > 0 || test ? { sweeps, open, test, last: attempts[0] } : null;
}

/** How many lines the sweeps of an item still hit, for the line that refuses one reader over several, or null where none is owed. */
function sweepHeld(tree, context) {
  const owed = left(tree, context);
  if (!owed) return null;
  return owed.open.length > 0 ? `holds ${counted(owed.open.length, 'line')} its sweep hits and no hand-back names` : 'owes a closed-list test';
}

/** The refusal of a review whose item holds a line of its sweep nobody named, or lacks its closed-list test, or null. */
function sweepOwed(tree, context) {
  const owed = left(tree, context);
  if (!owed) return null;
  // Required here, not at the top: the ladder's line asks this file for the test.
  const { dispatchLine } = require('./run-review-ladder.cjs');
  const { intent, item, config } = context;
  const { sweeps, open, test, last } = owed;
  const [plan, code] = [open.filter(({ file }) => lib.inLedger(file)), open.filter(({ file }) => !lib.inLedger(file))];
  // A dispatch from before that review answers a hit, which its words name, and never the test.
  const answers = Boolean(test && last && answering(tree, item, last));
  const named = { ...(open.length > 0 ? { '<file>:<line>': WHY } : {}), ...(answers ? { test: NO_TEST } : {}) };
  const reported = last && last.phase === 'accepted' ? JSON.stringify(last.completion.reported) : undefined;
  return {
    exit: 3, whole: true,
    payload: { ok: false, item: item.id, owed: 'sweep', sweeps, hits: open.map(({ file, line, text }) => ({ file, line, text })), test: Boolean(test) },
    out: [
      ...(open.length > 0 ? [`sweep owed for ${item.id}: ${listed(sweeps.map(commandOf))} still ${sweeps.length > 1 ? 'hit' : 'hits'} ${counted(open.length, 'line')} at ` +
        `${lib.git(tree, ['rev-parse', '--short', 'HEAD'])} that no hand-back names, so no reader goes out`] : []),
      ...open.slice(0, SHOWN).map(({ file, line, text }) => `  ${file}:${line}: ${squash(text).slice(0, 160)}`),
      ...(open.length > SHOWN ? [`  and ${open.length - SHOWN} more`] : []),
      ...(test ? [`sweep owed for ${item.id}: its correction adds no test file${test.tests.length > 0 ? ` and leaves ${listed(test.tests, 'or')} as it was` : ''}, and ${askList(tree, intent.id, item, test)}`] : []),
      ...(code.length > 0 || test ? [`its warm builder corrects what stands in the code: ${dispatchLine(tree, intent.id, item, config)}`] : []),
      ...(plan.length > 0 ? [`no builder edits the plan, so commit ${filesIn(plan)} yourself, in a commit that changes no code`] : []),
      ...(test && !answers ? [`no dispatch of ${item.id} began since that review, so no hand-back answers it yet: the builder of the call above brings the test or names the checks, and its dispatch-log prints the accept that takes them`] : []),
      ...(last && Object.keys(named).length > 0 ? [`what stays is named in the notes of the hand-back with its reason, and the accept keeps it for the readers: ${acceptDispatchCall(tree, last.dispatchId, reported, JSON.stringify(named))}`] : []),
      `then ${itemReviewCall(tree, item.id)}`,
    ],
  };
}

/**
 * The lines both readers get of what a hand-back left standing, and of a closed-list test it gives a reason against. One of
 * several readers of a lens (run-review-parts.cjs) gets those `mine` takes, by their file, or by null for the test.
 */
function staysLines(tree, context, mine = () => true) {
  const { intent, item } = context;
  if (!isNew(intent)) return [];
  const attempts = attemptsOf(tree, intent.id, item.id);
  const { stays } = linesLeft(tree, context, sweepsAt(tree, intent.id, item.id, 'HEAD', attempts), attempts);
  const why = missed(tree, intent.id, item, attempts).again.length > 0 ? noTest(tree, item, attempts) : undefined;
  return [
    ...stays.filter(({ file }) => mine(file)).map((hit) => `  stays ${hit.file}:${hit.line}: this hit of the sweep for '${hit.pattern}' was left standing, since ${hit.why}. Judge that reason`),
    ...(why && mine(null) ? [`  stays test: no closed-list test came with this correction, since ${why}. Judge that reason`] : []),
  ];
}

/** The patterns whose closed-list test came with this correction, for the round that reads it, none where a reason stands in its place. */
function listedNow(tree, context) {
  const { intent, item } = context;
  if (!isNew(intent)) return [];
  const attempts = attemptsOf(tree, intent.id, item.id);
  const { again, tests } = missed(tree, intent.id, item, attempts);
  return again.length > 0 && !noTest(tree, item, attempts) && addsTest(tree, context, tests) ? again : [];
}

const PLANT = 'one new sentence that holds the stem and stands on no list, put into a catalogue, a template or a document of that language, on any line of it, with the new test as its test';

/** The line of the contract lens on a closed-list test: what it has to do, and the mutant that proves it. */
function listLines(tree, context) {
  const again = listedNow(tree, context);
  const spec = specOf(tree, context.intent.id, context.item.id);
  return again.length === 0 ? [] : [`  closed list: the new test has to take every sentence that holds the stem ${quoted(again)}, in each language the app ships, and be red unless it ` +
    `stands on the list in ${spec} with its reason, as a whole sentence and never as a part of one. A list of allowed forms or of parts of a sentence, and a search for forbidden forms, is a ` +
    `finding. So is a text it leaves out that no check named in ${spec} holds. Propose a mutant per language, under the criterion of the finding that came back: ${PLANT}. The record takes these beside the one per criterion, and no clean verdict without one`];
}

/** Whether an entry of the contract lens plants such a sentence, for the round that reads a closed-list test; no entry does in any other. */
function planting(tree, context) {
  const again = listedNow(tree, context);
  return ({ file, find, replace }) => again.length > 0 && find !== undefined && !isTestFile(file) &&
    again.some((pattern) => timesIn(tree, pattern, replace) > timesIn(tree, pattern, find));
}

/** Refuse a clean verdict over a closed-list test that no entry of `mutants` proves. */
function refuseUnplanted(tree, context, mutants) {
  if (listedNow(tree, context).length === 0 || mutants.some(planting(tree, context))) return;
  throw bad(context.rel, `verdict clean, and no mutant proves the closed-list test of this correction: propose one per language, ${PLANT}`);
}

/** Whether the next correction of `item` owes a closed-list test, without which no reader goes out. */
const asksList = (tree, intentId, item) => missed(tree, intentId, item, attemptsOf(tree, intentId, item.id)).again.length > 0;

/** What the ladder says of the next correction of `item`, behind its next actor: the closed-list test it adds, or where its sweep goes. */
function correctionLines(tree, intentId, item) {
  if (!isNew(item)) return [];
  const attempts = attemptsOf(tree, intentId, item.id);
  const miss = missed(tree, intentId, item, attempts);
  if (miss.again.length > 0) return [askList(tree, intentId, item, miss)];
  if (sweepsAt(tree, intentId, item.id, 'HEAD', attempts).length > 0) return [];
  return ['when this correction changes a name, a phrase or a claim that may stand in more places, add --sweep <the stem of its word> to that dispatch-log: ' +
    'it reads every tracked file, so no brief lists them'];
}

/** The lines under a dispatch of `id` that sweeps: what its builder gets, then what the session does itself. `mine` is what the builder owns. */
function toldLines(tree, id, mine, { sweeps, open, asks }) {
  const [plan, code] = [open.filter(({ file }) => lib.inLedger(file)), open.filter(({ file }) => !lib.inLedger(file))];
  const loose = code.filter(({ file }) => !lib.ownedBy(file, mine));
  const brief = [
    ...(sweeps.length === 0 ? [] : [`sweep ${listed(sweeps.map(commandOf))} ${sweeps.length > 1 ? 'hit' : 'hits'} ` +
      (code.length > 0 ? `${counted(code.length, 'line')} in ${filesIn(code)}. The builder runs it, corrects each line it owns, and names each one that stays ` +
        'in the notes of its hand-back, as stays <file>:<line>: <why>. No reader goes out while one stands that nobody named'
        : 'no line of the code that nobody named, and none may come back: the builder runs it before its hand-back')]),
    ...asks,
  ];
  if (brief.length === 0) return [];
  return [
    'paste this into the dispatch:', ...brief,
    ...(loose.length > 0 ? [`${filesIn(loose)} ${new Set(loose.map(({ file }) => file)).size > 1 ? 'are' : 'is'} not its own: grant each that has to change, ${grantCall(tree, id, '<file>')}`] : []),
    ...(plan.length > 0 ? [`the plan holds ${plan.length} more, which no builder edits: ${plan.slice(0, SHOWN).map(({ file, line }) => `${file}:${line}`).join(', ')}. ` +
      'Commit that yourself, in a commit that changes no code'] : []),
    `its accept takes what stays: ${acceptDispatchCall(tree, id, undefined, JSON.stringify({ ...(sweeps.length > 0 ? { '<file>:<line>': WHY } : {}), ...(asks.length > 0 ? { test: NO_TEST } : {}) }))}`,
  ];
}

/**
 * What the dispatch-log of `items` takes from here, read before its record is written: the `paths` its rule files are asked
 * by, what its record `keeps`, and the `lines` it prints for that record. A first builder gets the rule files of its
 * own `editable`. A correction, one of an item with a review on record or an accepted dispatch, gets those of every file it
 * may touch: what the dispatches before it were granted, what the findings on record name, and what its sweep hits.
 */
function correctionOf(tree, intentId, items, { plan, editable, options }) {
  const ledger = lib.findIntent(lib.readLedger(tree), intentId);
  if (!isNew(ledger) || options.no_builder) return { paths: editable, keeps: {}, lines: () => [] };
  const asked = options.sweep === undefined ? null : options.sweep;
  if (asked !== null && patternProblem(asked)) throw refuse(`--sweep ${patternProblem(asked)}`);
  const read = items.map((id) => {
    const item = ledger.items.find((one) => one.id === id);
    const attempts = attemptsOf(tree, intentId, id);
    const sweeps = sweepsAt(tree, intentId, id, 'HEAD', attempts, asked);
    const miss = missed(tree, intentId, item, attempts);
    const context = { intent: ledger, item, config: lib.readConfig(tree, options.config), editable: plan.ownership.editable };
    return { item, sweeps, ...linesLeft(tree, context, sweeps, attempts), asks: miss.again.length > 0 ? [askList(tree, intentId, item, miss)] : [] };
  });
  const first = !read.some(({ item }) => item.review) && ![...plan.previous.values()].some((record) => record.phase === 'accepted');
  const open = [...new Map(read.flatMap((one) => one.open).map((hit) => [`${hit.file}:${hit.line}`, hit])).values()];
  const touched = [...plan.ownership.editable, ...items.flatMap((id) => findingsOf(tree, intentId, id).map(({ file }) => path.posix.normalize(String(file)))), ...open.map(({ file }) => file)];
  return {
    paths: first ? editable : [...new Set([...editable, ...touched.filter((file) => !lib.inLedger(file))])],
    keeps: asked === null ? {} : { sweep: asked },
    lines: (record) => toldLines(tree, record.dispatchId, record.assignment.ownership.editable,
      { sweeps: [...new Set(read.flatMap((one) => one.sweeps))], open, asks: read.flatMap((one) => one.asks) }),
  };
}

/**
 * What `--stays` of an accept says, as its record keeps it: `lines`, each a file, the words of its line and why it stays, and
 * `test`, why no closed-list test came. A line is read as the builder left it, else as HEAD has it. Undefined without the flag and for an old intent.
 */
function staysOf(tree, record, text) {
  const { intent, items } = (record || {}).assignment || {};
  if (text === undefined || !intent || !isNew(lib.findIntent(lib.readLedger(tree), intent))) return undefined;
  let named;
  try {
    named = JSON.parse(text);
  } catch (error) {
    throw new RunError(USAGE, 'BAD_ARGS', 1);
  }
  if (named === null || typeof named !== 'object' || Array.isArray(named) || Object.keys(named).length === 0) throw new RunError(USAGE, 'BAD_ARGS', 1);
  const empty = Object.keys(named).find((key) => typeof named[key] !== 'string' || squash(named[key]) === '');
  if (empty !== undefined) throw new RunError(`--stays: ${empty} has no reason. ${USAGE}`, 'BAD_ARGS', 1);
  const { test, ...lines } = named;
  const sweeps = [...new Set(items.flatMap((id) => sweepsAt(tree, intent, id, 'HEAD', attemptsOf(tree, intent, id))))].filter((pattern) => patternProblem(pattern) === null);
  const hits = new Map(['HEAD', null].flatMap((at) => (Object.keys(lines).length > 0 ? sweeps.flatMap((pattern) => hitsOf(tree, pattern, at)) : []))
    .map((hit) => [`${hit.file}:${hit.line}`, hit]));
  return {
    lines: Object.entries(lines).map(([key, why]) => {
      const hit = hits.get(key);
      if (!hit) throw new RunError(`--stays: no sweep of ${items.join(', ')} hits ${key}. ${USAGE}`, 'BAD_ARGS', 1);
      return { file: hit.file, text: squash(hit.text), why: squash(why) };
    }),
    ...(test === undefined ? {} : { test: squash(test) }),
  };
}

/** The findings of plan lint on the `sweep:` of an item whose work item reads `text`. */
function sweepFindings(intent, item, text) {
  const pattern = isNew(intent) ? sweepIn(text) : null;
  const problem = pattern === null ? null : patternProblem(pattern);
  return problem ? [`${item.id}: sweep: ${problem}`] : [];
}

module.exports = { asksList, attemptsOf, correctionLines, correctionOf, listLines, planting, refuseUnplanted, staysLines, staysOf, sweepFindings, sweepHeld, sweepOwed };
