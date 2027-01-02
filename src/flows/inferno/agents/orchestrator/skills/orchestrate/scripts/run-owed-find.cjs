'use strict';

/**
 * What a reader found on a line that waits on a run (run-owed-runs.cjs) is no miss of the builder, who said so at the hand-back. Such a
 * finding carries `owed_run: <n>`, and it leaves the findings for the notes of the same file, where the intent review answers it.
 * What is left decides the verdict, and the run itself whether the line holds.
 *
 * The key is taken for a line alone that the reader's own print gave as one that waits, or for any on the list where another machine
 * printed it, on a file that the run breaks or reads, and never for a secret. Any other goes back to the reader that wrote it.
 * In an intent planned before the new rules the key is unknown, and its schema says so.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { namedPaths } = require('./run-mutant-tests.cjs');
const { owedLines } = require('./run-owed-runs.cjs');
const { waitKey } = require('./run-owed-say.cjs');
const { READ_KEY, bad, isMap, readDoc } = require('./run-review-file.cjs');
const { lensOf } = require('./run-review-lenses.cjs');
const { fullRange, notedRanges } = require('./run-review-quality.cjs');
const { isNew } = require('./run-rules.cjs');
const { dump } = require('./run-mutant-runs.cjs');
const { atomicWrite } = require('./state-store.cjs');

const KEY = 'owed_run';

const oneLine = (text) => String(text).replace(/\s+/g, ' ').trim();
const mapsIn = (value) => (Array.isArray(value) ? value.filter(isMap) : []);
const carries = (finding) => isMap(finding) && finding[KEY] !== undefined;

/** Whether the reader of `which` was told that a line waits, by the prints over the range `doc` names, or by any where it names none. */
function toldBy(tree, { intent, item }, which, doc) {
  const named = doc[READ_KEY];
  const range = typeof named === 'string' ? fullRange(tree, named) : null;
  const prints = notedRanges(tree, intent.id, item.id).filter((one) => one.lens === which);
  const mine = prints.filter((one) => range === null || one.range === range);
  const keys = new Set(mine.flatMap(({ answers }) => answers || []));
  return (line) => prints.length === 0 || keys.has(waitKey(line));
}

/** The note that `finding` becomes, or its refusal by `refuse`. `at` names it in its file. */
function noteFrom(finding, at, { item, lines, told, hits }, refuse) {
  const drop = `drop ${KEY}, and it counts as any other finding`;
  const line = lines.find(({ n }) => String(n) === String(finding[KEY]).trim());
  if (!line) {
    throw refuse(`${at} ${KEY} reads ${JSON.stringify(finding[KEY])}, and ${lines.length === 0 ? `${item.id} owes no run` : `the owed runs of ${item.id} are ${lines.map(({ n }) => n).join(', ')}`}: ${drop}`);
  }
  if (!told(line)) throw refuse(`${at} carries ${KEY}: ${line.n}, which its dispatch did not print as one that waits: ${drop}`);
  if (finding.ground === 'secret') throw refuse(`${at} carries ${KEY}, and its ground is a secret, which no run ends: ${drop}`);
  if (finding.id !== undefined && hits.includes(finding.id)) throw refuse(`${at} carries ${KEY}, and a lint entry names it under taken: a hit of lint is no owed run, so ${drop}`);
  const said = ['file', 'line', finding.shown === undefined ? 'evidence' : 'shown', 'fix'];
  const missing = said.find((key) => typeof finding[key] !== 'string' || finding[key].trim() === '');
  if (missing) throw refuse(`${at} has no ${missing}`);
  const file = path.posix.normalize(finding.file);
  if (!line.versions.some((one) => one.file === file || namedPaths(one.test).has(file))) {
    throw refuse(`${at} carries ${KEY}: ${line.n} and names ${finding.file}, which that run neither breaks nor names in its command: ${drop}`);
  }
  const [, , found] = said;
  const test = typeof finding.test === 'string' ? ` test: ${oneLine(finding.test)}` : '';
  return { file, line: finding.line, evidence: `owed run ${line.n}, ${line.entry.says}: ${oneLine(finding[found])}.${test} fix: ${oneLine(finding.fix)}`, harm: 'low' };
}

/**
 * `doc`, what a reader of the lens `which` wrote of the item, with each finding on a line that waits moved to its notes, and clean
 * once nothing else sends the item back. The same `doc` where there is none. `refuse` makes the refusal that goes back to the reader.
 */
function withoutOwed(tree, { intent, item }, which, doc, refuse) {
  if (!isNew(intent) || !isMap(doc) || !Array.isArray(doc.findings) || !doc.findings.some(carries)) return doc;
  const asked = { item, lines: owedLines(tree, intent, item), told: toldBy(tree, { intent, item }, which, doc), hits: mapsIn(doc.lint).flatMap(({ taken }) => taken || []) };
  const notes = doc.findings.flatMap((finding, index) => (carries(finding) ? [noteFrom(finding, `findings entry ${index + 1}`, asked, refuse)] : []));
  const findings = doc.findings.filter((finding) => !carries(finding));
  const stands = findings.length > 0 || mapsIn(doc.mutants).some(({ caught }) => caught === 'no');
  const { findings: every, ...rest } = doc;
  return { ...rest, verdict: stands ? doc.verdict : 'clean', ...(findings.length > 0 ? { findings } : {}), notes: [...(Array.isArray(doc.notes) ? doc.notes : []), ...notes] };
}

/** Take the findings on lines that wait out of each pending review file of `files`, before anything judges one. A file without any stays as its reader wrote it. */
function takeOwed(tree, context, files) {
  for (const rel of isNew(context.intent) ? files : []) {
    const abs = path.join(tree, rel);
    if (!fs.existsSync(abs) || !fs.readFileSync(abs, 'utf8').includes(KEY) || lib.gitLines(tree, ['status', '--porcelain', '--', rel]).length === 0) continue;
    const doc = readDoc(tree, rel);
    const left = withoutOwed(tree, context, lensOf(rel), doc, (problem) => bad(rel, problem));
    if (left !== doc) atomicWrite(abs, dump(left));
  }
}

module.exports = { takeOwed, withoutOwed };
