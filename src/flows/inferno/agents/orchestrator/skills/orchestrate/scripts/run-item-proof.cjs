'use strict';

/**
 * `run.cjs verify-item`: one item's own check plus its ownership, and the proof a reviewer
 * reads instead of running the item's checks again.
 *
 * The proof is one JSON file per reviewed item, at `proofPath(tree, intent, item)`:
 * `<cache>/item-proofs/<intent>/<item>.json`, beside the `green-commands/` proofs
 * run-proofs.cjs keeps. `readItemProof(tree, intent, item)` reads it back, or null. Each
 * verify-item rewrites it whole. A batch writes the same proof at each of its items. Fields:
 *
 *   item, intent     the item this file is for
 *   items            every item this verify-item checked as one unit (a batch names them all)
 *   passed           true when every check it ran passed, nothing changed outside the ownership
 *                    and no test was switched off
 *   void             on a proof that did not pass, why a builder has to clear it first: a failed
 *                    check, a test switched off, or a changed path outside the ownership that a
 *                    dispatch claimed. Null when no such red is in it, as beside a path no dispatch
 *                    claims or a red real-app run alone (`voidedBy` in run-real-app-prove.cjs)
 *   finished_at      when it was written, ISO
 *   head             the commit HEAD stood on
 *   since            the baseline as verify-item named it: the dispatch's first baseline sha,
 *                    `--since`, or HEAD for an item the runner before signed records dispatched
 *   outside, unreported   as verify-item reports them
 *   explained        only under `--since`: the paths beside the items' specs that a signed grant, a sibling's
 *                    commit or a fold of the base explains, { granted, siblings, folded } (run-since-outside.cjs)
 *   commands         [{ item, command, exit, seconds, counts, tail, log }] per check it ran, with
 *                    `items` in place of `item` for one of the host's `verification.item_checks`,
 *                    `command` as it ran: through the host's `verification.run` (run-item-check.cjs);
 *                    `counts` is { passed, failed } where the runner prints them (vitest, jest,
 *                    node --test, cargo, Playwright, mocha, pytest, go test -v, dotnet, phpunit,
 *                    maven), else null; `tail` is the last 40 lines, ANSI codes removed; the
 *                    full output stays in `log` and never in the proof. One that was not run, since its
 *                    `git grep` names paths that hold no file, has those under `lost` and `exit` null
 *   diff             { from, paths, sha256 }: the item's diff is every path changed since the
 *                    baseline `from` (a full sha) that the item owns or a dispatch of it claimed
 *                    or was granted (`dispatchClaims` in run-review-span.cjs),
 *                    never one of the ledger (lib.inLedger), sorted; sha256 hashes `git diff --full-index --binary --no-renames
 *                    --no-color --no-ext-diff --no-textconv --src-prefix=a/ --dst-prefix=b/
 *                    <from> -- <paths>` as the tree stands, new files included. Once the item
 *                    is committed, the same diff from `from` to HEAD hashes the same: that is
 *                    the range its review reads. `diffHash` computes it. Null when the baseline
 *                    names no commit.
 *   tests_changed    { modified, deleted, switched_off, guarded }: the test files the item
 *                    modified or deleted, the lines it added that switch a test off, each of which
 *                    fails verify-item, and those that guard a new test or reword a switch-off of
 *                    the base, which fail nothing (run-test-changes.cjs). Null when `diff` is, and
 *                    with no `guarded` in a proof of the runner that failed a guard too.
 *   real_app         only on a host that sets `real_app.prove`: { command, journeys, exit,
 *                    seconds, counts, tail, log } of its run over the journeys the diff changed,
 *                    whose red fails verify-item, or null when the diff changed none. Absent when
 *                    the run is still owed: under --no-prove, beside a red a builder clears first, and
 *                    before a fold of the base that would move the item (run-real-app-prove.cjs)
 *
 * A check or a real-app run the host's wrapper refused twice is no verdict: verify-item exits 5
 * (NO_VERDICT) and leaves the last proof as it was.
 *
 * The proof is of the bytes the item's checks and its journeys read. verify-item reads the item's
 * files before its first command and after its last (run-tree-read.cjs), and one written between,
 * its bytes back or not, is in no run for certain: it names the file, exits 2 and leaves the last
 * proof as it was. `verification.rewrites` names what a check writes itself with the same bytes.
 *
 * `proofAtHead(tree, intent, item, config)` tells whether the proof is of the state a review reads.
 */

