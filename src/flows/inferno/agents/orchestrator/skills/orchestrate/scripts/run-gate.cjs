'use strict';

/** Verification commands retain a proof for each unchanged scope. */

const path = require('path');

const lib = require('./run-lib.cjs');
const { homeDir } = require('./run-state-dir.cjs');
const proofs = require('./run-proofs.cjs');
const { resolveBase } = require('./run-intents.cjs');
const jobs = require('./run-jobs.cjs');
const lanes = require('./run-lanes.cjs');
const intentReview = require('./run-intent-owed.cjs');
const { asideLines } = require('./run-review-aside.cjs');
const { gateEarlyCall, gateEarlyCauseCall, gateStartCall, gateWaitCall } = require('./run-call.cjs');
const { afterRecovery, recoverInterrupted } = require('./run-mutate.cjs');
const cases = require('./run-cases.cjs');
const slot = require('./run-slot.cjs');
const { mergeSlot } = require('./run-config-gates.cjs');
const { lanesSince, startLanesOnly, startOneLane } = require('./run-lanes-only.cjs');
const supersede = require('./run-supersede.cjs');
const { foldBlockers, forgetUnwritten, heldIndex, mergeState, openMerge, refuseDirt, runMerge, scopeOf } = require('./run-dirt.cjs');
const { refuseOpenFold } = require('./run-prove-fold.cjs');
const { withMarks } = require('./run-gate-marks.cjs');
const { nameDirt } = require('./state-halt-notes.cjs');
const { runChecks } = require('./run-check-groups.cjs');
const { closeLeft } = require('./run-check-session.cjs');
const { noVerdictLine } = require('./run-check-refused.cjs');
const { NO_VERDICT } = require('./run-exit.cjs');
const rerun = require('./run-gate-rerun.cjs');
const { newestBase } = require('./run-intent-fold.cjs');
const { foldedOn } = require('./run-base.cjs');
const busy = require('./run-busy.cjs');

const { RunError } = lib;

function treeOf(options) {
  return options.tree || lib.repoRoot(options.cwd);
}

/**
 * Refuse a dirty tree, after closing a host session a killed integrate or gate left open
 * (run-check-session.cjs) and restoring a mutant a killed `mutate` left; returns what those did.
 */
function refuseDirty(tree) {
  const left = closeLeft(tree);
  let restored;
  try {
    restored = [...left, ...recoverInterrupted(tree)];
  } catch (error) {
    if (error instanceof RunError) error.message = afterRecovery(left, error.message);
    throw error;
  }
  const dirty = lib.dirtyPaths(tree);
  if (dirty.length > 0) {
    throw new RunError(afterRecovery(restored,
      `refusing to verify a dirty tree: ${nameDirt(tree, dirty, '. Commit or discard first, or wait until the work that writes them is committed.')}`),
    'DIRTY');
  }
  return restored;
}

/**
 * Paths changed since a ref (the branch against its base, or the tree against HEAD), and what is
 * uncommitted on top. A move names both of its paths, as every reader it is compared with does.
 */
function changedPaths(tree, since) {
  const tracked = lib.gitLines(tree, ['diff', '--name-only', '--no-renames', since], { tolerate: true });
  const untracked = lib.gitLines(tree, ['ls-files', '--others', '--exclude-standard'], { tolerate: true });
  return [...new Set([...tracked, ...untracked])];
}

/** Where the branch starts: its merge base with the newest base the tree knows, so no other landing counts as its own. */
function mergeBase(tree, base) {
  return lib.git(tree, ['merge-base', 'HEAD', newestBase(tree, base)], { tolerate: true }) || base;
}

/**
 * Fold the base branch into the worktree before the gate runs, so the tree the gate proves is
 * the tree ship merges. Without it every intent whose base moved while it was open paid two
 * gates: one here, one after ship folded the base in and found the marker stale (2026-09-03).
 * Commits that reached origin but not the local base are folded too. A conflict stops here with
 * the files named and the merge left in the worktree to resolve. A merge git refuses before it
 * starts, over an uncommitted file the incoming commits change or a staged file, names that file
 * instead, and one that failed with neither never claims a conflict. A base that moved is not folded under
 * the checks of a step that runs in the tree (run-busy.cjs), but by an integrate, which passes `beside`.
 */
