'use strict';

// The host the real-app prove suites drive through run.cjs: item a owns journey files under
// real_app.paths, and the prove command is a script beside the repository that prints its tree
// and each journey it was handed, notes the journeys of every run in ran.txt and the commit it
// walked in heads.txt, and exits with the code its argument names. A `refuse-<n>` file beside it
// makes one run end as the host's wrapper does when it ran nothing: the exit on the file's first
// line, after the lines below it. While a `hold` file stands beside it, a run says so in `held`
// and waits, thirty seconds at most.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { nextReviewer } = require('./review-fixture.cjs');
const { fixture } = require('./run-attribution-fixture.cjs');
const { writeFile } = require('./test-write.cjs');

const LOCK = `${JSON.stringify({ flow: 'inferno', rules: { review: '2026-09-20T00:00:00.000Z' }, files: {} })}\n`;
const CONFIG = '.specs-inferno/config.yaml';
const HOST = 'delivery:\n  base_branch: main\n';
const PATHS = 'real_app:\n  paths: ["integration/**"]\n';
const ITEMS = {
  a: { editable: ['a.cjs', 'integration/a.journey.mjs', 'integration/gone.journey.mjs', 'integration/'], check: 'node -e "0"' },
};
const JOURNEY = { 'a.cjs': 'module.exports = 2;\n', 'integration/a.journey.mjs': "await open('panel');\n" };

const PROVE = [
  "const fs = require('fs');",
  "const path = require('path');",
  "const { execFileSync } = require('child_process');",
  'console.log(`tree ${process.env.INFERNO_TREE}`);',
  "const journeys = fs.readFileSync(process.env.INFERNO_JOURNEYS, 'utf8').split('\\n').filter(Boolean);",
  'for (const journey of journeys) console.log(`journey ${journey}`);',
  "fs.appendFileSync(path.join(__dirname, 'ran.txt'), `${journeys.join(' ')}\\n`);",
  "const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: process.env.INFERNO_TREE, encoding: 'utf8' }).trim();",
  "fs.appendFileSync(path.join(__dirname, 'heads.txt'), `${head}\\n`);",
  "const refusal = fs.readdirSync(__dirname).find((name) => name.startsWith('refuse-'));",
  'if (refusal) {',
  "  const [code, ...lines] = fs.readFileSync(path.join(__dirname, refusal), 'utf8').split('\\n');",
  '  fs.rmSync(path.join(__dirname, refusal));',
  "  console.log(lines.join('\\n'));",
  '  process.exit(Number(code));',
  '}',
  "if (fs.existsSync(path.join(__dirname, 'hold'))) fs.closeSync(fs.openSync(path.join(__dirname, 'held'), 'w'));",
  "for (const end = Date.now() + 30000; fs.existsSync(path.join(__dirname, 'hold')) && Date.now() < end;) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);",
  'process.exit(Number(process.argv[2] || 0));',
  '',
].join('\n');

/** Item a, or `items`, on an intent branch whose host config is `config`, with the prove script beside the repository; `options` as `fixture` takes them. */
function setup(t, config, items = ITEMS, options = {}) {
  const f = fixture(t, items, options);
  // proofPath reads the cache from the environment, as the runner's own process does.
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => {
    if (before === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = before;
  });
  const outside = path.dirname(f.root);
  writeFile(path.join(outside, 'prove.cjs'), PROVE);
  f.write('.specsmd/inferno/flow.lock', LOCK);
  f.write(CONFIG, config);
  f.land('.specsmd/inferno/flow.lock', CONFIG);
  const read = (name) => (fs.existsSync(path.join(outside, name)) ? fs.readFileSync(path.join(outside, name), 'utf8') : null);
  return {
    ...f,
    outside,
    prove: (code = 0) => `prove: "node ${path.join(outside, 'prove.cjs')} ${code}"\n`,
    ran: () => read('ran.txt'),
    heads: () => (read('heads.txt') || '').split('\n').filter(Boolean),
  };
}

/** Set the host config to `body` in one commit. */
function configure(f, body) {
  f.write(CONFIG, body);
  f.land(CONFIG);
}

/** One build of `item`: dispatch-log with `flags`, the work, accept-dispatch or the `accept` given, and the commit unless told not to land. */
function work(f, files, { removed = [], land = true, item = 'a', accept = f.accepted, flags = [] } = {}) {
  const dispatch = f.start('--item', item, ...flags);
  for (const [file, body] of Object.entries(files)) f.write(file, body);
  for (const file of removed) fs.rmSync(path.join(f.root, file));
  accept(dispatch, [...Object.keys(files), ...removed]);
  if (land) {
    f.git('add', '-A', '--', ...Object.keys(files), ...removed);
    f.git('commit', '-qm', `item ${item}`);
  }
}

const review = (f, item = 'a') => f.human('review', '--item', item, '--tree', f.root);

const REVIEW = (item) => `.specs-inferno/intents/alpha/reviews/${item}.yaml`;
const QUALITY = (item) => `.specs-inferno/intents/alpha/reviews/quality/${item}.yaml`;

/** The payload of the review owed for `item`, its dispatch printed. */
function owedReview(f, item = 'a') {
  const result = f.call('review', '--item', item, '--tree', f.root);
  assert.equal(result.code, 3, result.out);
  return result.data;
}

/**
 * Both lens files as the reviewers write them over the paths `data` printed: the contract lens
 * says `verdict`, with one finding of `severity` on a fix, and `extra` after its files line; the
 * quality lens says `quality`, with one finding of its own on a fix.
 */
function lensFiles(f, data, verdict, { item = 'a', severity = 'major', extra = '', quality = 'clean' } = {}) {
  const findings = verdict === 'fix'
    ? `findings:\n  - criterion: AC1 it reads three\n    file: ${item}.cjs\n    line: 1\n    evidence: read ${item}.cjs, it exports 2\n` +
      `    fix: export 3\n    severity: ${severity}\n`
    : '';
  f.write(REVIEW(item), `item: ${item}\nverdict: ${verdict}\nfiles: [${data.paths.join(', ')}]\n${extra}${findings}`);
  const own = quality === 'fix'
    ? `findings:\n  - id: Q1\n    check: errors\n    file: ${item}.cjs\n    line: 1\n    evidence: read ${item}.cjs, it drops the error\n    fix: throw it\n    severity: major\n`
    : '';
  f.write(QUALITY(item), `item: ${item}\nverdict: ${quality}\nfiles: [${(data.quality || data).paths.join(', ')}]\n${own}`);
}

/** The record of both lens files under their reviewers' ids, new ones each round. */
const record = (f, item = 'a') => f.human('review', '--item', item, '--tree', f.root, '--reviewer', nextReviewer(f.root), '--quality-reviewer', `${nextReviewer(f.root)}-q`);

/** The start and the wait of a step's printed call, as a regex reads them: `names` after the step, and `own` flags of the start. */
const inTwo = (f, step, names, own) => `run\\.cjs ${step}${names}${own} --detach --tree ${f.root}, then node \\S+/run\\.cjs ${step}${names} --wait --tree ${f.root}`;
const verifyCall = (f, names = 'a', own = '') => inTwo(f, 'verify-item', ` ${names}`, own);
const integrateCall = (f, item = null) => inTwo(f, 'integrate', item ? ` --item ${item}` : '', '');

module.exports = {
  CONFIG, HOST, ITEMS, JOURNEY, LOCK, PATHS, QUALITY, REVIEW, configure, integrateCall, lensFiles, owedReview, record, review, setup, verifyCall, work,
};
