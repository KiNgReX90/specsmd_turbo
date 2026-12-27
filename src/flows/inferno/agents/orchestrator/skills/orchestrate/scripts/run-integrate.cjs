'use strict';

/**
 * `run.cjs integrate`: the step that lands one item, or one explicitly batched chain.
 *
 * It folds the base branch in, runs the cheap checks on the committed tree, and only then
 * completes the item in the ledger with the sha it proved. Completion used to come first, so
 * a run that died between the mark and the checks left a ledger claiming verified about a
 * tree nothing had verified, and the next run released the successor on top of it (measured
 * 2026-09-09).
 *
 * A browser step runs here only for a project that configures `verification.integrate_e2e`.
 * The first host configures none since 2026-09-11: a selection cost as much as the whole suite
 * and the finalize gate ran the whole suite again anyway, because a proof is keyed on the
 * command string. Its browser suite is in `verification.finalize` and runs once per intent.
 *
 * The checks of an intent's own worktree run on its commit, in a tree beside it (run-proof-tree.cjs), so
 * a builder writes on in the worktree meanwhile and neither holds the other back. The primary checkout
 * has no such tree, and its checks read it as it stands.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { stateDir } = require('./run-state-dir.cjs');
const gate = require('./run-gate.cjs');
const proofs = require('./run-proofs.cjs');
const writer = require('./state-transition.cjs');
const impact = require('./run-e2e-impact.cjs');
const { resolveBase } = require('./run-intents.cjs');
const { checkDoubles } = require('./check-doubles.cjs');
const cases = require('./run-cases.cjs');
const { owedReviews } = require('./run-review.cjs');
const { refuseUnproven } = require('./run-prove-owed.cjs');
const { refuseOpenFold } = require('./run-prove-fold.cjs');
const { namingWayOn } = require('./run-fold-hand.cjs');
const { afterRecovery, recoverInterrupted } = require('./run-mutate.cjs');
const { landingSince, sinceCommit } = require('./run-since.cjs');
const dirt = require('./run-dirt.cjs');
const { runChecks } = require('./run-check-groups.cjs');
const { closeLeft } = require('./run-check-session.cjs');
const { noVerdictLine } = require('./run-check-refused.cjs');
const { NO_VERDICT } = require('./run-exit.cjs');
const rerun = require('./run-gate-rerun.cjs');
const { integrateAgainCall } = require('./run-call.cjs');
const { PREFLIGHT } = require('./run-jobs.cjs');
const { readTree } = require('./run-tree-read.cjs');
const busy = require('./run-busy.cjs');
const proofTree = require('./run-proof-tree.cjs');
const { refuseEarly } = require('./run-release.cjs');

const { RunError } = lib;
const MOVED = 'the code changed while integrate ran. Re-run integrate.';

/** The items this call lands: one `--item`, or the explicit chain in `--items a,b`. */
function itemIds(options) {
  const listed = options.items ? String(options.items).split(',') : [];
  const ids = [...listed, options.item]
    .map((id) => (id ? String(id).trim() : ''))
    .filter((id) => id.length > 0);
  return [...new Set(ids)];
}

function intentOf(ledger, itemId, options) {
  const intent = options.intent
    ? lib.findIntent(ledger, options.intent)
    : ledger.intents.find((entry) => entry.items.some((item) => item.id === itemId));
  if (!intent) throw new RunError(`work item not found in the live ledger: ${itemId}`, 'ITEM_NOT_FOUND');
  return intent;
}

/**
 * Commit the files the completion wrote: the ledger and each work-item file it rewrote. The
 * list is exact and goes through a pathspec, so a review another reviewer writes while
 * integrate runs, or a file staged beside it, stays out of the commit.
 */
function commitLedger(tree, written, message) {
  const paths = [path.join(lib.SPECS_DIR, 'state.yaml'), ...written]
    .filter((rel) => fs.existsSync(path.join(tree, rel)));
  if (paths.length === 0) return [];
  lib.git(tree, ['add', '--', ...paths]);
  if (lib.gitLines(tree, ['diff', '--cached', '--name-only', '--', ...paths], { tolerate: true }).length === 0) return [];
  lib.git(tree, ['commit', '-q', '-m', message, '--', ...paths]);
  return [`ledger commit ${lib.git(tree, ['rev-parse', '--short', 'HEAD'])}`];
}