function foldBase(tree, base, { beside = false } = {}) {
  const branch = lib.currentBranch(tree);
  const before = lib.git(tree, ['rev-parse', 'HEAD']);
  if (lib.git(tree, ['remote'], { tolerate: true })) lib.git(tree, ['fetch', '--quiet', 'origin', base], { tolerate: true });
  const refs = [base, `origin/${base}`].filter((ref) => lib.git(tree, ['rev-parse', '--verify', '--quiet', ref], { tolerate: true }));
  // Neither here nor on origin: git's own refusal of the name, as FOLD_FAILED below.
  if (refs.length === 0) refs.push(base);
  const moves = (ref) => lib.git(tree, ['merge-base', '--is-ancestor', ref, 'HEAD'], { tolerate: true }) === null;
  if (!beside && refs.some(moves)) busy.refuseFold(tree, base);
  for (const ref of refs) {
    const open = openMerge(tree);
    const run = runMerge(tree, ['--no-edit', ref]);
    if (run.status !== 0) {
      const conflicts = lib.gitLines(tree, ['diff', '--name-only', '--diff-filter=U'], { tolerate: true });
      if (conflicts.length === 0) {
        const { forgot, aside } = forgetUnwritten(tree, open, run);
        // Before the uncommitted files: committing those would close a merge that holds nothing.
        if (['empty', 'ending'].includes(mergeState(tree))) refuseOpenFold(tree, 'run the step again', 'git folds nothing over it');
        // A merge just forgotten failed on the index, whatever file a sibling staged meanwhile.
        if (!forgot) refuseDirt(foldBlockers(tree, ref), `refusing to fold ${ref} into ${branch} over uncommitted files git will not merge across (one its commits change, or a staged one)`,
          'Commit or discard them, or wait until the work that writes them is committed, then run the step again.');
        // Over a held index the merge by hand would leave open what was just forgotten.
        throw new RunError(`merging ${ref} into ${branch} failed with no conflicted file; ` +
          `${heldIndex(tree) || `run git merge ${ref} in ${tree} to see why, fix that`}, then run the step again.${aside ? ` ${aside}.` : ''}`, 'FOLD_FAILED');
      }
      // The refusal shows ten, and carries them all for the calls integrate adds (run-fold-hand.cjs).
      throw Object.assign(new RunError(
        `conflict folding ${ref} into ${branch}: ${conflicts.slice(0, 10).join(', ')}. ` +
          'Resolve them in the worktree so both sides\' goals survive, commit, then run the step again.',
        'FOLD_CONFLICT'
      ), { conflicts });
    }
  }
  return lib.git(tree, ['rev-parse', 'HEAD']) === before ? [] : [`folded ${base} into ${branch}`];
}

// ---------------------------------------------------------------------------
// gate
// ---------------------------------------------------------------------------

/** Whose work a failed command's inputs were written by while it ran (run-moved-by.cjs), or nothing. */
const besideText = (beside) => (beside && beside.length > 0
  ? ` (written while it ran: ${beside.slice(0, 5).map((one) => `${one.path} by ${one.by}`).join('; ')}${beside.length > 5 ? ` and ${beside.length - 5} more` : ''})` : '');

/** The human lines for a gate's results, the same whether run here or read from a finished job. */
function describe(results) {
  const out = [];
  for (const entry of results) {
    if (entry.result === 'skip') out.push(`SKIP ${entry.command} (no path in scope changed)`);
    else if (entry.result === 'green') out.push(`GREEN ${entry.seconds}s ${entry.command} (unchanged since ${entry.stamp})`);
    else if (entry.result === 'pass') out.push(`PASS ${entry.seconds}s ${entry.command}`);
    else if (entry.result === 'refused') out.push(`NO VERDICT ${entry.command} -> ${entry.log}`, entry.line);
    else {
      out.push(`FAIL ${entry.seconds}s ${entry.command} -> ${entry.log}${besideText(entry.beside)}`);
      out.push(...lib.tail(entry.log, 5));
    }
  }
  return out;
}

/** The last line of a gate whose commands the host's wrapper ran nothing for twice. */
const gateNoVerdict = (tree, payload) => noVerdictLine('finalize', payload.no_verdict.length, payload.results.length, (payload.early ? gateEarlyCall : gateStartCall)(tree));

