'use strict';

/**
 * What a correction takes from a command and not from a brief: the rule files of every file it may touch, and its sweep.
 * For an intent planned under the new rules (run-rules.cjs).
 *
 * A sweep (run-sweep.cjs) stands in the item's spec as `sweep: <pattern>`, and for a correction in the signed record of
 * its dispatch, as `dispatch-log --sweep` gave it. The spec's always holds. Of the dispatches the newest that names one holds,
 * so a wrong one is replaced and a later correction without one drops nothing. Before a reader goes out, and before a
 * minor-only fix settles without one, no file may hold a line of it in HEAD that no hand-back named: `accept-dispatch --stays`
 * keeps a file with how many of its lines stay and one reason, and both readers get the three to judge. A count that no longer
 * holds names nothing. A sentence on the closed list below stands in the spec and in the test without a name.
 *
 * Past END lines a sweep has ended, and run-sweep-item.cjs says where they are counted. The item then names no file and owes a
 * closed-list test. The same test is owed, beside the files, where a finding came back although a sweep held the round it
 * read, since the words alone do not find the claim then. It takes every sentence of the app that holds the stem, in each
 * language, and is red unless it stands on a closed list: one that searches for forbidden forms misses the next form as the
 * sweep did, and one that lists allowed parts misses a wrong sentence around them. Its proof is a planted sentence, which the
 * contract lens proposes as a mutant and without which no clean verdict is recorded. It ends where a golden file or another
 * check holds the text: a hand-back that names those for every text, under `test`, needs none. That is the one way round it.
 * After a finding that came back a builder sent out since that review answers it: a plan written anew asks for the test as the
 * code does. Nothing on record says whether a repeat is about the same words, so one that is not is answered there too.
 */

const path = require('path');

const lib = require('./run-lib.cjs');
const { acceptDispatchCall, grantCall, itemReviewCall } = require('./run-call.cjs');
const { previousReview } = require('./run-review-delta.cjs');
const { isStruck } = require('./run-review-cause.cjs');
const { bad } = require('./run-review-file.cjs');
const { LENSES, lensPath } = require('./run-review-lenses.cjs');
const { isOpen, openRepeats } = require('./run-review-rounds.cjs');
const { itemFiles } = require('./run-review-span.cjs');
const { isNew, refuseFlags } = require('./run-rules.cjs');
const { commandOf, patternProblem, sentenceProblem, sweepIn, timesIn } = require('./run-sweep.cjs');
const { END, LIST, attemptsOf, hasList, keptIn, linesLeft, namedOf, reader, refuse, sawEnd, specAt, squash, standing, sweepsAt } = require('./run-sweep-item.cjs');
const { isTestFile } = require('./run-test-files.cjs');

const { RunError } = lib;

const WHY = '<why they stay>';
/** What a hand-back says in the place of a closed-list test: for a sweep past its end, and for a claim that came back. */
const CHECKS = '<the golden files or the checks that hold every such text>';
const NO_TEST = CHECKS.replace('>', ', or what else came back>');
const NAMED_FILE = `"<file>":{"lines":<count>,"why":"${WHY}"}`;
const USAGE = `--stays is a JSON object of a file, how many of its lines stay and one reason for them: '{${NAMED_FILE}}'`;
/** The most hits a refusal prints, and the most files a line names. */
const [SHOWN, NAMED] = [20, 5];
/** How a builder writes a file that keeps lines. */
const NOTED = 'as stays <file>: <how many lines>, <why>';
/** What an accept is printed with: a file that keeps lines, `test`, the word on a closed-list test, or both. */
const staysJson = (file, test) => `{${[...(file ? [NAMED_FILE] : []), ...(test ? [`"test":"${test}"`] : [])].join(',')}}`;

