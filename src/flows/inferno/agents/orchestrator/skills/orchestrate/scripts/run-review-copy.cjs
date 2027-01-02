'use strict';

/**
 * The copy a reviewer reads, breaks and runs in.
 *
 * The checks of the commit under review may be running on the intent tree, so a reviewer that breaks
 * a line there by hand voids them, and a rule in its text that asked it to make a copy first left the
 * making to it, and a copy that failed broke the live tree instead. So the step that prints a
 * reviewer's dispatch makes the copy: a detached worktree at HEAD, the end of every range a dispatch
 * prints, beside the intent tree and so on its filesystem, with the host's `worktree.bootstrap` run
 * in it. The dispatch names it under `copy`, and the intent tree in its `write` line alone.
 *
 * The path is fixed per item and lens, or for the intent review, so the first dispatch for a new HEAD
 * takes the copy it finds, puts it back to HEAD and pays the bootstrap once. A dispatch printed again
 * for the same HEAD, as a record that waits on one lens prints it, leaves the copy as its reviewer
 * has it, who may be at work there; the line tells one who starts anew how to put it back.
 *
 * A copy is known by its note, never by its name. The tree of an intent `<id>-review-page` and every
 * copy of it start as the copies of `<id>` do, and a rebase leaves such a tree detached too. So the
 * runner writes a note in the copy's own git dir, with the tree it is a copy of, and puts back,
 * makes again or removes only a detached worktree whose note names this tree. The git dir stays while
 * the folder is away, so what git holds for another's folder is never dropped either. The one call that removes
 * another tree's copies goes by that tree's ledger (run-review-room.cjs).
 *
 * The record removes the copies of what it recorded, but for the contract reviewer's when it asks that
 * reviewer for an answer (`answerLine`): that one goes with the answer's record. Ship and teardown
 * remove every one the tree still has. A copy that could not be made, or whose bootstrap failed,
 * stops no review: its line says so.
 *
 * One reader over several items (run-review-items.cjs) reads them all in one joint copy, whose note
 * names them under `for`. An item leaves that list when it no longer owes that round: its review was recorded, it
 * was deferred or landed, or its review was printed for another reader. Each record and each dispatch asks this of
 * every joint copy of the tree, by what the ledger and HEAD hold, so one cut off before it struck its item is made
 * good by the next. A copy whose list ran empty goes, and one that still serves an item stays.
 *
 * No copy is taken from under a process at work in it: what that writes there would be lost, and it would go on in
 * a folder that is gone. One no item needs any more stays then, named with the process and marked `done` in its note, and
 * each later record and dispatch looks again. One at an older HEAD is not put back, and its dispatch has no copy. Ship
 * and teardown take the tree itself away, and every copy with it.
 *
 * At work is every process that stands in the copy, one of the calling session or a shell left behind there too, since
 * nothing tells those from a run, and every call on the copy from another folder (`look`). The asking call and the
 * shells above it are not, and neither is what the host's own bootstrap left there, as a build server, nor what that
 * started since, which a mark in their environment tells, or the note: it stays for as long as it likes and would keep
 * the copy with it. A daemon a test left looks like any other work, so the line names it with the way to end it, and what
 * an agent runs only for once its reviewer has answered. For a call of the runner and an agent itself it says to wait.
 * Where no process can be read (run-owner.cjs) only a mutate holds a copy, by its journal.
 *
 * No step prints a dispatch before it asked whether the disk has room for the copies that print makes (run-review-room.cjs).
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { noteSize } = require('./run-disk.cjs');
const { atomicWrite } = require('./state-store.cjs');
const { sleepSync } = require('./run-jobs.cjs');
const { mutating } = require('./run-busy.cjs');
const { agentAbove, callAbove, inside, isAsking, isTerminals, lineage, onTree, processList, processStart, workOf } = require('./run-owner.cjs');
const { real } = require('./run-state-dir.cjs');
const { BOOTSTRAPPED, bootstrap, worktreeEntries } = require('./run-worktrees.cjs');
const { partNames } = require('./run-review-cut.cjs');
const { RECORDED_KEYS, isMap } = require('./run-review-file.cjs');
const { LENSES, lensPath } = require('./run-review-lenses.cjs');
const { itemAt } = require('./run-review-rounds.cjs');
const { leftOut, readBy, sparseFlags, withoutWords } = require('./run-review-sparse.cjs');
const { isComplete, isDeferred } = require('./state-transition.cjs');

/**
 * The note in a copy's git dir: `tree` it is a copy of, `head` once it stood there whole, `failed`, what its bootstrap
 * left to say, and `without`, the globs it was checked out without. A joint copy's holds `intent`, `lens`, `for`, the
 * items it serves, `at`, the commit they are read at, and under `since` the commit that recorded an item whose reader may still answer.
 * Any other says under `serves` whose review it is for, once it is whole: an `intent`, and of an item that `item`, its `lens` and whether it had
 * `landed`, with `since` too.
 * `done` marks one that serves nobody and waits for the processes in it to end, and `idle` holds the ones its bootstrap left there, by pid and start.
 */
