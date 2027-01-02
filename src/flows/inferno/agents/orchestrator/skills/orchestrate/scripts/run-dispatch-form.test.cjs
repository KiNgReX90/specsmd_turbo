'use strict';

/**
 * The closed form of an item in repair (run-dispatch-form.cjs): a builder goes out while it got tighter since the
 * first review, and no more once it holds a new input or a new output, whatever --why says.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { STATE, git, repo, run, worktree, write } = require('./review-fixture.cjs');
const { widened } = require('./run-dispatch-form.cjs');
const { refuseRound } = require('./run-dispatch-round.cjs');

const SPEC = '.specs-inferno/intents/alpha/work-items/a-one.md';
const REVIEW = '.specs-inferno/intents/alpha/reviews/a-one.yaml';
const NEW = STATE.replace('    base_branch: main\n', '    base_branch: main\n    flow: 0.1.86\n');

/** The closed form of an Acme Shop item that prints the name of a parcel out of the list a carrier sends. */
const FORM = {
  Input: '- carrier list: written by the program of the carrier, version 4',
  Out: '- parcel page: `src/a.ts`\n\n| Input | parcel page |\n| --- | --- |\n| carrier list | parcel name |',
  Allowed: '- `parcel name`: the `name` of a row of `src/a.ts`\n- the word none: a row without a parcel',
  Else: '- name column: prints `unknown`',
  Lost: '3 of 412 real rows print `unknown`.',
  Harm: 'A buyer whose address stands on the page of another.',
  Finding: 'A word in the output that no row of Allowed gives.',
  Proof: '`src/a.test.ts` :: a marker in every column never comes out',
};
const formText = (fields) => `## Closed form\n\n${Object.entries(fields).map(([name, text]) => `### ${name}\n\n${text}\n`).join('\n')}\n`;

const commit = (tree, message) => {
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', message]);
  return git(tree, ['rev-parse', 'HEAD']);
};

