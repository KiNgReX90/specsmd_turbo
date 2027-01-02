'use strict';

/**
 * `run.cjs review --item`: the cold review every item gets before it lands, and the ladder
 * that says who builds the item next.
 *
 * The order per item: the builder returns, the orchestrator commits the item, this step
 * prints the reviewer dispatch lines (run-review-dispatch.cjs), one per lens (the contract lens, and the quality lens of
 * run-review-quality.cjs for an item with production code), and at its first review the breaker (run-review-breaker.cjs), each
 * writes its file, and
 * the same step validates them, runs the contract lens's mutants (run-review-mutants.cjs), and
 * records and commits them as one review. A clean review lets `integrate --item` land the
 * item. The integrate checks run beside the reviewers (run-review-beside.cjs). A fix review goes back to the builder the ladder names (run-review-ladder.cjs), and the
 * next review reads only what changed since. A fix review whose findings are all minor gets no
 * second review: once the warm builder's correction, made after the record, stays inside the files
 * it lists or its findings name and verify-item proved it, this step records the item `settled` and
 * integrate lands it. Until the item itself changed or a builder answered, a fix review prints its
 * findings again and no delta (run-review-answer.cjs).
 *
 * The review binds the files it lists, never the whole tree: items build in parallel in one
 * worktree, and another item's commit must not void this one's review. A commit of the item itself
 * on a file of its own that the review does not list owes the delta too.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const writer = require('./state-transition.cjs');
const { afterRecovery, recoverInterrupted } = require('./run-mutate.cjs');
const { RECORDED_KEYS, bad, parseItemReview, reviewPath, reviewerId, withoutRunnerKeys } = require('./run-review-file.cjs');
const { REINSTALL, completedBeforeReviewRule, reviewLands, reviewRuleSince } = require('./state-review.cjs');
const { itemRecordCall, itemReviewCall, owedRunsCall, recordStartCall, recordWaitCall, verifyItemCall } = require('./run-call.cjs');
const { besideReview, besideVerdict } = require('./run-review-beside.cjs');
const { landLine } = require('./run-release.cjs');
const { refuseUnplanted, sweepOwed } = require('./run-correction.cjs');
const { setAside } = require('./run-red-range.cjs');
const { beforeReview, proveLines, recordRefusal, redPast, refuseWalking } = require('./run-prove-owed.cjs');
const { filesHash, withoutDependents } = require('./run-review-hash.cjs');
const { recordMutants } = require('./run-record-tree.cjs');
const { dirtyFiles } = require('./run-dirt.cjs');
const { proofTree } = require('./run-state-dir.cjs');
const { listedIn, previousReview } = require('./run-review-delta.cjs');
const { otherItemCommit } = require('./run-sibling.cjs');
const ladder = require('./run-review-ladder.cjs');
const lens = require('./run-review-quality.cjs');
const { breakerId, breakerPath, parseBreaker, refuseRewritten, stillOpen, testLines, untaken, withAttacks } = require('./run-review-breaker.cjs');
const { fileOf, filesOf } = require('./run-review-lenses.cjs');
const { changedSince, heldFrom, itemFiles, lostCommit, specOwned } = require('./run-review-span.cjs');
const { answer, attempted, binds, bound, decidedWhy, listedBy, owedWhy, planReading, unreadFiles, unreadWhy } = require('./run-review-answer.cjs');
const { afterRecord, heldRanges, stampOf } = require('./run-review-read.cjs');
const { refuseWarmItem } = require('./run-review-warm.cjs');
const { mixedLine, reviewClaims } = require('./run-review-commits.cjs');
const { asksAnswer, recordedCopies, sweptLines } = require('./run-review-copy.cjs');
const { causeAnswers } = require('./run-review-decided.cjs');
const { struckAgain } = require('./run-review-cause.cjs');
const { handOnly } = require('./run-review-fold.cjs');
const { changedFiles, itemProof, lensDispatch, realAppLine, reviewerLines, short, startOf } = require('./run-review-dispatch.cjs');
const { joinParts, lensDispatches, partwise, readerNames, readersOf, sentTogether } = require('./run-review-parts.cjs');
const { itemRoom } = require('./run-review-room.cjs');
const { proofProblem } = require('./run-settle-proof.cjs');
const { refuseOpenFold } = require('./run-prove-fold.cjs');
const { afterAnswers, givenBy, unreadAnswer } = require('./run-answer-read.cjs');
const { keepExplained, takeExplained } = require('./run-review-explain.cjs');
const { checkNotes, keepNotes, takeNotes } = require('./run-review-notes.cjs');
const { openRuns } = require('./run-owed-runs.cjs');
const { takeOwed } = require('./run-owed-find.cjs');
const { runsRefusal } = require('./run-owed-say.cjs');
const { isNew } = require('./run-rules.cjs');

const { builtBy, nextStep } = ladder;

const { RunError } = lib;

function itemOf(ledger, id, options) {
  const intent = options.intent
    ? lib.findIntent(ledger, options.intent)
    : ledger.intents.find((entry) => entry.items.some((item) => item.id === id));
  const item = intent && intent.items.find((entry) => entry.id === id);
  if (!item) throw new RunError(`work item not found in the live ledger: ${id}`, 'ITEM_NOT_FOUND');
  if (writer.isDeferred(item.status)) {
    throw new RunError(`${id} is deferred out of ${intent.id}: it owes no review and no integrate, and nothing lands for it`, 'ITEM_DEFERRED');
  }
  return { intent, item };
}

/**
 * The review owed, from `from` to HEAD. After a recorded review `from` is the commit it read, so
 * the range is the fix, and the dispatch names that review as the previous one.
 *
 * The dispatch names the proof verify-item wrote only when it was taken over the item as HEAD
 * holds it (run-item-proof.cjs), and a first review then reads the range and paths of the proof's
 * own diff. A proof of an older state is never named: the review waits on the verify-item call
 * that writes a current one. With no proof, as on a tree the released flow verified, the
 * dispatch goes out without the line and its reviewer runs the item's tests itself. An item that owes
 * a real-app prove waits on a proof, and not on the prove, which its clean record owes (run-prove-owed.cjs).
 *
 * An item with production code gets the quality lens's dispatch beside the contract lens's,
 * and its first review in an intent under the new rules the breaker's beside both, all to go out in one
 * message, and the lenses printed are noted so the record waits for each. A large item gets more readers per
 * lens, a part of the change each (run-review-parts.cjs).
 */
