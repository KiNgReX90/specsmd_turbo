'use strict';

/**
 * `run.cjs review` without --item: the cold review of the whole intent, before the gate.
 *
 * It says how the review stands and prints the reviewer dispatch line when one is owed, and it
 * folds nothing by itself: while the base has moved it says so, and it prints no dispatch before the
 * call says which tree it is of (run-intent-ahead.cjs). With `--fold`, or a `--base` it names, it
 * folds first, so the gate's own fold is a no-op unless the base moves again. After the reviewer
 * writes review.yaml, the same call validates it, records the tree it read and commits that one
 * file. A fix review sends each
 * finding to the item that owns it, and one on a spec or the brief to the orchestrator, since no
 * builder edits the ledger; the next intent review reads only what changed since. The
 * dispatch names each item that settled a minor-only fix with no second item review, with the
 * range of that correction, and each criterion rewritten since its item's last review, whose words
 * no item review read. For an intent under the new rules (run-rules.cjs) it also says what a finding
 * has to rest on and names each open note, and the record puts the answers beside the notes
 * (run-review-notes.cjs). A current fix review with a surviving mutant names `--rerun survivors`,
 * which records the same review again and runs its survivors, for a survivor that would now be
 * caught with no change to the code under review.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const proofs = require('./run-proofs.cjs');
const gate = require('./run-gate.cjs');
const { foldedOn, resolveBase } = require('./run-base.cjs');
const { dispatchLine, hostActor, realAppLine, reviewerLines } = require('./run-review.cjs');
const { reviewerId } = require('./run-review-file.cjs');
const { unrecorded } = require('./run-intent-review-file.cjs');
const owed = require('./run-intent-owed.cjs');
const { gateStartCall, intentRecordCall, intentReviewCall, itemReviewCall, scanCall } = require('./run-call.cjs');
const { caller, recordStartCall, recordWaitCall } = require('./run-call.cjs');
const { afterRecovery, recoverInterrupted } = require('./run-mutate.cjs');
const { nameDirt } = require('./state-halt-notes.cjs');
const { intentMutants, reopenIntentReview } = require('./run-review-mutants.cjs');
const { mergeSlot, reviewFollowUps } = require('./run-config-gates.cjs');
const { foldLines } = require('./run-intent-fold.cjs');
const { resolvedLines } = require('./run-fold-hand.cjs');
const { caseWordsLines } = require('./run-case-words.cjs');
const slot = require('./run-slot.cjs');
const { deferredItems } = require('./state-defer.cjs');
const { proofOwed } = require('./run-review-aside.cjs');
const { rewrittenNames } = require('./run-mutant-coverage.cjs');
const { strayedNames } = require('./run-mutant-strayed.cjs');
const { dropMoved, holdsOn, newRound, noteIntentDispatch, onItsBase, openPrint, printRead } = require('./run-intent-read.cjs');
const { refuseWarmIntent } = require('./run-review-warm.cjs');
const { removeCopies, reviewerCopy, sweptLines } = require('./run-review-copy.cjs');
const { roomOwed } = require('./run-review-room.cjs');
const { readBy } = require('./run-review-sparse.cjs');
const { readerHandle } = require('./run-describe.cjs');
const { greenLines } = require('./run-green.cjs');
const { explainLines, keepExplained, takeExplained } = require('./run-review-explain.cjs');
const { heldFrom } = require('./run-review-span.cjs');
const { rulesFor } = require('./run-review-asks.cjs');
const { groundLines } = require('./run-review-ground.cjs');
const { answerNotes, noteLines } = require('./run-review-notes.cjs');
const { toIntentReview } = require('./run-owed-say.cjs');
const { isNew } = require('./run-rules.cjs');
const { aheadLine, baseAhead, foldOwed, ownHolds, ownNamed } = require('./run-intent-ahead.cjs');

const { RunError } = lib;

const short = (tree, ref) => lib.git(tree, ['rev-parse', '--short', ref]);

/**
 * The tree the reviewer was dispatched on. A record binds that tree, so a commit that lands
 * between the dispatch and the record is never recorded as read, but for a fold `review.outside`
 * leaves out of the review (dispatchHolds, run-intent-read.cjs). The merge slot reads the same
 * file, so an open dispatch holds the tree's ticket.
 */
