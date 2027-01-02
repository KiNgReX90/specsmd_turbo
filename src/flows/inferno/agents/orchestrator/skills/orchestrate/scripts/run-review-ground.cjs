'use strict';

/**
 * The ground of a finding: why it may send an item back.
 *
 * A reviewer that may invent any input always finds one more, over a text another program writes above all. So a
 * `blocker` and a `major` name what they rest on: a check of today that fails, the item's closed form
 * (run-closed-form.cjs), a sentence of the plan that promises too much, somebody or something that brings the fault
 * about, or a secret that gets out. What rests on nothing sends nothing back: it is a minor, which its warm builder
 * corrects, or a note, which the intent review answers (run-review-notes.cjs).
 *
 * What an address may hold has no end either: each round one more sign of a name is a secret in it. So a secret in an address is
 * held as `form` is: its item has a closed form, and its fix names a line of Allowed. Without the form somebody reaches it, or it is a note.
 *
 * The breaker (run-review-breaker.cjs) attacks what the item promises, so each finding of it names one, a minor too, and never
 * the two that only a reader of the whole finds: a promise without an end, and a machine that fails.
 *
 * A dispatch prints `groundLines` and the record of its file asks `groundProblem` of each finding, both for an intent
 * under the new rules alone (run-rules.cjs). This file loads nothing, so every reader of a finding can ask it.
 */

const GROUNDS = ['check', 'form', 'plan', 'maker', 'program', 'outsider', 'world', 'secret'];
/** Where a secret stands. Any place but a name, a release or an address is a new one, and an item of its own. */
const WHERES = ['name', 'release', 'address', 'new-place'];
/** What a note costs when it is real: `high` is built in the same run. */
const HARMS = ['high', 'low'];
/** The keys a finding of either lens and of the intent review carries beside its own. */
const GROUND_KEYS = ['ground', 'where', 'guard', 'run'];

/**
 * The places a finding may name for a secret: an address on an item whose closed form is complete alone. A lens of an item writes one at a new
 * place as a note, and an intent review, which takes none, as a finding.
 */
const placesFor = (lens, formed) => WHERES.filter((where) => (formed || where !== 'address') && (lens === 'intent' || where !== 'new-place'));
/** The checks of the quality lens that look past what the tests reach, where a reader could always invent one more input. */
const SOURCED = ['correctness', 'errors', 'security'];

const listed = (words) => `${words.slice(0, -1).join(', ')} or ${words.at(-1)}`;
const reads = (value) => (typeof value === 'string' ? value : 'no text');
const absent = (value) => value === undefined || value === '';

/** The grounds no attack of the breaker rests on. */
const READ_ONLY = ['plan', 'world'];
/** The grounds `lens` may name on an item whose closed form is complete, or is not. */
const open = (formed, lens) => GROUNDS.filter((ground) => (formed || ground !== 'form') && !(lens === 'breaker' && READ_ONLY.includes(ground)));

