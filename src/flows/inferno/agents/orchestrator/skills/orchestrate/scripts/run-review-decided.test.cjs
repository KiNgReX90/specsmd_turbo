'use strict';

/**
 * The decision a review asks for, in the item before the next builder (run-review-decided.cjs): after a finding that came
 * back, and after one that says a sentence of the plan promises over a set without an end.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { STATE, git, write } = require('./review-fixture.cjs');
const { BRIEF, CRITERIA, EDGES, FORM, LEDGER, NEW, QUALITY, REVIEW, SPEC, commit, finding, onRecord, parcel, say } = require('./run-review-decided-fixture.cjs');
const lib = require('./run-lib.cjs');
const { decisionOwed } = require('./run-review-decided.cjs');
const { loadItems } = require('./run-frontier.cjs');
const { nextLine, nextLines } = require('./run-review-ladder.cjs');

const item = (tree) => lib.readLedger(tree).intents[0].items[0];
const owed = (tree) => decisionOwed(tree, 'alpha', item(tree));
const REPEAT = { misses: 2, weight: 'repeat', findings: [finding({ repeat: 'true' })] };
const JUDGES = { input: 'program', form: {} };
const PLAN = finding({ file: SPEC, ground: 'plan' });
/** The line of `text` in the file `rel`, as a finding numbers it. */
const lineOf = (tree, rel, text) => fs.readFileSync(path.join(tree, rel), 'utf8').split('\n').findIndex((line) => line.includes(text)) + 1;
/** One row more of Edge Cases. */
const MORE = '| A name with a dash | It is shown whole | `src/a.test.ts` :: dash |';
/** What an item without a closed form is told it lacks. */
const BARE = 'it still lacks an entry - <name>: <text> under Input, Out, Allowed and Else, and a text under Lost, Harm, Finding and Proof';
/** A commit that says the spec anew. */
const decide = (tree, spec, message = 'the decision stands in the item') => {
  say(tree, spec);
  return commit(tree, message);
};

test('a repeat on a text somebody else wrote waits for another Allowed or Else in a complete closed form, or another criterion beside it', () => {
  const { tree } = parcel({ spec: JUDGES });
  onRecord(tree, REPEAT);
  assert.equal(owed(tree), `a finding repeats an earlier round, and its decision does not stand in the item: commit what may come out into ## Closed form of ${SPEC}, ` +
    'each entry with its source, under Allowed or Else, or, where the form is right, an acceptance criterion that changed, in a commit that changes no code: no builder starts before it. ' +
    'One case more under Proof or a row of Edge Cases decides nothing');
  const held = (spec, why, lacks = null) => {
    decide(tree, spec);
    const told = owed(tree) || 'null';
    assert.ok(told.includes(`commit what may come out into ## Closed form of ${SPEC}${lacks ? ` (${lacks})` : ''}, each entry with its source, `), `${why}: ${told}`);
    assert.equal(told.includes('an acceptance criterion that changed'), !lacks, why);
  };
  held({ ...JUDGES, form: { Proof: `${FORM.Proof}\n\`src/a.test.ts\` :: a name with a dash` } }, 'one case more');
  held({ ...JUDGES, form: { Proof: '- one other proof: `src/a.ts`' }, edges: [...EDGES, MORE] }, 'nor another proof and a row of Edge Cases');
  held({ ...JUDGES, criteria: ['The name comes from the row'], form: { Harm: '' } }, 'a criterion beside a form that lacks a field', 'it still lacks a text under Harm');
  held({ ...JUDGES, form: { Lost: 'None of 400 real rows.', Input: '- carrier list: version 5' } }, 'neither is what comes out');
  held({ ...JUDGES, form: { Allowed: FORM.Allowed.replace(/ /g, '  ') } }, 'spaces alone');
  held({ ...JUDGES, form: { Allowed: FORM.Allowed.replace('parcel', 'Parcel'), Proof: FORM.Proof.replace('a marker', 'A marker') } }, 'a capital alone');
  held({ ...JUDGES, form: { Allowed: '- nothing: a fixed word', Harm: '' } }, 'a form that lacks a field', 'it still lacks a text under Harm');
  held({ ...JUDGES, form: { Allowed: 'A fixed word, and nothing else.' } }, 'a decision in a sentence, which no reader takes by its name',
    'it still lacks an entry - <name>: <text> under Allowed');
  held({ ...JUDGES, form: { Else: '', Lost: '', Proof: '' } }, 'an entry and two texts', 'it still lacks an entry - <name>: <text> under Else, and a text under Lost and Proof');
  held({ ...JUDGES, form: { Out: '- page:' } }, 'a name without a text', 'it still lacks an entry - <name>: <text> under Out');
  held({ input: 'program' }, 'no form at all', BARE);
  for (const spec of [{ form: { Allowed: '- one other entry: `src/a.ts`' } }, { form: { Else: FORM.Else.replace('unknown', 'no name') } }, { criteria: ['The name comes from the row'] }]) {
    decide(tree, { ...JUDGES, ...spec });
    assert.equal(owed(tree), null, JSON.stringify(spec));
  }
});