const NOTE = 'inferno-review-copy.json';

/** Where every copy of `tree` starts its name. */
const stem = (tree) => `${real(tree)}-review-`;

/** The copy of `tree` for `name`, an item and its lens or the intent. */
const copyPath = (tree, name) => `${stem(tree)}${name}`;

/** What `parse` makes of a file, or null when it is not there or does not read: a sibling's worktree may go while this looks. */
function read(file, parse) {
  try {
    return parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    return null;
  }
}

/** The git dir of each linked worktree, by the real path of its folder, whether that folder is there or not. */
function gitDirs(tree) {
  const root = path.join(real(path.resolve(tree, lib.git(tree, ['rev-parse', '--git-common-dir']))), 'worktrees');
  const names = fs.existsSync(root) ? fs.readdirSync(root).map((name) => path.join(root, name)) : [];
  return new Map(names.map((dir) => [read(path.join(dir, 'gitdir'), (text) => real(path.dirname(path.resolve(dir, text.trim())))), dir]));
}

/** Every worktree of the repository: its `dir`, its `branch` or null, its `gitDir`, the note `name` there or null, and `own`, whether that names `tree`. */
function worktrees(tree, name = NOTE) {
  const dirs = gitDirs(tree);
  return worktreeEntries(tree).map((entry) => {
    const dir = real(entry.path);
    const gitDir = dirs.get(dir) || null;
    const note = gitDir && read(path.join(gitDir, name), JSON.parse);
    return { dir, branch: entry.branch, gitDir, note, own: Boolean(note) && note.tree === real(tree) };
  });
}

const gitDirOf = (dir) => lib.git(dir, ['rev-parse', '--absolute-git-dir'], { tolerate: true });

/** A copy takes no submodule along, as a plain `worktree add` takes none, whatever the host's git is set to: that is its bootstrap's. */
const ALONE = ['-c', 'submodule.recurse=false'];

/**
 * Whether a bootstrap left the process there, itself or through another: by the mark in its environment, or by the `idle` of the
 * copy's note where it wrote its title over that. What runs under a call or an agent is work all the same, as in a terminal a
 * bootstrap started, but for an agent that is the first process of its machine: every process whose parent ended is its child.
 */
function leftIdle(pid, idle = []) {
  const marked = read(`/proc/${pid}/environ`, (text) => text.split('\0').some((one) => one.startsWith(`${BOOTSTRAPPED}=`)));
  const noted = () => lineage(pid).some((above) => idle.some((one) => one.pid === above && one.start === processStart(above)));
  return (marked || noted()) && !callAbove(pid) && [undefined, 1].includes(agentAbove(pid));
}

/** What stands in the copy at `dir` as its bootstrap ends, which nobody has yet: the `idle` of its note. */
function standingIn(dir) {
  const all = processList() || [];
  const asks = isAsking(all);
  return all.filter((one) => inside(one, dir) && !asks(one.pid)).map(({ pid }) => ({ pid, start: processStart(pid) }));
}

