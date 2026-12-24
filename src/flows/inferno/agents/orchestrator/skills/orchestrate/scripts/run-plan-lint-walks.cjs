'use strict';

/**
 * Whether a lane walks the cases a criterion is marked for. A mark `(gate: verification.<lane>)`
 * hands the criterion to a lane, and which journeys a lane picks is the host's knowledge: a case
 * that lives only in a journey the lane never picks is owed to a walk that never comes. So a host
 * may set `verification.<lane>.walks`, one command that takes case ids as its arguments, exits 0
 * when the lane walks every one, and else prints the ids it does not walk.
 *
 * The plan lint runs it once per lane, at the root of the tree it reads, over the ids the open
 * items' criteria marked for that lane name (run-plan-lint-criteria.cjs caseIds). Each id it prints
 * is a finding on every criterion that names it. One that fails and names none of them, or that was
 * cut short, is a finding of its own, so a command that broke never reads as a pass. The frontier
 * runs the same lint, so the command answers in seconds and is stopped after a minute. With no key
 * nothing runs and the mark reads as it did.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const lib = require('./run-lib.cjs');
const { configuredLanes } = require('./run-lane-config.cjs');
const { gateMark } = require('./run-criterion-marks.cjs');
const { caseIds } = require('./run-plan-lint-criteria.cjs');
const { namesId } = require('./run-cases-blocks.cjs');

const CAP_SECONDS = 60;
/** The first exit code that says the command gave no whole answer: past its minute, not started, or killed. */
const CUT_SHORT = 124;
/** A line on which a package manager repeats the command it runs, the ids it was given included. */
const ECHO = /^(?:> |\$ |npm (?:error|ERR!) )/;

const quote = (text) => `'${text.replace(/'/g, "'\\''")}'`;

/** Per lane that sets `walks`, the criteria marked for it that name a case, as `{ item, n, ids }`. */
function asked(items, configOf) {
  const lanes = new Map();
  for (const { id, criteria } of items) {
    criteria.forEach((text, index) => {
      const mark = gateMark(text);
      if (mark === null || !mark.startsWith('verification.')) return;
      const lane = configuredLanes(configOf()).find((one) => `verification.${one.name}` === mark);
      const ids = lane && lane.walks !== undefined ? caseIds(text, configOf) : [];
      if (ids.length === 0) return;
      if (!lanes.has(lane.name)) lanes.set(lane.name, { lane, criteria: [] });
      lanes.get(lane.name).criteria.push({ item: id, n: index + 1, ids });
    });
  }
  return [...lanes.values()];
}

/** Ask one lane over `ids`: the ones it does not walk, and what kept the command from answering, or null. */
function answer(tree, lane, ids, cap = CAP_SECONDS) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inferno-walks-'));
  try {
    const command = [lane.walks, ...ids.map(quote)].join(' ');
    const log = path.join(dir, 'walks.log');
    const run = lib.runShell(`timeout ${cap} bash -c ${quote(command)}`, tree, log, { wrap: false, check: lane.walks });
    if (run.code === 0 && !run.signal) return { unwalked: [], broken: null };
    const lines = fs.readFileSync(log, 'utf8').split('\n').map((line) => line.trim()).filter((line) => line && !ECHO.test(line));
    const unwalked = ids.filter((id) => lines.some((line) => namesId(line, id)));
    const cut = run.signal || run.code >= CUT_SHORT;
    if (unwalked.length > 0 && !cut) return { unwalked, broken: null };
    const ended = run.signal ? `ended on ${run.signal}` : run.code === CUT_SHORT ? `ran past ${cap} seconds` : `exited ${run.code}`;
    return { unwalked, broken: `${ended}, its last line ${lines.length > 0 ? `"${lines[lines.length - 1]}"` : 'empty'}` };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** The findings on the open items' marks for a lane, `items` as `{ id, criteria }`. */
function walkFindings(tree, items, configOf) {
  return asked(items, configOf).flatMap(({ lane, criteria }) => {
    const mark = `verification.${lane.name}`;
    const ids = [...new Set(criteria.flatMap((entry) => entry.ids))];
    const { unwalked, broken } = answer(tree, lane, ids);
    return [
      ...criteria.flatMap((entry) => entry.ids.filter((id) => unwalked.includes(id)).map((id) =>
        `${entry.item}: acceptance criterion ${entry.n} marks (gate: ${mark}), which never walks ${id}: prove it in the item, or name the gate that walks it`)),
      ...(broken ? [`${mark}.walks gave no whole answer for ${ids.join(', ')}: it ${broken}; it exits 0 when the lane walks every case it is given, ` +
        'and else prints the ones the lane does not walk'] : []),
    ];
  });
}

module.exports = { answer, walkFindings };
