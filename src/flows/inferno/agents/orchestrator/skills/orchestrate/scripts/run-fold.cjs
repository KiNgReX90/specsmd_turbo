'use strict';

/**
 * What a fold of the base brought into an item's window, as verify-item reads it. A fold is the
 * base range HEAD took in since a baseline: from the last base commit the baseline held to the
 * base tip HEAD holds now, merged or fast-forwarded, one range per base ref, however many folds
 * it took, one more for each further tip of the base where a merge brought several that do not hold
 * each other, and one per fold of a base rewritten since, read from what HEAD merged. A landing the host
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
const { createHash, randomUUID } = require('crypto');
const { spawnSync } = require('child_process');

const lib = require('./run-lib.cjs');
const { identity } = require('./run-snapshot.cjs');
const { asCommit, heldBefore, heldOfBase, landingsSince, onLanding, ownMerges, withRange } = require('./run-landing.cjs');
const { parseAddedLines } = require('./run-test-files.cjs');

const DIFF_FLAGS = ['--full-index', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv', '-U0'];
const literal = (file) => `:(literal)${file}`;
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** The most output one batch of blobs is held in memory for. A larger blob is read by itself. */
const BATCH_BYTES = 64 * 1024 * 1024;

/**
 * The fold ranges `{ held, tip }` since the baseline at `head`, each a part of the base `at` holds
 * that `head` did not. First per ref of `base`, each base tip `at` holds: asked for one, git names one
 * of several, and what the others brought would read as the run's own (`several` marks them). Then per two-parent merge
 * on `at`'s own line since `head` whose second parent no base ref holds but was the base: every
 * commit it holds beyond a ref has a commit of the same patch on that ref, git's own test, so a
 * base rebased or amended since the fold (`merge` names that merge). Last, oldest first, per merge of
 * a landing (`onLanding`), what it holds beyond its first parent (`landing` names that merge). A range
 * holds no commit `head` or an earlier range holds, so no reader sees a commit twice, and one they
 * cover is dropped. It starts from all its tip shares with them (`heldOfBase`): from one of several it would
 * name what an earlier fold brought, and an edit made there in this fold's merge would read as the base's.
 * On the base branch itself nothing is a fold.
 */