function gateCommands(tree, selected) {
  const config = lib.readConfig(tree, selected);
  const commands = (config.verification && config.verification.finalize) || [];
  if (commands.length === 0) {
    throw new RunError(
      `no verification.finalize list in ${selected || `${lib.SPECS_DIR}/config.yaml`}: the gate has nothing to run`,
      'NO_GATE'
    );
  }
  return { config, commands };
}

/** A leftover flake_rerun key from a running session's config is read and ignored, never refused. */
function ignoredKeys(config) {
  return config.verification && config.verification.flake_rerun !== undefined
    ? ['IGNORED verification.flake_rerun: a red command stays red'] : [];
}

/**
 * The whole branch answers for its tester cases, and for each case its brief says the tester
 * proves: null when it does, else the red gate result, before any command or lane runs.
 */
function casesRefusal(tree, config, base, intent, folded, shown) {
  const brief = path.join(tree, lib.SPECS_DIR, 'intents', intent, 'brief.md');
  const stale = cases.refusal(tree, config, `${mergeBase(tree, base)}..HEAD`, brief, base);
  if (!stale) return null;
  return { exit: 2, payload: { ok: false, tree, branch: lib.currentBranch(tree), folded, results: [], cases: stale.payload }, out: [...shown, ...stale.out] };
}

/** Run the finalize commands in this process. `gate` below dispatches between this, --detach and --wait. */
function gateNow(options) {
  const tree = treeOf(options);
  const restored = refuseDirty(tree);
  const initial = gateCommands(tree, options.config);
  const base = options.base || resolveBase(initial.config, options.intent, tree);
  const intent = intentReview.intentFor(tree, options);
  const before = lib.git(tree, ['rev-parse', 'HEAD']);
  const folded = foldBase(tree, base);
  const { config, commands } = gateCommands(tree, options.config);
  // Marked until gateCall returns, so no record plants a mutant under these commands (run-busy.cjs), and
  // before anything below reads the tree: one that started during the fold may have a mutant in it now.
  const scopes = config.verification.finalize_scopes || {};
  busy.begin(tree, 'gate', { reads: scopeOf(commands.map((command) => scopes[command] || null)) });
  const shown = [...restored, ...folded, ...ignoredKeys(config)];
  const stale = casesRefusal(tree, config, base, intent, folded.length > 0, shown);
  if (stale) return stale;
  const unreviewed = intentReview.gateRefusal(tree, foldedOn(config, base), intent, before, shown);
  if (unreviewed) return unreviewed;
  shown.push(...asideLines(tree, intent, { withdrawn: true }));
  return verify(tree, options, { config, commands, shown, folded: folded.length > 0 });
}

/** Run the finalize commands on the tree as it stands past its fold, and hold the verdict to it: the gate's, and the early checks' (run-gate-early.cjs). */
function verify(tree, options, { config, commands, shown, folded }) {
  // Reject a verdict if the inputs change while the gate runs.
  const codeHash = lib.codeTreeHash(tree);
  const started = proofs.scopeHash(tree);
  const definition = JSON.stringify(config.verification);
  const branch = lib.currentBranch(tree);
  const dir = path.join(homeDir(tree), `gate-${lib.stamp()}`);
  // A gate on the code the last verdict was red on runs that red again: with its cause, or the line that says it records none.
  const again = rerun.rerunOf(tree, config, options, codeHash);
  shown.push(...again.out);

  // A failed command is red on its first failure: no rerun mints a proof. With
  // verification.session the commands it reaches share one host session, closed there too. A
  // command the host's wrapper ran nothing for runs once more in a fresh session, and is no
  // verdict after a second refusal (run-check-refused.cjs). Groups that run side by side may each end red.
  const checked = runChecks(tree, config, { commands, selected: options.config, dir, force: Boolean(options.force), stop: true });
  const { ran: results } = checked;
  const failures = results.filter((entry) => entry.result === 'fail');
  const red = failures.length > 0;
  const moved = !red && checked.refused.length === 0 &&
    (proofs.movedUnder(tree, config, options.config, { started }, results) || JSON.stringify(lib.readConfig(tree, options.config).verification) !== definition);
  // The verdict on this code is the next gate's to read; its lines and the close's ride in the result, so a detached gate's --wait prints them.
  const verdict = rerun.settle(tree, config, options.config, again, { hash: codeHash, dir, failed: failures, green: !red && checked.refused.length === 0 && !moved });
  const notes = [...checked.notes, ...verdict.notes];
  const noted = notes.length > 0 ? { notes } : {};
  if (red) {
    const out = [...shown, ...describe(results), ...notes];
    if (failures.some((entry) => entry.moved)) out.push('the code changed while the gate ran. Re-run the gate.');
    return { exit: 2, payload: { ok: false, tree, branch, folded, results, ...noted }, out };
  }
  if (checked.refused.length > 0) {
    const payload = { ok: false, tree, branch, folded, results, no_verdict: checked.refused.map((entry) => entry.command), ...noted };
    return { exit: NO_VERDICT, payload, out: [...shown, ...describe(results), ...notes, gateNoVerdict(tree, payload)] };
  }

  if (moved) {
    const out = [...shown, ...describe(results), ...notes, 'the code changed while the gate ran. Re-run the gate.'];
    return { exit: 2, payload: { ok: false, tree, branch, folded, results, moved: true, ...noted }, out };
  }

  return {
    exit: 0,
    payload: { ok: true, tree, branch, folded, results, hash: codeHash, ...noted, ...verdict.payload },
    out: [...shown, ...describe(results), ...notes, `green ${codeHash}`],
  };
}