const dispatchPath = slot.reviewDispatchPath;

function readDispatch(tree, intent) {
  try {
    const entry = JSON.parse(fs.readFileSync(dispatchPath(tree), 'utf8'));
    return entry && entry.intent === intent ? entry : null;
  } catch (error) {
    return null;
  }
}

function scanRefusal(tree, context, folded) {
  return {
    exit: 3,
    payload: { ok: false, intent: context.intent, owed: 'scan' },
    out: [...folded, `the scan of ${context.intent} is owed: run ${scanCall(tree)}, ` +
      'spawn the dispatch lines it prints in one message per group it names, ' +
      `run ${scanCall(tree, null, true)}, then ${intentReviewCall(tree)} again`],
  };
}

/**
 * The review owed, from `from` to HEAD; a delta names the recorded review it answers as `previous`,
 * and under review.outside what of a base folded in since it to read. `given` is the `--base` the call named, or none.
 */
function dispatch(tree, context, reasons, from, folded, previous = null, base = null, given = null) {
  const { intent, config, rel } = context;
  const { agent, model } = hostActor('reviewer', config);
  // Before the dispatch is noted: it refuses a host whose writing rules are not there.
  const explain = explainLines(tree, config);
  const range = `${short(tree, from)}..${short(tree, 'HEAD')}`;
  const dir = path.dirname(rel);
  const brief = path.join(dir, 'brief.md');
  const items = owed.intentItems(tree, intent);
  const specs = path.join(dir, 'work-items');
  // A deferred item's criteria are out of this intent, and the brief still numbers them.
  const deferred = [...deferredItems(lib.statePath(tree), intent)]
    .map(([id, why]) => `  deferred ${id}: ${why}. It is out of this intent, so judge no criterion it alone delivers`);
  const scan = owed.scanPath(tree, intent);
  const scanned = fs.existsSync(path.join(tree, scan));
  // The corrections of minor findings no item review re-read, which this reviewer reads closely.
  const settled = owed.settledItems(tree, intent, from);
  // The criteria whose words no item review read, which this reviewer judges against the code and proposes for.
  const rewritten = rewrittenNames(tree, intent, items);
  // The caught mutants whose find stands on a line their run never read, or whose test changed since, which this review's record runs again.
  const { strayed, changed } = strayedNames(tree, intent, items);
  const room = roomOwed(tree, config, ['intent'], intentReviewCall(tree));
  if (room) return { ...room, out: [...folded, ...room.out] };
  const held = readDispatch(tree, intent);
  const again = Boolean(openPrint(tree, rel, held));
  noteIntentDispatch(tree, context, range, held, {
    base: given, base_commit: given && readFrom(tree, config, intent, base), whole: !previous,
  });
  const copy = reviewerCopy(tree, config, 'intent', { read: readBy(tree, config, from), serves: { intent } });
  const describe = readerHandle(tree, intent, null, agent);
  const proven = greenLines(tree, config, from, copy.dir);
  const asks = isNew({ rules: rulesFor(tree, intent) }) ? [...groundLines({ lens: 'intent' }), ...toIntentReview(tree, intent), ...noteLines(tree, intent, reviewFollowUps(config))] : [];
  return {
    exit: 3,
    whole: true,
    payload: {
      ok: false, intent, owed: reasons, agent, model, describe, green: proven.green, range, previous, brief,
      specs: items.map((id) => path.join(specs, `${id}.md`)), scan: scanned ? scan : null, settled, rewritten, strayed, test_changed: changed, write: rel, copy: copy.dir,
    },
    out: [
      ...folded,
      ...reasons.map((reason) => `intent review owed for ${intent}: ${reason}`),
      ...sweptLines(tree, copy.left),
      ...reviewerLines(config, `intent ${intent}`, previous, [
        `  range ${range}`,
        ...(previous ? foldLines(tree, config, from, base) : []),
        ...resolvedLines(tree, from, base),
        ...realAppLine(copy.dir || tree, config, range),
        `  brief ${brief}`,
        `  specs ${specs}: ${items.map((id) => `${id}.md`).join(' ') || '(none)'}`,
        ...deferred,
        ...(scanned ? [`  scan ${scan}`] : []),
        ...settled.map((entry) => `  settled ${entry.item} ${entry.range}`),
        ...rewritten.map((name) => `  rewritten ${name}`),
        ...strayed.map((name) => `  followed ${name}, where no run judged it: it runs again at this record`),
        ...changed.map((name) => `  caught ${name}, which lost or changed a line since: it runs again at this record`),
        ...caseWordsLines(tree, base, from),
        ...proven.lines,
        ...asks,
        `  describe ${describe}`,
        copy.line,
        `  write ${path.join(tree, rel)}`,
        ...explain,
      ], 'reviewer', again),
      `then ${recordStartCall(tree)} records it as its own process, and ${recordWaitCall(tree)} blocks on it`,
    ],
  };
}

