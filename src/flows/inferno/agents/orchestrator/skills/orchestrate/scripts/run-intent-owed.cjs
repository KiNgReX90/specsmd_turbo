'use strict';

/**
 * Whether the intent review holds for a tree, and what the gate and green owe without it.
 *
 * The review binds the whole tree by content (`proofs.scopeHash` with no scope), which leaves
 * out the ledger (lib.inLedger), all of `.specs-inferno/` but its rule files: a ledger commit,
 * the review file itself and an archive move keep it current, and any code change voids it, except a change to a `review.outside` kb that the
 * base synced and the intent never touched (outsideHash); `["**"]` binds it to the files the
 * intent changed. The gate checks it after its fold, so it never proves a tree the reviewer did
 * not read, and green checks it before every merge, which is the one call both hosts and a hand
 * merge make. A fix review is owed again too once a file one of its findings names changed
 * (`fixedWhy`), a spec or the brief as well, which neither hash holds, and in a clone that does not hold
 * the commit it read, where nothing tells whether one did.
 */

const fs = require('fs');
const { createHash } = require('crypto');
const path = require('path');

const lib = require('./run-lib.cjs');
const proofs = require('./run-proofs.cjs');
const { intentOf } = require('./run-worktrees.cjs');
const { parseIntentReview } = require('./run-intent-review-file.cjs');
const { proofOwed } = require('./run-review-aside.cjs');
const { itemProofs } = require('./run-mutant-coverage.cjs');
const { intentRecordCall, intentReviewCall, scanCall } = require('./run-call.cjs');
const { reviewBase } = require('./run-base.cjs');
const { reviewFollowUps, reviewOutside } = require('./run-config-gates.cjs');
const { caseWords } = require('./run-case-words.cjs');
const { baseRefs, foldBound, isLedger, ownFiles } = require('./run-intent-fold.cjs');
const { reviewPath, sentBack } = require('./run-review-file.cjs');
const { listedIn, previousReview } = require('./run-review-delta.cjs');
const { lostCommit } = require('./run-review-span.cjs');
const { deferredItems } = require('./state-defer.cjs');
const { evidenceExists, openAfterShip } = require('./run-after-ship.cjs');
const { walkProblem } = require('./run-criterion-proofs.cjs');
const { rulesFor } = require('./run-review-asks.cjs');
const { isNew } = require('./run-rules.cjs');
const { openNotes } = require('./run-review-notes.cjs');

const { RunError } = lib;

/** An intent file: in the live intent dir, or in the archive once archive-intent moved it there. */
function intentFile(tree, intentId, name) {
  const live = path.join(lib.SPECS_DIR, 'intents', intentId, name);
  const archived = path.join(lib.SPECS_DIR, 'archive', 'intents', intentId, name);
  if (fs.existsSync(path.join(tree, live))) return live;
  if (fs.existsSync(path.join(tree, archived))) return archived;
  const liveDir = fs.existsSync(path.join(tree, path.dirname(live)));
  return !liveDir && fs.existsSync(path.join(tree, path.dirname(archived))) ? archived : live;
}

const intentReviewPath = (tree, intentId) => intentFile(tree, intentId, 'review.yaml');
const scanPath = (tree, intentId) => intentFile(tree, intentId, 'scan.yaml');

/** The intent a tree builds: `--intent`, else its `inferno-intent/<id>-<stamp>` branch. Fails closed. */
function intentFor(tree, options = {}) {
  if (options.intent) return options.intent;
  const branch = lib.currentBranch(tree);
  const id = intentOf(branch);
  if (id) return id;
  throw new RunError(
    `cannot tell which intent ${tree} builds: its branch ${branch} is no intent branch. Pass --intent <id>.`,
    'NO_INTENT'
  );
}

/**
 * The work items of the intent, from its spec files, live or archived. A deferred item is left
 * out: it owes no review, no proof and no mutant, so neither the review nor the gate waits on it.
 */
function intentItems(tree, intentId) {
  const ids = new Set();
  for (const base of [['intents'], ['archive', 'intents']]) {
    const dir = path.join(tree, lib.SPECS_DIR, ...base, intentId, 'work-items');
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir)) if (file.endsWith('.md')) ids.add(file.slice(0, -3));
  }
  const deferred = deferredItems(lib.statePath(tree), intentId);
  return [...ids].filter((id) => !deferred.has(id)).sort();
}

/** The ids of the collected scan's lines, or null when no scan was collected. */
function scanIds(tree, intentId) {
  const rel = scanPath(tree, intentId);
  if (!fs.existsSync(path.join(tree, rel))) return null;
  const doc = lib.parseYaml(fs.readFileSync(path.join(tree, rel), 'utf8'));
  const lines = doc && Array.isArray(doc.lines) ? doc.lines : [];
  return lines.map((line) => (line && typeof line.id === 'string' ? line.id : null)).filter(Boolean);
}