/** The spec of a-one as it says `input` and holds the form `fields`, or no form for null. */
function say(tree, input, fields) {
  const plain = fs.readFileSync(path.join(tree, SPEC), 'utf8').replace(/^input:.*\n/m, '').replace(/## Closed form\n[\s\S]*?(?=## Execution Manifest)/, '');
  write(tree, SPEC, plain.replace('status: pending\n', `status: pending\ninput: ${input}\n`)
    .replace('## Execution Manifest', () => `${fields ? formText(fields) : ''}## Execution Manifest`));
}

/** The review of a-one on record, as its commit leaves it in the tree, with a change of the code behind it. */
function reviewOf(tree, round = 1) {
  write(tree, REVIEW, `item: a-one\nverdict: clean\nfiles: [src/a.ts]\n# round ${round}\n`);
  return commit(tree, `review a-one, round ${round}`);
}

/** The intent's tree with a-one planned as `input` and `fields`, its first review on record unless `reviewed` is false. */
function repair({ state = NEW, input = 'program', fields = FORM, reviewed = true } = {}) {
  const fixture = repo({ state });
  const tree = worktree(fixture, 'alpha-00000000T000000Z');
  say(tree, input, fields);
  commit(tree, 'a-one planned and built');
  if (reviewed) reviewOf(tree);
  const send = (...extra) => run(fixture, ['dispatch-log', 'alpha', '--item', 'a-one', '--tier', 'strong', '--agent', 'specsmd-inferno-builder', '--tree', tree, ...extra]);
  return { fixture, tree, send };
}

/** The names `widened` gives for a-one with `input` and the fields of `change` in its form, null when nothing got wider. */
function wider(tree, change, input = 'program') {
  say(tree, input, { ...FORM, ...change });
  const said = widened(tree, 'alpha', 'a-one');
  return said && /since its first review: (.*?)\. A new input or output is an item of its own/.exec(said)[1];
}

test('a correction that adds an input or an output to the closed form is refused, and --why does not open it', () => {
  const { tree, send } = repair();
  const first = git(tree, ['rev-parse', '--short=12', 'HEAD']);
  say(tree, 'program', { ...FORM, Input: `${FORM.Input}\n- account list: written by the program of the bank`, Else: `${FORM.Else}\n- account column: stays empty` });
  for (const extra of [[], ['--why', 'integrate red, .cache/integrate.log']]) {
    const refused = send(...extra);
    assert.equal(refused.code, 2, refused.out + refused.err);
    assert.ok((refused.out + refused.err).includes('[FORM_WIDER] refusing a builder for a-one: its closed form got wider since its first review: ' +
      '"account list" under Input, "account column" under Else. A new input or output is an item of its own: append it, and take it out of this form. ' +
      `One that only got another name takes back the one it had: git show ${first}:${SPEC}`), refused.out + refused.err);
  }
  const round = (items, options) => refuseRound(tree, tree, 'alpha', items, options);
  assert.throws(() => round(['a-two', 'a-one'], { why: 'a red' }), { code: 'FORM_WIDER', message: /refusing a builder for a-one: / }, 'one item of a chain');
  round(['a-two', 'a-one'], { no_builder: true });
  say(tree, 'program', FORM);
  const sent = send();
  assert.equal(sent.code, 0, sent.out + sent.err);
});

test('a correction that takes an allowed entry away goes out', () => {
  const { tree, send } = repair();
  say(tree, 'program', { ...FORM, Allowed: FORM.Allowed.split('\n')[0] });
  const sent = send();
  assert.equal(sent.code, 0, sent.out + sent.err);
});

test('an old intent whose form got wider sends its builder as it did', () => {
  for (const state of [STATE, NEW.replace('0.1.86', '0.1.85')]) {
    const { tree, send } = repair({ state });
    say(tree, '[person, program]', { ...FORM, Input: `${FORM.Input}\n- account list: written by the program of the bank` });
    for (const extra of [[], ['--why', 'integrate red']]) {
      const sent = send(...extra);
      assert.equal(sent.code, 0, sent.out + sent.err);
    }
  }
});

test('what widens is a new name under Input, Out or Else, or a new value of input:, and nothing else', () => {
  const { tree } = repair();
  assert.equal(wider(tree, {}), null, 'as it was');
  assert.equal(wider(tree, { Input: '- share key: typed by a buyer' }), '"share key" under Input', 'one in the place of another');
  assert.equal(wider(tree, { Else: `${FORM.Else}\n- address column: stays empty` }), '"address column" under Else');
  assert.equal(wider(tree, { Out: FORM.Out.replace('\n', '\n- the mail to the buyer: `src/b.ts`\n') }), '"the mail to the buyer" under Out');
  assert.equal(wider(tree, { Out: FORM.Out.replace('| parcel page |\n| --- |', '| parcel page | the mail |\n| --- | --- |').replace('parcel name |', 'parcel name | name column |') }),
    '"the mail" under Out', 'a place its table alone names');
  assert.equal(wider(tree, { Out: `${FORM.Out}\n| share key | name column |` }), '"share key" under Input', 'a way in its table alone names');
  assert.equal(wider(tree, {}, '[program, person, events]'), 'person in input:, events in input:');
  assert.equal(wider(tree, { Input: `${FORM.Input}\n- a list nobody gave a text` }), '"a list nobody gave a text" under Input');
  // Tighter, or a decision on what may come out, which the ladder asks for.
  assert.equal(wider(tree, { Allowed: `${FORM.Allowed}\n- a dash: a row of a parcel that is lost` }), null, 'an allowed entry more');
  assert.equal(wider(tree, { Out: FORM.Out.replace('| parcel name |', '| name column |').replace('src/a.ts', 'src/b.ts') }), null, 'another outcome in a place it had');
  assert.equal(wider(tree, { Else: '- name column: the whole row goes', Lost: 'Every row.', Proof: 'Another one.' }), null, 'a stricter outcome');
  assert.equal(wider(tree, { Input: '- **`carrier  list`**: version 4 and version 5 of it' }), null, 'the same name in other marks');
  assert.equal(wider(tree, { Input: '- Carrier List: version 5 of it' }), null, 'the same name in capitals');
  assert.equal(wider(tree, {}, 'own'), null, 'the code judges no text of another any more');
  say(tree, 'own', null);
  assert.equal(widened(tree, 'alpha', 'a-one'), null, 'the promise went whole');
});

test('a table that comes in under Out after the first review widens nothing where its names stood in the lists', () => {
  const { tree } = repair({ fields: { ...FORM, Out: FORM.Out.split('\n')[0] } });
  assert.equal(wider(tree, {}), null);
  assert.equal(wider(tree, { Out: FORM.Out.replace('| Input | parcel page |', '| Input | the mail |') }), '"the mail" under Out');
});

test('a name the table of the first form alone gave is none that came in when a list takes it up', () => {
  const table = { Out: FORM.Out.replace('| parcel page |\n| --- |', '| parcel page | the mail |\n| --- | --- |').replace('parcel name |', 'parcel name | name column |\n| share key | name column | never |') };
  const { tree } = repair({ fields: { ...FORM, ...table } });
  assert.equal(wider(tree, {}), null, 'the table gives them no more');
  assert.equal(wider(tree, { ...table, Input: `${FORM.Input}\n- share key: typed by a buyer` }), null, 'its row');
  assert.equal(wider(tree, { Out: table.Out.replace('\n', '\n- the mail: `src/b.ts`\n') }), null, 'its column');
});

test('an item that no review read, or that has none on this branch, is held to nothing', () => {
  const { tree } = repair({ reviewed: false });
  assert.equal(wider(tree, { Input: `${FORM.Input}\n- share key: typed by a buyer` }), null);
  commit(tree, 'the plan got wider before its first review');
  reviewOf(tree);
  assert.equal(wider(tree, { Input: `${FORM.Input}\n- share key: typed by a buyer` }), null, 'the first review read it so');
  assert.equal(wider(tree, {}), null);
  assert.equal(widened(tree, 'alpha', 'a-two'), null, 'the review of another item');
  assert.equal(wider(tree, { Else: '- key column: stays empty' }), '"key column" under Else');
  fs.rmSync(path.join(tree, REVIEW));
  assert.equal(widened(tree, 'alpha', 'a-one'), null, 'its review was taken away, so the next one is its first');
});

test('a form that came in after the first review is held from the first record of the review that had it whole', () => {
  for (const [input, fields] of [['own', null], ['own', FORM], ['program', { ...FORM, Else: '' }], ['program', { ...FORM, Else: 'In words alone.' }], ['program', null]]) {
    const { tree, send } = repair({ input, fields });
    const more = { Input: `${FORM.Input}\n- share key: typed by a buyer`, Else: `${FORM.Else}\n- key column: stays empty` };
    const wide = { ...more, Else: `${more.Else}\n- address column: stays empty` };
    say(tree, 'program', FORM);
    commit(tree, 'the decision stands in the item, step one');
    assert.equal(wider(tree, more, '[program, person]'), null, 'nobody read step one');
    commit(tree, 'the decision stands in the item, step two');
    const sent = send();
    assert.equal(sent.code, 0, sent.out + sent.err);
    assert.equal(wider(tree, wide, '[program, person]'), null, 'no reader came yet');
    say(tree, '[program, person]', { ...FORM, ...more });
    const read = reviewOf(tree, 2);
    assert.equal(wider(tree, more, '[program, person]'), null);
    assert.equal(wider(tree, {}, 'program'), null, 'tighter than the one that was read');
    assert.equal(wider(tree, wide, '[program, person]'), '"address column" under Else');
    commit(tree, 'wider');
    reviewOf(tree, 3);
    assert.match(widened(tree, 'alpha', 'a-one') || 'null', new RegExp(`"address column" under Else\\. .*git show ${read.slice(0, 12)}:`), 'a later review is not the first');
  }
});

test('a wider form stays wider once it is committed and reviewed again, after a fold and a rebase, and in a shallow clone', () => {
  const { fixture, tree } = repair();
  const more = { Input: `${FORM.Input}\n- share key: typed by a buyer` };
  assert.equal(wider(tree, more), '"share key" under Input');
  commit(tree, 'the correction of round 1, its form wider');
  reviewOf(tree, 2);
  const still = (why) => assert.match(widened(tree, 'alpha', 'a-one') || 'null', /"share key" under Input/, why);
  still('a later review is not the first');
  write(fixture.root, 'docs/b.md', 'the base moved\n');
  commit(fixture.root, 'main moves');
  git(tree, ['merge', '-q', '--no-edit', 'main']);
  still('a fold');
  git(tree, ['rebase', '-q', 'main']);
  still('a rebase');
  // A clone that holds the last commits alone begins with every file, so the oldest form it holds is the one.
  const shallow = path.join(path.dirname(fixture.root), 'shallow');
  git(path.dirname(fixture.root), ['clone', '-q', '--depth', '1', '--branch', 'inferno-intent/alpha-00000000T000000Z', `file://${fixture.root}`, shallow]);
  assert.equal(widened(shallow, 'alpha', 'a-one'), null);
  say(shallow, 'program', { ...FORM, ...more, Else: `${FORM.Else}\n- key column: stays empty` });
  assert.match(widened(shallow, 'alpha', 'a-one') || 'null', /: "key column" under Else\./);
});
