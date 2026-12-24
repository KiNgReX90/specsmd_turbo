'use strict';

/**
 * A count as an acceptance criterion's instrument, "`git grep -n X -- src | wc -l` shows 0", and the
 * gate mark that cannot prove it. A gate mark hands a criterion to a command the gate or integrate
 * runs (run-criterion-marks.cjs), and that command never runs the count unless it holds it, so such
 * a mark reads green while nothing counts again after the builder. The proof the flow has for a
 * count is a check mutant: its test turns the count into an exit code and is run on the tree as it
 * is and on the mutant (run-mutate-check.cjs).
 *
 * So the plan lint refuses the mark (run-plan-lint-criteria.cjs), and the count of proofs takes it
 * for nothing (run-mutant-coverage.cjs), a completed item's too. The count's span is compared with
 * the command the config gives for the mark's name, never with the name: a command that holds the
 * span runs it, and its mark proves it. A criterion that names a count and a test the gate runs
 * owes the count's check mutant as well, since the gate runs only the test.
 */

const { configuredLanes } = require('./run-lane-config.cjs');
const { gateCommand, gateMark, integrateCommand } = require('./run-criterion-marks.cjs');

/** The contents of every code span on a line, single or double backticks. */
const codeSpans = (line) => [...line.matchAll(/(`+)(.+?)\1/g)].map((match) => match[2].trim());

/** A span without its quoted texts, which name what is counted: one that holds a command, `"$(...)"`, stays. */
const bare = (span) => span.replace(/'[^']*'/g, "''").replace(/"(?:\\.|[^"\\$])*"/g, '""');

const GREP_COUNT = /\b(?:[ef]?grep|rg)\b[^|;&]*\s(?:-[a-zA-Z]*c[a-zA-Z]*|--count(?:-matches)?)(?![\w-])/;
const COUNTS = [/\|\s*wc\s+(?:-l|--lines)(?![\w-])/, GREP_COUNT, /\bgit\b[^|;&]*\srev-list\b[^|;&]*\s--count(?![\w-])/];

/** The code spans of a criterion that count: one that pipes to `wc -l`, a grep's `-c` or `--count`, a `git rev-list --count`. */
const countSpans = (text) => codeSpans(text).filter((span) => COUNTS.some((count) => count.test(bare(span))));

const flat = (text) => text.replace(/\s+/g, ' ').trim();

/** Whether a command runs the span as it is written, never as the start of a longer word. */
const holds = (command, span) =>
  new RegExp(`(?<![\\w./-])${flat(span).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w./-])`).test(flat(command));

/** The first count of a marked criterion that the command or lane its gate mark names never runs, or null. */
function unrunCount(text, config) {
  const name = gateMark(text);
  if (name === null) return null;
  const lane = configuredLanes(config).find((entry) => `verification.${entry.name}` === name);
  const command = gateCommand(config, name) || integrateCommand(config, name) || (lane && lane.command) || '';
  return countSpans(text).find((span) => !holds(command, span)) || null;
}

/** The check a mutant proves the count with, and for a grep's own count what to write when it prints one per file. */
function countCheck(span) {
  const test = /^(?:!\s*)?(?:test|\[)\s/.test(span) ? span : `test "$(${span})" -eq <n>`;
  const perFile = GREP_COUNT.test(bare(span)) ? '; a git grep -c, and a grep -c over several files, prints a count per file: drop the -c and pipe that grep to wc -l' : '';
  return `a check mutant whose test is ${test}${perFile}`;
}

module.exports = { codeSpans, countCheck, countSpans, unrunCount };
