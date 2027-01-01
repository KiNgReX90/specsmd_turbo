'use strict';

/**
 * The plan's cross-check across intents: which files an item of the plan owns that an item of another open intent owns or
 * reads, and the brief of the cross-checker that reads the items on both sides.
 *
 * The readers of the cuts (run-scan-plan.cjs) see one intent. Two intents that change one file meet at a fold, where what
 * was built and read clean is built on again and read again. Before either is built, what the later item has to be written
 * for costs one sentence in its text. An edge is no way out: a shared file is a fold (run-plan-edges.cjs). A script finds
 * the shared files by the manifests, so a reader goes out only where there is one, and it judges what the two items want
 * with the file.
 *
 * The plan lint compares the items of one intent (`overlaps` in run-plan-lint.cjs); this compares intents.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { spelled } = require('./run-owned.cjs');
const { READER_WORDS, words } = require('./run-scan-slices.cjs');
const { openItems } = require('./run-scout-open.cjs');
const { intentStanding, wayBetween } = require('./state-holds.cjs');
const { isClosed } = require('./state-ledger.cjs');

const GLOB = /[*?[]/;

/** Whether an entry names one path: it holds no pattern, or only brackets that can be a name, as the folder of a route is (`[id]`). */
const isPath = (entry) => !/[*?]/.test(entry) && spelled(entry);

/** Whether `entry` is `folder` or lies in it, as their text tells. */
const within = (entry, folder) => entry === folder || folder === '.' || (isPath(folder) && entry.startsWith(`${folder}/`));

/** Whether the text of two entries tells that no file falls under both: they part at a name, with no `**` before it that lets one of them shift. */
function apart(a, b) {
  const [left, right] = [a.split('/'), b.split('/')];
  const at = left.findIndex((name, i) => name !== right[i]);
  return at !== -1 && at < right.length && !GLOB.test(left[at]) && !GLOB.test(right[at]) && !left.slice(0, at).includes('**');
}

/** How much an entry can name: one path, one whose brackets the search reads as a class too, or a pattern. */
const breadth = (entry) => (!GLOB.test(entry) ? 0 : isPath(entry) ? 1 : 2);

/**
 * The file two entries share, as the narrower of them names it, or null where no file falls under both. The glob search is
 * asked only where the text cannot tell: a plan is held against every item of every open intent, and nearly all of those
 * pairs are two paths that have nothing to do with each other.
 */
function sharedBy(own, other) {
  if (within(own.path, other.path)) return own.entry;
  if (within(other.path, own.path)) return other.entry;
  if (apart(own.path, other.path) || !lib.overlaps(own.path, other.path)) return null;
  return breadth(other.path) < breadth(own.path) ? other.entry : own.entry;
}

/** The files two items share, each once, as `{ file, how }`: one the other owns as well as reads is `owns`. */
function sharedFiles(own, other) {
  const found = new Map();
  for (const how of ['owns', 'reads']) {
    for (const entry of own.owns) {
      for (const theirs of other[how]) {
        const file = sharedBy(entry, theirs);
        if (file && !found.has(file)) found.set(file, { file, how });
      }
    }
  }
  return [...found.values()];
}

/**
 * What the plan of `intentId` shares with the other open intents: `overlaps`, each `{ file, item, other: { intent, item,
 * status }, how }` for a file an unbuilt item of the plan owns and the other item `owns` or `reads`, and `unread`, the
 * items of the others whose spec does not say. An item the other intent has built counts: its change is not on the base
 * before that intent ships.
 */
function overlapsOf(tree, intentId) {
  const open = openItems(tree);
  const own = open.filter((item) => item.intent === intentId && !item.unread && !isClosed(item.status));
  const others = open.filter((item) => item.intent !== intentId);
  const overlaps = own.flatMap((mine) => others.filter((other) => !other.unread).flatMap((other) =>
    sharedFiles(mine, other).map(({ file, how }) => ({ file, item: mine.item, other: { intent: other.intent, item: other.item, status: other.status }, how }))));
  return { overlaps, unread: others.filter((other) => other.unread).map(({ intent, item }) => ({ intent, item })) };
}

/** What a reader of a cut is told of the other open intents: who reads the overlap, or that there is none. */
function openLines({ overlaps, unread }) {
  return [
    ...unread.map(({ intent, item }) => `- open intents: the spec of ${item} of ${intent} cannot be read, so whether it shares a file of this plan is open`),
    ...(overlaps.length > 0
      ? ['- open intents: another cross-checker reads the files this plan shares with them by its manifests, so report an overlap only for a file no manifest names']
      : unread.length > 0 ? [] : ['- open intents: no item of one owns or reads a file of this plan, by its manifest']),
  ];
}

const unique = (list) => [...new Set(list)];

/** The spec of an item, from the root of the tree. */
const specOf = (intent, item) => `${lib.SPECS_DIR}/intents/${intent}/work-items/${item}.md`;

/**
 * `overlaps` by their file, each `{ file, items, others, specs }`: the items of the plan that own it, those of the other
 * intents, `{ intent, item, status, how }`, and the specs of both. Each item is there once, and owning goes before reading.
 */
