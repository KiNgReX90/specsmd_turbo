'use strict';

/**
 * The breaker beside the two lenses of an item's first review.
 *
 * A reader of a change finds what it thinks of, and round after round another reader thinks of one thing more. The
 * breaker attacks instead: once, at the first review of an item with production code of an intent under the new rules
 * (run-rules.cjs), it tries to break what the item promises by tests it runs in its own copy, and hands back every one
 * that broke it at once. So the one correction takes them all, and no later round sends a breaker.
 *
 * What it attacks is a closed list (`targetsOf`): each acceptance criterion, each row of the Edge Cases and each input the
 * item's closed form names. A form of input that nobody who writes there can send is no finding, and one on no
 * target is refused. How long it goes on is fixed too (`BUDGET`): so many attacks per target by the grade of the item, or
 * fewer where it ran out of forms to try, which it then names. Each finding holds its test word for word, since the copy
 * it ran in is removed at the record (run-review-copy.cjs); the builder takes that test into the item as it stands.
 *
 * Its file, `reviews/breaker/<item>.yaml`, is never written anew, so its findings count only as long as the contract file on
 * record is of the same commit (`standing`): the delta after them is the contract reader's, who is told of each test the
 * item's files do not hold (`takenLines`). Its tests are no mutants, and the record runs none of them.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { acceptanceCriteria } = require('./run-criterion-marks.cjs');
const { formOf, isWhole, says } = require('./run-closed-form.cjs');
const { previousReview } = require('./run-review-delta.cjs');
const { NOTES_KEY, groundsOf, notesIn, takesNotes } = require('./run-review-asks.cjs');
const { bad, entries, isMap, readDoc, recordedReviewer, relativePath, runnerKeys, verdictParts, RECORDED_KEYS, READ_KEY } = require('./run-review-file.cjs');
const { lensPath } = require('./run-review-lenses.cjs');
const { OLD, isNew } = require('./run-rules.cjs');
const { namesCopy } = require('./run-tree-path.cjs');

const BREAKER_KEYS = ['item', 'verdict', 'attacks', 'findings'];
const BREAKER_FINDING_KEYS = ['id', 'target', 'severity', 'ground', 'file', 'line', 'test', 'shown', 'fix'];
/** The fields that make a finding of it the one a file before held (run-review-explain.cjs). */
const SAME_BREAKER = ['id', 'target', 'file', 'shown', 'fix'];
/** The attacks a target gets, by the grade of the item. */
const BUDGET = { low: 3, medium: 5, high: 8 };
/** A test given by the place it stood in, `<path>` or `<path> :: <case>`, and not by its text. */
const PLACE = /^`?[\w@./-]+\.\w+`?(?:\s*::.*)?$/;

const breakerPath = (intentId, itemId) => lensPath(intentId, itemId, 'breaker');

// --- what it attacks -----------------------------------------------------------------------------