const counted = (count, one) => `${count} ${one}${count === 1 ? '' : 's'}`;
const listed = (words, last = 'and') => (words.length > 1 ? `${words.slice(0, -1).join(', ')} ${last} ${words.at(-1)}` : words.join(''));
const filesIn = (hits) => {
  const files = [...new Set(hits.map(({ file }) => file))];
  return files.length > NAMED + 1 ? `${files.slice(0, NAMED).join(', ')} and ${files.length - NAMED} more files` : listed(files);
};
const quoted = (sweeps) => listed(sweeps.map((pattern) => `'${pattern}'`));
const holds = (tree, commit, later) => lib.git(tree, ['merge-base', '--is-ancestor', commit, later], { tolerate: true }) !== null;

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

/** What the closed-list test has to be, for the builder who adds it. */
const testIs = (spec) => 'The test takes every sentence that holds ' +
  'the stem, with a stem per language the app ships, out of every text that leaves the app and that no golden file and no other check holds: the catalogue of strings, the templates ' +
  `and the documents it makes. It is red unless that whole sentence stands on the list in ${spec} under ${LIST}, as - "<sentence>": <why>: a list of allowed forms or of parts of a ` +
  `sentence is none, and no more is a search for forbidden forms. ${spec} names the checks that hold the rest. Its proof is a planted sentence that holds ` +
  'the stem and stands on no list: the test goes red on it, seen by a run and never by reading';

const askList = (tree, intentId, item, { again, tests }) => `the correction of ${item.id} ${tests.length > 0 ? `makes ${listed(tests)} a closed-list test, or adds one`
  : 'adds a closed-list test, in a test file of its own'}: a finding came back though the sweep for ${quoted(again)} held that round. ${testIs(specOf(tree, intentId, item.id))}. ` +
  'Review refuses the item without that test, also where the plan alone was corrected, unless the hand-back of its next builder names the checks that hold every such text';

/** The same test, for a sweep past its end. */
const askEnd = (tree, intentId, item, { rest, lines }) => `the correction of ${item.id} names no file and owes a closed-list test, in a test file of its own that holds the stem: ${listed(rest.map(commandOf))} ` +
  `${rest.length > 1 ? 'hit' : 'hits'} ${lines.size} lines, past the ${END} where a sweep ends. ${testIs(specOf(tree, intentId, item.id))}. No builder edits that spec: its hand-back gives the sentences with their reasons, ` +
  `and the orchestrator commits the list. Review refuses the item without both while more than ${END} lines stand, unless a hand-back names the checks that hold every such text. ` +
  `A correction that leaves ${END} or fewer and brings no test names each file that keeps one in the notes of its hand-back, ${NOTED}`;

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

/** What the item owes before a reader goes out: the files its sweeps still hit, a test for a sweep past its end, and one for a claim that came back, or null. */
function left(tree, context) {
  const { intent, item } = context;
  if (!isNew(intent)) return null;
  const attempts = attemptsOf(tree, intent.id, item.id);
  const swept = linesLeft(tree, context, attempts);
  const miss = missed(tree, intent.id, item, attempts);
  const test = miss.again.length > 0 && !addsTest(tree, context, miss.tests) && !noTest(tree, item, attempts) ? miss : null;
  return swept.open.length > 0 || swept.over || test ? { ...swept, test, last: attempts[0] } : null;
}

const linesIn = (files) => files.reduce((sum, { hits }) => sum + hits.length, 0);

/** How many lines the sweeps of an item still hit, for the line that refuses one reader over several, or null where none is owed. */
function sweepHeld(tree, context) {
  const owed = left(tree, context);
  if (!owed) return null;
  return owed.open.length > 0 ? `holds ${counted(linesIn(owed.open), 'line')} its sweep hits and no hand-back names` : 'owes a closed-list test';
}

/** The files a refusal names, each with its count and the one a hand-back gave, and the words of its first lines. */
function openLines(open) {
  let room = SHOWN;
  const lines = open.flatMap(({ file, hits, named }) => {
    const shown = hits.slice(0, room);
    room -= shown.length;
    return [`  ${file}: ${counted(hits.length, 'line')}${named ? `, and its hand-back names ${named.lines}` : ''}`, ...shown.map(({ line, text }) => `    ${line}: ${squash(text).slice(0, 160)}`)];
  });
  const more = linesIn(open) - (SHOWN - room);
  return more > 0 ? [...lines, `  and ${counted(more, 'line')} more`] : lines;
}