/**
 * Read the processes once for every copy a call asks about, and return what is at work in the one it is given, each as its `pid`
 * and what `workOf` knows of it: those that stand in it, and the calls on it from another folder, as a mutate between two of its
 * tests, from their start to their end. Who only asks is left out, with what a bootstrap left, a server of terminals, and what
 * ended meanwhile.
 */
function look() {
  const all = processList();
  if (all === null) return walking;
  const asks = isAsking(all);
  return ({ dir, note }) => all.filter((one) => !isTerminals(one) && (inside(one, dir) || onTree(one, dir))).map(({ pid }) => pid)
    .filter((pid) => !asks(pid) && !leftIdle(pid, note.idle) && processStart(pid) !== null).map((pid) => ({ pid, ...workOf(pid) }));
}

/**
 * The mutate that walks the copy at `dir` by its journal, for where no process can be listed. Elsewhere its call is seen
 * itself, and the way to the journal runs git in the copy, which a second call at that moment would take for work.
 */
function walking({ dir }) {
  try {
    const mutate = mutating(dir);
    return mutate ? [{ pid: mutate.pid, wait: `the mutate call (${mutate.pid})` }] : [];
  } catch (error) {
    if (error instanceof lib.RunError) return []; // The copy, or its tie to the repository, is gone.
    throw error;
  }
}

const runs = (held) => `${held.length > 1 ? 'processes' : 'process'} ${held.map(({ pid }) => pid).join(', ')} ${held.length > 1 ? 'run' : 'runs'} in`;

/** What to do about the processes that hold a copy: end what nothing is known of when it is no work, end what an agent runs once that is over, and wait for the rest. */
function ending(held) {
  const pids = (which) => held.filter(which).map(({ pid }) => pid);
  const [unknown, run] = [pids(({ wait, agent }) => !wait && !agent), pids(({ agent }) => agent)];
  const waits = [...new Set(held.map(({ wait }) => wait).filter(Boolean))];
  return [
    unknown.length > 0 && `End what is no work there, as a daemon a test left: kill ${unknown.join(' ')}`,
    run.length > 0 && `An agent runs ${run.join(', ')} there: wait until its reviewer has answered, and end what still runs then: kill ${run.join(' ')}`,
    waits.length > 0 && `Wait for the end of ${waits.join(', ')}`,
  ].filter(Boolean).join('. ');
}

/** How many copies that stay for a process a call names on a line of their own. */
const NAMED = 3;

/**
 * The lines for the copies in `left`, each once: `{ dir, line }`, or `{ dir, held }` for one that stays for the processes in it, with
 * `none` when a dispatch goes without it. The first of those are named, and one line holds the rest, so a record keeps its own lines.
 */
function leftLines(left) {
  const copies = [...new Map([...left].sort((one, other) => Boolean(one.none) - Boolean(other.none)).map((one) => [one.dir, one])).values()];
  const stay = copies.filter(({ held }) => held).sort((one, other) => Boolean(other.none) - Boolean(one.none));
  const rest = stay.slice(NAMED);
  return [
    ...copies.filter(({ line }) => line).map(({ line }) => line),
    ...stay.slice(0, NAMED).map(({ dir, held, none }) => (none ? `a dispatch below has no copy: ${runs(held)} ${dir}. ${ending(held)}, then make this call again`
      : `left the reviewer's copy ${dir}: ${runs(held)} it, it goes with a later review call. ${ending(held)}`)),
    ...(rest.length === 0 ? [] : [`left ${rest.length} more of the reviewers' copies, with processes in them too, and they go with a later review call. ` +
      ending(rest.flatMap(({ held }) => held))]),
  ];
}

/**
 * A detached worktree at `dir` on `head`, noted as `note` and without the globs it names: a new one, the copy of
 * this tree there put back as committed, unless a process is at work in it, or that copy as it is when it already stood at
 * `head`. Returns its note's file, the note of a copy left as it is, the `idle` of one put back, and whether it was `made`. The note stands before
 * a file does, so one cut off is known as this tree's. A path that is taken is asked `again` once no removal is under way there.
 */