function owed(tree, context, reason, from, paths) {
  if (context.gather) return { out: [], delta: { context, reason, from, paths, start: startOf(tree, context) } };
  const { intent, item } = context;
  const unswept = sweepOwed(tree, context);
  if (unswept) return unswept;
  const proof = itemProof(tree, context);
  const { verify, refused } = beforeReview(tree, context, proof);
  if (refused) return refused;
  const lenses = lens.lensesOwed(tree, context, startOf(tree, context));
  const room = itemRoom(tree, context, readerNames(tree, context, lenses, { from, paths }, proof), itemReviewCall(tree, item.id));
  if (room) return room;
  const sent = lensDispatches(tree, context, lenses, { from, paths }, proof);
  const [contract, quality, breaker] = sent;
  lens.noteDispatched(tree, intent.id, item.id, lenses, sent.map(({ note }) => note));
  const named = contract.payload.proof;
  const beside = besideReview(tree, context.config, isNew(intent));
  return {
    exit: 3, whole: true,
    payload: { ok: false, item: item.id, owed: reason, ...contract.payload, quality: quality ? quality.payload : null, ...(breaker ? { breaker: breaker.payload } : {}), ...(proof.prove ? { prove: proof.prove } : {}) },
    out: [
      `review owed for ${item.id}: ${reason}`,
      ...sweptLines(tree, context.left), ...beside.start,
      ...sent.flatMap(({ lines }) => lines),
      ...sentTogether(sent, lenses),
      ...mixedLine(tree, item.id, from, itemFiles(context)),
      ...beside.record,
      `then ${recordStartCall(tree, item.id, lenses)} records ${filesOf(lenses)} as its own process, ` +
        `also while another item's record runs, and ${recordWaitCall(tree, item.id)} blocks on it`,
      ...(named ? [] : [`no proof for ${item.id}, so its reviewer runs the item's tests itself: ${verify} writes one, and review again names it`]),
      ...proveLines(tree, item.id, proof),
    ],
  };
}

