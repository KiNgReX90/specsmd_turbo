'use strict';

/**
 * What a fold of the base brought into an item's window, as verify-item reads it. A fold is the
 * base range HEAD took in since a baseline: from the last base commit the baseline held to the
 * base tip HEAD holds now, merged or fast-forwarded, one range per base ref, however many folds
 * it took, and one per fold of a base rewritten since, read from what HEAD merged. A landing the host
 * orders into a run is a fold beside them, one range per merge (run-landing.cjs). In a file the
 * item also changed, a line those ranges added is the base's (`baseLines`), and a path an
 * accepted dispatch recorded that changed since by their change alone is the base's too
 * (`foldedAlone`). Whether a fold made one change between two snapshots, `foldReader` tells.
 * Which folds hold bytes a person wrote, `handFolds` tells: the review shows its reader such a
 * resolution, and verify-item names the fold it came by (run-fold-hand.cjs).
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { createHash } = require('crypto');
const { spawnSync } = require('child_process');

const lib = require('./run-lib.cjs');
const { identity } = require('./run-snapshot.cjs');
const { heldBefore, landingsSince, onLanding, ownMerges, withRange } = require('./run-landing.cjs');
const { parseAddedLines } = require('./run-test-files.cjs');

const DIFF_FLAGS = ['--full-index', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv', '-U0'];
const literal = (file) => `:(literal)${file}`;
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/**
 * The fold ranges `{ held, tip }` since the baseline at `head`, each a part of the base `at` holds
 * that `head` did not. First per ref of `base`, the base tip `at` holds. Then per two-parent merge
 * on `at`'s own line since `head` whose second parent no base ref holds but was the base: every
 * commit it holds beyond a ref has a commit of the same patch on that ref, git's own test, so a
 * base rebased or amended since the fold (`merge` names that merge). Last, oldest first, per merge of
 * a landing (`onLanding`), what it holds beyond its first parent (`landing` names that merge). A range
 * holds no commit `head` or an earlier range holds, so no reader sees a commit twice, and one they
 * cover is dropped. On the base branch itself nothing is a fold.
 */
function foldRanges(tree, head, base, at = 'HEAD') {
  if (!base || !head || lib.currentBranch(tree) === base) return [];
  const ranges = [];
  const refs = [];
  const holds = [head];
  const take = (tip, merge) => {
    const held = lib.git(tree, ['merge-base', tip, ...holds], { tolerate: true });
    if (!held || held === tip || (merge && !refs.some((ref) => samePatches(tree, ref, tip)))) return;
    ranges.push(merge ? { held, tip, merge } : { held, tip });
    holds.push(tip);
  };
  for (const ref of [base, `origin/${base}`]) {
    const tip = lib.git(tree, ['merge-base', at, ref], { tolerate: true });
    if (!tip) continue;
    refs.push(ref);
    take(tip);
  }
  // An octopus merge, a merge off `at`'s own line, and a second parent a base ref holds are read as above.
  const merges = ownMerges(tree, head, at);
  const beyond = new Set(merges.length > 0 ? lib.gitLines(tree, ['rev-list', ...merges.map((row) => row[2]), '--not', ...refs]) : []);
  for (const [merge, , second] of merges) if (beyond.has(second)) take(second, merge);
  // A merge of the base, or of one rewritten since, is covered by now, so nothing of it is left to a landing.
  for (const [merge, first, second] of merges.reverse()) {
    const held = onLanding(tree, second, merge) ? heldBefore(tree, second, [first, ...holds]) : null;
    if (!held || held === second) continue;
    ranges.push({ held, tip: second, landing: merge });
    holds.push(second);
  }
  return ranges;
}

/**
 * The run's own part of `from..to` when landings ride in it, or null when none does: `start`, the tree of
 * `from` with the change of each fold in it, `landed`, the commits the landings brought, whose messages
 * speak for the landing alone, and their `tips`. Two landings that conflict leave the markers in `start`,
 * so what resolved them reads as the run's own, and a change git cannot put there stays in the part whole.
 * On the base branch itself nothing rides: a landing merged there has landed.
 */
function ownPart(tree, base, from, to) {
  const rode = lib.currentBranch(tree) === base ? [] : landingsSince(tree, from, to);
  if (rode.length === 0) return null;
  const start = foldRanges(tree, from, base, to).reduce((ours, range) => withRange(tree, ours, range) || ours, from);
  return { start, landed: new Set(rode.flatMap(({ commits }) => commits)), tips: rode.map(({ tip }) => tip) };
}