function byFile(intentId, overlaps) {
  return unique(overlaps.map(({ file }) => file)).map((file) => {
    const pairs = overlaps.filter((one) => one.file === file);
    const others = new Map();
    for (const { other, how } of pairs) {
      const spec = specOf(other.intent, other.item);
      if (how === 'owns' || !others.has(spec)) others.set(spec, { ...other, how });
    }
    const items = unique(pairs.map(({ item }) => item));
    return { file, items, others: [...others.values()], specs: [...items.map((item) => specOf(intentId, item)), ...others.keys()] };
  });
}

/**
 * The shared files cut into readers, each `{ whole, listed }`. A reader gets at most `budget` words of items, as a reader of
 * the plan does (run-scan-slices.cjs), and a file stays with one reader, since only one who holds both sides sees what goes
 * wrong between them. Files are packed first fit, and an item two of them name counts once. Of a file more items share than
 * one reader holds, such as a changelog, no reader could hold both sides: it is a list they all add to. It is `listed` with
 * the last reader, who reads the parts of the items that name it.
 */
function overlapCuts(tree, intentId, overlaps, budget = READER_WORDS) {
  const sizes = new Map();
  const sizeOf = (spec) => {
    if (!sizes.has(spec)) sizes.set(spec, words(fs.readFileSync(path.join(tree, spec), 'utf8')));
    return sizes.get(spec);
  };
  const fits = (files) => unique(files.flatMap(({ specs }) => specs)).reduce((sum, spec) => sum + sizeOf(spec), 0) <= budget;
  const files = byFile(intentId, overlaps);
  const listed = files.filter((one) => !fits([one]));
  const cuts = [];
  for (const one of files.filter((file) => !listed.includes(file))) {
    const cut = cuts.find(({ whole }) => fits([...whole, one]));
    if (cut) cut.whole.push(one);
    else cuts.push({ whole: [one], listed: [] });
  }
  if (listed.length > 0 && cuts.length === 0) cuts.push({ whole: [], listed: [] });
  if (listed.length > 0) cuts[cuts.length - 1].listed = listed;
  return cuts;
}

/** The order that stands between the plan and each intent it shares a file with, by depends_on_intents, directly or through others. */
function orderLines(tree, intentId, intents) {
  const ledger = lib.readLedger(tree);
  const standing = intentStanding(ledger);
  const open = (id) => standing(id) === 'open';
  return intents.map((other) => {
    const pairs = [[intentId, other], [other, intentId]].map(([from, to]) => ({ from, to, way: wayBetween(ledger, open, from, to) }));
    const stands = pairs.find(({ way }) => way);
    return stands ? `- order: ${stands.from} waits for ${stands.to} already (${stands.way.join(' -> ')})` : `- order: none stands between ${intentId} and ${other}`;
  });
}

/** What is no overlap besides: a repair stands in the text of an item, so a reader of either plan takes it for settled. */
const SETTLED = "- not a finding either: a file in which both items only add beside each other, and one where either item's own text already " +
  'says what it is written for when the other lands first.';

/** How the plan stands now with the intents it shares a file with, for the round that checks an earlier overlap: an order lands in the ledger, where no hunk shows it. */
function standingLines(tree, intentId, shared) {
  return shared.overlaps.length > 0
    ? [...orderLines(tree, intentId, unique(shared.overlaps.map(({ other }) => other.intent))), SETTLED]
    : openLines(shared);
}

/** Who shares `file`: the plan's items, then those of each other intent, together where they stand alike. */
function sharedLine(intentId, { file, items, others }) {
  const groups = new Map([['', { names: items, of: intentId, how: 'owns' }]]);
  for (const { intent, item, status, how } of others) {
    const of = `${intent} (${status || 'unset'})`;
    if (!groups.has(`${of} ${how}`)) groups.set(`${of} ${how}`, { names: [], of, how });
    groups.get(`${of} ${how}`).names.push(item);
  }
  const told = [...groups.values()].map(({ names, of, how }) => `${names.join(', ')} of ${of} ${names.length > 1 ? how.slice(0, -1) : how} it`);
  return `- shared ${file}: ${told.join(', and ')}`;
}

/** The brief of the reader of one cut, its place among them in `part`. It has its `kinds` and its `budget` in common with the readers of the plan. */
function overlapBrief(tree, intentId, entry, { whole, listed }, { kinds, budget, part }) {
  const files = [...whole, ...listed];
  const sides = [({ items }) => items.map((item) => specOf(intentId, item)), ({ others }) => others.map(({ intent, item }) => specOf(intent, item))];
  const specs = unique(sides.flatMap((side) => whole.flatMap(side)));
  return [
    `# INFERNO cross-check: what the plan shares with open intents${part}`,
    '',
    `Items of intent ${intentId} own files that an item of another open intent owns or reads. ` +
      'Check what goes wrong when the two land in either order, and write only the result file. ' +
      'Read the items below and no others, in one batch before you judge any file.',
    '',
    `- tree ${tree}`,
    ...(specs.length > 0 ? [`- read ${specs.join(', ')}`] : []),
    ...files.map((file) => sharedLine(intentId, file)),
    ...listed.map(({ file }) => `- in part ${file}: more items share it than one reader holds. ` +
      `Grep the spec of each item its line names, ${specOf('<intent>', '<item>')}, for it and read only the parts that name it.`),
    ...orderLines(tree, intentId, unique(files.flatMap(({ others }) => others.map(({ intent }) => intent)))),
    ...kinds,
    SETTLED,
    budget,
    `- result ${entry.result}`,
    '',
  ].join('\n');
}

module.exports = { openLines, overlapBrief, overlapCuts, overlapsOf, standingLines };