/**
 * Mark every item of this landing completed, each carrying the sha the checks ran on. The
 * proof is what `state-transition.cjs complete-item` refuses to be marked without. The tree
 * goes along and the host config comes from the caller record, so a refusal the writer raises
 * prints integrate's own calls.
 */
function completeItems(tree, ids, options, proved) {
  const ledger = lib.readLedger(tree);
  const proof = lib.git(tree, ['rev-parse', '--short', proved]);
  const intentIds = new Set();
  const written = [];
  const out = [];
  for (const id of ids) {
    const intent = intentOf(ledger, id, options);
    intentIds.add(intent.id);
    const result = writer.completeItem({ file: ledger.file, intent: intent.id, item: id, proof, tree });
    if (result.markdown) written.push(result.markdown);
    out.push(result.changed ? `completed ${id} at ${proof}` : `${id} ${result.note}`);
  }
  const label = ids.length === 1 ? ids[0] : ids.join(', ');
  out.push(...commitLedger(tree, written, `specsmd(${[...intentIds].join(', ')}): complete ${label} integrated at ${proof}`));
  return { proof, out };
}

/** The live ledger, or an empty one where a tree carries none. */
function ledgerOf(tree) {
  try {
    return lib.readLedger(tree);
  } catch (error) {
    return { intents: [], file: null };
  }
}

/**
 * The browser journeys this landing can break: the item's own spec targets, the specs the
 * changed sources map to, and the whole suite when a changed source no entry covers leaves the
 * question open. Returns null when the project configures no e2e at integrate.
 */
function e2eSelection(tree, config, ids, options, anchor) {
  if (!impact.section(config)) return null;
  const ledger = ledgerOf(tree);
  const manifests = [];
  for (const id of ids) {
    try {
      const intent = intentOf(ledger, id, options);
      manifests.push(lib.readItemSpec(tree, intent.id, id).manifest);
    } catch (error) {
      continue;
    }
  }
  const since = impact.sinceRef(tree, ledger, { items: ids, anchor });
  // Integrate selects from the paths the intent committed inside the selection's own range; the
  // work tree never enters the selection. A committed path a sibling has dirty again selects the
  // step, and the step then refuses that file as what it reads.
  const changed = since ? impact.committedSince(tree, since) : [];
  return impact.select({ changed, manifests, config });
}

/**
 * What a landing owns or commits: every file of its items' `ownership.editable`, and, when it
 * lands an item, the ledger and each item's work-item file, which the completion rewrites and
 * the ledger commit stages. An id the live ledger lacks owns nothing here; integrate refuses it
 * once a dead mutant is back.
 */
function landingFiles(tree, ids, options) {
  if (ids.length === 0) return () => false;
  const ledger = ledgerOf(tree);
  const written = new Set([path.posix.join(lib.SPECS_DIR, 'state.yaml')]);
  const editable = [];
  for (const id of ids) {
    const intent = ledger.intents.find((entry) =>
      (!options.intent || entry.id === options.intent) && entry.items.some((item) => item.id === id));
    if (!intent) continue;
    written.add(path.posix.join(lib.SPECS_DIR, 'intents', intent.id, 'work-items', `${id}.md`));
    const manifest = lib.readItemSpec(tree, intent.id, id).manifest || {};
    editable.push(...((manifest.ownership && manifest.ownership.editable) || []));
  }
  return (file) => written.has(file) || lib.ownedBy(file, editable, tree);
}

/**
 * What the integrate checks of `config` read: those `runs` keeps, the browser step whole when it
 * runs. Before the fold nothing says which run, so every configured one counts.
 */
function checksRead(config, runs = () => true, e2e = Boolean(impact.section(config))) {
  const verification = config.verification || {};
  const scopes = verification.finalize_scopes || {};
  const commands = (verification.integrate || []).filter(runs);
  return dirt.scopeOf([...commands.map((command) => scopes[command] || null), ...(e2e ? [null] : [])]);
}