/** The commit of the `--base` a review reads from, for its record to hold, or null once the intent's own base holds it too. */
function readFrom(tree, config, intent, base) {
  const commit = lib.git(tree, ['rev-parse', gate.mergeBase(tree, base)]);
  return ownHolds(tree, resolveBase(config, intent, tree), commit) ? null : commit;
}

function verdict(tree, context, review, head) {
  const { intent } = context;
  if (review.verdict === 'clean') {
    return {
      exit: 0,
      payload: { ok: true, intent, verdict: 'clean' },
      out: [head, `then ${gateStartCall(tree)}`],
    };
  }
  const out = [head];
  const label = (finding) => `${finding.criterion} ${finding.file}:${finding.line}: ${finding.evidence}. fix: ${finding.fix}`;
  const inLedger = (finding) => lib.inLedger(path.posix.normalize(finding.file));
  const [own, built] = [review.findings.filter(inLedger), review.findings.filter((finding) => !inLedger(finding))];
  const owners = [...new Set(built.map((finding) => finding.owner))];
  const { items } = lib.findIntent(lib.readLedger(tree), intent);
  for (const owner of owners) {
    out.push(...built.filter((entry) => entry.owner === owner).map((finding) => `FIX ${owner}: ${label(finding)}`));
    out.push(...items.filter((item) => item.id === owner).map((item) => dispatchLine(tree, intent, item, context.config)));
  }
  for (const mutant of review.survivors) out.push(`MUTANT ${mutant.criterion} survived: ${mutant.test}`);
  out.push(...own.map((finding) => `FIX orchestrator: ${label(finding)}`));
  if (own.length === 0 || built.length > 0 || review.survivors.length > 0) {
    out.push('send each item its findings as one correction to its warm builder, commit, ' +
      `${itemReviewCall(tree, '<id>')}, then ${intentReviewCall(tree)} again`);
  }
  if (own.length > 0) {
    out.push('no builder may edit the ledger: commit the orchestrator\'s fixes yourself, in one commit that changes no code, ' +
      `then ${intentReviewCall(tree)} again`);
  }
  return {
    exit: 2,
    payload: { ok: false, intent, verdict: 'fix', owners, findings: review.findings, survivors: review.survivors },
    out,
  };
}

