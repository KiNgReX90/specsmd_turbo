'use strict';

/**
 * A command that names the tree it was written in, or a reviewer's copy of it, by its path.
 *
 * What proves a commit runs in a tree beside the intent tree (run-side-tree.cjs). A command that names the
 * intent tree by its path would check that tree there and file its green for the commit, so the step refuses
 * it and asks for `.`, the folder every command of the flow starts in.
 *
 * A mutant's test that the last record left in the review file is no word of this round's reviewer. The
 * released flow ran it in the intent tree, where its path was right, so the record that runs beside carries it
 * with `.` in place of the path (`carryHere`), a copy the reviewer left of it in the file too, and refuses
 * only what the reviewer wrote now (`run-record-tree.cjs`).
 *
 * A reviewer reads, breaks and runs in a copy of its own (run-review-copy.cjs), and may write that folder into a
 * mutant's test. The record plants the mutant in another tree, so the test reads a copy that never holds it and
 * stays green whatever it is worth, in every round. No record runs such a test, in place or beside: one written
 * now is refused before anything is planted (`refuseCopies`), and one the last record left is carried with `.`.
 */

const os = require('os');
const path = require('path');

const lib = require('./run-lib.cjs');
const { real } = require('./run-state-dir.cjs');
const { bad } = require('./run-review-file.cjs');
const { LENSES } = require('./run-review-lenses.cjs');

/** What may stand beside a path in a command: a space, a quote, or a shell or assignment sign. */
const EDGE = '[\\s\'"`=:;,&|()<>]';

/** How the name of a reviewer's copy goes on after its tree's: `intent`, or an item and its lens. */
const COPY = `-review-(?:intent|[\\w.-]+-(?:${LENSES.join('|')}))`;

/** Every whole spelling of the path `dir`, `more` after it, in a command: never part of a longer name, nor the end of one. */
const spelled = (dir, more = '') => new RegExp(`(?<=^|${EDGE})${dir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${more}(?=$|/|${EDGE})`, 'g');

/** Every way a shell line spells `dir`: whole, and from the home folder it lies in. */
function spellings(dir) {
  const home = os.homedir();
  return dir.startsWith(`${home}${path.sep}`) ? [dir, ...['~', '$HOME', '${HOME}'].map((start) => `${start}${dir.slice(home.length)}`)] : [dir];
}

/** Every way a shell line spells the tree, by the path the call gave and by its real one. */
const treeForms = (tree) => [...new Set([path.resolve(tree), real(tree)])].flatMap(spellings);

/** Whether `text` names `tree` by its path. */
const namesTree = (tree, text) => treeForms(tree).some((form) => spelled(form).test(text));

/** Refuse each of `commands` that names `tree` by its path, for a step that runs in `dir`. */
function refuseSpelled(tree, dir, commands) {
  const stray = commands.find((command) => typeof command === 'string' && namesTree(tree, command));
  if (stray === undefined) return;
  throw new lib.RunError(`this step runs in ${dir}, and "${stray}" names ${tree} by its path, so it would check that tree and file its green for another: ` +
    'write . in place of that path where the command stands, then run the step again', 'TREE_PATH');
}

/** Whether `text` names a reviewer's copy of `tree` by its path. */
const namesCopy = (tree, text) => treeForms(tree).some((form) => spelled(form, COPY).test(text));

/** Refuse a mutant of the pending review file `rel` whose test names a reviewer's copy of `tree` by its path. */
function refuseCopies(tree, rel, doc) {
  (Array.isArray(doc.mutants) ? doc.mutants : []).forEach((entry, index) => {
    if (!entry || typeof entry.test !== 'string' || !namesCopy(tree, entry.test)) return;
    throw bad(rel, `mutants entry ${index + 1} names a reviewer's copy of the tree by its path in its test, "${entry.test}", and the runner plants no mutant there, ` +
      'so that test would stay green whatever it is worth: write . in place of that path');
  });
}

/**
 * `last`, the mutants the last record of a review left, as this one carries them, and each copy of one the pending `doc`
 * holds with it: every test runs from the root of its tree, so `.` is that tree wherever the record runs.
 */
function carryHere(tree, doc, last) {
  const here = (text) => treeForms(tree).flatMap((form) => [spelled(form, COPY), spelled(form)])
    .reduce((line, path) => line.replace(path, '.'), text);
  const now = (entry) => (typeof entry.test === 'string' ? { ...entry, test: here(entry.test) } : entry);
  const recorded = new Set(last.map((entry) => entry.test));
  if (Array.isArray(doc.mutants)) doc.mutants = doc.mutants.map((entry) => (entry && recorded.has(entry.test) ? now(entry) : entry));
  return last.map(now);
}

module.exports = { carryHere, namesCopy, namesTree, refuseCopies, refuseSpelled, spelled };
