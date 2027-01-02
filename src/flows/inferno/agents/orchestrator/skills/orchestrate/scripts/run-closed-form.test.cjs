'use strict';

/**
 * The one reader of `input:` and of `## Closed form` in a work item (run-closed-form.cjs): who wrote the text an
 * item's code judges, what may come out of it, and what becomes of all else.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { execFileSync } = require('node:child_process');

const { FIELDS, INPUTS, formAt, formOf, readForm } = require('./run-closed-form.cjs');
const { tempDir } = require('./test-temp.cjs');
const { writeFile } = require('./test-write.cjs');

/** The eight fields of an Acme Shop item that prints the name of a parcel out of the list a carrier sends. */
const FORM = {
  Input: '- carrier list: written by the program of the carrier, version 4',
  Out: '- parcel page: `src/page.ts`\n- the mail to the buyer: `src/mail.ts`, outside the item\n\n| Input | parcel page | `the mail to the buyer` |\n| --- | --- | --- |\n| carrier list | parcel name | address  column |',
  Allowed: '- parcel name: the `name` of a row of `src/parcels.ts`\n- the word none: a row without a parcel',
  Else: '- name column: prints `unknown`\n- address column: stays empty',
  Lost: '3 of 412 real rows print `unknown`.',
  Harm: 'A buyer whose address stands on the page of another.',
  Finding: 'A word in the output that no row of Allowed gives.',
  Proof: '`test/parcels.test.ts` :: a marker in every column never comes out',
};
const formText = (fields = FORM) => `## Closed form\n\n${Object.entries(fields).map(([name, text]) => `### ${name}\n\n${text}\n`).join('\n')}`;

/** A work item with the front matter lines `input` under its complexity and the section `form` behind its criteria. */
const spec = (input, form = '') => `---
id: parcel-name
complexity: low
${input}${input && '\n'}mode: autopilot
---

# Work Item: parcel-name

## Description

### Input

A heading of the description is no field of the form.

## Acceptance Criteria

- [ ] A parcel prints its name

${form}
## Edge Cases

None.
`;
const entriesFor = (input, fields) => readForm(spec(input, formText({ ...FORM, ...fields }))).entries;

test('the names the plan, the dispatch and the review share', () => {
  assert.deepEqual(FIELDS, ['Input', 'Out', 'Allowed', 'Else', 'Lost', 'Harm', 'Finding', 'Proof']);
  assert.deepEqual(INPUTS, ['own', 'person', 'program', 'events']);
});

test('input: is read as a list from one value, from several on a line and from a list, and judges is true for all but own', () => {
  const read = (input) => { const { input: values, judges } = readForm(spec(input)); return [values, judges]; };
  assert.deepEqual(read('input: own'), [['own'], false]);
  for (const one of ['input: program', 'input: [program]', 'input: "program"', 'input: program # the lockfile', 'input:\n  - program']) {
    assert.deepEqual(read(one), [['program'], true], one);
  }
  for (const two of ['input: [person, program]', 'input: person, program', 'input:\n  - person\n  - program', 'input: [person, program, person]']) {
    assert.deepEqual(read(two), [['person', 'program'], true], two);
  }
  for (const none of ['', 'input:', 'input: []', 'input: ""']) assert.deepEqual(read(none), [[], false], none);
  assert.deepEqual(read('input: events'), [['events'], true]);
  assert.deepEqual(read('input: [own, person]'), [['own', 'person'], true]);
  assert.deepEqual(read('input: lockfile'), [['lockfile'], true], 'a value outside the four is given as it stands, for plan lint to refuse');
});

test('input: counts in the front matter alone, and another key no reader takes hides it nowhere', () => {
  assert.deepEqual(readForm('# Work Item\n\ninput: program\n').input, []);
  assert.deepEqual(readForm(spec('').replace('A parcel prints', 'input: program prints')).input, []);
  assert.deepEqual(readForm(spec('title: "a \\d in a name"\ninput: program')).input, ['program'], 'a history nobody can repair still reads');
  assert.deepEqual(readForm(spec('data:\n  input: person\ninput: program')).input, ['program']);
});

test('an item without the section has no field of it, and is not complete', () => {
  const form = readForm(spec('input: own'));
  assert.deepEqual([form.present, form.complete, form.missing], [false, false, FIELDS]);
  assert.deepEqual([form.entries, form.cells], [{ Input: [], Out: [], Allowed: [], Else: [] }, []]);
  assert.deepEqual(Object.keys(form), ['input', 'judges', 'present', 'fields', 'entries', 'cells', 'missing', 'complete']);
  assert.deepEqual(readForm('').missing, FIELDS);
});