/** Record the file the reviewer wrote; `again` says it is a round recorded before, which keeps its id. */
async function record(tree, context, commit, restored, again = false) {
  const { intent, rel } = context;
  const reviewer = reviewerId(context.reviewer, intentRecordCall(tree));
  refuseWarmIntent(tree, context, reviewer, again);
  // The runner runs the mutants owed here and writes what they said into the file (run-review-mutants.cjs).
  const ran = await intentMutants(tree, context);
  const review = owed.parseFor(tree, rel, intent, false, true, context.config, context.whole);
  // Before the tree is hashed: a follow-up goes to a file of the host, which the review binds as its record leaves it.
  const answered = answerNotes(tree, intent, review, reviewFollowUps(context.config));
  const abs = path.join(tree, rel);
  // A recorded file sent back to its reviewer still holds what the last record wrote, written anew here.
  const text = unrecorded(tree, rel);
  const outside = owed.outsideHash(tree, context.config);
  const kept = `${outside === null ? '' : `tree_outside: ${outside}\n`}${context.base_commit ? `base_commit: ${context.base_commit}\n` : ''}`;
  fs.writeFileSync(abs, `${text}${text.endsWith('\n') ? '' : '\n'}tree: ${proofs.scopeHash(tree)}\n${kept}commit: ${commit}\nreviewer: ${reviewer}\n`);
  const paths = [rel, ...answered, ...keepExplained(tree, context.config, [rel], commit)];
  lib.git(tree, ['add', '--', ...paths]);
  lib.git(tree, ['commit', '-q', '-m', `specsmd(${intent}): intent review ${review.verdict}`, '--', ...paths]);
  const result = verdict(tree, context, review, `intent review ${review.verdict}, recorded at ${short(tree, commit)}`);
  return { ...result, out: [...restored, ...ran, ...removeCopies(tree, ['intent']), ...result.out] };
}

/** The call that runs the survivors of a current fix review again. */
const rerunCall = (tree) => `${intentReviewCall(tree)} --rerun survivors`;

/** Refuse `--rerun survivors` for a review that has no survivor to run again, saying why. */
const noRerun = (why) => new RunError(`--rerun survivors runs the surviving mutants of a current fix intent review, and this one ${why}`,
  'BAD_ARGS', 1);

/**
 * The current fix review's survivors run again in a new record of the same review, for a survivor
 * that would now be caught with no change to the code under review. The reviewer's file goes back
 * as it wrote it, and on any refusal the recorded file stays as it was.
 */
async function rerun(tree, context, review, restored) {
  if (review.verdict !== 'fix') throw noRerun('says clean');
  if (!review.survivors.some((mutant) => mutant.find !== undefined)) throw noRerun('holds no surviving mutant with a line to break');
  const abs = path.join(tree, context.rel);
  const recorded = fs.readFileSync(abs, 'utf8');
  reopenIntentReview(tree, context.rel);
  try {
    return await record(tree, { ...context, reviewer: context.reviewer || review.reviewer, base_commit: review.base_commit }, lib.git(tree, ['rev-parse', 'HEAD']), restored, true);
  } catch (error) {
    fs.writeFileSync(abs, recorded);
    throw error;
  }
}

