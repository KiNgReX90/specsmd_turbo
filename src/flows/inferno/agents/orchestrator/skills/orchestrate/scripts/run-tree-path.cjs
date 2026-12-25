'use strict';

/**
 * A command that names the tree it was written in by its path.
 *
 * What proves a commit runs in a tree beside the intent tree (run-side-tree.cjs). A command that names the
 * intent tree by its path would check that tree there and file its green for the commit, so the step refuses
 * it and asks for `.`, the folder every command of the flow starts in.
 *
 * A mutant's test that the last record left in the review file is no word of this round's reviewer. The
 * released flow ran it in the intent tree, where its path was right, so the record that runs beside carries it
 * with `.` in place of the path (`carryHere`), a copy the reviewer left of it in the file too, and refuses
 * only what the reviewer wrote now (`run-record-tree.cjs`).
 */

const os = require('os');
const path = require('path');

const lib = require('./run-lib.cjs');
const { real } = require('./run-state-dir.cjs');

/** What may stand beside a path in a command: a space, a quote, or a shell or assignment sign. */
const EDGE = '[\\s\'"`=:;,&|()<>]';

/** Every whole spelling of the path `dir` in a command: never part of a longer name, nor the end of one. */
const spelled = (dir) => new RegExp(`(?<=^|${EDGE})${dir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|/|${EDGE})`, 'g');

/** Every way a shell line spells `dir`: whole, and from the home folder it lies in. */
function spellings(dir) {
  const home = os.homedir();
  return dir.startsWith(`${home}${path.sep}`) ? [dir, ...['~', '$HOME', '${HOME}'].map((start) => `${start}${dir.slice(home.length)}`)] : [dir];
}

/** Every way a shell line spells the tree, by the path the call gave and by its real one. */
const treeForms = (tree) => [...new Set([path.resolve(tree), real(tree)])].flatMap(spellings);

/** Refuse each of `commands` that names `tree` by its path, for a step that runs in `dir`. */
function refuseSpelled(tree, dir, commands) {
  const stray = commands.find((command) => typeof command === 'string' && treeForms(tree).some((form) => spelled(form).test(command)));
  if (stray === undefined) return;
  throw new lib.RunError(`this step runs in ${dir}, and "${stray}" names ${tree} by its path, so it would check that tree and file its green for another: ` +
    'write . in place of that path where the command stands, then run the step again', 'TREE_PATH');
}

/** The command `text` with `.` in place of the path of `tree`. */
const here = (tree, text) => treeForms(tree).reduce((line, form) => line.replace(spelled(form), '.'), text);

/**
 * `last`, the mutants the last record of a review left, as a record that runs beside `tree` carries them, and each copy of
 * one the pending `doc` holds with it.
 */
function carryHere(tree, doc, last) {
  const now = (entry) => (typeof entry.test === 'string' ? { ...entry, test: here(tree, entry.test) } : entry);
  const recorded = new Set(last.map((entry) => entry.test));
  if (Array.isArray(doc.mutants)) doc.mutants = doc.mutants.map((entry) => (entry && recorded.has(entry.test) ? now(entry) : entry));
  return last.map(now);
}

module.exports = { carryHere, refuseSpelled, spelled };