test('a form with all eight fields is complete, and gives each as it was written', () => {
  const form = readForm(spec('input: program', formText()));
  assert.deepEqual([form.present, form.complete, form.missing], [true, true, []]);
  assert.deepEqual(form.fields, FORM);
});

test('a field that is absent, empty or says None. is missing, by its name', () => {
  for (const name of FIELDS) {
    const { [name]: gone, ...rest } = FORM;
    for (const fields of [rest, { ...FORM, [name]: '' }, { ...FORM, [name]: 'None.' }, { ...FORM, [name]: '(none)' }, { ...FORM, [name]: '- none' }]) {
      const form = readForm(spec('input: program', formText(fields)));
      assert.deepEqual([form.present, form.complete, form.missing], [true, false, [name]], `${name}: ${gone}`);
    }
  }
  const counted = readForm(spec('input: program', formText({ ...FORM, Lost: 'None of 412 real rows.' })));
  assert.equal(counted.complete, true, 'a count that starts with the word is a field');
});

/** What a planner leaves where it had nothing to say: no letter and no digit, the word for nothing, or what only its template says. */
const NOTHING = ['-', '?', '...', '---', 'n/a', 'N/A.', '- n/a', '**None.**', '_none_', '<!-- count the rows -->', '<!-- nobody closed this', '{{closed_form.lost}}',
  '{{!-- lost: what a real user loses by it --}}\n{{closed_form.lost}}', '{{!-- as {{name}}: a text --}}', '<!-- a -->\n\n- **-**'];

test('a field with no word in it, the word for nothing, a comment alone and a mark of the template nobody filled is missing', () => {
  for (const name of FIELDS) {
    for (const text of NOTHING) {
      const form = readForm(spec('input: program', formText({ ...FORM, [name]: text })));
      assert.deepEqual([form.complete, form.missing], [false, [name]], `${name}: ${text}`);
    }
  }
  for (const text of ['0', 'Één rij.', 'None of 412 <!-- counted in May -->', '`{{name}}`', '`none`', '`<!-- sold out -->`']) {
    assert.deepEqual(readForm(spec('input: program', formText({ ...FORM, Lost: text }))).missing, [], `${text} says something`);
  }
});

test('a form is complete with one whole entry in each of Input, Out, Allowed and Else, for events in the table of Allowed too', () => {
  const complete = (fields, input = 'input: program') => {
    const form = readForm(spec(input, formText({ ...FORM, ...fields })));
    assert.deepEqual(form.missing, [], 'every field says something');
    return form.complete;
  };
  for (const name of ['Input', 'Out', 'Allowed', 'Else']) {
    for (const text of ['Everything the page knows.', '- a name alone', '- a: -', '- : a text alone', '- a: n/a\n- b: {{this.text}}', '- a: <!-- later -->']) {
      assert.equal(complete({ [name]: text }), false, `${name}: ${text}`);
    }
    assert.equal(complete({ [name]: '- a: -\n- b: one that is whole' }), true, `${name}: plan lint names the other one`);
  }
  assert.equal(complete({ Allowed: '- `none`: a row without a parcel' }), true, 'a word of the output as a name');
  const table = '| State | Event | Outcome |\n| --- | --- | --- |\n| open | pay | paid |';
  assert.equal(complete({ Allowed: table }, 'input: events'), true);
  assert.equal(complete({ Allowed: table }), false, 'a table of no event');
  assert.equal(complete({ Allowed: table.replace('paid', '-') }, 'input: events'), false, 'a row without an outcome');
});

test('the section ends at the next one, and a heading or a fence inside it opens no field', () => {
  const noted = formText({ ...FORM, Else: '- name column: prints `unknown`\n\n```text\n### Lost\n## Notes\n```' });
  const form = readForm(spec('input: program', `${noted}\n### Notes\n\nA word beside the eight.\n`));
  assert.equal(form.fields.Else, '- name column: prints `unknown`\n\n```text\n### Lost\n## Notes\n```');
  assert.equal(form.fields.Lost, FORM.Lost);
  assert.equal(form.fields.Proof, FORM.Proof, 'what stands under another heading is none of the field before it');
  const after = readForm(`${spec('input: program', formText())}\n## Technical Notes\n\n### Lost\n\nNothing.\n`);
  assert.equal(after.fields.Lost, FORM.Lost);
});

