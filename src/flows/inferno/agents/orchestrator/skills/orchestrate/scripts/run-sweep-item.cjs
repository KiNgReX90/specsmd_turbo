'use strict';

/**
 * How the sweeps of one item stand (run-sweep.cjs): the patterns that hold for it, the lines they still hit, which of those its
 * closed list and its hand-backs answer, and whether a sweep has ended. What is asked for then, and printed, is of
 * run-correction.cjs.
 *
 * Past END lines a sweep has ended: its stem is a common word of the domain, and nobody weighs its files one by one. The item
 * then owes the closed-list test and names no file. The lines are counted at the commit the range ends at, HEAD, as `counting`
 * of run-sweep.cjs takes them, over all stems of the item that no such test and no named check answers yet. A dispatch that
 * went out past END keeps the patterns as `ended`. So a correction that brings the test and leaves END lines or fewer is not
 * asked for its files as well, nor is a later one, while one that leaves as few without a test swept them, and names what stays.
 */

const path = require('path');

const lib = require('./run-lib.cjs');
const dispatch = require('./run-dispatch.cjs');
const { forkPoint } = require('./run-review-commits.cjs');
const { STEM, commandOf, hitsOf, patternProblem, sentenceProblem, sweepIn, sweepOf, timesIn } = require('./run-sweep.cjs');
const { isTestFile } = require('./run-test-files.cjs');

const { RunError } = lib;

/** The most lines a sweep hits. Past them it has ended. */
const END = 50;
/** The section of a spec that holds its closed list. */
const LIST = '## Closed list';

const squash = (text) => String(text).replace(/\s+/g, ' ').trim();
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
 * Refuse a pattern of `sweeps` that is none, that matches a sentence, or that no line matched: at HEAD, where a dispatch of the item or its
 * last review stood, and at the fork of the intent, since a sibling may take a word out before this item begins.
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
    const sentence = sentenceProblem(tree, pattern, intent.id, () => [...new Set([lib.git(tree, ['rev-parse', 'HEAD']), ...before, forkOf(tree, context)])].filter(Boolean));
    if (sentence) throw refuse(`${place}${sentence}`);
    const held = (commit) => commit !== null && hitsOf(tree, pattern, commit, intent.id).length > 0;
    if (hits(pattern).length > 0 || before.some(held) || held(forkOf(tree, context))) continue;
    throw refuse(`${place}${commandOf(pattern)} hits no line, and never did since the intent began, the files of the flow, the plans of other intents and the reviews on record aside, so it would pass whatever stands: ${STEM} the claim`);
  }
}

/** What the accept of a dispatch kept of `--stays`, nothing for one still out. */
const keptIn = (record) => (record.completion && record.completion.stays) || {};

/** The sentences on the list of a spec, by their line: each entry of ## Closed list as `- "<sentence>": <why>`. */
function listIn(text) {
  const lines = text.split(/\r?\n/);
  const from = lines.indexOf(LIST) + 1;
  const to = lines.findIndex((line, index) => index >= from && line.startsWith('## '));
  const entries = from === 0 ? [] : lines.slice(from, to === -1 ? undefined : to).map((line, index) => [from + index + 1, /^\s*- "(.+)":\s*\S/.exec(line)]);
  return new Map(entries.filter(([, entry]) => entry).map(([line, [, sentence]]) => [line, sentence]));
}

const hasList = ({ text }) => text.split(/\r?\n/).includes(LIST);

/**
 * Those of `hits` that the closed list does not answer. It answers a sentence that stands both on the list of the item's own
 * spec and whole, in quotes, in a test file of the item, and in those two files alone: where the app says it, it is a hit,
 * and so is whatever else the line of either file says.
 */
function unlisted(tree, { rel, text }, inTest, pattern, hits) {
  const list = listIn(text);
  const quotes = (sentence) => ['"', "'", '`'].map((sign) => `${sign}${sentence}${sign}`);
  const tests = list.size > 0 ? hits.filter(inTest) : [];
  const held = new Set([...list.values()].filter((sentence) => tests.some((hit) => quotes(sentence).some((one) => hit.text.includes(one)))));
  return held.size === 0 ? hits : hits.filter((hit) => {
    const own = hit.file === rel ? [list.get(hit.line)].filter((sentence) => held.has(sentence)) : inTest(hit) ? [...held] : [];
    const rest = own.flatMap(quotes).reduce((left, one) => left.split(one).join(' '), hit.text);
    return rest === hit.text || (/[\p{L}\p{N}]/u.test(rest) && timesIn(tree, pattern, rest) > 0);
  });
}

/**
 * What gives the hits of a pattern for an item of `intentId` at the commit `at`, or without one in the tree as it stands, each read
 * once, and as `beside` its lines in the plans of other open intents.
 */
function reader(tree, at, intentId) {
  const held = new Map();
  const swept = (pattern) => held.get(pattern) || held.set(pattern, sweepOf(tree, pattern, at, intentId)).get(pattern);
  return Object.assign((pattern) => swept(pattern).hits, { beside: (pattern) => swept(pattern).beside });
}