/** A target without what a reader may write otherwise. Two inputs may differ in no more than that, so its own words go first. */
const sameTarget = (text) => text.replace(/`/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

/** The cases of the Edge Cases table, its first column, in order. */
function edgeCases(spec) {
  const [, body] = /\n## Edge Cases[ \t]*\n([\s\S]*?)(?=\n## |$)/.exec(spec) || [null, ''];
  return body.split('\n').filter((line) => /^\s*\|/.test(line) && !/^[\s|:-]+$/.test(line)).slice(1)
    .map((line) => line.trim().replace(/^\|/, '').split(/(?<!\\)\|/)[0].trim());
}

/**
 * The targets of an item, `{ target, says }`: `criterion <n>`, `edge <n>` and `input <name>`, from the text of its spec and
 * its closed form (readForm). One struck in place, `~~<text>~~`, promises nothing any more and keeps its number.
 */
function targetsOf(spec, form) {
  const text = spec.replace(/\r\n?/g, '\n');
  const numbered = (kind, list) => list.map((one, index) => ({ target: `${kind} ${index + 1}`, says: one })).filter((one) => !one.says.startsWith('~~'));
  return [
    ...numbered('criterion', acceptanceCriteria(text)),
    ...numbered('edge', edgeCases(text)),
    ...form.entries.Input.filter(isWhole).map((entry) => ({ target: `input ${entry.name}`, says: entry.text })),
  ];
}

/** What the breaker of an item owes, as its spec and the ledger stand: its targets, and the attacks each gets by its grade. */
function owedBy(tree, intentId, itemId) {
  const intent = lib.findIntent(lib.readLedger(tree), intentId);
  const { complexity } = intent.items.find(({ id }) => id === itemId);
  const spec = fs.readFileSync(lib.readItemSpec(tree, intentId, itemId).file, 'utf8');
  const grade = BUDGET[complexity] ? complexity : 'medium';
  return { targets: targetsOf(spec, formOf(tree, intentId, itemId)), grade, budget: BUDGET[grade] };
}

/**
 * The lines of its dispatch: the range and its paths (`ranged`), the spec and the brief, each target with what the item says
 * there, its budget, and `last`, what may send the item back, its handle, its copy and the file to write.
 */
function breakerBody(tree, context, { ranged, spec, brief, last }) {
  const { targets, budget } = owedBy(tree, context.intent.id, context.item.id);
  return {
    targets: targets.map(({ target }) => target), budget,
    lines: [
      ...ranged,
      `  spec ${spec}`,
      `  brief ${brief}`,
      ...targets.map((one) => `  target ${one.target} says ${JSON.stringify(one.says)}`),
      `  attacks ${budget} on each target: count them under attacks, and stop sooner only where you tried every form of attack you know for it, named under tried`,
      '  targets are closed: an input or a place none of them names is no finding, and a finding on it is refused',
      ...last,
    ],
  };
}

// --- its file --------------------------------------------------------------------------------------

/** What is wrong with the test a finding holds, or null: its text is all that is left of it once the copy is gone. */
function testProblem(tree, test) {
  if (!test.trim().includes('\n') && PLACE.test(test.trim())) return 'names where a test stood, and the copy it stood in is removed: write its whole text';
  return namesCopy(tree, test) ? 'names your copy of the tree by its path, which is removed at the record: write the path from the root of the tree' : null;
}

/** What `tried` says: a text, or a list of them. */
const triedOf = ({ tried }) => [tried].flat().filter((text) => typeof text === 'string' && says(text));

/** Hold the attacks and the findings of a file being recorded to the item's targets and its budget. */
function holdToTargets(rel, attacks, findings, { targets, grade, budget }) {
  const names = targets.map(({ target }) => target);
  const known = new Map(names.map((name) => [sameTarget(name), name]));
  const held = (key, entry, index) => {
    const name = names.includes(entry.target) ? entry.target : known.get(sameTarget(entry.target));
    if (name) return name;
    throw bad(rel, `${key} entry ${index + 1} names ${entry.target} as its target, and the item's targets are ${names.join(', ') || 'none'}; ` +
      'an input its closed form does not name is no finding');
  };
  const counted = new Map();
  attacks.forEach((entry, index) => {
    const at = `attacks entry ${index + 1}`;
    const name = held('attacks', entry, index);
    if (counted.has(name)) throw bad(rel, `${at} names ${name}, which entry ${counted.get(name)} counts already`);
    counted.set(name, index + 1);
    if (!/^\d+$/.test(entry.count)) throw bad(rel, `${at} count must be the number of attacks made, not ${entry.count}`);
    if (Number(entry.count) < budget && triedOf(entry).length === 0) {
      throw bad(rel, `${at} (${name}) counts ${entry.count} of the ${budget} attacks a ${grade} item gets per target: go on with it, ` +
        'or write under tried the forms of attack you know for it');
    }
  });
  const left = names.filter((name) => !counted.has(name));
  if (left.length > 0) throw bad(rel, `attacks has no entry for ${left.join(', ')}: attack each target and count what you tried`);
  return findings.map((finding, index) => ({ ...finding, target: held('findings', finding, index) }));
}

/**
 * Read and validate the breaker's file of an item. `recorded` is true for one run.cjs recorded, which holds the keys it added
 * and is read as it was written. One being recorded is held to the targets, the budget, and the ground of each finding. A
 * finding says under `evidence` too what its test showed, where every reader of a finding looks.
 */
