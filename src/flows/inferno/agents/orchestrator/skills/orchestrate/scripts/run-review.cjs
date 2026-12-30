'use strict';

/**
 * `run.cjs review --item`: the cold review every item gets before it lands, and the ladder
 * that says who builds the item next.
 *
 * The order per item: the builder returns, the orchestrator commits the item, this step
 * prints the reviewer dispatch lines, one per lens (the contract lens, and the quality lens of
 * run-review-quality.cjs for an item with production code), each reviewer writes its file, and
 * the same step validates them, runs the contract lens's mutants (run-review-mutants.cjs), and
 * records and commits both as one review. A clean review lets `integrate --item` land the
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
const { itemRecordCall, itemReviewCall, realAppCall, recordStartCall, recordWaitCall, verifyItemCall } = require('./run-call.cjs');
const { besideReview, besideVerdict } = require('./run-review-beside.cjs');
const { landLine } = require('./run-release.cjs');
const { realAppPaths } = require('./run-real-app.cjs');
const { beforeReview, proveLines, recordRefusal, redPast, refuseWalking } = require('./run-prove-owed.cjs');
const { filesHash, withoutDependents } = require('./run-review-hash.cjs');
const { recordMutants } = require('./run-record-tree.cjs');
const { acceptanceCriteria } = require('./run-mutant-coverage.cjs');
const { criteriaLines } = require('./run-criterion-says.cjs');
const { dirtyFiles } = require('./run-dirt.cjs');
const { proofTree } = require('./run-state-dir.cjs');
const { listedIn, previousReview } = require('./run-review-delta.cjs');
const { otherItemCommit } = require('./run-sibling.cjs');
const ladder = require('./run-review-ladder.cjs');
const lens = require('./run-review-quality.cjs');
const { changedSince, excusedLine, goneLine, heldFrom, itemFiles, lostCommit, rangeLines, specOwned, splitGone } = require('./run-review-span.cjs');
const { answer, attempted, binds, bound, decidedWhy, listedBy, owedWhy, unreadFiles, unreadWhy } = require('./run-review-answer.cjs');
const { afterRecord, heldRanges, itemStart, readLine, stampOf } = require('./run-review-read.cjs');
const { refuseWarmItem } = require('./run-review-warm.cjs');
const { forkPoint, mixedLine, reviewClaims } = require('./run-review-commits.cjs');
const { caseWordsLines } = require('./run-case-words.cjs');
const { asksAnswer, itemCopy, recordedCopies, sweptLines } = require('./run-review-copy.cjs');
const { resolveBase } = require('./run-base.cjs');
const { proofProblem } = require('./run-settle-proof.cjs');
const { refuseOpenFold } = require('./run-prove-fold.cjs');
const { afterAnswers, givenBy, readBy, toldKeys, toldLines, unreadAnswer } = require('./run-answer-read.cjs');
const { resolvedLines } = require('./run-fold-hand.cjs');
const { readerHandle } = require('./run-describe.cjs');
const { greenLines } = require('./run-green.cjs');
const { explainLines, keepExplained, takeExplained } = require('./run-review-explain.cjs');

const { builtBy, hostActor, nextStep } = ladder;

const { RunError } = lib;

/**
 * The lines that reach the reviewer of a review owed, `subject` naming the item or the intent.
 * Every review is a fresh dispatch: a resumed reviewer carries the context of every round before
 * into the next, and a delta review reads the fix and nothing else. `previous` is the review file
 * a delta review answers, the one at `write`, named so the reviewer reads its findings first; a
 * first review has none. `actor` is `quality` for the quality lens, and `again` says the review has a
 * print since the last record already (readLine).
 */
function reviewerLines(config, subject, previous, body, actor = 'reviewer', again = false) {
  const { agent, model } = hostActor(actor, config);
  return [`dispatch ${agent}${model ? ` model ${model}` : ''} ${subject}`, ...(previous ? [`  previous ${previous}`] : []), ...body, ...readLine(previous, body, again)];
}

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

const short = (tree, ref) => lib.git(tree, ['rev-parse', '--short', ref]);

/** Where the item's work starts (run-review-read.cjs): the intent's fork only for an item no signed dispatch names. */
const startOf = (tree, context) => itemStart(tree, context, () => forkPoint(tree, context.config, context.intent));

