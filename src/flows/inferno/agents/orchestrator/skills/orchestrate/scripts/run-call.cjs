'use strict';

/**
 * Every call a script prints for its caller to run next, and the only place a script file name
 * appears in one. Each kind of call has one named builder that owns its own flags, so a site
 * names the call it means and cannot drop or change a flag. A call carries the caller's tree,
 * intent and host config, so run as printed it reads the config the caller's call read and
 * dispatches that host's agents. Every value of a flag is one word for the shell, so a tree or a runner
 * whose path holds a space runs as printed too.
 *
 * The carried flags are the process's own. The runner and the writer record the flags they
 * were called with through `caller` once, when they parse them, and every call reads the host
 * config from that record, so no site can drop or replace it. A builder takes from its site
 * only what decides its line: the tree a runner call names, an item id, a lane, the plan of a
 * plan-time scan, the intent of a writer call, and the intent of a runner call where the site's
 * differs from the caller's.
 *
 * A leaf that loads no other script, so the ledger writer prints its calls through it too:
 * run-lib loads the writer, and the writer can load nothing that loads run-lib. The guard in
 * src/__tests__/unit/inferno/printed-calls.test.ts refuses a script name or a call anywhere else.
 */

const path = require('path');

/** The runner and the ledger writer by file name, and the runner by its own path. */
const RUNNER = 'run.cjs';
const RUNNER_PATH = path.join(__dirname, RUNNER);
const WRITER_SCRIPT = 'state-transition.cjs';

/** The flags this process was called with, recorded once by `caller`. */
const called = { config: null, intent: null, tree: null, base: null };

/** Record the flags the runner or the writer was called with, right after it parses them. */
function caller(options) {
  called.config = options.config || null;
  called.intent = options.intent || null;
  called.tree = options.tree || null;
  called.base = options.base || null;
}

/** One word for a POSIX shell, whatever quotes or dollar signs a test name carries. */
const shellWord = (text) => `'${text.replace(/'/g, "'\\''")}'`;

/** One path for a POSIX shell: as it is when no character of it needs a quote. */
const shellPath = (file) => (/^[\w@%+=:,./-]+$/.test(file) ? file : shellWord(file));

/** A flag of a printed call with its value as one word for the shell, a place to fill in (`<tree>`) as it stands. Without a value, no flag. */
const flag = (name, value) => (value ? ` --${name} ${/^<[^<>]*>$/.test(value) ? value : shellPath(String(value))}` : '');

/** How a line calls the runner by its own path, from anywhere. */
const NODE_RUNNER = `node ${shellPath(RUNNER_PATH)}`;

/**
 * The steps that fold or read the `--base` a call names, so the next call of one names it too; an item's review reads its
 * own base, and a job started again names the one it read among its `flags`.
 */
const FOLDS = new Set(['gate', 'integrate', 'review', 'scan']);
const baseFlag = (step, flags) => (FOLDS.has(step) && !flags.includes('--base') && !(step === 'review' && ['--item', '--items'].some((name) => flags.includes(name))) ? flag('base', called.base) : '');

/**
 * A runner call: the step, its own flags, the tree it names, then the intent and the host
 * config. A site names an intent only where it differs from the caller's, as the frontier's
 * positional one does; else the call carries the caller's.
 */
function runCall(step, tree, intent, flags = []) {
  return `${RUNNER} ${[step, ...flags].join(' ')}${flag('tree', tree)}${flag('intent', intent || called.intent)}${baseFlag(step, flags)}${flag('config', called.config)}`;
}

/** The same call by the runner's own path, for a line the caller runs from anywhere. */
function nodeCall(step, tree, intent, flags = []) {
  return `${NODE_RUNNER}${runCall(step, tree, intent, flags).slice(RUNNER.length)}`;
}

/**
 * A ledger writer call: the command, its own flags, the intent of the writer call that prints
 * it, then the caller's tree and host config. A writer function also runs in the runner's
 * process, where the record holds the runner's flags, so its intent comes from the site alone.
 */
function writerCall(command, intent, flags = []) {
  return `${WRITER_SCRIPT} ${[command, ...flags].join(' ')}${flag('intent', intent)}${flag('tree', called.tree)}${flag('config', called.config)}`;
}

/** Start the gate as its own process. */
const gateStartCall = (tree) => runCall('gate', tree, null, ['--detach']);

/** Start the gate after the tree's running lanes are proven stopped. */
const gateSupersedeCall = (tree) => runCall('gate', tree, null, ['--detach', '--supersede']);