function reviewIntent(options) {
  if (options.rerun !== undefined && options.rerun !== 'survivors') {
    throw new RunError(`--rerun takes survivors, not ${options.rerun}`, 'BAD_ARGS', 1);
  }
  const tree = options.tree || lib.repoRoot(options.cwd);
  const intent = owed.intentFor(tree, options);
  const read = lib.readConfig(tree, options.config);
  // The intent's own base, also on a branch that does not name the intent.
  const own = resolveBase(read, intent, tree);
  const config = foldedOn(read, own);
  // The base this call names past what it takes in: a commit the intent's own base holds is none, and no call names it again.
  const given = options.base && !ownNamed(tree, own, options.base) ? options.base : null;
  if (options.base && !given) caller({ ...options, base: null });
  // Every review call is activity of the tree's merge slot ticket.
  if (mergeSlot(config)) slot.renew(tree);
  const rel = owed.intentReviewPath(tree, intent);
  const context = { intent, config, rel, reviewer: options.reviewer, configFile: options.config };

  // What the reviewer wrote for the owner leaves the file before anything reads it (run-review-explain.cjs).
  takeExplained(tree, config, [rel]);
  const pending = fs.existsSync(path.join(tree, rel)) && lib.gitLines(tree, ['status', '--porcelain', '--', rel]).length > 0;
  if (pending) {
    // The reviewer read this tree as it stands; folding now would bind content it never read.
    const restored = recoverInterrupted(tree);
    const dirty = lib.dirtyPaths(tree).filter((file) => file !== rel);
    if (dirty.length > 0) {
      throw new RunError(afterRecovery(restored,
        'refusing to record the intent review over uncommitted work in ' +
          nameDirt(tree, dirty, ': commit or discard it, then run this command again.')), 'DIRTY');
    }
    if (owed.scanOwed(tree, intent)) return scanRefusal(tree, context, restored);
    const noted = readDispatch(tree, intent);
    const holds = holdsOn(tree, config);
    const sent = noted && printRead(tree, rel, noted, holds);
    if (!sent || !holds(sent)) {
      const dispatched = (sent && sent.head) || null;
      const since = dispatched ? `moved since the dispatch at ${dispatched.slice(0, 7)}` : 'has no dispatch on record';
      const open = [...new Set(dropMoved(tree, rel, noted, holds).map((one) => one.printed))].join(' or ');
      return {
        exit: 3,
        payload: { ok: false, intent, owed: 'dispatch', dispatched },
        out: [...restored, `the code ${since}, so ${rel} reads another tree; nothing recorded`,
          ...(open ? [`the dispatch over ${open} reads the tree as it stands: its reader's file says read: ${open}, and is recorded without another dispatch`] : []),
          `discard the unrecorded ${rel}, then run ${intentReviewCall(tree)} for a fresh dispatch of the delta`],
      };
    }
    // The record binds what its dispatch read, so the base is the one that dispatch was given, whatever this call names.
    const read = { config: onItsBase(config, sent.base), base_commit: sent.base_commit, whole: sent.whole };
    return record(tree, { ...context, ...read }, sent.head, restored, !newRound(tree, rel, sent));
  }

  const restored = gate.refuseDirty(tree);
  const base = given || own;
  context.config = foldedOn(config, base);
  const named = options.base || (options.fold ? own : null);
  const folded = [...restored, ...(named ? gate.foldBase(tree, named) : [])];
  const moved = named ? null : baseAhead(tree, own);
  const stands = [...folded, ...aheadLine(moved)];
  if (owed.scanOwed(tree, intent)) return scanRefusal(tree, context, stands);
  const state = owed.intentReviewState(tree, context.config, intent);
  // A fix review whose every finding is deferred owes its reviewer for the criteria still without a proof (run-review-aside.cjs).
  // One whose finding names a file changed since owes the delta that reads the fix, one whose commit this clone lacks a review, and
  // on a branch that is its own base one read on another base the delta since.
  const current = state.review && owed.reviewCurrent(tree, context.config, state.review) && !state.fixed &&
    !proofOwed(tree, intent, state.review, context.config);
  if (current) {
    if (options.rerun) return rerun(tree, context, state.review, stands);
    const head = `intent review ${state.review.verdict} for the current tree (read at ${state.review.commit.slice(0, 7)})`;
    const said = verdict(tree, context, state.review, `${folded.length ? `${folded[0]}; ` : ''}${head}`);
    const result = { ...said, out: [...aheadLine(moved), ...said.out] };
    if (!state.review.survivors.some((mutant) => mutant.find !== undefined)) return result;
    const call = rerunCall(tree);
    const line = `a survivor whose builder answered without a change to the code under review: run ${call} to run the surviving mutants again`;
    return { ...result, payload: { ...result.payload, rerun: call }, out: [...result.out, line] };
  }
  if (options.rerun) throw noRerun(`is owed: ${state.owed.join('; ')}`);
  if (moved) return foldOwed(tree, context, state.owed, moved, restored);
  const from = heldFrom(tree, state.review && state.review.commit, () => gate.mergeBase(tree, options.base || own));
  return dispatch(tree, context, state.owed, from, folded, state.review ? rel : null, base, given);
}

module.exports = { rerunCall, reviewIntent };
