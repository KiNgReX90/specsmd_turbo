'use strict';

/**
 * A dispatch snapshot as `carry` moves it to another machine (run-carry.cjs): the commit it was taken on, and
 * the paths that held anything else.
 *
 * A snapshot names every path of the tree by the hash of its bytes on disk (run-snapshot.cjs). Moved whole it
 * costs the tree, and a machine that checks the same blobs out in other bytes, CRLF for one, would read every
 * path as changed. Git has each commit on both sides. So only the paths whose entry is not what the commit
 * holds travel (`differs`), each in one of three forms:
 *
 *   { mode, id }                a commit on HEAD's own line since then put just that at the path: an edit that landed
 *   { kind, hash, executable }  no commit holds it: the entry of the disk it was on, its bytes by their hash alone
 *   null                        the path was gone
 *
 * An entry is what git holds when its bytes are those git stores or those a checkout there writes, and its
 * mode is git's wherever that checkout keeps one (`core.fileMode`).
 *
 * So a listing that was built again holds each path git has as a clean checkout here has it, in the line ends and
 * with the executable bit of this machine, whichever machine took the snapshot, and an edit that landed reads
 * unchanged here. Only what no commit holds keeps the hash of the disk it came from, and that stays a change
 * until the session has moved those very bytes.
 *
 * What `info/exclude` hides belongs to one clone. Each path hidden here and not there is added to the carried
 * listing, or verify-item would read this machine's own files as hidden since the baseline. A path the
 * records themselves saw appear is never added, nor one the other tree held in sight and no commit does: that
 * one is new here as it was there.
 */

const { randomUUID, createHash } = require('crypto');
const { spawnSync } = require('child_process');

const { RunError } = require('./run-error.cjs');
const { captureSnapshot } = require('./run-snapshot.cjs');

/** How many bytes of blobs one git call hands over, unless a single one is larger. */
const CHUNK = 64 * 1024 * 1024;
const SUBMODULE = '160000';
const SYMLINK = '120000';
const EXECUTABLE = '100755';
/** A name git's batch input cannot hold: one line per blob, split at its first blank. */
const ODD = /^[ \t]|\n/;

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function gitBytes(tree, args, input = '') {
  const result = spawnSync('git', args, { cwd: tree, input, maxBuffer: Infinity });
  if (result.error || result.status !== 0) {
    const why = result.error ? result.error.message : result.stderr.toString('utf8').trim().split('\n')[0];
    throw new RunError(`git ${args.join(' ')} failed in ${tree}: ${why}`, 'GIT');
  }
  return result.stdout;
}
const gitFields = (tree, args) => gitBytes(tree, args).toString('utf8').split('\0').filter(Boolean);

/** Every path of `commit` with what git holds there. */
function pathsOf(tree, commit) {
  return new Map(gitFields(tree, ['ls-tree', '-r', '-l', '-z', '--full-tree', commit]).map((row) => {
    const tab = row.indexOf('\t');
    const [mode, , id, size] = row.slice(0, tab).split(/ +/);
    return [row.slice(tab + 1), { mode, id, size: Number(size) || 0 }];
  }));
}

/** Every path a commit on HEAD's own line since `commit` changed, with what each put there, the newest first. A merge counts by what it brought in. */
function landedSince(tree, commit) {
  const fields = gitFields(tree, ['log', '--first-parent', '-m', '--raw', '--no-abbrev', '--no-renames', '--ignore-submodules=none', '--format=', '-z', `${commit}..HEAD`]);
  const landed = new Map();
  for (let at = 0; at + 1 < fields.length; at += 2) {
    const [, mode, , id] = fields[at].split(' ');
    const file = fields[at + 1];
    if (!/^0+$/.test(mode)) landed.set(file, [...(landed.get(file) || []), { mode, id }]);
  }
  return landed;
}

/** `asked` with the size of each blob in it, which bounds what one git call hands over. A submodule has none. */
function sized(tree, asked) {
  const blobs = asked.filter(({ mode }) => mode !== SUBMODULE);
  if (blobs.length === 0) return asked;
  const sizes = gitBytes(tree, ['cat-file', '--batch-check=%(objectsize)'], blobs.map(({ id }) => `${id}\n`).join('')).toString('utf8').split('\n');
  // Git answers in words for a blob it lacks, and the call that reads the blob refuses that one.
  const sizeOf = new Map(blobs.map((blob, at) => [blob, Number(sizes[at]) || 0]));
  return asked.map((blob) => ({ ...blob, size: sizeOf.get(blob) || 0 }));
}