const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');
const { spawnSync } = require('child_process');

const lib = require('./run-lib.cjs');
const { attribute } = require('./run-attribute.cjs');
const { foldRanges, shallowEnd } = require('./run-fold.cjs');
const { resolveBase } = require('./run-intents.cjs');
const { refuseOtherTree } = require('./run-worktrees.cjs');
const { changedPaths, treeOf } = require('./run-gate.cjs');
const { guardWords, testsChanged } = require('./run-test-changes.cjs');
const { baseTips } = require('./run-test-put-back.cjs');
const { owedProof, proveItem, voidedBy } = require('./run-real-app-prove.cjs');
const { registriesOf } = require('./run-review-hash.cjs');
const { dispatchClaims } = require('./run-review-span.cjs');
const { checksOf, checksRead, reportChecks, runItemChecks } = require('./run-item-check.cjs');
const { noVerdictLine } = require('./run-check-refused.cjs');
const { NO_VERDICT } = require('./run-exit.cjs');
const { withoutCargo } = require('./run-mutate-verdict.cjs');
const { verifyItemCall, verifyItemCheapCall } = require('./run-call.cjs');
const { refuseOpenFold } = require('./run-prove-fold.cjs');
const { PREFLIGHT } = require('./run-jobs.cjs');
const { movedPaths, namePaths, readTree, rewriteLine } = require('./run-tree-read.cjs');
const { rewritesOf } = require('./run-config-gates.cjs');
const busy = require('./run-busy.cjs');
const { outsideSince } = require('./run-since-outside.cjs');
const { leaveProve, proveTree } = require('./run-prove-beside.cjs');
const { inParts, partsOf } = require('./run-item-split.cjs');

const { RunError } = lib;

const TAIL_LINES = 40;
const DIFF_FLAGS = ['--full-index', '--binary', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv',
  '--src-prefix=a/', '--dst-prefix=b/'];
const DIFF = ['diff', '--cached', ...DIFF_FLAGS];
const ANSI = /\x1b\[[0-9;?]*[A-Za-z]/g;
const literal = (file) => `:(literal)${file}`;

/**
 * The ledger's paths, `.specs-inferno/` but its rule files (lib.inLedger): never part of an item's
 * proof nor of the code its review binds, also when the item owns one, as a host config it changes. The proof's writer
 * leaves them out of its paths and its reader out of what changed since, so both hold one rule.
 */
const inLedger = lib.inLedger;

// ---------------------------------------------------------------------------
// The proof file
// ---------------------------------------------------------------------------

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

function writeProof(file, proof) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const pending = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(pending, `${JSON.stringify(proof, null, 2)}\n`);
  fs.renameSync(pending, file);
}

const sha256 = (text) => createHash('sha256').update(text).digest('hex');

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