/**
 * Integrate runs the selected checks and retains each successful command's proof. A leftover
 * of a killed mutate is put back first, and every way out says so, a refusal included.
 *
 * Sibling builders and reviewers work in the same tree, so integrate refuses only the
 * uncommitted files it would read or commit: here what the landing owns or commits, after the
 * fold what a check it runs reads. One sibling file anywhere used to hold every landing
 * (2026-11-09). A live mutant holds it only in such a file, or inside any configured check's
 * scope, since the running set is known only after the fold. Where the checks run on the commit, in the
 * proof tree, they read no file of this one, so only what the landing owns or commits is held.
 */
function integrate(options) {
  const tree = gate.treeOf(options);
  // A host session a killed integrate or gate left open is closed first (run-check-session.cjs).
  const left = closeLeft(tree);
  try {
    const result = integrateTree(tree, options);
    return { ...result, out: [...left, ...result.out] };
  } catch (error) {
    if (error instanceof RunError) error.message = afterRecovery(left, error.message);
    throw error;
  }
}

function integrateTree(tree, options) {
  const { initial, landing } = readLanding(tree, options);
  const configured = checksRead(initial);
  const readHere = (file) => !proofTree.apart(tree) && dirt.reads(configured, file);
  const restored = recoverInterrupted(tree, { keepLive: (file) => !landing(file) && !readHere(file) });
  try {
    refuseLandingDirt(tree, landing);
    const result = checkAndLand(tree, options, initial, landing);
    return { ...result, out: [...restored, ...result.out] };
  } catch (error) {
    if (error instanceof RunError) error.message = afterRecovery(restored, error.message);
    throw error;
  } finally {
    busy.end(tree, 'integrate');
    proofTree.leave(tree, 'integrate');
  }
}

const refuseLandingDirt = (tree, landing) => dirt.refuseDirt(dirt.dirtyFiles(tree).filter(landing),
  'refusing to integrate over uncommitted files this landing owns or commits', 'Commit or discard them, then run integrate again.');

/**
 * The config and what the landing owns or commits, read before integrate knows what to keep a
 * live mutant for. A refusal here still puts a dead mutant back first and says so; a live one is
 * left to its run, since this call reads nothing more.
 */
function readLanding(tree, options) {
  try {
    const initial = lib.readConfig(tree, options.config);
    return { initial, landing: landingFiles(tree, itemIds(options), options) };
  } catch (error) {
    if (error instanceof RunError) error.message = afterRecovery(recoverInterrupted(tree, { keepLive: () => true }), error.message);
    throw error;
  }
}

/** Fold the base, or, in the job of a detach that folded it (`from`, where HEAD stood before), say what that fold did. */
function foldOnce(tree, base, from) {
  if (!from) return gate.foldBase(tree, base, { beside: true });
  return from === lib.git(tree, ['rev-parse', 'HEAD']) ? [] : [`folded ${base} into ${lib.currentBranch(tree)}`];
}

/** Where the checks run on `head`: the proof tree, stood there now, or this tree when it has none or the config names no check. */
function checksAt(tree, options, head, ids) {
  const config = lib.readConfig(tree, options.config);
  const { integrate = [] } = config.verification || {};
  if (!proofTree.apart(tree) || (integrate.length === 0 && !impact.section(config))) return { dir: tree, selected: options.config, out: [], apart: false };
  return { ...proofTree.stand(tree, 'integrate', { head, selected: options.config, config, items: ids }), apart: true };
}

/** Every id first, before the fold and before any write: an item lands only over a clean review of its files as they stand, and a batch never lands half. */
function refuseUnreviewed(tree, ids, options) {
  const owed = ids.length > 0 ? owedReviews(tree, lib.readLedger(tree), ids, options) : [];
  if (owed.length > 0) throw new RunError(`item review owed, nothing integrated: ${owed.join('; ')}`, 'ITEM_REVIEW_OWED', 3);
}

/**
 * Hold a landing whose checks ran beside this tree to what the tree became meanwhile: `head`, the commit
 * they proved, still lies under it, and no edit and no commit since took the review or the prove the item
 * lands on. Returns false when the branch no longer holds that commit.
 */
function stillLands(tree, ids, options, config, lands, head) {
  if (lib.git(tree, ['merge-base', '--is-ancestor', head, 'HEAD'], { tolerate: true }) === null) return false;
  refuseLandingDirt(tree, lands);
  if (head === lib.git(tree, ['rev-parse', 'HEAD'])) return true;
  refuseUnreviewed(tree, ids, options);
  refuseUnproven(tree, ids, options, config, 'a commit landed beside the checks');
  return true;
}

