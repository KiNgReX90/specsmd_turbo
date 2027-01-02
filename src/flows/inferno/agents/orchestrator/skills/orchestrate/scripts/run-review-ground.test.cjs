'use strict';

/**
 * The ground of a heavy finding (run-review-ground.cjs): why it may send an item back, asked of a reviewer by the
 * lines of its dispatch and held by its record. What the record does with it stands in run-review-file.test.cjs.
 */

const assert = require('node:assert/strict');
const test = require('node:test');

const { GROUNDS, GROUND_KEYS, HARMS, WHERES, groundLines, groundProblem, lightSecret } = require('./run-review-ground.cjs');

const FORM = { complete: true, entries: { Allowed: [{ name: 'parcel name', text: 'a row of src/names.ts' }, { name: 'sent-off + `re.turn`', text: 'the day' }, { name: '', text: 'none' }] } };
const SPEC = 'specs/parcel-name.md';
/** What is wrong with the ground of a contract lens's finding, or null: a major on the code, but for what `own` says. */
const problem = (own, { lens = 'contract', form = null } = {}) =>
  groundProblem({ severity: 'major', file: 'src/parcels.ts', ...own }, { lens, form, planFile: (file) => file === SPEC });
const quality = (own, options) => problem(own, { ...options, lens: 'quality' });
const passes = (own, options) => assert.equal(problem(own, options), null, JSON.stringify(own));

test('the names the reviews, the ladder and the breaker share', () => {
  assert.deepEqual(GROUNDS, ['check', 'form', 'plan', 'maker', 'program', 'outsider', 'world', 'secret']);
  assert.deepEqual(WHERES, ['name', 'release', 'address', 'new-place']);
  assert.deepEqual(HARMS, ['high', 'low']);
  assert.deepEqual(GROUND_KEYS, ['ground', 'where', 'guard', 'run']);
});

test('a blocker and a major name a ground of the list, and the refusal names those the item may give', () => {
  for (const severity of ['blocker', 'major']) {
    assert.match(problem({ severity }), new RegExp(`^has no ground, and a ${severity} names why it sends the item back: check, plan, maker, program, outsider, world or secret`));
    assert.match(problem({ severity, ground: '' }), /^has no ground/);
    assert.match(problem({ severity, ground: 'taste' }), /^ground reads taste; it must be check, plan, maker, program, outsider, world or secret$/);
    for (const shape of [['check'], { check: 'yes' }]) assert.match(problem({ severity, ground: shape }), /^ground reads no text; it must be /);
    for (const ground of ['check', 'maker', 'program', 'outsider', 'world']) passes({ severity, ground });
  }
  assert.match(problem({}, { form: FORM }), /: check, form, plan, maker, program, outsider, world or secret/);
});

test('a minor needs none, and one it carries is held like any other', () => {
  passes({ severity: 'minor' });
  passes({ severity: 'minor', ground: '' });
  passes({ severity: 'minor', ground: 'check' });
  assert.match(problem({ severity: 'minor', ground: 'taste' }), /^ground reads taste/);
  assert.match(problem({ severity: 'minor', ground: 'form' }), /^ground reads form, and the item has no closed form/);
});

test('form needs a closed form with every field, and plan an item without one', () => {
  passes({ ground: 'form' }, { form: FORM });
  for (const form of [null, { complete: false, present: true }]) {
    assert.match(problem({ ground: 'form' }, { form }), /^ground reads form, and the item has no closed form that says what may come back; .*ground: plan/);
    passes({ ground: 'plan', file: SPEC }, { form });
  }
  assert.match(problem({ ground: 'plan', file: SPEC }, { form: FORM }), /^ground reads plan, and the item has a closed form.*ground: form/);
});

test('a criterion without the line that says where its value is kept is ground plan, also beside a closed form', () => {
  const kept = (own, options = {}) => groundProblem({ severity: 'major', file: SPEC, line: 7, ground: 'plan', ...own }, { lens: 'contract', form: FORM, planFile: () => true, ...options });
  const only = ({ line }) => line === 7;
  for (const own of [FORM, null]) {
    assert.equal(kept({}, { form: own, kept: only }), null);
    assert.match(kept({ line: 8 }, { form: own, kept: only }), /^ground reads plan and its fix gives a Kept: line, which goes under a criterion: file and line name that criterion in the spec of the item, by its path from the root of the tree, and the fix gives the line as Kept: <table>\.<column>, another one than stands there\. A fix for any other sentence gives no such line$/);
  }
  assert.equal(kept({}, { form: null, kept: () => null }), null, 'a promise without an end');
  assert.match(kept({}, { kept: () => null }), /^ground reads plan, and the item has a closed form, .* ground: form\. Here plan is only for a criterion that promises a value at a later moment without a Kept: line that says where: file and line name it, and the fix gives the line Kept: <table>\.<column>$/);
  assert.match(kept({}, { lens: 'breaker', kept: () => true }), /^ground reads plan; it must be check, form, maker/, 'no attack rests on the plan');
});