/** Start the gate again on the code a finalize command was red on, with the red's cause and its signer. */
const gateCauseCall = (tree) => runCall('gate', tree, null, ['--detach', '--cause', '"<why>"', '--by', '<who>']);

/** Walk the lane `lane` again as a job of its own, which the gate's wait waits on. */
const gateLaneCall = (tree, lane) => runCall('gate', tree, null, ['--detach', '--lane', lane]);

/** Start the gate's checks early, beside the scan and the intent review. */
const gateEarlyCall = (tree) => runCall('gate', tree, null, ['--detach', '--early']);

/** Start the early checks again on the code one of them was red on, with the red's cause and its signer. */
const gateEarlyCauseCall = (tree) => runCall('gate', tree, null, ['--detach', '--early', '--cause', '"<why>"', '--by', '<who>']);

/** Wait on the started gate and its lanes, by the runner's own path. */
const gateWaitCall = (tree) => nodeCall('gate', tree, null, ['--wait']);

/** Run every line of item `id` that waits on a run, as its own process, and wait on it. */
const owedRunsCall = (tree, id) => `${runCall('review', tree, null, ['--item', id, '--run-owed', '--detach'])}, then ${recordWaitCall(tree, id)}`;

/** The cold review of one item, of `intent` when it is not the caller's. */
const itemReviewCall = (tree, id, intent = null) => runCall('review', tree, intent, ['--item', id]);

/** One reader per lens for the deltas the items `ids` each owe, of `intent` when it is not the caller's. */
const itemsReviewCall = (tree, ids, intent = null) => runCall('review', tree, intent, ['--items', ids.join(',')]);

/** Remove the reviewers' copies of the repository whose review is recorded (run-review-room.cjs). */
const clearCopiesCall = (tree) => runCall('review', tree, null, ['--clear-copies']);

/** The flag the file of each lens beside the contract's is recorded under, with what stands for the id of its reader. */
const SIGNS = { quality: ['--quality-reviewer', '<quality-agent-id>'], breaker: ['--breaker', '<breaker-agent-id>'] };

/** The reader flags of a record of `lenses`: a list of them, or true for the contract and the quality lens. */
const signedBy = (lenses) => ['--reviewer', '<agent-id>', ...(lenses === true ? ['quality'] : lenses || []).flatMap((lens) => SIGNS[lens] || [])];

/**
 * Record the item review its reviewer wrote, under that reviewer's agent id, which only the
 * host knows; of `intent` when it is not the caller's. `lenses` names the lenses that wrote a
 * file (`signedBy`), each recorded under its own reader's id.
 */
const itemRecordCall = (tree, id, intent = null, lenses = false) => runCall('review', tree, intent, ['--item', id, ...signedBy(lenses)]);

/**
 * Start the record of item `id`, or of the intent review without one, as its own process, of the
 * files of `lenses` (`signedBy`).
 */
const recordStartCall = (tree, id = null, lenses = false) => runCall('review', tree, null, [...(id ? ['--item', id] : []), ...signedBy(lenses), '--detach']);

/** Wait on the record started for item `id`, or for the intent review without one, by the runner's own path. */
const recordWaitCall = (tree, id = null) => nodeCall('review', tree, null, [...(id ? ['--item', id] : []), '--wait']);

/**
 * `text`, whose record calls name one reader per lens, for the `contract` and the `quality` readers that wrote each lens together
 * (run-review-parts.cjs): a place to fill in for each, in the order of their parts.
 */
const forReaders = (text, { contract = 1, quality = 1 }) => [['<agent-id>', contract], ['<quality-agent-id>', quality]].reduce((said, [place, count]) =>
  (count < 2 ? said : said.split(place).join(Array.from({ length: count }, (_, index) => place.replace('>', `-${index + 1}>`)).join(','))), text);

/** The green lines of the open review dispatch of item `id`, or of the intent review without one, by the runner's own path: a reviewer calls it from its copy. */
const greenCall = (tree, id = null) => nodeCall('review', tree, null, [...(id ? ['--item', id] : []), '--green']);

/** The same, bare where the shell reads it as one plain word. */
const plainWord = (text) => (/^[\w./~^@:,=+-]+$/.test(text) ? text : shellWord(text));

const verifyNames = (ids) => (ids.length > 1 ? ['--items', ids.join(',')] : ids);
const landNames = (ids) => (ids.length > 1 ? ['--items', ids.join(',')] : ids.flatMap((id) => ['--item', id]));
const ownFlags = (own) => own.flatMap(([name, value]) => (value === undefined ? [name] : [name, plainWord(value)]));