// ---------------------------------------------------------------------------
// gate --detach / gate --wait
//
// The gate outruns the ten-minute cap a host puts on one tool call, and a background tool
// call is orphaned the moment a headless run ends its turn (2026-09-03: the orchestrator
// wrote "I'll continue when it exits" and the process exited with it, gate and all). So the
// gate runs as its own detached process and the orchestrator blocks on it in slices that fit
// the cap: `--wait` exits 0 green, 2 red, 4 still running, and 4 means call it again. A gate or a lane
// whose process died without a result, as in a reboot, is no red of the branch: 5, start it again. One
// that refused says so in its log and is 2.
//
// With `verification.merge_slot` on, a gate folds and starts only at the head of the merge
// slot (run-slot.cjs), so an intent behind another folds a base that no longer moves under it.
// A queued detach exits 4 too, and its `--wait` starts the gate once the ticket is at the head.
// ---------------------------------------------------------------------------

const queuedLine = (ahead) => `queued behind ${ahead[0]} (${ahead.length} ahead); nothing folded`;

function queued(tree, ahead, out, next) {
  return { exit: 4, payload: { queued: true, tree, ahead }, out: [...out, queuedLine(ahead), next] };
}

function gateDetach(options) {
  const tree = treeOf(options);
  const restored = refuseDirty(tree);
  const { config } = gateCommands(tree, options.config);
  const paths = jobs.jobPaths(tree);
  // A supersede stops the tree's running lanes first and leads the detach with what it proved.
  if (options.supersede) restored.push(...supersede.supersede(tree, config, options.config, { lanesOnly: Boolean(options.lanes_only) }));
  else supersede.refusePlain(tree, { early: true });

  if (options.lanes_only) {
    const base = options.base || resolveBase(config, null, tree);
    const since = lanesSince(tree, options.since, base) || mergeBase(tree, base);
    return startLanesOnly(tree, options, config, restored, changedPaths(tree, since));
  }
  const intent = intentReview.intentFor(tree, options);
  if (mergeSlot(config)) {
    const turn = slot.take(tree, { intent });
    if (!turn.head) {
      rerun.pend(tree, options);
      return queued(tree, turn.ahead, [...restored, ...turn.out], `wait with: ${gateWaitCall(tree)}`);
    }
  }
  const before = lib.git(tree, ['rev-parse', 'HEAD']);
  const base = options.base || resolveBase(config, options.intent, tree);
  const foldLines = foldBase(tree, base);
  // A record that started during the fold, refused here too: its mutant would read as a change, and the child would die of it.
  busy.refuseRacing(tree);
  const current = gateCommands(tree, options.config).config;
  const folded = [...restored, ...foldLines, ...ignoredKeys(current)];
  // Refused here too, or the child dies refusing and --wait reports a gate with no result.
  // A red cases check gives the ticket back as a red --wait does, so the next detach starts afresh.
  const stale = casesRefusal(tree, current, base, intent, foldLines.length > 0, folded);
  if (stale && mergeSlot(current)) slot.release(tree);
  if (stale) return stale;
  const unreviewed = intentReview.gateRefusal(tree, foldedOn(current, base), intent, before, folded);
  if (unreviewed) return unreviewed;
  folded.push(...asideLines(tree, intent, { withdrawn: true }));
  // Refused here, past the fold, before a lane starts: a cause on no rerun, or one the base holds the limit for.
  const again = rerun.detachRerun(tree, current, options);
  folded.push(...again.out);
  const laneStart = lanes.startLanes(tree, options, current, changedPaths(tree, mergeBase(tree, base)));
  const args = ['gate', '--tree', tree, '--json'];
  if (options.base) args.push('--base', options.base);
  if (options.intent) args.push('--intent', options.intent);
  if (options.config) args.push('--config', options.config);
  if (options.force) args.push('--force');
  if (again.cause) args.push('--cause', again.cause, '--by', again.by);
  // The gate is a process the run launched in its worktree, so teardown may stop it.
  const job = jobs.detach(tree, args, paths, {
    config: options.config || `${lib.SPECS_DIR}/config.yaml`, lanes: laneStart.started, head: lib.git(tree, ['rev-parse', 'HEAD']),
  });
  return {
    exit: 0,
    payload: { started: true, folded: foldLines.length > 0, ...job },
    out: [...folded, `gate started pid ${job.pid}`, `log ${paths.log}`, `result ${paths.result}`, ...laneStart.out,
      `wait with: ${gateWaitCall(tree)}`],
  };
}

