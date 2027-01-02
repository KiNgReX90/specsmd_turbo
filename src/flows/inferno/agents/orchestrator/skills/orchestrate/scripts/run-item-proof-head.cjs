'use strict';

/**
 * The proof verify-item wrote of an item (run-item-proof.cjs, which names its fields), read back and held to HEAD:
 * whether it is of the state a review reads and a landing lands (`proofAtHead`), and what moved since when it is not.
 *
 * It loads neither verify-item nor the review step, so both of them, and what they load, may load it.
 */

const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');
const { spawnSync } = require('child_process');

const lib = require('./run-lib.cjs');
const { owedProof } = require('./run-real-app-prove.cjs');
const { registriesOf } = require('./run-review-hash.cjs');
const { dispatchClaims } = require('./run-review-span.cjs');

const DIFF_FLAGS = ['--full-index', '--binary', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv',
  '--src-prefix=a/', '--dst-prefix=b/'];
const literal = (file) => `:(literal)${file}`;
const sha256 = (text) => createHash('sha256').update(text).digest('hex');

/**
 * The ledger's paths, `.specs-inferno/` but its rule files (lib.inLedger): never part of an item's
 * proof nor of the code its review binds, also when the item owns one, as a host config it changes. The proof's writer
 * leaves them out of its paths and its reader out of what changed since, so both hold one rule.
 */
const inLedger = lib.inLedger;

/** Where the proof of `item` in `intent` lives. */
function proofPath(tree, intent, item) {
  return path.join(lib.cacheDir(tree), 'item-proofs', intent, `${item}.json`);
}

/** The proof of `item` in `intent`, or null when there is none or it does not parse. */
function readItemProof(tree, intent, item) {
  try {
    return JSON.parse(fs.readFileSync(proofPath(tree, intent, item), 'utf8'));
  } catch (error) {
    return null;
  }
}