/** Start the check and the proof of one item, or of the batch `ids` names, as its own process, with the flags in `own`, each a name and its value, or a name alone. */
const verifyItemStartCall = (tree, ids, own = []) => runCall('verify-item', tree, null, [...verifyNames(ids), ...ownFlags(own), '--detach']);

/** Wait on that check, by the runner's own path. */
const verifyItemWaitCall = (tree, ids) => nodeCall('verify-item', tree, null, [...verifyNames(ids), '--wait']);

/**
 * Start the landing of the items `ids` names, or of none, as its own process, with the flags in
 * `own`, and `more` words as they stand; of `intent` when it is not the caller's.
 */
const integrateStartCall = (tree, ids, own = [], intent = null, more = []) =>
  runCall('integrate', tree, intent, [...landNames(ids), ...ownFlags(own), ...more, '--detach']);

/** Wait on that landing, by the runner's own path. */
const integrateWaitCall = (tree, ids, intent = null) => nodeCall('integrate', tree, intent, [...landNames(ids), '--wait']);

/**
 * A step whose checks may outlast the cap a host puts on one tool call, as its caller runs it: the
 * start, then the wait, which prints itself again while the step runs (run-step-job.cjs).
 */
const inTwo = (startCall, waitCall) => `${startCall}, then ${waitCall}`;

/** The check and the proof of one item, or of the batch `ids` names, as verify-item checks it, with the flags in `own`. */
const verifyItemCall = (tree, ids, own = []) => inTwo(verifyItemStartCall(tree, ids, own), verifyItemWaitCall(tree, ids));

/**
 * The same with an answer for each test put back in `names`, each `<file>: <title>`, that the check holds and cannot prove, what was
 * compared left to its caller, and with the flags the call had in `own`.
 */
const verifyItemAnswerCall = (tree, ids, names, own = []) => inTwo(
  runCall('verify-item', tree, null, [...verifyNames(ids), ...names.flatMap((name) => ['--put-back', shellWord(name), '--because', '"<what was compared>"']), ...ownFlags(own), '--detach']),
  verifyItemWaitCall(tree, ids));

/**
 * The same with the flags the call had in `own`, for an answer whose read came to its limit: up to `most` million, or, where the limit was node's heap
 * and `most` is null, with more of that.
 */
const verifyItemReadsOnCall = (tree, ids, own, most) =>
  `${most === null ? 'NODE_OPTIONS="$NODE_OPTIONS --max-old-space-size=<MB>" ' : ''}${verifyItemCall(tree, ids, most === null ? own : [...own, ['--read-most', String(most)]])}`;

/** The same with every check but the real-app prove, the half an item's first review goes out on. */
const verifyItemCheapCall = (tree, ids) => inTwo(verifyItemStartCall(tree, ids, [['--no-prove']]), verifyItemWaitCall(tree, ids));


/** Land one item: fold, the cheap checks, then its completion; of `intent` when it is not the caller's. */
const integrateCall = (tree, id, intent = null) => inTwo(integrateStartCall(tree, [id], [], intent), integrateWaitCall(tree, [id], intent));

/** Run integrate again as it was called: the one item, the chain or no item, with the --since it named, and `more` flags after them. */
const integrateAgainCall = (tree, ids, since = null, more = []) => inTwo(
  integrateStartCall(tree, ids, since ? [['--since', since]] : [], null, more), integrateWaitCall(tree, ids));

/** What a line says to do about a base this tree has yet to take in. */
const foldWords = (tree) => `run ${integrateAgainCall(tree, [])} to fold the base in`;

/** Wait on for the subagents `words` names, each with the line its wait reads from, for the minutes the call gave. */
const agentWaitCall = (words, minutes) => `${NODE_RUNNER} wait-agent ${words.join(' ')}${flag('minutes', minutes)}`;

/** Run integrate again as it was called on the code a command of it was red on, with the red's cause and its signer. */
const integrateCauseCall = (tree, ids, since = null) => integrateAgainCall(tree, ids, since, ['--cause', '"<why>"', '--by', '<who>']);

/** The cold review of the whole intent. */
const intentReviewCall = (tree) => runCall('review', tree, null);

/** The same, with the base folded in first, or for the head as it stands on `fork`, the commit it shares with that base. */
const intentReviewFoldCall = (tree) => runCall('review', tree, null, ['--fold']);
const intentReviewAtCall = (tree, fork) => runCall('review', tree, null, ['--base', fork]);

