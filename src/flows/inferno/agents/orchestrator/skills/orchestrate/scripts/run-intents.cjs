'use strict';

/**
 * Intent-level steps of `run.cjs`: select, claim, unclaim, worktree, the dispatch log and its acceptance.
 * Every ledger write goes through state-transition.cjs, the single writer.
 *
 * `frontier` is the sixth step and lives in run-frontier.cjs, which is the item graph rather
 * than the intent. It is re-exported here so `run.cjs` keeps one intent-level module.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const lib = require('./run-lib.cjs');
const writer = require('./state-transition.cjs');
const dispatch = require('./run-dispatch.cjs');
const { standardsFor } = require('./run-standards.cjs');
const { builderLines, refuseFlags } = require('./run-rules.cjs');
const { frontier, tierOf } = require('./run-frontier.cjs');
const { waitWords } = require('./run-plan-edges.cjs');
const { archivePaths, archivedIds } = require('./state-archive.cjs');
const { PARKED_VALUES } = require('./state-ledger.cjs');
const { noteSize } = require('./run-disk.cjs');
const { leftOut } = require('./run-review-sparse.cjs');
const { bootstrap, branchesFor, intentOf, leftoverWorktrees, refuseOtherRecord, worktreeFor } = require('./run-worktrees.cjs');
const { recordOwnership } = require('./run-processes.cjs');
const { carryFirst } = require('./run-carry.cjs');
const { sweepRecords } = require('./run-dispatch-cleanup.cjs');
const { teardownCall } = require('./run-call.cjs');
const { activity, askedBy, idleSinceEnd, ownership, processesIn } = require('./run-owner.cjs');
const { resolveBudget } = require('./run-budget.cjs');
const { baseSides, baseStart, ledgerOnBases, onBase, otherBase, refuseUnpushed, resolveBase } = require('./run-base.cjs');
const { baseRefs, newestBase } = require('./run-intent-fold.cjs');
const { dispatchOracle, isOracleDispatch } = require('./run-oracle-route.cjs');
const { shippedOwed } = require('./run-after-ship.cjs');
const { builderHandle } = require('./run-describe.cjs');
const { builderOf, ownsOf, refuseNoBuilder, refuseOverlap, scope } = require('./run-dispatch-overlap.cjs');
const { meetLines } = require('./run-busy.cjs');
const { leavesOut, refuseRound, refuseWaiting, whyOf } = require('./run-dispatch-round.cjs');
const { acceptDoor, refuseLost, refuseUndispatched } = require('./run-dispatch-doors.cjs');
const { refuseBroughtOutside } = require('./run-dispatch-join.cjs');
const { measuredLines, refuseUnmeasured } = require('./run-dispatch-receipts.cjs');
const { correctionOf, staysOf } = require('./run-correction.cjs');
const { entryLines, owedOf } = require('./run-owed-runs.cjs');
const { removedOf } = require('./run-removed-names.cjs');
const facts = require('./run-facts.cjs');
const { toBuilder } = require('./run-owed-say.cjs');
const { stoppedBy } = require('./run-red-range.cjs');
const { appendLines } = require('./run-dispatch-log.cjs');
const { toMake } = require('./run-config-record.cjs');
const { heldItems } = require('./state-holds.cjs');
const { allWaiting, holdsText, rounds, toReach, waitingLine } = require('./run-intent-waits.cjs');

/** An in_progress intent counts as abandoned after this long with no process, edit or commit in its worktree. */
const DEFAULT_IDLE_MINUTES = 60;

const { RunError } = lib;
// The completion vocabulary the ledger itself uses, rather than a second copy of it here.
const { isComplete } = writer;

/** The `TC-12` case-id convention a project's case list uses. */
const CASE_ID = /\bTC-\d+\b/g;

