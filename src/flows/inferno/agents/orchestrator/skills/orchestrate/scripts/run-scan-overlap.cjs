'use strict';

/**
 * The plan's cross-check across intents: which files an item of the plan owns that an item of another open intent owns or
 * reads, and the brief of the one cross-checker that reads the items on both sides.
 *
 * The readers of the cuts (run-scan-plan.cjs) see one intent. Two intents that change one file meet at a fold, where what
 * was built and read clean is built on again and read again. Before either is built the order between the two costs one
 * line in a plan. A script finds the shared files by the manifests, so a reader goes out only where there is one, and it
 * judges what the two items want with the file.
 *
 * The plan lint compares the items of one intent (`overlaps` in run-plan-lint.cjs); this compares intents.
 */

const lib = require('./run-lib.cjs');
const { openItems } = require('./run-scout-open.cjs');
const { intentStanding, wayBetween } = require('./state-holds.cjs');
const { isClosed } = require('./state-ledger.cjs');

const GLOB = /[*?[]/;

/** The file two entries share, as the narrower of them names it, or null where no file falls under both. A path is narrower than a glob, and a longer path than the folder it is in. */
function sharedBy(own, other) {
  if (!lib.overlaps(own.path, other.path)) return null;
  const narrower = !GLOB.test(other.path) && (GLOB.test(own.path) || other.path.length > own.path.length);
  return narrower ? other.entry : own.entry;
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

const unique = (list) => [...new Set(list)];

/** The brief of the reader of `overlaps`. `lines` are the texts it has in common with the readers of the cuts: the `kinds` it answers and its `budget`. */
function overlapBrief(tree, intentId, entry, overlaps, { kinds, budget }) {
  const spec = (intent, item) => `${lib.SPECS_DIR}/intents/${intent}/work-items/${item}.md`;
  return [
    '# INFERNO cross-check: what the plan shares with open intents',
    '',
    `Items of intent ${intentId} own files that an item of another open intent owns or reads. ` +
      'Check what goes wrong when the two land in either order, and write only the result file. ' +
      'Read the items below and no others, in one batch before you judge any file.',
    '',
    `- tree ${tree}`,
    `- read ${unique(overlaps.flatMap(({ item, other }) => [spec(intentId, item), spec(other.intent, other.item)])).sort((a, b) => Number(b.includes(`/${intentId}/`)) - Number(a.includes(`/${intentId}/`))).join(', ')}`,
    ...overlaps.map(({ file, item, other, how }) => `- shared ${file}: ${item} of ${intentId} owns it, and ${other.item} of ${other.intent} (${other.status || 'unset'}) ${how} it`),
    ...orderLines(tree, intentId, unique(overlaps.map(({ other }) => other.intent))),
    ...kinds,
    '- not a finding either: a file in which both items only add beside each other, and one whose order a line above settles, when the later item is written for what the earlier one leaves.',
    budget,
    `- result ${entry.result}`,
    '',
  ].join('\n');
}

module.exports = { openLines, overlapBrief, overlapsOf };
