'use strict';

/**
 * Whether the decision a review asks for stands in the item, asked before a builder of an intent planned under the new
 * rules (run-rules.cjs) goes out.
 *
 * A finding that came back, and one that says a sentence of the plan promises too much (ground `plan`), is answered by a
 * decision and not by one more repair. While that decision lives in a message alone, the next reviewer reads the old
 * promise and finds one more case of it. So it has to stand in the item before a builder starts, in a commit that
 * changes no code: one that changes the code as well was made by a builder, who never edits the ledger.
 *
 * Read from the history and stored nowhere. The record is the last commit that wrote the item's review. Since then a
 * commit whose files all lie in the ledger changed the spec, and the spec shows:
 *   - where the code judges what somebody else wrote: a complete closed form (run-closed-form.cjs) whose Allowed or Else is
 *     another one, or whose table says another outcome for a way in at a place. Where the form is right and the code is not, a
 *     criterion that changed;
 *   - where it judges our own text: a criterion that changed, or such a form that came in.
 *     In either a case more, under Proof or in a row of Edge Cases, is no decision: a kind that came back is not ended by
 *     taking in one more of its forms, and the next reviewer finds the one after it;
 *   - for a finding of ground `plan`: a complete form, or the line that it names, as its reviewer read it, gone from its
 *     file, or a command under its criterion that prints its set (run-derived.cjs). That file may be the brief, whose change then counts as the item's. One that asks where a value is kept
 *     (run-kept.cjs) is answered by the `Kept:` line under its criterion, or by that criterion gone, and by no form.
 */

const path = require('path');

const lib = require('./run-lib.cjs');
const { isWhole, readForm } = require('./run-closed-form.cjs');
const { acceptanceCriteria, unmarked } = require('./run-criterion-marks.cjs');
const { derivedAt, derivesSince } = require('./run-derived.cjs');
const { answers, asksKept, keptAt } = require('./run-kept.cjs');
const { allStruck, causePath, missedOut, planRewritten } = require('./run-review-cause.cjs');
const { previousReview } = require('./run-review-delta.cjs');
const { reviewPath } = require('./run-review-file.cjs');
const { lightSecret } = require('./run-review-ground.cjs');
const { qualityPath } = require('./run-review-quality.cjs');
const { roundStart } = require('./run-review-rounds.cjs');
const { isNew } = require('./run-rules.cjs');

/** The fields of a closed form that hold a decision. */
const DECIDES = ['Allowed', 'Else'];
const NO_CODE = 'in a commit that changes no code: no builder starts before it';
const NO_CASE = '. One case more under Proof or a row of Edge Cases decides nothing';

const specOf = (intentId, itemId) => `${lib.SPECS_DIR}/intents/${intentId}/work-items/${itemId}.md`;
const squash = (text) => text.replace(/\s+/g, ' ').trim();
/** A text as two versions of it are held together: another line break or another capital decides nothing. */
const plain = (text) => squash(text).toLowerCase();
/** A line as two versions of a file are held together: without its bullet and its checkbox, which a tick changes. */
const said = (line) => plain((line || '').replace(/^\s*[-*]\s+(?:\[[ xX]\]\s+)?/, ''));
const textAt = (tree, rev, rel) => {
  const text = lib.git(tree, ['show', `${rev}:${rel}`], { tolerate: true });
  return text === null ? null : text.replace(/\r\n?/g, '\n');
};

/** The findings of both lenses as the record wrote them. A file a reviewer writes anew meanwhile is no record yet. */
const findingsOf = (tree, rels) => rels.flatMap((rel) => {
  const review = previousReview(tree, rel);
  return review && Array.isArray(review.findings) ? review.findings : [];
});

/** Whether a commit since `record` changed `rel` and nothing outside the ledger. */
function changedAlone(tree, record, rel) {
  return lib.gitLines(tree, ['rev-list', `${record}..HEAD`, '--', rel]).some((commit) => {
    const files = lib.gitLines(tree, ['diff-tree', '--no-commit-id', '--name-only', '-r', '--no-renames', commit]);
    return files.includes(rel) && files.every((file) => lib.inLedger(file));
  });
}

/**
 * The commit that wrote the review `rel` on record, or nothing where none did. A reading of the plan alone wrote it anew in
 * the round it found, and undoes no decision made in it, so the record is then the one that opened that round.
 */
const lastRecord = roundStart;

