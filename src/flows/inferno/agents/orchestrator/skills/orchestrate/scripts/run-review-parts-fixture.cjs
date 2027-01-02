'use strict';

/**
 * Test fixture for a large item whose lenses get more than one reader each: the intent tree of run-review-decided-fixture.cjs
 * on a host with rule files, an item a-one that built a cart and a mail of the Acme Shop, and the files its readers write.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const correction = require('./run-correction-fixture.cjs');
const { attacksOn, breaking } = require('./run-review-breaker-fixture.cjs');
const { dispatches } = require('./run-review-items-fixture.cjs');
const { QUALITY_CONFIG, STANDARDS } = require('./run-review-quality-fixture.cjs');
const { RULED, STATE, git, run, write } = require('./review-fixture.cjs');

const { commit, parcel } = correction;

const [CART, CART_TEST, MAIL, MAIL_TEST] = ['src/cart.ts', 'src/cart.test.ts', 'src/mail.ts', 'src/mail.test.ts'];
/** One criterion per test file, and one that names none. */
const CRITERIA = [
  'The cart adds a gift card: `src/cart.test.ts` :: adds one', 'The mail names the shop: `src/mail.test.ts` :: names it', 'The shop has one name everywhere',
];
const AGENTS = { contract: 'specsmd-inferno-reviewer', quality: 'specsmd-inferno-reviewer-quality' };
const lensFile = (lens, item = 'a-one') => `.specs-inferno/intents/alpha/reviews/${lens === 'contract' ? '' : `${lens}/`}${item}.yaml`;

/** A test runner for `breaks`: one test that reads line 1 of a file. */
const HOLDS = `const line = require('fs').readFileSync(process.argv[2], 'utf8').split('\\n')[0];
const ok = line.includes('0 = 0');
console.log(ok ? '# pass 1' : '# fail 1');
process.exit(ok ? 0 : 1);
`;

const rows = (name, count) => Array.from({ length: count }, (_, at) => `export const ${name}${at} = ${at};\n`).join('');
/** The code of a-one, `each` lines a file, its tests importing what they test. */
const built = (each) => ({
  [CART]: rows('cart', each), [CART_TEST]: `import { cart0 } from './cart';\n${rows('of', 20)}`,
  [MAIL]: rows('mail', each), [MAIL_TEST]: `import { mail0 } from './mail';\n${rows('of', 20)}`,
});

/**
 * The host with a-one built, `each` lines a file, on a limit of `limit` lines. `print` runs the review call and gives its
 * dispatches by lens, `say` writes what one reader says into the file its dispatch names, and `record` records under `ids`.
 * With `sent` a signed dispatch of a builder built it, and `correct` is a round of that one (run-correction-fixture.cjs).
 */