function parseBreaker(tree, rel, itemId, { recorded, rules = OLD }) {
  const doc = readDoc(tree, rel);
  if (!isMap(doc)) throw bad(rel, `the breaker's file is a map of ${BREAKER_KEYS.join(', ')}`);
  const own = recorded ? RECORDED_KEYS : runnerKeys(tree, rel, doc, RECORDED_KEYS);
  for (const key of Object.keys(doc)) {
    if (BREAKER_KEYS.includes(key) || key === READ_KEY || own.includes(key) || (key === NOTES_KEY && takesNotes({ rules }))) continue;
    if (RECORDED_KEYS.includes(key)) throw bad(rel, `${key} is written when the review is recorded, so drop it`);
    throw bad(rel, `unknown key ${key}: the breaker's file holds ${BREAKER_KEYS.join(', ')} only`);
  }
  if (doc.item !== itemId) throw bad(rel, `item reads ${doc.item || 'nothing'}, and this is the review of ${itemId}`);
  if (doc.verdict !== 'clean' && doc.verdict !== 'fix') throw bad(rel, 'verdict must be clean or fix');
  const attacks = entries(rel, doc, 'attacks', ['target', 'count'], ['tried'], ['tried']);
  let { findings } = verdictParts(rel, doc, BREAKER_FINDING_KEYS.filter((key) => key !== 'ground'), [], groundsOf(tree, rel, 'breaker', () => itemId, { recorded, rules }));
  const ids = new Set();
  findings.forEach((finding, index) => {
    const at = `findings entry ${index + 1}`;
    if (finding.mutant !== undefined) throw bad(rel, `${at} names a mutant; the contract lens proposes those, and a finding of yours holds its test`);
    if (!/^B\d+$/.test(finding.id)) throw bad(rel, `${at} id reads ${finding.id}; the breaker's finding ids run B1, B2 and on`);
    if (ids.has(finding.id)) throw bad(rel, `${at} repeats the id ${finding.id}`);
    ids.add(finding.id);
    if (lib.inLedger(relativePath(rel, finding.file, at)) && !recorded) {
      throw bad(rel, `${at} names ${finding.file}, a file of the plan, which no test breaks: file and line name the place in the code that goes wrong`);
    }
    const problem = recorded ? null : testProblem(tree, finding.test);
    if (problem) throw bad(rel, `${at} test ${problem}`);
  });
  if (!recorded) findings = holdToTargets(rel, attacks, findings, owedBy(tree, rel.split(path.sep).at(-4), itemId));
  return {
    item: itemId, verdict: doc.verdict, files: [], attacks, findings: findings.map((finding) => ({ ...finding, evidence: finding.shown })),
    notes: notesIn(rel, doc), reviewer: recorded ? recordedReviewer(doc) : null,
  };
}

// --- what it found, once it is on record ------------------------------------------------------------

/**
 * The breaker's file `rel` while its findings are of the round of the contract file `contract`, by the commit each names, or as
 * `stands` says, else null. An intent from before the rules has none.
 */
function standing(tree, contract, rel, itemId, { stands, rules }) {
  if (!isNew({ rules }) || stands === false || !fs.existsSync(path.join(tree, rel))) return null;
  const [theirs, own] = [contract, rel].map((file) => (readDoc(tree, file) || {}).commit);
  return stands || theirs === own ? parseBreaker(tree, rel, itemId, { recorded: true, rules }) : null;
}

/**
 * The breaker's file while what it found is open: the contract file on record, which this record is writing anew, is of its
 * round, and the contract reader was told of none of it. `ranges` are the prints the files of this record were written from,
 * and `untried` says that no correction was tried, for a record that no print is noted for.
 */
function stillOpen(tree, { item, rel, breakerRel }, ranges, untried) {
  const print = ranges.find(({ lens }) => lens === 'contract');
  if (print ? print.attacks : !untried) return null;
  const [last, own] = [rel, breakerRel].map((file) => previousReview(tree, file));
  const held = last && own && own.commit === last.commit ? standing(tree, rel, breakerRel, item.id, { stands: true, rules: item.rules }) : null;
  return held && held.findings.length > 0 ? held : null;
}