function grades(intent) {
  const open = intent.items.filter((item) => !isComplete(item.status) && !writer.isDeferred(item.status));
  const counted = ['low', 'medium', 'high']
    .map((grade) => [grade, open.filter((item) => item.complexity === grade).length])
    .filter(([, count]) => count > 0)
    .map(([grade, count]) => `${count} ${grade}`);
  // A deferred item is counted apart: it waits for a later plan, and nothing in this one builds it.
  const deferred = intent.items.filter((item) => writer.isDeferred(item.status)).length;
  return `${open.length} items${counted.length > 0 ? `: ${counted.join(', ')}` : ''}${deferred > 0 ? `; ${deferred} deferred` : ''}`;
}

/** Tester cases the intent names, from its ledger field or from its own prose. */
function testerCases(root, intent) {
  if (intent.tester_cases.length > 0) return intent.tester_cases;
  const brief = path.join(root, lib.SPECS_DIR, 'intents', intent.id, 'brief.md');
  const prose = intent.comment + (fs.existsSync(brief) ? fs.readFileSync(brief, 'utf8') : '');
  return [...new Set(prose.match(CASE_ID) || [])];
}

/** What `check` says about one intent, in one line. */
function checkLine(file, intentId) {
  try {
    const result = writer.check({ file, intent: intentId });
    if (result.drift.length === 0) return `ledger consistent across ${result.intents} intent(s)`;
    return `DRIFT ${result.drift[0].detail}`;
  } catch (error) {
    return `check failed: ${error.message}`;
  }
}

// ---------------------------------------------------------------------------
// select
// ---------------------------------------------------------------------------

