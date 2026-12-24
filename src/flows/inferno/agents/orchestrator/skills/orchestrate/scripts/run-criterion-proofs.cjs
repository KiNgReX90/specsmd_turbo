'use strict';

/**
 * The external and code proofs of an item criterion, beside a caught mutant, a checked pin and a
 * gate mark. A criterion only a walk no lane or reachable machine runs can prove ends in
 * `(proof: external)`, and one only a fact of the tree no mutant can turn red shows in
 * `(proof: code)` (run-criterion-marks.cjs proofMark). The intent review then names it
 * `<item>:<n>` under `criteria` with that proof and `where`, a check the record runs green.
 *
 * The record counts such an entry only for a criterion whose line ends in the mark of that kind,
 * in time as a gate mark is in time, so a reviewer cannot grant itself the form. An external
 * entry also names its `evidence`, a file under the intent's evidence folder that names the
 * commit it was taken on, and `at`, that commit; its `where` reads that file. No file the host
 * says an external proof binds (`review.external`, run-config-gates.cjs) may have changed between
 * `at` and the tree, save a base-side change the intent never touched under `review.outside`
 * (run-intent-fold.cjs), so a fold never voids a walk of the same binary. A read of those files
 * that fails is a problem of the entry and never reads as no file changed.
 *
 * Only the intent review's record runs a check (run-review-mutants.cjs), once per distinct `where`,
 * as written under bash at the tree's root and never through a wrapper. Every record, clean or fix,
 * holds every entry named `<item>:<n>` with proof external or code, whether or not its criterion's
 * mark counts, and refuses while one has a problem (`recordProofs`). So a reader holds the static
 * problems alone: each entry of a recorded review ran green at its record, also where a deferral
 * turns a fix review clean or a later spec commit adds the mark, and the review's tree hash voids
 * it when the code changes.
 *
 * An external entry of a success criterion of the brief, `SC-<n>`, that names `at` is held at the
 * record as an item's external entry is, and the merge asks its static problem again (`walkProblem`,
 * run-intent-owed.cjs mergeOwed). One with no `at` is held to nothing here: its evidence may come
 * after the record and may be a person's reading, and the merge waits for its path alone.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const lib = require('./run-lib.cjs');
const { proofMark } = require('./run-criterion-marks.cjs');
const { NAMED } = require('./run-mutant-coverage.cjs');
const { criterionId } = require('./run-after-ship.cjs');
const { reviewExternal, reviewOutside } = require('./run-config-gates.cjs');
const { ownFiles } = require('./run-intent-fold.cjs');
const { stateDir } = require('./run-state-dir.cjs');
const { KILLED, commandMissing, readLog } = require('./run-mutate-verdict.cjs');

const KINDS = ['external', 'code'];

/** An entry of the review's `criteria` that names an item criterion, `<item>:<n>`, with proof external or code. */
const ofItem = (entry) => Boolean(entry) && KINDS.includes(entry.proof) && NAMED.test(String(entry.criterion));

/** An entry of a success criterion of the brief that names `at`, the commit its evidence was taken on, as only an external one may. */
const ofBrief = (entry) => Boolean(entry) && entry.at !== undefined && criterionId(entry.criterion) !== null;

/**
 * The entries of the review's `criteria` the count reads: those of an item criterion whose line
 * ends in the proof mark of that kind and is not late.
 */
function marked(items, criteria) {
  return (criteria || []).filter(ofItem).filter((entry) => {
    const named = NAMED.exec(String(entry.criterion));
    const item = items.find((one) => one.id === named[1]);
    const index = Number(named[2]) - 1;
    return Boolean(item) && index >= 0 && index < item.criteria.length &&
      proofMark(item.criteria[index]) === entry.proof && !(item.late || []).includes(index);
  });
}

