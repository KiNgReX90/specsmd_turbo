'use strict';

/**
 * Whether the disk has room for the copies a print of reviewers makes (run-review-copy.cjs), and `run.cjs review --clear-copies`.
 *
 * A copy is a whole worktree with the host's install in it, and a first review of many items makes a few of them per item. A
 * full disk ends the work of every session on the machine, in the middle of a record as well. So each step that prints a
 * dispatch asks here first (`roomOwed`), for all the copies it is about to make and before it prints, notes or makes any. Where
 * they would bring the disk they land on below `review.disk_reserve_gb` it prints no dispatch at all. A review never goes out
 * with less for want of a disk, since nothing in its record would show that. One that stands already takes no new room.
 *
 * The refusal names every copy of the repository on that disk, of whichever tree, with the review it is for. A copy may go once
 * the ledger and the HEAD of its own tree say that review is on record, or its item was deferred. Another session may run there,
 * so this tree's ledger says nothing of it. One that says no review, is still being made, stands on a branch, holds a process or
 * waits for an answer of its reader stays, and so does one whose tree is gone.
 *
 * `--clear-copies` asks all of that again, per copy and right before it removes one: between the refusal and the call another
 * session may have given a copy out once more.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { clearCopiesCall } = require('./run-call.cjs');
const { reviewDiskReserve } = require('./run-config-gates.cjs');
const { copySize, freeOn } = require('./run-disk.cjs');
const { intentReviewPath } = require('./run-intent-owed.cjs');
const { copyName, copyPath, letGo, look, owing, recordedSince, runs, servesOf, worktrees } = require('./run-review-copy.cjs');

const GB = 1e9;
/** Bytes as a person reads them, a size never as nothing. */
const shown = (bytes) => (bytes < GB / 10 ? `${Math.ceil(bytes / 1e6)} MB` : `${(Math.floor(bytes / (GB / 10)) / 10).toFixed(1)} GB`);
const listed = (words) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0]);

/** The disk a folder stands on, or null for one that is not there. */
function diskOf(dir) {
  try {
    return fs.statSync(dir).dev;
  } catch (error) {
    return null;
  }
}

/** The ledger of `tree`, or null where it has none that reads. */
function ledgerOf(tree) {
  try {
    return lib.readLedger(tree);
  } catch (error) {
    if (error instanceof lib.RunError) return null;
    throw error;
  }
}

/** Why the review a whole copy `serves` is not known to be on record in its own tree, `home`, or null when it is. */
function unrecorded(home, serves, homes) {
  if (!homes.includes(home)) return 'and its tree is gone, so nothing says whether it is recorded';
  const ledger = ledgerOf(home);
  const intent = ledger && ledger.intents.find((one) => one.id === serves.intent);
  const strange = intent ? serves.for.filter((id) => !intent.items.some((item) => item.id === id)) : [serves.intent];
  if (strange.length > 0) return `and the ledger of its tree does not hold ${listed(strange)}`;
  if (!serves.lens) return recordedSince(home, intentReviewPath(home, serves.intent), serves.at) ? null : 'not recorded yet';
  const open = owing(home, ledger, serves);
  if (open.length === 0) return null;
  if (open.every((id) => (serves.since || {})[id])) return 'recorded, and its reader may still answer a criterion';
  return `not recorded yet${serves.for.length > 1 ? ` for ${listed(open)}` : ''}`;
}

/** A copy as a line names it: whose review it is for, `says` how that stands, and whether it `goes`. `at` tells the processes in it, and `homes` are the trees that stand. */
function judged(copy, at, homes) {
  const { dir, branch, note } = copy;
  const serves = servesOf(note);
  const named = { dir, tree: note.tree, copy, goes: false };
  if (!serves) return { ...named, says: 'a copy whose note names no review' };
  // One whose last item went while a process held it serves nobody any more.
  const items = serves.for.length > 0 ? listed(serves.for) : 'no item any more';
  const whose = serves.lens ? `the ${serves.lens} review of ${items} (${serves.intent})` : `the intent review of ${serves.intent}`;
  const stays = (why) => ({ ...named, says: `${whose}, ${why}` });
  if (branch) return stays(`which stands on branch ${branch}`);
  if (!note.head) return stays('still being made, or cut off while it was');
  const why = unrecorded(note.tree, serves, homes);
  if (why) return stays(why);
  const held = at(copy);
  return held.length > 0 ? stays(`recorded, and ${runs(held)} it`) : { ...named, goes: true, says: `${whose}, recorded` };
}