/** The refusal of a review whose item holds a line of its sweep nobody named, or lacks its closed-list test, or null. */
function sweepOwed(tree, context) {
  const owed = left(tree, context);
  if (!owed) return null;
  // Required here, not at the top: the ladder's line asks this file for the test.
  const { dispatchLine } = require('./run-review-ladder.cjs');
  const { intent, item, config } = context;
  const { sweeps, rest, open, over, untested, test, last } = owed;
  const [plan, code] = [open.filter(({ file }) => lib.inLedger(file)), open.filter(({ file }) => !lib.inLedger(file))];
  const at = lib.git(tree, ['rev-parse', '--short', 'HEAD']);
  // A claim that came back asks for the same test, so a sweep past its end says nothing beside it.
  const ended = over && !test;
  const spec = specAt(tree, intent.id, item.id, 'HEAD');
  // A dispatch from before that review answers a hit, which its words name, and never the test it asked for.
  const answers = Boolean(last && (ended || (test && answering(tree, item, last))));
  const reported = last && last.phase === 'accepted' ? JSON.stringify(last.completion.reported) : undefined;
  return {
    exit: 3, whole: true,
    payload: { ok: false, item: item.id, owed: 'sweep', sweeps, files: Object.fromEntries(open.map(({ file, hits }) => [file, hits.length])),
      hits: open.flatMap(({ hits }) => hits).map(({ file, line, text }) => ({ file, line, text })), test: Boolean(test || over) },
    out: [
      ...(open.length > 0 ? [`sweep owed for ${item.id}: ${listed(rest.map(commandOf))} still ${rest.length > 1 ? 'hit' : 'hits'} ${counted(linesIn(open), 'line')} at ` +
        `${at} in ${counted(open.length, 'file')} that no hand-back names, so no reader goes out`] : []),
      ...openLines(open),
      ...(test ? [`sweep owed for ${item.id}: its correction adds no test file${test.tests.length > 0 ? ` and leaves ${listed(test.tests, 'or')} as it was` : ''}, and ${askList(tree, intent.id, item, test)}`] : []),
      ...(ended ? [`sweep owed for ${item.id}: ${askEnd(tree, intent.id, item, owed)}`,
        `at ${at} ${listed([...(hasList(spec) ? [] : [`${spec.rel} has no ${LIST}`]), ...(untested.length > 0 ? [`no test file of ${item.id} holds ${quoted(untested)}`] : [])])}`] : []),
      ...(code.length > 0 || test || (ended && untested.length > 0) ? [`its warm builder corrects what stands in the code: ${dispatchLine(tree, intent.id, item, config)}`] : []),
      ...(plan.length > 0 ? [`no builder edits the plan, so commit ${filesIn(plan)} yourself, in a commit that changes no code`] : []),
      ...(test && !answers ? [`no dispatch of ${item.id} began since that review, so no hand-back answers it yet: the builder of the call above brings the test or names the checks, and its dispatch-log prints the accept that takes them`] : []),
      ...(last && (open.length > 0 || answers) ? [`what stays is named in the notes of the hand-back with its reason, and the accept keeps it for the readers: ${acceptDispatchCall(tree, last.dispatchId, reported, staysJson(open.length > 0, answers && (ended ? CHECKS : NO_TEST)))}`] : []),
      `then ${itemReviewCall(tree, item.id)}`,
    ],
  };
}

/**
 * The lines both readers get of what a hand-back left standing, of what stands in the plan of another open intent, and of a closed-list
 * test it gives a reason against. One of several readers of a lens (run-review-parts.cjs) gets those `mine` takes, by their file, or by null for the rest.
 */