function foldRanges(tree, head, base, at = 'HEAD') {
  if (!base || !head || lib.currentBranch(tree) === base) return [];
  const ranges = [];
  const refs = [];
  const holds = [head];
  const asked = new Set();
  const take = (tip, how) => {
    // A tip both refs name is asked for once.
    if (asked.has(tip)) return;
    asked.add(tip);
    const held = heldOfBase(tree, tip, holds);
    if (!held || held === tip || (how.merge && !refs.some((ref) => samePatches(tree, ref, tip)))) return;
    ranges.push({ held, tip, ...how });
    holds.push(tip);
  };
  for (const ref of [base, `origin/${base}`]) {
    const found = lib.git(tree, ['merge-base', '--all', at, ref], { tolerate: true });
    if (!found) continue;
    refs.push(ref);
    const tips = found.split('\n');
    for (const tip of tips) take(tip, tips.length > 1 ? { several: true } : {});
  }
  // An octopus merge, a merge off `at`'s own line, and a second parent a base ref holds are read as above.
  const merges = ownMerges(tree, head, at);
  const beyond = new Set(merges.length > 0 ? lib.gitLines(tree, ['rev-list', ...merges.map((row) => row[2]), '--not', ...refs]) : []);
  for (const [merge, , second] of merges) if (beyond.has(second)) take(second, { merge });
  // A merge of the base, or of one rewritten since, is covered by now, so nothing of it is left to a landing.
  for (const [merge, first, second] of merges.reverse()) {
    const held = onLanding(tree, second, merge) ? heldBefore(tree, second, [first, ...holds], refs) : null;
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

/** The digest of a blob as git stores it, or with a `file` as a checkout writes it there. Null when git cannot tell. */
function digestOf(tree, id, file = '') {
  const bytes = bytesOf(tree, id, file ? ['--filters', `--path=${file}`] : ['blob']);
  return bytes === null ? null : sha256(bytes);
}

/**
 * The digests of many blobs from as few git processes as hold them, by the key each is asked under: `<id> ` for the
 * bytes git stores and, `filtered`, `<id> <path>` for those a checkout writes there. A batch that breaks off, past
 * `limit` or at a filter that fails, goes on after what it told. What it leaves out is `digestOf`'s: an object git
 * lacks, and a path git reads otherwise from a line, as one that starts with a blank. No path may hold a line break, and
 * no `filtered` key an object git lacks. Git names the stored size of a filtered blob, so a mark no blob can hold
 * parts one from the next.
 */
function digestsOf(tree, keys, filtered = false, limit = BATCH_BYTES) {
  const read = new Map();
  let left = keys;
  while (left.length > 0) {
    const mark = randomUUID();
    const { status, stdout } = spawnSync('git', ['cat-file', '--buffer', ...(filtered ? ['--filters'] : []), `--batch=${mark}%(objectsize) %(objectname) %(rest)`],
      { cwd: tree, input: `${left.join('\n')}\n`, maxBuffer: limit, stdio: ['pipe', 'pipe', 'ignore'] });
    const out = stdout || Buffer.alloc(0);
    const starts = [];
    for (let at = out.indexOf(mark); at !== -1; at = out.indexOf(mark, at + mark.length)) starts.push(at);
    // The last one is whole only when git ended by itself.
    if (status === 0) starts.push(out.length);
    for (let index = 0; index + 1 < starts.length; index += 1) {
      const body = out.indexOf('\n', starts[index]) + 1;
      const [size, id, ...file] = out.toString('utf8', starts[index] + mark.length, body - 1).split(' ');
      read.set(`${id} ${file.join(' ')}`, sha256(out.subarray(body, filtered ? starts[index + 1] - 1 : body + Number(size))));
    }
    if (status === 0) break;
    const open = left.filter((key) => !read.has(key));
    left = open.length < left.length ? open : left.slice(1);
  }
  return read;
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

/** The digest in `named`, or null where it names another kind of entry than git's `mode` or another executable bit: no bytes make those the same. */
function digestIn(named, mode) {
  const [kind, digest, bit] = named.split(' ');
  return kind === (mode === '120000' ? 'symlink' : 'file') && bit === (mode === '100755' ? 'x' : '-') ? digest : null;
}

/**
 * Whether a snapshot that names `file` as `named` (`identity` in run-snapshot.cjs) holds there what
 * git holds under `mode` and `id`: a file's bytes as git stores them or as a checkout writes them,
 * and a submodule by its commit, or with no checkout of its own, as a fold that adds one leaves it.
 * `digest` reads a blob as `digestOf` does.
 */
function holds(tree, [mode, id], file, named, digest = digestOf) {
  if (!mode || /^0+$/.test(mode)) return named === 'none';
  if (mode === '160000') return [`commit ${id} -`, 'commit null -'].includes(named);
  const held = digestIn(named, mode);
  if (held === null) return false;
  return digest(tree, id) === held || (mode !== '120000' && digest(tree, id, file) === held);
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
 * The paths the merge `commit` of `tips` holds otherwise than git's own merge of them into its first parent, one after the
 * other, wrote them without a conflict: somebody edited these. Every path it changed with a git that cannot tell (`autoMerge`).
 */
function editedIn(tree, commit, tips) {
  const conflicted = new Set();
  let ours = lib.git(tree, ['rev-parse', `${commit}^`]);
  for (const tip of tips) {
    const merge = autoMerge(tree, ours, tip);
    if (!merge) return new Set(changesOf(tree, `${commit}^`, commit).keys());
    for (const file of merge.conflicted) conflicted.add(file);
    ours = asCommit(tree, merge.merged, [ours, tip]);
  }
  return new Set([...changesOf(tree, ours, commit).keys()].filter((file) => !conflicted.has(file)));
}

/**
 * The blobs the question whether a fold changed `file` between two snapshots holds them against, as `{ mode, id, file, sha }`
 * with the digest the snapshot names there: both sides of the first of its `changes`, and at the end what the last one left.
 */
function heldAgainst(changes, before, after, file) {
  const [found, left] = [identity(before, file), identity(after, file)];
  if (found === left || changes.length === 0) return [];
  const [first, last] = [changes[0], changes[changes.length - 1]];
  return [[first.is, found], [first.was, found], [last.is, left]]
    .filter(([[mode]]) => /^1[02]0/.test(mode))
    .map(([[mode, id], named]) => ({ mode, id, file, sha: digestIn(named, mode) }));
}

/**
 * Whether a fold of `base` made the change of a path between two snapshots, as a function of the
 * two and the path. What the earlier one holds moves along the first-parent line between their
 * heads only at a commit that takes the base or a landing in (`foldRanges` up to that commit, merged or
 * fast-forwarded), and only at a path the range it took changed, or one git's own merge carries the
 * change into, a file the intent moved. That commit's bytes are read as they stand, so a
 * conflict resolved by hand is the fold's, and where it took in several tips of the base an edit beside what git's
 * own merge of them wrote is not (`editedIn`). An edit a fold makes to any other path, any other
 * commit's change, and a change after the last fold are not the fold's. With `committed` it tells that
 * of what the later head holds, whatever the later snapshot has there.
 *
 * It asks git once: for the ranges of a step, and for a blob, whose digest it keeps by the key of `digestsOf`.
 * The paths of a step are asked one after the other, so a first ask reads ahead what the next ones are held against.
 */
function foldReader(tree, base) {
  const known = new Map();
  const digests = new Map();
  const steps = (from, to) => {
    if (foldRanges(tree, from, base, to).length === 0) return [];
    return lib.gitLines(tree, ['rev-list', '--first-parent', '--reverse', `${from}..${to}`])
      .map((commit) => ({ commit, changes: changesOf(tree, `${commit}^`, commit), ranges: null, taken: null, merges: null, ahead: new Set() }));
  };
  // Read at the first path that asks: a commit whose paths nobody asks for costs one diff.
  const takes = (step, file) => {
    step.ranges = step.ranges || foldRanges(tree, `${step.commit}^`, base, step.commit);
    // Several tips of the base mostly come by a branch beside the run, and no reader shows the merges of that branch
    // (`handFolds`): there the fold's is what git's own merge of the tips wrote or left in conflict, and an edit is not.
    if (step.ranges.some(({ several }) => several)) {
      step.edited = step.edited || editedIn(tree, step.commit, step.ranges.map(({ tip }) => tip));
      return !step.edited.has(file);
    }
    // A path whose bytes at the tip already stood here is not among them: there the fold had nothing to bring.
    step.taken = step.taken || new Set(step.ranges.flatMap(({ held, tip }) => [...changesOf(tree, held, tip)])
      .filter(([changed, { is }]) => step.changes.has(changed) && String(is) !== String(step.changes.get(changed).was)).map(([changed]) => changed));
    if (step.taken.has(file)) return true;
    step.merges = step.merges || step.ranges.map(({ tip }) => mergeOf(tree, `${step.commit}^`, tip));
    return step.merges.some((left) => left(file, step.changes.get(file).is));
  };
  const read = (keys, filtered) => {
    for (const [key, digest] of digestsOf(tree, [...new Set(keys)].filter((key) => !digests.has(key)), filtered)) digests.set(key, digest);
  };
  // Eight paths of the step from `file` on, and at each next turn eight times what was read before, so one path never costs a whole fold.
  const readAhead = (line, step, before, after, file) => {
    const paths = [...step.changes.keys()];
    const from = paths.indexOf(file);
    const next = paths.slice(from, from + 8 * Math.max(1, step.ahead.size));
    for (const entry of next) step.ahead.add(entry);
    const held = next.flatMap((entry) => heldAgainst(line.flatMap(({ changes }) => changes.get(entry) || []), before, after, entry));
    read(held.map(({ id }) => `${id} `), false);
    // What a checkout writes is asked for only where the bytes git stores were read and are others than the snapshot names.
    const others = held.filter(({ mode, id, sha }) => mode !== '120000' && sha !== null && ![undefined, null, sha].includes(digests.get(`${id} `)));
    read(others.filter((entry) => !entry.file.includes('\n')).map((entry) => `${entry.id} ${entry.file}`), true);
  };
  return (before, after, file, committed = false) => {
    const [from, to] = [before.head_sha, after.head_sha];
    const key = `${from} ${to}`;
    if (!known.has(key)) known.set(key, steps(from, to));
    const line = known.get(key);
    const mine = line.filter(({ changes }) => changes.has(file));
    const digest = (root, id, written = '') => {
      const asked = `${id} ${written}`;
      if (!digests.has(asked) && !mine[0].ahead.has(file)) readAhead(line, mine[0], before, after, file);
      if (!digests.has(asked)) digests.set(asked, digestOf(root, id, written));
      return digests.get(asked);
    };
    let state = null;
    const stands = (entry) => (state ? String(state) === String(entry) : holds(tree, entry, file, identity(before, file), digest));
    for (const step of mine) {
      const { was, is } = step.changes.get(file);
      if (stands(is)) continue;
      if (!takes(step, file) || !stands(was)) return false;
      state = is;
    }
    return state !== null && (committed || holds(tree, state, file, identity(after, file), digest));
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
  digestsOf,
  handFolds, ownPart,
  resolvedIn,
  shallowEnd,
};
