'use strict';

/**
 * The plan lint's checks of one open item's acceptance criteria (run-plan-lint.cjs), each on the
 * criterion's own line:
 *   - it carries a code span. The planner text says a criterion names its test file, case id or
 *     command and the value it must show. A code span is what a script can tell apart: whether it
 *     names a path, a case id or a command, and whether the prose around it states a value, only
 *     a reader can judge, so the lint holds it to no more;
 *   - a line that ends in a gate mark, `(gate: <name>)`, names its command there, and the name is
 *     one the config's verification block holds (run-criterion-marks.cjs), and never beside a count
 *     that command does not run (run-criterion-count.cjs). A line that ends in
 *     `(proof: external)` needs no code span either: the intent review names its evidence and the
 *     check of it. A line neither fits is told where a one-time measurement goes;
 *   - a gate mark or a proof mark it holds is one the runner reads: a mark that does not end its line,
 *     but for the full stop of its sentence, counts for nothing (run-criterion-marks.cjs unread);
 *   - it claims something. A line that ends in a colon leads the lines under it, and is counted as
 *     a criterion no mutant, pin or mark can hold; taking it out later renumbers the ones after it;
 *   - it is no look. A line whose code span names a picture, and which names no test path of the
 *     item's manifest and no case id, is decided by a reader's eye: no mutant, pin or gate reads a
 *     still. A gate mark or a proof mark says what proves it instead;
 *   - `(after ship)` is a success criterion's mark alone (run-after-ship.cjs).
 * Whether a lane walks the cases of a criterion marked for it is asked in run-plan-lint-walks.cjs.
 * The config is read only for a criterion that carries a gate mark or names a picture and no test.
 */

const path = require('path');

const lib = require('./run-lib.cjs');
const { gateHeld, gateMark, proofMark, unreadFindings } = require('./run-criterion-marks.cjs');
const { codeSpans, countCheck, unrunCount } = require('./run-criterion-count.cjs');
const { NEAR } = require('./run-after-ship.cjs');
const { testPaths } = require('./run-review-pins.cjs');
const { casesConfig } = require('./run-cases.cjs');
const { idShape } = require('./run-cases-proves.cjs');

/** A line that leads the ones under it: it ends in a colon, inside emphasis or not. */
const LEAD_IN = /:[*_]*$/;

/** Where a criterion no proof kind fits goes when it is a one-time measurement, such as a count on a named commit. */
const ONCE = '; a one-time measurement goes to the brief, as a success criterion the intent review proves external with an evidence file, ' +
  'or its item criterion ends in (proof: external)';
const UNHELD = "which the config's verification block does not hold: name a command of verification.finalize or verification.integrate, " +
  `verbatim or as its rest after verification.session.match, or a lane the config sets as verification.<lane>${ONCE}`;

/** A picture's file name, in any case; a bare type, `*.png` or `.png`, names no picture. */
const PICTURE = /\.(?:jpe?g|png|gif|webp|avif|bmp|tiff?)$/i;
const BARE_TYPE = /^[*/]*\.\w+$/;

/** The words of a line that may be a path, without the quotes and punctuation around each. */
const words = (text) => text.split(/[\s`"'()<>|,;:=]+/).map((word) => word.replace(/\.+$/, '')).filter(Boolean);
const isPicture = (word) => PICTURE.test(word) && !BARE_TYPE.test(word);

/** The case-id shape of a host whose `cases` openers capture none, or that configures no cases. */
const CASE_ID = /^(?:TC-\d+)$/;

/**
 * The case ids a line names, each once: what the host's `cases` openers capture, else `TC-<number>`.
 * A file under `rules: [stale]` opens no tester case, and a plain word is no id, however loosely an
 * opener reads: either would make a case of every capitalised word of a sentence.
 */
function caseIds(text, configOf) {
  const settings = casesConfig(configOf(), 'the host config');
  const shape = idShape(settings && { files: settings.files.filter((entry) => !entry.staleOnly) }) || CASE_ID;
  const inText = new RegExp(`(?<![\\w-])${shape.source.slice(1, -1)}(?![\\w-])`, 'g');
  return [...new Set([...text.matchAll(inText)].map((match) => match[0]))].filter((id) => /[\d_-]/.test(id));
}

/** Whether the line names a test path of the item's manifest, the path itself or one under it; a picture is no test. */
function namesTest(criterion, tests) {
  return words(criterion).filter((word) => !isPicture(word)).map((word) => path.posix.normalize(word))
    .some((word) => lib.matchesAny(word, tests) || tests.some((entry) => word.startsWith(`${entry.replace(/\/$/, '')}/`)));
}

/** The picture a criterion rests on with no test or case that measures it, or null; a picture's own name is no case. */
function lookAt(criterion, tests, configOf) {
  const pictures = codeSpans(criterion).flatMap(words).filter(isPicture);
  if (pictures.length === 0 || namesTest(criterion, tests)) return null;
  const rest = pictures.reduce((text, picture) => text.split(picture).join(' '), criterion);
  return caseIds(rest, configOf).length === 0 ? pictures[0] : null;
}

/** What is wrong with the form of one criterion, or null: what it says after `acceptance criterion <n>`. */
function formProblem(criterion, tests, configOf) {
  const mark = gateMark(criterion);
  if (mark !== null) {
    const count = unrunCount(criterion, configOf());
    if (count) return `counts with ${count}, which (gate: ${mark}) never runs: leave the mark off, and its review proves the count with ${countCheck(count)}`;
    return gateHeld(configOf(), mark) ? null : `is marked (gate: ${mark}), ${UNHELD}`;
  }
  if (LEAD_IN.test(criterion)) {
    return 'ends in a colon and claims nothing: write it as a sentence above the list, or give it the claim of the lines it leads';
  }
  const picture = proofMark(criterion) === null ? lookAt(criterion, tests, configOf) : null;
  if (picture) {
    return `names the picture ${picture} and no test of the item: name the test that measures what it must show, end it in ` +
      `(proof: external) when an evidence file will show it, or move a look only a person can judge to Technical Notes${ONCE}`;
  }
  if (codeSpans(criterion).length > 0 || proofMark(criterion) === 'external') return null;
  return `names no test file, case id or command in a code span${ONCE}`;
}

/** The findings on an item's acceptance criteria, in their order; `configOf` reads the config the step runs with. */
function criterionFindings(criteria, manifest, configOf) {
  const tests = testPaths({ manifest });
  return criteria.flatMap((criterion, index) => [
    NEAR.test(criterion) && 'is marked (after ship), which only a success criterion of the brief carries: an item is proven before the merge',
    ...unreadFindings(criterion),
    formProblem(criterion, tests, configOf),
  ].filter(Boolean).map((problem) => `acceptance criterion ${index + 1} ${problem}`));
}

module.exports = { caseIds, criterionFindings };