function select(options) {
  const root = lib.primaryRoot(options.cwd);
  const config = lib.readConfig(root, options.config);
  // An intent of another base than the primary stands on is read from that base's ledger, which holds its claim (run-base.cjs).
  const fetched = new Set();
  const ledger = ledgerOnBases(root, config, fetched);
  const sideOf = baseSides(root, config, fetched);
  const idleWindow = Number((config.recovery || {}).idle_minutes) || DEFAULT_IDLE_MINUTES;
  const claimable = [];
  const blocked = [];
  const parked = [];
  const recovery = [];
  const running = [];
  const busy = [];
  let waiting = [];
  const own = askedBy();

  for (const intent of ledger.intents) {
    if (intent.status === 'pending') {
      // An id neither the ledger nor the archive knows is a name nobody planned, so it blocks too.
      const side = sideOf(intent);
      const { whole, on: unmet, never, waits: holds } = heldItems(side.specs, side.ledger, intent);
      const entry = { id: intent.id, title: intent.title, items: grades(intent), base: side.other, rules: intent.rules };
      if (whole) blocked.push({ ...entry, unmet, never });
      else claimable.push({ ...entry, cases: testerCases(root, intent), holds });
      continue;
    }
    // A parked intent exists and cannot be built yet. It used to fall through this loop and
    // appear nowhere, so a blocked intent was as invisible as one nobody had captured. It
    // belongs in the listing and never in `claimable`. It is a bucket of its own because a
    // `blocked` entry above carries prerequisite ids that clear themselves, and this carries
    // free text and clears only when a person runs unblock-intent.
    if (PARKED_VALUES.has(intent.status)) {
      parked.push({
        id: intent.id,
        title: intent.title,
        status: intent.status,
        reason: intent.blocked_reason || '',
      });
      continue;
    }
    if (intent.status !== 'in_progress') continue;

    const branch = branchesFor(root, intent.id);
    const tree = worktreeFor(root, intent.id);
    let reason = null;
    if (branch.length === 0 && !tree) reason = 'branch and worktree are both gone';
    else if (!tree) reason = 'no worktree for the branch';
    else if (branch.length === 0) reason = 'no branch for the worktree';
    else {
      // A live session or a live detached gate owns the tree, however idle the worktree looks:
      // a gate works from the cache dir and its integration suite commits nothing for forty
      // minutes, which is exactly what an abandoned tree looks like from here (2026-09-10).
      const owner = ownership(tree.path);
      if (owner) {
        running.push({ id: intent.id, tree: tree.path, ...owner });
        continue;
      }
      // Only items that wait on another intent are left, so no session has a step to take here until that one ships.
      const side = sideOf(intent);
      const held = allWaiting(tree.path, side, intent.id);
      if (held && !held.reason) {
        waiting.push({ id: intent.id, tree: tree.path, on: held.on, holds: held.holds, base: side.other });
        continue;
      }
      const shown = activity(processesIn(tree.path, own), idleSinceEnd(tree.path), idleWindow);
      reason = shown.reason;
      // Busy and nobody on record: a run moved here from another machine, or one no record names.
      // It used to fall through this loop, so a session told to resume it found it nowhere.
      if (shown.busy) {
        busy.push({ id: intent.id, tree: tree.path, reason });
        continue;
      }
      if (held) reason = held.reason;
    }
    recovery.push({ id: intent.id, reason, tree: tree ? tree.path : null, check: checkLine(ledger.file, intent.id) });
  }
  const round = rounds(waiting, ledger);
  for (const { id, tree } of waiting.filter((entry) => round.has(entry.id))) recovery.push({ id, reason: round.get(id), tree, check: checkLine(ledger.file, id) });
  waiting = waiting.filter((entry) => !round.has(entry.id));

  // A repository with no commit yet has no base to resolve and no worktree to have left behind.
  const baseOf = (id) => resolveBase(config, id, root);
  const leftovers = lib.git(root, ['rev-parse', '--verify', '--quiet', 'HEAD'], { tolerate: true }) === null
    ? [] : leftoverWorktrees(root, ledger, (id) => baseRefs(root, baseOf(id)));
  // A shipped intent whose after_ship proof has no evidence yet, so the session on the base branch finds it.
  const owed = shippedOwed(root, ledger, archivedIds(archivePaths(ledger.file).archiveFile));

  // What a session acts on comes first, so the line cap cuts what it only reads.
  const out = [];
  for (const entry of running) {
    out.push(
      entry.kind === 'session'
        ? `running ${entry.id}  owned by live session pid ${entry.pid}, last step ${entry.step} ${entry.minutes} min ago`
        : `running ${entry.id}  ${entry.lane ? `${entry.lane} lane` : 'gate'} pid ${entry.pid} still running since ${entry.started}`
    );
  }
  for (const entry of busy) out.push(`busy ${entry.id}  ${entry.reason}`);
  for (const entry of recovery) out.push(`recover ${entry.id}  ${entry.reason}  ${entry.check}`);
  for (const entry of leftovers) {
    out.push(`leftover ${entry.id}  ${entry.path}  merged into ${baseOf(entry.id)}; run ${teardownCall(entry.path)}`);
  }
  for (const entry of owed) out.push(`owed ${entry.id}  after ship: ${entry.where} -> ${entry.evidence}`);
  out.push(claimable.length > 0 ? 'claimable' : 'no claimable intent');
  for (const entry of claimable) {
    out.push(`  ${entry.id}  ${entry.title}  ${entry.items}${entry.cases.length > 0 ? `  cases ${entry.cases.join(' ')}` : ''}${holdsText(entry.holds, entry.base)}  rules: ${entry.rules}`);
  }
  for (const entry of waiting) out.push(waitingLine(entry));
  for (const entry of blocked) {
    const { specs, ledger: there } = sideOf(lib.findIntent(ledger, entry.id));
    out.push(`blocked ${entry.id}  ${waitWords(specs, there, entry.id, entry.unmet, entry.never, toReach(entry.base))}`);
  }
  for (const entry of parked) {
    out.push(`parked ${entry.id}  ${entry.status}: ${entry.reason || 'no reason recorded'}`);
  }
  return { exit: 0, payload: { claimable, blocked, waiting, parked, running, busy, recovery, leftovers, owed }, out };
}

// ---------------------------------------------------------------------------
// claim / unclaim
// ---------------------------------------------------------------------------