/**
 * The base a landing is read against: the configured one, or what `--base` names, a branch or a commit of the configured base.
 * This branch and a commit of its own are refused: read against them the branch changed nothing, so no scoped check would run.
 */
function baseOf(tree, config, options) {
  const own = resolveBase(config, options.intent, tree);
  const named = options.base;
  const told = (...args) => lib.git(tree, args, { tolerate: true });
  if (!named || named === own || told('rev-parse', '--verify', '--quiet', `${named}^{commit}`) === null) return named || own;
  const branch = [`refs/heads/${named}`, `refs/remotes/origin/${named}`].some((ref) => told('rev-parse', '--verify', '--quiet', ref) !== null);
  const held = branch ? named !== lib.currentBranch(tree) : [own, `origin/${own}`].some((ref) => told('merge-base', '--is-ancestor', named, ref) !== null);
  if (!held) {
    throw new RunError(`--base ${named} is no commit of ${own}. Read against it this branch changed nothing, so its scoped checks would not run. ` +
      `Name ${own}, another branch, or a commit ${own} holds`, 'BAD_ARGS', 1);
  }
  return named;
}

function checkAndLand(tree, options, initial, lands) {
  const base = baseOf(tree, initial, options);
  const ids = itemIds(options);
  refuseUnreviewed(tree, ids, options);
  refuseEarly(tree, ids, (id) => intentOf(lib.readLedger(tree), id, options));
  const past = refuseUnproven(tree, ids, options, initial);
  // A --since is read before the fold moves HEAD, so `HEAD~1` names the commit before the edit
  // and a typo is refused before anything merges.
  const named = options.since ? sinceCommit(tree, options.since) : null;
  const from = options.job ? options.from : undefined;
  const before = from || lib.git(tree, ['rev-parse', 'HEAD']);
  // Preserve the branch position before folding the base. Only the browser selection reads it,
  // so a project that configures none reads no git history for it.
  const anchor = impact.section(initial) ? impact.anchorFor(tree, base, before) : null;
  const folded = namingWayOn(tree, () => foldOnce(tree, base, from));
  // origin/<base> is read after the fold, which merged it: on the base branch the diff from it
  // is then exactly the unpushed commits. Off the base the merge base stays the anchor.
  const landing = landingSince(tree, base, named);
  const since = landing ? landing.ref : gate.mergeBase(tree, base);
  const head = lib.git(tree, ['rev-parse', 'HEAD']);
  const at = checksAt(tree, options, head, ids);
  const lead = [...past, ...folded, ...at.out, ...(landing ? landing.out : [])];
  // The commit's own config where the checks run on the commit: a builder may be changing this tree's.
  const config = lib.readConfig(at.dir, at.selected);
  // A fold that moved what an item's prove covers leaves that prove of an older tree, so the landing owes a new one.
  if (folded.length > 0) refuseUnproven(tree, ids, options, config, folded[0]);
  const commands = (config.verification && config.verification.integrate) || [];
  const definition = JSON.stringify(config.verification);
  const branch = lib.currentBranch(tree);
  const dir = path.join(stateDir(tree), `integrate-${lib.stamp()}`);
  const results = [];
  // A command with a `finalize_scopes` entry runs here only when the branch touched one of its
  // globs. Without it the cargo tree was left out of this list
  // for cost, and an item merged eight broken Rust cases through a green integrate that the
  // next builder found (2026-09-10). On the base branch the merge base is HEAD, so a direct
  // build skipped every scoped check after a commit inside its scope (2026-11-09); with no diff
  // to read there, `changed` is null and every scoped command runs. Only committed paths count,
  // so a sibling's uncommitted file never selects a check.
  const scopes = (config.verification && config.verification.finalize_scopes) || {};
  const changed = landing && landing.all ? null : lib.gitLines(tree, ['diff', '--name-only', '--no-renames', since, 'HEAD'], { tolerate: true });
  const runs = (command) => !scopes[command] || !changed || changed.some((file) => lib.matchesAny(file, scopes[command]));
  const selection = e2eSelection(tree, config, ids, options, anchor);
  // A check reads the tree it runs in, a sibling's uncommitted bytes included, and a remote run
  // mirrors them, so such a file is refused before any check runs; the proof tree holds none. The same scopes
  // are what the landing must not move under: a sibling writing outside them leaves the landing standing.
  const read = checksRead(config, runs, Boolean(selection && selection.command));
  // Marked until integrateTree returns, so no record plants a mutant under these checks (run-busy.cjs), and
  // before the tree is read: one that started during the fold may have a mutant in it now, which is no dirt.
  // A detach asks for the fold and the refusals up to here alone, so it marks nothing and the job begins at the checks.
  // The proof tree was marked before it was moved (`stand`), and is let go when either ends.
  const last = selection ? selection.command : null;
  if (at.apart) proofTree.refusePaths(tree, at.dir, config, [...commands, last]);
  else if (!options[PREFLIGHT]) busy.begin(tree, 'integrate', { items: ids, reads: read });
  dirt.refuseDirt(dirt.dirtyFiles(at.dir).filter((file) => dirt.reads(read, file)),
    `refusing to integrate over uncommitted files a check this landing runs reads${at.apart ? `, in ${at.dir}, where it runs them` : ''}`,
    at.apart ? 'No builder writes there: see what does, as a hook of git or an install, and keep it from writing there, then run integrate again.'
      : 'Commit or discard them, or wait until the work that writes them is committed, then run integrate again.');
  if (options[PREFLIGHT]) return { exit: 0, payload: { folded: folded.length > 0 }, out: [...folded, ...at.out], carried: { from: before, ...(named ? { since: named } : {}) } };
  const reading = readTree(at.dir, config);
  const started = proofs.scopeHash(at.dir, read, { reading });

  // `moved`, as in the gate's payload: every red of it asks for a run again, so none is a builder's to correct yet.
  const red = (out, moved = false) => ({ exit: 2, payload: { ok: false, tree, branch, items: ids, folded: folded.length > 0, results, ...(moved ? { moved } : {}) }, out });

  // The double ratchet runs first: a branch that fakes more of the app is refused before any
  // command spends time proving it. On the base with no landing there is nothing to count, so
  // it skips and says why, never a PASS that held HEAD to itself.
  const doubles = config.doubles === undefined ? null
    : landing && landing.all ? { exit: 0, out: [`SKIP doubles (on ${base} with no unpushed commit and no --since: no landing to count)`] }
      : checkDoubles({ ...options, tree, base, since: landing ? landing.ref : undefined }, config);
  if (doubles && doubles.exit !== 0) return red([...lead, ...doubles.out]);
  // The tester cases the branch changes the truth of are edited or answered before any command runs.
  const stale = cases.refusal(tree, config, `${since || gate.mergeBase(tree, base)}..HEAD`, null, base);
  if (stale) return red([...lead, ...stale.out]);
  // An integrate on the code a command it runs was red on runs that red again: with its cause, or the line that says it records none.
  const codeHash = lib.codeTreeHash(at.dir);
  const step = { name: 'integrate', commands: [...commands.filter(runs), ...(last ? [last] : [])], ids, since: options.since };
  const again = rerun.rerunOf(tree, config, options, codeHash, step, reading);
  lead.push(...again.out);
  const settle = (verdict) => rerun.settle(tree, config, options.config, again, { hash: codeHash, dir, ...verdict }).notes;

  // Every command runs, red or not, and one red result names every failure. Stopping at the
  // first failure cost one orchestrator round trip and one builder correction per failing
  // command: an item that broke check, definitions and cargo paid three integrate runs and
  // three followups to learn what one run could have said.
  // With verification.session the commands it reaches run in one session of the host's wrapper,
  // closed before anything is reported; the browser step runs only after every command passed.
  // A check the wrapper ran nothing for runs once more in a fresh session (run-check-refused.cjs).
  // The groups of verification.groups run side by side, and every red among them is named too.
  // A landing whose every check is green already needs no install to read them.
  const green = (command) => {
    const proof = proofs.commandProof(at.dir, config, at.selected, command, undefined, reading);
    return !proof.rerun && proofs.readProof(proof);
  };
  if (at.apart && !step.commands.every(green)) proofTree.install(at.dir, config);
  const checked = runChecks(at.dir, config, { commands, runs, last, selected: at.selected, dir, landing: ids });
  results.push(...checked.ran);
  const failures = results.filter((entry) => entry.result === 'fail');
  if (failures.length > 0) {
    return red([
      ...lead,
      ...gate.describe(results),
      ...checked.notes,
      failedLine(failures, commands.length, integrateAgainCall(tree, ids, options.since)),
      ...settle({ failed: failures }),
    ], failures.every(unsure));
  }
  const unrun = noVerdict(results, checked, lead, ids, options, { tree, branch, folded, total: commands.length });
  if (unrun) return unrun;

  const out = [...lead, ...(doubles ? doubles.out : [])];
  if (commands.length === 0) {
    out.push(`no verification.integrate list in ${lib.SPECS_DIR}/config.yaml: folded ${base} only`);
  } else {
    out.push(...gate.describe(results));
  }

  if (checked.last) {
    results.push(checked.last);
    out.push(...gate.describe(results.slice(-1)));
    if (checked.last.result === 'fail') return red([...out, ...checked.notes, ...settle({ failed: checked.last })], unsure(checked.last));
  } else if (selection) {
    out.push(`SKIP e2e (${selection.reason})`);
  }
  out.push(...checked.notes);

  if (proofs.movedUnder(at.dir, config, at.selected, { scope: read, started }, results) ||
      JSON.stringify(lib.readConfig(at.dir, at.selected).verification) !== definition) {
    return red([...out, MOVED], true);
  }
  out.push(...settle({ green: true }));

  if (ids.length === 0) {
    return { exit: 0, payload: { ok: true, tree, branch, items: [], folded: folded.length > 0, results }, out };
  }
  // A merge another call left open meanwhile is refused before the first write, and before anything reads its files as edits to discard.
  refuseOpenFold(tree, integrateAgainCall(tree, ids, options.since), 'nothing was completed, and each check that passed keeps its proof');
  // In this tree the scopes stand as they were checked, whatever a sibling committed outside them; beside it the checks proved their commit alone.
  if (at.apart && !stillLands(tree, ids, options, config, lands, head)) return red([...out, MOVED], true);
  const completion = completeItems(tree, ids, options, at.apart ? head : 'HEAD');
  return {
    exit: 0,
    payload: { ok: true, tree, branch, items: ids, proof: completion.proof, folded: folded.length > 0, results },
    out: [...out, ...completion.out],
  };
}

