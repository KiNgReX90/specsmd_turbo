#!/usr/bin/env node
'use strict';

/**
 * INFERNO orchestrator runner: one call per mechanical step of an intent run.
 *
 * Why this exists: every step below used to be prose in the orchestrator's procedure, so the
 * main thread re-read that procedure, re-derived the same git and ledger surgery, and paid
 * for it in context on every round. A step with a stable exit code and at most 30 lines of
 * output costs one tool round and cannot be misremembered.
 *
 * Two constraints, inherited from state-transition.cjs: ZERO dependencies, because these
 * scripts run inside consumer projects with no node_modules; and no ledger write of its own,
 * because state.yaml has one writer and this is not it.
 *
 * Exit codes: 0 ok, 1 usage, 2 failure (details printed), 3 a step is owed first,
 * 4 gate, a review's record, a verify-item or an integrate still running, or queued behind another
 * intent's ticket (a --wait: call it again), a subagent of wait-agent that has not handed back,
 * or a slot --take queued behind another holder (take again), 5 no verdict: the host's wrapper ran
 * nothing for a check of verify-item, integrate or the gate twice (verification.refused), or for a
 * verify-item's real-app run, or the job of one of them or of a lane died without a result, so the step runs again.
 */

const path = require('path');

const lib = require('./run-lib.cjs');
const intents = require('./run-intents.cjs');
const gate = require('./run-gate.cjs');
const { integrate } = require('./run-integrate.cjs');
const { checkDoubles } = require('./check-doubles.cjs');
const { keepOut, reviewCall } = require('./run-review-job.cjs');
const { stepCall } = require('./run-step-job.cjs');
const { scan } = require('./run-scan.cjs');
const { mutate } = require('./run-mutate.cjs');
const { probes } = require('./run-probes.cjs');
const { recordOwner } = require('./run-owner.cjs');
const { realApp } = require('./run-real-app.cjs');
const { cases } = require('./run-cases.cjs');
const { accept } = require('./run-lanes.cjs');
const { LANES } = require('./run-lane-config.cjs');
const { ship, teardown } = require('./run-ship.cjs');
const { TransitionError } = require('./state-transition.cjs');
const processes = require('./run-processes.cjs');
const { caller } = require('./run-call.cjs');
const { exitAfter } = require('./run-exit.cjs');
const { slotCommand } = require('./run-slot.cjs');
const runConfig = require('./run-config-record.cjs');
const { causeUsage } = require('./run-gate-rerun.cjs');
const { answerUsage } = require('./run-test-answer.cjs');
const journal = require('./run-journal.cjs');

const { RunError } = lib;

