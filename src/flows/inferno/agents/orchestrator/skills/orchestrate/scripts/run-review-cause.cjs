'use strict';

/**
 * Where the fault lies of an item that missed its review four times or more, in an intent planned under the new rules
 * (run-rules.cjs). An item that comes back that often is a fault of the plan, of the approach, of the findings or of the
 * flow, and one more repair, or one more yes from the user, leaves it where it is.
 *
 * From miss LAST_MISS on the ladder (run-review-ladder.cjs) names the actor `cause`: the agent of the oracle role, in a fresh
 * context, asked by `causeAsk` for the cause and not for a repair. It changes nothing but one file of its own,
 * `.specs-inferno/intents/<intent>/causes/<item>.yaml`: `misses`, `fault`, `missed_at`, `proof` and `change`, and where it
 * applies `was_wrong` and `struck`. That folder is no `reviews/`, whose every file reads as the review of an item.
 *
 * `run.cjs cause` records it (`recordCause`): checked, logged in run-cause-log.cjs, committed with the log, and printed as one
 * line for the host's lead. Only a recorded cause for this very count of misses lets a builder go out, and each later miss asks
 * for a new one. The ledger reader puts it on the item (`putCauses`): `cause`, or null beside `cause_problem`, what is wrong
 * with the file, or `cause_written`, that it waits for its record. It never throws there, since every call reads the ledger.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { causeLines, log, logged } = require('./run-cause-log.cjs');
const { recordCauseCall, causeAskCall } = require('./run-call.cjs');
const { LENSES, lensOf, lensPath } = require('./run-review-lenses.cjs');
const { roundsOf } = require('./run-review-rounds.cjs');
const { isNew } = require('./run-rules.cjs');
const { missCount } = require('./state-review.cjs');

const { RunError } = lib;

/** The miss that ends the ladder: from here the item waits for its cause, and in an old intent for the user. */
const LAST_MISS = 4;
const FAULTS = ['plan', 'approach', 'reading', 'flow'];
/** The steps of the flow that could have stopped the item earlier. */
const STEPS = ['planner', 'plan-check', 'builder', 'contract-reviewer', 'quality-reviewer', 'breaker', 'ladder', 'oracle'];
const KEYS = ['misses', 'fault', 'missed_at', 'proof', 'change', 'was_wrong', 'struck'];

const posix = path.posix.join;
const causePath = (intentId, itemId) => posix(lib.SPECS_DIR, 'intents', intentId, 'causes', `${itemId}.yaml`);
const reviewFiles = (intentId, itemId) => LENSES.map((lens) => lensPath(intentId, itemId, lens).split(path.sep).join('/'));

const isMap = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const listOf = (value) => (Array.isArray(value) ? value : []);
const says = (value) => typeof value === 'string' && value.trim() !== '';
const squash = (text) => String(text).replace(/\s+/g, ' ').trim();
const reads = (value) => (says(value) ? value : value === undefined || value === '' ? 'nothing' : 'no text');
const oneOf = (words) => `${words.slice(0, -1).join(', ')} or ${words.at(-1)}`;
/** How a finding names itself, as its `FINDING` line prints it. */
const PLACE = /\S:\d+$/;

/** What is wrong with `missed_at`, of a cause whose proof holds the rounds `rounds`, or null. */
function missedProblem(missed, misses, rounds) {
  if (!isMap(missed)) return `missed_at reads ${reads(missed)}; it is a map of step, why and line, whatever the fault`;
  const { step, why, line, review } = missed;
  const stray = Object.keys(missed).find((key) => !['step', 'why', 'line', 'review'].includes(key));
  if (stray) return `missed_at holds the unknown key ${stray}: it holds step, why and line, and with step: none review in place of line`;
  if (step !== 'none' && !STEPS.includes(step)) return `missed_at step reads ${reads(step)}; it must be ${oneOf([...STEPS, 'none'])}`;
  if (!says(why)) return `missed_at has no why: say why ${step === 'none' ? 'no step could have seen it earlier' : 'that step did not stop it'}`;
  if (step !== 'none') return says(line) ? null : `missed_at has no line: the line of the ${step}'s text or script that let it through`;
  return Number(review) === misses && rounds.includes(misses) ? null : 'missed_at reads step: none without its proof, which is review: ' +
    `${misses}, the last round, whose review found a real fault that no step could have seen earlier, and that round under proof. Never make a cause up: name the step that let it through`;
}

/**
 * What is wrong with a cause file as data, or null, as the text that follows its path. `misses` is the item's count, where its
 * caller knows it, and `second` whether an earlier cause of the item is on record.
 */