/** Refuse a file the breaker of an item on record wrote again: nobody takes it in, and what it broke would be out of sight. */
function refuseRewritten(tree, { item, breakerRel }, again) {
  const held = previousReview(tree, breakerRel);
  throw new lib.RunError(`${breakerRel}: written again after its record, and no later round takes it in. ` +
    `${held ? `Put back what was recorded: git -C ${tree} checkout HEAD -- ${breakerRel}` : `Remove it: ${item.id} was recorded without a breaker`}, then run ${again} again.`, 'BAD_REVIEW', 2);
}

/**
 * The review of an item with what the breaker found beside it. Each of its findings is kept, also on a line another one names: it
 * holds a test of its own, which the builder takes in.
 */
function withAttacks(review, breaker) {
  if (!breaker) return review;
  return { ...review, verdict: [review, breaker].some(({ verdict }) => verdict === 'fix') ? 'fix' : 'clean', findings: [...review.findings, ...breaker.findings] };
}

/** The findings of a review that are the breaker's: each holds a test. */
const attacksIn = (findings) => findings.filter(({ target, test }) => target !== undefined && test !== undefined);

/** The lines of a fix verdict that name each test of the breaker, whose text stands in its file `rel`. */
function testLines(rel, findings) {
  const own = attacksIn(findings);
  if (own.length === 0) return [];
  return [
    ...own.map(({ id, target }) => `TEST ${id} ${target}: ${rel}`),
    `take each TEST above into the item as it stands: its text is under test of that finding in ${rel}. Where the spec says another outcome by now, the spec holds`,
  ];
}

/** A text without its spaces, as a formatter may set them. */
const bare = (text) => text.replace(/\s+/g, '');

/** A line that imports a part: a builder puts it where the imports of the file stand. */
const IMPORTS = /^\s*(?:import\b|from\s.+\simport\b|(?:const|let|var)\s.+=\s*require\()/;

/** Whether the text `file` holds `test`, spaces aside: in one piece, or in one piece but for its imports, each a line of the file too. */
function holdsTest(file, test) {
  if (bare(file).includes(bare(test))) return true;
  const imports = new Set(test.split('\n').filter((line) => IMPORTS.test(line)).map(bare));
  const lines = file.split('\n').map(bare);
  const rest = (all) => all.filter((line) => !imports.has(line)).join('');
  return [...imports].every((line) => lines.includes(line)) && rest(lines).includes(rest(test.split('\n').map(bare)));
}

/** The ids of the breaker's findings among `findings` whose test none of `files` holds as the tree has them (`holdsTest`). */
function untaken(tree, findings, files) {
  const own = attacksIn(findings);
  if (own.length === 0) return [];
  const held = files.map((file) => path.join(tree, file)).filter((file) => fs.existsSync(file) && fs.statSync(file).isFile()).map((file) => fs.readFileSync(file, 'utf8'));
  return own.filter(({ test }) => !held.some((text) => holdsTest(text, test))).map(({ id }) => id);
}

/** The lines the contract reader of the delta after it gets: each test the item owes, and those the script does not find. */
function takenLines(tree, rel, { findings }, files) {
  const left = untaken(tree, findings, files);
  return [
    `  breaker ${rel}: each of its tests stands in the item and passes, else that is a finding: a major of ground: check, on the file this one names for that test, ` +
      'its id and this file under evidence, and never a minor or a note. Where the spec says another outcome by now, the spec holds',
    ...(left.length > 0 ? [`  breaker tests not found word for word in the item's files: ${left.join(', ')}; a formatter may have changed one, so look for it yourself`] : []),
  ];
}

/** The agent id the breaker's file is recorded under, the breaker that wrote it. */
function breakerId(value, call) {
  if (typeof value === 'string' && /^[\w./:-]+$/.test(value)) return value;
  throw new lib.RunError(`refusing to record the review without the agent id of the breaker that wrote its file${value ? `, and ${value} is none` : ''}: ` +
    `run ${call} with <breaker-agent-id> replaced by the id the host returned when it spawned the breaker.`, 'NO_REVIEWER', 2);
}

module.exports = {
  BREAKER_FINDING_KEYS, BREAKER_KEYS, BUDGET, SAME_BREAKER, breakerBody, breakerId, breakerPath, owedBy, parseBreaker, refuseRewritten, standing, stillOpen, takenLines,
  targetsOf, testLines, untaken, withAttacks,
};