test('another outcome in the table of ways in against places is a decision, and one way or place more is none', () => {
  const table = (cell, more = '') => ({ ...JUDGES, form: { Out: `- page: \`src/a.ts\`\n- print: \`src/b.ts\`\n\n| Input | page | print |\n| --- | --- | --- |\n| carrier list | parcel name | ${cell} |${more}` } });
  const { tree } = parcel({ spec: table('parcel name') });
  onRecord(tree, REPEAT);
  decide(tree, table('`Parcel  name`'));
  assert.notEqual(owed(tree), null, 'the same outcome in other marks');
  decide(tree, table('parcel name', '\n| old rows | never | name column |'));
  assert.notEqual(owed(tree), null, 'a way in more, which is an item of its own');
  decide(tree, table('name column'));
  assert.equal(owed(tree), null, 'the print says what all else becomes');
});

test('a repeat on our own text waits for a criterion that changed, and a row of Edge Cases is none', () => {
  for (const [spec, settled] of [
    [{ criteria: ['The page shows the name on the parcel, a dash too', CRITERIA[1]] }, true],
    [{ criteria: CRITERIA.slice(0, 1) }, true],
    [{ edges: [...EDGES, MORE] }, false],
    [{ criteria: ['The page shows the name on the parcel, a dash too', CRITERIA[1]], edges: [...EDGES, MORE] }, true],
    [{ criteria: [...CRITERIA].reverse() }, false],
    [{ criteria: [CRITERIA[0].replace('The page', 'the Page'), CRITERIA[1]] }, false],
    [{ edges: [EDGES[0].replace('Both', 'both')] }, false],
    [{ criteria: [`${CRITERIA[0]} (gate: npm run lint)`, CRITERIA[1]] }, false],
    [{ edges: [] }, false],
    [{ edges: [EDGES[0].replace(/\| /g, '|  ')] }, false],
    [{ more: ' A name with a dash is shown whole.' }, false],
    [{ form: {} }, true],
    [{ input: 'person' }, false],
    [JUDGES, true],
  ]) {
    const { tree } = parcel();
    onRecord(tree, REPEAT);
    assert.match(owed(tree), /: commit it into \S+a-one\.md as an acceptance criterion that changed, in a commit that changes no code: no builder starts before it\. One case more .* decides nothing$/);
    decide(tree, spec);
    assert.equal(owed(tree) === null, settled, JSON.stringify(spec));
  }
});

test('the decision counts once it is committed, in a commit that changes nothing outside the ledger', () => {
  const { tree } = parcel({ spec: JUDGES });
  onRecord(tree, REPEAT);
  const other = { ...JUDGES, form: { Allowed: '- nothing: a fixed word' } };
  say(tree, other);
  assert.notEqual(owed(tree), null, 'not committed');
  write(tree, 'src/a.ts', 'export const a = 3;\n');
  commit(tree, 'the spec beside the code');
  assert.notEqual(owed(tree), null, 'a commit of the code');
  write(tree, '.specs-inferno/standards/code.md', '# Code\n');
  decide(tree, { ...other, more: ' Again.' }, 'the spec beside a rule file, which is a product of an item');
  assert.notEqual(owed(tree), null, 'a rule file is no ledger');
  write(tree, BRIEF, '# Intent: Alpha\n\nAs decided.\n');
  decide(tree, { ...other, more: ' Once more.' }, 'the spec beside the brief');
  assert.equal(owed(tree), null);
  onRecord(tree, { ...REPEAT, misses: 3 });
  assert.notEqual(owed(tree), null, 'the next repeat asks for a decision of its own');
});