function staysLines(tree, context, mine = () => true) {
  const { intent, item } = context;
  if (!isNew(intent)) return [];
  const attempts = attemptsOf(tree, intent.id, item.id);
  const { stays, tested, reasons, rest, beside } = linesLeft(tree, context, attempts);
  const why = missed(tree, intent.id, item, attempts).again.length > 0 ? noTest(tree, item, attempts) : undefined;
  const ends = [...new Set(reasons.values())].filter((one) => one !== why).map((one) => [one, [...reasons.keys()].filter((pattern) => reasons.get(pattern) === one)]);
  const said = ({ file, hits, named }) => {
    const by = [...new Set(hits.map(({ pattern }) => commandOf(pattern)))];
    return `  stays ${file}: ${counted(hits.length, 'line')} ${hits.length > 1 ? 'were' : 'was'} left standing of what ${listed(by)} ${by.length > 1 ? 'hit' : 'hits'} there, since ${named.why}. ` +
      `Judge that reason${hits.length > 1 ? ' for each' : ''}`;
  };
  return [
    ...stays.filter(({ file }) => mine(file)).map(said),
    ...(mine(null) ? [
      ...(beside.length > 0 ? [`  elsewhere ${filesIn(beside)}: ${counted(beside.length, 'line')} of what ${listed(rest.map(commandOf))} ${rest.length > 1 ? 'hit' : 'hits'} ${beside.length > 1 ? 'stand' : 'stands'} ` +
        'in the plan of another open intent, whose own session changes it. That is no finding of this item'] : []),
      ...(why ? [`  stays test: no closed-list test came with this correction, since ${why}. Judge that reason`] : []),
      ...ends.map(([one, patterns]) => `  stays test: ${patterns.every((pattern) => tested.includes(pattern)) ? `what the closed-list test for ${quoted(patterns)} leaves out is held elsewhere`
        : `the sweep for ${quoted(patterns)} ended past ${END} lines and no closed-list test came`}, since ${one}. Judge that reason`),
    ] : []),
  ];
}

/** Whether an entry of the contract lens plants a sentence with one of `patterns` in a text of the app. */
const plants = (tree, patterns) => ({ file, find, replace }) => patterns.length > 0 && find !== undefined && !isTestFile(file) &&
  patterns.some((pattern) => timesIn(tree, pattern, replace) > timesIn(tree, pattern, find));

/**
 * The patterns whose closed-list test the contract lens has to prove in this round: where a claim came back, those whose test came with
 * this correction, none where a reason stands in its place, and where a sweep ended, those with a test that no planted sentence on record proved.
 */
function listedNow(tree, context) {
  const { intent, item } = context;
  if (!isNew(intent)) return [];
  const attempts = attemptsOf(tree, intent.id, item.id);
  const { again, tests } = missed(tree, intent.id, item, attempts);
  if (again.length > 0) return !noTest(tree, item, attempts) && addsTest(tree, context, tests) ? again : [];
  const { tested } = standing(tree, intent.id, item.id, reader(tree, 'HEAD', intent.id));
  const { mutants } = (tested.length > 0 && previousReview(tree, lensPath(intent.id, item.id, 'contract'))) || {};
  return tested.filter((pattern) => !(Array.isArray(mutants) ? mutants : []).some(plants(tree, [pattern])));
}

const PLANT = 'one new sentence that holds the stem and stands on no list, put into a catalogue, a template or a document of that language, on any line of it, with the new test as its test';

/** The line of the contract lens on a closed-list test: what it has to do, and the mutant that proves it. */
function listLines(tree, context) {
  const again = listedNow(tree, context);
  const spec = specOf(tree, context.intent.id, context.item.id);
  return again.length === 0 ? [] : [`  closed list: the new test has to take every sentence that holds the stem ${quoted(again)}, in each language the app ships, and be red unless it ` +
    `stands on the list in ${spec} with its reason, as a whole sentence and never as a part of one. A list of allowed forms or of parts of a sentence, and a search for forbidden forms, is a ` +
    `finding. So is a text it leaves out that no check named in ${spec} holds. Propose a mutant per language, under the criterion the claim belongs to: ${PLANT}. The record takes these beside the one per criterion, and no clean verdict without one`];
}

