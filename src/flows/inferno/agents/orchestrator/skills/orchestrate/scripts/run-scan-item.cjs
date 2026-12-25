'use strict';

/**
 * The slice check, `run.cjs scan --item <id>`: one cross-checker over one work item, just
 * before its dispatch, against the tree its predecessors left. The plan's cross-check read the
 * item before any predecessor landed, so it could not check a claim about code a predecessor
 * had yet to build. `probes` reruns the measurements the planner wrote down; this reads the
 * claims nobody measured.
 *
 * It may run from the moment frontier prints the item `ready`: every predecessor's work is then in HEAD,
 * landed or only committed (run-release.cjs), and no builder's edit is in what it reads. Before that it
 * would read a tree without the code it is asked about, and it never runs again.
 *
 * Only an item with a `depends_on` predecessor gets one, or with a `builds_on` entry, whose piece another
 * intent made after the plan was read (state-holds.cjs): for the others the plan's cross-check
 * read the tree they build on, and the plan lint keeps a sibling with no path between them off
 * their files. It runs once, with no rounds. A wrong assumption or a rebuilt part goes into the
 * dispatch as the measured fact, the way a `drift` line does, and nothing waits on it. A
 * conflict means the spec has to change first, so it goes to the planner, once: the next call
 * for that item dispatches nothing, and the item is built on its repaired spec.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const gate = require('./run-gate.cjs');
const { resolveBase } = require('./run-intents.cjs');
const { integrateAgainCall, itemScanCall } = require('./run-call.cjs');
const { NOT_A_FINDING, SLICE_ID, SLICE_KINDS } = require('./run-scan-file.cjs');
const { entriesOf, shippedIn, waitsOn } = require('./state-holds.cjs');

const { RunError } = lib;

/** The tool calls the slice check spends on the code: one item's claims, so fewer than a cut's. */
const CALLS = 8;

/** Where a collected slice check is kept, so the item gets it once, and the line of an item that gets none. */
const doneFile = (dir) => `${dir}-done.txt`;

function keep(dir, text) {
  fs.mkdirSync(path.dirname(doneFile(dir)), { recursive: true });
  fs.writeFileSync(doneFile(dir), `${text}\n`);
}

/** How the line of an item with no predecessor starts, and whether the kept `lines` hold it. */
const noneFor = (id) => `${id} has no predecessor in `;
const saysNone = (lines, id) => lines.some((line) => line.startsWith(noneFor(id)));

/**
 * The lines kept at `dir` for item `id`, or null while its slice check is owed: none ran, or the one
 * kept says the item has no predecessor and it reads what another item made now, as `before` holds any.
 */
function sliceReceipt(dir, id, before) {
  if (!fs.existsSync(doneFile(dir))) return null;
  const lines = fs.readFileSync(doneFile(dir), 'utf8').split('\n').filter(Boolean);
  return before.length > 0 && saysNone(lines, id) ? null : lines;
}

const sliceText = (line) => `SLICE ${line.id} ${line.kind} ${line.file}:${line.line}: ${line.claim} (proof: ${line.proof})`;

/** The item's predecessors inside its intent, from its spec's `depends_on`. */
function predecessors(tree, intent, id) {
  const spec = lib.readItemSpec(tree, intent, id);
  const depends = spec.frontmatter && Array.isArray(spec.frontmatter.depends_on) ? spec.frontmatter.depends_on.map(String) : [];
  return depends.filter((other) => {
    try {
      lib.readItemSpec(tree, intent, other);
      return true;
    } catch (error) {
      if (error instanceof RunError) return false;
      throw error;
    }
  });
}

/** What an item reads that another item made: its predecessors, and the entries of its `builds_on`. */
function readsOf(tree, intent, id) {
  const builds = entriesOf(lib.readItemSpec(tree, intent, id).manifest || {});
  const before = predecessors(tree, intent, id);
  return { before, builds, all: [...before, ...builds] };
}

/** Refuse the one check of an item whose piece the tree lacks: it would read a tree without the code it is asked about. */
function refuseEarly(tree, intent, id, builds) {
  const waits = [...new Set(waitsOn({ builds_on: builds }, shippedIn(lib.readLedger(tree))).map((entry) => entry.intent))];
  if (waits.length === 0) return;
  const [names, has, makes] = [waits.join(' and '), waits.length > 1 ? 'have' : 'has', waits.length > 1 ? 'intents' : 'intent'];
  throw new RunError(`refusing the slice check of ${id}: it reads what ${makes} ${names} ${waits.length > 1 ? 'make' : 'makes'}, which ${has} not shipped, and it runs once. ` +
    `Once ${names} ${has} shipped, run ${integrateAgainCall(tree, [])} to fold the base in, then ${itemScanCall(tree, id)}`, 'WAITING');
}