/** Record the intent review its reviewer wrote, under that reviewer's agent id. */
const intentRecordCall = (tree) => runCall('review', tree, null, ['--reviewer', '<agent-id>']);

/**
 * The scan before the intent review, or its collect. Given the plan's intent it is the
 * plan-time cross-check.
 */
function scanCall(tree, plan = null, collect = false) {
  return runCall('scan', tree, null, [...(collect ? ['--collect'] : []), ...(plan ? ['--plan', plan] : [])]);
}

/** Count the scouts of a statement the triage calls an intent, whose file and criterion the caller names, or collect the ones `id` names. Both run before an intent exists. */
const scoutPlanCall = (tree) => `${RUNNER} scout-plan --statement <file> --triage "intent (<letter>)"${flag('tree', tree)}${flag('config', called.config)}`;
const scoutCollectCall = (tree, id) => `${RUNNER} scout-plan --collect ${id}${flag('tree', tree)}${flag('config', called.config)}`;

/** The slice check of one item just before its dispatch, or its collect; of `intent` when it is not the caller's. */
function itemScanCall(tree, id, collect = false, intent = null) {
  return runCall('scan', tree, intent, [...(collect ? ['--collect'] : []), '--item', id]);
}

/** The measurements of one item just before its dispatch; of `intent` when it is not the caller's. */
const probesCall = (tree, id, intent = null) => runCall('probes', tree, intent, [id]);

/**
 * The `--tier oracle` ask of a cross-check finding both fix rounds left open and the planner cannot
 * decide. The plan's intent is the positional one, so the call carries no other.
 */
function planOracleCall(tree, plan) {
  return `${RUNNER} dispatch-log ${plan} --tier oracle${flag('tree', tree)}${flag('config', called.config)}`;
}

/**
 * One dispatch-log for the items `ids` names, so one builder builds them as a chain, or, without
 * `builder`, the one no builder takes, which only joins them or takes a grant; of the intent the
 * site names, the positional one, so the call carries no other.
 */
function chainDispatchCall(tree, intent, ids, builder = true) {
  return `${RUNNER} dispatch-log ${intent} --items ${ids.join(',')} ${builder ? '--tier <tier> --agent <agent>' : '--no-builder'}${flag('tree', tree)}` +
    flag('config', called.config);
}

/**
 * The dispatch-log of item `id`, or of the chain a list of ids is, for the builder `agent` of `tier`, for a site that
 * knows them, narrowed to the files `owns` where it names any; of the intent the site names, as above.
 */
const itemDispatchCall = (tree, intent, id, tier, agent, owns = []) =>
  `${RUNNER} dispatch-log ${intent} ${landNames([].concat(id)).join(' ')} --tier ${tier} --agent ${agent}` +
  `${owns.length > 0 ? ` --owns ${shellPath(owns.join(','))}` : ''}${flag('tree', tree)}${flag('config', called.config)}`;

/** The oracle's ask for the cause of an item that missed its review too often, and the record of the file it writes; of the intent the site names, as above. */
const causeAskCall = (tree, intent, id) => `${RUNNER} dispatch-log ${intent} --tier oracle --item ${id} --cause${flag('tree', tree)}${flag('config', called.config)}`;
const recordCauseCall = (tree, id, intent = null) => runCall('cause', tree, intent, ['--item', id]);

/** The real-app check over a review's range, read from the item's own paths when one is named. */
const realAppCall = (tree, range, id = null) => runCall('real-app', tree, null, ['--range', range, ...(id ? ['--item', id] : [])]);

/** Remove a worktree and branch the base already holds. */
const teardownCall = (tree) => runCall('teardown', tree, null);

/** Accept a lane's instrument red against a harness fix, by the runner's own path. */
const laneAcceptCall = (lane, tree) => nodeCall(lane, tree, null, ['--accept', '--harness-fix', '<sha>']);

/** Accept a lane's product red its verdicts proved intermittent, naming each red test, by the runner's own path. */
const laneIntermittentCall = (lane, tree, tests) => nodeCall(lane, tree, null,
  ['--accept-intermittent', ...tests.flatMap((test) => ['--test', shellWord(test)]), '--reason', '"<why>"', '--by', '<who>']);

/**
 * Accept dispatch `id` with the JSON list `changed`, or with the changed_files its builder returns, which only the host knows, and with `stays`, the
 * JSON of the files that keep lines of its sweep, `owed`, that of the lines that wait on a run, and `removed`, that of the tests it took out.
 */
