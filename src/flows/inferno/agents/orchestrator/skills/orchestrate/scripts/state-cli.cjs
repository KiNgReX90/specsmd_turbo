'use strict';

const path = require('path');

const { causeLines } = require('./run-cause-log.cjs');
const { TransitionError } = require('./state-ledger.cjs');
const { caller, intentReviewCall } = require('./run-call.cjs');
const { takeHaltNotes } = require('./state-halt-notes.cjs');
const DEFAULT_STATE_PATH = '.specs-inferno/state.yaml';

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

const USAGE = `INFERNO state.yaml single-writer

  node state-transition.cjs claim-intent   --intent <id> [--run <run-id>]
  node state-transition.cjs unclaim-intent --intent <id>
  node state-transition.cjs block-intent   --intent <id> --reason "<why>"
  node state-transition.cjs unblock-intent --intent <id>
  node state-transition.cjs complete-item --intent <id> --item <id> --proof <sha>
  node state-transition.cjs close-intent  --intent <id>
  node state-transition.cjs review-item --intent <id> --item <id> --verdict clean|fix|settled --files-hash <hex> --tier cheap|strong|escalate --commit <sha>
  node state-transition.cjs defer-item --intent <id> --item <id> --reason "<why>" [--rewire <item>=<new-dep>]...
  node state-transition.cjs rewire-item --intent <id> --item <id> --depends-on <b,c|none> --reason "<why>"
  node state-transition.cjs defer-finding --intent <id> --entry <n> --to <file> --reason "<why>"
  node state-transition.cjs archive-intent [--intent <id>] [--sweep]
  node state-transition.cjs check [--intent <id>]

Options
  --file <path>   state file (default ${DEFAULT_STATE_PATH})
  --run <run-id>  the run taking the intent, recorded as claimed_by (claim-intent)
  --reason <why>  what the intent waits on, recorded as blocked_reason (block-intent)
  --proof <sha>   the integrated tree run.cjs integrate ran the checks on (complete-item)
  --rewire <a>=<b> give dependent a an edge on b in place of its edge on the deferred item, or
                  drop that edge with <a>=none; once per open dependent (defer-item)
  --depends-on <b,c> every item it waits on from now, or none (rewire-item)
  --tree <dir>    the worktree a complete-item refusal prints into the call it names, or one more
                  tree check takes halt notes out of
  --config <file> the host config that call carries, so it runs on the caller's host
  --now <iso>     override the timestamp (tests / backfill)
  --json          machine-readable output

claim-intent takes a pending intent for one run: status in_progress plus claimed_at and
claimed_by. It refuses an intent another run holds, so two sessions cannot build the same intent, and
one whose prerequisite intents are not all completed or archived, unless its specs name under builds_on
the items that wait on them and another item is free. A wait on an intent that is superseded, cancelled or
abandoned is refused always. Committing the claim is the caller's job. unclaim-intent gives back a claim that never integrated.

block-intent parks a pending intent outside the queue: status blocked plus blocked_at and
blocked_reason. It is for an intent that exists and cannot be built yet, waiting on something
the ledger cannot hold as a prerequisite. The reason is required, and select prints it beside
the intent instead of offering it. It refuses an intent a run holds; unclaim that one first.
unblock-intent returns a blocked intent to pending and drops both fields.

archive-intent moves completed intents into archive/state.yaml and archive/intents/, frees
them from the remaining intents' depends_on_intents, and refuses anything not completed. Each
freed id stays under that intent's shipped_prerequisites, which only the wiring check reads. A
"still named by" line is an open plan's path into the moved folder, for its next spec commit.
--sweep adds every other completed intent except one another session is still shipping. Without
--intent it is refused in the tree of a completed intent, whose own session names it.
complete-item refuses an item with no integration proof. run.cjs integrate --item <id> runs the
checks on the committed tree and passes the sha they proved, so nothing is marked verified that
nothing verified. It also refuses an item whose review is neither clean nor settled. review-item records that
verdict, and run.cjs review --item is its one caller. close-intent refuses while any work item is still open; complete each item first.
check exits 1 when the ledger drifts from its work items, when an intent waiting to be claimed
does not open its INTENT. line with the triage criterion that makes it one, as in "INTENT. (c)
<reason>" (a request or an order is no criterion, a batch is criterion (a)), when one planned since this flow was
installed has no flow: <version> in its entry (the line to add is printed), when .specs-inferno/quick-fixes.md exists
beside it (nothing builds from a parking file). With --intent it also takes that intent's halt notes
out of the ledger's tree and the intent's worktree into the git dir, and prints where each one is now.

defer-item takes one item out of its intent for a later plan: status deferred plus deferred_at and
deferred_reason, on the ledger and on the item's spec. close-intent and check read it as closed
for this intent; nothing builds, reviews or integrates it, and archive-intent keeps it with its
reason for the next plan. It refuses an item a builder was dispatched on, reviewed, or committed a
file only it owns, a completed one, and the last item not deferred. Every open item that depends
on it needs a --rewire, which changes the edge in the ledger and the spec front matter together;
a Test Plan line that integrates with the deferred item is the planner's to repair, and plan-lint
names it. The caller commits what it wrote.

rewire-item gives one waiting item the edges a repair of the plan leaves it, on a claimed intent too:
the whole list, in the ledger and the spec front matter together, with rewired_at and rewired_reason
on the ledger item. It refuses an item that is closed, that a builder was dispatched on or that is
reviewed, an id outside the intent, a deferred one and a cycle. The caller commits what it wrote,
then runs plan-lint and frontier as after any repair.

defer-finding moves one finding of the recorded intent review, numbered from 1 as its findings list
them, into its deferred list with --to, a file in the intent folder that names the finding's file:line
for the next plan, and the reason. Only the orchestrator defers, on a rule the user gave, and only what
.specs-inferno/standards/defer-findings.yaml lets leave (severities: [...], survivors: true); without
that file only minor, never a surviving mutant. A deferred survivor stops running. With no finding
left open the review says clean, or stays fix while a criterion owes a proof, and the next review call
dispatches its reviewer for those criteria. The caller commits the review file.`;