function place(tree, dir, head, note, again = true) {
  const there = fs.existsSync(dir);
  const found = worktrees(tree).find((entry) => entry.dir === dir);
  // A folder somebody put where a copy was is no worktree, and git would work in the repository around it.
  const own = found && found.own && !found.branch && (!there || gitDirOf(dir) === found.gitDir);
  if ((found || there) && !own) {
    if (!again) throw new lib.RunError(`${dir} exists and is no copy of this tree`, 'PATH_TAKEN');
    awaitGone(dir);
    return place(tree, dir, head, note, false);
  }
  if (there) {
    const file = path.join(found.gitDir, NOTE);
    if (found.note.head === head) return { file, standing: found.note };
    const { idle } = found.note;
    const held = look()(found);
    if (held.length > 0) throw Object.assign(new lib.RunError(`${runs(held)} ${dir}, so it is not put back to HEAD`, 'COPY_IN_USE'), { held });
    const past = found.note.without || [];
    save(file, { ...note, idle, ...(past.length > 0 ? { without: [...new Set([...past, ...(note.without || [])])] } : {}) });
    const flags = [...ALONE, ...sparseFlags(tree, dir, note.without || [], past)];
    // What its last reviewer broke or left goes; what git ignores, as an install, stays.
    lib.git(dir, [...flags, 'reset', '-q', '--hard']);
    lib.git(dir, ['clean', '-fdq']);
    lib.git(dir, [...flags, 'checkout', '-q', '--detach', head]);
    return { file, standing: null, idle };
  }
  // -f takes the path from what git still holds there, and that is this tree's own copy whose folder is gone.
  lib.git(tree, ['worktree', 'add', '-q', '--no-checkout', ...(found ? ['-f'] : []), '--detach', dir, head]);
  const file = path.join(gitDirOf(dir), NOTE);
  save(file, note);
  try {
    lib.git(dir, [...ALONE, ...sparseFlags(tree, dir, note.without || []), 'checkout', '-qf', '--detach', head]);
  } catch (error) {
    // Half a copy, as on a full disk, serves nobody and holds what the next one needs.
    lib.git(tree, ['worktree', 'remove', '--force', dir], { tolerate: true });
    throw error;
  }
  return { file, standing: null, made: true };
}

const save = (file, note) => atomicWrite(file, `${JSON.stringify(note)}\n`);

/**
 * The copy for `name`, made, put back or left to its reviewer, and its bootstrap: `{ dir, line, left }`,
 * `line` the dispatch's. `dir` is null when there is none, and the line then says how to make one.
 * `left` holds this copy when a process keeps it, for the lines of the print beside the dispatch (`sweptLines`).
 * `read` holds the paths its reviewer reads, which no copy goes without, `joint` what the note of a joint one adds, and `serves`
 * whose review any other is for.
 */
function reviewerCopy(tree, config, name, { read: paths = [], joint = {}, serves = null } = {}) {
  const dir = copyPath(tree, name);
  const head = lib.git(tree, ['rev-parse', 'HEAD']);
  const without = leftOut(config, paths);
  const note = { tree: real(tree), ...joint, ...(without.length > 0 ? { without } : {}) };
  let placed;
  try {
    placed = place(tree, dir, head, note);
  } catch (error) {
    if (!(error instanceof lib.RunError)) throw error;
    return { dir: null, left: error.held ? [{ dir, held: error.held, none: true }] : [], line: `  copy none: ${error.message}. Read here, and break and run nothing in this tree: make a detached worktree beside it for that` };
  }
  const { file, standing, idle, made } = placed;
  // A copy left as it is goes without what it was made without.
  const kept = { ...(standing ? { ...standing, ...joint, done: undefined } : note), ...(serves ? { serves } : {}) };
  let failed = '';
  if (!standing || standing.failed) {
    const commands = (config.worktree && config.worktree.bootstrap) || [];
    const done = bootstrap(dir, `review-${name}`, commands, { root: lib.primaryRoot(tree) });
    failed = done.ok ? '' : `, though its worktree.bootstrap ${done.log ? `failed -> ${done.log}` : `left ${done.dirty.slice(0, 5).join(', ')} changed`}`;
    // One left as it is may have its reader at work, so what came there since is not taken for the bootstrap's.
    save(file, { ...kept, ...(standing ? {} : { idle: done.results.length > 0 ? standingIn(dir) : idle }), head, failed });
  } else if (joint.for || standing.done || (serves && !standing.serves)) save(file, kept);
  if (made && !failed) noteSize(tree, dir);
  const files = joint.for && joint.for.length > 1 ? 'review files' : 'review file';
  // One text for every print, since a dispatch sent again is the one that went out, and it may go to a new reviewer.
  return {
    dir,
    left: [],
    line: `  copy ${dir}: read, break and run in this folder alone${failed}${withoutWords(kept.without || [])}; the tree in the write line takes your ${files} and nothing else; ` +
      `to clear what a reviewer before you left there, run git checkout -qf --detach ${head} && git clean -fdq`,
  };
}