/** The brief's line on the pieces of other intents: they came in with the base, so the range of this intent does not hold them. */
const buildsLine = (builds, base) => `- builds on: ${builds.map(({ intent, item, path: file, symbol }) =>
  `${file}${symbol ? ` (${symbol})` : ''} of ${intent}${item ? `/${item}` : ''}`).join(', ')}. They came in with the base, so ` +
  `git diff ${base}..HEAD does not show them: read them where they stand`;

function briefText(tree, context, entry, { before, builds }, base) {
  const { intent, options } = context;
  return [
    `# INFERNO slice check: ${options.item}`,
    '',
    `Check one work item of intent ${intent} against the tree ${before.length > 0 ? 'its predecessors left' : 'it builds on'}, just before its build, and write only the ` +
      `result file. The plan's cross-check read this item before any ${before.length > 0 ? 'of them landed' : 'piece named below stood there'}: look only for what shows now.`,
    '',
    `- tree ${tree}`,
    `- item ${lib.SPECS_DIR}/intents/${intent}/work-items/${options.item}.md: read it whole`,
    ...(before.length > 0 ? [`- predecessors: ${before.map((id) => `work-items/${id}.md`).join(', ')}, landed in git diff ${base}..HEAD: ` +
      "read only the hunks the item's claims touch"] : []),
    ...(builds.length > 0 ? [buildsLine(builds, base)] : []),
    `- question ${SLICE_ID}: report each problem as one line, tagged with its kind:`,
    ...Object.entries(SLICE_KINDS).map(([kind, what]) => `- ${kind}: ${what}`),
    `- not a finding: ${NOT_A_FINDING} Nor is anything the plan's cross-check could already see.`,
    `- budget: at most ${CALLS} tool calls on the code: grep before you read, line ranges only, never a whole file over 200 lines, ` +
      'no directory walk, never a file read twice. Reading the item is not counted. When the budget is spent, stop: write the ' +
      "lines you have proved and leave the rest to the item's cold review.",
    `- result ${entry.result}`,
    '',
  ].join('\n');
}

/**
 * What the slice check sends, `{ entries, lead }`, or `{ done }` when the item gets none: no
 * predecessor and no piece of another intent, or a check already collected.
 */
function itemDispatch(tree, context) {
  const { intent, options, dir } = context;
  const id = options.item;
  const done = (out) => ({ done: { exit: 0, payload: { ok: true, intent, item: id, owed: null }, out } });
  const reads = readsOf(tree, intent, id);
  const { before, builds } = reads;
  const kept = sliceReceipt(dir, id, before);
  if (kept && !saysNone(kept, id)) {
    return done([`the slice check of ${id} ran once, and its lines are in ${doneFile(dir)}: it never runs again, so dispatch ${id}`]);
  }
  if (reads.all.length === 0) {
    const line = `${noneFor(id)}${intent}: the plan's cross-check read the tree it builds on, so dispatch it`;
    keep(dir, line);
    return done([line]);
  }
  refuseEarly(tree, intent, id, builds);
  const base = lib.git(tree, ['rev-parse', '--short', gate.mergeBase(tree, resolveBase(context.config, null, tree))]);
  const entry = { id: SLICE_ID, question: SLICE_ID, items: [id], brief: path.join(dir, `${SLICE_ID}.md`), result: path.join(dir, `${SLICE_ID}.yaml`) };
  entry.text = briefText(tree, context, entry, reads, base);
  const made = builds.length > 0 ? `with what ${[...new Set(builds.map((one) => one.intent))].join(', ')} made` : '';
  const left = before.length > 0 ? `${before.join(', ')} left` : '';
  return { entries: [entry], lead: `slice check of ${id} against the tree ${[left, made].filter(Boolean).join(', ')}` };
}

/** The collect: every line for the dispatch, a conflict for the planner once, and the check kept as run. */
function itemCollect(tree, context, results) {
  const { intent, options, dir } = context;
  const id = options.item;
  const lines = results.flatMap((result) => result.lines).map((line, index) => ({ ...line, id: `s-${index + 1}` }));
  const slices = lines.map(sliceText);
  keep(dir, slices.length > 0 ? slices.join('\n') : 'no finding');
  if (lines.length === 0) {
    return { exit: 0, payload: { ok: true, intent, item: id, lines: [] }, out: [`no finding in the slice check of ${id}: dispatch it`] };
  }
  const conflicts = lines.filter((line) => line.kind === 'conflict');
  const tail = [
    `paste each SLICE line into the dispatch of ${id} as the measured fact that replaced the plan's assumption`,
    ...(conflicts.length > 0
      ? [`send every conflict SLICE line to the planner once, as one message, and dispatch ${id} on its repaired spec with no second slice check`]
      : []),
  ];
  return {
    exit: conflicts.length > 0 ? 2 : 0,
    payload: { ok: conflicts.length === 0, intent, item: id, lines, conflicts: conflicts.length, file: doneFile(dir) },
    out: [...lib.capLines(slices, context.maxLines - tail.length), ...tail],
  };
}

module.exports = { CALLS, itemCollect, itemDispatch, readsOf, sliceReceipt };