function causeProblem(doc, { misses = Number(isMap(doc) && doc.misses), second = false } = {}) {
  if (!isMap(doc)) return `a cause is a map of ${KEYS.slice(0, 5).join(', ')}`;
  const stray = Object.keys(doc).find((key) => !KEYS.includes(key));
  if (stray) return `unknown key ${stray}: a cause holds ${KEYS.join(', ')} only`;
  if (!/^[1-9]\d*$/.test(doc.misses || '') || Number(doc.misses) !== misses) return `misses reads ${reads(doc.misses)}, and the item missed ${misses || 'a number of'} reviews`;
  if (!FAULTS.includes(doc.fault)) return `fault reads ${reads(doc.fault)}; it must be ${oneOf(FAULTS)}`;
  const proof = listOf(doc.proof);
  const at = proof.findIndex((entry) => !isMap(entry) || !['round', 'finding', 'commit'].every((key) => says(entry[key])) || !PLACE.test(entry.finding.trim()));
  if (at >= 0) return `proof entry ${at + 1} must be a map of round, finding and commit, and finding reads as its FINDING line prints it, <label> <file>:<line>`;
  const rounds = proof.map((entry) => Number(entry.round));
  const missed = missedProblem(doc.missed_at, misses, rounds);
  if (missed) return missed;
  if (proof.length === 0) return 'proof is empty: give one entry per round, each with round, finding and commit';
  const lacking = Array.from({ length: misses }, (_, index) => index + 1).find((round) => !rounds.includes(round));
  if (lacking) return `proof has no entry for round ${lacking}: give one per round, each with round, finding and commit`;
  // A review that read a change of the plan alone counted as no miss, and may stand beside the ones that did as round: plan.
  const odd = proof.find(({ round }) => round !== 'plan' && !(Number(round) >= 1 && Number(round) <= misses));
  if (odd) return `proof names round ${odd.round}, and the item missed ${misses} reviews`;
  if (!says(doc.change)) return 'change is empty: say what is done otherwise from here on';
  if (second && !says(doc.was_wrong)) return 'was_wrong is empty: an earlier cause is on record and the item missed again, so say why that one was wrong';
  const struck = listOf(doc.struck);
  if (doc.fault !== 'reading') return doc.struck === undefined ? null : 'struck stands with fault: reading alone';
  return struck.length > 0 && struck.every((entry) => isMap(entry) && says(entry.finding) && says(entry.reason)) ? null
    : 'struck must list with fault: reading each finding that asks what no criterion asks, as a map of finding, as its FINDING line prints it, and reason';
}

/** Whether the item missed its review so often that only a cause opens it: its last one sent it back, and its intent is planned under the new rules. */
const missedOut = (item) => isNew(item) && item.review === 'fix' && item.review_weight !== 'minor' && missCount(item) >= LAST_MISS;