test('a finding of ground plan waits for a complete form, or for its sentence to leave the file it names', () => {
  const planned = () => {
    const { tree } = parcel();
    onRecord(tree, { findings: [finding(), { ...PLAN, line: lineOf(tree, SPEC, CRITERIA[0]) }] });
    return tree;
  };
  const tree = planned();
  const line = lineOf(tree, SPEC, CRITERIA[0]);
  assert.equal(owed(tree), `a finding says that ${SPEC}:${line} promises over a set without an end: commit what may come out into ## Closed form of ${SPEC} (${BARE}), each entry with its source, ` +
    `or take that sentence out of ${SPEC}, or, for a set that the code or the schema holds, put the command that prints it under that criterion, as the line Derived: \`<command>\`, in a commit that changes no code: no builder starts before it`);
  decide(tree, { criteria: [...CRITERIA, 'One more promise'], more: '\n\nA line more.' });
  assert.notEqual(owed(tree), null, 'the sentence stands, on another line');
  const ticked = fs.readFileSync(path.join(tree, SPEC), 'utf8').replace(`- [ ] ${CRITERIA[0]}`, `- [x] ${CRITERIA[0]}`);
  write(tree, SPEC, ticked);
  commit(tree, 'a tick');
  assert.notEqual(owed(tree), null, 'a ticked box changes no sentence');
  decide(tree, { criteria: [CRITERIA[0].toUpperCase(), CRITERIA[1]] });
  assert.notEqual(owed(tree), null, 'the sentence in capitals is the same one');
  decide(tree, { criteria: ['The page shows one of the three names of the shop', CRITERIA[1]] });
  assert.equal(owed(tree), null, 'the sentence left');
  const formed = planned();
  decide(formed, { form: {} });
  assert.equal(owed(formed), null, 'the item has its closed form');
  const lacking = planned();
  decide(lacking, { form: { Proof: '' } });
  assert.ok((owed(lacking) || '').includes(`## Closed form of ${SPEC} (it still lacks a text under Proof), each entry`), owed(lacking));
});

test('a finding that asks where a value is kept is answered by the line under its criterion, and by no form', () => {
  const [first, second] = CRITERIA;
  const asks = (spec = {}) => {
    const { tree } = parcel({ spec });
    onRecord(tree, { findings: [{ ...PLAN, line: lineOf(tree, SPEC, first), fix: '"Kept: parcels.name"' }] });
    return tree;
  };
  const kept = (criterion, line = '  Kept: parcels.name') => `${criterion}\n${line}`;
  for (const spec of [{}, JUDGES]) {
    const tree = asks(spec);
    assert.equal(owed(tree), `a finding says that ${SPEC}:${lineOf(tree, SPEC, first)} promises a value at a later moment and not where it is kept: commit the line Kept: <table>.<column> under that criterion, ` +
      'or a sum over such columns, or say there that the value is absent then and what shows instead, in a commit that changes no code: no builder starts before it');
    decide(tree, { ...spec, criteria: [first, kept(second)] });
    assert.notEqual(owed(tree), null, 'the line stands under another criterion');
    decide(tree, { input: 'program', form: { Allowed: '- nothing: a fixed word' } });
    assert.notEqual(owed(tree), null, 'a closed form keeps no value');
    for (const line of ['  Kept:', '  Kept: the import keeps it', '  - Kept: parcels.name']) {
      decide(tree, { ...spec, criteria: [kept(first, line), second] });
      assert.notEqual(owed(tree), null, `a line that says no column where it is read: ${line}`);
    }
    decide(tree, { ...spec, criteria: [kept(first), second] });
    assert.equal(owed(tree), null, 'the line');
  }
  const gone = asks();
  decide(gone, { criteria: ['After a restart the name is absent, and the page shows `unknown`', second] });
  assert.equal(owed(gone), null, 'the criterion says the value is absent then');
  // A promise without an end is another finding, which the line does not answer.
  const { tree } = parcel();
  onRecord(tree, { findings: [{ ...PLAN, line: lineOf(tree, SPEC, first) }] });
  decide(tree, { criteria: [kept(first), second] });
  assert.match(owed(tree), /promises over a set without an end/);
  // And a repeat is decided by it, since it says what the builder guessed.
  onRecord(tree, REPEAT);
  decide(tree, { criteria: [kept(first), kept(second, '  Kept:')] });
  assert.notEqual(owed(tree), null, 'an empty line decides nothing');
  decide(tree, { criteria: [kept(first, '  Kept: parcels.label'), second] });
  assert.equal(owed(tree), null);
});