/** How a copy that no record removes goes. */
const byHand = (dir) => `When it is nobody's, remove it with git worktree remove ${dir}`;

/** How long a removal another call has under way is waited for. */
const TAKEN_MS = 5000;

/** Whether a process removes the copy at `dir` at this moment. This call's own removal, failed halfway, is none any more. */
const goes = (dir) => (processList() || []).some(({ args }) => args.includes('remove') && args.includes(dir));

/** Wait until no process removes the copy at `dir` any more. */
function awaitGone(dir) {
  for (const end = Date.now() + TAKEN_MS; goes(dir) && Date.now() < end;) sleepSync(50);
}

/** Remove one copy of the tree, or say why it stays, for `leftLines`. One that another call takes away at this moment is waited for, and no longer there to name. */
function removeOne(tree, { dir, branch, gitDir }) {
  if (branch) return [{ dir, line: `left the reviewer's copy ${dir}: it stands on branch ${branch}. ${byHand(dir)}` }];
  if (lib.git(tree, ['worktree', 'remove', '--force', dir], { tolerate: true }) !== null) return [];
  awaitGone(dir);
  return fs.existsSync(dir) || fs.existsSync(gitDir) ? [{ dir, line: `left the reviewer's copy ${dir}: remove it with git worktree remove --force ${dir}` }] : [];
}

const jointCopies = (tree) => worktrees(tree).filter(({ own, note }) => own && Array.isArray(note.for));
const noteOf = ({ gitDir }) => path.join(gitDir, NOTE);

/**
 * Remove a copy no item needs any more, or mark it `done` while the processes in `held` are at work in it, and say so for `leftLines`. Another
 * call may have removed it or given it out again while this one looked, and its note tells: that copy is no longer this call's.
 */
function letGo(tree, copy, held) {
  if (JSON.stringify(read(noteOf(copy), JSON.parse)) !== JSON.stringify(copy.note)) return [];
  if (copy.branch || held.length === 0) return removeOne(tree, copy);
  save(noteOf(copy), { ...copy.note, done: true });
  return [{ dir: copy.dir, held }];
}

/** What a record wrote under the review file `rel`, as `commit` holds it, or null for a file without. */
function signedAt(tree, commit, rel) {
  const text = lib.git(tree, ['show', `${commit}:${rel}`], { tolerate: true });
  try {
    const doc = text === null ? null : lib.parseYaml(text);
    return isMap(doc) && RECORDED_KEYS.every((key) => doc[key]) ? RECORDED_KEYS.map((key) => doc[key]).join(' ') : null;
  } catch (error) {
    if (error instanceof lib.RunError) return null;
    throw error;
  }
}

/** The review the ledger of `commit` holds of an item, or null. */
function ledgerAt(tree, commit, intent, id) {
  const item = itemAt(tree, commit, intent, id);
  return item && item.review_commit ? [item.review_commit, item.review_hash, item.reviewed_at].join(' ') : null;
}

/**
 * Whether HEAD holds a record of the review file `rel` made since the commit `at`, of an item that `id` of `intent`. Another text of the
 * file is none: a commit of everything there is, as a sibling makes, takes in what a reader wrote so far. So the keys only a record
 * writes have to be there and new, which a reader that goes on in the recorded file leaves as they were, and the ledger has to hold
 * a new review of the item, which no reader writes. The intent's own review stands in no ledger. What git cannot tell is no.
 */