/** `blobs` in runs of at most CHUNK bytes. */
function chunks(blobs) {
  const runs = [];
  let room = 0;
  for (const blob of blobs) {
    if (runs.length === 0 || room < blob.size) {
      runs.push([]);
      room = CHUNK;
    }
    runs[runs.length - 1].push(blob);
    room -= blob.size;
  }
  return runs;
}

/**
 * The sha256 of each of `blobs` in the order given, of the bytes git stores or, `written`, of those a checkout here writes
 * at its path. The size git prints before a blob is the stored one in both, so each ends at a line of its own, which
 * git answers for a name no object has.
 */
function hashesOf(tree, blobs, written) {
  return chunks(blobs).flatMap((run) => {
    const end = randomUUID();
    const stop = Buffer.from(`\n${end} missing\n`);
    const input = run.map(({ id, file }) => `${written ? `${id} ${file}` : id}\n${end}\n`).join('');
    const bytes = gitBytes(tree, ['cat-file', '--batch', ...(written ? ['--filters'] : [])], input);
    let from = 0;
    return run.map(({ id, file }) => {
      const start = bytes.indexOf('\n', from) + 1;
      const to = bytes.indexOf(stop, from);
      if (to < start) throw new RunError(`git has no blob ${id} of ${file} in ${tree}`, 'GIT');
      from = to + stop.length;
      return sha256(bytes.subarray(start, to));
    });
  });
}

/** `read` of a commit, held for the last one asked: every path of every commit an intent was dispatched on would fill the memory. */
function lastOf(read) {
  let last = null;
  return (commit) => {
    if (!last || last.commit !== commit) last = { commit, value: read(commit) };
    return last.value;
  };
}

/**
 * The commits of this repository as this checkout holds them. A path that stands clean in the tree on the blob a
 * commit holds there has the entry read from the disk; any other is read from git, each blob once.
 */