const USAGE = `INFERNO orchestrator runner

  node run.cjs select [--config <file>]                  running, busy and recovery candidates, then claimable intents
  node run.cjs intents [--tree <dir>]                    every intent of the ledger, one line each: its first and last line in state.yaml, id, status, title and what it waits on
  node run.cjs claim <intent-id> [--run <branch>] [--config <file>] take the intent on its base branch and commit it; on a base the primary checkout is not on, commit and push it on origin's
  node run.cjs unclaim <intent-id> [--config <file>]     give back a claim nothing was built on
  node run.cjs worktree <intent-id> [--path <dir>] [--config <file>] open the intent worktree and bootstrap it
  node run.cjs frontier <intent-id> [--tree <dir>] [--config <file>] validate the contracts, print the ready items, who builds each, and where each item a builder took stands
  node run.cjs plan-lint <intent-id> [--tree <dir>]     the plan's form, one finding per line: 0 clean or written before the lint, 2 findings
  node run.cjs scout-plan --statement <file> --triage "intent (<letter>)" [--tree <dir>] [--config <file>] before the plan of an intent: the parts of the code the statement reaches, their lines, and the scouts that read them: 3 spawn the printed lines, or triage first; 0 no scouts, for a direct build or in the run tree of a claimed intent
  node run.cjs scout-plan --collect <id> [--tree <dir>] [--config <file>] read their dossiers: 0 one line per dossier for the planner, and the split where one planner cannot take them all, 2 what a dossier lacks, 3 one is not written yet
  node run.cjs probes <item-id> [--tree <dir>] [--intent <id>] rerun the item's measurements: 0 they hold, 2 drift
  node run.cjs verify-item <item-id> [--tree <dir>]      the item's own check plus its ownership, each verification.item_checks entry its change reaches, and real_app.prove last, not beside a failed check or a path its dispatch claimed outside: 3 the base folds first
  node run.cjs verify-item --items <a,b> [--tree <dir>]  the same for a batch, each item against its dispatch
  node run.cjs verify-item <item-id> | --items <a,b> --no-prove [--tree <dir>] every check but real_app.prove: the proof an item's first review goes out on
  node run.cjs verify-item <item-id> | --items <a,b> --detach [--tree <dir>] start that check and its real-app prove as its own process: 2 while it already runs
  node run.cjs verify-item <item-id> | --items <a,b> --wait [--minutes <n>] [--tree <dir>] block on it: its exit code and output, 4 still running (default 9 min), 5 it died, start it again
  node run.cjs verify-item <item-id> | --items <a,b> --put-back '<file>: <title>' --because "<what was compared>" [--put-back ... --because ...] [--tree <dir>] the same with an answer for a test put back under the base's skip that it holds beside tests told as gone; refused where a lost step stands under that skip in its own words or in a value that shows, and a step there that only may be a lost one is told by its place
  node run.cjs review --item <id> --tree <dir> [--intent <id>] [--reviewer <agent-id>] [--quality-reviewer <agent-id>] [--breaker <agent-id>] the item's cold review: 3 dispatch its lenses, or a proof or a prove owed first, 0 clean, 2 fix or a red proof
  node run.cjs review --item <id> --run-owed [--detach] [--tree <dir>] run each line of its closed set that no run closes yet, red on its break and green on the code: 0 all hold, 2 one does not, 3 some stay owed, 4 still running (from --wait)
  node run.cjs review --items <a,b> --tree <dir> [--intent <id>] one reader per lens, in one copy, over the deltas these items each owe, in a new intent over their first reviews too: 3 dispatch them, then record each item by its own call, 2 one of them owes none, or one that stays its own, as a first review of an old intent does, or with a first review among them they are more than review.reader_lines together, and then it names calls that each fit
  node run.cjs review --clear-copies --tree <dir>       remove each reviewer's copy of this repository whose review its own tree holds on record, when a print says the disk has no room: 0, with what stays and why
  node run.cjs cause --item <id> --tree <dir> [--intent <id>] record the cause the oracle wrote of an item that missed its review four times or more: checked, logged in .specs-inferno/causes.log, committed alone, and printed for the host's lead
  node run.cjs scan [--tree <dir>] [--intent <id>]      the four scanner briefs before the intent review: 3 spawn the printed lines
  node run.cjs scan --collect [--tree <dir>]            record and commit scan.yaml: 0 recorded, 3 a result missing, 2 a line without its proof
  node run.cjs scan [--collect] --item <id> [--tree <dir>] the slice check of one item before its dispatch, once and only after a predecessor: 3 spawn, then 0 the lines for the dispatch, 2 a conflict for the planner
  node run.cjs scan [--collect] --plan <intent-id>       the plan-time cross-check, a pass and at most two fix rounds: 3 spawn, wait on an unmerged intent or, its rounds spent, resume the planner, then 0 no finding, 2 every finding for the planner
  node run.cjs review --tree <dir> [--intent <id>] [--base <branch>] [--reviewer <agent-id>] the intent's cold review before the gate: 3 dispatch or owed, 0 clean, 2 fix
  node run.cjs review --fold --tree <dir> [--intent <id>] the same with the base folded in first; without it, or a --base, the call changes nothing, and while the base has moved it prints no dispatch but the calls to choose from
  node run.cjs review [--item <id>] --tree <dir> --reviewer <agent-id> [--quality-reviewer <agent-id>] [--breaker <agent-id>] --detach start that record, its mutants first, as its own process, after the record of another item that runs in the tree: 2 while one of the same item or of the intent runs there
  node run.cjs review [--item <id>] --tree <dir> --wait [--minutes <n>] block on the record started for the item, or for the intent without --item: its exit code and output, 4 still running (default 9 min)
  node run.cjs review [--item <id>] --green --tree <dir> [--intent <id>] the green lines of the open dispatch as they stand now, and nothing else: each integrate command proven on the commit it reads, with its log
  node run.cjs mutate --file <f> --line <n> --replace <text> --test <cmd> [--tree <dir>] [--config <file>] break one line, run the test, restore: caught yes|no
  node run.cjs mutate --batch <file> [--tree <dir>] [--config <file>] every mistake of a review, the Rust ones on one build: caught yes|no or no verdict per entry
  node run.cjs integrate --item <id> [--since <ref>] [--tree <dir>] fold the base in, run the checks, complete the item; with every check green on the commit already and each of them a verification.finalize command too, it keeps the base the branch holds where the fold would only void those greens, and the gate reads them on the folded tree
  node run.cjs integrate --items <a,b> [--since <ref>] [--tree <dir>] the same for an explicitly batched chain
  node run.cjs integrate [--since <ref>] [--tree <dir>] [--config <file>] fold and check without completing anything
  node run.cjs integrate [--item <id> | --items <a,b>] [--since <ref>] --cause "<why>" --by <who> [--tree <dir>] run it again on the code a command of it was red on, with why that red is not the branch's work, as gate --cause does
  node run.cjs integrate [--item <id> | --items <a,b>] [--since <ref>] --detach [--tree <dir>] fold the base in, then start the checks of that landing as their own process, one at a time in a tree: 2 a fold conflict or one already running, 3 a review owed
  node run.cjs integrate [--item <id> | --items <a,b>] --wait [--minutes <n>] [--tree <dir>] block on it: its exit code and output, 4 still running (default 9 min), 5 it died, start it again
  node run.cjs doubles [--since <ref>] [--tree <dir>] [--config <file>] count the test doubles against the merge base: 0 held, 2 rose
  node run.cjs real-app --range <from>..<to> [--item <id>] [--tree <dir>] real_app.paths lines naming what the range removed, and files driving what it changed: 0 none stale, 2 stale
  node run.cjs cases --range <from>..<to> [--tree <dir>] [--config <file>] cases the range made stale or reached unanswered, and changed tests no case answers: 0 none, 2 refused
  node run.cjs gate [--tree <dir>] [--config <file>] [--force] run the finalize commands without matching proofs
  node run.cjs gate --detach [--tree <dir>]              start the gate and each lane the branch touched (verification.smoke, .windows) and return; 4 queued behind another intent's ticket (merge_slot)
  node run.cjs gate --detach --lanes-only [--since <ref>] [--tree <dir>] start only the lanes the diff since <ref> touched (default the merge base, origin/<base> on the base branch): no fold, no finalize command, no ticket
  node run.cjs gate --detach --early [--supersede] [--tree <dir>] once every item landed, beside the scan and the intent review: fold the base, run the finalize commands in <tree>.lanes and start each lane the branch touched only when all are green; no ticket and no intent review asked, the gate reuses each proof whose code stands, and gate --wait waits on it; 3 while an item is open
  node run.cjs gate --detach --supersede [--tree <dir>] stop the tree's running lanes a fix touched, prove each stopped by its verification.<lane>.stop, then start the gate: 2 refused or not proven stopped
  node run.cjs gate --detach --lane <name> [--tree <dir>] walk that one lane again, also while the gate job runs, and make gate --wait wait on it: 2 while that lane still runs
  node run.cjs gate --detach --cause "<why>" --by <who> [--tree <dir>] run the gate again on the code a finalize command was red on, with why that red is not the branch's work: ship writes it into the merge commit; refused on any other gate, and past two causes under its name on the base since a "Fixes-intermittent: <name>" commit
  node run.cjs gate --wait [--tree <dir>] [--minutes <n>] block on the gate and its lanes: 0 green, 2 red, 3 a lane red to accept, 4 still running or queued behind another intent's ticket, starting the gate at the head (default 9 min), 5 no verdict: start it again as printed
  node run.cjs green [--tree <dir>] [--base <branch>] [--config <file>] check the proofs for every finalize command and the smoke lane
  node run.cjs smoke|windows --accept --harness-fix <sha> [--tree <dir>] [--config <file>] accept that lane's instrument red against a harness fix on the base
  node run.cjs smoke|windows --accept-intermittent --test "<name>" [--test "<name>" ...] --reason "<why>" --by <who> [--tree <dir>] [--config <file>] accept that lane's product red when its verdicts file proves every red test intermittent, one --test each; refused past two accepts of a test on the base since a "Fixes-intermittent: <name>" commit
  node run.cjs slot [--tree <dir>] [--config <file>]     the merge slot queue, a worktree running without a ticket first
  node run.cjs slot --take --holder <name> [--tree <dir>] take or renew a ticket by hand: 0 at the head, 4 queued behind another holder
  node run.cjs slot --renew --holder <name> [--tree <dir>] mark the holder's ticket active
  node run.cjs slot --release --holder <name> [--tree <dir>] drop the holder's ticket
  node run.cjs ship <intent-id> --tree <dir> [--config <file>] fold, merge, push, verify, tear down
  node run.cjs teardown --tree <dir> [--base <branch>] [--config <file>] remove a worktree and branch the base already holds
  node run.cjs register-process <pid> --tree <dir> --run-id <id> let teardown stop a process the run launched in the tree
  node run.cjs dispatch-log <intent-id> --item <id> | --items <a,b> --tier <tier> --agent <name> [--owns <a,b>] [--sweep <stem>] [--why "<why>"] [--tree <dir>] record the builder's baseline, print its dispatch id; refused over a printed review nobody recorded, and while the ladder's next is the oracle or the user
  node run.cjs dispatch-log <intent-id> --item <id> | --items <a,b> --no-builder [--accept-outside] [--tree <dir>] the one no builder takes, over accepted dispatches alone: it joins their items into one chain, or takes a grant for a path one of them claimed
  node run.cjs dispatch-log <intent-id> --tier oracle [--item <id>] [--again <dispatch-id> | --new "<what differs>"] [--tree <dir>] log an oracle ask, print its agent, model, effort and dispatch id
  node run.cjs accept-dispatch <dispatch-id> --changed-paths <json-array> [--stays <json>] [--owed-runs <json>] [--removed <json>] [--tree <dir>] freeze the result it reported
  node run.cjs grant <dispatch-id> --path <file> [--item <id>] [--tree <dir>] add one file to a running dispatch's ownership, signed by the orchestrator; on a dispatch of several items --item names the one it is for, and without it the file counts for each
  node run.cjs carry <intent-id> --out <file> [--tree <dir>] the intent's dispatch records in one file outside the repository, for the machine its run branch goes on at, and that file's digest
  node run.cjs carry <intent-id> --in <file> --digest <sha256> [--tree <dir>] take them in there before the first dispatch-log, by the digest the other call printed: checked whole, then signed again; 2 refused, nothing written
  node run.cjs wait-agent <agent-id>[:<line>] ... [--minutes <n>] block on background or resumed subagents of a Claude host until the first hands back, read from that line of its transcript: 0 its message, 3 no transcript within 5 min, 4 none yet (default 9 min, at most 55)
  node run.cjs wait-agent --mark <agent-id>              print <agent-id>:<line>, where a wait on the answer to your next message starts; take it before you send
  node run.cjs tools [--write <id,id>] [--tree <dir>] [--config <file>] the tools that fit the stack, one proposal per line; --write writes the named ones into the config

Options
  --json            machine-readable output
  --tree <dir>      the worktree to operate in (default: the repository of the cwd)
  --config <file>   select, claim, unclaim, worktree, frontier, scan, verify-item, review, mutate, integrate, doubles, real-app, cases, gate, green, slot, ship, teardown and tools: selected host config relative to the command's root (default .specs-inferno/config.yaml);
                    on an intent run branch, worktree, verify-item, review, mutate, integrate, gate, green, ship and the lane accepts default to the config
                    claim, worktree, integrate or gate last recorded for that branch; on a host that names verification.run_config, to the one
                    a verify-item or review recorded while there was none, else to that file of the run's tree, and so do the other steps there
  --base <branch>   integrate, doubles, scan, review, gate, green, ship and teardown: the base branch to fold in and read the intent against
                    (default: the intent's own base_branch, else the config's delivery.base_branch); integrate takes another branch or a commit
                    the default holds, and refuses this branch, a commit of its own and a branch that holds one, whose checks would not run
  --since <ref>     verify-item: compare against this ref instead of the item's accepted dispatch;
                    gate --detach --lanes-only: pick the lanes from the diff since this ref (default the merge base,
                    or origin/<base> on the base branch);
                    integrate: diff the landing from this ref (on the base branch the default is origin/<base>; with neither, every scoped check runs, as it does where nothing names a base);
                    to land an item on an intent's branch it hides no commit of the branch, or lies before the first dispatch of each item;
                    doubles: on the base branch, count against this ref
  --lanes-only      gate --detach: start only the lanes, for a driver that holds its own slot ticket
  --early           gate --detach: the gate's own checks before the intent review, in a tree of their own, the lanes after the commands
  --supersede       gate --detach: stop the running lanes the fix touched first, proven by each lane's stop command
  --holder <name>   slot: the holder whose ticket is taken, renewed or released;
                    gate --detach --lanes-only: the ticket a red wait releases (default the one this tree took)
  --no-prove        verify-item: leave real_app.prove out; the proof keeps the run of the same commit and holds none else, and the item's clean record owes it
  --put-back <test> verify-item: the test put back that a held line is about, as that line prints it; once per test, each with its own --because
  --because <words> verify-item: what of the tests told as gone was compared with what stands now, for the readers of the item's review;
                    the answer lasts from proof to proof while the test put back and each of those reads as it did;
                    a step that only may be a lost one refuses no answer: its place goes to those readers as well, after the tests to compare
  --read-most <n>   verify-item: how many millions one call reads at most to weigh an answer for a test put back (default 40, at least that); beside
                    --put-back or where the last proof holds an answer, and the proof keeps it for the next call. A read of 400 may take an hour
  --dispatch-id <id> verify-item: the accepted dispatch to check (default the item's latest)
  --peers <json>    verify-item: the dispatch ids that may explain a sibling's change (default every accepted one)
  --item <id>       integrate: the item this landing completes once the checks are green; review: the item reviewed;
                    real-app: the item whose own paths the removals are read from; scan: the item its slice check reads
  --range <a..b>    real-app: the diff whose removed test ids, labels and routes it looks for; cases: the landing it checks
  --items <a,b>     integrate, verify-item and dispatch-log: the batched chain, treated as one unit;
                    review: the items whose reviews one reader per lens takes, each recorded on its own
  --why <why>       dispatch-log: send a builder out over an open review round or past the ladder's next actor: the red and its log,
                    the grant, or the user's answer, kept in the log line
                    (in an intent planned under the new rules it opens no missing cause, no decision the item still lacks and no wider closed form,
                    and a red integrate on the range that review reads needs none of it)
  --sweep <stem>    dispatch-log: the word a correction takes out, read by git grep -n -i over every tracked file, several with \\| between
                    them, as one per language; no review of the item goes out while a file holds a line of it that no hand-back names,
                    and past 50 lines the item owes a closed-list test instead (new rules, and refused for an old intent)
  --stays <json>    accept-dispatch: each file that keeps lines of the sweep, how many and one reason, '{"<file>":{"lines":<count>,"why":"<why>"}}',
                    and under "test" the checks that hold what a closed-list test would read; its readers get them
                    (new rules, and refused for an old intent)
  --owed-runs <json> accept-dispatch: each line of a closed set that cannot run now, with the break and the command its run takes,
                    '[{"item":"<id>","says":"<the line>","file":"<path>","line":<n>,"find":"<text>","replace":"<the break>","test":"<command>"}]';
                    the item is not clean before it ran (new rules, and refused for an old intent)
  --removed <json>  accept-dispatch: each test and each assertion that is gone, with the test that holds its case now, '[{"gone":"<file>: <title>","held_by":"<file>: <title>"}]',
                    or under "left" the criterion or the Edge Cases row that left the spec with it; verify-item refuses one without (new rules, and refused for an old intent)
  --again <id>      dispatch-log --tier oracle: the earlier ask of the same question, asked once more at effort max
  --new <words>     dispatch-log --tier oracle: what differs from the question an earlier ask about this item put
  --cause           dispatch-log --tier oracle, with --item: the ask where the fault lies of an item that missed its review too often; no ask of the two
  --owns <a,b>      dispatch-log: the files this builder edits, of those its items own; the dispatch owns these alone
  --accept-outside  dispatch-log: sign a join also when it reads a path outside that none of its items does on its own
  --intent <id>     verify-item, integrate, review and probes: the intent owning the item, when the id is ambiguous;
                    scan, review, gate and green: the intent a tree on no intent branch builds
  --force           gate: rerun every finalize command, revoking each proof before its run. A proof stands only for the bytes
                    its command read, so an edit beside a run needs no --force
  --minutes <n>     gate --wait: how long one call blocks before exiting 4 (default 9)
                    review --wait: the same for the record
                    verify-item --wait and integrate --wait: the same for the step
                    wait-agent: the same for a hand-back, at most 55
  --job             review: record in this process as review --detach starts it, and print its exit code, lines and payload as one JSON line
                    verify-item and integrate: the same for the step --detach starts
  --green           review: print what is proven, and what is red, of the open dispatch's range, and neither dispatch nor record
  --fold            review: fold the intent's own base in before the intent review's dispatch is printed
  --mark <agent-id> wait-agent: print the line to start from instead of waiting
  --statement <file> scout-plan: the statement, word for word, in a file outside the tree, or the doc that is the statement
  --triage <verdict> scout-plan: what the planner's triage calls the statement, "direct", or "intent" with the letter of its criterion
  --plan <id>       scan: cross-check the captured plan of this intent instead of scanning its diff
  --lane <name>     gate: run one configured lane in this process, as gate --detach starts it; with --detach, start that lane alone as its own job
  --harness-fix <sha> smoke|windows --accept: the harness fix on the base branch the instrument red is accepted against
  --test <name>     smoke|windows --accept-intermittent: a red test of the lane's verdicts file, once per test; mutate: the test command
  --reason <why>    smoke|windows --accept-intermittent: why the red is accepted, written into the ship commit
  --by <who>        smoke|windows --accept-intermittent: the role that signs the accept; integrate or gate --cause: the role that signs the cause
  --cause <why>     integrate and gate, on the code a command of theirs was red on: why that red is not the branch's work
  --batch <file>    mutate: a JSON or YAML list of {criterion, file, line, find, replace, test}; find occurs once on that line

Exit codes: 0 ok, 1 usage, 2 failure, 3 a step is owed first (the gate, an item or intent review, the scan, external evidence, a lane accept, the smoke lane, or an item completed with no integration proof or review), 4 gate, a lane or a review's record still running, a verify-item or an integrate too, or a subagent not back, or slot --take queued behind another holder, 5 integrate or gate got no verdict, the host ran nothing twice, or the job of one of them, of a verify-item or of a lane died: run the step again.`;