test('the headings are read in any case, and a file with the line ends of another system reads alike', () => {
  const text = spec('input: [program, person]', formText());
  assert.deepEqual(readForm(text.replace('## Closed form', '## Closed Form').replace('### Else', '### else')), readForm(text));
  assert.deepEqual(readForm(text.replace(/\n/g, '\r\n')), readForm(text));
});

test('Input, Out, Allowed and Else give their bullets as entries of a name and a text', () => {
  assert.deepEqual(entriesFor('input: program', {}), {
    Input: [{ name: 'carrier list', text: 'written by the program of the carrier, version 4' }],
    Out: [{ name: 'parcel page', text: '`src/page.ts`' }, { name: 'the mail to the buyer', text: '`src/mail.ts`, outside the item' }],
    Allowed: [{ name: 'parcel name', text: 'the `name` of a row of `src/parcels.ts`' }, { name: 'the word none', text: 'a row without a parcel' }],
    Else: [{ name: 'name column', text: 'prints `unknown`' }, { name: 'address column', text: 'stays empty' }],
  });
});

test('the name of an entry is the same under the marks around it, and a colon in a code span cuts nothing', () => {
  const name = (bullet) => entriesFor('input: program', { Input: bullet }).Input;
  const LIST = [{ name: 'carrier list', text: 'version 4' }];
  for (const bullet of ['- carrier list: version 4', '- `carrier list`: version 4', '- **carrier list**: version 4', '- **carrier list:** version 4', '* carrier  list : version 4',
    '  - carrier list: version 4']) {
    assert.deepEqual(name(bullet), LIST, bullet);
  }
  assert.deepEqual(name('- `host: port` of a shop: typed by a person'), [{ name: 'host: port of a shop', text: 'typed by a person' }]);
  assert.deepEqual(name('- shop:8080 page: typed by a person'), [{ name: 'shop:8080 page', text: 'typed by a person' }]);
  assert.deepEqual(name('- `src/**/a/**` files: typed by a person'), [{ name: 'src/**/a/** files', text: 'typed by a person' }]);
  assert.deepEqual(name('- carrier list'), [{ name: 'carrier list', text: '' }]);
  assert.deepEqual(name('- carrier list:'), [{ name: 'carrier list', text: '' }]);
  assert.deepEqual(name('The list of the carrier.'), [], 'a sentence is no entry');
});

test('an entry goes on over its own lines and the bullets under it, and a paragraph behind the list is none of it', () => {
  const Else = '- name column: prints\n  `unknown`\n  - also for a row cut short\n\n  and for an empty one\n- address column: stays empty\n\nNo other column is written.\nNone.';
  assert.deepEqual(entriesFor('input: program', { Else }).Else,
    [{ name: 'name column', text: 'prints `unknown` - also for a row cut short and for an empty one' }, { name: 'address column', text: 'stays empty' }]);
  assert.deepEqual(entriesFor('input: program', { Else: '- name column: prints `unknown`\n\n- address column: stays\nempty' }).Else,
    [{ name: 'name column', text: 'prints `unknown`' }, { name: 'address column', text: 'stays empty' }], 'an empty line between two entries closes neither');
});

const TABLE = '| State | Event | Outcome |\n| --- | --- | --- |\n| `open` | pay | paid |\n| open | cancel \\| refuse | closed |';

test('for events a table of Allowed gives an entry per row, named by its state and its event', () => {
  const rows = [{ name: 'open + pay', text: 'paid' }, { name: 'open + cancel | refuse', text: 'closed' }];
  assert.deepEqual(entriesFor('input: events', { Allowed: TABLE }).Allowed, rows);
  assert.deepEqual(entriesFor('input: [program, events]', { Allowed: `- parcel name: a row\n${TABLE}` }).Allowed, [{ name: 'parcel name', text: 'a row' }, ...rows]);
  const turned = '| Event | Outcome | State | Shown |\n|---|---|---|---|\n| pay | paid | open | yes |';
  assert.deepEqual(entriesFor('input: events', { Allowed: turned }).Allowed, [{ name: 'open + pay', text: 'paid | yes' }]);
  assert.deepEqual(entriesFor('input: events', { Allowed: '| State | Event | Outcome |\n| --- | --- | --- |\n| open | | paid |' }).Allowed, [{ name: '', text: 'paid' }]);
});