/**
 * Commit the ledger and the intent's own folder, and nothing else. The primary checkout's
 * index is shared with every other session, so a plain `git commit` would carry whatever
 * someone else had staged under a claim message. `--only` builds the commit from these
 * paths alone and leaves every other staged and unstaged change exactly as it was.
 */
function stageAndCommit(root, intentId, message) {
  const paths = [path.join(lib.SPECS_DIR, 'state.yaml'), path.join(lib.SPECS_DIR, 'intents', intentId)]
    .filter((rel) => fs.existsSync(path.join(root, rel)));
  lib.git(root, ['add', '--', ...paths]);
  // Exact files, so a deletion or an untracked file inside the folder is named the way
  // `--only` needs it.
  const files = lib.gitLines(root, ['diff', '--cached', '--name-only', '--no-renames', 'HEAD', '--', ...paths]);
  if (files.length > 0) lib.git(root, ['commit', '--only', '-q', '-m', message, '--', ...files]);
  return lib.git(root, ['rev-parse', '--short', 'HEAD']);
}

/**
 * The standing instruction a worker loads is paid on every round of every builder, and the
 * text only stops growing where a run refuses to start under it. One machine-level script
 * holds the ceilings; run-budget.cjs finds it, and a lookup that finds none says so.
 */
function refuseOverBudget(root, config) {
  const found = resolveBudget(config, root);
  if (found.missing) throw new RunError(`the flow text budget cannot run: ${found.missing}.`, 'FLOW_BUDGET_MISSING');
  if (found.skip) {
    process.stderr.write(`${found.skip}\n`);
    return;
  }
  const result = spawnSync('python3', [found.script, '--repo', root, '--quiet'], { encoding: 'utf8' });
  if (result.error || result.status === null) {
    const cause = result.error ? result.error.message : `killed by ${result.signal}`;
    throw new RunError(`the budget script ${found.script} could not run: ${cause}`, 'FLOW_BUDGET_FAILED');
  }
  if (result.status === 0) return;
  throw new RunError(
    `the flow text a worker loads is over its budget; a run cannot start under it.\n${result.stdout || ''}${result.stderr || ''}`.trim(),
    'FLOW_TEXT_OVER_BUDGET',
  );
}

function claim(intentId, options) {
  const root = lib.primaryRoot(options.cwd);
  const config = lib.readConfig(root, options.config);
  refuseOverBudget(root, config);
  const intent = lib.findIntent(lib.readLedger(root), intentId);
  const base = resolveBase(config, intent, root);
  const run = options.run || `inferno-intent/${intentId}-${lib.stamp()}`;
  // The primary checkout usually carries other sessions' edits; the claim stages only the ledger.
  return onLedger(root, base, intentId, (at) => {
    const other = otherBase(config, intent, root);
    const result = writer.claimIntent({ file: lib.statePath(at), intent: intentId, run, base: other });
    if (!result.changed) {
      const sha = lib.git(at, ['rev-parse', '--short', 'HEAD']);
      return {
        exit: 0,
        payload: { claimed: false, intent: intentId, run: result.run, sha, note: result.note },
        out: [`${intentId} ${result.note} (${result.run})`],
      };
    }
    const sha = stageAndCommit(at, intentId, `specsmd(${intentId}): claim intent for run`);
    return {
      exit: 0,
      payload: { claimed: true, intent: intentId, run, base, sha, held: result.held },
      out: [`claimed ${intentId} on ${base} as ${run}`, `commit ${sha}`,
        ...result.held.map(({ item, on }) => `held ${item} on ${on.map((id) => `intent ${id}`).join(', ')}${toReach(other)}`)],
    };
  });
}