/** A text as a name is looked for in it: without the marks of its code spans, and a name in capitals is the same one. */
const plain = (text) => text.replace(/`/g, '').replace(/\s+/g, ' ').toLowerCase();

/** Whether `fix` names an entry of a closed form by its `name`, as words of their own. */
function inFix(fix, name) {
  const words = plain(name).replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
  return new RegExp(`(?<![\\p{L}\\p{N}])${words}(?![\\p{L}\\p{N}])`, 'u').test(plain(fix));
}

const REACHED = 'Name who reaches it by ground: maker, program or outsider';
const [OWN_PLACE, NOTED] = ['or write where: new-place, an item of its own', 'or write it under notes, with where: new-place and harm: high'];

/** What is wrong with the secret a finding names, or null. `form` is the closed form of its item, null for one that is not complete. */
function secretProblem({ where, severity, fix }, lens, form) {
  const places = placesFor(lens, form !== null);
  if (where === 'address' && form === null) {
    return 'is a secret in an address, and the item has no closed form that says what an address may hold. ' +
      `${REACHED}, ${lens === 'intent' ? OWN_PLACE : NOTED}`;
  }
  if (where === 'new-place' && !places.includes(where)) {
    return 'is a secret at a new place, which is an item of its own and no correction of this one: write it under notes, with where: new-place and harm: high';
  }
  if (!places.includes(where)) {
    return `ground reads secret and ${absent(where) ? 'the finding has no where' : `where reads ${reads(where)}`}; say where it stands by where: ${listed(places)}`;
  }
  if (severity === 'minor') return 'ground reads secret and its severity minor; a secret that gets out is never below major';
  const allowed = where === 'address' ? form.entries.Allowed.map(({ name }) => name).filter(Boolean) : [];
  if (where !== 'address' || allowed.some((name) => inFix(String(fix), name))) return null;
  return `is a secret in an address, and its fix names no line of Allowed in the closed form: say which of them may stand there, never a new form to recognise. Allowed holds ${allowed.join('; ')}`;
}

/** What says that nothing ran: a bare word, and a sentence that opens so. */
const NOTHING = /^[^\p{L}\p{N}]*(?:none|no|nothing|never|n\/?a|tbd|todo)?[^\p{L}\p{N}]*$/iu;
const NOT_RUN = /^(?:(?:i|we)\s+)?(?:no|not|never|none|nothing|did\s+not|didn't|have\s+not|haven't|could\s+not|couldn't)\s+(?:was\s+|been\s+|be\s+|yet\s+)*(?:run|ran|rerun|tried|try|needed|possible)\b/i;
const showsRun = (run) => typeof run === 'string' && !NOTHING.test(run) && !NOT_RUN.test(run.trim());

/**
 * What is wrong with a finding that asks for a stronger guard, `guard: true`, or null. With no wrong state that somebody meets nothing of the product
 * is wrong, and it would cost a round with two fresh readers: it is a note then, and the next item on those facts takes it up (run-review-notes.cjs).
 */
function guardProblem({ guard, run, ground, severity }, lens) {
  if (guard === undefined && run === undefined) return null;
  if (lens === 'breaker') return 'carries guard or run, and an attack is a run already, which stands under shown: leave both out';
  if (guard === undefined) return 'carries run, which stands beside guard: true alone: what you ran goes under evidence';
  if (guard !== 'true') return `guard reads ${reads(guard)}; it is true on a finding that asks for a stronger guard, and left out of any other`;
  if (ground === 'secret') return 'is a secret, which sends an item back without a word on the guard that let it out: leave guard and run out';
  if (lens === 'intent' && severity === 'minor') return null;
  if (!showsRun(run)) {
    return `asks for a stronger guard and ${run === undefined ? 'has no run' : `its run reads ${reads(run).trim() === '' ? 'nothing' : reads(run)}, which says that nothing ran`}: run names the command you ran on this commit and the wrong state the guard let through. ` +
      `Without one ${lens === 'intent' ? 'it is minor' : 'it sends nothing back: write it under notes, with guard: true and harm: low'}`;
  }
  return ground === 'check' ? 'asks for a stronger guard and its ground reads check: name who reaches that wrong state, maker, program or outsider, or leave guard and run out where the criterion asks for what the guard let through' : null;
}

/**
 * What is wrong with the ground of `finding`, or null, as the text that follows `findings entry <n>`. `lens` is the reader
 * that wrote it, `form` the closed form of its item, `planFile` says whether a path is that item's spec or the brief, and
 * `kept` whether the plan can answer a finding whose fix gives a `Kept:` line (run-kept.cjs), null for one that gives none.
 * A survivor the runner writes carries `mutant` and rests on the test that did not see it.
 */
function groundProblem(finding, { lens, form, planFile, kept = () => null }) {
  const { ground, where, severity, check, mutant } = finding;
  if (mutant !== undefined) return null;
  const weak = guardProblem(finding, lens);
  if (weak) return weak;
  const formed = Boolean(form && form.complete);
  const names = listed(open(formed, lens));
  const attacks = lens === 'breaker';
  const sourced = lens === 'quality' && SOURCED.includes(check);
  if (ground !== 'secret' && !absent(where)) return 'carries where, which says where a finding of ground secret stands';
  if (absent(ground)) {
    if (sourced) return `has no ground, and a finding of ${check} names who or what brings the fault about: ${names}, but for check. One nobody can name goes under notes, with harm: high or low`;
    if (attacks) return `has no ground, and a ${severity} names why it sends the item back: ${names}`;
    return severity === 'minor' ? null : `has no ground, and a ${severity} names why it sends the item back: ${names}. What only a test, a document or a comment has wrong is minor`;
  }
  if (!GROUNDS.includes(ground) || (attacks && READ_ONLY.includes(ground))) return `ground reads ${reads(ground)}; it must be ${names}`;
  if (ground === 'secret') return secretProblem(finding, lens, formed ? form : null);
  if (ground === 'check' && sourced) return `ground reads check, and a finding of ${check} names who or what brings the fault about; one nobody can name goes under notes`;
  if (ground === 'form' && !formed) {
    return 'ground reads form, and the item has no closed form that says what may come back; ' +
      (attacks ? `it must be ${names}` : 'a promise of the item without an end is ground: plan');
  }
  if (ground !== 'plan') return null;
  const asks = kept(finding);
  if (asks !== null) {
    return asks ? null : 'ground reads plan and its fix gives a Kept: line, which goes under a criterion: file and line name that criterion in the spec of the item, by its path from the root of the tree, ' +
      'and the fix gives the line as Kept: <table>.<column>, another one than stands there. A fix for any other sentence gives no such line';
  }
  if (formed) {
    return 'ground reads plan, and the item has a closed form, which says what may come back: a case that breaks it is ground: form. ' +
      'Here plan is only for a criterion that promises a value at a later moment without a Kept: line that says where: file and line name it, and the fix gives the line Kept: <table>.<column>';
  }
  return planFile(finding.file) ? null : `ground reads plan and names ${finding.file}; it names the sentence that promises too much, in the item's spec or the brief, and the case that breaks it under evidence`;
}

