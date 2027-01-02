'use strict';

/**
 * The plan-time half of `run.cjs scan`: the cross-check of a captured plan, after the plan lint
 * has passed its form. Its model is Turbo's cross-check: one reader, a fixed list of kinds of
 * problem, a budget of tool calls, and an end.
 *
 * The pass sends one cross-checker per cut of the plan (run-scan-slices.cjs), all in one
 * message, each with the brief and its cut to read in one batch, and one more, or as many as the
 * words of the items ask, where the plan shares a file with another open intent (run-scan-overlap.cjs). A fix round sends one, with
 * the earlier round's findings and the diff of what the repair changed (run-scan-rounds.cjs).
 * Every finding goes back to the planner through a gaps file, because the printout is capped
 * and the file is not. What is still open after the second fix round goes to the planner too, and the
 * `oracle` tier is asked only for a finding it cannot decide, which it returns as an `oracle:` block. No
 * later call dispatches anything.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { heldFollowUps } = require('./run-config-gates.cjs');
const { standardsFor } = require('./run-standards.cjs');
const { planOracleCall, scanCall } = require('./run-call.cjs');
const { NEW_KINDS, NOT_A_FINDING, PLAN_ID, PLAN_KINDS, numbered } = require('./run-scan-file.cjs');
const { planCuts, planItems } = require('./run-scan-slices.cjs');
const { openLines, overlapBrief, overlapCuts, overlapsOf, standingLines } = require('./run-scan-overlap.cjs');
const rounds = require('./run-scan-rounds.cjs');
const { heldItems } = require('./state-holds.cjs');
const { isNew } = require('./run-rules.cjs');

const { RunError } = lib;

/** The tool calls a cross-checker spends on the code: the claims, the reuse check, and a fix round. */
const CALLS = { claims: 12, reuse: 6, fix: 12 };

/** What an item adds to the calls for the claims by its grade, and the most one reader gets. */
const MORE_CLAIMS = { medium: 2, high: 6 };
const MOST_CLAIMS = 48;

/**
 * The calls for the claims of `items`, which grow with their grades: a high item claims more of the code. The calls for
 * reuse do not, since they follow the number of things an item creates.
 */
const claimsFor = (items) => Math.min(MOST_CLAIMS, items.reduce((sum, { complexity }) => sum + (MORE_CLAIMS[complexity] || 0), CALLS.claims));

const RULES = 'grep before you read, line ranges only, never a whole file over 200 lines, no directory walk, ' +
  'never a file read twice. Reading the plan and the rule files above is not counted.';

const SPENT = 'When the budget is spent, stop: write the lines you have proved and leave the rest, ' +
  "which each item's check at its dispatch and its cold review still catch.";

const itemPaths = (items) => items.map((id) => `work-items/${id}.md`).join(', ');
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** One finding as the planner and the next round read it. */
const gapText = (line) => `GAP ${line.id} ${line.kind} ${line.file}:${line.line}: ${line.claim} (proof: ${line.proof})`;

/** Where every GAP line of the last collect is written for the planner. */
const gapsFileOf = (dir) => `${dir}-gaps.txt`;

/** The rule files that apply to the items' `ownership.editable`, for a deviation to name. */
function standardsLine(tree, context, items) {
  const editable = new Set();
  for (const id of items) {
    try {
      const spec = lib.readItemSpec(tree, context.intent, id);
      for (const entry of (spec.manifest && spec.manifest.ownership && spec.manifest.ownership.editable) || []) editable.add(entry);
    } catch (error) {
      // An item whose manifest does not parse is the plan lint's finding, not this check's.
      if (!(error instanceof RunError)) throw error;
    }
  }
  const files = standardsFor(tree, [...editable], { config: context.options.config });
  return `- standards: ${files.length > 0 ? files.join(', ') : 'none listed for these items'}`;
}

/** The pieces entries of a `builds_on` name, as a brief lists them. */
const pieces = (entries) => entries.map(({ path: file, symbol }) => `${file}${symbol ? ` (${symbol})` : ''}`).join(' and ');

/** A line per item that reads what an unmerged intent makes: the tree lacks it, and the item is built once that intent shipped. */
function heldLines(tree, intentId) {
  if (!fs.existsSync(lib.statePath(tree))) return [];
  const ledger = lib.readLedger(tree);
  const intent = ledger.intents.find((entry) => entry.id === intentId);
  const waits = intent ? heldItems(tree, ledger, intent).waits : [];
  return waits.flatMap(({ item, builds }) => [...new Set(builds.map((entry) => entry.intent))].map((id) =>
    `- held: ${itemPaths([item])} waits for intent ${id}, which has not shipped, and reads ${pieces(builds.filter((entry) => entry.intent === id))} of it. ` +
      'That one of these is missing from the tree is no finding.'));
}