/** Write the ledger entry of an intent on its base: in the primary checkout when it stands there, else on `origin/<base>` (run-base.cjs). */
function onLedger(root, base, intentId, write) {
  const start = baseStart(root, base);
  if (start) refuseUnpushed(root, base);
  return onBase(root, base, start, (at) => {
    if (start && !lib.readLedger(at).intents.some((entry) => entry.id === intentId)) {
      throw new RunError(`the ledger on origin/${base} holds no intent ${intentId}: land its plan on ${base} first.`, 'INTENT_NOT_FOUND');
    }
    return write(at);
  });
}

function unclaim(intentId, options) {
  const root = lib.primaryRoot(options.cwd);
  const config = lib.readConfig(root, options.config);
  const base = resolveBase(config, lib.findIntent(lib.readLedger(root), intentId), root);

  for (const branch of branchesFor(root, intentId)) {
    const ahead = Number(lib.git(root, ['rev-list', '--count', branch, '--not', ...baseRefs(root, base)]));
    if (ahead > 0) {
      throw new RunError(
        `refusing to unclaim ${intentId}: ${branch} carries ${ahead} commit(s) beyond the claim. Ship it or drop the branch first.`,
        'BRANCH_HAS_WORK'
      );
    }
  }

  return onLedger(root, base, intentId, (at) => {
    const result = writer.unclaimIntent({ file: lib.statePath(at), intent: intentId });
    if (!result.changed) {
      return { exit: 0, payload: { unclaimed: false, intent: intentId, note: result.note }, out: [`${intentId} ${result.note}`] };
    }
    const sha = stageAndCommit(at, intentId, `specsmd(${intentId}): release intent claim`);
    return { exit: 0, payload: { unclaimed: true, intent: intentId, sha }, out: [`unclaimed ${intentId}`, `commit ${sha}`] };
  });
}

// ---------------------------------------------------------------------------
// worktree
// ---------------------------------------------------------------------------

function worktree(intentId, options) {
  const root = lib.primaryRoot(options.cwd);
  const config = lib.readConfig(root, options.config);
  const ledger = ledgerOnBases(root, config);
  const intent = lib.findIntent(ledger, intentId);
  const base = resolveBase(config, intent, root);

  // An existing worktree is a resume: it still runs the bootstrap phases a failed or
  // interrupted setup left owed, and skips the ones that completed.
  const open = worktreeFor(root, intentId);
  // A claimed branch is adopted only when it names this intent's run; otherwise the tree gets
  // a stamped branch of its own, which the ownership record can recognise.
  const claimed = intentOf(intent.claimed_by) === intentId ? intent.claimed_by : null;
  const branch = open ? open.branch : claimed || `inferno-intent/${intentId}-${lib.stamp()}`;
  const target = open ? open.path : options.path || path.join(path.dirname(root), `${path.basename(root)}-inferno-${intentId}`);
  const came = [];
  if (!open) {
    if (fs.existsSync(target)) throw new RunError(`refusing to open ${target}: the path already exists`, 'PATH_TAKEN');
    const exists = lib.git(root, ['rev-parse', '--verify', '--quiet', branch], { tolerate: true });
    // Off the primary's branch the run is cut from its base as the last fetch brought it, and takes no upstream from it.
    const from = base === lib.currentBranch(root) ? [] : [newestBase(root, base)];
    lib.git(root, ['worktree', 'add', ...(exists ? [target, branch] : ['--no-track', target, '-b', branch, ...from])]);
    if (exists) came.push(...carryFirst(target, intentId));
  }
  recordOwnership(target, { intent: intentId, run_id: intent.claimed_by || branch });

  const out = [`${open ? 'resume' : 'worktree'} ${target}`, `branch ${branch}`, ...came, ...sweepRecords(root, ledger)];
  const commands = (config.worktree && config.worktree.bootstrap) || [];
  const result = bootstrap(target, intentId, commands, { root, runShell: options.runShell });
  for (const run of result.results) out.push(`bootstrap ${run.code === 0 ? 'PASS' : 'FAIL'} ${run.seconds}s ${run.command}`);
  const payload = { created: !open, path: target, branch, bootstrap: result.ok ? 'complete' : 'failed' };
  if (result.log) {
    out.push(...lib.tail(result.log, 5));
    return { exit: 2, payload: { ...payload, log: result.log }, out };
  }
  if (result.dirty) {
    out.push(`dirty after bootstrap: ${result.dirty.slice(0, 5).join(', ')}`);
    return { exit: 2, payload: { ...payload, dirty: result.dirty }, out };
  }
  // What one copy of it for a reviewer will take, counted before anything is built here (run-review-room.cjs).
  if (!open) noteSize(target, target, leftOut(config, []));
  // Read here, once the bootstrap ran, since that may make the file.
  if (!options.config) out.push(...toMake(target));
  return { exit: 0, payload, out };
}