test('plan names the sentence in the plan, never the code', () => {
  assert.match(problem({ ground: 'plan' }), /^ground reads plan and names src\/parcels\.ts; it names the sentence that promises too much, in the item's spec or the brief/);
});

test('a quality finding of correctness, errors or security carries a ground other than check at every severity', () => {
  for (const check of ['correctness', 'errors', 'security']) {
    for (const severity of ['blocker', 'major', 'minor']) {
      assert.match(quality({ check, severity, ground: 'check' }), new RegExp(`^ground reads check, and a finding of ${check} names who or what brings the fault about`));
      assert.match(quality({ check, severity }), /^has no ground, and .*goes under notes/);
      assert.equal(quality({ check, severity, ground: 'maker' }), null);
    }
  }
  for (const check of ['fit', 'readability', 'cost', 'leftovers', 'rule', 'lint']) {
    assert.equal(quality({ check, ground: 'check' }), null, check);
    assert.equal(quality({ check, severity: 'minor' }), null, check);
  }
  passes({ check: 'correctness', ground: 'check' });
});

test('a secret says where it stands and is never minor, and no other ground carries where', () => {
  for (const where of ['name', 'release']) {
    passes({ ground: 'secret', where });
    passes({ ground: 'secret', where, severity: 'blocker' });
  }
  for (const where of [undefined, '', 'log', ['name']]) {
    assert.match(problem({ ground: 'secret', where }), /^ground reads secret and .*where: name or release$/, String(where));
  }
  assert.match(problem({ ground: 'secret', where: 'name', severity: 'minor' }), /^ground reads secret and its severity minor; a secret that gets out is never below major/);
  assert.match(problem({ ground: 'secret', where: 'new-place' }), /^is a secret at a new place, which is an item of its own.*under notes, with where: new-place and harm: high/);
  for (const ground of ['check', undefined]) assert.match(problem({ severity: 'minor', ground, where: 'name' }), /^carries where, which says where a finding of ground secret stands/);
});

test('a secret in an address is held as a form finding: its item has a closed form, and its fix names a line of Allowed', () => {
  const address = (own, options) => problem({ ground: 'secret', where: 'address', fix: 'cut it', ...own }, options);
  for (const lens of ['contract', 'quality', 'breaker', 'intent']) {
    for (const form of [null, { complete: false, entries: FORM.entries }]) {
      assert.match(address({ fix: 'only the parcel name' }, { lens, form }), lens === 'intent' ? /has no closed form that says .* by ground: maker, program or outsider, or write where: new-place, an item of its own$/
        : /has no closed form that says .* by ground: maker, program or outsider, or write it under notes, with where: new-place and harm: high$/);
    }
    for (const fix of ['cut the key out', 'the parcel names', 'no_parcel nameless', undefined]) {
      assert.match(address({ fix }, { lens, form: FORM }), /its fix names no line of Allowed in the closed form: .* Allowed holds parcel name; sent-off \+ `re\.turn`$/, String(fix));
    }
    for (const fix of ['only the parcel name may stand there', 'let `Parcel  Name` through alone', 'print what "Sent-off + re.turn" gives']) assert.equal(address({ fix }, { lens, form: FORM }), null, fix);
    // What it asks for ends it on an item without the form as well.
    assert.equal(problem({ ground: 'outsider' }, { lens }), null);
  }
  assert.match(address({ fix: 'parcel name', severity: 'minor' }, { form: FORM }), /its severity minor/);
  assert.match(address({ where: 'log' }, { form: FORM }), /where: name, release or address$/);
});

test('a finding that asks for a stronger guard shows by a run what the guard let through, or it is a note', () => {
  const guard = (own, options) => problem({ ground: 'program', guard: 'true', ...own }, options);
  const RUN = 'node --test src/reads.test.ts stays green while the page prints the note of a courier';
  assert.equal(guard({ run: RUN }), null);
  assert.equal(guard({ run: RUN }, { lens: 'quality' }), null);
  for (const severity of ['blocker', 'major', 'minor']) {
    for (const lens of ['contract', 'quality']) {
      assert.match(guard({ severity }, { lens }), /^asks for a stronger guard and has no run: run names the command you ran on this commit and the wrong state the guard let through\. Without one it sends nothing back: write it under notes, with guard: true and harm: low$/);
    }
    for (const run of ['', ' ', 'none', 'None.', '-', 'n/a', 'yes', 'true', 'skipped', 'not executed', 'not executed yet, no time', 'npm test', 'not run, since the list is short', 'No run was needed here', 'nothing was run here', 'I did not run it', ['a b c']]) {
      assert.match(guard({ severity, run }), /^asks for a stronger guard and its run reads .+, which names no run and what it showed: run names the command /, String(run));
    }
  }
  for (const run of ['No red in npx vitest run while the page prints the courier', 'Not refused: node guard.cjs lets the courier through', '运行守卫后页面仍显示快递员', 'src/guard.test.ts: green']) assert.equal(guard({ run }), null, run);
  assert.match(guard({ run: RUN, ground: 'check' }), /^asks for a stronger guard and its ground reads check: name who reaches that wrong state, maker, program or outsider, or leave guard and run out where the criterion asks for what the guard let through$/);
  for (const lens of ['contract', 'intent']) assert.match(guard({ run: RUN, ground: 'secret', where: 'new-place' }, { lens }), /^is a secret, which sends an item back without a word on the guard that let it out: leave guard and run out$/);
  assert.match(guard({ run: RUN, ground: undefined }), /^has no ground/, 'the run does not stand in for its ground');
  for (const wrong of ['false', 'yes', '']) assert.match(guard({ guard: wrong, run: RUN }), new RegExp(`^guard reads ${wrong}; it is true on a finding that asks for a stronger guard`));
  assert.match(problem({ ground: 'check', run: RUN }), /^carries run, which stands beside guard: true alone: what you ran goes under evidence$/);
  // An intent review takes no notes, and an attack is a run by itself.
  assert.match(guard({}, { lens: 'intent' }), /Without one it is minor$/);
  assert.equal(guard({ severity: 'minor', ground: undefined }, { lens: 'intent' }), null);
  assert.match(guard({ run: RUN }, { lens: 'breaker' }), /^carries guard or run, and an attack is a run already, which stands under shown/);
  assert.equal(guard({ mutant: 'm1' }), null, 'a survivor of the runner');
});

test('each reader but the breaker hears when a guard sends an item back', () => {
  const line = (options) => named(options).get('guard');
  const contract = line({ lens: 'contract', form: null });
  assert.match(contract, /^ {2}ground guard: a finding whose one fault is that a guard or a test could hold more than its criterion asks, .* carries guard: true, and run: the command you ran on this commit and the wrong state the guard let through, /);
  assert.match(contract, / Without such a run it goes under notes with guard: true and harm: low, for the next item on those facts\. What a criterion asks and its test does not hold stays ground: check without guard, a typed copy of a set its criterion derives among them$/);
  assert.equal(line({ lens: 'quality', form: FORM }), contract);
  assert.match(line({ lens: 'intent' }), / Without such a run it is minor\. /);
  assert.equal(line({ lens: 'breaker', form: FORM }), undefined);
});

test('a survivor the runner writes needs no ground', () => {
  passes({ mutant: '1' });
});

test('a secret in a name or a release is the light one, whatever its severity', () => {
  for (const where of ['name', 'release']) assert.equal(lightSecret({ ground: 'secret', where, severity: 'blocker' }), true);
  for (const own of [{ ground: 'secret', where: 'address' }, { ground: 'secret', where: 'new-place' }, { ground: 'maker', where: 'name' }, { where: 'name' }, {}]) {
    assert.equal(lightSecret(own), false, JSON.stringify(own));
  }
});

/** The lines by the word each opens with after `ground`. */
const named = (options) => new Map(groundLines(options).map((line) => [/^ {2}ground ([\w-]+)/.exec(line)[1], line]).reverse());
/** The lines that ask where a value is kept. */
const asked = (options) => groundLines(options).filter((line) => line.includes('no line Kept: under it'));

test('every line a dispatch prints opens with ground, and names only what the item may give', () => {
  for (const lens of ['contract', 'quality', 'intent']) {
    for (const line of groundLines({ lens, form: null })) assert.match(line, /^ {2}ground \S/);
  }
  const without = named({ lens: 'contract', form: null });
  assert.match(without.get('of'), /check, plan, maker, program, outsider, world or secret/);
  assert.equal(without.has('form'), false);
  assert.match(without.get('plan'), /the spec or the brief.*never the code/);
  const held = named({ lens: 'contract', form: FORM });
  assert.match(held.get('of'), /check, form, plan, maker, program, outsider, world or secret/);
  assert.match(held.get('plan'), /^ {2}ground plan: a criterion promises a value or a sentence at a later moment than the act that made it, a retry, a restart, a second run of the same input, another screen or an export, and no line Kept: under it names the column that keeps it or the sum over stored rows\. file and line name that criterion in the spec, and the fix gives the line: Kept: <table>\.<column>\. A criterion that says the value is absent then, and what shows instead, owes none$/);
  assert.deepEqual([{ form: null }, { lens: 'quality', form: FORM }, { lens: 'intent' }, { lens: 'breaker', form: FORM }, { lens: 'breaker', form: null }].map((options) => asked({ lens: 'contract', ...options }).length), [1, 1, 1, 0, 0]);
  assert.equal(new Set([{ lens: 'contract', form: null }, { lens: 'quality', form: FORM }, { lens: 'intent' }].map((options) => asked(options)[0])).size, 1, 'one reader of several items hears it once');
  assert.match(held.get('form'), /Finding.*a line of Allowed, never a new form to recognise/);
});

test('the lines say what each ground is, where a secret stands and what goes under notes', () => {
  const lines = named({ lens: 'contract', form: null });
  for (const ground of ['check', 'maker', 'world', 'secret']) assert.ok(lines.has(ground), ground);
  assert.match(lines.get('maker'), /^ {2}ground maker, program or outsider: .*the user's steps.*with its version.*the outsider who can reach it.*reads the input does not count/);
  assert.match(lines.get('secret'), /where: name, release or address\. Any other place /);
  assert.match(lines.get('address'), /^ {2}ground address: the item has no closed form, so a secret in one takes no where: address\. Name who reaches it by ground: maker, program or outsider, or write it under notes, with where: new-place and harm: high$/);
  for (const lens of ['contract', 'quality', 'breaker']) {
    assert.match(named({ lens, form: FORM }).get('address'), /^ {2}ground address: a secret in one is held to the closed form, so the fix names a line of Allowed, never a new form to recognise$/);
  }
  assert.match(lines.get('secret'), /notes with where: new-place and harm: high/);
  assert.match(lines.get('none'), /a test, a document or a comment.*minor.*notes:.*file, line, evidence and harm: high or low/);
  assert.match(lines.get('none'), /delta/);
  assert.match(named({ lens: 'quality', form: null }).get('at'), /correctness, errors or security.*other than check/);
  assert.equal(lines.has('at'), false);
});

test('an intent review judges form and plan by the owner of the finding, and is asked for no notes of its own', () => {
  const lines = named({ lens: 'intent' });
  assert.match(lines.get('of'), /check, form, plan, maker/);
  assert.match(lines.get('form'), /owner/);
  assert.match(lines.get('plan'), /owner/);
  assert.match(lines.get('none'), /minor/);
  assert.doesNotMatch([...lines.values()].join('\n'), /under notes/);
  assert.match(problem({}, { lens: 'intent' }), /^has no ground/);
  // It takes no note, so a secret at a new place is a finding there and holds the gate.
  assert.match(lines.get('secret'), /where: name, release, address or new-place\. A new place is an item of its own/);
  const address = groundLines({ lens: 'intent' }).filter((line) => line.startsWith('  ground address'));
  assert.equal(address.length, 2);
  assert.match(address[0], /^ {2}ground address, where the owner has a closed form: .* the fix names a line of Allowed/);
  assert.match(address[1], /^ {2}ground address, where the owner has no closed form: a secret in one takes no where: address\. .*, or write where: new-place, an item of its own$/);
  passes({ ground: 'secret', where: 'new-place' }, { lens: 'intent' });
  assert.match(problem({ ground: 'secret' }, { lens: 'intent' }), /where: name, release or new-place$/);
  assert.match(problem({ ground: 'secret' }, { lens: 'intent', form: FORM }), /where: name, release, address or new-place$/);
});