/** Whether an entry of the contract lens plants such a sentence, for the round that reads a closed-list test; no entry does in any other. */
const planting = (tree, context) => plants(tree, listedNow(tree, context));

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
function toldLines(tree, id, mine, { rest, open, asks, word }) {
  const [plan, code] = [open.filter(({ file }) => lib.inLedger(file)), open.filter(({ file }) => !lib.inLedger(file))];
  const loose = code.filter(({ file }) => !lib.ownedBy(file, mine));
  const brief = [
    ...(rest.length === 0 ? [] : [`sweep ${listed(rest.map(commandOf))} ${rest.length > 1 ? 'hit' : 'hits'} ` +
      (code.length > 0 ? `${counted(linesIn(code), 'line')} in ${filesIn(code)}. The builder runs it, corrects each line it owns, and names each file that keeps one ` +
        `in the notes of its hand-back, ${NOTED}. No reader goes out while a file holds one that nobody named with the count it has then`
        : 'no line of the code that nobody named, and none may come back: the builder runs it before its hand-back')]),
    ...asks,
  ];
  if (brief.length === 0) return [];
  return [
    'paste this into the dispatch:', ...brief,
    ...(loose.length > 0 ? [`${filesIn(loose)} ${loose.length > 1 ? 'are' : 'is'} not its own: grant each that has to change, ${grantCall(tree, id, '<file>')}`] : []),
    ...(plan.length > 0 ? [`the plan holds ${linesIn(plan)} more, which no builder edits: ${plan.flatMap(({ hits }) => hits).slice(0, SHOWN).map(({ file, line }) => `${file}:${line}`).join(', ')}. ` +
      'Commit that yourself, in a commit that changes no code'] : []),
    `its accept takes what stays: ${acceptDispatchCall(tree, id, undefined, staysJson(rest.length > 0, asks.length > 0 && word))}`,
  ];
}

const patternsOf = (read) => [...new Set(read.flatMap(({ rest }) => rest))];

/**
 * What the dispatch-log of `items` takes from here, read before its record is written: the `paths` its rule files are asked
 * by, what its record `keeps`, its sweep and the patterns whose sweep has ended, and the `lines` it prints for that record. A first
 * builder gets the rule files of its own `editable`. A correction, one of an item with a review on record or an accepted
 * dispatch, gets those of every file it may touch: what the dispatches before it were granted, what the findings on record
 * name, and what its sweep hits. An old intent has no use for a sweep, so the flag is refused there.
 */
function correctionOf(tree, intentId, items, { plan, editable, options }) {
  const ledger = lib.findIntent(lib.readLedger(tree), intentId);
  if (options.sweep !== undefined) refuseFlags(ledger, `dispatch-log ${intentId} for ${items.join(', ')}`, ['--sweep']);
  if (!isNew(ledger) || options.no_builder) return { paths: editable, keeps: {}, lines: () => [] };
  const asked = options.sweep === undefined ? null : options.sweep;
  if (asked !== null && patternProblem(asked)) throw refuse(`--sweep ${patternProblem(asked)}`);
  const read = items.map((id) => {
    const item = ledger.items.find((one) => one.id === id);
    const attempts = attemptsOf(tree, intentId, id);
    const miss = missed(tree, intentId, item, attempts);
    const swept = linesLeft(tree, { intent: ledger, item, config: lib.readConfig(tree, options.config) }, attempts, asked);
    const back = miss.again.length > 0;
    return { ...swept, item, back, asks: back ? [askList(tree, intentId, item, miss)] : swept.over ? [askEnd(tree, intentId, item, swept)] : [] };
  });
  const first = !read.some(({ item }) => item.review) && ![...plan.previous.values()].some((record) => record.phase === 'accepted');
  const ended = read.filter(({ over }) => over);
  const open = [...new Map(read.flatMap((one) => one.open).map((one) => [one.file, one])).values()];
  const touched = [...plan.ownership.editable, ...items.flatMap((id) => findingsOf(tree, intentId, id).map(({ file }) => path.posix.normalize(String(file)))), ...open.map(({ file }) => file)];
  return {
    paths: first ? editable : [...new Set([...editable, ...touched.filter((file) => !lib.inLedger(file))])],
    keeps: { ...(asked === null ? {} : { sweep: asked }), ...(ended.length > 0 ? { ended: patternsOf(ended) } : {}) },
    lines: (record) => toldLines(tree, record.dispatchId, record.assignment.ownership.editable,
      { rest: patternsOf(read.filter(({ over }) => !over)), open, asks: read.flatMap((one) => one.asks), word: read.some(({ back }) => back) ? NO_TEST : CHECKS }),
  };
}