// ---------------------------------------------------------------------------
// dispatch-log
// ---------------------------------------------------------------------------

/**
 * The dispatch audit log the orchestrator keeps per run, plus the signed baseline of the tree
 * the builder starts from (run-dispatch.cjs). Both live in the cache rather than in the repo:
 * they are a record of one run's dispatches, never work anyone builds from.
 */
function dispatchLog(intentId, options) {
  const { tier, agent } = builderOf(options);
  // An oracle ask is routed and logged, and takes no baseline: an oracle edits nothing.
  if (isOracleDispatch(options)) return dispatchOracle(intentId, options);
  const requested = options.items ? String(options.items).split(',').map((id) => id.trim()).filter(Boolean) : [options.item].filter(Boolean);
  if (requested.length === 0 || !tier || !agent) {
    throw new RunError('dispatch-log requires --item (or --items a,b for a chain one builder builds), --tier and --agent, or --no-builder', 'BAD_ARGS', 1);
  }
  const root = lib.primaryRoot(options.cwd);
  const tree = options.tree || lib.repoRoot(options.cwd);
  refuseOtherRecord(tree, intentId, `dispatch-log ${intentId} for ${requested.join(', ')}`);
  // A correction of one item of a chain is logged for the whole chain its current record covers.
  const { items, takenIn, left, editable } = scope(tree, intentId, requested, leavesOut(tree, intentId, options));
  // Read before anything is written: a refused dispatch leaves no record, no log line and no baseline.
  const owns = ownsOf(options);
  const plan = dispatch.planned(tree, intentId, items, editable, owns);
  refuseLost(tree, intentId, items, plan);
  if (options.no_builder) refuseNoBuilder(tree, items, plan);
  refuseWaiting(tree, intentId, requested, options);
  const stopped = options.no_builder ? null : stoppedBy(tree, lib.findIntent(lib.readLedger(tree), intentId), items, lib.readConfig(tree, options.config));
  refuseRound(root, tree, intentId, items, options, stopped);
  const base = foldBase(tree, options);
  refuseUnmeasured(tree, intentId, items, options, base);
  refuseOverlap(tree, intentId, items, plan);
  refuseUndispatched(tree, items, plan, base);
  if (!options.accept_outside) refuseBroughtOutside(tree, intentId, items, plan, editable, base);
  // The project's rule files that apply to these paths, read before the record so a bad block refuses the dispatch.
  const correction = correctionOf(tree, intentId, items, { plan, editable, options });
  const standards = standardsFor(tree, correction.paths, { config: options.config }).map((file) => `standards ${file}`);
  const record = dispatch.recordDispatch(tree, {
    intent: intentId,
    items,
    dispatch_id: options.dispatch_id || crypto.randomUUID(),
    editable,
    owns,
    tier,
    keeps: { ...correction.keeps, ...(stopped ? stopped.keeps : {}) },
  });
  const letGo = stopped ? stopped.letGo() : [];
  const batch = options.batch || (items.length > 1 ? items.join(',') : '');
  // The seventh field, the dispatch id, tells this runner's line from the six of the runner before signed records.
  const why = whyOf(options);
  const { log, lines } = appendLines(root, intentId, items.map((id) => [new Date().toISOString(), intentId, id, tier, agent, batch, record.dispatchId,
    ...(why ? [`why=${why}`] : [])]));
  const taken = takenIn.map((entry) => `took in ${entry.item}: its current dispatch ${entry.dispatch_id} covers it, so this dispatch ` +
    (owns ? 'answers for it too' : 'owns its files too'));
  if (left.length > 0) {
    const [them, each] = left.length > 1 ? ['them', 'each'] : ['it', 'it'];
    taken.push(`left out ${left.join(' and ')}: this builder makes nothing of ${them}, and ${each} goes out by a dispatch of its own once the frontier has it ready`);
  }
  if (owns) taken.push(`owns ${owns.join(', ')} alone, and a grant adds a file`);
  // A dispatch no builder takes spawns nobody, so it names no one.
  const describe = options.no_builder ? null : builderHandle(items, record.dispatchId, agent);
  const paste = [...(options.no_builder ? [] : builderLines(lib.findIntent(lib.readLedger(tree), intentId))), ...measuredLines(tree, intentId, items, options)];
  return {
    exit: 0,
    whole: true,
    payload: { log, line: lines[0], dispatch_id: record.dispatchId, tree, taken_in: takenIn, left_out: left, describe, paste },
    out: [`logged ${items.join(', ')} -> ${log}`, ...taken, ...letGo, `dispatch ${record.dispatchId}`, ...(describe ? [`describe ${describe}`] : []), ...paste, ...standards, ...correction.lines(record), ...(options.no_builder ? [] : forBuilder(tree, lib.findIntent(lib.readLedger(tree), intentId), items, record)), ...meetLines(tree, record.assignment.ownership.editable)],
  };
}