/** Whether `finding` is a secret in a name or a release: one row and one test of the warm builder end it, and the intent review reads them. */
const lightSecret = ({ ground, where }) => ground === 'secret' && (where === 'name' || where === 'release');

const CHECK = 'a check of today fails: a criterion without proof, a line of a closed form, list or set that was read and not closed by a run, a planted fault nobody catches, a test switched off or bent, a test double, a loose wire, ' +
  'a screen that does not read again, a rule of the host\'s rule files, lint, or work that grows with the data without need';
const KEPT = 'a criterion promises a value or a sentence at a later moment than the act that made it, a retry, a restart, a second run of the same input, another screen or an export, and no line Kept: under it ' +
  'names the column that keeps it or the sum over stored rows. file and line name that criterion in the spec, and the fix gives the line: Kept: <table>.<column>. ' +
  'A criterion that says the value is absent then, and what shows instead, owes none';
const NOTE = 'goes under notes: at the top of the file, a list of file, line, evidence and harm: high or low';

/**
 * The lines of a dispatch that say what a finding has to rest on. `form` is the closed form of the item under review; an intent
 * review has none of its own, and there the item that owns a finding decides.
 */
function groundLines({ lens, form }) {
  const intent = lens === 'intent';
  const attacks = lens === 'breaker';
  const formed = Boolean(form && form.complete);
  const names = intent ? GROUNDS : open(formed, lens);
  const when = (holds) => (intent ? `, where the owner has ${holds ? 'a' : 'no'} closed form` : '');
  const lines = [
    attacks ? `of every finding: write ground: ${listed(names)} under it; one without is refused, a minor too`
      : `of every blocker and major: write ground: ${listed(names)} under it; one without is refused, and a minor needs none`,
    `check: ${attacks ? 'a criterion or an edge case of the item does not hold, on a start and an act it names itself' : CHECK}`,
    names.includes('form') && `form${when(true)}: what its ## Closed form says under Finding. Any input you invent counts. The fix names a line of Allowed, never a new form to recognise`,
    names.includes('plan') && (intent || !formed) && `plan${when(false)}: a sentence of the item promises over a set without an end. file and line name that sentence, in the spec or the brief, never the code; ` +
      'one case that breaks it is enough, under evidence, and no others of its kind are listed',
    names.includes('plan') && `plan: ${KEPT}`,
    `maker, program or outsider: another real fault, outside every criterion. ${attacks ? 'shown' : 'evidence'} names the user's steps, the program that writes the input with its version, ` +
      'or the outsider who can reach it. The program that reads the input does not count',
    names.includes('world') && 'world: a network, a disk, a clock or a process fails. evidence names the call and what the user then sees',
    `secret: a password, a token or a key of a user can get out, also where nobody is known to bring it about. Never minor. Say where it stands by where: ${listed(placesFor(lens, true))}. ` +
      (intent ? 'A new place is an item of its own, so the fix says what to append' : 'Any other place is an item of its own: write it under notes with where: new-place and harm: high'),
    (intent || formed) && `address${when(true)}: a secret in one is held to the closed form, so the fix names a line of Allowed, never a new form to recognise`,
    (intent || !formed) && `address${when(false)}: ${intent ? 'a' : 'the item has no closed form, so a'} secret in one takes no where: address. ${REACHED}, ${intent ? OWN_PLACE : NOTED}`,
    lens === 'quality' && `at every severity, a minor too: a finding of ${listed(SOURCED)} carries one other than check`,
    attacks && `none: an attack on an input nobody can say who writes, and a real form that ends as the closed form's Else, send nothing back: each ${NOTE}. The intent review answers every note`,
    !attacks && (intent ? 'none: what only a test, a document or a comment has wrong, and what nobody can say who brings about, is minor'
      : 'none: what only a test, a document or a comment has wrong is minor. A fault on an input nobody can say who writes, a real form that ends as the closed form\'s Else, ' +
        `and what would be a new minor in a delta review send nothing back: each ${NOTE}. The intent review answers every note`),
    !attacks && `guard: a finding whose one fault is that a guard or a test could hold more than its criterion asks, such as a list that misses a member, carries guard: true, and run: the command you ran on this commit ` +
      `and the wrong state the guard let through, which its ground, maker, program or outsider, says who reaches. Without such a run it ${intent ? 'is minor' : 'goes under notes with guard: true and harm: low, for the next item on those facts'}. ` +
      'What a criterion asks and its test does not hold stays ground: check without guard, a typed copy of a set its criterion derives among them',
  ];
  return lines.filter(Boolean).map((line) => `  ground ${line}`);
}

module.exports = { GROUNDS, GROUND_KEYS, HARMS, WHERES, groundLines, groundProblem, lightSecret };