function required(value, usage) {
  if (!value) throw new RunError(`usage: node run.cjs ${usage}`, 'BAD_ARGS', 1);
  return value;
}

const REGISTER_USAGE = 'register-process <pid> --tree <dir> --run-id <id>';

/** Only a process registered here, by its full identity, can receive teardown's signal. */
function registerProcess(pid, tree, runId) {
  if (!/^[1-9]\d*$/.test(pid)) throw new RunError(`usage: node run.cjs ${REGISTER_USAGE}`, 'BAD_ARGS', 1);
  processes.linkedTree(lib.primaryRoot(tree), tree);
  const record = processes.registerProcess(tree, Number(pid), runId);
  if (!record) {
    return { exit: 0, payload: { registered: null, tree, run_id: runId }, out: ['this system cannot record process identities, so teardown stops nothing'] };
  }
  return { exit: 0, payload: { registered: Number(pid), tree: record.tree, run_id: runId }, out: [`registered ${pid} in ${record.tree}`] };
}

const COMMANDS = {
  select: (args, options) => intents.select(options),
  intents: (args, options) => require('./run-outline.cjs').outline(options),
  claim: (args, options) => intents.claim(required(args[0], 'claim <intent-id>'), options),
  unclaim: (args, options) => intents.unclaim(required(args[0], 'unclaim <intent-id>'), options),
  worktree: (args, options) => intents.worktree(required(args[0], 'worktree <intent-id>'), options),
  frontier: (args, options) => intents.frontier(required(args[0], 'frontier <intent-id>'), options),
  'plan-lint': (args, options) => require('./run-plan-lint.cjs').planLint(required(args[0], 'plan-lint <intent-id>'), options),
  'scout-plan': (args, options) => {
    const { scoutCollect, scoutPlan } = require('./run-scout.cjs');
    if (options.collect) return scoutCollect({ ...options, id: required(args[0], 'scout-plan --collect <id>') });
    return scoutPlan({ ...options, statement: required(options.statement, 'scout-plan --statement <file> | scout-plan --collect <id>') });
  },
  probes: (args, options) => probes(required(args[0], 'probes <item-id>'), options),
  'verify-item': (args, options) => {
    const id = required(args[0] || options.items, 'verify-item <item-id> | verify-item --items <a,b>');
    return stepCall('verify-item', args, options, (given) => require('./run-item-proof.cjs').verifyItem(id, given));
  },
  integrate: (args, options) => stepCall('integrate', args, options, integrate),
  'wait-agent': (args, options) => require('./run-agent-wait.cjs').waitAgent(args, options),
  doubles: (args, options) => checkDoubles(options),
  'real-app': (args, options) => realApp(options),
  cases: (args, options) => cases(options),
  cause: (args, options) => require('./run-review-cause.cjs').recordCause(options),
  review: (args, options) => reviewCall(options),
  scan: (args, options) => scan(options),
  mutate: (args, options) => mutate(options),
  gate: (args, options) => gate.gate(options),
  slot: (args, options) => slotCommand(options),
  green: (args, options) => gate.green(options),
  ship: (args, options) => ship(required(args[0], 'ship <intent-id> --tree <dir>'), options),
  teardown: (args, options) => teardown(options),
  'register-process': (args, options) =>
    registerProcess(required(args[0], REGISTER_USAGE), required(options.tree, REGISTER_USAGE), required(options.run_id, REGISTER_USAGE)),
  'dispatch-log': (args, options) =>
    intents.dispatchLog(required(args[0], 'dispatch-log <intent-id> --item <id> --tier <tier> --agent <name>'), options),
  'accept-dispatch': (args, options) =>
    intents.acceptDispatch(required(args[0], 'accept-dispatch <dispatch-id> --changed-paths <json-array>'), options),
  grant: (args, options) => require('./run-grant.cjs').grant(args[0], options),
  carry: (args, options) => require('./run-carry.cjs').carry(args[0], options),
  tools: (args, options) => require('./run-tools.cjs').tools(options),
  // One accept per lane, so the `<lane> --accept` line gate --wait prints always names a real command.
  ...Object.fromEntries(LANES.map((lane) => [lane, (args, options) => accept(lane, options)])),
};