/** The paths a `-z` read of git lists, or null when it fails or passes the buffer: a list cut short is no list. */
function names(tree, args) {
  const result = spawnSync('git', args, { cwd: tree, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  return result.status === 0 && !result.error ? result.stdout.split('\0').filter(Boolean) : null;
}

/**
 * The files an external proof taken at commit `at` binds that differ on the tree as it is: the
 * diff `at` to HEAD, the dirty files and the untracked ones, outside the ledger, under
 * `review.external`'s scope and outside its except, and, when `review.outside` is set and the
 * intent's own files can be told, either one of those or outside its globs. A file with
 * uncommitted work is the intent's own. Sorted, or null when one of the reads failed.
 */
function bound(tree, config, at) {
  const committed = names(tree, ['diff', '--name-only', '--no-renames', '-z', at, 'HEAD']);
  const dirty = names(tree, ['diff', '--name-only', '--no-renames', '-z', 'HEAD']);
  const untracked = names(tree, ['ls-files', '--others', '--exclude-standard', '-z']);
  if (!committed || !dirty || !untracked) return null;
  const uncommitted = new Set([...dirty, ...untracked]);
  const { scope, except } = reviewExternal(config);
  const outside = reviewOutside(config);
  // Required here: run-intents loads the review modules, which load this one.
  const own = outside.length > 0 ? ownFiles(tree, require('./run-intents.cjs').resolveBase(config, null, tree)) : null;
  return [...new Set([...committed, ...uncommitted])]
    .filter((file) => !lib.inLedger(file) && lib.matchesAny(file, scope) && !lib.matchesAny(file, except))
    .filter((file) => own === null || own.has(file) || uncommitted.has(file) || !lib.matchesAny(file, outside))
    .sort();
}

/**
 * The file an evidence path names under the intent's evidence folder, found live or archived as
 * the merge finds it (run-after-ship.cjs evidenceExists), or null.
 */
function evidenceFile(tree, intentId, rel) {
  const [live, archived] = [['intents'], ['archive', 'intents']].map((base) => `${[lib.SPECS_DIR, ...base, intentId].join('/')}/`);
  const own = rel.startsWith(live) ? rel.slice(live.length) : rel.startsWith(archived) ? rel.slice(archived.length) : null;
  if (own === null || !own.startsWith('evidence/')) return null;
  return [live + own, archived + own].map((one) => path.join(tree, one))
    .find((file) => fs.existsSync(file) && fs.statSync(file).isFile()) || null;
}

/** The static problem of an entry, verbatim, or null: a code entry has none. */
function problem(tree, intentId, config, entry) {
  if (entry.proof !== 'external') return null;
  const evidence = String(entry.evidence || '');
  const file = evidenceFile(tree, intentId, evidence);
  if (!file) return `its evidence ${evidence} is no file under the intent's evidence folder`;
  const at = entry.at === undefined || entry.at === null ? '' : String(entry.at).trim();
  if (!at) return 'it names no commit under at, the commit its evidence was taken on';
  const sha = (lib.git(tree, ['rev-parse', '--verify', '--quiet', `${at}^{commit}`], { tolerate: true }) || '').trim();
  if (!sha) return `at names ${at}, which is no commit of this repository`;
  const sha7 = sha.slice(0, 7);
  if (!evidence.includes(sha7) && !fs.readFileSync(file, 'utf8').includes(sha7)) {
    return `its evidence names no ${sha7}, the commit at gives, in its path or its text`;
  }
  if (!String(entry.where || '').includes(evidence)) return `its where is no check of ${evidence}`;
  const changed = bound(tree, config, sha);
  if (changed === null) return `the files changed since ${sha7} cannot be read, so its evidence is not held to the tree`;
  if (changed.length === 0) return null;
  const more = changed.length > 1 ? ` and ${changed.length - 1} more` : '';
  return `${changed[0]} changed since ${sha7}${more}, so its evidence is of an older build: take it again on the tree as it is`;
}

/** Why the walk a success criterion's entry names no longer proves it on the tree as it is, or null; null too for any other entry. */
const walkProblem = (tree, intentId, config, entry) => (ofBrief(entry) ? problem(tree, intentId, config, entry) : null);

/** What one run of a check says: null when it exits 0, else why its entry is not held. */
function verdict(run) {
  if (run.code === 0 && !run.signal) return null;
  if (run.signal || KILLED.has(run.code)) return `its check was killed (exit ${run.signal || run.code} -> ${run.log}): record again`;
  const missing = commandMissing(run, readLog(run.log));
  if (missing) return missing.why;
  return `its check is red on the tree as it is (exit ${run.code} -> ${run.log})`;
}

/**
 * Each distinct `where` of the entries with no problem, run once, as written, under bash at the
 * tree's root and never through a wrapper: a map from each `where` to `verdict`'s answer.
 */
function runChecks(tree, entries) {
  const verdicts = new Map();
  const stamp = lib.stamp();
  for (const entry of entries) {
    const where = String(entry.where);
    if (entry.problem || verdicts.has(where)) continue;
    const log = path.join(stateDir(tree), `criterion-proof-${stamp}-${verdicts.size + 1}.log`);
    verdicts.set(where, verdict(lib.runShell(where, tree, log, { wrap: false })));
  }
  return verdicts;
}

/**
 * What a record holds every item entry of its `criteria` to, whatever its verdict and whether or
 * not the criterion's mark counts, and every success criterion's external entry that names `at`:
 * `verdicts`, the answer of each check, and `refused`, one line per entry with a problem. A record
 * with a line is refused, so no recorded review holds such an entry whose check did not run green.
 */
function recordProofs(tree, intentId, config, criteria) {
  const entries = (criteria || []).map((entry, index) => ({ ...entry, index })).filter((entry) => ofItem(entry) || ofBrief(entry))
    .map((entry) => ({ ...entry, problem: problem(tree, intentId, config, entry) }));
  const verdicts = runChecks(tree, entries);
  const refused = entries.map((entry) => ({ ...entry, problem: entry.problem || verdicts.get(String(entry.where)) }))
    .filter((entry) => entry.problem)
    .map((entry) => `criteria entry ${entry.index + 1} (${entry.criterion}): ${entry.problem}`);
  return { verdicts, refused };
}

/**
 * The marked entries, each with its `problem`: the static one, else its check's answer in
 * `verdicts`, else null. With no config given the tree's own is read, and only for a marked entry.
 */
function held(tree, intentId, config, items, criteria, verdicts = new Map()) {
  const entries = marked(items, criteria);
  if (entries.length === 0) return [];
  const read = config || lib.readConfig(tree);
  return entries.map((entry) => ({
    ...entry,
    problem: problem(tree, intentId, read, entry) || verdicts.get(String(entry.where)) || null,
  }));
}

module.exports = { bound, held, marked, problem, recordProofs, runChecks, walkProblem };