/** A failure whose inputs moved while it ran, or were written by another's work then: nobody knows which bytes that check read. */
const unsure = (entry) => Boolean(entry.moved || entry.beside);

/**
 * The last line of a red integrate: every failure goes to the builder in one correction, but for
 * an unsure one, which integrate runs again before it is sent.
 */
function failedLine(failures, total, again) {
  const doubted = failures.filter(unsure);
  const head = `${failures.length} of ${total} integrate command(s) failed; `;
  if (doubted.length === 0) return `${head}send every failure above to the builder in one correction.`;
  const rest = failures.length > doubted.length ? 'send every other failure above to the builder in one correction, and ' : '';
  return `${head}${rest}run integrate again before you send ${doubted.map((entry) => entry.command).join(', ')}, whose inputs were written while it ran: ${again}`;
}

/**
 * The end of an integrate whose checks the host's wrapper ran nothing for twice: no FAIL, no
 * builder, no proof of theirs, its own exit and the call that runs the step again. Null when every
 * check reached a verdict.
 */
function noVerdict(results, checked, lead, ids, options, { tree, branch, folded, total }) {
  if (checked.refused.length === 0) return null;
  const all = checked.last ? [...results, checked.last] : results;
  return {
    exit: NO_VERDICT,
    payload: { ok: false, tree, branch, items: ids, folded: folded.length > 0, results: all, no_verdict: checked.refused.map((entry) => entry.command) },
    out: [...lead, ...gate.describe(all), ...checked.notes,
      noVerdictLine('integrate', checked.refused.length, total + (checked.last ? 1 : 0), integrateAgainCall(tree, ids, options.since))],
  };
}

module.exports = { integrate, itemIds };
