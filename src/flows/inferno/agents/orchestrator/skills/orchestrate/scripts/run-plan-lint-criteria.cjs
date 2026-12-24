'use strict';

/**
 * The plan lint's checks of one open item's acceptance criteria (run-plan-lint.cjs), each on the
 * criterion's own line:
 *   - it carries a code span. The planner text says a criterion names its test file, case id or
 *     command and the value it must show. A code span is what a script can tell apart: whether it
 *     names a path, a case id or a command, and whether the prose around it states a value, only
 *     a reader can judge, so the lint holds it to no more;
 *   - a line that ends in a gate mark, `(gate: <name>)`, names its command there, and the name is
 *     one the config's verification block holds (run-criterion-marks.cjs). A line that ends in
 *     `(proof: external)` needs no code span either: the intent review names its evidence and the
 *     check of it. A line neither fits is told where a one-time measurement goes;
 *   - it claims something. A line that ends in a colon leads the lines under it, and is counted as
 *     a criterion no mutant, pin or mark can hold; taking it out later renumbers the ones after it;
 *   - `(after ship)` is a success criterion's mark alone (run-after-ship.cjs).
 * The config is read only for a criterion that carries a gate mark.
 */

const { gateHeld, gateMark, proofMark } = require('./run-criterion-marks.cjs');
const { NEAR } = require('./run-after-ship.cjs');

/** The contents of every code span on a line, single or double backticks. */
const codeSpans = (line) => [...line.matchAll(/(`+)(.+?)\1/g)].map((match) => match[2].trim());

/** A line that leads the ones under it: it ends in a colon, inside emphasis or not. */
const LEAD_IN = /:[*_]*$/;

/** Where a criterion no proof kind fits goes when it is a one-time measurement, such as a count on a named commit. */
const ONCE = '; a one-time measurement goes to the brief, as a success criterion the intent review proves external with an evidence file, ' +
  'or its item criterion ends in (proof: external)';
const UNHELD = "which the config's verification block does not hold: name a command of verification.finalize or verification.integrate, " +
  `verbatim or as its rest after verification.session.match, or a lane the config sets as verification.<lane>${ONCE}`;

/** What is wrong with the form of one criterion, or null: what it says after `acceptance criterion <n>`. */
function formProblem(criterion, configOf) {
  const mark = gateMark(criterion);
  if (mark !== null) return gateHeld(configOf(), mark) ? null : `is marked (gate: ${mark}), ${UNHELD}`;
  if (LEAD_IN.test(criterion)) {
    return 'ends in a colon and claims nothing: write it as a sentence above the list, or give it the claim of the lines it leads';
  }
  if (codeSpans(criterion).length > 0 || proofMark(criterion) === 'external') return null;
  return `names no test file, case id or command in a code span${ONCE}`;
}

/** The findings on an item's acceptance criteria, in their order; `configOf` reads the config the step runs with. */
function criterionFindings(criteria, configOf) {
  return criteria.flatMap((criterion, index) => [
    NEAR.test(criterion) && 'is marked (after ship), which only a success criterion of the brief carries: an item is proven before the merge',
    formProblem(criterion, configOf),
  ].filter(Boolean).map((problem) => `acceptance criterion ${index + 1} ${problem}`));
}

module.exports = { codeSpans, criterionFindings };