/** The real-app check a reviewer runs, on a host that names its real-app helpers. */
function realAppLine(tree, config, range, id = null) {
  return realAppPaths(config, path.join(lib.SPECS_DIR, 'config.yaml')).length > 0 ? [`  real-app ${realAppCall(tree, range, id)}`] : [];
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
 * both to go out in one message, and the lenses printed are noted so the record waits for each.
 */
function owed(tree, context, reason, from, paths) {
  if (context.gather) return { out: [], delta: { context, reason, from, paths, start: startOf(tree, context) } };
  const { intent, item } = context;
  const proof = itemProof(tree, context);
  const { verify, refused } = beforeReview(tree, context, proof);
  if (refused) return refused;
  const lenses = lens.lensesOwed(tree, context, startOf(tree, context));
  const [contract, quality] = lenses.map((one) => lensDispatch(tree, context, one, { from, paths }, proof));
  lens.noteDispatched(tree, intent.id, item.id, lenses, [contract, quality].filter(Boolean).map(({ note }) => note));
  const named = contract.payload.proof;
  const beside = besideReview(tree, context.config);
  return {
    exit: 3, whole: true,
    payload: { ok: false, item: item.id, owed: reason, ...contract.payload, quality: quality ? quality.payload : null, ...(proof.prove ? { prove: proof.prove } : {}) },
    out: [
      `review owed for ${item.id}: ${reason}`,
      ...sweptLines(tree, context.left), ...beside.start,
      ...contract.lines,
      ...(quality ? [...quality.lines, lens.ONE_MESSAGE] : []),
      ...mixedLine(tree, item.id, from, itemFiles(context)),
      ...beside.record,
      `then ${recordStartCall(tree, item.id, Boolean(quality))} records ${quality ? 'both files' : 'it'} as its own process, ` +
        `also while another item's record runs, and ${recordWaitCall(tree, item.id)} blocks on it`,
      ...(named ? [] : [`no proof for ${item.id}, so its reviewer runs the item's tests itself: ${verify} writes one, and review again names it`]),
      ...proveLines(tree, item.id, proof),
    ],
  };
}

function itemProof(tree, context) {
  // Required here, not at the top: run-item-proof loads run-intents, which loads this file.
  const { proofAtHead } = require('./run-item-proof.cjs');
  return proofAtHead(tree, context.intent.id, context.item.id, context.config);
}

/**
 * The dispatch of one lens and its payload. A lens with a file on record reads `span`, the fix,
 * and names that file as its previous one. A first review reads the proof's own diff when one is
 * current, else `span`; the quality lens reading an item for the first time beside a contract
 * delta, as after a review the released flow recorded, reads the whole item from where it starts.
 * Each lens gets a copy of the tree at the range's end to read, break and run in, or the one `copyOf`
 * gives, and the intent tree stands in its `write` line alone (run-review-copy.cjs). `proven` holds the green lines of one print.
 */
function lensDispatch(tree, context, which, span, proof) {
  const { intent, item, config } = context;
  // Before the copy is made: it refuses a host whose writing rules are not there.
  const explain = explainLines(tree, config);
  const quality = which === 'quality';
  const rel = quality ? context.qualityRel : context.rel;
  const { agent, model } = hostActor(quality ? 'quality' : 'reviewer', config);
  const named = proof.state === 'current' ? proof.file : null;
  const previous = item.review && fs.existsSync(path.join(tree, rel)) ? rel : null;
  const own = named && !previous && proof.paths.length > 0;
  const whole = quality && !previous && Boolean(item.review);
  const start = own ? proof.from : whole ? startOf(tree, context) : span.from;
  const range = `${short(tree, start)}..${short(tree, 'HEAD')}`;
  // A path the range deleted is gone, never among the paths the reviewer copies into its files.
  const { paths, gone } = splitGone(tree, start, own ? [...new Set([...proof.paths, ...context.committed])] : whole ? itemFiles(context) : span.paths);
  const specFile = lib.readItemSpec(tree, intent.id, item.id).file;
  const spec = path.relative(tree, specFile);
  const brief = path.join(lib.SPECS_DIR, 'intents', intent.id, 'brief.md');
  const ranged = rangeLines(tree, context, which, range, paths, gone);
  const lines = [
    ...ranged.lines,
    ...goneLine(gone),
    ...resolvedLines(tree, start, resolveBase(config, intent, tree), [...paths, ...itemFiles(context)]),
  ];
  const copy = context.copyOf ? context.copyOf(which) : itemCopy(tree, context, which, start, paths);
  const again = lens.notedRanges(tree, intent.id, item.id).length > 0;
  const proven = greenLines(tree, config, start, copy.dir, item.id, context.proven);
  const payload = { agent, model, describe: readerHandle(tree, intent.id, item.id, agent), green: proven.green, range, previous, paths, paths_file: ranged.file, gone, spec, brief, write: rel, copy: copy.dir };
  const last = [`  describe ${payload.describe}`, copy.line, `  write ${path.join(tree, rel)}`, ...explain];
  const note = (standards) => [which, range, standards, toldKeys(proof), !previous && !again];
  if (quality) {
    const body = lens.qualityBody(tree, context, { ranged: lines, read: paths, spec, brief, last: [...toldLines(proof, start, readBy(tree, intent.id, item.id, which), true), ...proven.lines, ...last] });
    return { note: note(body.standards), payload: { ...payload, standards: body.standards, lint: body.lint }, lines: reviewerLines(config, `item ${item.id}`, previous, body.lines, 'quality', again) };
  }
  return {
    note: note(), payload: { ...payload, proof: named },
    lines: reviewerLines(config, `item ${item.id}`, previous, [
      ...lines,
      ...(named ? [`  proof ${named}`, ...excusedLine(proof), ...redPast(tree, context).map((line) => `  ${line}`)] : []),
      ...toldLines(proof, start, readBy(tree, intent.id, item.id, which)),
      ...proven.lines,
      ...realAppLine(copy.dir || tree, config, range, item.id),
      ...caseWordsLines(tree, resolveBase(config, intent, tree), start),
      `  spec ${spec}`,
      // A first review numbers its mutants and pins by these, and repeats their words (run-criterion-says.cjs).
      ...(item.review ? [] : criteriaLines(acceptanceCriteria(fs.readFileSync(specFile, 'utf8')))),
      `  brief ${brief}`,
      ...last,
    ], 'reviewer', again),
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
  };
}

/**
 * Record the review the lenses wrote, once every lens the dispatch printed has written its file:
 * the contract file under `--reviewer`, the quality file under `--quality-reviewer`. Both are
 * validated before the contract lens's mutants run, and the ledger records their one reading.
 */
async function record(tree, context, ledger) {
  const { intent, item, rel, qualityRel } = context;
  const lenses = context.dispatched;
  const waiting = lens.lensesWaiting(tree, context, {
    start: () => startOf(tree, context),
    dispatch: (which, span) => lensDispatch(tree, { ...context, waits: true }, which, span, itemProof(tree, context)),
  });
  if (waiting) return waiting;
  const both = lenses.includes('quality');
  const call = itemRecordCall(tree, item.id, null, both);
  const reviewer = reviewerId(context.reviewer, call);
  const qualityReviewer = both ? lens.qualityReviewerId(context.qualityReviewer, call) : null;
  const written = parseItemReview(tree, rel, item.id, { recorded: false });
  const quality = both ? lens.parseQualityReview(tree, qualityRel, item.id, { recorded: false }) : null;
  for (const [file, read] of [[rel, written], [qualityRel, quality]]) {
    if (!item.review && read && read.findings.some((finding) => finding.repeat === 'true')) {
      throw bad(file, 'repeat: true marks a kind an earlier round of this item reported, and this is its first review, so drop repeat: true');
    }
  }
  // The runner runs the review's mutants and writes what they said into the file (run-record-tree.cjs),
  // beside every file this record signs.
  const signed = [[rel, reviewer], ...(both ? [[qualityRel, qualityReviewer]] : [])];
  refuseWarmItem(tree, context, signed);
  // The ranges the lenses read, each file's read line held to them before anything runs (run-review-read.cjs).
  const ranges = heldRanges(tree, context, signed.map(([file]) => file));
  const given = givenBy(tree, context, signed.map(([file]) => file));
  // A clean verdict records only over the prove its item owes, asked before a mutant runs.
  const clean = written.verdict === 'clean' && (!quality || quality.verdict === 'clean');
  const refused = clean ? recordRefusal(tree, context, both) : null;
  if (refused) return refused;
  const past = clean ? redPast(tree, context) : [];
  const ran = await recordMutants(tree, { ...context, signs: signed.map(([file]) => file) });
  const review = lens.mergeReviews(parseItemReview(tree, rel, item.id, { recorded: false }),
    quality || lens.readQuality(tree, qualityRel, item.id, { recorded: true }));
  const stamp = stampOf(tree, ranges, review.files);
  const { commit, hash } = stamp;
  // No correction was tried since the fix review on record, so its findings are open still and this one is no miss.
  const untried = item.review === 'fix' && Boolean(item.review_commit) &&
    !attempted(tree, context, listedIn(signed.map(([file]) => previousReview(tree, file)).filter(Boolean)));
  const result = writer.reviewItem({
    file: ledger.file, intent: intent.id, item: item.id, verdict: review.verdict,
    files_hash: hash, tier: (untried && item.review_tier) || builtBy(item), commit, untried,
  });
  for (const [file, id] of signed) {
    const abs = path.join(tree, file);
    // A recorded file sent back to its reviewer still holds what the last record wrote, written anew here.
    const text = withoutRunnerKeys(tree, file, RECORDED_KEYS);
    fs.writeFileSync(abs, `${text}${text.endsWith('\n') ? '' : '\n'}tree: ${hash}\ncommit: ${commit}\nreviewer: ${id}\n`);
  }
  const found = keepExplained(tree, context.config, signed.map(([file]) => file), commit);
  const paths = [path.join(lib.SPECS_DIR, 'state.yaml'), ...signed.map(([file]) => file), ...found];
  lib.git(tree, ['add', '--', ...paths]);
  lib.git(tree, ['commit', '-q', '-m', `specsmd(${intent.id}): review ${item.id} ${review.verdict}`, '--', ...paths]);
  lens.noteDispatched(tree, intent.id, item.id, null, [], given);
  ran.push(...recordedCopies(tree, intent.id, item.id, asksAnswer(ran)));
  const updated = itemOf(lib.readLedger(tree), item.id, { intent: intent.id }).item;
  const head = `review ${item.id} ${review.verdict}, recorded at ${short(tree, commit)} ` +
    `(${result.tier}, ${result.misses} miss${result.misses === 1 ? '' : 'es'})`;
  const verdict = verdictResult(tree, { ...context, item: updated }, review, head);
  return afterAnswers(tree, { ...context, item: updated }, afterRecord(tree, { ...context, item: updated }, stamp, review, { ...verdict, out: [...ran, ...past, ...verdict.out] }));
}

/**
 * The files the pending lens files list. A file that does not parse lists none here; its record
 * reports why.
 */
function pendingFiles(tree, context) {
  const reads = [[context.rel, parseItemReview], [context.qualityRel, lens.parseQualityReview]];
  return [...new Set(reads.filter(([rel]) => context.isPending(rel)).flatMap(([rel, parse]) => {
    try {
      return parse(tree, rel, context.item.id, { recorded: false }).files;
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
      '[--quality-reviewer <agent-id>]', 'BAD_ARGS', 1);
  }
  const tree = options.tree || lib.repoRoot(options.cwd);
  const ledger = lib.readLedger(tree);
  const { intent, item } = itemOf(ledger, options.item, options);
  const rel = reviewPath(intent.id, item.id);
  const qualityRel = lens.qualityPath(intent.id, item.id);
  const config = lib.readConfig(tree, options.config);
  const manifest = lib.readItemSpec(tree, intent.id, item.id).manifest || {};
  const editable = (manifest.ownership && manifest.ownership.editable) || [];
  // What a reviewer wrote for the owner leaves the lens files before anything reads one (run-review-explain.cjs).
  takeExplained(tree, config, [rel, qualityRel]);
  // A lens file is pending once its reviewer wrote it and before the record commits it.
  const isPending = (file) => fs.existsSync(path.join(tree, file)) && lib.gitLines(tree, ['status', '--porcelain', '--', file]).length > 0;
  // The lenses this round waits for: those the dispatch printed, and a quality file written all the same.
  const dispatched = lens.dispatchedLenses(tree, intent.id, item.id);
  if (isPending(qualityRel) && !dispatched.includes('quality')) dispatched.push('quality');
  const context = {
    intent, item, config, rel, qualityRel, editable, isPending, dispatched,
    // A file the item's own commits changed is read too, also where the signed claims give it to a sibling.
    ...reviewClaims(tree, { intent, item, config }),
    reviewer: options.reviewer, qualityReviewer: options.quality_reviewer, configFile: options.config, gather: options.gather, proven: new Map(), left: [],
  };
  if (lens.qualityStands(tree, context) && !unreadAnswer(tree, context)) context.dispatched = ['contract'];

  const exists = fs.existsSync(path.join(tree, rel)) || isPending(qualityRel);
  const pending = isPending(rel) || isPending(qualityRel);
  const current = exists && !pending ? lens.readItemReview(tree, intent.id, item.id, { recorded: true }) : null;

  // Only this item's work has to be committed: another builder may be editing beside it, and
  // another item's reviewer may be running a mutant beside it. A dead run's mutant goes back
  // first, so it never reads as this item's work. A pending review binds every file it lists. Where the
  // item's commit is proven beside this tree, another builder's edit of a listed file is nothing it reads.
  const listed = pending ? pendingFiles(tree, context) : current ? current.files : [];
  const owned = itemFiles(context);
  context.reads = (file) => lib.ownedBy(file, owned) || listed.includes(file);
  const mine = proofTree(tree) !== tree ? (file) => lib.ownedBy(file, owned) : context.reads;
  const restored = recoverInterrupted(tree, { keepLive: (file) => !mine(file) });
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
  if (pending) return context.gather ? { out: [], pending: { both: context.dispatched.includes('quality') } } : record(tree, context, ledger);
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
  if (item.review === 'settled') {
    if (holds && !unread) return settledResult(tree, context, `review ${item.id} settled for the current files (settled at ${short(tree, item.review_commit)})`);
    // The delta reads from the commit the settled review read, so the correction nobody re-read is in it.
    const recorded = previousReview(tree, context.rel);
    const from = heldFrom(tree, recorded ? recorded.commit.trim() : item.review_commit, () => startOf(tree, context));
    return owed(tree, context, unread || 'a file the settled review lists changed since it settled', from,
      [...new Set([...bound(item, current), ...since(from), ...late])]);
  }
  const touched = item.review === 'fix' && item.review_commit ? since(item.review_commit) : late;
  const answered = item.review === 'fix' && touched.length > 0 ? answer(tree, context, current) : null;
  if (answered && !answered.early && !answered.commit && !answered.dispatch) {
    return verdictResult(tree, context, current, `review ${item.id} ${current.verdict}, read at ${short(tree, item.review_commit)}: ` +
      'no correction of its findings since');
  }
  if (holds && touched.length === 0 && !unread) {
    return verdictResult(tree, context, current, `review ${item.id} ${current.verdict} for the current files (read at ${short(tree, item.review_commit)})`);
  }
  const paths = [...new Set([...current.files, ...touched])];
  const from = item.review_commit || startOf(tree, context);
  if (answered && item.review_weight === 'minor') {
    if (answered.early) {
      return owed(tree, context, `${answered.early} changed after its reviewer read it and before its record, so that change corrects no finding`, from, paths);
    }
    if (!answered.commit) return owed(tree, context, 'the item changed since the last review, and its correction round changed nothing', from, paths);
    const unlisted = touched.filter((file) => !listed.includes(file));
    const other = otherItemCommit(tree, item.id, item.review_commit, touched) || decidedWhy(tree, context, touched) || unseen;
    if (other) return owed(tree, context, other, from, paths);
    if (unlisted.length === 0) return settle(tree, context, ledger, current, touched);
    return owed(tree, context, `the correction of the minor findings touches ${unlisted.join(', ')}, which the review does not list`, from, paths);
  }
  return owed(tree, context, unread || 'the item changed since the last review', from, paths);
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
      reviewed = lens.readItemReview(tree, intent.id, id, { recorded: true });
    } catch (error) {
      lines.push(`${id} has no readable review file, run ${command}`);
      continue;
    }
    const context = {
      intent, item, config: lib.readConfig(tree, options.config), editable: specOwned(tree, intent.id, id), qualityRel: lens.qualityPath(intent.id, id),
      get claimed() { return reviewClaims(tree, this).claimed; },
    };
    const why = owedWhy(tree, context, reviewed) || unreadAnswer(tree, context);
    if (why) lines.push(`${id}: ${why}, run ${command}`);
  }
  return lines;
}

module.exports = { ...ladder, itemOf, itemProof, lensDispatch, owedReviews, realAppLine, review, reviewerLines };