/** The verdict of a review on record under `head`, its last `closing` lines saying what comes next. */
function verdictResult(tree, context, review, head) {
  const { item, config } = context;
  const out = [head];
  if (review.verdict === 'clean') {
    out.push(...besideVerdict(tree, item.review_commit, 'clean'), landLine(tree, context.intent, item.id));
    return { exit: 0, payload: { ok: true, item: item.id, verdict: 'clean' }, out, closing: 1 };
  }
  for (const finding of review.findings) {
    out.push(`FINDING ${lens.findingLabel(finding)} ${finding.file}:${finding.line}: ${finding.evidence}. fix: ${finding.fix}`);
    if (finding.oracle === 'true') {
      out.push(`ORACLE ${finding.id}: the item's own criterion asks to break ${finding.rule}, so the oracle decides it before the builder takes it`);
    }
  }
  const tests = testLines(context.breakerRel, review.findings);
  out.push(...tests);
  // A survivor the runner ran is told once, as its finding; a released flow's survivor has none.
  const told = (mutant) => review.findings.some((finding) => finding.mutant === mutant.criterion);
  for (const mutant of review.survivors.filter((one) => !told(one))) out.push(`MUTANT ${mutant.criterion} survived: ${mutant.test}`);
  const { next, lines } = nextStep(tree, context.intent.id, item, config);
  out.push(...besideVerdict(tree, item.review_commit, 'fix'), ...lines);
  return {
    exit: 2,
    payload: { ok: false, item: item.id, verdict: 'fix', findings: review.findings, survivors: review.survivors, next },
    out,
    closing: lines.length,
    // A cut would take the end of the question an oracle is given, and a test of the breaker, which hands all back at once.
    whole: next.actor === 'cause' || tests.length > 0,
  };
}

/**
 * Record the review the lenses wrote, once every lens the dispatch printed has written its file:
 * the contract file under `--reviewer`, the quality file under `--quality-reviewer`, the breaker's under `--breaker`. All are
 * validated before the contract lens's mutants run, and the ledger records their one reading. What the breaker found at the
 * first review stays in it until the contract reader is told of it, its file of the new commit then too. The notes
 * beside the findings go into a file of their own in the same commit (run-review-notes.cjs).
 */