/** What an item promises: its criteria without their marks, where a value of one is kept, and what derives the set of one, in any order. */
const promises = (text) => [...acceptanceCriteria(text).map(unmarked), ...keptAt(text).map((says) => `Kept: ${says}`), ...derivedAt(text).map((command) => `Derived: ${command}`)].map(plain).sort().join('\n');

/** Whether a way in comes out at a place it stood against before as something else. A row or a column more is none: the form got wider (run-dispatch-form.cjs). */
const turned = (before, after) => before.cells.some((cell) => after.cells.some((one) => one.input === cell.input && one.out === cell.out && plain(one.outcome) !== plain(cell.outcome)));

/** Whether the spec `now` holds another decision than it did `then`, both as text. */
function decides(then, now) {
  const [before, after] = [readForm(then), readForm(now)];
  if (after.complete && (DECIDES.some((name) => plain(before.fields[name]) !== plain(after.fields[name])) || turned(before, after))) return true;
  return (after.complete || !after.judges) && promises(then) !== promises(now);
}

/** What an item owes that missed its review too often: nothing but the rewrite of its plan, once its cause lies there (run-review-cause.cjs). */
function rewriteOwed(tree, intentId, item, spec) {
  if (!item.cause || item.cause.fault !== 'plan') return null;
  if (saidAnew(tree, planRewritten(tree, intentId, item.id), spec)) return null;
  return {
    why: `the cause of miss ${item.cause.misses} is the plan, and ${spec} promises what it did`,
    todo: `rewrite the criterion in ${spec} as that cause says, ${squash(item.cause.change)}, ${NO_CODE}`,
  };
}

/**
 * Whether the line a finding names, as its reviewer read it at `commit`, is gone from its file. One that names an empty line
 * asks for any change of that file. A clone that lacks that commit, as after a rebase, holds the same plan at the `record`.
 */
function sentenceGone(tree, [commit, record], { file, line }) {
  const [then, now] = [textAt(tree, commit, file) || textAt(tree, record, file) || '', textAt(tree, 'HEAD', file) || ''];
  const sentence = said(then.split('\n')[Number(line) - 1]);
  return sentence === '' ? plain(then) !== plain(now) : !now.split('\n').some((one) => said(one) === sentence);
}

/** Whether what a finding of the plan names is answered: where it asks for a `Kept:` line, by the criterion it names, and else by its sentence, gone, or by a command that prints its set. */
function isAnswered(tree, revs, finding) {
  const then = textAt(tree, revs[0], finding.file) || textAt(tree, revs[1], finding.file) || '';
  const now = textAt(tree, 'HEAD', finding.file) || '';
  const kept = asksKept(finding) ? answers(then, now, finding) : null;
  return kept === null ? sentenceGone(tree, revs, finding) || derivesSince(then, now, finding.line) : kept;
}

/** Whether the item was decided since the commit `record`: its spec changed alone, and holds another decision than it did there. */
const decidedSince = (tree, record, spec) => changedAlone(tree, record, spec) && decides(...[record, 'HEAD'].map((rev) => textAt(tree, rev, spec) || ''));

/** Whether the spec promises something else than it did at the commit `since`, by the criterion or the decision of a commit that changes no code. */
const saidAnew = (tree, since, spec) => decidedSince(tree, since, spec) ||
  (changedAlone(tree, since, spec) && new Set([since, 'HEAD'].map((rev) => promises(textAt(tree, rev, spec) || ''))).size > 1);

/** Whether this clone was cut off at `record`, so that everything older and everything in it reads as one commit. */
const cutAt = (tree, record) => lib.git(tree, ['rev-parse', '--is-shallow-repository']) === 'true' &&
  lib.git(tree, ['rev-list', '--parents', '-1', record]) === record;

const listed = (names) => [names.slice(0, -1).join(', '), ...names.slice(-1)].filter(Boolean).join(' and ');

/** What the `form` in the item still lacks to be whole, field by field, behind the name of its file, or nothing. */
function lacking(form) {
  if (form.complete) return '';
  const bare = Object.keys(form.entries).filter((name) => !form.entries[name].some(isWhole));
  const empty = form.missing.filter((name) => !bare.includes(name));
  const parts = [['an entry - <name>: <text> under', bare], ['a text under', empty]].filter(([, names]) => names.length > 0);
  return ` (it still lacks ${parts.map(([what, names]) => `${what} ${listed(names)}`).join(', and ')})`;
}

