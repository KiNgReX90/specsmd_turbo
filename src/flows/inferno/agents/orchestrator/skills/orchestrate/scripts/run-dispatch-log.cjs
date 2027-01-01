'use strict';

/**
 * An intent's dispatch log, `<cache>/dispatch/<intent>.log`: one line per item of every dispatch and
 * one per oracle ask. This module alone names the file, writes it and reads it (run-dispatch-log.test.cjs
 * holds every script to that).
 *
 * A line is tab separated. Its first seven fields stand by position: time, intent, item, tier, agent,
 * batch and dispatch id. What follows is named: `why=`, `again=`, `new=`, `cause=`, and last `repo=<mark>`, the
 * repository the dispatch belongs to. The cache folder is named by the primary checkout's folder name
 * alone, so two checkouts called alike share it, and an intent named alike in both had one log: a
 * builder of one read as a builder of the other, whose item was then never dispatched. Every reader
 * skips a line that names another repository. A line with no mark, as the runner before it wrote, counts.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { ofRepo, repoMark } = require('./run-state-dir.cjs');
const { atomicWrite } = require('./state-store.cjs');

/** The first field that is named, not placed. */
const NAMED = 7;
const MARK = 'repo=';

const logFile = (tree, intent) => path.join(lib.cacheDir(tree), 'dispatch', `${intent}.log`);

/** The mark a line carries, undefined for one written before there was any. */
const markOf = (fields) => fields.slice(NAMED).filter((field) => field.startsWith(MARK)).map((field) => field.slice(MARK.length)).pop();

/** Whether a line of the log, as its fields, is of the repository `tree` is in. */
function ours(tree) {
  const own = ofRepo(tree);
  return (fields) => own(markOf(fields));
}

/** Append one line per entry of `entries`, each its fields without the mark. Returns the file and the lines as written. */
function appendLines(tree, intent, entries) {
  const log = logFile(tree, intent);
  const mark = `${MARK}${repoMark(tree)}`;
  const lines = entries.map((fields) => [...fields, mark].join('\t'));
  fs.mkdirSync(path.dirname(log), { recursive: true });
  fs.appendFileSync(log, `${lines.join('\n')}\n`, 'utf8');
  return { log, lines };
}

/** This repository's lines of the log, each as its fields; none without a log, and none in a tree outside git, which keeps none. */
function readLines(tree, intent) {
  let log;
  try {
    log = logFile(tree, intent);
  } catch (error) {
    if (error.code !== 'NO_REPO') throw error;
    return [];
  }
  if (!fs.existsSync(log)) return [];
  return fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map((line) => line.split('\t')).filter(ours(tree));
}

/** A line without its mark, which is a hash of a path of this machine. */
const unmarked = (fields) => fields.filter((field, at) => at < NAMED || !field.startsWith(MARK)).join('\t');

/** This repository's lines of the log as another machine takes them (run-carry.cjs). */
const bareLines = (tree, intent) => readLines(tree, intent).map(unmarked);

/**
 * Take in the lines `bare` of another machine's log of the same intent, each with this repository's mark, and leave out
 * those this log holds already. Returns how many came in. The lines stand in the order of the time each starts with. A
 * line that ends before the dispatch id takes no mark: its reader would take the mark for the id.
 */
function mergeLines(tree, intent, bare) {
  const log = logFile(tree, intent);
  const known = new Set(bareLines(tree, intent));
  const mark = `${MARK}${repoMark(tree)}`;
  const missing = bare.filter((line) => !known.has(line)).map((line) => (line.split('\t').length < NAMED ? line : `${line}\t${mark}`));
  if (missing.length === 0) return 0;
  const held = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean) : [];
  const time = (line) => line.split('\t')[0];
  const lines = [...held, ...missing].sort((one, other) => (time(one) < time(other) ? -1 : Number(time(one) > time(other))));
  atomicWrite(log, `${lines.join('\n')}\n`);
  return missing.length;
}

module.exports = { appendLines, bareLines, logFile, mergeLines, ours, readLines };