async function record(tree, context, ledger) {
  const { intent, item, rel, qualityRel, breakerRel } = context;
  const { rules } = item;
  const lenses = context.dispatched;
  // What the review on record lists, whose files a reader may have written anew since.
  const handed = () => {
    const files = listedIn([rel, qualityRel].map((file) => previousReview(tree, file)).filter(Boolean));
    return handOnly(tree, { ...context, files, late: unreadFiles(tree, context, files) });
  };
  const waiting = lens.lensesWaiting(tree, context, {
    start: () => startOf(tree, context),
    dispatch: (which, span) => lensDispatch(tree, { ...context, waits: true, hand: handed() }, which, span, itemProof(tree, context)),
  });
  if (waiting) return waiting;
  const call = itemRecordCall(tree, item.id, null, lenses);
  const ids = {
    contract: () => reviewerId(context.reviewer, call, readersOf(tree, context, 'contract')),
    quality: () => lens.qualityReviewerId(context.qualityReviewer, call, readersOf(tree, context, 'quality')),
    breaker: () => breakerId(context.breaker, call),
  };
  // Beside every file this record signs stands the id it is recorded under.
  const signed = lenses.map((one) => [fileOf(context, one), ids[one]()]);
  const written = parseItemReview(tree, rel, item.id, { recorded: false, rules });
  const quality = lenses.includes('quality') ? lens.parseQualityReview(tree, qualityRel, item.id, { recorded: false, rules }) : null;
  const attacked = lenses.includes('breaker') ? parseBreaker(tree, breakerRel, item.id, { recorded: false, rules }) : null;
  for (const [file, read] of [[rel, written], [qualityRel, quality]]) {
    if (!item.review && read && read.findings.some((finding) => finding.repeat === 'true')) {
      throw bad(file, 'repeat: true marks a kind an earlier round of this item reported, and this is its first review, so drop repeat: true');
    }
  }
  // Asked before the ledger counts this review: a file of notes that does not read refuses it, and each try would count again.
  if (isNew(item)) checkNotes(tree, intent.id, item.id);
  refuseWarmItem(tree, context, signed);
  // The ranges the lenses read, each file's read line held to them before anything runs (run-review-read.cjs).
  const ranges = heldRanges(tree, context, signed.map(([file]) => file));
  const given = givenBy(tree, context, signed.map(([file]) => file));
  // No correction was tried since the fix review on record, so its findings are open still and this one is no miss. Under
  // the new rules a change of the plan alone is none, and its reading is told as what it is.
  const asked = listedIn(signed.map(([file]) => previousReview(tree, file)).filter(Boolean));
  const same = item.review === 'fix' && Boolean(item.review_commit) && !attempted(tree, context, asked);
  const open = attacked ? null : stillOpen(tree, context, ranges, same);
  const attacks = attacked || open;
  // A clean verdict records only over the prove its item owes and the runs its closed set waits on, asked before a mutant runs.
  const clean = [written, quality, attacks].every((read) => !read || read.verdict === 'clean');
  if (written.verdict === 'clean') refuseUnplanted(tree, context, written.mutants);
  const refused = clean ? recordRefusal(tree, context, lenses) || runsRefusal(tree, context, lenses) : null;
  if (refused) return refused;
  const past = clean ? redPast(tree, context) : [];
  // The runner runs the review's mutants and writes what they said into the file (run-record-tree.cjs).
  const ran = await recordMutants(tree, { ...context, signs: signed.map(([file]) => file) });
  const review = withAttacks(lens.mergeReviews(parseItemReview(tree, rel, item.id, { recorded: false, rules }),
    quality || lens.readQuality(tree, qualityRel, item.id, { recorded: true, rules }), rules), attacks);
  const stamp = stampOf(tree, ranges, review.files);
  const { commit, hash } = stamp;
  const untried = same && !struckAgain(item, review);
  const plan = untried && isNew(item) && review.verdict === 'fix' && planReading(tree, context, asked);
  const result = writer.reviewItem({
    file: ledger.file, intent: intent.id, item: item.id, verdict: review.verdict,
    files_hash: hash, tier: (untried && item.review_tier) || builtBy(item), commit, untried, plan, attacks: Boolean(attacks),
  });
  if (isNew(item)) takeNotes(tree, intent.id, item.id, signed.map(([file]) => file), commit);
  const stamped = [...signed, ...(open ? [[breakerRel, open.reviewer]] : [])];
  for (const [file, id] of stamped) {
    const abs = path.join(tree, file);
    // A recorded file sent back to its reviewer still holds what the last record wrote, written anew here.
    const text = withoutRunnerKeys(tree, file, RECORDED_KEYS);
    fs.writeFileSync(abs, `${text}${text.endsWith('\n') ? '' : '\n'}tree: ${hash}\ncommit: ${commit}\nreviewer: ${id}\n`);
  }
  const found = keepExplained(tree, context.config, signed.map(([file]) => file), commit);
  const notes = isNew(item) ? keepNotes(tree, intent.id, item.id) : { paths: [], out: [] };
  const paths = [path.join(lib.SPECS_DIR, 'state.yaml'), ...stamped.map(([file]) => file), ...found, ...notes.paths];
  lib.git(tree, ['add', '--', ...paths]);
  lib.git(tree, ['commit', '-q', '-m', `specsmd(${intent.id}): review ${item.id} ${review.verdict}`, '--', ...paths]);
  lens.noteDispatched(tree, intent.id, item.id, null, [], given);
  ran.push(...recordedCopies(tree, intent.id, item.id, asksAnswer(ran)));
  const updated = itemOf(lib.readLedger(tree), item.id, { intent: intent.id }).item;
  const head = `review ${item.id} ${review.verdict}, recorded at ${short(tree, commit)} ` +
    `(${result.tier}, ${result.misses} miss${result.misses === 1 ? '' : 'es'})${!plan ? '' : result.counted ? `, reading ${result.plan_readings} that left the plan open, so it counts as a miss` : ', plan reading, no miss'}`;
  const verdict = verdictResult(tree, { ...context, item: updated }, review, head);
  return afterAnswers(tree, { ...context, item: updated }, afterRecord(tree, { ...context, item: updated }, stamp, review, { ...verdict, out: [...ran, ...past, ...notes.out, ...verdict.out] }));
}

