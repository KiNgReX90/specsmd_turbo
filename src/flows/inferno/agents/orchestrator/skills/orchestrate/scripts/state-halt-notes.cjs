'use strict';

/**
 * The halt notes of an intent, and their way out of the tree.
 *
 * A halted run leaves `.specs-inferno/halt-notes/_intent-<id>.md` and one `<item-id>.md` per halted
 * builder, and a question no oracle settled is written there too. Nobody commits them, so they
 * stood in the tree as untracked files: every whole-tree dirt check refused them, and the next
 * recovery read a note of an older halt as the place to start. `check --intent` is a resume's
 * first step, so it takes that intent's notes into the git dir of the tree they stand in and
 * prints where each one is now. `select` calls the `check` function and never this one.
 *
 * run-lib loads the writer, so git is reached through a require inside each function.
 */

const fs = require('fs');
const path = require('path');

const { loadState, locateIntents, locateWorkItems, nowIso } = require('./state-ledger.cjs');
const { haltNotesCall } = require('./run-call.cjs');

const SPECS_DIR = '.specs-inferno';
const NOTES = 'halt-notes';

/** The note names of each intent a ledger holds, by intent id: its own, then one per item. */
function namesByIntent(ledger) {
  const names = new Map();
  if (!fs.existsSync(ledger)) return names;
  const lines = loadState(ledger);
  for (const intent of locateIntents(lines)) {
    names.set(intent.id, [`_intent-${intent.id}.md`, ...locateWorkItems(lines, intent).map((item) => `${item.id}.md`)]);
  }
  return names;
}

/** Every ledger whose tree may hold a note of `intent`: the one checked, the tree the call names, and the intent's own worktree. */
function ledgersFor({ file, intent, tree }) {
  const { intentOf, worktreeEntries } = require('./run-worktrees.cjs');
  const ledger = path.resolve(file);
  const worktrees = worktreeEntries(path.dirname(ledger)).filter((entry) => intentOf(entry.branch) === intent);
  return [ledger, ...[...(tree ? [path.resolve(tree)] : []), ...worktrees.map((entry) => entry.path)]
    .map((root) => path.join(root, SPECS_DIR, 'state.yaml'))];
}

/** A folder in the git dir of the tree `dir` is in that no earlier check filled, or null outside git. */
function freshFolder(dir, now) {
  const at = nowIso(now).replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const kept = require('./run-lib.cjs').git(dir, ['rev-parse', '--git-path', `inferno-${NOTES}/${at}`], { tolerate: true });
  if (kept === null) return null;
  const base = path.resolve(dir, kept);
  let folder = base;
  for (let n = 2; fs.existsSync(folder); n += 1) folder = `${base}-${n}`;
  return folder;
}

/**
 * Take the halt notes of `options.intent` out of every tree that may hold them; returns the
 * path each one is at now. A note of another intent stays where it is, and a call that names no
 * intent takes none.
 */
function takeHaltNotes(options) {
  const taken = [];
  for (const ledger of ledgersFor(options)) {
    const dir = path.join(path.dirname(ledger), NOTES);
    const names = namesByIntent(ledger).get(options.intent) || [`_intent-${options.intent}.md`];
    const found = names.filter((name) => fs.existsSync(path.join(dir, name)));
    const folder = found.length > 0 ? freshFolder(dir, options.now) : null;
    if (!folder) continue;
    fs.mkdirSync(folder, { recursive: true });
    for (const name of found) {
      // Copied first: the git dir of a worktree may be on another file system than its tree.
      fs.copyFileSync(path.join(dir, name), path.join(folder, name));
      fs.rmSync(path.join(dir, name));
      taken.push(path.join(folder, name));
    }
  }
  return taken;
}

/**
 * The words a dirt check names `dirty` with, and `advice` what to do about it. A halt note is
 * named apart with the call that takes it out, since committed it would ship and deleted before
 * its builder read it would be lost. A note no intent of this ledger wrote is dirt as any other.
 */
function nameDirt(tree, dirty, advice) {
  const under = `${SPECS_DIR}/${NOTES}/`;
  const owners = dirty.some((file) => file.startsWith(under)) ? [...namesByIntent(path.join(tree, SPECS_DIR, 'state.yaml'))] : [];
  const rest = [];
  const notes = new Map();
  for (const file of dirty) {
    // git collapses a folder that holds untracked files alone.
    const files = file === under ? fs.readdirSync(path.join(tree, under)).map((name) => under + name) : [file];
    for (const one of files) {
      const owner = one.startsWith(under) && fs.existsSync(path.join(tree, one)) &&
        owners.find(([, names]) => names.includes(one.slice(under.length)));
      if (owner) notes.set(owner[0], [...(notes.get(owner[0]) || []), one]);
      else rest.push(one);
    }
  }
  const named = `${rest.slice(0, 5).join(', ')}${rest.length > 5 ? ` and ${rest.length - 5} more` : ''}`;
  return [
    ...(rest.length > 0 ? [`${named}${advice}`] : []),
    ...[...notes].map(([intent, files]) =>
      `${files.join(', ')} ${files.length > 1 ? 'are halt notes' : 'is a halt note'} no resume has taken out: run ${haltNotesCall(tree, intent)}, then this command again.`),
  ].join(' ');
}

module.exports = { nameDirt, takeHaltNotes };