/** The steps that work inside an intent worktree, so running one is owning the tree. */
const OWNING = new Set(['frontier', 'probes', 'verify-item', 'scan', 'review', 'integrate', 'gate', 'green', 'ship', 'dispatch-log', 'accept-dispatch', 'cause', ...LANES]);

/** Options that take no value. Everything else starting with `--` takes the next argument. */
const FLAGS = new Set([
  '--json', '--detach', '--wait', '--force', '--collect', '--accept', '--accept-intermittent', '--take', '--renew', '--release', '--lanes-only', '--supersede', '--early',
  '--job',
  '--no-prove',
  '--no-builder',
  '--accept-outside',
  '--green',
  '--fold',
  '--clear-copies',
  '--run-owed',
]);
/** Options that may repeat: each value is also kept, in order, under the plural name. */
const REPEATED = new Set([
  '--test',
  '--put-back', '--because',
]);

function parseArgs(argv) {
  const options = { cwd: process.cwd() };
  const args = [];
  // An oracle ask for a cause has none to give yet; integrate and the gate take theirs as a text.
  const bare = (arg) => FLAGS.has(arg) || (arg === '--cause' && argv[0] === 'dispatch-log');
  for (let i = 1; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) {
      args.push(arg);
      continue;
    }
    if (bare(arg)) {
      options[arg.slice(2).replace(/-/g, '_')] = true;
      continue;
    }
    const value = argv[i + 1];
    if (value === undefined || value.startsWith('--')) {
      throw new RunError(`missing value for ${arg}`, 'BAD_ARGS', 1);
    }
    const key = arg.slice(2).replace(/-/g, '_');
    options[key] = value;
    if (REPEATED.has(arg)) options[`${key}s`] = [...(options[`${key}s`] || []), value];
    i += 1;
  }
  if (options.tree) options.tree = path.resolve(options.cwd, options.tree);
  if (options.path) options.path = path.resolve(options.cwd, options.path);
  return { command: argv[0], args, options };
}