/**
 * The files the pending lens files list. A file that does not parse lists none here; its record
 * reports why.
 */
function pendingFiles(tree, context) {
  const reads = [[context.rel, parseItemReview], [context.qualityRel, lens.parseQualityReview]];
  return [...new Set(reads.filter(([rel]) => context.isPending(rel)).flatMap(([rel, parse]) => {
    try {
      return parse(tree, rel, context.item.id, { recorded: false, rules: context.item.rules }).files;
    } catch (error) {
      if (error instanceof RunError) return [];
      throw error;
    }
  }))];
}

// The step itself. Every call first puts back a killed mutate's leftover and refuses this item's uncommitted work.
// With `gather` (run-review-items.cjs) it says what the item owes, and prints and writes none of it.
function review(options) {
  if (!options.item) {
    throw new RunError('usage: node run.cjs review --item <id> --tree <dir> [--intent <id>] [--reviewer <agent-id>] ' +
      '[--quality-reviewer <agent-id>] [--breaker <agent-id>]', 'BAD_ARGS', 1);
  }
  const tree = options.tree || lib.repoRoot(options.cwd);
  const ledger = lib.readLedger(tree);
  const { intent, item } = itemOf(ledger, options.item, options);
  const rel = reviewPath(intent.id, item.id);
  const qualityRel = lens.qualityPath(intent.id, item.id);
  const breakerRel = breakerPath(intent.id, item.id);
  const config = lib.readConfig(tree, options.config);
  const manifest = lib.readItemSpec(tree, intent.id, item.id).manifest || {};
  const editable = (manifest.ownership && manifest.ownership.editable) || [];
  const aside = setAside(tree, { intent, item }, { contract: rel, quality: qualityRel, breaker: breakerRel });
  // What the readers of parts of a lens wrote becomes the one file of that lens before anything asks for it. What the item claims takes a walk over its commits, and only a closed-list test asks it here.
  const parts = { intent, item, config, rel, qualityRel, breakerRel, editable, get claimed() { return reviewClaims(tree, this).claimed; } };
  const parted = joinParts(tree, Object.assign(parts, { reviewer: options.reviewer, qualityReviewer: options.quality_reviewer, gather: options.gather }), options.held);
  if (parted) return { ...parted, out: [...aside, ...parted.out] };
  // A finding on a line that waits on a run is a note (run-owed-find.cjs), and needs no explanation.
  takeOwed(tree, { intent, item }, [rel, qualityRel, breakerRel]);
  // What a reviewer wrote for the owner leaves the lens files before anything reads one (run-review-explain.cjs).
  takeExplained(tree, config, [rel, qualityRel, breakerRel]);
  // A lens file is pending once its reviewer wrote it and before the record commits it.
  const isPending = (file) => fs.existsSync(path.join(tree, file)) && lib.gitLines(tree, ['status', '--porcelain', '--', file]).length > 0;
  // The lenses this round waits for: those the dispatch printed, and a quality file or, at the first review, a breaker's written all the same.
  const dispatched = lens.dispatchedLenses(tree, intent.id, item.id);
  if (isPending(qualityRel) && !dispatched.includes('quality')) dispatched.push('quality');
  const attacked = isNew(item) && isPending(breakerRel);
  if (attacked && !dispatched.includes('breaker')) {
    if (item.review) refuseRewritten(tree, { item, breakerRel }, itemReviewCall(tree, item.id));
    dispatched.push('breaker');
  }
  const context = {
    intent, item, config, rel, qualityRel, breakerRel, editable, isPending, dispatched,
    // A file the item's own commits changed is read too, also where the signed claims give it to a sibling.
    ...reviewClaims(tree, { intent, item, config }),
    reviewer: options.reviewer, qualityReviewer: options.quality_reviewer, breaker: options.breaker, configFile: options.config, gather: options.gather, proven: new Map(), left: [],
  };
  if (lens.qualityStands(tree, context) && !unreadAnswer(tree, context)) context.dispatched = ['contract'];

  const exists = fs.existsSync(path.join(tree, rel)) || isPending(qualityRel) || attacked;
  const pending = isPending(rel) || isPending(qualityRel) || attacked;
  const current = exists && !pending ? lens.readItemReview(tree, intent.id, item.id, { recorded: true, rules: item.rules }) : null;

  // Only this item's work has to be committed: another builder may be editing beside it, and
  // another item's reviewer may be running a mutant beside it. A dead run's mutant goes back
  // first, so it never reads as this item's work. A pending review binds every file it lists. Where the
  // item's commit is proven beside this tree, another builder's edit of a listed file is nothing it reads.
  const listed = pending ? pendingFiles(tree, context) : current ? current.files : [];
  const owned = itemFiles(context);
  context.reads = (file) => lib.ownedBy(file, owned) || listed.includes(file);
  const mine = proofTree(tree) !== tree ? (file) => lib.ownedBy(file, owned) : context.reads;
  const restored = [...aside, ...recoverInterrupted(tree, { keepLive: (file) => !mine(file) })];
  const dirty = dirtyFiles(tree).filter(mine);
  if (dirty.length > 0) {
    throw new RunError(afterRecovery(restored,
      `refusing to review ${item.id} over uncommitted work in ${dirty.slice(0, 5).join(', ')}: ` +
        'commit the item first, then run this command again.'), 'DIRTY');
  }

  const result = step(tree, context, { ledger, exists, pending, current });
  const done = (value) => ({ ...value, out: [...restored, ...value.out] });
  return result && typeof result.then === 'function' ? result.then(done) : done(result);
}