/** What the builder of `items` gets besides: the tables its criteria need, and the lines that wait on a run. */
const forBuilder = (tree, intent, items, record) => [...facts.toBuilder(tree, intent, items, record), ...toBuilder(tree, intent, items, record.dispatchId)];

/** The branch whose fold is the base's, read as verify-item reads it. */
const foldBase = (tree, options) => options.base || resolveBase(lib.readConfig(tree, options.config), null, tree);

/** Freeze a builder's result against its dispatch: each reported path has to have changed and to be its own, and each own one that changed reported. */
function acceptDispatch(dispatchId, options) {
  const tree = options.tree || lib.repoRoot(options.cwd);
  let changed = options.changed_paths;
  if (typeof changed === 'string') {
    try {
      changed = JSON.parse(changed);
    } catch (error) {
      throw new RunError('--changed-paths must be a JSON array of exact paths', 'BAD_ARGS', 1);
    }
  }
  if (!Array.isArray(changed)) throw new RunError('accept-dispatch requires --changed-paths as a JSON array', 'BAD_ARGS', 1);
  const held = dispatch.readJson(dispatch.recordFile(tree, dispatchId));
  if (held) {
    refuseOtherRecord(tree, held.assignment.intent, `accept-dispatch ${dispatchId}`);
    const flags = [['stays', '--stays'], ['owed_runs', '--owed-runs'], ['removed', '--removed']].filter(([name]) => options[name] !== undefined).map(([, flag]) => flag);
    if (flags.length > 0) refuseFlags(lib.findIntent(lib.readLedger(tree), held.assignment.intent), `accept-dispatch ${dispatchId}`, flags);
  }
  const door = acceptDoor(tree, foldBase(tree, options));
  const owed = owedOf(tree, held, options.owed_runs);
  const record = dispatch.acceptDispatch(tree, { dispatch_id: dispatchId, changed_paths: changed, door, stays: staysOf(tree, held, options.stays), owed, removed: removedOf(options.removed) });
  return {
    exit: 0,
    payload: { dispatch_id: record.dispatchId, phase: record.phase, tree },
    out: [`accepted dispatch ${record.dispatchId}`, ...entryLines(record, owed)],
  };
}

module.exports = { acceptDispatch, claim, dispatchLog, frontier, resolveBase, select, tierOf, unclaim, worktree };
