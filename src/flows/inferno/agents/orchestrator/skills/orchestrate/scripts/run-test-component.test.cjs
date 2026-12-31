'use strict';

// How a component is read, a file whose markup is no code (`readCode` of run-test-calls.cjs): what its script says is code, and what stands in a
// comment is not, whatever file that names. Such a comment would make the component one that takes its own test, and all that this takes.

const assert = require('node:assert/strict');
const test = require('node:test');

const { readCode } = require('./run-test-calls.cjs');
const { lines, told } = require('./run-test-changes-fixture.cjs');
const { statesOver } = require('./run-test-states.cjs');
const { wordsIn } = require('./run-test-tokens.cjs');

/** The files that `rows` of the component `file` take, and those of `words` that they say. */
const saidBy = (file, rows, words) => {
  const { takesAt } = statesOver({ at: () => ({ whole: false }), git: ([asks]) => (asks === 'ls-files' ? file : rows.join('\n')), files: [], every: [] });
  const said = new Set(wordsIn(readCode(rows.join('\n')).text));
  return { takes: [...new Set([...takesAt('', file).values()].flat().map(({ spec }) => spec))], says: words.filter((word) => said.has(word)) };
};

const HELD = '`./cart.test.ts` holds this bar';
// The first statement of a script is read as one with its tag.
const SCRIPT = ['<script lang="ts">', '  export let on;', "  import { land } from './hall';", '  export const lands = () => land();', '</script>'];
for (const [what, file, rows] of [
  ['a line of its script', 'web/Desk.svelte', [SCRIPT[0], `  // ${HELD}`, ...SCRIPT.slice(1), "<p>Don't</p>"]],
  ['the end of a line of its script', 'web/Desk.svelte', [...SCRIPT.slice(0, 3), `  let one = 1; // ${HELD}`, ...SCRIPT.slice(3), "<p>Don't</p>"]],
  ['a comment over lines of its script', 'web/Desk.svelte', [...SCRIPT.slice(0, 3), '  /**', `   * ${HELD}`, '   */', ...SCRIPT.slice(3), "<p>Don't</p>"]],
  ['its second script', 'web/Desk.vue', [...SCRIPT, "<p>Don't</p>", '<script>', `  // ${HELD}`, '  land();', '</script>']],
  ['its script, behind a comment with a backtick by itself', 'web/Desk.svelte', ['<!-- a ` -->', SCRIPT[0], `  // ${HELD}`, ...SCRIPT.slice(1), "<p>Don't</p>"]],
  ['its markup', 'web/Desk.svelte', [...SCRIPT, "<p>Don't</p>", `<!-- ${HELD}`, `     and ${HELD} -->`, '<b>one</b>']],
  ['its sheet', 'web/Desk.svelte', [...SCRIPT, "<p>Don't</p>", '<style>', `  /* ${HELD}`, `     and ${HELD} */`, '  p { color: red; }', '</style>']],
  ['what stands between its fences', 'web/Desk.astro', ['---', `// ${HELD}`, ...SCRIPT.slice(1, 4), `/* ${HELD} */`, '---', "<p>Don't</p>"]],
  ['a line of code beside markup', 'web/Desk.jsx', [...SCRIPT.slice(2, 4), `  // ${HELD}`, "export const Desk = () => <p>Don't</p>;"]],
]) {
  test(`a file that a comment names is none that a component takes, nor its words what it says: in ${what}`, () => {
    assert.deepEqual(saidBy(file, rows, ['holds', 'bar', 'cart', 'land', 'lands']), { takes: ['./hall'], says: ['land', 'lands'] });
    // The lines stay where they are, so what is told of the rest stands at its own line.
    const [now, bare] = [rows, rows.map((row) => (row.includes(HELD) || /^\s*\/?\*/.test(row) ? row.replace(/\/\/.*|\/?\*.*|<!--.*|.*-->|\s+and .*/, (held) => ' '.repeat(held.length)) : row))].map((some) => readCode(some.join('\n')));
    assert.equal(now.text, bare.text);
    assert.equal(now.lineOf(now.text.length - 1), rows.length);
  });
}

test('what a component says stays read where it only looks like a comment', () => {
  const rows = ['<script>', '  export let on;', "  import { land } from './hall';", "  const [near, far] = ['//shop', `https://desk/${land()}`]; lends(near);", '  const all = /\\/\\*/; pays(all);', '</script>',
    "<p>Don't</p>", '<a href="https://shop/till" on:click={opens}>till</a>', '<style>', '  p { background: url(https://shop/red.png); color: red; }', '</style>'];
  const words = ['land', 'near', 'far', 'lends', 'pays', 'all', 'opens', 'till', 'color'];
  assert.deepEqual(saidBy('web/Desk.svelte', rows, words), { takes: ['./hall'], says: words });
});

const OPENS = 'web/cart.test.jsx';
/** A test file that does not read to its end, with `rows` between a test that says `<script>` and one that says `</script>`, both in the quotes `quote`. */
const between = (quote, rows) => ({ [OPENS]: lines(`test('opens', () => { expect(html).toContain(${quote}<script>${quote}); });`, ...rows, `test('ends', () => { expect(html).toContain(${quote}</script>${quote}); });`, "test('text', () => { page(<p>Don't</p>); });") });
for (const [what, quote] of [['a text', "'"], ['a template', '`'], ['a template over lines', '`\n']]) {
  test(`a test that is switched off between two tests that say the tags of a script in ${what} is told`, () => {
    const [was, now] = [[], ['  { skip: true },']].map((more) => between(quote, ["test('sells',", ...more, '  () => { land(1); });']));
    const line = quote === '`\n' ? 5 : 3;
    assert.deepEqual(told(was, now), { off: [`${OPENS}:${line}`], reworded: [], guards: [] });
  });
}

for (const [what, row] of [
  ['between the tags of a script in quotes', 'page("<script>" + land(1) + "</script>");'],
  ['between the tags of a script in quotes, on a line that says a quote by itself', `page('<script>' + land(1) + '</script>', <p>Don't</p>);`],
  ['between the tags of a script in templates', 'page(`<script>` + land(1) + `</script>`);'],
  ['behind a comment that names the tag of a script', '<!-- the <script> below -->\n<a>https://shop/{land(1)}</a>\n<script>one();</script>'],
  ['behind a script that ends in its own tag', 'page(<><script src="one" /><a>https://shop/{land(1)}</a><script src="two"></script></>);'],
]) test(`what a file calls stays read where it does not read to its end: ${what}`, () => {
  assert.ok(wordsIn(readCode(`${row}\npage(<p>Don't</p>);\n`).text).includes('land'));
});