/**
 * Dispatch line when no review exists, record when one is written, the verdict when current, and
 * the settle of a minor-only fix whose correction stayed inside the files that review lists.
 */
function step(tree, context, { ledger, exists, pending, current }) {
  const { intent, item, config } = context;
  if (!exists) return owed(tree, context, 'no review yet', startOf(tree, context), itemFiles(context));
  if (pending) return context.gather ? { out: [], pending: { lenses: context.dispatched } } : record(tree, context, ledger);
  const lost = lostCommit(tree, item.review_commit);
  if (lost) return owed(tree, context, lost, startOf(tree, context), [...new Set([...listedBy(current), ...itemFiles(context)])]);
  // A fix review is owed again by any commit on the item's own paths, a granted one too, not only on
  // the files it lists or its findings name: the usual answer to "this criterion has no test" is a new file.
  const listed = listedBy(current);
  const since = (from) => withoutDependents(tree, context, from, changedSince(tree, context, from, listed));
  const holds = Boolean(item.review) && binds(tree, context, current);
  const late = reviewLands(item.review) ? unreadFiles(tree, context, bound(item, current)) : [];
  const unseen = unreadAnswer(tree, context);
  const unread = holds && late.length > 0 ? unreadWhy(late, 'the last review') : holds && reviewLands(item.review) ? unseen : null;
  // Once the item landed only a new record of it asks for the runs of its closed set.
  const unrun = () => (writer.isComplete(item.status) ? null : runsRefusal(tree, context));
  if (item.review === 'settled') {
    if (holds && !unread) return unrun() || settledResult(tree, context, `review ${item.id} settled for the current files (settled at ${short(tree, item.review_commit)})`);
    // The delta reads from the commit the settled review read, so the correction nobody re-read is in it.
    const recorded = previousReview(tree, context.rel);
    const from = heldFrom(tree, recorded ? recorded.commit.trim() : item.review_commit, () => startOf(tree, context));
    return owed(tree, context, unread || 'a file the settled review lists changed since it settled', from,
      [...new Set([...bound(item, current), ...since(from), ...late])]);
  }
  const touched = item.review === 'fix' && item.review_commit ? since(item.review_commit) : late;
  const answered = item.review === 'fix' && touched.length > 0 ? answer(tree, context, current) : null;
  const caused = causeAnswers(tree, intent.id, item);
  if (!caused && answered && !answered.early && !answered.commit && !answered.dispatch) {
    return verdictResult(tree, context, current, `review ${item.id} ${current.verdict}, read at ${short(tree, item.review_commit)}: ` +
      'no correction of its findings since');
  }
  if (holds && touched.length === 0 && !unread && !caused) {
    return (current.verdict === 'clean' && unrun()) || verdictResult(tree, context, current, `review ${item.id} ${current.verdict} for the current files (read at ${short(tree, item.review_commit)})`);
  }
  const paths = [...new Set([...current.files, ...touched])];
  const from = item.review_commit || startOf(tree, context);
  if (answered && item.review_weight === 'minor') {
    if (answered.early) {
      return owed(tree, context, `${answered.early} changed after its reviewer read it and before its record, so that change corrects no finding`, from, paths);
    }
    if (!answered.commit) return owed(tree, context, 'the item changed since the last review, and its correction round changed nothing', from, paths);
    const unlisted = touched.filter((file) => !listed.includes(file));
    const other = otherItemCommit(tree, item.id, item.review_commit, touched) || decidedWhy(tree, context, touched) || unseen || leftOut(tree, context, current);
    if (other) return owed(tree, context, other, from, paths);
    if (unlisted.length === 0) return settle(tree, context, ledger, current, touched);
    return owed(tree, context, `the correction of the minor findings touches ${unlisted.join(', ')}, which the review does not list`, from, paths);
  }
  // Where folds a hand resolved are all that took a clean review away, its delta reads those resolutions alone.
  const hand = handOnly(tree, { ...context, files: current.files, late });
  return owed(tree, { ...context, hand }, unread || caused || 'the item changed since the last review', from, paths);
}

