'use strict';
// by-function.cjs <flow tree>: a running test loses a check, and the test put back says that check by a function that it alone calls (red 2 of the item in small). Crossed: what the lost check holds, what that function is handed, and by which name it takes it.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs'); const path = require('node:path');
const S = path.join(path.resolve(process.argv[2]), 'src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts');
const { testsChanged } = require(`${S}/run-test-changes.cjs`);
const TMP = require('node:os').tmpdir(); fs.mkdirSync(TMP, { recursive: true });
const root = fs.mkdtempSync(path.join(TMP, 'own-'));
const DIFF = ['diff', '--cached', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv'];
const git = (args) => execFileSync('git', ['-c', 'user.name=F', '-c', 'user.email=f@example.test', ...args], { cwd: root, encoding: 'utf8' });
git(['init', '-q', '-b', 'main']); git(['config', 'maintenance.auto', 'false']);
const JS = 'web/cart.test.js';
function hold(files) {
  for (const name of fs.readdirSync(root)) if (name !== '.git') fs.rmSync(path.join(root, name), { recursive: true });
  for (const [file, rows] of Object.entries(files)) { const at = path.join(root, file); fs.mkdirSync(path.dirname(at), { recursive: true }); fs.writeFileSync(at, `${rows.join('\n')}\n`); }
  git(['add', '-A']);
}
const files = (held) => (Array.isArray(held) ? { [JS]: held } : held);
function committed(held, ...trailers) { hold(files(held)); git(['commit', '-q', '--allow-empty', '-m', 'the base', ...(trailers.length ? ['-m', trailers.join('\n')] : [])]); return git(['rev-parse', 'HEAD']).trim(); }
function judge({ main, start, now, since = [] }) {
  const tip = committed(main); const from = committed(start);
  for (const [held, ...trailers] of since) committed(held, ...trailers);
  hold(files(now));
  const changed = git(['diff', '--cached', '--name-only', '-z', '--no-renames', from]).split('\0').filter(Boolean);
  return testsChanged(git, DIFF, from, changed, [], [tip], ['a']);
}
const T = (title, ...rows) => [`test('${title}', async () => {`, ...rows.map((r) => `  ${r}`), '});'];
const K = (title, ...rows) => [`test.skip('${title}', async () => {`, ...rows.map((r) => `  ${r}`), '});'];
const F = (head, ...rows) => [`${head} {`, ...rows.map((r) => `  ${r}`), '}'];
const OPEN = 'const desk = app.desk;'; const field = (name) => [`await fills(desk, '${name}');`, `expect(reads(desk, '${name}')).toBe('${name}');`];
const HAND = K('the Dutch list', 'read();');
// gone: another test is gone for good, so the line is held and an answer is asked in any case. renamed: that one runs on under another title, so a version without answers holds the line for the check alone.
const gone = (process.env.KIND || 'gone') === 'gone' ? [T('counts', OPEN, "await clicks(desk, 'Count');", "await clicks(desk, 'Count all');"), []] : ['counts', 'counts them all'].map((title, at) => T(title, OPEN, ...field('a count'), ...field('a sum'), `await clicks(desk, 'Add${at ? ' it' : ''}');`));
/** What the lost check holds: a name whose value shows, one that a wait gives, one that a loop gives, and what is said in the check itself. */
const HELD = { 'a value that shows': ['const said = await text(desk);'], 'what a wait gives back': ['let last;', 'const said = await waitFor(async () => {', "  last = lineOf(await text(desk), 'Austria');", "  return last.includes('Declaration') ? last : null;", '}, { what: () => last });'], 'a value of a list': ['let said;', 'for (const one of await rows(desk)) said = one;'] };
/** How the test put back calls the function. */
const CALLS = { 'taken out, no function': null, 'no call of it': 'read();',  'the same call': 'says(await text(desk));', 'another call': "says(await rowOf(desk, 'Dutch'));", 'its own name': 'says(said);', 'a plain value': "says('Declaration in Dutch');" };
const check = (name) => `assert.ok(${name}.includes('has to be in Dutch'), ${name});`;
const out = [];
for (const shared of [false, true]) for (const [held, before] of Object.entries(HELD)) for (const [handed, call] of Object.entries(CALLS)) for (const param of ['said', 'text']) {
  const sells = (rows) => T('sells', OPEN, ...field('one'), ...before, ...rows, ...field('two'), ...field('three'));
  const others = shared ? [0, 1].flatMap((at) => T(`other ${at}`, OPEN, ...field(`other ${at}`), 'const said = await text(desk);', check('said'))) : [];
  const own = handed === 'its own name' ? before : [];
  const start = [...sells([check('said')]), ...others, ...gone[0]];
  const now = [...sells([]), ...others, ...gone[1], ...K('the Dutch list', OPEN, "await clicks(desk, 'Taal');", ...own, ...(call ? [call] : [])), ...(call ? F(`function says(${param})`, check(param)) : [])];
  let said;
  try { const { switched_off: off, guarded } = judge({ main: [...sells([check('said')]), ...others, ...gone[0], ...HAND], start, now }); said = off.length ? 'OFF' : guarded.length ? 'SHOWN' : 'SILENT'; } catch (error) { said = `THROWS ${error.message.slice(0, 80)}`; }
  out.push(`${shared ? 'others do it' : 'nobody else does it'} | ${held} | ${handed} | taken as ${param} | ${said}`);
}
console.log(out.join('\n'));
fs.rmSync(root, { recursive: true });