function parseArgs(argv) {
  const options = { file: DEFAULT_STATE_PATH };
  const command = argv[0];
  for (let i = 1; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) throw new TransitionError(`unexpected argument: ${arg}`, 'BAD_ARGS');
    // Boolean flags take no value; everything else is `--key value`.
    if (arg === '--json' || arg === '--sweep') {
      options[arg.slice(2)] = true;
      continue;
    }
    const value = argv[i + 1];
    if (value === undefined || value.startsWith('--')) {
      throw new TransitionError(`missing value for ${arg}`, 'BAD_ARGS');
    }
    // A dependent each: --rewire repeats, and every one is kept.
    if (arg === '--rewire') options.rewire = [...(options.rewire || []), value];
    else options[arg.slice(2).replace(/-/g, '_')] = value;
    i += 1;
  }
  return { command, options };
}

function main(argv, commands) {
  const {
    claimIntent, unclaimIntent, blockIntent, unblockIntent, completeItem, closeIntent,
    archiveIntent, check, reviewItem, deferItem, rewireItem, deferFinding,
  } = commands;
  const { command, options } = parseArgs(argv);
  caller(options);

  if (!command || ['--help', '-h', 'help'].includes(command)) {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }

  if (command === 'claim-intent') {
    if (!options.intent) throw new TransitionError('claim-intent requires --intent', 'BAD_ARGS');
    const result = claimIntent(options);
    if (options.json) process.stdout.write(`${JSON.stringify(result)}\n`);
    else if (result.changed) {
      process.stdout.write(
        `claimed ${result.intent} at ${result.claimed_at}${result.run ? ` for ${result.run}` : ''}\n`
      );
    } else process.stdout.write(`intent ${result.intent} ${result.note}\n`);
    return 0;
  }

  if (command === 'unclaim-intent') {
    if (!options.intent) throw new TransitionError('unclaim-intent requires --intent', 'BAD_ARGS');
    const result = unclaimIntent(options);
    if (options.json) process.stdout.write(`${JSON.stringify(result)}\n`);
    else if (result.changed) {
      process.stdout.write(`unclaimed ${result.intent} (was ${result.previous}); it is pending again\n`);
    } else process.stdout.write(`intent ${result.intent} ${result.note}\n`);
    return 0;
  }

  if (command === 'block-intent') {
    if (!options.intent) throw new TransitionError('block-intent requires --intent', 'BAD_ARGS');
    // The reason is refused here as well as in the transition, so the usage error names the
    // flag the caller left out rather than the rule behind it.
    if (!options.reason) {
      throw new TransitionError(
        'block-intent requires --reason "<why it cannot be built yet>"',
        'BAD_ARGS'
      );
    }
    const result = blockIntent(options);
    if (options.json) process.stdout.write(`${JSON.stringify(result)}\n`);
    else if (result.changed) {
      process.stdout.write(`blocked ${result.intent} at ${result.blocked_at}: ${result.reason}\n`);
    } else process.stdout.write(`intent ${result.intent} ${result.note}\n`);
    return 0;
  }

  if (command === 'unblock-intent') {
    if (!options.intent) throw new TransitionError('unblock-intent requires --intent', 'BAD_ARGS');
    const result = unblockIntent(options);
    if (options.json) process.stdout.write(`${JSON.stringify(result)}\n`);
    else if (result.changed) {
      process.stdout.write(`unblocked ${result.intent} (was ${result.previous}); it is pending again\n`);
    } else process.stdout.write(`intent ${result.intent} ${result.note}\n`);
    return 0;
  }

  if (command === 'complete-item') {
    if (!options.intent || !options.item) {
      throw new TransitionError('complete-item requires --intent and --item', 'BAD_ARGS');
    }
    const result = completeItem(options);
    if (options.json) process.stdout.write(`${JSON.stringify(result)}\n`);
    else if (result.changed) {
      process.stdout.write(
        `completed ${result.item} (was ${result.previous || 'unset'}) at ${result.completed_at}, ` +
          `integrated ${result.integrated_sha}${result.markdown ? ` + synced ${result.markdown}` : ''}\n`
      );
    } else process.stdout.write(`${result.item} already completed. no change\n`);
    return 0;
  }

  if (command === 'review-item') {
    if (!options.intent || !options.item) {
      throw new TransitionError('review-item requires --intent and --item', 'BAD_ARGS');
    }
    const result = reviewItem(options);
    if (options.json) process.stdout.write(`${JSON.stringify(result)}\n`);
    else {
      process.stdout.write(
        `reviewed ${result.item} ${result.verdict} (${result.tier}, ${result.misses} miss${result.misses === 1 ? '' : 'es'}) at ${result.reviewed_at}\n`
      );
    }
    return 0;
  }

  if (command === 'defer-item') {
    // Each flag is named on its own, so the usage error says which one the caller left out.
    for (const flag of ['intent', 'item', 'reason']) {
      if (!options[flag]) throw new TransitionError(`defer-item requires --${flag}`, 'BAD_ARGS');
    }
    const result = deferItem(options);
    if (options.json) process.stdout.write(`${JSON.stringify(result)}\n`);
    else if (result.changed) {
      process.stdout.write(`deferred ${result.item} (was ${result.previous || 'unset'}) at ${result.deferred_at}: ${result.reason}\n`);
      for (const edge of result.rewired) {
        process.stdout.write(edge.to
          ? `  rewired ${edge.item} from ${edge.from} to ${edge.to}\n`
          : `  dropped ${edge.item}'s edge on ${edge.from}\n`);
      }
      process.stdout.write(`  wrote ${[options.file, ...result.markdown].join(', ')}: commit them\n`);
    } else process.stdout.write(`${result.item} ${result.note}. no change\n`);
    return 0;
  }

  if (command === 'rewire-item') {
    for (const flag of ['intent', 'item', 'depends-on', 'reason']) {
      if (!options[flag.replace('-', '_')]) throw new TransitionError(`rewire-item requires --${flag}`, 'BAD_ARGS');
    }
    const result = rewireItem(options);
    const list = (ids) => ids.join(', ') || 'nothing';
    if (options.json) process.stdout.write(`${JSON.stringify(result)}\n`);
    else if (result.changed) {
      process.stdout.write(`rewired ${result.item} at ${result.rewired_at}: it waited on ${list(result.from)} and waits on ` +
        `${list(result.depends_on)} now: ${result.reason}\n  wrote ${[options.file, ...result.markdown].join(', ')}: commit them\n`);
    } else process.stdout.write(`${result.item} ${result.note}. no change\n`);
    return 0;
  }

  if (command === 'defer-finding') {
    for (const flag of ['intent', 'entry', 'to', 'reason']) {
      if (!options[flag]) throw new TransitionError(`defer-finding requires --${flag}`, 'BAD_ARGS');
    }
    const result = deferFinding(options);
    if (options.json) process.stdout.write(`${JSON.stringify(result)}\n`);
    else {
      const closed = result.gaps.length > 0
        ? `no finding stays open, and ${result.gaps.join('; ')}: the review stays fix; run ${intentReviewCall(result.tree)} to dispatch its reviewer for them`
        : 'no finding stays open, so the review now says clean';
      const open = result.open === 0 ? closed : `${result.open} finding${result.open === 1 ? ' stays' : 's stay'} open, numbered as the file lists them now`;
      process.stdout.write(`deferred findings entry ${result.entry} of ${result.intent} (${result.severity} at ${result.at}) to ${result.to}: ${result.reason}\n` +
        `  ${open}\n  wrote ${result.review}: commit it before the next review call\n`);
    }
    return 0;
  }

  if (command === 'close-intent') {
    if (!options.intent) throw new TransitionError('close-intent requires --intent', 'BAD_ARGS');
    const result = closeIntent(options);
    if (options.json) process.stdout.write(`${JSON.stringify(result)}\n`);
    else if (result.changed) {
      process.stdout.write(
        `closed intent ${result.intent} (was ${result.previous || 'unset'}) at ${result.completed_at}; ` +
          `${result.items - result.deferred.length} work items completed` +
          `${result.deferred.length > 0 ? `, ${result.deferred.length} deferred` : ''}\n`
      );
      // The log lies beside the ledger, whichever one the call names.
      for (const line of causeLines(path.dirname(path.dirname(path.resolve(options.file))), result.intent)) process.stdout.write(`${line}\n`);
    } else process.stdout.write(`intent ${result.intent} already completed. no change\n`);
    return 0;
  }

  if (command === 'archive-intent') {
    if (!options.intent && !options.sweep) {
      throw new TransitionError('archive-intent requires --intent <id> or --sweep', 'BAD_ARGS');
    }
    const result = archiveIntent(options);
    if (options.json) process.stdout.write(`${JSON.stringify(result)}\n`);
    else if (result.changed) {
      process.stdout.write(
        `archived ${result.archived.length} intent(s) to ${result.archive}: ${result.archived.join(', ')}\n`
      );
      for (const entry of result.freed) {
        process.stdout.write(`  freed ${entry.intent} from ${entry.freed.join(', ')}\n`);
      }
      for (const entry of result.directories.filter((d) => d.result !== 'moved')) {
        process.stdout.write(`  directory for ${entry.intent}: ${entry.result}\n`);
      }
      for (const entry of result.named) process.stdout.write(`  still named by ${entry.file}:${entry.line}\n`);
    } else process.stdout.write(`${result.note} - no change\n`);
    if (!options.json && result.skipped.length > 0) process.stdout.write(`  left alone (still shipping): ${result.skipped.join(', ')}\n`);
    return 0;
  }

  if (command === 'check') {
    const result = check(options);
    // The command alone moves them: select calls the function for every recovery candidate.
    const notes = takeHaltNotes(options);
    if (options.json) process.stdout.write(`${JSON.stringify({ ...result, notes })}\n`);
    else if (result.archived) {
      process.stdout.write(`intent ${result.archived} is archived; nothing left to check in the live ledger\n`);
    } else if (result.drift.length === 0) {
      process.stdout.write(`ledger consistent across ${result.intents} intent(s)\n`);
    } else {
      for (const entry of result.drift) process.stdout.write(`DRIFT ${entry.intent}: ${entry.detail}\n`);
    }
    if (!options.json && result.rules) process.stdout.write(`rules: ${result.rules}\n`);
    if (!options.json) for (const note of notes) process.stdout.write(`halt note, out of the tree now: ${note}\n`);
    return result.drift.length === 0 ? 0 : 1;
  }

  throw new TransitionError(`unknown command: ${command}`, 'BAD_ARGS');
}

module.exports = { main };