function finished(job) {
  const home = job.home || job.tree;
  const result = jobs.readJson(job.result);
  if (result && Array.isArray(result.results)) {
    const out = [...describe(result.results), ...(Array.isArray(result.notes) ? result.notes : [])];
    if (result.ok) out.push(result.early ? `early checks green ${result.hash}: the gate after the intent review runs again only what changed since` : `green ${result.hash}`);
    if (result.early && !result.ok && !Array.isArray(result.no_verdict)) {
      out.push(`send each red to its item's builder, then start the early checks on the fix: ${gateEarlyCall(home)}`,
        `if a red is not this branch's work, run the same code again with its cause: ${gateEarlyCauseCall(home)}`);
    }
    if (Array.isArray(result.no_verdict)) return { exit: NO_VERDICT, payload: result, out: [...out, gateNoVerdict(home, result)] };
    return { exit: result.ok ? 0 : 2, payload: result, out };
  }
  // A refusal is the step's own answer. A process that just died gave none, and the wait ends on the call that starts it again (run-lanes.cjs).
  return {
    exit: jobs.refused(job.log) ? 2 : NO_VERDICT,
    payload: { ok: false, tree: home, branch: job.branch, results: [], died: true },
    out: [`gate process ${job.pid} ended without a result -> ${job.log}`, ...lib.tail(job.log, 5)],
  };
}

/**
 * gate --wait under the merge slot: block while the tree's ticket waits behind the head, then
 * start the gate at the head unless one started since the ticket was taken. Returns the result
 * to print instead of the wait, or the lines that lead the wait; a tree with no ticket waits as today.
 */
function slotWait(tree, options, deadline) {
  slot.renew(tree);
  const out = [];
  let turn = slot.standing(tree);
  for (; turn.ticket && turn.ahead.length > 0; turn = slot.standing(tree)) {
    out.push(...turn.out);
    if (Date.now() >= deadline) return { result: queued(tree, turn.ahead, out, `call ${gateWaitCall(tree)} again`) };
    jobs.sleepSync(Math.min(jobs.QUEUE_POLL_MS, Math.max(1, deadline - Date.now())));
  }
  out.push(...turn.out);
  if (!turn.ticket) return { lead: out };
  const job = jobs.readJson(jobs.jobPaths(tree).job);
  if (job && Date.parse(job.started) >= Date.parse(turn.ticket.taken)) return { lead: out };
  const started = gateDetach(options);
  if (started.exit !== 0) return { result: { ...started, out: [...out, ...started.out] } };
  return { lead: [...out, ...started.out.filter((line) => !line.startsWith('wait with: '))] };
}