function recordedSince(tree, rel, at, { intent, id } = {}) {
  const now = signedAt(tree, 'HEAD', rel);
  if (now === null || lib.git(tree, ['cat-file', '-e', `${at}^{commit}`], { tolerate: true }) === null || now === signedAt(tree, at, rel)) return false;
  if (!id) return true;
  const review = ledgerAt(tree, 'HEAD', intent, id);
  return review !== null && review !== ledgerAt(tree, at, intent, id);
}

/** Whose review the `note` of a copy says it is for, in the shape of a joint one's, `for` empty for the intent's own; null where it says none. */
function servesOf({ for: ids, serves, head, since, ...note }) {
  if (ids) return { ...note, for: ids, since };
  const own = serves && serves.item ? [serves.item] : [];
  return serves ? { ...serves, for: own, at: head, since, landed: serves.landed ? own : [] } : null;
}

/**
 * The items of a joint copy's `note` that still owe the round it was printed for: live, or `landed` before that print, and with
 * no record of it since in the file of its lens.
 */
function owing(tree, ledger, { intent, lens, for: ids, at, since = {}, landed = [] }) {
  const { items = [] } = ledger.intents.find((entry) => entry.id === intent) || {};
  const recorded = (id) => recordedSince(tree, lensPath(intent, id, lens), since[id] || at, { intent, id });
  return ids.filter((id) => items.some((item) => item.id === id && !isDeferred(item.status) && (landed.includes(id) || !isComplete(item.status))) && !recorded(id));
}

/**
 * Strike from every joint copy the items that owe its round no more, and remove each that serves none, with every copy marked
 * `done` and those at `wanted`. Returns those that would not go, for `leftLines`.
 */
function sweep(tree, wanted = []) {
  const copies = worktrees(tree).filter(({ dir, own, note }) => own && (note.done || note.for || wanted.includes(dir)));
  if (copies.length === 0) return [];
  const ledger = lib.readLedger(tree);
  const going = copies.filter((copy) => {
    const left = copy.note.for ? owing(tree, ledger, copy.note) : [];
    if (left.length > 0 && left.length < copy.note.for.length) save(noteOf(copy), { ...copy.note, for: left });
    return left.length === 0;
  });
  if (going.length === 0) return [];
  const at = look();
  return going.flatMap((copy) => letGo(tree, copy, copy.branch ? [] : at(copy)));
}

/** Sweep once for a print, after its last dispatch has its copy, and say what stayed, with the copies in `left` a dispatch goes without. */
const sweptLines = (tree, left) => leftLines([...left, ...sweep(tree)]);

/** The delta of `ids` goes out to another reader of `lens`: strike them from every joint copy but the one at `kept`, which is theirs. */
function printedAnew(tree, intent, ids, lens, kept = null) {
  for (const copy of jointCopies(tree)) {
    if (copy.dir === kept || copy.note.intent !== intent || copy.note.lens !== lens) continue;
    save(noteOf(copy), { ...copy.note, for: copy.note.for.filter((id) => !ids.includes(id)) });
  }
}

/** The name of the copy the reviewer of one lens of an item gets. */
const copyName = (id, lens) => `${id}-${lens}`;

/**
 * The copy for the reader of one lens of one item alone, over its `paths` from the commit `from`. A record that `waits`
 * on that lens prints it again while the first reader may be at work, so that one keeps its joint copy. A copy a
 * process keeps is added to `left`, which the print of every lens of the item shares. `name` stands for the lens in the name
 * of the copy of one of several readers, since each breaks and runs in its own (run-review-parts.cjs).
 */
function itemCopy(tree, { intent, item, config, waits, left }, lens, from, paths, name = lens) {
  if (!waits) printedAnew(tree, intent.id, [item.id], lens);
  const copy = reviewerCopy(tree, config, copyName(item.id, name), { read: readBy(tree, config, from, paths), serves: { intent: intent.id, item: item.id, lens, landed: isComplete(item.status) } });
  left.push(...copy.left);
  return copy;
}