test('the command that derives a set is the decision on it, for a repeat and for a promise over a set without an end', () => {
  const [first, second] = CRITERIA;
  const derived = (criterion, command = 'node tools/names.cjs') => `${criterion}\n  Derived: ${command && `\`${command}\``}`;
  const { tree } = parcel();
  onRecord(tree, REPEAT);
  decide(tree, { criteria: [derived(first, ''), second] });
  assert.notEqual(owed(tree), null, 'a line without a command decides nothing');
  decide(tree, { criteria: [derived(first), second] });
  assert.equal(owed(tree), null, 'the line');

  const asks = (spec, named = first) => {
    const { tree: one } = parcel({ spec });
    onRecord(one, { findings: [{ ...PLAN, line: lineOf(one, SPEC, named) }] });
    return one;
  };
  const open = asks({});
  decide(open, { criteria: [first, derived(second)] });
  assert.match(owed(open) || '', /promises over a set without an end/, 'the line stands under another criterion');
  decide(open, { criteria: [derived(first, 'echo parcel'), second] });
  assert.match(owed(open) || '', /promises over a set without an end/, 'a set that is typed has no end either');
  decide(open, { criteria: [derived(first), second] });
  assert.equal(owed(open), null);
  const spec = { criteria: [derived(first), second] };
  for (const named of [first, 'Derived: ']) {
    const other = asks(spec, named);
    decide(other, { criteria: [derived(first), 'The name comes from the row'] });
    assert.notEqual(owed(other), null, `${named}: the command that the reviewer read`);
    decide(other, { criteria: [derived(first, 'node tools/names.cjs --all'), second] });
    assert.equal(owed(other), null, `${named}: a better command`);
  }
});

test('a wrong line is answered by another one, and a criterion of two lines by either', () => {
  const [first, second] = CRITERIA;
  const spec = (...lines) => ({ criteria: [[first, ...lines].join('\n'), second] });
  for (const named of [first, 'on the page', 'Kept: parcels.skipped']) {
    const { tree } = parcel({ spec: spec('  on the page', '  Kept: parcels.skipped') });
    onRecord(tree, { findings: [{ ...PLAN, line: lineOf(tree, SPEC, named), fix: '"Kept: parcels.name"' }] });
    decide(tree, spec('  on the page'));
    assert.notEqual(owed(tree), null, `${named}: the line alone gone`);
    decide(tree, spec('  on the page', '  Kept: parcels.name'));
    assert.equal(owed(tree), null, named);
  }
});

test('a light secret that came back asks for no decision beside a sentence of the plan that did', () => {
  const back = (also) => {
    const { tree } = parcel();
    write(tree, BRIEF, '# Intent: Alpha\n\n## Goal\n\nEvery name there is shows.\n');
    commit(tree, 'the brief');
    onRecord(tree, { weight: 'repeat', findings: [finding({ file: BRIEF, line: 5, ground: 'plan', repeat: 'true' }), finding({ ground: 'secret', where: 'name', repeat: 'true', ...also })] });
    write(tree, BRIEF, '# Intent: Alpha\n\n## Goal\n\nThe name on the parcel shows.\n');
    commit(tree, 'the sentence left the brief');
    return owed(tree);
  };
  assert.equal(back({}), null);
  assert.match(back({ where: 'address' }) || 'null', /a finding repeats an earlier round/, 'any other secret does');
});

test('a sentence of the brief counts as the item\'s, and one that came back is answered like the others of its ground', () => {
  for (const repeat of [{}, { repeat: 'true' }]) {
    const { tree } = parcel();
    write(tree, BRIEF, '# Intent: Alpha\n\n## Goal\n\nEvery name there is shows.\n');
    commit(tree, 'the brief');
    onRecord(tree, { weight: repeat.repeat ? 'repeat' : 'serious', findings: [finding()], quality: [finding({ id: 'Q1', ground: 'plan', file: BRIEF, line: 5, ...repeat })] });
    assert.match(owed(tree), /a finding says that \S+brief\.md:5 promises .* or take that sentence out of \S+brief\.md, in a commit /);
    write(tree, BRIEF, '# Intent: Alpha\n\n## Goal\n\nThe names on the parcel show.\n');
    write(tree, 'src/a.ts', 'export const a = 3;\n');
    commit(tree, 'the sentence left the brief beside the code');
    assert.notEqual(owed(tree), null);
    write(tree, BRIEF, '# Intent: Alpha\n\n## Goal\n\nThe name on the parcel shows.\n');
    commit(tree, 'the sentence left the brief');
    assert.equal(owed(tree), null);
  }
});

test('the item is held to the review on record, and not to one that is written anew', () => {
  const { tree } = parcel();
  onRecord(tree, { findings: [{ ...PLAN, line: 18 }] });
  write(tree, REVIEW, 'item: a-one\nverdict: clean\nfiles: [src/a.ts]\n');
  assert.notEqual(owed(tree), null);
  const plain = parcel();
  onRecord(plain.tree, {});
  assert.equal(owed(plain.tree), null, 'a first fix on the code alone');
  write(plain.tree, QUALITY, 'item: a-one\nverdict: fix\nfiles: [src/a.ts]\nfindings:\n  - id: Q1\n    ground: plan\n');
  assert.equal(owed(plain.tree), null);
});

test('an old intent, and an item no fix is open on, owe nothing', () => {
  for (const state of [STATE, NEW.replace('0.1.86', '0.1.85')]) {
    const { tree } = parcel({ state, spec: JUDGES });
    onRecord(tree, { ...REPEAT, findings: [finding({ repeat: 'true' }), { ...PLAN, line: 18 }] });
    assert.equal(owed(tree), null);
  }
  const { tree } = parcel({ spec: JUDGES });
  assert.equal(owed(tree), null, 'no review yet');
  onRecord(tree, REPEAT);
  assert.equal(decisionOwed(tree, 'alpha', { ...item(tree), review: 'settled' }), null);
  assert.equal(decisionOwed(tree, 'alpha', { ...item(tree), id: 'a-two' }), null, 'no record of that item');
});

test('the decision is found after a fold and a rebase, and a clone cut off at the record says how to find it', () => {
  const { fixture, tree } = parcel({ spec: JUDGES });
  const { tree: planned, fixture: beside } = parcel();
  for (const [at, root, review, spec] of [
    [tree, fixture.root, REPEAT, { ...JUDGES, form: { Allowed: '- nothing: a fixed word' } }],
    [planned, beside.root, { findings: [{ ...PLAN, line: lineOf(planned, SPEC, CRITERIA[0]) }] }, { criteria: CRITERIA.slice(1) }],
  ]) {
    onRecord(at, review);
    write(root, 'docs/b.md', 'the base moved\n');
    commit(root, 'main moves');
    git(at, ['merge', '-q', '--no-edit', 'main']);
    assert.notEqual(owed(at), null, 'a fold decides nothing');
    git(at, ['rebase', '-q', 'main']);
    assert.notEqual(owed(at), null, 'neither does a rebase');
    decide(at, spec);
    assert.equal(owed(at), null);
    write(root, 'docs/b.md', 'the base moved again\n');
    commit(root, 'main moves again');
    git(at, ['merge', '-q', '--no-edit', 'main']);
    assert.equal(owed(at), null, 'after a fold');
    git(at, ['rebase', '-q', 'main']);
    assert.equal(owed(at), null, 'after a rebase');
  }
  const moved = parcel();
  onRecord(moved.tree, { findings: [{ ...PLAN, line: lineOf(moved.tree, SPEC, CRITERIA[0]) }] });
  decide(moved.tree, { more: '\n\nA line more above it.' });
  write(moved.fixture.root, 'docs/b.md', 'the base moved\n');
  commit(moved.fixture.root, 'main moves');
  git(moved.tree, ['rebase', '-q', 'main']);
  const other = path.join(path.dirname(moved.fixture.root), 'other');
  git(path.dirname(moved.fixture.root), ['clone', '-q', '--single-branch', '--branch', 'inferno-intent/alpha-00000000T000000Z', `file://${moved.fixture.root}`, other]);
  assert.notEqual(owed(other), null, 'a clone that lacks the commit its reviewer read');
  const shallow = path.join(path.dirname(fixture.root), 'shallow');
  git(path.dirname(fixture.root), ['clone', '-q', '--depth', '1', '--branch', 'inferno-intent/alpha-00000000T000000Z', `file://${fixture.root}`, shallow]);
  assert.match(owed(shallow), /^this clone is cut off at the review on record, .*: run git fetch --unshallow$/);
  git(shallow, ['fetch', '-q', '--unshallow']);
  assert.equal(owed(shallow), null);
});

