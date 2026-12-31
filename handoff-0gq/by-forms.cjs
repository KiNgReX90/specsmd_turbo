'use strict';
// by-forms.cjs: the ways in which a function that only the test put back calls can say a check that a running test lost.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs'); const path = require('node:path');
const S = path.join(path.resolve(process.argv[2]), 'src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts');
const { testsChanged } = require(`${S}/run-test-changes.cjs`);
const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'forms-'));
const DIFF = ['diff', '--cached', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv'];
const git = (args) => execFileSync('git', ['-c', 'user.name=F', '-c', 'user.email=f@example.test', ...args], { cwd: root, encoding: 'utf8' });
git(['init', '-q', '-b', 'main']); git(['config', 'maintenance.auto', 'false']);
const JS = 'web/cart.test.js'; const HELP = 'web/support/says.js';
function hold(files) { for (const n of fs.readdirSync(root)) if (n !== '.git') fs.rmSync(path.join(root, n), { recursive: true }); for (const [f, rows] of Object.entries(files)) { const at = path.join(root, f); fs.mkdirSync(path.dirname(at), { recursive: true }); fs.writeFileSync(at, `${rows.join('\n')}\n`); } git(['add', '-A']); }
const files = (held) => (Array.isArray(held) ? { [JS]: held } : held);
function committed(held) { hold(files(held)); git(['commit', '-q', '--allow-empty', '-m', 'the base']); return git(['rev-parse', 'HEAD']).trim(); }
function judge({ main, start, now }) { const tip = committed(main); const from = committed(start); hold(files(now)); const changed = git(['diff', '--cached', '--name-only', '-z', '--no-renames', from]).split('\0').filter(Boolean); return testsChanged(git, DIFF, from, changed, [], [tip], ['a']); }
const T = (title, ...rows) => [`test('${title}', async () => {`, ...rows.map((r) => `  ${r}`), '});'];
const K = (title, ...rows) => [`test.skip('${title}', async () => {`, ...rows.map((r) => `  ${r}`), '});'];
const OPEN = 'const desk = app.desk;'; const field = (n) => [`await fills(desk, '${n}');`, `expect(reads(desk, '${n}')).toBe('${n}');`];
const gone = [T('counts', OPEN, "await clicks(desk, 'Count');"), []];
const SHOWN = 'const said = await text(desk);'; const CHECK = "assert.ok(said.includes('has to be in Dutch'), said);";
const body = (rows, head) => [head, ...rows.map((r) => `  ${r}`), '}'];
const FORMS = {
  'a function': [body([CHECK], 'function says(said) {'), "says('Dutch it is');"],
  'an arrow with a block': [body([CHECK], 'const says = (said) => {').map((r) => (r === '}' ? '};' : r)), "says('Dutch it is');"],
  'an arrow without one': [["const says = (said) => assert.ok(said.includes('has to be in Dutch'), said);"], "says('Dutch it is');"],
  'an async one': [body([CHECK], 'async function says(said) {'), "await says(await rowOf(desk, 'Dutch'));"],
  'a method of an object': [['const checks = {', '  says(said) {', `    ${CHECK}`, '  },', '};'], "checks.says('Dutch it is');"],
  'a method of a class': [['class Checks {', '  says(said) {', `    ${CHECK}`, '  }', '}'], "new Checks().says('Dutch it is');"],
  'a field that is taken apart': [body([CHECK], 'function says({ said }) {'), "says({ said: 'Dutch it is' });"],
  'a value where nothing is handed': [body([CHECK], "function says(said = 'Dutch it is') {"), 'says();'],
  'a function of a function': [[...body(['inner(said);'], 'function says(said) {'), ...body([CHECK], 'function inner(said) {')], "says('Dutch it is');"],
  'a name of its own': [body([CHECK.replaceAll('said', 'text')], 'function says(text) {'), "says('Dutch it is');"],
  'the words handed as well': [body(['assert.ok(text.includes(what), text);'], 'function says(text, what) {'), "says('Dutch it is', 'has to be in Dutch');"],
  'its own local name': [body(["const said = await rowOf(desk, 'Dutch');", CHECK], 'async function says(desk) {'), 'await says(desk);'],
  'its own local, another name': [body(["const text = await rowOf(desk, 'Dutch');", CHECK.replaceAll('said', 'text')], 'async function says(desk) {'), 'await says(desk);'],
  'said by the skipped test': [[], "const said = await rowOf(desk, 'Dutch');", CHECK],
  'said by it, another name': [[], "const text = await rowOf(desk, 'Dutch');", CHECK.replaceAll('said', 'text')],
};
const out = [];
for (const others of [0, 2]) for (const where of ['here', 'in a file of its own']) for (const [form, [made, ...calls]] of Object.entries(FORMS)) {
  if (made.length === 0 && where !== 'here') continue;
  const sells = (rows) => T('sells', OPEN, ...field('one'), SHOWN, ...rows, ...field('two'), ...field('three'));
  const more = Array.from({ length: others }, (_, at) => T(`other ${at}`, OPEN, ...field(`other ${at}`), SHOWN, CHECK)).flat();
  const HAND = K('the Dutch list', 'read();');
  const name = /(?:function|const|class) (\w+)/.exec(made[0] ?? '')?.[1];
  const apart = where !== 'here';
  const test = [...(apart ? [`import { ${name} } from './support/says.js';`] : []), ...sells([]), ...more, ...K('the Dutch list', OPEN, "await clicks(desk, 'Taal');", ...calls), ...(apart ? [] : made)];
  const now = apart ? { [JS]: test, [HELP]: made.map((r, at) => (at === 0 ? `export ${r}` : r)) } : test;
  let said; try { const { switched_off: off, guarded } = judge({ main: [...sells([CHECK]), ...more, ...gone[0], ...HAND], start: [...sells([CHECK]), ...more, ...gone[0]], now }); said = off.length ? 'OFF' : guarded.length ? 'SHOWN' : 'SILENT'; } catch (error) { said = `THROWS ${error.message.slice(0, 80)}`; }
  out.push(`${others ? 'others do it' : 'nobody else does it'} | ${where} | ${form} | ${said}`);
}
console.log(out.join('\n')); fs.rmSync(root, { recursive: true });