/** The cause file of an item as data, null where there is none. A file that is no YAML is refused like any other wrong one. */
function readCause(tree, intentId, itemId) {
  const rel = causePath(intentId, itemId);
  const file = path.join(tree, rel);
  if (!fs.existsSync(file)) return null;
  try {
    return lib.parseYaml(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (!(error instanceof RunError)) throw error;
    throw refusal(tree, intentId, itemId, error.message.replace(/\.$/, ''));
  }
}

const refusal = (tree, intentId, itemId, problem) => new RunError(`${causePath(intentId, itemId)}: ${problem}. ` +
  `Send this back to the oracle that wrote the file, as a message, then run ${recordCauseCall(tree, itemId, intentId)}`, 'BAD_CAUSE');

/** The causes on record of an item, the oldest first. */
const onRecord = (tree, intentId, itemId) => logged(tree).filter((one) => one.intent === intentId && one.item === itemId);

/** Whether the file stands as its record committed it. */
function committed(tree, rel) {
  const held = lib.git(tree, ['show', `HEAD:${rel}`], { tolerate: true });
  const plain = (text) => text.replace(/\r\n?/g, '\n').trim();
  return held !== null && plain(held) === plain(fs.readFileSync(path.join(tree, rel), 'utf8'));
}

/** Put on each item of `intent` that only a cause opens what its cause file says of this count, as the header tells. */
function putCauses(tree, intent) {
  for (const item of intent.items.filter(missedOut)) {
    const misses = missCount(item);
    item.cause = null;
    try {
      const doc = readCause(tree, intent.id, item.id);
      const causes = onRecord(tree, intent.id, item.id);
      // The file of an earlier miss, as its record left it.
      if (doc === null || (isMap(doc) && Number(doc.misses) < misses && committed(tree, causePath(intent.id, item.id)))) continue;
      const problem = causeProblem(doc, { misses, second: causes.some((one) => one.misses < misses) });
      if (problem) item.cause_problem = refusal(tree, intent.id, item.id, problem).message;
      else if (causes.some((one) => one.misses === misses) && committed(tree, causePath(intent.id, item.id))) item.cause = doc;
      else item.cause_written = true;
    } catch (error) {
      if (!(error instanceof RunError)) throw error;
      item.cause_problem = error.message;
    }
  }
}

/** One finding as its `FINDING` line names it: the label of either lens, its file and its line. */
function findingName(finding) {
  // Required here: run-review-quality.cjs reads the ledger through run-lib.cjs, which loads this file while it reads one.
  const { findingLabel } = require('./run-review-quality.cjs');
  return squash(`${findingLabel(finding)} ${finding.file}:${finding.line}`);
}

/** The findings the item's review files hold at `commit`, by name: the breaker's only in the round it attacked, whose commit its file names. */
function findingsAt(tree, commit, intentId, itemId) {
  let round;
  return reviewFiles(intentId, itemId).flatMap((rel) => {
    const text = lib.git(tree, ['show', `${commit}:${rel}`], { tolerate: true });
    try {
      const doc = text === null ? {} : lib.parseYaml(text);
      if (lensOf(rel) === 'contract') round = doc.commit;
      return lensOf(rel) === 'breaker' && doc.commit !== round ? [] : listOf(doc.findings).filter(isMap).map(findingName);
    } catch (error) {
      if (!(error instanceof RunError)) throw error;
      return [];
    }
  });
}

/** The commits of the item between two records that changed anything outside the ledger: the ones its trailer names, or that touch what it owns. */
function corrections(tree, intentId, itemId, range) {
  const { ownership } = lib.readItemSpec(tree, intentId, itemId).manifest || {};
  const rows = lib.git(tree, ['-c', 'core.quotePath=false', 'log', '--reverse', '--no-merges', '--name-only', '--format=%x01%h%x02%(trailers:key=Item,valueonly,separator=%x2C)%x02', range], { tolerate: true }) || '';
  return rows.split('\x01').filter(Boolean).map((row) => row.split('\x02')).filter(([, named, names]) => {
    const files = names.split('\n').filter((file) => file && !lib.inLedger(file));
    const items = named.split(',').map((id) => id.trim()).filter(Boolean);
    return files.length > 0 && (items.length > 0 ? items.includes(itemId) : files.some((file) => lib.ownedBy(file, (ownership && ownership.editable) || [], tree)));
  }).map(([commit]) => commit);
}

/**
 * The rounds that counted as a miss, oldest first: `round`, the `commit` that recorded its review, and the `corrections` made
 * on it, up to the next record that counted or that left none of its findings but minor ones. Between them each plan reading
 * (run-review-rounds.cjs), as round `plan`: what was made behind it is of the round it read. One that counted as a miss is a
 * round of its own, with `read`.
 */
function missedRounds(tree, intentId, itemId) {
  const records = roundsOf(tree, intentId, itemId).reverse();
  let before = 0;
  return records.flatMap(({ commit, misses, plan }, index) => {
    if (misses === null || misses <= before) return plan ? [{ round: 'plan', commit }] : [];
    before = misses;
    const next = records.slice(index + 1).find((one) => one.misses !== misses || !(one.plan || ['serious', 'repeat'].includes(one.weight)));
    return [{ round: misses, commit, read: plan, corrections: corrections(tree, intentId, itemId, `${commit}..${next ? next.commit : 'HEAD'}`) }];
  });
}

const FAULT_WORDS = 'plan (a criterion can not be met, has no end or contradicts another), approach (the way the code solves it can not hold the criterion), ' +
  'reading (the findings ask what no criterion asks) or flow (the flow itself sends it back)';

/** The lines under the ladder's `next cause`: the whole question for the oracle, and the call that records its answer. `intent` is the intent's id. */
function causeAsk(tree, intent, item) {
  const rel = causePath(intent, item.id);
  const misses = missCount(item);
  const short = (commit) => commit.slice(0, 12);
  const earlier = onRecord(tree, intent, item.id).filter((one) => one.misses < misses).pop();
  const [contract, quality, breaker] = reviewFiles(intent, item.id);
  return [
    `  spec ${posix(lib.SPECS_DIR, 'intents', intent, 'work-items', `${item.id}.md`)}, brief ${posix(lib.SPECS_DIR, 'intents', intent, 'brief.md')}`,
    ...missedRounds(tree, intent, item.id).map(({ round, commit, read, corrections: made }) => (round === 'plan'
      ? `  plan reading, no miss: its review stands at ${short(commit)}, and under proof it goes as round: plan`
      : `  round ${round}${read ? ', which read a change of the plan alone' : ''}: its review stands at ${short(commit)}${made.length > 0 ? `, its corrections are ${made.join(', ')}` : ', and no correction was made on it'}`)),
    `  read each review by git show <commit>:${contract}, and :${quality} where that round has one. Change nothing but the file below`,
    ...(fs.existsSync(path.join(tree, breaker)) ? [`  the first review sent a breaker beside them: git show <commit>:${breaker} holds what broke the item then, each with its test`] : []),
    ...(earlier ? [`  the cause of miss ${earlier.misses} was ${earlier.fault}: ${earlier.change}. The item missed again, so say under was_wrong: why that cause was wrong`] : []),
    `  write ${path.join(tree, rel)}: misses: ${misses}, fault: ${FAULT_WORDS}, and change: what is done otherwise from here on, for a plan what the criterion says instead, ` +
      'for an approach the other way to build it, for the flow the way round. With reading, struck: a list of finding and reason, each finding that goes',
    `  proof: one entry per round, each with round:, finding: as its FINDING line prints it, <label> <file>:<line>, and commit: the one it rests on`,
    `  missed_at: whatever the fault, step: ${oneOf(STEPS)}, the one that should have stopped it before this miss, why: it did not, and line: of that step's text or script that let it through. ` +
      `step: none holds only with review: ${misses}, where the last review found a real fault that no step could have seen earlier. A cause is never made up to fill the field`,
    `  then ${recordCauseCall(tree, item.id, intent)}`,
  ];
}

/** What a cause names that its history does not hold, or null: a finding its round's review did not give, or a commit this clone does not have. */
function unproven(tree, intentId, itemId, doc) {
  const names = new Map(missedRounds(tree, intentId, itemId).map(({ round, commit }) => [round, findingsAt(tree, commit, intentId, itemId)]));
  const unknown = (held, finding) => held.length > 0 && !held.includes(squash(finding));
  for (const [index, { round, finding, commit }] of doc.proof.entries()) {
    const held = names.get(Number(round)) || [];
    if (unknown(held, finding)) return `proof entry ${index + 1} names the finding ${finding}, and that round's review gave ${held.join('; ')}`;
    if (lib.git(tree, ['cat-file', '-e', `${commit}^{commit}`], { tolerate: true }) === null) return `proof entry ${index + 1} names the commit ${commit}, which this clone does not hold`;
  }
  // What is struck is what stands now: a plan reading since the miss may have found more, or let one go.
  const last = findingsAt(tree, 'HEAD', intentId, itemId);
  const stray = listOf(doc.struck).find(({ finding }) => unknown(last, finding));
  return stray ? `struck names the finding ${stray.finding}, and the last review gave ${last.join('; ')}` : null;
}

const CAUSE_USAGE = 'usage: node run.cjs cause --item <id> --tree <dir> [--intent <id>]';

/**
 * `run.cjs cause`: record the cause the oracle wrote. It logs and commits it with nothing else beside, and prints it for the
 * host's lead. The same cause recorded again logs nothing anew and prints its line once more.
 */
function recordCause(options) {
  if (!options.item) throw new RunError(CAUSE_USAGE, 'BAD_ARGS', 1);
  const tree = options.tree || lib.repoRoot(options.cwd);
  const ledger = lib.readLedger(tree);
  const intent = options.intent ? lib.findIntent(ledger, options.intent) : ledger.intents.find((one) => one.items.some((item) => item.id === options.item));
  const item = intent && intent.items.find((one) => one.id === options.item);
  if (!item) throw new RunError(`work item not found in the live ledger: ${options.item}`, 'ITEM_NOT_FOUND');
  const misses = missCount(item);
  if (!isNew(intent)) throw new RunError(`${item.id} is of an intent planned before causes were asked for: at miss ${LAST_MISS} it goes to the user`, 'NO_CAUSE_OWED');
  if (!missedOut(item)) throw new RunError(`${item.id} waits for no cause: it missed ${misses} reviews, and one is asked for from miss ${LAST_MISS} on, when the last review sent it back`, 'NO_CAUSE_OWED');
  const rel = causePath(intent.id, item.id);
  const doc = readCause(tree, intent.id, item.id);
  if (doc === null) throw new RunError(`there is no ${rel}: log the ask by ${causeAskCall(tree, intent.id, item.id)}, and the oracle writes it`, 'BAD_CAUSE');
  const second = onRecord(tree, intent.id, item.id).some((one) => one.misses < misses);
  const problem = causeProblem(doc, { misses, second }) || unproven(tree, intent.id, item.id, doc);
  if (problem) throw refusal(tree, intent.id, item.id, problem);
  require('./run-prove-fold.cjs').refuseOpenFold(tree, recordCauseCall(tree, item.id, intent.id));

  const { step } = doc.missed_at;
  const files = [rel, ...log(tree, { intent: intent.id, item: item.id, misses, fault: doc.fault, step, change: doc.change })];
  lib.git(tree, ['add', '--', ...files]);
  if (lib.gitLines(tree, ['status', '--porcelain', '--', ...files]).length > 0) {
    lib.git(tree, ['commit', '-q', '-m', `specsmd(${intent.id}): cause of miss ${misses} of ${item.id}, ${doc.fault}`, '--', ...files]);
  }
  const updated = lib.findIntent(lib.readLedger(tree), intent.id).items.find((one) => one.id === item.id);
  const { lines } = require('./run-review-ladder.cjs').nextStep(tree, intent.id, updated, lib.readConfig(tree, options.config));
  return {
    exit: 0,
    payload: { ok: true, intent: intent.id, item: item.id, misses, fault: doc.fault, missed_at: step, change: squash(doc.change) },
    out: [
      `CAUSE ${intent.id} ${item.id} misses ${misses} fault ${doc.fault} missed_at ${step}`,
      '  hand this line to the host\'s lead in this same turn: it goes to whoever owns the flow for this host',
      ...lines,
    ],
  };
}

/** The last commit that recorded the plan as the item's fault, or null. What the spec says since is a promise made anew (run-dispatch-form.cjs, run-review-decided.cjs). */
function planRewritten(tree, intentId, itemId) {
  const rel = causePath(intentId, itemId);
  return lib.gitLines(tree, ['log', '--format=%H', '--', rel], { tolerate: true })
    .find((commit) => /^fault:\s*["']?plan\b/m.test(lib.git(tree, ['show', `${commit}:${rel}`], { tolerate: true }) || '')) || null;
}

/** One line per finding the cause of `item` strikes, for its builder and for the next reviewer of it. */
const struckLines = (item) => listOf(item.cause && item.cause.struck).map(({ finding, reason }) => `struck ${squash(finding)}: ${squash(reason)}`);

/** The same lines for the reader of the next round, under what they ask of it, or none. */
function struckNote(item) {
  const lines = struckLines(item);
  return lines.length === 0 ? [] : [`  the cause of miss ${item.cause.misses} strikes what no criterion asks: give a finding below again only where a criterion asks for it`, ...lines.map((line) => `  ${line}`)];
}

/** Whether the cause of `item` strikes `finding`, as one that asks what no criterion asks. */
const isStruck = (item, finding) => listOf(item.cause && item.cause.struck).some((entry) => squash(entry.finding) === findingName(finding));

/**
 * Whether `review` gives again nothing but what the cause of `item` strikes. Its reader was told to only where a criterion
 * asks for it, so the cause was wrong: the round is a miss, as no builder takes a struck finding and nothing else would move.
 */
const struckAgain = (item, review) => review.survivors.length === 0 && review.findings.length > 0 && review.findings.every((finding) => isStruck(item, finding));

/** Whether the cause strikes everything the review on record holds, so that no builder has a thing to do. */
function allStruck(tree, intentId, item) {
  const gone = listOf(item.cause && item.cause.struck).map(({ finding }) => squash(finding));
  if (gone.length === 0) return false;
  const reviews = reviewFiles(intentId, item.id).map((rel) => lib.git(tree, ['show', `HEAD:${rel}`], { tolerate: true })).filter(Boolean).map((text) => lib.parseYaml(text));
  return reviews.every((review) => listOf(review.survivors).length === 0) && findingsAt(tree, 'HEAD', intentId, item.id).every((name) => gone.includes(name));
}

module.exports = {
  FAULTS, LAST_MISS, STEPS, allStruck, causeAsk, causeLines, causePath, causeProblem, isStruck, missedOut, planRewritten, putCauses, readCause, recordCause, struckLines,
  struckAgain, struckNote,
};