/** The scan is owed on every host until `run.cjs scan --collect` recorded one for the intent. */
function scanOwed(tree, intentId) {
  return scanIds(tree, intentId) === null;
}

/**
 * Validate a review file against the intent as it stands; `owing` false leaves out what each criterion owes.
 * `config` is the one the call runs with, which every gate mark that counts is held to (run-mutant-coverage.cjs),
 * and `whole` says the review being recorded read the whole intent, so no earlier one bounds its findings.
 * The rules the intent runs under say which keys the file may hold, also of one on record.
 */
function parseFor(tree, rel, intentId, recorded, owing = true, config, whole = false) {
  const items = intentItems(tree, intentId);
  return parseIntentReview(tree, rel, {
    recorded, items, scanIds: scanIds(tree, intentId) || [], proofs: owing ? itemProofs(tree, intentId, items, config) : [], config, whole,
    rules: rulesFor(tree, intentId), followUps: reviewFollowUps(config),
  });
}

/**
 * The tree hashes that leave out the kb the base synced, or null when `review.outside` is unset.
 * A kb path is left out only while the branch holds the base's version of it: one that differs
 * from the merge base of the base or of origin's base, or is dirty, is the intent's own edit and
 * stays in, so a doubtful path voids the review rather than keeps it. `["**"]` makes every path
 * kb, which binds the review to the files the intent changed. The first hash is the one recorded;
 * the second names the intent's ledger files too, as reviews recorded before that was fixed hashed them.
 */
function outsideHashes(tree, config, released = false) {
  const globs = reviewOutside(config || {});
  if (globs.length === 0) return null;
  const base = reviewBase(config, tree);
  // A base that is the tree's own branch moves with it, so no diff tells its kb edits from a sync.
  const own = ownFiles(tree, base);
  if (own === null) return null; // a base it cannot diff leaves the kb in: the review is judged by the whole tree
  // The intent's own kb paths are named too: a page it deleted is in no hash of the files that exist.
  // A ledger path is in no tree hash, so it is named in none either: the review's own record would void it.
  const named = [...own].filter((file) => lib.matchesAny(file, globs)).sort();
  // `released` hashes as the released flow did, which read a rule file as ledger (rulesHeld).
  const rule = (file) => released && lib.inStandards(file);
  const hash = proofs.scopeHash(tree, null, { skip: (file) => rule(file) || (lib.matchesAny(file, globs) && !own.has(file)) });
  const digest = (names) => createHash('sha256').update(JSON.stringify([hash, names])).digest('hex');
  return [digest(named.filter((file) => !isLedger(file) && !rule(file))), digest(named)];
}

/** The hash `run.cjs review` records as tree_outside, or null when `review.outside` is unset. */
function outsideHash(tree, config) {
  const hashes = outsideHashes(tree, config);
  return hashes && hashes[0];
}

/**
 * Whether no rule file changed since the commit the review read. The released flow hashed none
 * (lib.inLedger), so a hash it recorded holds while that is so. The defer rule beside them is ledger.
 */
function rulesHeld(tree, review) {
  const rules = [`${lib.STANDARDS_DIR}/**`];
  try {
    return proofs.scopeHash(tree, rules, { skip: isLedger }) === proofs.scopeHash(tree, rules, { skip: isLedger, ref: String(review.commit) });
  } catch (error) {
    if (error instanceof RunError) return false;
    throw error;
  }
}

/** The review's tree hash holds for the tree, as recorded now or by the released flow. */
const treeHolds = (tree, review) => review.tree === proofs.scopeHash(tree) ||
  (review.tree === proofs.scopeHash(tree, null, { skip: lib.inStandards }) && rulesHeld(tree, review));

/**
 * The review reads the tree as it stands, and every `Case-words:` claim: one in a commit after the one it
 * read changes no file, and no reviewer saw it.
 */
const reviewCurrent = (tree, config, review) => treeCurrent(tree, config, review) &&
  caseWords(tree, reviewBase(config, tree), review.commit).length === 0;

/** The review's hash is the tree's as it stands, whole or with the kb the base synced left out. */
function treeCurrent(tree, config, review) {
  if (treeHolds(tree, review)) return true;
  if (typeof review.tree_outside !== 'string') return false;
  const released = rulesHeld(tree, review) && outsideHashes(tree, config, true);
  const hashes = [...(outsideHashes(tree, config) || []), ...(released || [])];
  return hashes.includes(review.tree_outside);
}

/**
 * Whether the base the call reads against holds the commit a review given another `--base` read from. That
 * review covers what stands on that base alone: what lies below it, a commit of the intent a base named by
 * mistake holds or the intent ahead before it landed, is in no review of this one until the base holds it.
 */