test('the next lines say what to commit first, and read as they did once it stands', () => {
  const { tree } = parcel({ spec: JUDGES });
  onRecord(tree, REPEAT);
  const next = () => nextLines(tree, 'alpha', item(tree), {}).join('\n');
  const open = next();
  assert.match(open, /^first, right before the strong builder of a-one starts: /, 'the line of the oracle says it, and no other');
  assert.match(open, new RegExp('which is no new ask, and so does an answer that leaves out what to commit next: commit what may come out into ## Closed form of ' +
    `${SPEC}, each entry with its source, under Allowed or Else, or, where the form is right, an acceptance criterion that changed, in a commit that changes no code: no builder starts before it\\. One case more under Proof or a row of Edge Cases decides nothing\\. Then its decision goes to the warm strong builder`));
  decide(tree, { ...JUDGES, form: { Allowed: '- nothing: a fixed word' } });
  const { rules, ...old } = item(tree);
  const said = next().split('\n');
  assert.match(said.pop(), /add --sweep /, 'the line of its sweep alone is new (run-correction.cjs)');
  assert.equal(said.join('\n'), nextLines(tree, 'alpha', old, {}).join('\n'));
  assert.match(next(), /which is no new ask, then its decision goes to the warm strong builder/);
  assert.equal(nextLine('a-one', item(tree), {}), nextLine('a-one', old, {}), 'a caller that names no tree');
});