/**
 * What `--stays` of an accept says, as its record keeps it: `files`, each with how many `lines` of its sweeps stay and `why`, and
 * `test`, the word on a closed-list test, with the patterns whose sweep had `ended` when it was given. A count has to be the one
 * the file has now. Undefined without the flag, which accept-dispatch refuses for an old intent before this reads it (`refuseFlags` in run-rules.cjs).
 */
function staysOf(tree, record, text) {
  const { intent, items } = (record || {}).assignment || {};
  if (text === undefined || !intent) return undefined;
  const refused = (problem) => new RunError(problem ? `--stays: ${problem}. ${USAGE}` : USAGE, 'BAD_ARGS', 1);
  const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
  const says = (why) => typeof why === 'string' && !/^(?:<[^<>]*>)?$/.test(squash(why));
  let named;
  try {
    named = JSON.parse(text);
  } catch (error) {
    throw refused();
  }
  if (!isObject(named) || Object.keys(named).length === 0) throw refused();
  // A file of that name is written ./test.
  const { test, ...files } = named;
  if (test !== undefined && !says(test)) throw refused('test has no reason');
  // A review reads HEAD, and an accepted dispatch is named again for what one refused. What a builder left just now is in no commit yet.
  const reads = (record.phase === 'accepted' ? ['HEAD', null] : [null]).map((at) => reader(tree, at, intent));
  const stood = reads.flatMap((read) => items.map((id) => standing(tree, intent, id, read)));
  const places = reads.map((read) => [...namedOf(tree, intent, items, read).values()]);
  const entries = Object.entries(files).map(([key, entry]) => {
    const file = path.posix.normalize(key);
    const has = places.map((hits) => hits.filter((hit) => hit.file === file).length);
    if (!has.some(Boolean)) {
      throw refused(stood.some(({ over }) => over) ? `the sweep of ${items.join(', ')} ended past ${END} lines, so no file is named, ${key} neither: test says what holds them`
        : reads.some((read) => stood.some(({ rest }) => rest.flatMap(read.beside).some((hit) => hit.file === file))) ? `${key} is the plan of another open intent, whose own session changes it: leave it out`
          : `no sweep of ${items.join(', ')} hits ${key}`);
    }
    const { lines, why } = isObject(entry) ? entry : {};
    if (!has.includes(lines) || lines === 0) throw refused(`${key} holds ${counted(has.find(Boolean), 'line')} of the sweep${Number.isInteger(lines) ? `, not ${lines}` : ', and its entry gives no count'}`);
    if (!says(why)) throw refused(`${key} has no reason`);
    return [file, { lines, why: squash(why) }];
  });
  const ended = new Set(stood.flatMap(({ sweeps, past, tested }) => sweeps.filter((pattern) => past.includes(pattern) || tested.includes(pattern) || sawEnd(pattern)(record))));
  return { files: Object.fromEntries(entries), ...(test === undefined ? {} : { test: squash(test), ended: [...ended] }) };
}

/** The findings of plan lint on the `sweep:` of an item whose work item reads `text`, judged by what stands in `tree`, its plan too. */
function sweepFindings(tree, intent, item, text) {
  const pattern = isNew(intent) ? sweepIn(text) : null;
  if (pattern === null) return [];
  try {
    const problem = patternProblem(pattern) || sentenceProblem(tree, pattern, intent.id, () => [null]);
    return problem ? [`${item.id}: sweep: ${problem}`] : [];
  } catch (error) {
    if (error instanceof RunError) return [`${item.id}: sweep: ${error.message}`];
    throw error;
  }
}

module.exports = { asksList, correctionLines, correctionOf, findingsOf, inPlan, listLines, planting, refuseUnplanted, staysLines, staysOf, sweepFindings, sweepHeld, sweepOwed };
