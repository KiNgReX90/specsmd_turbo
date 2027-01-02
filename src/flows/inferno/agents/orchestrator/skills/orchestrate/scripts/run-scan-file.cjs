'use strict';

/**
 * The scan's four questions, the result file a scanner writes, and the scan.yaml that
 * `run.cjs scan --collect` records for the intent review.
 *
 * Split from run-scan.cjs because the schema is a contract of its own: the scanner role
 * writes to it, the collect reads it, and the intent review answers every line it records.
 * A line without the command that proves it is refused, because a suspicion nobody can rerun
 * costs the reviewer a search instead of a check.
 *
 * At plan time the cross-check writes the same file, and every line also carries its kind: one
 * of Turbo's five kinds of problem in a plan, or one of the two this flow adds. Every kind blocks
 * the plan: the bound on the rounds, not a kind that never blocks, is what makes the check end.
 */

const fs = require('fs');

const lib = require('./run-lib.cjs');
const { quoted } = require('./run-yaml.cjs');

const { RunError } = lib;

const QUESTIONS = {
  wiring: 'a screen or reader with no producer; a command, table or event with no consumer; ' +
    'a caller of a replaced reader that did not change.',
  contract: 'a command, error variant or event with no test that runs the real producer; ' +
    'a test double that fakes more than network, clock, keys or outages.',
  reread: 'a screen that does not re-read after save, product switch or decision.',
  'live-path': 'a write, OS path, process, network call or restart with no fault-seam or smoke test.',
};
const IDS = Object.keys(QUESTIONS);

/** The plan-time question: the cross-check of the plan's meaning, once the plan lint has passed its form. */
const PLAN_ID = 'cross-check';

/** What a plan-time line can be: Turbo's kinds of problem, in the words of an INFERNO plan, and the two below them. */
const PLAN_KINDS = {
  conflict: 'two items, or an item and the brief, require things that cannot both hold: a field required in one and optional ' +
    'in the other, two error texts for one case, one value changed in two directions.',
  gap: "a success criterion or an edge case no item's criterion or test covers; a step between two items that neither owns; " +
    "a file a change needs outside its item's ownership; an existing test that asserts a value an item changes and is in no " +
    "item's Test Plan; a producer with no consumer, or a consumer with no producer.",
  misreading: 'an item implements a success criterion or a decision of the brief differently from the brief.',
  deviation: 'an item goes against a rule file your brief lists, named with its heading, or reaches outside the intent\'s scope ' +
    'or its own Out of Scope, or builds what another item builds.',
  wrong_assumption: 'an item relies on a symbol, path, column, route or behaviour the code does not have, or has otherwise; ' +
    'or it builds new what already exists and fits, which its Reuse table should have named.',
  open_promise: 'an item whose input: is not only own without a complete ## Closed form; a sentence outside that section with never, ' +
    "nothing or always over a text somebody else writes; a place the code writes such a text to that the form's Out does not name; " +
    'a stored column that can hold such a text that its Input does not name.',
  overlap: 'a file an item owns that an item of another open intent owns or reads, and that goes wrong when the two land in either order: ' +
    "say what this plan's item has to be written for, in its own text, when the other lands first, or what it has to leave when the other waits for this plan. " +
    'Name a depends_on_intents edge, with its builds_on entry, only where an item reads a file or symbol the other creates and the base lacks: ' +
    'a shared file alone is a fold, never an edge.',
};
/** The kinds only an intent planned under the new rules is asked for (run-rules.cjs). A result file may hold any. */
const NEW_KINDS = ['open_promise', 'overlap'];
/** The kinds of a table as a refusal names them: `a, b or c`. */
const kindList = (kinds) => `${Object.keys(kinds).slice(0, -1).join(', ')} or ${Object.keys(kinds).slice(-1)[0]}`;
const KIND_LIST = kindList(PLAN_KINDS);

/** The slice check's question: one item against the tree its predecessors left, just before its build. */
const SLICE_ID = 'slice';

/**
 * What a slice line can be: only what shows once the predecessors landed. A wrong assumption or
 * a rebuilt part goes into the dispatch as a measured fact; a conflict goes to the planner once.
 */
const SLICE_KINDS = {
  wrong_assumption: 'the item relies on a symbol, path or behaviour the tree its predecessors left does not have, or has otherwise.',
  rebuilt: 'the item builds new what a predecessor already built and fits.',
  conflict: 'the item requires what cannot hold beside what a predecessor built: a value, a contract or a file both shape differently, ' +
    'so its spec has to change before it is built.',
};