/** Whether every commit `commit` holds beyond `ref` has a commit of the same patch on `ref`. */
function samePatches(tree, ref, commit) {
  return lib.git(tree, ['rev-list', '--count', '--cherry-pick', '--right-only', '--no-merges', `${ref}...${commit}`]) === '0';
}

/** The hunks of a `-U0` diff as { from, removed, added }: `from` the first old line, or the line an insertion follows. */
function hunksOf(diff) {
  const hunks = [];
  for (const raw of String(diff).split('\n')) {
    const hunk = /^@@ -(\d+)(?:,(\d+))? \+\d+(?:,(\d+))? @@/.exec(raw);
    if (hunk) hunks.push({ from: Number(hunk[1]), removed: hunk[2] === undefined ? 1 : Number(hunk[2]), added: hunk[3] === undefined ? 1 : Number(hunk[3]) });
  }
  return hunks;
}

/** Where old line `line` stands in the new file after `hunks`, or null when the diff changed it. */
function carried(hunks, line) {
  let shift = 0;
  for (const hunk of hunks) {
    if (hunk.removed === 0 ? line <= hunk.from : line < hunk.from) break;
    if (hunk.removed > 0 && line < hunk.from + hunk.removed) return null;
    shift += hunk.added - hunk.removed;
  }
  return line + shift;
}

/**
 * The lines of `file` as `git` reads the item's tree (a scratch index holding it, `--cached`)
 * that a fold range added and nothing changed since, by their 1-based number in the tree: each
 * line the range added at the base tip, followed into the tree by the diff from that tip. A line
 * the item wrote itself, the same text included, is a change of that diff and never one of these.
 */
function baseLines(git, ranges, file) {
  const lines = new Set();
  for (const { held, tip } of ranges) {
    const added = parseAddedLines(git(['diff', ...DIFF_FLAGS, held, tip, '--', literal(file)]));
    if (added.length === 0) continue;
    const hunks = hunksOf(git(['diff', '--cached', ...DIFF_FLAGS, tip, '--', literal(file)]));
    for (const entry of added) {
      const line = carried(hunks, entry.line);
      if (line !== null) lines.add(line);
    }
  }
  return lines;
}

function blob(tree, commit, file) {
  return lib.git(tree, ['rev-parse', '--verify', '--quiet', `${commit}:${file}`], { tolerate: true });
}

function bytesOf(tree, id, how = ['blob']) {
  const result = spawnSync('git', ['cat-file', ...how, id], { cwd: tree, maxBuffer: 256 * 1024 * 1024 });
  return result.status === 0 ? result.stdout : null;
}

/** The newest commit of HEAD's own line since `since`, `since` included, whose `file` hashes to `hash`. */
function commitHolding(tree, since, file, hash) {
  const commits = [...lib.gitLines(tree, ['rev-list', '--first-parent', `${since}..HEAD`], { tolerate: true }), since];
  const seen = new Map();
  for (const commit of commits) {
    const id = blob(tree, commit, file);
    if (!id) continue;
    if (!seen.has(id)) {
      const bytes = bytesOf(tree, id);
      seen.set(id, bytes !== null && sha256(bytes) === hash);
    }
    if (seen.get(id)) return commit;
  }
  return null;
}

/** The `merge` attribute of `file`, as git reads it for a merge: `unspecified`, `set`, `unset`, or the name of a driver. */
const mergeAttribute = (tree, file) => (lib.git(tree, ['check-attr', '-z', 'merge', '--', file], { tolerate: true }) || '').split('\0')[2];

/**
 * The clean three-way merge of the bytes `ours` of `file` with the base's change from `held` to `tip`, as
 * bytes, or null on a conflict. It merges as git does for that path: a file under `merge=union` takes the
 * lines of both sides, and one under `-merge` or `merge=binary` is left to a person whenever both changed it.
 */