function main(argv) {
  const { command, args, options } = parseArgs(argv);
  causeUsage(command, options);
  answerUsage(command, options);
  // The --config this call names becomes its run branch's record; a call naming none reads it.
  const named = options.config;
  runConfig.recallInto(command, args, options);
  caller(options);
  journal.runsWith(options);

  if (!command || ['--help', '-h', 'help'].includes(command)) {
    process.stdout.write(`${USAGE}\n`);
    return command ? 0 : 1;
  }

  const handler = COMMANDS[command];
  if (!handler) {
    process.stderr.write(`unknown command: ${command}\n${USAGE}\n`);
    return 1;
  }

  // Every step that works a tree stamps the session running it as that tree's owner, before
  // the step so a long gate is owned while it runs, and after `worktree` because that is the
  // step that learns the path. `select` reads the stamp; see run-owner.cjs. A plan-time scan
  // reads the primary checkout, which no run owns, and a reviewer that asks what is green owns no tree.
  if (OWNING.has(command) && options.tree && !options.plan && !options.green) recordOwner(options.tree, command);
  // A review's record running as its own job keeps out every call that would race its mutants (run-review-job.cjs).
  keepOut(command, options);
  const result = handler(args, options);
  // A batch mutate yields to the event loop between its runs, so its result is a promise.
  const done = (returned) => {
    runConfig.rememberFrom(command, options, named, returned);
    return finish(command, options, returned);
  };
  if (result && typeof result.then === 'function') return result.then(done);
  return done(result);
}