/** What the cross-check leaves out, because the builder's red-first test and the gate catch it in minutes. */
const NOT_A_FINDING = 'Test plumbing is no finding: a fixture detail, a selector, a line number or a count inside a test. ' +
  'Neither is style, naming or the fix.';

const RESULT_KEYS = ['question', 'lines'];
const LINE_KEYS = ['file', 'line', 'claim', 'proof'];
const SCAN_LINE_KEYS = ['id', 'scanner', ...LINE_KEYS];

const isMap = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function bad(file, id, problem, fix, scanner = id) {
  return new RunError(`${file}: ${problem}. send this back to the ${scanner} scanner, then run ${fix} again.`, 'BAD_SCAN', 2);
}

/**
 * The lines of one scanner's result file, each with the command that proves it. `fix` is the
 * collect command the refusal prints, `scanner` the cut a refusal names when it is not `id`.
 * `kinds` is the table every line's `kind` comes from, `true` for the cross-check's, or none.
 */
function readResult(file, id, fix, scanner = id, kinds = null) {
  const table = kinds === true ? PLAN_KINDS : kinds;
  const plan = Boolean(table);
  const refuse = (problem) => bad(file, id, problem, fix, scanner);
  let doc;
  try {
    doc = lib.parseYaml(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (!(error instanceof RunError)) throw error;
    throw refuse(`cannot read it: ${error.message}`);
  }
  if (!isMap(doc)) throw refuse(`a result is a map of ${RESULT_KEYS.join(', ')}`);
  for (const key of Object.keys(doc)) {
    if (!RESULT_KEYS.includes(key)) throw refuse(`unknown key ${key}: a result holds ${RESULT_KEYS.join(', ')} only`);
  }
  if (doc.question !== id) throw refuse(`question must be ${id}, the question this scanner was sent`);
  const lines = doc.lines === undefined || doc.lines === '' ? [] : doc.lines;
  if (!Array.isArray(lines)) throw refuse('lines must be a list, `lines: []` when nothing is missing');
  const keys = plan ? [...LINE_KEYS, 'kind'] : LINE_KEYS;
  return lines.map((line, index) => {
    const at = `line ${index + 1}`;
    if (!isMap(line)) throw refuse(`${at} must be a map of ${keys.join(', ')}`);
    for (const key of Object.keys(line)) {
      if (!keys.includes(key)) throw refuse(`unknown key ${key} in ${at}: it holds ${keys.join(', ')} only`);
    }
    if (plan && !Object.prototype.hasOwnProperty.call(table, line.kind)) {
      throw refuse(`${at} has kind ${line.kind === undefined ? 'none' : line.kind}: a ${id} line is ${kindList(table)}`);
    }
    for (const key of LINE_KEYS) {
      if (typeof line[key] !== 'string' || line[key].trim() === '') {
        const why = key === 'proof' ? ': every line carries the command that proves it' : '';
        throw refuse(`${at} has no ${key}${why}`);
      }
    }
    const read = { file: line.file, line: line.line, claim: line.claim, proof: line.proof };
    return plan ? { ...read, kind: line.kind } : read;
  });
}

/**
 * Every line of the results, numbered per question. `results` maps a question to its lines,
 * read in the order of the questions, or lists `{ question, lines }` per cut in order, so a
 * question split over cuts numbers on across them and no two lines share an id.
 */
function numbered(results) {
  const entries = Array.isArray(results) ? results : IDS.map((id) => ({ question: id, lines: results[id] }));
  const counts = {};
  const lines = [];
  for (const { question, lines: found } of entries) {
    for (const line of found || []) {
      counts[question] = (counts[question] || 0) + 1;
      lines.push({ id: `${question}-${counts[question]}`, scanner: question, ...line });
    }
  }
  return lines;
}

/** The collected scan: every line numbered per scanner, then the tree and commit it read. */
function renderScan({ intent, range, results, tree, commit }) {
  const lines = numbered(results);
  const out = [`intent: ${intent}`, `range: ${range}`];
  if (lines.length === 0) out.push('lines: []');
  else {
    out.push('lines:');
    for (const line of lines) {
      SCAN_LINE_KEYS.forEach((key, index) => out.push(`${index === 0 ? '  - ' : '    '}${key}: ${quoted(line[key])}`));
    }
  }
  out.push(`tree: ${tree}`, `commit: ${commit}`);
  return { text: `${out.join('\n')}\n`, lines };
}

module.exports = {
  IDS, KIND_LIST, LINE_KEYS, NEW_KINDS, NOT_A_FINDING, PLAN_ID, PLAN_KINDS, QUESTIONS, RESULT_KEYS, SCAN_LINE_KEYS, SLICE_ID, SLICE_KINDS, numbered, readResult,
  renderScan,
};
