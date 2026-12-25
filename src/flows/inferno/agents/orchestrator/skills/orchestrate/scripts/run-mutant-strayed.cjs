'use strict';

/**
 * The caught mutants whose find stands on a line their run never read, for the intent review.
 *
 * Its own caught mutants are held to the line each ran on as an item's are (run-mutant-coverage.cjs
 * `placed`): one the diff since its run carries counts as recorded, one that strayed counts for
 * nothing until the next intent record ran it where it stands, and one with no place at all counts
 * for nothing. A find that left its file is followed into the files the intent changed since that run.
 * The dispatch names each strayed one the record will run, an item's included, so its reviewer may
 * propose for the criterion, or withdraw a mutant that proves nothing where it stands now.
 */

const path = require('path');

const lib = require('./run-lib.cjs');
const { intentNames } = require('./run-criterion-moved.cjs');
const { owedProposals } = require('./run-mutant-coverage.cjs');
const { runLines } = require('./run-mutant-line.cjs');
const { changedFrom, locate } = require('./run-mutant-runs.cjs');
const { isMap, sameMutant } = require('./run-review-file.cjs');

/** Two entries are one mutant wherever its line went: a placed entry keeps all but its file. */
const sameButFile = (a, b) => sameMutant({ ...a, file: b.file }, b);

const reviewOf = (intentId) => path.posix.join(lib.SPECS_DIR, 'intents', intentId, 'review.yaml');

/** The line a record prints of `entry`, caught where it was read and strayed `to` another line. */
const strayedLine = (entry, to, when = 'this') => `MUTANT ${entry.criterion} (${entry.file}:${entry.line}, find ${JSON.stringify(entry.find)}) ` +
  `is followed to ${to}, where no run judged it: it runs again at ${when} record`;

/**
 * Where the intent review's own entries stand: `where` places a caught one as `placed` does an item's, and any
 * other nowhere, `{}`; `elsewhere` names the files a caught one is followed into, those of the intent's items
 * changed since its run.
 */
function intentPlaces(tree, intentId, items) {
  // Read only for a find that left its file: an item never built may have no manifest.
  const owned = (id) => {
    const { manifest } = lib.readItemSpec(tree, intentId, id);
    return (manifest && manifest.ownership && manifest.ownership.editable) || [];
  };
  const elsewhere = (entry) => (entry.caught === 'yes' && entry.at ? changedFrom(tree, entry.at, items.map(owned)) : []);
  const { based } = runLines(tree, reviewOf(intentId));
  const where = (entry) => (entry.caught === 'yes' && typeof entry.find === 'string' ? locate(tree, based(entry), elsewhere) : {});
  return { elsewhere, where };
}

/** The intent review's `mutants` as they count on the tree: a caught one off the line it ran on is `fallen`, its place under `strayed` when it has one. */
function onTheirLines(tree, intentId, items, mutants) {
  const { where } = intentPlaces(tree, intentId, items);
  return mutants.map((entry) => {
    const { why, strayed } = where(entry);
    return why || strayed ? { ...entry, fallen: true, strayed } : entry;
  });
}

/** Every strayed mutant the next intent record runs, as `<item>:<n> <file:line it ran on> to <file:line it stands on>`. */
function strayedNames(tree, intentId, items) {
  const text = lib.git(tree, ['show', `HEAD:${reviewOf(intentId)}`], { tolerate: true });
  const doc = text === null ? null : lib.parseYaml(text);
  const nameNow = intentNames(tree, intentId, items);
  const [own, withdrawn, deferred] = ['mutants', 'withdrawn', 'deferred']
    .map((key) => (isMap(doc) && Array.isArray(doc[key]) ? doc[key].filter(isMap).map(nameNow) : []));
  const owed = owedProposals(tree, intentId, items).filter(({ strayed }) => strayed)
    .map(({ item, entry, strayed }) => ({ ...entry, criterion: `${item}:${entry.criterion}`, strayed }))
    .filter((entry) => ![...own, ...withdrawn, ...deferred].some((one) => sameButFile(one, entry)));
  return [...onTheirLines(tree, intentId, items, own).filter((entry) => entry.strayed), ...owed]
    .map((entry) => `${entry.criterion} ${entry.file}:${entry.line} to ${entry.strayed}`);
}

module.exports = { intentPlaces, onTheirLines, sameButFile, strayedLine, strayedNames };