function gateWait(options) {
  const tree = treeOf(options);
  const deadline = Date.now() + Number(options.minutes || 9) * 60000;
  const turn = mergeSlot(lib.readConfig(tree, options.config)) ? slotWait(tree, options, deadline) : { lead: [] };
  if (turn.result) return turn.result;
  const job = jobs.readJson(jobs.jobPaths(tree).job);
  if (!job) {
    throw new RunError(`no gate has been started for this tree; start one with ${gateStartCall(tree)}`, 'NO_GATE_JOB');
  }
  jobs.refuseOtherTree(job, tree);
  const selected = path.resolve(tree, options.config || `${lib.SPECS_DIR}/config.yaml`);
  const configured = path.resolve(tree, job.config || `${lib.SPECS_DIR}/config.yaml`);
  if (selected !== configured) {
    throw new RunError(`the started gate uses config ${job.config}. Wait with the same --config file.`, 'GATE_CONFIG');
  }
  return lanes.waitAll(job, options, deadline, () => finished(job), turn.lead);
}

/** gate --detach --lane <name>: walk that one lane again on its own, on a clean tree, with no fold and no ticket. */
function laneDetach(options) {
  const tree = treeOf(options);
  const restored = refuseDirty(tree);
  return startOneLane(tree, options, lib.readConfig(tree, options.config), restored);
}

/** Route a gate call; a verdict carries the marked criteria beside it (run-gate-marks.cjs). */
function gate(options) {
  return withMarks(options, gateCall(options));
}

function gateCall(options) {
  if (options.detach && options.wait) throw new RunError('gate takes --detach or --wait, not both', 'BAD_ARGS', 1);
  if (options.lane && options.detach && (options.lanes_only || options.supersede)) {
    throw new RunError('gate takes --lane with --detach alone, not with --lanes-only or --supersede', 'BAD_ARGS', 1);
  }
  if (options.early && (options.wait || options.lane || options.lanes_only)) throw new RunError('gate takes --early with --detach, alone or beside --supersede', 'BAD_ARGS', 1);
  if (options.lanes_only && !options.detach) throw new RunError('gate takes --lanes-only only with --detach', 'BAD_ARGS', 1);
  if (options.since && !options.lanes_only) throw new RunError('gate takes --since only with --detach --lanes-only', 'BAD_ARGS', 1);
  if (options.holder && !options.lanes_only) throw new RunError('gate takes --holder only with --detach --lanes-only', 'BAD_ARGS', 1);
  if (options.supersede && !options.detach) throw new RunError('gate takes --supersede only with --detach', 'BAD_ARGS', 1);
  // Required here: run-gate-early.cjs loads this file.
  if (options.early) return require('./run-gate-early.cjs')[options.detach ? 'earlyDetach' : 'earlyNow'](options);
  if (options.lane && options.detach) return laneDetach(options);
  if (options.lane) return lanes.laneNow(options);
  if (options.detach) return gateDetach(options);
  if (options.wait) return gateWait(options);
  try {
    return gateNow(options);
  } finally {
    busy.end(treeOf(options), 'gate');
  }
}

// ---------------------------------------------------------------------------
// green
// ---------------------------------------------------------------------------

function green(options) {
  const tree = treeOf(options);
  const restored = refuseDirty(tree);
  const { config, commands } = gateCommands(tree, options.config);
  const hash = lib.codeTreeHash(tree);
  const missing = commands.filter((command) => !proofs.readProof(proofs.commandProof(tree, config, options.config, command)));
  const base = options.base || resolveBase(config, options.intent, tree);
  const merge = intentReview.mergeOwed(tree, foldedOn(config, base), intentReview.intentFor(tree, options));
  const smoke = lanes.smokeOwed(tree, config, options.config, changedPaths(tree, mergeBase(tree, base)));
  const owed = [...merge.owed, ...smoke.owed];
  const out = [...restored, ...merge.out, ...smoke.out];
  if (missing.length === 0 && owed.length === 0) {
    // An after_ship path is no merge's to wait for: the payload carries it so the ship prints it as owed.
    const payload = merge.after.length > 0 ? { green: true, hash, after_ship: merge.after } : { green: true, hash };
    return { exit: 0, payload, out: [...restored, ...smoke.out, `green ${hash}`] };
  }
  if (missing.length > 0) {
    const more = missing.length > 5 ? ` and ${missing.length - 5} more` : '';
    out.push(`no green marker for ${hash}`, `without a proof on this tree: ${missing.slice(0, 5).join(', ')}${more}`, 'run gate first');
  }
  return { exit: 3, payload: { green: false, hash, missing, owed }, out };
}

module.exports = {
  casesRefusal,
  changedPaths,
  describe,
  foldBase,
  gate,
  gateCommands,
  green,
  mergeBase,
  refuseDirty,
  treeOf,
  verify,
};