/**
 * What each kind takes in besides, for an intent planned under the new rules: plan lint held its items to the form of
 * `input:` and `## Closed form` (run-plan-lint-form.cjs), and only a reader can hold them to the code and to each other.
 * So it is with the cut: which part needs the open input shows in the text alone, and the cap of a file is the host's own.
 */
const ALSO = {
  conflict: ['a sentence of an item, its Description included, that promises more than its ## Closed form.'],
  gap: ["an entry under Allowed or Else of an item's ## Closed form that no acceptance criterion of its own holds.",
    'a criterion whose outcome turns on two or more facts the code combines without its (facts: <fact> = <value> | <value>; ...) mark, or whose mark lacks an input the code reads for it, a stored column, a file ' +
      'or a call, or a value the code or the schema gives one, the absent and the failed one among them.',
    'a fact the plan names that two sources can answer, with no one sentence that says which of them wins and what the fact reads when that one is absent or fails.',
    'a guard on what the code reads or shows that the plan words as a list of what may not, where it owes the closed list of what may.',
    'a criterion that promises a value or a sentence at a later moment than the act that made it, as one that says it again after a second import, a retry, a restart, on another screen or in an export, ' +
      'with no line Kept: under it that names the table and column that keep it, or the sum that gives it from stored rows alone. One that says the value is absent then, and what shows instead, owes none.',
    'a Kept: line that names a column no item writes and the code of today does not fill, or a sum over anything but stored rows.',
    'a closed set in a criterion whose entries all name code or schema, such as the types a value may hold, the columns a reader may touch or the members behind a name, with no line Derived: under it ' +
      'that gives the command that prints the set from them. A set that is a decision, such as what may come out under Allowed of a closed form, is typed with the source of each entry, and owes none.',
    'a Derived: line whose command prints another set than its criterion means, or stops at a name that leads to more members.'],
  open_promise: ['an item whose input: is not only own that holds a part which does not need that input: name the split, and each item that depends on it for that part alone.',
    "an item that adds to a file at the host's line cap with no split item before it, or that splits it and adds to it in one: " +
      "read the cap from the host's rule files or its check."],
  deviation: ['an item whose input: the code contradicts. own says the changed code parses, classifies, cuts, filters or rewrites no text a person or ' +
    'another program wrote, also when that text sits in our own database, and promises nothing over the order of events. ' +
    'Storing or showing such a text as it is counts as own.'],
};

/** The rules the plan's intent runs under, as the ledger gives them; none for a plan no ledger holds. */
function rulesIn(tree, intentId) {
  const intent = fs.existsSync(lib.statePath(tree)) && lib.readLedger(tree).intents.find((entry) => entry.id === intentId);
  return intent ? intent.rules : undefined;
}

/** The question, its `kinds`, and what is no finding. `also` is what a kind takes in besides. */
const askLines = (kinds, also = {}) => [
  `- question ${PLAN_ID}: report each problem as one line, tagged with its kind:`,
  ...kinds.flatMap((kind) => [`- ${kind}: ${PLAN_KINDS[kind]}`, ...(also[kind] || []).map((more) => `- ${kind}, also: ${more}`)]),
  `- not a finding: ${NOT_A_FINDING}`,
];

/** What a reader of the plan is asked, the same for every round: every kind under the new rules, and the five of before for an older intent. */
const kindLines = (rules) => (isNew({ rules }) ? askLines(Object.keys(PLAN_KINDS), ALSO) : askLines(Object.keys(PLAN_KINDS).filter((kind) => !NEW_KINDS.includes(kind))));

/** Where reviews of earlier intents left what the next item on the same facts owes, for a plan under the new rules on a host that keeps such a file. */
function followUpsLine(tree, context) {
  const file = isNew({ rules: rulesIn(tree, context.intent) }) && heldFollowUps(tree, lib.readConfig(tree, context.options.config));
  return file ? [`- follow-ups ${file}: what reviews of earlier intents left for the next item on the same facts. Grep it for the files, columns and calls of your cut. A line that asks for a stronger guard on what an item of it touches is a gap where neither a criterion nor the code of today takes it up.`] : [];
}