/** Why a minor-only fix does not settle that left out a test of the breaker, or null: a settle sends no reader, so nobody else would see it. */
function leftOut(tree, context, current) {
  const ids = untaken(tree, current.findings, changedFiles(tree, context));
  return ids.length === 0 ? null : `the correction leaves out the breaker's test of ${ids.join(', ')}, or wrote it anew`;
}

function settledResult(tree, { intent, item }, head) {
  return { exit: 0, payload: { ok: true, item: item.id, verdict: 'settled' }, out: [head, landLine(tree, intent, item.id)] };
}

/**
 * Settle a minor-only fix: the correction stayed inside the files the review lists or its findings
 * name, so no second review reads it. It needs verify-item's proof of the corrected state (run-settle-proof.cjs). The ledger
 * records `settled` at HEAD under the hash of those files, and the intent review is told the range.
 */
function settle(tree, context, ledger, current, touched) {
  if (context.gather) return { out: [], settles: true };
  const unswept = sweepOwed(tree, context);
  if (unswept) return unswept;
  const { intent, item } = context;
  // Its commit is by path, which git refuses in an open merge, and the ledger would be written by then.
  refuseOpenFold(tree, itemReviewCall(tree, item.id));
  const unproven = proofProblem(tree, context, touched);
  if (unproven) {
    const { problem, items } = unproven;
    refuseWalking(tree, item.id, itemReviewCall(tree, item.id));
    return {
      exit: 3,
      payload: { ok: false, item: item.id, owed: 'proof', problem },
      out: [
        `settle owed for ${item.id}: every finding was minor and the correction stays inside the files the review lists, but ${problem}`,
        `run ${verifyItemCall(tree, items)}, then ${itemReviewCall(tree, item.id)} again`,
      ],
    };
  }
  const unrun = runsRefusal(tree, context);
  if (unrun) return unrun;
  const commit = lib.git(tree, ['rev-parse', 'HEAD']);
  writer.reviewItem({
    file: ledger.file, intent: intent.id, item: item.id, verdict: 'settled', files_hash: filesHash(tree, bound({ review: 'settled' }, current), 'HEAD'), tier: builtBy(item), commit,
  });
  const state = path.join(lib.SPECS_DIR, 'state.yaml');
  lib.git(tree, ['add', '--', state]);
  lib.git(tree, ['commit', '-q', '-m', `specsmd(${intent.id}): review ${item.id} settled`, '--', state]);
  const head = `review ${item.id} settled at ${short(tree, commit)}: the warm builder corrected every minor finding inside ` +
    `${touched.join(', ')}, the files the review lists, so no second review reads it`;
  return settledResult(tree, context, head);
}

