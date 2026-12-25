'use strict';

/**
 * A dispatch snapshot as `carry` moves it to another machine (run-carry.cjs): the commit it was taken on, and
 * the paths that held anything else.
 *
 * A snapshot names every path of the tree by the hash of its bytes on disk (run-snapshot.cjs). Moved whole it
 * costs the tree, and a machine that checks the same blobs out in other bytes, CRLF for one, would read every
 * path as changed. Git has each commit on both sides. So only the paths whose entry is not what the commit
 * holds travel (`differs`), as git stores the bytes or as a checkout writes them, with null for one that was
 * gone, and the rest is built again from the commit as this checkout holds it.
 *
 * What `info/exclude` hides belongs to one clone. Each path hidden here and not there is added to the carried
 * listing, or verify-item would read this machine's own files as hidden since the baseline. A path the
 * records themselves saw appear is never added: that one is new here as it was there.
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

  /** What the commit of the snapshot `listed` does not explain of it. */
  function unexplained({ head_sha: commit, seq, files, hidden }) {
    const paths = pathsAt(commit);
    const differs = {};
    const asked = [];
    for (const [file, held] of paths) {
      const entry = Object.hasOwn(files, file) ? files[file] : null;
      const onDisk = clean(file, held);
      if (!entry) {
        if (onDisk !== null) differs[file] = null;
      } else if (held.mode === SUBMODULE) {
        if (entry.kind !== 'commit' || ![held.id, null].includes(entry.hash)) differs[file] = entry;
      } else if (entry.kind !== (held.mode === SYMLINK ? 'symlink' : 'file') || entry.executable !== (held.mode === EXECUTABLE)) {
        differs[file] = entry;
      } else if (!onDisk || onDisk.hash !== entry.hash) asked.push({ ...held, file, entry });
    }
    read(asked, false);
    const written = asked.filter((blob) => blob.entry.hash !== hashOf(blob, false));
    const checkedOut = written.filter((blob) => blob.mode !== SYMLINK);
    read(checkedOut, true);
    for (const blob of written) {
      if (blob.mode === SYMLINK || blob.entry.hash !== hashOf(blob, true)) differs[blob.file] = blob.entry;
    }
    for (const [file, entry] of Object.entries(files)) if (entry && !paths.has(file)) differs[file] = entry;
    return { head_sha: commit, seq, hidden: hidden || {}, differs };
  }

  /** Every path of `commit` by the entry a clean checkout of it has here. */
  const filesAt = lastOf((commit) => {
    const files = {};
    const asked = [];
    for (const [file, held] of pathsAt(commit)) {
      const onDisk = clean(file, held);
      if (onDisk !== undefined) files[file] = onDisk;
      else if (held.mode === SUBMODULE) files[file] = { kind: 'commit', hash: held.id, executable: false };
      else asked.push({ ...held, file });
    }
    const [links, plain] = [true, false].map((link) => asked.filter((blob) => (blob.mode === SYMLINK) === link));
    read(links, false);
    read(plain, true);
    for (const blob of links) files[blob.file] = { kind: 'symlink', hash: hashOf(blob, false), executable: false };
    for (const blob of plain) files[blob.file] = { kind: 'file', hash: hashOf(blob, true), executable: blob.mode === EXECUTABLE };
    return files;
  });

  return { head: now.head_sha, hidden: now.hidden, filesAt, unexplained };
}

/**
 * The paths of `mine`, what `info/exclude` hides here, to add to each of the carried `snapshots`: every one it does not
 * hide itself, but for a path some snapshot held in sight, and one a later snapshot hides, which came after it.
 */
function hiddenFor(mine, snapshots) {
  const seen = new Set(snapshots.flatMap(({ differs }) => Object.keys(differs)));
  const last = new Map();
  for (const { seq, hidden } of snapshots) for (const file of Object.keys(hidden)) last.set(file, Math.max(seq, last.get(file) || 0));
  return ({ seq, hidden }) => Object.fromEntries(Object.entries(mine)
    .filter(([file]) => !Object.hasOwn(hidden, file) && !seen.has(file) && !(last.get(file) > seq)));
}

module.exports = { chunks, hiddenFor, readGit };