/** The name of the one copy for the reader of one lens over the items `ids`, in the order of their names: one per set of them. */
const jointName = (intent, ids, lens) => `items-${crypto.createHash('sha256').update([intent, ...ids].join('\n')).digest('hex').slice(0, 8)}-${lens}`;

/** That copy, for the delta or the first review each of them owes. */
function jointCopy(tree, config, intent, ids, lens, read) {
  const name = jointName(intent, ids, lens);
  printedAnew(tree, intent, ids, lens, copyPath(tree, name));
  const { items = [] } = lib.readLedger(tree).intents.find((entry) => entry.id === intent) || {};
  const landed = items.filter((item) => ids.includes(item.id) && isComplete(item.status)).map((item) => item.id);
  return reviewerCopy(tree, config, name, { read, joint: { intent, lens, landed, for: ids, at: lib.git(tree, ['rev-parse', 'HEAD']), since: {} } });
}

/**
 * Remove what the record of item `id` leaves behind: the copies of its readers, also where more of them shared a lens, and the
 * item from each joint one. When it `asked` its contract reviewer for an answer, that one breaks and runs in its copy once more,
 * so it stays until the answer's record.
 */
function recordedCopies(tree, intent, id, asked) {
  for (const copy of asked ? worktrees(tree).filter(({ own }) => own) : []) {
    const serves = servesOf(copy.note);
    if (!serves || serves.intent !== intent || serves.lens !== 'contract' || !serves.for.includes(id)) continue;
    save(noteOf(copy), { ...copy.note, since: { ...copy.note.since, [id]: lib.git(tree, ['rev-parse', 'HEAD']) } });
  }
  return removeCopies(tree, LENSES.filter((lens) => !asked || lens !== 'contract').flatMap(partNames).map((name) => copyName(id, name)));
}

/**
 * Remove the copies of `tree` for `names`, or every one without them. Returns the lines for each that
 * would not go, and for each worktree under such a name that nothing says is a copy of this tree. With
 * `names` the joint copies that serve no item any more go too, and one a process is at work in stays.
 */
function removeCopies(tree, names = null) {
  const wanted = names && names.map((name) => copyPath(tree, name));
  const all = worktrees(tree);
  // The copy of another tree, and a tree on its own branch, are known to be somebody's.
  const strange = all.filter(({ dir, branch, note, own }) => !own && !note && !branch && (wanted ? wanted.includes(dir) : dir.startsWith(stem(tree))))
    .map(({ dir }) => ({ dir, line: `left ${dir}: a detached worktree under the name of a reviewer's copy, and nothing in it says it is one of ${real(tree)}. ${byHand(dir)}` }));
  return leftLines([...strange, ...(wanted ? sweep(tree, wanted) : all.filter(({ own }) => own).flatMap((copy) => removeOne(tree, copy)))]);
}

const ANSWER = 'the reviewer that wrote this file may answer criterion ';

/** What a record says to the reviewer of `rel` whose mutants for `criteria` read no verdict: its copy stays for the answer. */
const answerLine = (tree, rel, criteria) => `${ANSWER}${criteria.join(', ')} now: ` +
  `another line or another test under mutants in ${path.join(tree, rel)}, or the same entry without caught and why where a kill ended its run, then the same record call`;

/** Whether the lines of a record ask its contract reviewer for an answer. */
const asksAnswer = (lines) => lines.some((line) => line.startsWith(ANSWER));

/** The tree `dir` is a copy of, by its note, or `dir` itself when it is no copy. */
function copiedTree(dir) {
  const gitDir = gitDirOf(dir);
  const note = gitDir && read(path.join(gitDir, NOTE), JSON.parse);
  return note ? note.tree : dir;
}

module.exports = {
  answerLine, asksAnswer, byHand, copiedTree, copyName, copyPath, gitDirOf, itemCopy, jointCopy, jointName, letGo, look, owing, recordedCopies, recordedSince, removeCopies, reviewerCopy, runs, servesOf, sweptLines, worktrees,
};