function shop({ each = 300, limit = 400, old = false, config = QUALITY_CONFIG, files = {}, spec = {}, built: also = {}, sent: dispatched = false, ...options } = {}) {
  const h = (dispatched ? correction.shop : parcel)({
    state: old ? STATE : RULED, config: limit === null ? config : config.replace('review:\n', `review:\n  reader_lines: ${limit}\n`),
    editable: ['src/**'], files: { ...STANDARDS, 'checks/holds.cjs': HOLDS, ...files }, spec: { criteria: CRITERIA, edges: [], ...spec }, ...options,
  });
  const change = (changes, message = 'a-one built') => {
    for (const [file, text] of Object.entries(changes)) {
      if (text === null) fs.rmSync(path.join(h.tree, file));
      else write(h.tree, file, text);
    }
    return commit(h.tree, `${message}\n\nItem: a-one`);
  };
  if (dispatched) h.correct({ ...built(each), ...also });
  else change({ ...built(each), ...also });
  let last = {};
  let attacks = null;
  const call = (...extra) => h.at(['review', '--item', 'a-one', ...extra]);
  const linesOf = (out, agent) => dispatches(out).filter(([line]) => new RegExp(`^dispatch ${agent}(?: |$)`).test(line));
  /** The dispatches of a print by lens, each `{ lines, paths, file, range }`. */
  const sentIn = (out) => Object.fromEntries(Object.entries(AGENTS).map(([lens, agent]) => [lens, linesOf(out, agent).map((lines) => ({
      lines, file: lines.map((line) => /^ {2}write (.*)$/.exec(line)).find(Boolean)[1], paths: /^ {2}range \S+ paths (.*)$/m.exec(lines.join('\n'))[1].split(' '),
      range: /^ {2}range (\S+)/m.exec(lines.join('\n'))[1],
    }))]));
  const print = (...extra) => {
    const result = call(...extra);
    assert.equal(result.code, 3, result.all);
    last = sentIn(result.out);
    [attacks = null] = linesOf(result.out, 'specsmd-inferno-breaker');
    return { ...result, ...last };
  };
  /** The body of one reader's file: its verdict, the files it read, and `more` of its own. */
  const body = (one, more = '', verdict = more.includes('findings:') ? 'fix' : 'clean') => [
    'item: a-one', `verdict: ${verdict}`, `files: [${one.paths.flatMap((file) => (file.includes('*') ? [CART, CART_TEST, MAIL, MAIL_TEST] : [file])).join(', ')}]`,
    ...one.lines.filter((line) => line.startsWith('  standards ')).slice(0, 1).map(() => `standards: [${one.lines.filter((line) => line.startsWith('  standards ')).map((line) => line.slice(12)).join(', ')}]`),
    ...one.lines.map((line) => /^ {2}read (\S+): /.exec(line)).filter(Boolean).map(([, range]) => `read: ${range}`), more].filter(Boolean).join('\n').concat('\n');
  const say = (lens, n, more, verdict) => {
    const one = last[lens][n - 1];
    fs.mkdirSync(path.dirname(one.file), { recursive: true });
    write(path.dirname(one.file), path.basename(one.file), body(one, more, verdict));
    return one.file;
  };
  const edit = (file, by) => write(path.dirname(file), path.basename(file), by(fs.readFileSync(file, 'utf8')));
  const readLine = (lines) => lines.map((line) => /^ {2}read (\S+): /.exec(line)).filter(Boolean).map(([, range]) => `read: ${range}\n`).join('');
  const waits = (rel) => git(h.tree, ['status', '--porcelain', '--', rel]) === '';
  /** Every reader of the print that said nothing yet says clean, and the breaker broke nothing but what `broke` holds. */
  const rest = (broke = []) => {
    Object.entries(last).forEach(([lens, sent]) => sent.forEach((one, at) => {
      if (one.file.startsWith(h.tree) ? waits(lensFile(lens)) : !fs.existsSync(one.file)) say(lens, at + 1);
    }));
    if (!attacks || !waits(lensFile('breaker'))) return;
    const targets = attacks.map((line) => /^ {2}target (.+?) says /.exec(line)).filter(Boolean).map(([, target]) => target);
    write(h.tree, lensFile('breaker'), `${breaking({ targets, attacks: attacksOn(targets, 8), findings: broke })}${readLine(attacks)}`);
  };
  const ids = (lens, round) => last[lens].map((_, at) => `${lens}-${round}-${at + 1}`).join(',');
  const record = (round = 1, ...extra) => call('--reviewer', ids('contract', round), ...(last.quality.length > 0 ? ['--quality-reviewer', ids('quality', round)] : []),
    ...(attacks ? ['--breaker', `breaker-${round}`] : []), ...extra);
  const held = (lens) => fs.readFileSync(path.join(h.tree, lensFile(lens)), 'utf8');
  return { ...h, body, call, change, edit, held, ids, print, record, rest, say, sentIn, run: (args) => run(h.fixture, args) };
}

/** A finding of the contract lens on `file` and `line`, as YAML, on a ground an intent under the new rules takes. */
const wrong = (file, line, severity = 'major', evidence = 'the gift card is added twice') =>
  `  - criterion: AC1 the cart\n    file: ${file}\n    line: ${line}\n    evidence: ${evidence}\n    fix: add it once\n    severity: ${severity}\n    ground: check\n`;
/** The same of the quality lens, under `id`. */
const odd = (id, file, line, severity = 'major', evidence = 'the name says nothing') =>
  `  - id: ${id}\n    check: readability\n    file: ${file}\n    line: ${line}\n    evidence: ${evidence}\n    fix: name what it holds\n    severity: ${severity}\n    ground: check\n`;
/** A mutant of criterion `n` on line 1 of `file`, whose `test` is a runner that is green on the code and red on the mutant. */
const breaks = (n, file, { name = /cart|mail/.exec(file)[0], test = `node checks/holds.cjs ${file}`, find = `${name}0 = 0`, says = CRITERIA[n - 1].split(' ').slice(0, 4).join(' ') } = {}) =>
  `  - criterion: "${n}"\n    says: ${says}\n    file: ${file}\n    line: 1\n    find: ${find}\n    replace: ${name}0 = 9\n    test: ${test}\n`;
module.exports = { AGENTS, CART, CART_TEST, CRITERIA, HOLDS, MAIL, MAIL_TEST, breaks, built, lensFile, odd, rows, shop, wrong };