/** What `ask` says of a proof, asked once for all items proven as one unit while `seen` lasts: one pass over them, with no check, no fold and no write in it. */
function onceFor(seen, what, intent, { items, diff }, ask) {
  const unit = JSON.stringify([what, intent, items, diff]);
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
 * What moved of a proof's own paths, when that is case registries alone (config `cases.files`): `{ at, files }`, the newest commit
 * on HEAD's first-parent line that holds what it proved, and the registries that moved after it. Null when another path moved too.
 */
const movedCases = (tree, intent, proof, config, seen) => onceFor(seen, 'cases', intent, proof, () => {
  const { head, diff: { from, paths, sha256: proved } } = proof;
  const registries = registriesOf(config).map((entry) => entry.path).filter((file) => paths.includes(file));
  if (registries.length === 0) return null;
  const git = (...args) => lib.gitLines(tree, ['--literal-pathspecs', ...args, '--', ...paths], { tolerate: true });
  const at = [...git('rev-list', '--first-parent', `${head}..HEAD`).slice(1), head].find((commit) => headDiffHash(tree, from, paths, commit) === proved);
  if (!at) return null;
  const files = git('diff', '--name-only', '--no-renames', at, 'HEAD');
  return files.every((file) => registries.includes(file)) ? { at, files } : null;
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
 * the proof's, cut to the item's own for a batch, `guarded` its guards and reworded switch-offs, and `explained` what it excused.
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
  return { state: 'current', file, items, from, paths: own, explained: proof.explained, guarded: (proof.tests_changed || {}).guarded || [], prove: owedProof(tree, host, proof, file, () => []) };
}

// ---------------------------------------------------------------------------
// What a check printed: its counts and its last lines
// ---------------------------------------------------------------------------

const num = (line, pattern) => {
  const match = pattern.exec(line || '');
  return match ? Number(match[1]) : 0;
};

function lastLine(lines, pattern) {
  for (let i = lines.length - 1; i >= 0; i -= 1) if (pattern.test(lines[i])) return lines[i];
  return null;
}

const sum = (lines, pattern) => lines.reduce((total, line) => total + num(line, pattern), 0);

/** Passed and failed test counts from a runner's summary, or null when the output shows none. */
function parseCounts(output) {
  const lines = String(output).replace(ANSI, '').split(/\r?\n/);
  const counts = (passed, failed) => ({ passed, failed });
  let line;
  // vitest: " Tests  1 failed | 13 passed (14)"
  if ((line = lastLine(lines, /^\s*Tests\s{2,}.*\b(?:passed|failed)\b/))) return counts(num(line, /(\d+) passed/), num(line, /(\d+) failed/));
  // jest: "Tests:       1 failed, 13 passed, 14 total"
  if ((line = lastLine(lines, /^\s*Tests:\s+.*\d+ total/))) return counts(num(line, /(\d+) passed/), num(line, /(\d+) failed/));
  // node --test: "ℹ pass 13" and "ℹ fail 1", or "# pass 13" under TAP
  if ((line = lastLine(lines, /^(?:ℹ|#) pass \d+/))) return counts(num(line, /pass (\d+)/), num(lastLine(lines, /^(?:ℹ|#) fail \d+/), /fail (\d+)/));
  // cargo: "test result: ok. 4 passed; 0 failed; ..." per test binary, summed
  const cargo = withoutCargo(lines.join('\n')).split('\n').filter((entry) => /^test result: \w+\. \d+ passed; \d+ failed;/.test(entry));
  if (cargo.length > 0) return counts(sum(cargo, /(\d+) passed/), sum(cargo, /(\d+) failed/));
  // dotnet: "Passed!  - Failed:     0, Passed:    14, ..." per project, summed
  const dotnet = lines.filter((entry) => /(Passed|Failed)!\s+-\s+Failed:\s+\d+,\s+Passed:\s+\d+/.test(entry));
  if (dotnet.length > 0) return counts(sum(dotnet, /Passed:\s+(\d+)/), sum(dotnet, /Failed:\s+(\d+)/));
  // dotnet 8+: "Test summary: total: 14, failed: 0, succeeded: 14, skipped: 0"
  if ((line = lastLine(lines, /Test summary: total: \d+/))) return counts(num(line, /succeeded: (\d+)/), num(line, /failed: (\d+)/));
  // phpunit: "OK (14 tests, 30 assertions)" or "Tests: 14, Assertions: 30, Errors: 1, Failures: 1."
  if ((line = lastLine(lines, /^OK \(\d+ tests?,/))) return counts(num(line, /(\d+) tests?/), 0);
  if ((line = lastLine(lines, /^Tests: \d+, Assertions: \d+/))) {
    const failed = num(line, /Errors: (\d+)/) + num(line, /Failures: (\d+)/);
    return counts(num(line, /^Tests: (\d+)/) - failed, failed);
  }
  // maven surefire: "Tests run: 14, Failures: 1, Errors: 0, Skipped: 0" (the last one is the total)
  if ((line = lastLine(lines, /Tests run: \d+, Failures: \d+, Errors: \d+/))) {
    const failed = num(line, /Failures: (\d+)/) + num(line, /Errors: (\d+)/);
    return counts(num(line, /Tests run: (\d+)/) - failed - num(line, /Skipped: (\d+)/), failed);
  }
  // pytest: "==== 13 passed, 1 failed in 0.52s ====" or "13 passed in 0.10s"
  if ((line = lastLine(lines, /\b\d+ (passed|failed|error)s?\b.*\bin [\d.]+s\b/))) {
    return counts(num(line, /(\d+) passed/), num(line, /(\d+) failed/) + num(line, /(\d+) errors?/));
  }
  // Playwright: "  8 passed (4.2s)" and "  1 failed"
  if ((line = lastLine(lines, /^\s*\d+ passed \([\d.]+m?s\)/))) return counts(num(line, /(\d+) passed/), num(lastLine(lines, /^\s*\d+ failed\s*$/), /(\d+) failed/));
  // mocha: "  14 passing (20ms)" and "  1 failing"
  if ((line = lastLine(lines, /^\s*\d+ passing\b/))) return counts(num(line, /(\d+) passing/), num(lastLine(lines, /^\s*\d+ failing\b/), /(\d+) failing/));
  // go test -v: one "--- PASS:" or "--- FAIL:" line per test
  const goPass = lines.filter((entry) => /^\s*--- PASS: /.test(entry)).length;
  const goFail = lines.filter((entry) => /^\s*--- FAIL: /.test(entry)).length;
  return goPass + goFail > 0 ? counts(goPass, goFail) : null;
}

/** The last `count` lines of an output, ANSI codes and trailing blank lines removed. */
function tailLines(output, count = TAIL_LINES) {
  const text = String(output).replace(ANSI, '').replace(/\s+$/, '');
  return text ? text.split(/\r?\n/).slice(-count) : [];
}

// ---------------------------------------------------------------------------
// The item's diff, read through an index of its own
// ---------------------------------------------------------------------------

/**
 * Run `read(git)` against a scratch index holding HEAD plus the tree's current `files`, so a
 * new file is in the diff and the tree's own index is never touched: a builder may be staging
 * beside this call.
 */
function withScratchIndex(tree, files, read) {
  const dir = path.join(lib.cacheDir(tree), 'item-proofs');
  fs.mkdirSync(dir, { recursive: true });
  const index = path.join(dir, `.index-${process.pid}-${Date.now()}`);
  const env = { ...process.env, GIT_INDEX_FILE: index };
  const git = (args) => {
    const result = spawnSync('git', args, { cwd: tree, env, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    if (result.status !== 0) {
      throw new RunError(`git ${args[0]} failed in ${tree} while reading the item's diff: ${(result.stderr || '').trim().split('\n')[0]}`, 'GIT');
    }
    return result.stdout;
  };
  try {
    git(['read-tree', 'HEAD']);
    const exists = (file) => {
      try { fs.lstatSync(path.join(tree, file)); return true; } catch (error) { return false; }
    };
    const present = files.filter(exists);
    const gone = files.filter((file) => !exists(file));
    if (present.length > 0) git(['add', '-A', '--', ...present.map(literal)]);
    if (gone.length > 0) git(['rm', '--cached', '-q', '--ignore-unmatch', '--', ...gone.map(literal)]);
    return read(git);
  } finally {
    fs.rmSync(index, { force: true });
    fs.rmSync(`${index}.lock`, { force: true });
  }
}

function hashOf(git, from, files) {
  return sha256(files.length > 0 ? git([...DIFF, from, '--', ...files.map(literal)]) : '');
}

/** The sha256 of the diff from `from` to the tree as it stands, over `files`. */
function diffHash(tree, from, files) {
  return withScratchIndex(tree, files, (git) => hashOf(git, from, files));
}

/** The item's diff and the tests it changed (run-test-changes.cjs), both from one scratch index, the second beside what the base `base` holds and what folds of it brought, for the ids `items`. */
function readDiff(tree, from, files, base, items) {
  const ranges = foldRanges(tree, from, base);
  return withScratchIndex(tree, files, (git) => ({
    diff: { from, paths: files, sha256: hashOf(git, from, files) },
    tests_changed: testsChanged(git, DIFF, from, files, ranges, baseTips(tree, base, ranges), items),
  }));
}

/**
 * The paths of the item's diff: changed since the baseline, owned by the reviewed items or
 * claimed by or granted to their dispatches, never the ledger's.
 */
function itemFiles(tree, since, editable, claimed) {
  const owns = lib.owner(editable, tree);
  return changedPaths(tree, since)
    .filter((file) => !inLedger(file))
    .filter((file) => claimed.has(file) || owns(file))
    .sort();
}

// ---------------------------------------------------------------------------
// verify-item
// ---------------------------------------------------------------------------

/** The items under review: one id, or the explicitly batched chain in `--items a,b`. */
function reviewed(ledger, itemId, options) {
  const ids = options.items
    ? String(options.items).split(',').map((id) => id.trim()).filter((id) => id.length > 0)
    : [itemId];
  return ids.map((id) => {
    const intent = options.intent
      ? lib.findIntent(ledger, options.intent)
      : ledger.intents.find((entry) => entry.items.some((item) => item.id === id));
    if (!intent) throw new RunError(`work item not found in the live ledger: ${id}`, 'ITEM_NOT_FOUND');
    return { id, intent: intent.id };
  });
}

/** Every path changed since `since` that the union of the reviewed items does not own. */
function sinceOutside(tree, since, editable) {
  const owns = lib.owner(editable, tree);
  return changedPaths(tree, since).filter((file) => !inLedger(file) && !owns(file));
}

/**
 * One item's own check plus its ownership, and its proof. A batch is reviewed as the unit it
 * was built as: each item against its own dispatch, so a change one item of the batch reported
 * is that item's, and under `--since` against the union of its items' editable lists and what
 * run-since-outside.cjs finds to explain a path beside them.
 */
function verifyItem(itemId, options) {
  const tree = treeOf(options);
  try {
    return verified(tree, itemId, options);
  } finally {
    busy.end(tree, 'verify-item');
    leaveProve(tree);
  }
}

/** The step itself, marked in the tree from its first check to the end of its real-app run (run-busy.cjs). */
function verified(tree, itemId, options) {
  const ledger = lib.readLedger(tree);
  const named = reviewed(ledger, itemId, options);
  for (const intent of new Set(named.map((entry) => entry.intent))) {
    refuseOtherTree(tree, intent, `verify-item ${named.map((entry) => entry.id).join(', ')}`, `a proof taken in ${tree} leaves the grants out and reads stale there`);
  }
  const items = named.map((entry) => ({
    ...entry,
    spec: lib.readItemSpec(tree, entry.intent, entry.id),
  }));
  const label = items.map((entry) => entry.id).join(', ');
  const verify = verifyItemCall(tree, items.map((entry) => entry.id));
  const again = options.no_prove ? verifyItemCheapCall(tree, items.map((entry) => entry.id)) : verify;
  refuseOpenFold(tree, again);
  // Items whose checks wait for no machine are proven before those that queue there, each part by a call of its own.
  const parts = partsOf(tree, ledger, items, options);
  if (parts) return inParts(tree, items, parts, options, verifyItem);
  const editable = [
    ...new Set(
      items.flatMap((entry) => (entry.spec.manifest.ownership && entry.spec.manifest.ownership.editable) || [])
    ),
  ];
  const before = readTree(tree);
  // `--since` names the baseline by hand; without it each item answers to its own dispatch,
  // and an item the runner before signed records dispatched is checked the old way.
  const out = [];
  const config = lib.readConfig(tree, options.config);
  const base = options.base || resolveBase(config, null, tree);
  const byHand = options.since ? outsideSince(tree, items, { since: options.since, base, editable }) : null;
  let attribution = byHand ? null : attribute(tree, items, { ...options, base });
  if (attribution && attribution.legacy) {
    out.push(`no signed dispatch for ${attribution.legacy.join(', ')}: checked since HEAD as the runner before signed records did`);
    attribution = null;
  }
  const since = attribution ? attribution.since : options.since || 'HEAD';
  const outside = (attribution || byHand || { outside: sinceOutside(tree, since, editable) }).outside;
  const unreported = attribution ? attribution.unreported : [];
  const attributed = attribution ? attribution.attributed : [];
  if (attribution || byHand) out.push(...(attribution || byHand).lines);
  let failed = outside.length > 0;
  // Every path a dispatch of the items claimed or was granted, the set proofAtHead reads, so a fresh proof is current.
  // A path of another item of their chain is that item's, and its own proof holds it.
  const claimed = new Set(items.flatMap((entry) => dispatchClaims(tree, entry.intent, entry.id)));
  const files = itemFiles(tree, since, editable, claimed);
  // Asked before the checks and after them, and a check may write here: each ask reads the entries as they stand.
  const owns = (file) => claimed.has(file) || lib.ownedBy(file, editable, tree);
  // The prove of committed work walks its commit in a tree beside this one, taken before the first check (run-prove-beside.cjs).
  const beside = proveTree(tree, config, { selected: options.config, items: items.map((entry) => entry.id), files, owns, base, cheap: Boolean(options.no_prove) });
  if (beside) out.push(...beside.out);
  if (options[PREFLIGHT]) return { exit: 0, payload: null, out: beside ? beside.out : [] };
  // Each check runs where the host's verification.run sends it, or here without the key (run-item-check.cjs).
  const planned = checksOf(config, items, [...files, ...outside]);
  busy.begin(tree, 'verify-item', {
    items: items.map((entry) => entry.id), reads: checksRead(config, items, options.no_prove || beside ? [] : files, [...editable, ...claimed], planned),
  });
  const summarize = (output) => ({ counts: parseCounts(output), tail: tailLines(output) });
  const ran = runItemChecks(tree, config, planned);
  const { checks, commands, ...told } = reportChecks(items.map((entry) => entry.id), ran, summarize);
  out.unshift(...ran.left);
  out.push(...told.out);
  if (told.failed) failed = true;

  const payloadOf = (rest) => ({
    items: items.map((entry) => entry.id), item: items[0].id, intent: items[0].intent, since, outside, unreported, checks,
    dispatches: attributed, ...(byHand ? { explained: byHand.explained } : {}), ...rest,
  });
  if (outside.length > 0) {
    out.push(`outside ${label} ownership.editable: ${outside.slice(0, 10).join(', ')}${shallowEnd(tree)}`);
  } else {
    out.push(`ownership clean since ${since}`);
  }
  if (unreported.length > 0) {
    out.push(`owned but not in changed_files: ${unreported.slice(0, 10).join(', ')}. If this item wrote them, run dispatch-log ` +
      'for it again and accept-dispatch its full list, or each sibling\'s review names them outside');
  }
  // No verdict: the last proof stays as it was, and the step runs again (run-check-refused.cjs).
  const noVerdict = (refused, total) => ({
    exit: NO_VERDICT, payload: payloadOf({ proof: null, tests_changed: null, no_verdict: refused }),
    out: [...out, noVerdictLine('item', refused.length, total, again)],
  });
  const unrun = ran.runs.filter((one) => one.line).map((one) => one.command);
  if (unrun.length > 0) return noVerdict(unrun, ran.runs.length);

  // The proof: what ran, and the item's diff since the same baseline the ownership was read from.
  const from = lib.git(tree, ['rev-parse', '--verify', '--quiet', `${since}^{commit}`], { tolerate: true });
  const read = from ? readDiff(tree, from, itemFiles(tree, from, editable, claimed), base, items.map((entry) => entry.id))
    : { diff: null, tests_changed: null };
  const { switched_off: switchedOff, guarded } = read.tests_changed || { switched_off: [], guarded: [] };
  if (switchedOff.length > 0) failed = true;
  for (const entry of switchedOff) out.push(`switched off: ${entry.file}:${entry.line}: ${entry.text}`);
  for (const entry of guarded) out.push(guardWords(entry, ':'));
  // On a host with real_app.prove the journeys the diff changed run here, last, and a red fails the item. A signed proof that is red already over what a builder clears walks none.
  const voided = voidedBy(attributed, outside, checks, switchedOff);
  const head = beside ? beside.head : lib.git(tree, ['rev-parse', 'HEAD']);
  // The walk beside reads nothing here, so this tree is read for the last time and let go before it.
  const checked = beside && readTree(tree);
  if (beside) busy.end(tree, 'verify-item');
  const realApp = proveItem(tree, config, options.config || path.join(lib.SPECS_DIR, 'config.yaml'), read.diff, items[0].id, summarize, {
    cheap: Boolean(options.no_prove), voided: attribution && voided, base, head, verify, beside, last: readItemProof(tree, items[0].intent, items[0].id),
  });
  if (realApp) out.push(...realApp.out);
  if (realApp && realApp.refused) return noVerdict([realApp.refused], 1);
  if (realApp && realApp.record && realApp.record.exit !== 0) failed = true;
  const rewrites = [...planned.map((one) => one.check), realApp && realApp.record && realApp.record.command]
    .flatMap((command) => rewritesOf(config, command));
  const after = checked || readTree(tree);
  const moved = [...new Set([...movedPaths(before, after, owns, rewrites), ...(beside ? beside.written() : [])])];
  if (moved.length > 0) {
    out.push(`no proof: ${namePaths(moved)} written while the checks of ${label} ran, so no run read it for certain. ` +
      `Run it again: ${again}`,
    ...[rewriteLine(before, after, moved)].filter(Boolean));
    return { exit: 2, payload: payloadOf({ proof: null, tests_changed: read.tests_changed, moved }), out };
  }
  const proof = {
    items: items.map((entry) => entry.id), passed: !failed, void: voided, finished_at: new Date().toISOString(),
    head, since, outside, unreported, ...(byHand ? { explained: byHand.explained } : {}), commands, ...read,
    ...(realApp ? { real_app: realApp.record } : {}),
  };
  const written = items.map((entry) => proofPath(tree, entry.intent, entry.id));
  items.forEach((entry, index) => writeProof(written[index], { item: entry.id, intent: entry.intent, ...proof }));
  out.push(`proof ${written[0]}`);

  return {
    exit: failed ? 2 : realApp && realApp.owed ? 3 : 0,
    payload: payloadOf({ proof: written[0], tests_changed: read.tests_changed }),
    out,
  };
}

module.exports = { TAIL_LINES, diffHash, itemOwns, onceFor, parseCounts, proofAtHead, proofPath, provenBytes, readItemProof, tailLines, verifyItem };