/** Whether a record, or what its accept kept, says the sweep for `pattern` had ended. */
const sawEnd = (pattern) => ({ ended = [] }) => ended.includes(pattern);

/**
 * How the sweeps of an item stand by what `read` gives. Once a sweep has ended, two things answer its pattern for good: a
 * closed-list test in place, where the spec has its list and a test file of the item holds the stem, and what a hand-back said
 * of it then, `reasons`. Of the patterns nothing answered before, `past` holds those whose lines are past END together. `tested`
 * are the patterns with such a test. `rest` is what nothing answers, with its `lines`, each once, by its place, `over` where
 * those are past END still, and `untested`, those of it that no test file holds.
 */
function standing(tree, intentId, id, read, asked = null) {
  const attempts = attemptsOf(tree, intentId, id);
  const sweeps = sweepsAt(tree, intentId, id, 'HEAD', attempts, asked).filter((pattern) => patternProblem(pattern) === null);
  const spec = specAt(tree, intentId, id, 'HEAD');
  const own = sweeps.length === 0 ? [] : [lib.readItemSpec(tree, intentId, id).manifest, ...attempts.map(({ assignment }) => assignment)].flatMap(({ ownership }) => ownership.editable);
  const inTest = ({ file }) => isTestFile(file) && !lib.inLedger(file) && lib.ownedBy(file, own);
  const linesOf = (patterns) => new Map(patterns.flatMap((pattern) => unlisted(tree, spec, inTest, pattern, read(pattern)).map((hit) => [`${hit.file}:${hit.line}`, { ...hit, pattern }])));
  const inFile = sweeps.filter((pattern) => read(pattern).some(inTest));
  const inPlace = (pattern) => hasList(spec) && inFile.includes(pattern);
  const reasons = new Map(sweeps.map((pattern) => [pattern, attempts.map(keptIn).find(sawEnd(pattern))]).filter(([, kept]) => kept).map(([pattern, { test }]) => [pattern, test]));
  const unanswered = sweeps.filter((pattern) => !reasons.has(pattern) && !(inPlace(pattern) && attempts.some(sawEnd(pattern))));
  const past = linesOf(unanswered).size > END ? unanswered : [];
  const rest = unanswered.filter((pattern) => !(past.length > 0 && inPlace(pattern)));
  const lines = linesOf(rest);
  return {
    sweeps, reasons, past, rest, lines, over: lines.size > END,
    tested: sweeps.filter((pattern) => inPlace(pattern) && !rest.includes(pattern)), untested: rest.filter((pattern) => !inFile.includes(pattern)),
  };
}

/** The lines that a hand-back of the items `ids` names by their file, one count and one reason for them all: none of an item whose sweep has ended. */
const namedOf = (tree, intentId, ids, read) => new Map(ids.map((id) => standing(tree, intentId, id, read)).filter(({ over }) => !over).flatMap(({ lines }) => [...lines]));

/**
 * How the sweeps of an item stand in HEAD, with the files that hold a line of it: `open`, those no accepted hand-back names with the
 * count they have now, none once the sweep has ended, and `stays`, the others. One hand-back covers a chain, so what the
 * other items of it count in such a file counts too. `beside` are the lines in the plans of other open intents, which the item owes nothing for.
 */
function linesLeft(tree, context, attempts, asked = null) {
  const { intent, item } = context;
  const read = reader(tree, lib.git(tree, ['rev-parse', 'HEAD']), intent.id);
  refuseIdle(tree, context, sweepsAt(tree, intent.id, item.id, 'HEAD', attempts, asked), attempts, read);
  const own = standing(tree, intent.id, item.id, read, asked);
  const chain = attempts.length > 0 && own.lines.size > 0 ? dispatch.itemsOf(attempts[0]).filter((id) => id !== item.id) : [];
  const all = new Map([...namedOf(tree, intent.id, chain, read), ...own.lines]);
  const kept = new Map([...attempts].reverse().flatMap((record) => Object.entries(keptIn(record).files || {})));
  const files = [...new Set([...own.lines.values()].map(({ file }) => file))].map((file) => {
    const hits = [...all.values()].filter((hit) => hit.file === file).sort((a, b) => a.line - b.line);
    return { file, hits, named: kept.get(file) };
  });
  const holds = ({ hits, named }) => named !== undefined && named.lines === hits.length;
  const beside = new Map(own.over ? [] : own.rest.flatMap(read.beside).map((hit) => [`${hit.file}:${hit.line}`, hit]));
  return { ...own, beside: [...beside.values()], open: own.over ? [] : files.filter((one) => !holds(one)), stays: files.filter(holds) };
}

module.exports = { END, LIST, attemptsOf, hasList, keptIn, linesLeft, namedOf, reader, refuse, sawEnd, specAt, squash, standing, sweepsAt };