const acceptDispatchCall = (tree, id, changed = '<changed_files as JSON>', stays = null, owed = null, removed = null) => runCall('accept-dispatch', tree, null,
  [id, '--changed-paths', shellWord(changed), ...(stays ? ['--stays', shellWord(stays)] : []), ...(owed ? ['--owed-runs', shellWord(owed)] : []), ...(removed ? ['--removed', shellWord(removed)] : [])]);

/** Add `file` to the ownership of the running dispatch `id`, for its item `item` alone where the site knows whose the path is (`grantCalls` in run-grant.cjs). */
const grantCall = (tree, id, file, item = null) => runCall('grant', tree, null, [id, '--path', shellPath(file), ...(item ? ['--item', item] : [])]);

/**
 * Carry the dispatch records of `intent` out of the tree that dispatched them, and into `tree`, another machine's, by the
 * digest the first call prints, and by its `file` where the site has it; of the intent the site names, the positional one,
 * so neither call carries another.
 */
const carryOutCall = (intent) => `${RUNNER} carry ${intent} --out <file>${flag('tree', '<its tree>')}${flag('config', called.config)}`;
const carryInCall = (intent, tree = '<tree>', digest = '<sha256>', file = '<file>') =>
  `${RUNNER} carry ${intent}${flag('in', file)}${flag('digest', digest)}${flag('tree', tree)}${flag('config', called.config)}`;

/**
 * A merge slot call for a holder by the runner's own path, for a driver that holds its own
 * ticket: `take`, `renew` or `release`, or the queue itself when `verb` is null.
 */
const slotCall = (tree, verb, holder) => nodeCall('slot', tree, null, verb ? [`--${verb}`, '--holder', holder] : []);

/** Close an intent whose items are all completed. */
const closeIntentCall = (intent) => writerCall('close-intent', intent);

/** Archive the completed intent whose tree the caller stands in, and sweep the others along. */
const archiveOwnCall = (intent) => writerCall('archive-intent', intent, ['--sweep']);

/** Check an intent, which takes its halt notes out of the tree `tree`, the one the site names and not the caller's. */
const haltNotesCall = (tree, intent) => `${WRITER_SCRIPT} check --intent ${intent}${flag('tree', tree)}${flag('config', called.config)}`;

/** Park a pending intent with the reason it waits on. */
const blockIntentCall = (intent) => writerCall('block-intent', intent, ['--reason', '"<why it cannot be built yet>"']);

/** Give back a claim nothing was built on. */
const unclaimIntentCall = (intent) => writerCall('unclaim-intent', intent);

/** Defer an item out of its intent, with a new edge to name for each dependent it leaves. */
const deferItemCall = (intent, item, dependents = []) => writerCall('defer-item', intent,
  ['--item', item, '--reason', '"<why it waits for a later plan>"', ...dependents.map((id) => `--rewire ${id}=<new-dep>`)]);

module.exports = {
  RUNNER, RUNNER_PATH, shellWord, caller, blockIntentCall, chainDispatchCall, closeIntentCall, deferItemCall, foldWords, gateStartCall, gateSupersedeCall, gateWaitCall, integrateAgainCall, integrateCall, intentRecordCall,
  intentReviewCall, itemRecordCall, itemReviewCall, itemScanCall, laneAcceptCall, laneIntermittentCall, planOracleCall, realAppCall, scanCall, slotCall, teardownCall, unclaimIntentCall,
  verifyItemCall,
  verifyItemCheapCall,
  verifyItemAnswerCall,
  verifyItemReadsOnCall,
  acceptDispatchCall,
  archiveOwnCall,
  gateCauseCall,
  gateEarlyCall,
  gateEarlyCauseCall,
  gateLaneCall,
  grantCall,
  haltNotesCall,
  integrateCauseCall,
  itemDispatchCall,
  recordStartCall,
  recordWaitCall,
  forReaders,
  verifyItemStartCall,
  verifyItemWaitCall,
  integrateStartCall,
  integrateWaitCall,
  agentWaitCall,
  shellPath,
  probesCall,
  greenCall,
  carryInCall,
  carryOutCall,
  itemsReviewCall,
  intentReviewAtCall,
  intentReviewFoldCall,
  scoutCollectCall,
  scoutPlanCall,
  causeAskCall,
  recordCauseCall,
  clearCopiesCall,
  owedRunsCall,
};