function finish(command, options, result) {
  journal.answered(result);
  if (command === 'worktree' && result.payload && result.payload.path) recordOwner(result.payload.path, command);
  if (options.json) process.stdout.write(`${JSON.stringify(result.payload)}\n`);
  // A step whose every line is a finding prints nothing when it has none. An answer that carries a dispatch, or the outline of
  // the ledger, is `whole`: a cut takes the end of what its reader needs.
  else if (result.out.length > 0) process.stdout.write(`${(result.whole ? result.out : lib.capLines(result.out)).join('\n')}\n`);
  return result.exit;
}

function fail(error) {
  // A refusal from the single writer is this run's failure too, not a crash.
  const code = error instanceof RunError ? error.exit : error instanceof TransitionError ? 2 : null;
  journal.end(code === null ? 1 : code, error);
  if (code === null) throw error;
  process.stderr.write(`ERROR [${error.code}] ${error.message}\n`);
  exitAfter(process.stderr, code);
}

// The runner exits once its answer has left the process, so a reader that pipes it reads it whole
// (run-exit.cjs). A batch mutate yields to the event loop between its runs, so main may return a promise.
// Every way out of it writes the call's line in the journal first (run-journal.cjs).
if (require.main === module) {
  journal.begin(process.argv.slice(2));
  try {
    Promise.resolve(main(process.argv.slice(2))).then((code) => {
      journal.end(code);
      exitAfter(process.stdout, code);
    }, fail);
  } catch (error) {
    fail(error);
  }
}

module.exports = { main };