const baseHolds = (tree, config, review) => !review.base_commit || baseRefs(tree, reviewBase(config, tree))
  .some((ref) => lib.git(tree, ['merge-base', '--is-ancestor', review.base_commit, ref], { tolerate: true }) !== null);

const changedLine = (review) => `the code changed since the review read it at ${(review.commit || 'an unknown commit').slice(0, 7)}`;

/**
 * Why the fix review `rel` is owed though its hashes hold: the files its findings name that changed since the
 * commit it read, wherever they sit, or null when none did. The commit that fixes a spec or the brief alone moves
 * no hash of the review, and the clean verdict after it has to read that commit. The review file itself is none,
 * since its record changed it.
 */
function fixedWhy(tree, rel, review) {
  const named = listedIn([{ findings: review.findings }]).filter((file) => file !== rel.split(path.sep).join('/'));
  if (named.length === 0 || !review.commit) return null;
  const lost = lostCommit(tree, review.commit);
  if (lost) return lost;
  const fixed = lib.gitLines(tree, ['--literal-pathspecs', 'diff', '--name-only', '--no-renames', `${review.commit}..HEAD`, '--', ...named], { tolerate: true });
  return fixed.length > 0 ? `${fixed.join(', ')}, which a finding names, changed since the review read it at ${review.commit.slice(0, 7)}` : null;
}

/**
 * Why a clean review that reads the tree is owed still: an item recorded a note since that it does not answer. A
 * ledger commit moves no hash of the review, so nothing else would send it out again, and the gate would wait on it.
 */
function unanswered(tree, intentId) {
  const open = isNew({ rules: rulesFor(tree, intentId) }) ? openNotes(tree, intentId) : [];
  return open.length === 0 ? null : `note ${open.map(({ id }) => id).join(', ')} came after the review and has no answer`;
}

/**
 * The review as it holds for the tree: `owed` lists every reason it does not, empty when a
 * recorded review reads clean for the current content, and `fixed` says why a review whose hashes may
 * hold is one of them, or null: a fix review that was answered (fixedWhy), a clean one with a note it does not
 * answer (unanswered), or on a branch that is its own
 * base one of another base. That branch says nothing of what lies below it, and a review of the whole starts
 * at its own head there, so what changed since is read as a delta of that review, as after a rebase that
 * rewrote the commit it was read from. One that says fix and still reads the tree stays what it is there:
 * a delta of nothing could only take its findings away. A recorded file the review refuses now is
 * `refused`: it goes back to its reviewer, and the record call is what runs next, never the call
 * that read it. A clean review whose only refusal is a criterion that owes a proof, on a tree
 * that moved since its record, as a fold that rewrote a mutated line or a pinned copy leaves it,
 * is owed a review instead: its record's dispatch read another tree, so no record of the file can
 * close the gap. The review call reads it as a delta of the recorded review, or whole while that
 * review still binds the tree. An error of the count that is no refusal reads as any other error.
 */
function intentReviewState(tree, config, intentId) {
  const rel = intentReviewPath(tree, intentId);
  const owed = [];
  if (scanOwed(tree, intentId)) {
    owed.push(`the scan is owed: run ${scanCall(tree)}, spawn the dispatch lines it prints, ` +
      `then run ${scanCall(tree, null, true)} before the review`);
  }
  if (!fs.existsSync(path.join(tree, rel))) return { rel, review: null, owed: [...owed, 'no intent review yet'] };
  if (lib.gitLines(tree, ['status', '--porcelain', '--', rel]).length > 0) {
    return { rel, review: null, owed: [...owed, `${rel} is written but not recorded`] };
  }
  let review;
  try {
    review = parseFor(tree, rel, intentId, true, false);
    if (!baseHolds(tree, config, review)) {
      const base = reviewBase(config, tree);
      const ownBase = base === lib.currentBranch(tree);
      const unanswered = ownBase && review.verdict !== 'clean' && reviewCurrent(tree, config, review);
      const why = `the review was given another base and read from ${review.base_commit.slice(0, 7)}, ` +
        `which ${base} does not hold: land what it was read on into ${base}, or review the intent against ${base}`;
      if (!unanswered) return { rel, review: ownBase ? review : null, owed: [...owed, why], fixed: why };
    }
    parseFor(tree, rel, intentId, true, true, config);
  } catch (error) {
    if (!(error instanceof RunError)) throw error;
    if (review && error.refused && !treeHolds(tree, review)) {
      const delta = !reviewCurrent(tree, config, review);
      return { rel, review: delta ? review : null, owed: [...owed, ...(delta ? [changedLine(review)] : []), error.refused] };
    }
    return { rel, review: null, refused: Boolean(error.refused), owed: [...owed, sentBack(error, intentRecordCall(tree))] };
  }
  let fixed = null;
  if (!reviewCurrent(tree, config, review)) {
    owed.push(treeCurrent(tree, config, review)
      ? `a Case-words line came after the commit the review read, ${(review.commit || 'an unknown commit').slice(0, 7)}`
      : changedLine(review));
  } else if (review.verdict !== 'clean') {
    fixed = fixedWhy(tree, rel, review);
    owed.push(fixed || proofOwed(tree, intentId, review, config) || 'the review says fix and its findings are not fixed');
  } else {
    fixed = unanswered(tree, intentId);
    if (fixed) owed.push(fixed);
  }
  return { rel, review, owed, fixed };
}