/** What is owed before a builder takes `item`, as `{ why, todo }`, or null. */
function owed(tree, intentId, item) {
  if (!isNew(item) || item.review !== 'fix') return null;
  const spec = specOf(intentId, item.id);
  if (missedOut(item)) return rewriteOwed(tree, intentId, item, spec);
  const rel = reviewPath(intentId, item.id);
  const findings = findingsOf(tree, [rel, qualityPath(intentId, item.id)]);
  const planned = findings.filter((finding) => finding.ground === 'plan').map((finding) => ({ ...finding, file: path.posix.normalize(String(finding.file)) }));
  // One that came back and names the plan is answered as the others of that ground are, and a secret that weighs minor asks for no decision.
  const back = findings.filter((finding) => finding.repeat === 'true' && !lightSecret(finding));
  const repeated = item.review_weight === 'repeat' && !(back.length > 0 && back.every((finding) => finding.ground === 'plan'));
  if (!repeated && planned.length === 0) return null;
  const record = lastRecord(tree, rel);
  if (!record) return null;

  const form = readForm(textAt(tree, 'HEAD', spec) || '');
  const formed = form.complete && changedAlone(tree, record, spec);
  const read = [item.review_commit, record];
  const answered = (finding) => changedAlone(tree, record, finding.file) && isAnswered(tree, read, finding);
  const open = planned.find((finding) => !(formed && !asksKept(finding)) && !answered(finding));
  if (!open && (!repeated || decidedSince(tree, record, spec))) return null;
  if (cutAt(tree, record)) {
    return { why: 'this clone is cut off at the review on record, so nothing tells whether its decision came into the item since', todo: 'run git fetch --unshallow' };
  }
  if (open && asksKept(open)) {
    return {
      why: `a finding says that ${open.file}:${open.line} promises a value at a later moment and not where it is kept`,
      todo: `commit the line Kept: <table>.<column> under that criterion, or a sum over such columns, or say there that the value is absent then and what shows instead, ${NO_CODE}`,
    };
  }
  if (open) {
    return {
      why: `a finding says that ${open.file}:${open.line} promises over a set without an end`,
      todo: `commit what may come out into ## Closed form of ${spec}${lacking(form)}, each entry with its source, or take that sentence out of ${open.file}, ${open.file === spec ? 'or, for a set that the code or the schema holds, put the command that prints it under that criterion, as the line Derived: \`<command>\`, ' : ''}${NO_CODE}`,
    };
  }
  return {
    why: 'a finding repeats an earlier round, and its decision does not stand in the item',
    todo: (form.judges ? `commit what may come out into ## Closed form of ${spec}${lacking(form)}, each entry with its source, ` +
      `${form.complete ? 'under Allowed or Else, or, where the form is right, an acceptance criterion that changed, ' : ''}${NO_CODE}`
      : `commit it into ${spec} as an acceptance criterion that changed, ${NO_CODE}`) + NO_CASE,
  };
}

/** Why no builder takes `item` before the decision its review asks for stands in the plan, and what ends that, or null. */
function decisionOwed(tree, intentId, item) {
  const found = owed(tree, intentId, item);
  return found && `${found.why}: ${found.todo}`;
}

/**
 * Why the next reviewer goes out after the cause of the item though no code changed, or null: it strikes all that the review
 * on record holds, or the plan says since what the code does. Without it the same verdict would stand for good. A plan written
 * anew once more after such a reading asks for the next one.
 */
function causeAnswers(tree, intentId, item) {
  if (!item.cause) return null;
  // The newest record of all: a reading of the plan alone is the answer to the cause as well, though it opens no round.
  const [record] = lib.gitLines(tree, ['log', '-1', '--format=%H', '--', reviewPath(intentId, item.id)], { tolerate: true });
  if (!record) return null;
  const unread = lib.gitLines(tree, ['rev-list', `${record}..HEAD`, '--', causePath(intentId, item.id)]).length > 0;
  if (unread && allStruck(tree, intentId, item)) return `the cause of miss ${item.cause.misses} strikes every finding of the last review`;
  if (item.cause.fault !== 'plan' || !(unread || saidAnew(tree, record, specOf(intentId, item.id))) || decisionOwed(tree, intentId, item)) return null;
  return `the cause of miss ${item.cause.misses} was the plan, which says it anew since the last review`;
}

/** What to commit first, as the next line of the ladder says it behind the oracle's answer, or null. */
function decisionStep(tree, intentId, item) {
  const found = owed(tree, intentId, item);
  return found && found.todo;
}

module.exports = { causeAnswers, decisionOwed, decisionStep };