test('a table is read nowhere else: for another input, in another field, or without its two columns', () => {
  assert.deepEqual(entriesFor('input: program', { Allowed: TABLE }).Allowed, []);
  assert.deepEqual(entriesFor('input: program', { Allowed: `- parcel name: a row\n${TABLE}` }).Allowed, [{ name: 'parcel name', text: 'a row' }]);
  assert.deepEqual(entriesFor('input: events', { Else: TABLE }).Else, []);
  const grid = '| | pay | cancel |\n| --- | --- | --- |\n| open | paid | closed |';
  assert.deepEqual(entriesFor('input: events', { Allowed: grid }).Allowed, [], 'a grid names no event in its rows');
});

/** The cells of the table `rows` under Out, behind its one place. */
const cellsFor = (rows, input = 'input: program') => readForm(spec(input, formText({ ...FORM, Out: `- parcel page: \`src/page.ts\`\n\n${rows.join('\n')}` }))).cells;

test('the table under Out gives a cell per way in and place, each by the names its row and its column say', () => {
  assert.deepEqual(readForm(spec('input: program', formText())).cells, [
    { input: 'carrier list', out: 'parcel page', outcome: 'parcel name' },
    { input: 'carrier list', out: 'the mail to the buyer', outcome: 'address column' },
  ]);
  const RULE = '|:---|---|:---:|';
  assert.deepEqual(cellsFor(['| **INPUT** | page | **mail** |', RULE, '| a \\| b | `x` | |', '| input | y |', '|  | z | `src/**/a/**` |']), [
    { input: 'a | b', out: 'page', outcome: 'x' }, { input: 'a | b', out: 'mail', outcome: '' },
    { input: 'input', out: 'page', outcome: 'y' }, { input: 'input', out: 'mail', outcome: '' },
    { input: '', out: 'page', outcome: 'z' }, { input: '', out: 'mail', outcome: 'src/**/a/**' },
  ]);
  assert.deepEqual(cellsFor(['| Input | page |', '| --- | --- |', '| list | name |'], 'input: events'), [{ input: 'list', out: 'page', outcome: 'name' }], 'for events too');
  assert.deepEqual(cellsFor(['| Place | page |', '| --- | --- |', '| list | name |']), [], 'a table without its Input column');
  assert.deepEqual(cellsFor(['No table.']), []);
  assert.deepEqual(readForm(spec('input: program', formText({ ...FORM, Allowed: FORM.Out }))).cells, readForm(spec('input: program', formText())).cells, 'one in another field');
});

const REL = '.specs-inferno/intents/parcels/work-items/parcel-name.md';
const ARCHIVED = '.specs-inferno/archive/intents/parcels/work-items/parcel-name.md';
const put = (root, rel, body) => {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  writeFile(path.join(root, rel), body, 'utf8');
};

test('formOf reads the item on disk, live or archived, and a spec that is not there judges nothing', () => {
  const root = tempDir('inferno-closed-form-');
  assert.deepEqual(formOf(root, 'parcels', 'parcel-name'), readForm(''));
  put(root, ARCHIVED, spec('input: person', formText()));
  assert.deepEqual(formOf(root, 'parcels', 'parcel-name'), readForm(spec('input: person', formText())));
  put(root, REL, spec('input: program'));
  assert.deepEqual(formOf(root, 'parcels', 'parcel-name').input, ['program'], 'the live spec goes before the archived one');
});

test('formAt reads the item as a commit holds it, whatever stands on disk, and in the archive once it moved', () => {
  const root = tempDir('inferno-closed-form-');
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd: root, encoding: 'utf8' }).trim();
  const commit = (rel, body) => {
    put(root, rel, body);
    git('add', '-A');
    git('commit', '-qm', 'plan');
    return git('rev-parse', 'HEAD');
  };
  git('init', '-q', '-b', 'main');
  git('config', 'maintenance.auto', 'false');
  const before = commit('README.md', 'The Acme Shop.\n');
  const first = commit(REL, spec('input: program'));
  const formed = commit(REL, spec('input: program', formText()));
  git('mv', ...[REL, ARCHIVED].map((rel) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); return rel; }));
  const moved = commit('README.md', 'The Acme Shop, closed.\n');
  put(root, REL, spec('input: own'));
  const complete = (rev) => formAt(root, rev, 'parcels', 'parcel-name').complete;
  assert.deepEqual([before, first, formed, moved].map(complete), [false, false, true, true]);
  assert.deepEqual(formAt(root, first, 'parcels', 'parcel-name').input, ['program']);
  assert.deepEqual(formAt(root, before, 'parcels', 'parcel-name'), readForm(''));
  assert.deepEqual(formAt(root, 'no-such-commit', 'parcels', 'parcel-name'), readForm(''));
});