test('a finding on the plan goes to the orchestrator before the builder, and frontier and the dispatch read its sentence at the same commit', () => {
  const { tree } = parcel();
  const read = git(tree, ['rev-parse', 'HEAD']);
  const line = lineOf(tree, SPEC, CRITERIA[0]);
  decide(tree, { more: '\n\nA line more above it.' });
  onRecord(tree, { findings: [finding(), { ...PLAN, line }] });
  const ledger = fs.readFileSync(path.join(tree, LEDGER), 'utf8');
  write(tree, LEDGER, ledger.replace(/review_commit: \w+/, `review_commit: ${read}`));
  const [first, second, third] = nextLines(tree, 'alpha', item(tree), {});
  assert.equal(first, `next orchestrator: ${owed(tree)}`);
  assert.match(second, /^first, right before the strong builder of a-one starts: run\.cjs dispatch-log alpha --item a-one /);
  assert.match(third, /^next strong /);
  decide(tree, { more: '\n\nA line more above it.', criteria: ['The page shows one of the three names of the shop', CRITERIA[1]] });
  const [held] = loadItems(tree, lib.readLedger(tree).intents[0]);
  for (const one of [item(tree), held]) {
    assert.equal(decisionOwed(tree, 'alpha', one), null, 'the sentence its reviewer read left');
    assert.match(nextLines(tree, 'alpha', one, {})[0], /^first, right before the strong builder/);
  }
  assert.notEqual(decisionOwed(tree, 'alpha', { ...held, review_commit: undefined }), null, 'the line of the record is another one');
});

test('review says how a finding on the plan is settled: alone as the whole correction, beside the code before its builder', () => {
  const review = (findings, state) => {
    const h = parcel(state ? { state } : {});
    onRecord(h.tree, { findings });
    const result = h.at(['review', '--item', 'a-one']);
    assert.equal(result.code, 2, result.all);
    return result.out.split('\n').filter((line) => /^(next|first)\b/.test(line));
  };
  const own = /^next orchestrator: a finding asks to change \S+a-one\.md, which no builder may edit: commit that fix yourself, in one commit that changes no code, /;
  const alone = review([PLAN]);
  assert.equal(alone.length, 1, alone.join('\n'));
  assert.match(alone[0], /^next orchestrator: a finding says that \S+a-one\.md:1 promises over a set without an end: commit what may come out into ## Closed form of .* That commit is the whole correction: run run\.cjs review --item a-one .* after it$/);
  const mixed = review([PLAN, finding({ ground: 'maker' })]);
  assert.deepEqual(mixed.map((line) => line.split(/[ ,:]/, 2).join(' ')), ['next orchestrator', 'first ', 'next strong', 'next orchestrator']);
  assert.match(mixed[3], new RegExp(`${own.source}before that builder starts$`));
  const old = review([finding({ file: SPEC }), finding()], STATE);
  assert.match(old[old.length - 1], new RegExp(`${own.source}then run run\\.cjs review --item a-one `));
});