/** Every copy of the repository that stands on the disk `disk`, known by its note, and every tree of it that stands at all. */
function standing(tree, disk) {
  const all = worktrees(tree);
  return { copies: all.filter(({ dir, note }) => note && typeof note.tree === 'string' && diskOf(dir) === disk), homes: all.filter(({ dir }) => fs.existsSync(dir)).map(({ dir }) => dir) };
}

/**
 * The refusal of a print that would make the copies of `tree` for `names` on a disk that has no room for them, or null. `again`
 * is the call that printed it.
 */
function roomOwed(tree, config, names, again) {
  const made = names.map((name) => copyPath(tree, name)).filter((dir) => !fs.existsSync(dir));
  const folder = path.dirname(copyPath(tree, 'intent'));
  const free = made.length > 0 ? freeOn(folder) : null;
  if (free === null) return null;
  const { copies, homes } = standing(tree, diskOf(folder));
  const whole = copies.find(({ note }) => note.head && !note.failed);
  const size = copySize(tree, whole && whole.dir);
  const reserve = reviewDiskReserve(config) * GB;
  if (free >= reserve + made.length * size) return null;
  const at = look();
  const stand = copies.map((copy) => judged(copy, at, homes));
  const goes = stand.filter((one) => one.goes);
  const clear = goes.length > 0 ? clearCopiesCall(tree) : null;
  return {
    exit: 3, whole: true,
    payload: { ok: false, owed: 'disk', free, reserve, size, makes: made, copies: stand.map(({ dir, tree: of, says, goes: may }) => ({ dir, tree: of, says, goes: may })), clear },
    out: [
      `no room for the ${made.length > 1 ? `${made.length} copies` : 'copy'} this review reads in: ${shown(free)} is free on the disk of ${folder}, each copy takes about ${shown(size)}, ` +
        `and ${reserve / GB} GB of it stays free (review.disk_reserve_gb). Nothing is printed, noted or copied`,
      ...(stand.length > 0 ? ['the copies of this repository that stand there:', ...stand.map(({ dir, says }) => `  ${dir}: ${says}`)] : []),
      ...(clear ? [`then ${clear} removes ${goes.length > 1 ? `the ${goes.length} whose review is` : 'the one whose review is'} recorded, and looks at each once more before it does`, `then ${again}`]
        : [stand.length > 0 ? `none of them may go: this review waits for their records, which remove them, then ${again}`
          : `no reviewer's copy of this repository stands there, so free that disk another way, then ${again}`]),
    ],
  };
}

/** The same for the copies a print makes for the readers `names` of one item, each a lens or a part of one. */
const itemRoom = (tree, { item, config }, names, again) => roomOwed(tree, config, names.map((name) => copyName(item.id, name)), again);

/** `run.cjs review --clear-copies`: remove each copy of the repository on the disk of this tree's copies whose review is recorded, and say why each other stays. */
function clearCopies(options) {
  const beside = Object.keys(options).find((name) => !['cwd', 'tree', 'config', 'json', 'clear_copies'].includes(name));
  if (beside) throw new lib.RunError(`review takes --clear-copies with --tree alone, and not with --${beside.replace(/_/g, '-')}: it removes copies and reviews nothing`, 'BAD_ARGS', 1);
  const tree = options.tree || lib.repoRoot(options.cwd);
  const folder = path.dirname(copyPath(tree, 'intent'));
  const { copies, homes } = standing(tree, diskOf(folder));
  const done = copies.map((copy) => {
    const one = judged(copy, look(), homes);
    const left = one.goes ? letGo(tree, copy, []) : [];
    const gone = one.goes && left.length === 0 && !fs.existsSync(one.dir);
    return { ...one, gone, line: gone ? `removed ${one.dir}: ${one.says}` : left.length > 0 ? left[0].line : `left ${one.dir}: ${one.says}${one.goes ? ', and given out again meanwhile' : ''}` };
  });
  const free = freeOn(folder);
  return {
    exit: 0, whole: true,
    payload: { ok: true, removed: done.filter(({ gone }) => gone).map(({ dir }) => dir), left: done.filter(({ gone }) => !gone).map(({ dir }) => dir), free },
    out: [...(done.length > 0 ? done.map(({ line }) => line) : ['no reviewer\'s copy of this repository stands on this disk']), ...(free === null ? [] : [`${shown(free)} is free there now`])],
  };
}

module.exports = { clearCopies, itemRoom, roomOwed };