/** The hash `diffHash` gave the item's diff, read once it is committed: from `from` to `to` over `files`, or null. */
function headDiffHash(tree, from, files, to = 'HEAD') {
  if (files.length === 0) return sha256('');
  const result = spawnSync('git', ['diff', ...DIFF_FLAGS, from, to, '--', ...files.map(literal)],
    { cwd: tree, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  return result.status === 0 ? sha256(result.stdout) : null;
}

/**
 * An item's files as its signed records give them: its spec's, and every path a dispatch of it claimed or was
 * granted. Its review reads beside them what its own commits changed (reviewClaims in run-review-commits.cjs).
 */
const itemOwns = (tree, intent, id) => [...(((lib.readItemSpec(tree, intent, id).manifest || {}).ownership || {}).editable || []), ...dispatchClaims(tree, intent, id)];

/**
 * What `ask` says of a proof, asked once for all items proven as one unit while `seen` lasts: one pass over them, with no check, no
 * fold and no write in it. The unit is the whole proof but the item it is filed for, since a session that ended between two of its
 * writes leaves another run of the same diff at the second item.
 */
function onceFor(seen, what, intent, proof, ask) {
  const unit = JSON.stringify([what, intent, { ...proof, item: null }]);
  if (!seen.has(unit)) seen.set(unit, ask());
  return seen.get(unit);
}

/** Whether the paths of a proof hold the bytes at HEAD that it was taken over. It reads nobody's ownership, so it comes before what does. */
const bytesHold = (tree, intent, proof, seen) => onceFor(seen, 'bytes', intent, proof, () => {
  const { from, paths, sha256: proven } = proof.diff;
  return lib.git(tree, ['rev-parse', '--verify', '--quiet', `${from}^{commit}`], { tolerate: true }) !== null && headDiffHash(tree, from, paths) === proven;
});

/** `files`, which gives the paths an item of a proof owns, and `beyond`, those of its items that changed since its baseline outside its paths. */
const ownedSince = (tree, intent, proof, seen) => onceFor(seen, 'owned', intent, proof, () => {
  const { items, diff: { from, paths } } = proof;
  const known = new Map();
  const files = (id) => known.get(id) || known.set(id, itemOwns(tree, intent, id)).get(id);
  const [owns, held] = [lib.owner(items.flatMap(files), tree), new Set(paths)];
  const changed = lib.gitLines(tree, ['diff', '--name-only', '--no-renames', from, 'HEAD'], { tolerate: true });
  return { files, beyond: changed.filter((entry) => !held.has(entry) && !inLedger(entry) && owns(entry)) };
});

/**
 * Each commit of HEAD's first-parent line since `head` that changed one of `paths`, newest first, and `head` last, as
 * `{ commit, moved }`, `moved` those of `paths` that HEAD holds otherwise than it. One read of git, whatever the line's length.
 */
function heldSince(tree, head, paths) {
  const rows = lib.gitLines(tree, ['--literal-pathspecs', 'log', '--first-parent', '--diff-merges=first-parent', '--raw', '--no-abbrev', '--no-renames', '--format=%H', `${head}..HEAD`, '--', ...paths], { tolerate: true });
  const [now, moved, held] = [new Map(), new Set(), []];
  for (const row of rows) {
    if (!row.startsWith(':')) {
      held.push({ commit: row, moved: [...moved] });
      continue;
    }
    const [entry, file] = [row.slice(1).split('\t', 1)[0].split(' '), row.slice(row.indexOf('\t') + 1)];
    const [was, is] = [`${entry[0]} ${entry[2]}`, `${entry[1]} ${entry[3]}`];
    if (!now.has(file)) now.set(file, is);
    if (now.get(file) === was) moved.delete(file);
    else moved.add(file);
  }
  return [...held, { commit: head, moved: [...moved] }];
}

/**
 * What moved of a proof's own paths, when that is case registries alone (config `cases.files`): `{ at, files }`, the newest commit
 * on HEAD's first-parent line that holds what it proved, and the registries that moved after it. Null when another path moved too.
 */
const movedCases = (tree, intent, proof, config, seen) => onceFor(seen, 'cases', intent, proof, () => {
  const { head, diff: { from, paths, sha256: proved } } = proof;
  const registries = registriesOf(config).map((entry) => entry.path).filter((file) => paths.includes(file));
  if (registries.length === 0) return null;
  const at = heldSince(tree, head, paths).find(({ commit, moved }) => moved.length > 0 && moved.every((file) => registries.includes(file)) &&
    headDiffHash(tree, from, paths, commit) === proved);
  return at ? { at: at.commit, files: at.moved } : null;
});

/** Whether the proof of `item` is on record and of the bytes HEAD holds, by its hash alone. */
function provenBytes(tree, intent, item, seen) {
  const proof = readItemProof(tree, intent, item);
  return Boolean(proof && proof.diff) && bytesHold(tree, intent, proof, seen);
}

/**
 * The proof of `item` as its review would read it, at HEAD, where the review reads the item.
 * `current` when it was taken over the item's paths as HEAD holds them: its baseline is a
 * commit, no path the proven items own changed since that baseline outside the proof's paths,
 * and the diff from it to HEAD over those paths hashes as the proof's. An item owns the paths its
 * spec lists and those a dispatch of it claimed or was granted (`dispatchClaims`), so a commit on
 * a granted file after the proof makes it stale. `stale` for a proof of
 * any other state, with `beyond`, those other paths, when its own still hold what it proved or moved in case registries alone,
 * those as `cases` (`movedCases`), and `none` when there is no proof or it holds no diff. A path of the ledger (`inLedger`) is in neither
 * the proof nor this comparison. `items` are the items the proof checked as one unit, and `paths`
 * the proof's, cut to the item's own for a batch, `guarded` its guards and reworded switch-offs, `removed` the tests it took out, `load` how much was read for an answer among
 * those where its limit was set, and `explained` what it excused.
 * The real-app run is judged apart, in `prove`: on a host with `real_app.prove` in `config` (the
 * tree's own config when none is given), why a current proof holds no run of the journeys its diff
 * changed, or no proof of an item owning a journey is on record, else null (run-real-app-prove.cjs). `seen` is one Map for one
 * pass over several items: what is true of a proof is then asked once for all items it checked.
 */
function proofAtHead(tree, intent, item, config = null, seen = new Map()) {
  const file = proofPath(tree, intent, item);
  const proof = readItemProof(tree, intent, item);
  const host = config || lib.readConfig(tree);
  if (!proof) return { state: 'none', file, items: [item], prove: owedProof(tree, host, null, file, () => itemOwns(tree, intent, item)) };
  if (!proof.diff) return { state: 'none', file, items: [item], prove: null };
  const { items, diff: { from, paths } } = proof;
  const stale = { state: 'stale', file, items };
  if (!bytesHold(tree, intent, proof, seen)) {
    const cases = movedCases(tree, intent, proof, host, seen);
    return cases ? { ...stale, beyond: ownedSince(tree, intent, proof, seen).beyond, cases } : stale;
  }
  const { files, beyond } = ownedSince(tree, intent, proof, seen);
  if (beyond.length > 0) return { ...stale, beyond };
  const own = items.length > 1 ? paths.filter(lib.owner(files(item), tree)) : paths;
  return { state: 'current', file, items, from, paths: own, explained: proof.explained, guarded: (proof.tests_changed || {}).guarded || [], removed: (proof.tests_changed || {}).removed || [], load: proof.load, prove: owedProof(tree, host, proof, file, () => []) };
}

module.exports = { DIFF_FLAGS, inLedger, itemOwns, literal, onceFor, proofAtHead, proofPath, provenBytes, readItemProof, sha256 };