/**
 * The gate's refusal after its fold, or null when the review holds. `before` is HEAD before
 * the fold: when the fold moved the tree, the reviewer reads the base delta from there.
 * `shown` are the lines the gate printed so far.
 */
function gateRefusal(tree, config, intentId, before, shown) {
  const state = intentReviewState(tree, config, intentId);
  if (state.owed.length === 0) return null;
  const out = [...shown, ...state.owed.map((reason) => `intent review owed: ${reason}`)];
  const moved = lib.git(tree, ['rev-parse', 'HEAD']) !== before;
  if (moved) {
    const from = `the fold moved the tree from ${lib.git(tree, ['rev-parse', '--short', before])}`;
    // Under review.outside the delta dispatch names what of the fold the review binds (run-intent-fold.cjs).
    const fold = foldBound(tree, config, before, reviewBase(config, tree));
    if (!fold) out.push(`${from}; the reviewer reads the base delta from there`);
    else out.push(fold.bound.length ? `${from} and changed what the review binds: ${fold.bound.join(' ')}` : `${from} and changed no file the review binds`);
  }
  out.push(`run ${state.refused ? intentRecordCall(tree) : intentReviewCall(tree)} first, then gate again`);
  return { exit: 3, payload: { ok: false, tree, owed: ['review'], reasons: state.owed, folded: moved }, out };
}

/**
 * The items of the intent whose minor-only fix settled with no second item review, each with
 * the range nobody re-read: from the commit that fix review read to the commit it settled at.
 * Only those settled after `from`, the commit the intent review reads from, so a delta of the
 * intent review lists none the last one already read.
 */
function settledItems(tree, intentId, from) {
  const intent = lib.readLedger(tree).intents.find((entry) => entry.id === intentId);
  const short = (ref) => lib.git(tree, ['rev-parse', '--short', ref], { tolerate: true }) || ref.slice(0, 7);
  return (intent ? intent.items : []).filter((item) => item.review === 'settled' && item.review_commit).flatMap((item) => {
    if (from && lib.git(tree, ['merge-base', '--is-ancestor', item.review_commit, from], { tolerate: true }) !== null) return [];
    const read = previousReview(tree, reviewPath(intentId, item.id));
    return [{ item: item.id, range: `${read ? short(read.commit.trim()) : 'unknown'}..${short(item.review_commit)}` }];
  });
}

/**
 * What a merge still owes beyond the command proofs: the review for this tree and the
 * evidence of every external criterion, held to the tree as it is where the entry names the commit
 * it was taken on. `after` lists the after_ship entries whose path is
 * missing, which the merge does not wait for and the ship prints as owed (run-after-ship.cjs).
 * The smoke lane's proof joins this list when the flow gains one.
 */
function mergeOwed(tree, config, intentId) {
  const owed = [];
  const out = [];
  const state = intentReviewState(tree, config, intentId);
  if (state.owed.length > 0) {
    owed.push('review');
    out.push(...state.owed.map((reason) => `intent review owed: ${reason}`));
  }
  // A walk taken on a named commit is asked again whether it still proves its criterion on the tree as it is.
  const missing = (state.review ? state.review.criteria : []).filter((entry) => entry.proof === 'external')
    .map((entry) => ({ ...entry, stale: walkProblem(tree, intentId, config, entry) }))
    .filter((entry) => entry.stale || !evidenceExists(tree, intentId, entry.evidence));
  if (missing.length > 0) {
    owed.push('evidence');
    out.push(...missing.map((entry) => `evidence owed: ${entry.evidence} for ${entry.criterion}${entry.stale ? `: ${entry.stale}` : ''}`));
  }
  return { owed, out, after: state.review ? openAfterShip(tree, intentId, state.review.criteria) : [] };
}

module.exports = {
  gateRefusal, intentFor, intentItems, intentReviewPath, intentReviewState, mergeOwed, outsideHash, parseFor, reviewCurrent,
  scanOwed, scanPath, settledItems,
};