function mergeBytes(tree, file, ours, held, tip) {
  const driver = mergeAttribute(tree, file);
  if (driver === 'unset' || driver === 'binary') return null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inferno-fold-'));
  try {
    const sides = [['ours', ours], ['held', bytesOf(tree, held)], ['tip', bytesOf(tree, tip)]].map(([name, bytes]) => {
      const side = path.join(dir, name);
      fs.writeFileSync(side, bytes);
      return side;
    });
    const result = spawnSync('git', ['merge-file', '-p', ...(driver === 'union' ? ['--union'] : []), ...sides], { cwd: tree, maxBuffer: 256 * 1024 * 1024 });
    return result.status === 0 ? result.stdout : null;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Whether the change of `file` from the accepted snapshot `accepted` to the tree `now` is the
 * base's alone: the item's accepted bytes, committed on HEAD's own line, merged cleanly with what
 * the base changed in that file since that commit, range by range, give the bytes the tree holds
 * now. No commit is in two ranges, so each change is merged once. Anyone else's change since, a
 * merge resolved by hand included, is not.
 */
function foldedAlone(tree, base, accepted, now, file) {
  const before = accepted.files[file];
  const after = now.files[file];
  if (!before || !after || before.kind !== 'file' || after.kind !== 'file' || before.executable !== after.executable) return false;
  const holder = commitHolding(tree, accepted.head_sha, file, before.hash);
  if (!holder) return false;
  let merged = bytesOf(tree, blob(tree, holder, file));
  for (const { held, tip } of foldRanges(tree, holder, base)) {
    const [from, to] = [blob(tree, held, file), blob(tree, tip, file)];
    if (!from || !to || from === to) continue;
    // Bytes the range starts from take its end whole, which a binary file needs: git merges none.
    merged = merged.equals(bytesOf(tree, from)) ? bytesOf(tree, to) : mergeBytes(tree, file, merged, from, to);
    if (merged === null) return false;
  }
  return sha256(merged) === after.hash;
}

/**
 * Whether a snapshot that names `file` as `named` (`identity` in run-snapshot.cjs) holds there what
 * git holds under `mode` and `id`: a file's bytes as git stores them or as a checkout writes them,
 * and a submodule by its commit, or with no checkout of its own, as a fold that adds one leaves it.
 */
function holds(tree, [mode, id], file, named) {
  if (!mode || /^0+$/.test(mode)) return named === 'none';
  if (mode === '160000') return [`commit ${id} -`, 'commit null -'].includes(named);
  const is = (kind, bytes) => bytes !== null && named === `${kind} ${sha256(bytes)} ${mode === '100755' ? 'x' : '-'}`;
  if (mode === '120000') return is('symlink', bytesOf(tree, id));
  return is('file', bytesOf(tree, id)) || is('file', bytesOf(tree, id, ['--filters', `--path=${file}`]));
}

/** Whether a snapshot that names `file` as `named` holds there what `commit` holds. */
function heldAt(tree, commit, file, named) {
  const [mode, , id] = (lib.git(tree, ['ls-tree', commit, '--', file], { tolerate: true }) || '').split(/\s/);
  return holds(tree, [mode, id], file, named);
}

/** How a line ends that a clone without the whole history may owe to the commits it lacks, a fold's own parents among them. Nothing in any other. */
const shallowEnd = (tree) => (lib.git(tree, ['rev-parse', '--is-shallow-repository'], { tolerate: true }) === 'true'
  ? '. This clone is shallow and lacks the commits before its edge, which a fold is read from: run git fetch --unshallow, then this step again' : '');

/** Each path `to` changed since `from`, with what git holds there on both sides as `[mode, id]`. */
function changesOf(tree, from, to) {
  let fields;
  try {
    fields = lib.git(tree, ['diff', '--raw', '--no-abbrev', '--no-renames', '-z', from, to]).split('\0');
  } catch (error) {
    const end = shallowEnd(tree);
    throw end ? new lib.RunError(`${error.message.replace(/\.$/, '')}${end}`, 'GIT') : error;
  }
  const changes = new Map();
  for (let index = 0; index + 1 < fields.length; index += 2) {
    const [was, is, wasId, isId] = fields[index].slice(1).split(' ');
    changes.set(fields[index + 1], { was: [was, wasId], is: [is, isId] });
  }
  return changes;
}

/** Git's own merge of `theirs` into `ours`: the tree it writes, and the paths it could not merge. Null with a git that has no `merge-tree --write-tree`. */
function autoMerge(tree, ours, theirs) {
  const result = spawnSync('git', ['merge-tree', '--write-tree', '-z', '--name-only', '--no-messages', ours, theirs],
    { cwd: tree, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (result.status !== 0 && result.status !== 1) return null;
  const [merged, ...conflicted] = result.stdout.split('\0').filter(Boolean);
  return merged ? { merged, conflicted: new Set(conflicted) } : null;
}

/**
 * Git's own merge of `tip` into `ours`, as a function that tells whether it left `file` as `entry`
 * (`[mode, id]`) or in conflict. Nothing is, with a git that cannot tell (`autoMerge`).
 */
function mergeOf(tree, ours, tip) {
  const merge = autoMerge(tree, ours, tip);
  return (file, [mode, id]) => {
    if (!merge || merge.conflicted.has(file)) return Boolean(merge);
    const [was, , left] = (lib.git(tree, ['ls-tree', merge.merged, '--', file], { tolerate: true }) || '').split(/\s/);
    return was ? was === mode && left === id : /^0+$/.test(mode);
  };
}

/**
 * Whether a fold of `base` made the change of a path between two snapshots, as a function of the
 * two and the path. What the earlier one holds moves along the first-parent line between their
 * heads only at a commit that takes the base or a landing in (`foldRanges` up to that commit, merged or
 * fast-forwarded), and only at a path the range it took changed, or one git's own merge carries the
 * change into, a file the intent moved. That commit's bytes are read as they stand, so a
 * conflict resolved by hand is the fold's. An edit a fold makes to any other path, any other
 * commit's change, and a change after the last fold are not the fold's.
 */
function foldReader(tree, base) {
  const known = new Map();
  const steps = (from, to) => {
    if (foldRanges(tree, from, base, to).length === 0) return [];
    return lib.gitLines(tree, ['rev-list', '--first-parent', '--reverse', `${from}..${to}`])
      .map((commit) => ({ commit, changes: changesOf(tree, `${commit}^`, commit), taken: null, merges: null }));
  };
  // Read at the first path that asks: a commit whose paths nobody asks for costs one diff.
  const takes = (step, file) => {
    const ranges = step.taken && step.merges ? [] : foldRanges(tree, `${step.commit}^`, base, step.commit);
    step.taken = step.taken || new Set(ranges.flatMap(({ held, tip }) => [...changesOf(tree, held, tip).keys()]));
    if (step.taken.has(file)) return true;
    step.merges = step.merges || ranges.map(({ tip }) => mergeOf(tree, `${step.commit}^`, tip));
    return step.merges.some((left) => left(file, step.changes.get(file).is));
  };
  return (before, after, file) => {
    const [from, to] = [before.head_sha, after.head_sha];
    const key = `${from} ${to}`;
    if (!known.has(key)) known.set(key, steps(from, to));
    let state = null;
    const stands = (entry) => (state ? String(state) === String(entry) : holds(tree, entry, file, identity(before, file)));
    for (const step of known.get(key).filter(({ changes }) => changes.has(file))) {
      const { was, is } = step.changes.get(file);
      if (stands(is)) continue;
      if (!takes(step, file) || !stands(was)) return false;
      state = is;
    }
    return state !== null && holds(tree, state, file, identity(after, file));
  };
}

/**
 * The paths a person decided in the merge commit `fold` of `ours` and `theirs`: those git's own merge of the two
 * left in conflict, and those the commit holds otherwise than that merge wrote them, conflict or none. What git
 * merges by a rule of the host (`merge=union`) is git's. None with a git that cannot tell (`autoMerge`).
 */
function decidedByHand(tree, fold, ours, theirs) {
  const merge = autoMerge(tree, ours, theirs);
  return merge ? [...new Set([...merge.conflicted, ...changesOf(tree, merge.merged, fold).keys()])].sort() : [];
}

/** The paths among those that git's own merge left in conflict: a person resolved these, and edited the others. */
const resolvedIn = (tree, fold, ours, theirs) => [...(autoMerge(tree, ours, theirs) || { conflicted: [] }).conflicted].sort();

/**
 * The folds from `from` to HEAD that a person finished or edited, oldest first, each as `{ fold, files }`: the merge
 * commit on HEAD's own line, and the paths `read` names in it, those that person decided or resolved. A fold is a
 * merge of `base`, a base rewritten since included, or of a landing, as `foldRanges` reads one. Without a `base` any merge is one.
 */
function handFolds(tree, from, base = null, read = decidedByHand) {
  if (base !== null && lib.currentBranch(tree) === base) return [];
  const refs = [base, `origin/${base}`].filter((ref) => base !== null && lib.git(tree, ['rev-parse', '--verify', '--quiet', ref], { tolerate: true }));
  return lib.gitLines(tree, ['rev-list', '--first-parent', '--reverse', '--min-parents=2', '--parents', `${from}..HEAD`], { tolerate: true })
    .map((row) => row.split(' '))
    .filter(([fold, , second]) => base === null || refs.some((ref) => samePatches(tree, ref, second)) || onLanding(tree, second, fold))
    .map(([fold, ours, theirs]) => ({ fold, files: read(tree, fold, ours, theirs) }))
    .filter(({ files }) => files.length > 0);
}

module.exports = {
  autoMerge, baseLines, carried, commitHolding, foldRanges, foldReader, foldedAlone, heldAt, hunksOf,
  decidedByHand,
  handFolds, ownPart,
  resolvedIn,
  shallowEnd,
};