/**
 * The items of one landing whose review is neither clean nor settled for their files as they
 * stand. integrate checks every id with this before it folds or writes anything.
 */
function owedReviews(tree, ledger, ids, options) {
  const lines = [];
  const since = reviewRuleSince(tree);
  for (const id of ids) {
    const { intent, item } = itemOf(ledger, id, options);
    const complete = writer.isComplete(item.status);
    if (complete && completedBeforeReviewRule(item.completed_at, since)) continue;
    const command = `${itemReviewCall(tree, id)}${complete && since === null ? `. ${REINSTALL}` : ''}`;
    if (!reviewLands(item.review)) {
      lines.push(`${id} ${item.review === 'fix' ? 'has a fix review' : 'has no clean review'}, run ${command}`);
      continue;
    }
    let reviewed;
    try {
      // A recorded review keeps a path that left the tree, which reads as stale below.
      reviewed = lens.readItemReview(tree, intent.id, id, { recorded: true, rules: item.rules });
    } catch (error) {
      lines.push(`${id} has no readable review file, run ${command}`);
      continue;
    }
    const context = {
      intent, item, config: lib.readConfig(tree, options.config), editable: specOwned(tree, intent.id, id), qualityRel: lens.qualityPath(intent.id, id),
      get claimed() { return reviewClaims(tree, this).claimed; },
    };
    const why = owedWhy(tree, context, reviewed) || unreadAnswer(tree, context);
    const open = why || complete ? [] : openRuns(tree, intent, item);
    if (why) lines.push(`${id}: ${why}, run ${command}`);
    else if (open.length > 0) lines.push(`${id}: ${open.length > 1 ? `${open.length} lines of its closed set have` : 'a line of its closed set has'} no run that stands, run ${owedRunsCall(tree, id)}`);
  }
  return lines;
}

module.exports = { ...ladder, itemOf, itemProof, lensDispatch, owedReviews, realAppLine, review: partwise(review), reviewerLines };