function readGit(tree) {
  const now = captureSnapshot(tree);
  // Asked after the disk was read: a path that changed in between is dirty here, never clean with the bytes of the change.
  const dirty = new Set(gitFields(tree, ['diff', '--name-only', '--no-renames', '--ignore-submodules=none', '-z', now.head_sha]));
  const keepsMode = gitFields(tree, ['config', '--null', '--type=bool', '--default=true', '--get', 'core.fileMode'])[0] !== 'false';
  const pathsAt = lastOf((commit) => pathsOf(tree, commit));
  const head = pathsAt(now.head_sha);
  /** The entry on disk of a path nobody changed since the commit that holds `held` there, undefined for any other. */
  const clean = (file, held) => {
    const mine = head.get(file);
    return mine && mine.mode === held.mode && mine.id === held.id && !dirty.has(file) ? now.files[file] : undefined;
  };

  const known = new Map();
  const keyOf = ({ id, file }, written) => (written ? `${id} ${file}` : id);
  const hashOf = (blob, written) => known.get(keyOf(blob, written));
  /** Have `hashOf` answer for each of `blobs`. */
  const read = (blobs, written) => {
    const asked = new Map(blobs.filter((blob) => !known.has(keyOf(blob, written))).map((blob) => [keyOf(blob, written), blob]));
    const odd = (blob) => written && ODD.test(blob.file);
    const plain = [...asked.values()].filter((blob) => !odd(blob));
    hashesOf(tree, plain, written).forEach((hash, at) => known.set(keyOf(plain[at], written), hash));
    for (const blob of [...asked.values()].filter(odd)) {
      known.set(keyOf(blob, written), sha256(gitBytes(tree, ['cat-file', '--filters', `--path=${blob.file}`, blob.id])));
    }
  };

  /** Those of `asked`, each a path with what git holds there and the `entry` a snapshot has for it, whose entry is something else. */
  function unlike(asked) {
    const other = new Set();
    const bytes = [];
    for (const blob of asked) {
      const { mode, id, file, entry } = blob;
      const here = clean(file, blob);
      if (here && here.kind === entry.kind && here.hash === entry.hash && here.executable === entry.executable) continue;
      if (mode === SUBMODULE) {
        if (entry.kind !== 'commit' || ![id, null].includes(entry.hash)) other.add(blob);
      } else if (entry.kind !== (mode === SYMLINK ? 'symlink' : 'file') || (keepsMode && entry.executable !== (mode === EXECUTABLE))) other.add(blob);
      else bytes.push(blob);
    }
    read(bytes, false);
    const written = bytes.filter((blob) => blob.entry.hash !== hashOf(blob, false));
    read(written.filter((blob) => blob.mode !== SYMLINK), true);
    for (const blob of written) if (blob.mode === SYMLINK || blob.entry.hash !== hashOf(blob, true)) other.add(blob);
    return other;
  }

  const landed = new Map();
  /** What the commit of the snapshot `listed` does not explain of it, an edit that landed since by what git holds of it. */
  function unexplained({ head_sha: commit, seq, files, hidden }) {
    const paths = pathsAt(commit);
    const differs = {};
    const asked = [];
    for (const [file, held] of paths) {
      const entry = Object.hasOwn(files, file) ? files[file] : null;
      if (entry) asked.push({ ...held, file, entry });
      else if (clean(file, held) !== null) differs[file] = null;
    }
    for (const { file, entry } of unlike(asked)) differs[file] = entry;
    for (const [file, entry] of Object.entries(files)) if (entry && !paths.has(file)) differs[file] = entry;

    if (!landed.has(commit)) landed.set(commit, landedSince(tree, commit));
    const since = landed.get(commit);
    const tries = sized(tree, Object.entries(differs).filter(([, entry]) => entry)
      .flatMap(([file, entry]) => (since.get(file) || []).map((held) => ({ ...held, file, entry }))));
    const other = unlike(tries);
    for (const { file, mode, id } of tries.filter((blob) => !other.has(blob))) differs[file] = { mode, id };
    return { head_sha: commit, seq, hidden: hidden || {}, differs };
  }

  /** The entry a clean checkout here has for each of `asked`, a path with what git holds there. */
  function checkedOut(asked) {
    const blobs = asked.filter((blob) => blob.mode !== SUBMODULE && clean(blob.file, blob) === undefined);
    read(blobs.filter((blob) => blob.mode === SYMLINK), false);
    read(blobs.filter((blob) => blob.mode !== SYMLINK), true);
    return asked.map((blob) => {
      const { mode, id, file } = blob;
      const onDisk = clean(file, blob);
      if (onDisk !== undefined) return onDisk;
      if (mode === SUBMODULE) return { kind: 'commit', hash: id, executable: false };
      if (mode === SYMLINK) return { kind: 'symlink', hash: hashOf(blob, false), executable: false };
      return { kind: 'file', hash: hashOf(blob, true), executable: keepsMode ? mode === EXECUTABLE : Boolean((now.files[file] || {}).executable) };
    });
  }

  /** Every path of `commit` by the entry a clean checkout of it has here. */
  const filesAt = lastOf((commit) => {
    const asked = [...pathsAt(commit)].map(([file, held]) => ({ ...held, file }));
    const entries = checkedOut(asked);
    return Object.fromEntries(asked.map(({ file }, at) => [file, entries[at]]));
  });

  /** The files of the listing a carried snapshot has here: its commit's, and over them what `differs` holds. */
  function filesOf({ head_sha: commit, differs }) {
    const held = sized(tree, Object.entries(differs).filter(([, entry]) => entry && entry.mode).map(([file, { mode, id }]) => ({ mode, id, file })));
    const entries = checkedOut(held);
    return { ...filesAt(commit), ...differs, ...Object.fromEntries(held.map(({ file }, at) => [file, entries[at]])) };
  }

  return { now, filesOf, unexplained };
}

/**
 * The paths of `mine`, what `info/exclude` hides here, to add to each of the carried `snapshots`: every one it does not
 * hide itself, but for a path, or a folder with a path, that some snapshot held in sight or that is one of `open`, those
 * the other tree held and no commit does, and one a later snapshot hides, which came after it.
 */
function hiddenFor(mine, snapshots, open = []) {
  const seen = [...new Set([...snapshots.flatMap(({ differs }) => Object.keys(differs)), ...open])];
  const last = new Map();
  for (const { seq, hidden } of snapshots) for (const file of Object.keys(hidden)) last.set(file, Math.max(seq, last.get(file) || 0));
  const free = Object.entries(mine).filter(([file]) => !seen.some((one) => one === file || (file.endsWith('/') && one.startsWith(file))));
  return ({ seq, hidden }) => Object.fromEntries(free.filter(([file]) => !Object.hasOwn(hidden, file) && !(last.get(file) > seq)));
}

module.exports = { chunks, hiddenFor, readGit, sized };