/** The brief of one cut. `shared` is what the plan shares with other open intents, or null for an intent of the old rules, which is told nothing of them. */
function passBrief(tree, context, entry, entries, shared) {
  const plan = `${lib.SPECS_DIR}/intents/${context.intent}`;
  const others = entries.filter((other) => other !== entry).flatMap((other) => other.items);
  const claims = shared ? claimsFor(planItems(tree, context.intent).filter((item) => entry.items.includes(item.id))) : CALLS.claims;
  const of = entries.length > 1 ? `, cut ${entries.indexOf(entry) + 1} of ${entries.length}` : '';
  return [
    `# INFERNO cross-check: the pass${of}`,
    '',
    `Check the plan of intent ${context.intent} against itself and the code, and write only the result file. ` +
      'Read the brief and every work item of your cut in one batch before you judge any part of it. ' +
      'The plan lint has passed its form; you check its meaning.',
    '',
    `- tree ${tree}`,
    `- plan ${plan}: its brief.md and the work items of your cut. Nothing is built yet, so read the plan against the live tree.`,
    `- cut: ${itemPaths(entry.items) || 'none: the plan has no work item yet, so check its brief.md'}`,
    ...(others.length > 0
      ? [`- other cuts, which other cross-checkers read: ${itemPaths(others)}. Open one only to check a producer or consumer your cut relies on.`]
      : []),
    ...(shared ? openLines(shared) : []),
    ...heldLines(tree, context.intent),
    standardsLine(tree, context, entry.items),
    ...followUpsLine(tree, context),
    ...kindLines(rulesIn(tree, context.intent)),
    `- budget: at most ${claims} tool calls on the code to check the plan's claims, and ${CALLS.reuse} more for the reuse ` +
      'check: for every command, table, screen, setting or module an item creates, grep for an existing one that fits. ' +
      `${RULES} ${SPENT}`,
    `- result ${entry.result}`,
    '',
  ].join('\n');
}

/** The readers of what the plan shares with other open intents, by their name in the scan's folder: one, or one a cut. */
const OVERLAP_ID = `${PLAN_ID}-overlap`;

/**
 * Those readers' entries. The `items` of one are this plan's alone: the collect holds them against the plan, and one of
 * another intent would read as dropped from it. Its calls grow with the items it reads whole, and a list all items add to asks none.
 */
function overlapEntries(tree, intent, at, overlaps) {
  const cuts = overlapCuts(tree, intent, overlaps);
  const plan = planItems(tree, intent);
  const owning = (files) => plan.filter((item) => files.some(({ items }) => items.includes(item.id)));
  return cuts.map(({ whole, listed }, index) => {
    const many = cuts.length > 1;
    const entry = at(many ? `${OVERLAP_ID}-${index + 1}` : OVERLAP_ID);
    const budget = `- budget: at most ${claimsFor(owning(whole))} tool calls on the code to check what each shared file holds. ${RULES} ${SPENT}`;
    const part = many ? `, part ${index + 1} of ${cuts.length}` : '';
    return {
      ...entry,
      items: owning([...whole, ...listed]).map((item) => item.id),
      text: overlapBrief(tree, intent, entry, { whole, listed }, { kinds: askLines(['overlap']), budget, part }),
    };
  });
}

/** What the round after an overlap is told of the other open intents, and nothing where no earlier finding is one or the intent is of the old rules. */
function overlapStanding(tree, intent, earlier) {
  if (!earlier.some((line) => line.kind === 'overlap') || !isNew({ rules: rulesIn(tree, intent) })) return [];
  return standingLines(tree, intent, overlapsOf(tree, intent));
}

/** The repair as the fix round reads it: a diff per changed file, the added and dropped items. */
function repairLines(changes, round) {
  const lines = [
    ...changes.changed.map((file) => `- changed ${file.rel}: read only the hunks of diff -u ${file.before} ${file.now}`),
    ...changes.added.map((rel) => `- added ${rel}: read it whole`),
    ...changes.dropped.map((rel) => `- dropped ${rel}`),
  ];
  return lines.length > 0 ? lines : [`- changed: no plan file since ${rounds.roundName(round - 1)} read it`];
}

function fixBrief(tree, context, entry, round, earlier, changes) {
  return [
    `# INFERNO cross-check: ${rounds.roundName(round)}`,
    '',
    `The plan of intent ${context.intent} was repaired after ${rounds.roundName(round - 1)} found the earlier findings below. ` +
      'Check each earlier finding and only the parts the repair changed, and write only the result file. ' +
      'Never read the whole plan again: open another part only to check a producer or consumer a changed hunk relies on. ' +
      'Report an earlier finding the repair did not settle as a line again, and a new finding only inside a changed hunk.',
    '',
    `- tree ${tree}`,
    `- plan ${lib.SPECS_DIR}/intents/${context.intent}`,
    ...earlier.map((line) => `- earlier ${gapText(line).slice('GAP '.length)}`),
    ...repairLines(changes, round),
    ...overlapStanding(tree, context.intent, earlier),
    ...heldLines(tree, context.intent),
    standardsLine(tree, context, entry.items),
    ...kindLines(rulesIn(tree, context.intent)),
    `- budget: at most ${CALLS.fix} tool calls on the code. ${RULES} ${SPENT}`,
    `- result ${entry.result}`,
    '',
  ].join('\n');
}

/**
 * The end of the cross-check. The planner closes what is still open as after any round, so a finding with one grounded
 * answer costs no ask, and no round reads that repair: each item's check at its dispatch and its cold review do.
 */
function lastSteps(tree, context) {
  return [
    `resume the planner with every GAP line in ${gapsFileOf(context.dir)} as one message: it repairs each one it can decide, ` +
      'and returns an `oracle:` block for one it cannot',
    `for each block it returns, one at a time: ${planOracleCall(tree, context.intent)}, then spawn the agent and model it prints, ` +
      'and resume the planner with the decision as written',
    'then the plan goes to build',
  ];
}

/**
 * What the next plan-time dispatch sends, as `{ round, entries }` with each entry's brief text,
 * or `{ spent }` with the steps that remain once the pass and both fix rounds are done.
 */
function planDispatch(tree, context) {
  const { intent, dir } = context;
  const done = rounds.readRounds(tree, dir, intent);
  const round = rounds.nextRound(done);
  if (round === null) {
    return {
      spent: {
        exit: 3,
        payload: { ok: false, intent, owed: 'planner', gapsFile: gapsFileOf(dir) },
        out: [
          `the cross-check of ${intent} has had its pass and both fix rounds, so it never checks this plan again`,
          ...lastSteps(tree, context),
          `only an owner who captured this plan anew removes ${rounds.recordFile(dir)} to start over; a repair never does`,
        ],
      },
    };
  }
  const at = (id) => ({ id, question: PLAN_ID, brief: path.join(dir, `${id}.md`), result: path.join(dir, `${id}.yaml`) });
  let entries;
  let beside = [];
  if (round === 1) {
    const cuts = planCuts(tree, intent).map((cut) => cut.items);
    const all = cuts.length > 0 ? cuts : [[]];
    entries = all.map((items, index) => ({ ...at(all.length === 1 ? PLAN_ID : `${PLAN_ID}-${index + 1}`), items }));
    const shared = isNew({ rules: rulesIn(tree, intent) }) ? overlapsOf(tree, intent) : null;
    for (const entry of entries) entry.text = passBrief(tree, context, entry, entries, shared);
    if (shared) beside = overlapEntries(tree, intent, at, shared.overlaps);
    entries.push(...beside);
  } else {
    const entry = { ...at(PLAN_ID), items: planItems(tree, intent).map((item) => item.id) };
    entry.text = fixBrief(tree, context, entry, round, done[done.length - 1].findings, rounds.repairChanges(tree, intent, dir, round));
    entries = [entry];
  }
  rounds.snapshot(tree, intent, dir, round);
  const lead = round === 1
    ? `cross-check of ${intent}: the pass over its whole plan, ${plural(entries.length, 'cross-checker')}` +
      (beside.length > 0 ? `, ${beside.length === 1 ? 'one' : beside.length} of them over what it shares with open intents` : '')
    : `cross-check of ${intent}: ${rounds.roundName(round)}, one cross-checker over the earlier findings and the repair`;
  return { round, entries, lead };
}

/**
 * The collect of a round: a clean one ends the cross-check, a round with findings hands every
 * one to the planner, for the next fix round or, after the last one, for good.
 */
function planCollect(tree, context, sent, results) {
  const { intent, dir } = context;
  const round = Number(sent.round) || 1;
  const gapsFile = gapsFileOf(dir);
  const lines = numbered(results).map((line, index) => ({ ...line, id: `r${round}-${index + 1}` }));
  if (lines.length === 0) {
    fs.rmSync(gapsFile, { force: true });
    rounds.clearRounds(tree, dir);
    return {
      exit: 0,
      payload: { ok: true, intent, gaps: [], round },
      out: [`no finding in the plan of ${intent} after ${rounds.roundName(round)}: it goes to build`],
    };
  }
  const gaps = lines.map(gapText);
  fs.mkdirSync(path.dirname(gapsFile), { recursive: true });
  fs.writeFileSync(gapsFile, `${gaps.join('\n')}\n`);
  rounds.recordRound(tree, dir, intent, round, lines);
  const last = round >= rounds.MAX_ROUNDS;
  const tail = last
    ? [`the cross-check of ${intent} has had its pass and both fix rounds, so the plan is never checked again`, ...lastSteps(tree, context)]
    : [
      `${rounds.roundName(round)} found ${plural(lines.length, 'finding')}: ${rounds.roundName(round + 1)} checks each of them and only what the repair changes`,
      `resume the planner with every GAP line in ${gapsFile} as one message, then run ${scanCall(tree, context.options.plan)} again`,
    ];
  return {
    exit: 2,
    payload: { ok: false, intent, gaps: lines, gapsFile, round, last },
    out: [...lib.capLines(gaps, context.maxLines - tail.length), ...tail],
  };
}

module.exports = { ALSO, CALLS, claimsFor, planCollect, planDispatch, rulesIn };
