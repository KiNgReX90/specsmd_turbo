'use strict';

// The item review's dispatch names the proof verify-item wrote, and only a proof taken over the
// state the reviewer reads: the item's paths as HEAD holds them. A proof of an older state is
// never named, and the review stops on the verify-item call that writes a current one. With no
// proof at all, as on a tree verified by the released flow, the dispatch goes out without the
// line. A first review reads the range and paths the proof's own diff names, and with no proof the
// range from the first baseline of the item's signed dispatch, the commit that diff starts at too;
// a delta review keeps the range from the commit the last review read. The proof itself:
// run-item-proof.test.cjs.

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');
const { acceptDispatch, recordDispatch, recordFile } = require('./run-dispatch.cjs');
const { proofPath } = require('./run-item-proof.cjs');
const { writeFile } = require('./test-write.cjs');

const RUN = path.join(__dirname, 'run.cjs');
const ITEM_REVIEW = (id) => `.specs-inferno/intents/alpha/reviews/${id}.yaml`;
const LOCK = `${JSON.stringify({ flow: 'inferno', rules: { review: '2026-09-20T00:00:00.000Z' }, files: {} })}\n`;

const ITEMS = { a: { editable: ['a.cjs', 'a.test.cjs', 'a2.cjs'], check: 'node -e "0"' }, b: ['b.cjs'] };
const CONFIG = '.specs-inferno/config.yaml';
const HOST = 'delivery:\n  base_branch: main\n';

/** Items a and b on an intent branch, with a sibling's commit on it first, so the fork point is not the item's baseline. */
function setup(t, items = ITEMS) {
  const f = fixture(t, items);
  // proofPath reads the cache from the environment, as the runner's own process does.
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => {
    if (before === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = before;
  });
  f.write('.specsmd/inferno/flow.lock', LOCK);
  f.write('other.cjs', 'a sibling landed first\n');
  // The fixture writes every editable file as code: a host config an item owns starts as a config.
  f.write(CONFIG, HOST);
  f.land('.specsmd/inferno/flow.lock', 'other.cjs', CONFIG);
  return f;
}

const short = (f, ref) => f.git('rev-parse', '--short', ref);
const review = (f, id = 'a') => f.human('review', '--item', id, '--tree', f.root);
const payload = (f, id = 'a') => f.call('review', '--item', id, '--tree', f.root).data;

/** Sends a builder out over a review that was printed and not recorded, which dispatch-log refuses without a why. */
const OVER = ['--why', 'a red beside the running review'];

/** One build of `id` the way the orchestrator runs it: dispatch-log, the work, accept-dispatch, verify-item unless told not to, the commit. */
function build(f, selector, files, { verify = true } = {}) {
  const dispatch = f.start(...selector);
  for (const [file, body] of Object.entries(files)) f.write(file, body);
  f.accepted(dispatch, Object.keys(files));
  if (verify) {
    const verified = f.verify(...(selector[0] === '--items' ? selector : [selector[1]]));
    assert.equal(verified.code, 0, verified.out);
  }
  f.land(...Object.keys(files));
  return dispatch;
}

/** The lines of the dispatch block, from its dispatch line to its write line. */
function block(out) {
  const lines = out.split('\n');
  const at = lines.findIndex((line) => line.startsWith('dispatch '));
  assert.ok(at >= 0, out);
  return lines.slice(at, lines.findIndex((line, index) => index > at && line.startsWith('  write ')) + 1);
}

/** The verify-item call a review printed, run as printed from the project root. */
function runPrintedVerify(f, out) {
  // The start, then the wait, as the line names them.
  const calls = [...out.matchAll(/\brun\.cjs (verify-item (?:--items \S+|\S+) --(?:detach|wait) --tree [^\s,]+)/g)].map((match) => match[1].split(' '));
  assert.equal(calls.length, 2, out);
  for (const argv of calls) {
    const result = spawnSync(process.execPath, [RUN, ...argv], {
      cwd: f.root, encoding: 'utf8', env: { ...process.env, CLAUDE_BUILD_WRAPPED: '1', XDG_CACHE_HOME: f.cache },
    });
    assert.equal(result.status, 0, `${argv.join(' ')}\n${result.stdout}${result.stderr}`);
  }
  return calls[0];
}

function writeProof(f, id, proof) {
  const file = proofPath(f.root, 'alpha', id);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeFile(file, `${JSON.stringify(proof)}\n`);
}

test('a current proof is named in the dispatch and the payload, and a first review reads the range and paths of its diff', (t) => {
  const f = setup(t);
  const baseline = f.git('rev-parse', 'HEAD');
  build(f, ['--item', 'a'], { 'a.cjs': 'module.exports = 2;\n' });
  const result = review(f);
  assert.equal(result.code, 3, result.out);
  const file = proofPath(f.root, 'alpha', 'a');
  const range = `${short(f, baseline)}..${short(f, 'HEAD')}`;
  assert.deepEqual(block(result.out).slice(0, 3), ['dispatch specsmd-inferno-reviewer item a', `  range ${range} paths a.cjs`, `  proof ${file}`]);
  assert.doesNotMatch(result.out, /^no proof /m);
  const data = payload(f);
  assert.equal(data.proof, file);
  assert.equal(data.range, range);
  assert.deepEqual(data.paths, ['a.cjs']);
});

test('under the proof the contract dispatch says in short what a proof from a baseline named by hand excused, and nothing for a proof that excused nothing', (t) => {
  const f = setup(t);
  const from = f.git('rev-parse', 'HEAD');
  const dispatch = f.start('--item', 'a');
  assert.equal(f.call('grant', dispatch, '--path', path.join(f.root, 'g.cjs'), '--tree', f.root).code, 0);
  f.write('a.cjs', 'module.exports = 2;\n');
  f.write('g.cjs', 'granted\n');
  f.accepted(dispatch, ['a.cjs', 'g.cjs']);
  f.land('a.cjs', 'g.cjs');
  const file = proofPath(f.root, 'alpha', 'a');
  /** The lines of the contract dispatch from its range to its guards, after a verify-item that passed. */
  const sent = (...args) => {
    const verified = f.verify('a', ...args);
    assert.equal(verified.code, 0, verified.out);
    const lines = block(review(f).out);
    return lines.slice(1, lines.findIndex((line) => line.startsWith('  spec ')));
  };
  const said = (head = 'HEAD') => [`  range ${short(f, from)}..${short(f, head)} paths a.cjs g.cjs`, `  proof ${file}`];
  assert.deepEqual(sent('--since', from), [...said(), '  beside its spec, explained: granted g.cjs']);
  const beside = f.start('--item', 'b');
  f.write('b.cjs', 'module.exports = 2;\n');
  f.accepted(beside, ['b.cjs']);
  f.git('commit', '-qam', 'b lands', '-m', 'Item: b');
  f.moveBase('one.cjs', 'the base\n');
  f.moveBase('two.cjs', 'the base\n');
  f.git('merge', '-q', '--no-edit', 'main');
  assert.deepEqual(sent('--since', from), [...said(), '  beside its spec, explained: granted g.cjs; 1 path committed by b; 2 paths of a fold of the base']);
  const quality = block(review(f).out.split(/^(?=dispatch specsmd-inferno-reviewer-quality)/m)[1]);
  assert.ok(!quality.some((line) => line.includes('explained')), quality.join('\n'));
  assert.deepEqual(sent(), said(), 'a proof from the signed record');
  f.write('a.cjs', 'module.exports = 3;\n');
  f.land('a.cjs');
  const later = f.git('rev-parse', 'HEAD~1');
  assert.equal(f.verify('a', '--since', later).code, 0);
  assert.ok(!block(review(f).out).some((line) => line.includes('explained')), 'a hand baseline that excused nothing');
});

test("a proof of a batch says a grant to the item it went to alone, by ten paths at most", (t) => {
  const f = setup(t);
  const from = f.git('rev-parse', 'HEAD');
  const grants = Array.from({ length: 11 }, (_, at) => `g/${10 + at}.cjs`);
  const dispatch = f.start('--item', 'a');
  for (const file of grants) {
    assert.equal(f.call('grant', dispatch, '--path', path.join(f.root, file), '--tree', f.root).code, 0);
    f.write(file, 'granted\n');
  }
  f.write('b.cjs', 'module.exports = 2;\n');
  f.land(...grants, 'b.cjs');
  assert.equal(f.verify('--items', 'a,b', '--since', from).code, 0);
  const said = (id) => block(review(f, id).out).filter((line) => line.includes('explained'));
  assert.deepEqual(said('a'), [`  beside its spec, explained: granted ${grants.slice(0, 10).join(', ')} and 1 more`]);
  assert.deepEqual(said('b'), []);
});

test('a proof of an older state is never named: the review stops on the verify-item call, and as printed it writes a current one', (t) => {
  const f = setup(t);
  const baseline = f.git('rev-parse', 'HEAD');
  build(f, ['--item', 'a'], { 'a.cjs': 'module.exports = 2;\n' });
  build(f, ['--item', 'a'], { 'a.cjs': 'module.exports = 3;\n' }, { verify: false });
  const stale = review(f);
  const file = proofPath(f.root, 'alpha', 'a');
  assert.equal(stale.code, 3, stale.out);
  assert.doesNotMatch(stale.out, /^dispatch |^ {2}proof /m);
  assert.match(stale.out, new RegExp(`^verify-item owed for a before its review: its proof ${file} was taken over an older state`, 'm'));
  assert.match(stale.out, new RegExp(`^then run\\.cjs verify-item a --detach --tree ${f.root}, then node \\S+/run\\.cjs verify-item a --wait --tree ${f.root}, then run\\.cjs review --item a --tree ${f.root}$`, 'm'));
  const data = payload(f);
  assert.equal(data.ok, false);
  assert.equal(data.owed, 'verify-item');
  assert.equal(data.proof, null);
  assert.equal(data.stale, file);
  assert.equal(data.verify, `run.cjs verify-item a --detach --tree ${f.root}, then node ${RUN} verify-item a --wait --tree ${f.root}`);

  runPrintedVerify(f, stale.out);
  const named = review(f);
  assert.equal(named.code, 3, named.out);
  assert.deepEqual(block(named.out).slice(1, 3), [`  range ${short(f, baseline)}..${short(f, 'HEAD')} paths a.cjs`, `  proof ${file}`]);
});

test('a path the item owns that changed after its proof and is not in it makes the proof one of an older state', (t) => {
  const f = setup(t);
  build(f, ['--item', 'a'], { 'a.cjs': 'module.exports = 2;\n' });
  f.write('a2.cjs', 'module.exports = 2;\n');
  f.land('a2.cjs');
  const result = review(f);
  assert.equal(result.code, 3, result.out);
  assert.match(result.out, /^verify-item owed for a before its review/m);
  assert.doesNotMatch(result.out, /^dispatch /m);
});

test("a single item's proof keeps a path its dispatch claimed outside the item's ownership in the first review's paths", (t) => {
  const f = setup(t);
  const baseline = f.git('rev-parse', 'HEAD');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.write('other.cjs', 'claimed by the dispatch of a\n');
  f.land('a.cjs', 'other.cjs');
  const diff = f.git('diff', '--full-index', '--binary', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv',
    '--src-prefix=a/', '--dst-prefix=b/', baseline, 'HEAD', '--', 'a.cjs', 'other.cjs');
  const sha256 = createHash('sha256').update(`${diff}\n`).digest('hex');
  writeProof(f, 'a', { item: 'a', intent: 'alpha', items: ['a'], passed: true, diff: { from: baseline, paths: ['a.cjs', 'other.cjs'], sha256 } });
  const result = review(f);
  assert.equal(result.code, 3, result.out);
  assert.equal(block(result.out)[1], `  range ${short(f, baseline)}..${short(f, 'HEAD')} paths a.cjs other.cjs`);
});

test('a proof whose baseline is no commit of the repository is one of an older state', (t) => {
  const f = setup(t);
  writeProof(f, 'a', { item: 'a', intent: 'alpha', items: ['a'], diff: { from: 'f'.repeat(40), paths: [], sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' } });
  const result = review(f);
  assert.equal(result.code, 3, result.out);
  assert.match(result.out, /^verify-item owed for a before its review/m);
});

test("without a proof the dispatch names none, reads from the item's dispatch baseline over the editable paths, and says which call writes one", (t) => {
  const f = setup(t);
  const baseline = f.git('rev-parse', 'HEAD');
  build(f, ['--item', 'a'], { 'a.cjs': 'module.exports = 2;\n' }, { verify: false });
  const check = (label) => {
    const result = review(f);
    assert.equal(result.code, 3, `${label}\n${result.out}`);
    const lines = block(result.out);
    assert.equal(lines[1], `  range ${short(f, baseline)}..${short(f, 'HEAD')} paths a.cjs a.test.cjs a2.cjs`, label);
    assert.ok(!lines.some((line) => line.startsWith('  proof ')), `${label}\n${result.out}`);
    assert.match(result.out, new RegExp(`^no proof for a, so its reviewer runs the item's tests itself: run\\.cjs verify-item a --detach --tree ${f.root}, then node \\S+/run\\.cjs verify-item a --wait --tree ${f.root} writes one, and review again names it$`, 'm'), label);
    assert.equal(payload(f).proof, null, label);
  };
  check('no proof file');
  // A proof whose baseline named no commit carries no diff: it proves nothing about these paths.
  writeProof(f, 'a', { item: 'a', intent: 'alpha', items: ['a'], passed: true, diff: null, tests_changed: null });
  check('a proof with no diff');
});

test("a current proof with no paths is named, and the first review reads from the item's dispatch baseline over the editable paths", (t) => {
  const f = setup(t);
  const baseline = f.git('rev-parse', 'HEAD');
  build(f, ['--item', 'a'], { 'a.cjs': 'module.exports = 2;\n' }, { verify: false });
  assert.equal(f.verify('a', '--since', 'HEAD').code, 0);
  // A sibling's commit after the proof changes none of its paths, so the proof stays current.
  f.write('b.cjs', 'module.exports = 2;\n');
  f.land('b.cjs');
  const result = review(f);
  assert.equal(result.code, 3, result.out);
  assert.deepEqual(block(result.out).slice(1, 3), [
    `  range ${short(f, baseline)}..${short(f, 'HEAD')} paths a.cjs a.test.cjs a2.cjs`, `  proof ${proofPath(f.root, 'alpha', 'a')}`,
  ]);
});

/** Items a and b, both owning a.cjs, with b built, verified and committed first: an earlier item of the intent. */
function afterEarlier(t, own = ['a.cjs', 'a.test.cjs', 'a2.cjs']) {
  const f = setup(t, { a: { editable: own, check: 'node -e "0"' }, b: ['b.cjs', 'a.cjs'] });
  build(f, ['--item', 'b'], { 'a.cjs': "module.exports = 1;\nexports.earlier = 'b wrote this';\n" });
  return f;
}

/** The start of the range a dispatch line block prints, as a full commit. */
const startOf = (f, lines) => f.git('rev-parse', /^ {2}range (\w+)\.\./m.exec(lines.join('\n'))[1]);

test("a first review of a later item reads none of the earlier item's change to a file both own, before the proof and after it", (t) => {
  const f = afterEarlier(t);
  const baseline = f.git('rev-parse', 'HEAD');
  build(f, ['--item', 'a'], { 'a.cjs': "module.exports = 1;\nexports.earlier = 'b wrote this';\nexports.own = 'a wrote this';\n" }, { verify: false });
  const before = block(review(f).out);
  assert.equal(before[1], `  range ${short(f, baseline)}..${short(f, 'HEAD')} paths a.cjs a.test.cjs a2.cjs`);
  const [, range, paths] = /^ {2}range (\S+) paths (.+)$/.exec(before[1]);
  const added = f.git('diff', '-U0', range, '--', ...paths.split(' ')).split('\n').filter((line) => /^[+-][^+-]/.test(line));
  assert.deepEqual(added, ["+exports.own = 'a wrote this';"]);

  assert.equal(f.verify('a').code, 0);
  const after = block(review(f).out);
  assert.ok(after.some((line) => line.startsWith('  proof ')), after.join('\n'));
  assert.equal(startOf(f, after), startOf(f, before), 'one range, whichever came first');
});

test('a first review printed while the dispatch is open, or after a re-dispatch, reads from the first baseline of the item', (t) => {
  const f = afterEarlier(t);
  const baseline = f.git('rev-parse', 'HEAD');
  const first = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.land('a.cjs');
  assert.equal(startOf(f, block(review(f).out)), baseline, 'open');
  f.accepted(first, ['a.cjs']);
  build(f, ['--item', 'a', ...OVER], { 'a.cjs': 'module.exports = 3;\n' }, { verify: false });
  assert.equal(startOf(f, block(review(f).out)), baseline, 'the second attempt starts at the first');
});

test("a fold of the base after the item's commit leaves the start of its first review where the item began", (t) => {
  const f = afterEarlier(t);
  const baseline = f.git('rev-parse', 'HEAD');
  build(f, ['--item', 'a'], { 'a.cjs': 'module.exports = 2;\n' }, { verify: false });
  f.moveBase('landed.cjs', 'another intent landed\n');
  f.git('merge', '-q', '--no-edit', 'main');
  assert.notEqual(f.git('merge-base', 'HEAD', 'main'), baseline);
  assert.equal(startOf(f, block(review(f).out)), baseline);
});

test("the quality lens is owed for the item's own change alone, never for an earlier item's change to a source file it owns", (t) => {
  const f = afterEarlier(t, ['a.cjs', 'notes.md']);
  build(f, ['--item', 'a'], { 'notes.md': 'how a reads\n' }, { verify: false });
  assert.equal(payload(f).quality, null);
  const other = afterEarlier(t, ['a.cjs', 'notes.md']);
  build(other, ['--item', 'a'], { 'notes.md': 'how a reads\n', 'a.cjs': 'module.exports = 2;\n' }, { verify: false });
  assert.notEqual(payload(other).quality, null, 'its own change to that file owes it');
});

test('an item built on the base branch itself, where the fork is HEAD, reads its own change in both lenses', (t) => {
  const f = afterEarlier(t);
  f.git('checkout', '-q', '-B', 'main');
  const baseline = f.git('rev-parse', 'HEAD');
  build(f, ['--item', 'a'], { 'a.cjs': 'module.exports = 2;\n' }, { verify: false });
  const { range, quality } = payload(f);
  assert.equal(range, `${short(f, baseline)}..${short(f, 'HEAD')}`);
  assert.equal(quality.range, range);
});

test('a lens sent again before the first record reads from the start of the item too', (t) => {
  const f = afterEarlier(t);
  const baseline = f.git('rev-parse', 'HEAD');
  build(f, ['--item', 'a'], { 'a.cjs': 'module.exports = 2;\n' }, { verify: false });
  assert.equal(review(f).code, 3);
  f.write(ITEM_REVIEW('a'), 'item: a\nverdict: clean\nfiles: [a.cjs]\n');
  const waiting = f.human('review', '--item', 'a', '--tree', f.root, '--reviewer', 'rev-1', '--quality-reviewer', 'rev-q');
  assert.equal(waiting.code, 3, waiting.out);
  assert.match(waiting.out, /^dispatch specsmd-inferno-reviewer-quality item a$/m);
  assert.equal(startOf(f, block(waiting.out)), baseline);
});

test('the quality lens reading an item for the first time beside a contract delta reads it from its start, and so does a delta with no commit on record', (t) => {
  const f = afterEarlier(t);
  const baseline = f.git('rev-parse', 'HEAD');
  build(f, ['--item', 'a'], { 'a.cjs': 'module.exports = 2;\n' }, { verify: false });
  // A review the flow recorded before the quality lens existed: the contract file and the ledger alone.
  const state = fs.readFileSync(path.join(f.root, '.specs-inferno/state.yaml'), 'utf8');
  const recorded = (keys) => {
    f.write('.specs-inferno/state.yaml', state.replace('- id: a\n        status: pending\n', `- id: a\n        status: pending\n${keys}`));
    f.write(ITEM_REVIEW('a'), `item: a\nverdict: clean\nfiles: [a.cjs]\ntree: ${'0'.repeat(64)}\ncommit: ${read}\nreviewer: rev-1\n`);
    f.land('.specs-inferno');
  };
  const read = f.git('rev-parse', 'HEAD');
  recorded(`        review: clean\n        review_commit: ${read}\n`);
  f.write('a.cjs', 'module.exports = 3;\n');
  f.land('a.cjs');
  const out = review(f).out;
  assert.equal(startOf(f, block(out)), read, out);
  assert.equal(startOf(f, block(out.slice(out.indexOf('dispatch specsmd-inferno-reviewer-quality')))), baseline, out);

  recorded('        review: clean\n');
  assert.equal(startOf(f, block(review(f).out)), baseline);
});

test('with history rewritten under the item its first review starts at the newest commit both histories hold', (t) => {
  const f = afterEarlier(t);
  const parent = f.git('rev-parse', 'HEAD~1');
  build(f, ['--item', 'a'], { 'a.cjs': 'module.exports = 2;\n' }, { verify: false });
  const own = f.git('rev-parse', 'HEAD');
  f.git('reset', '-q', '--hard', 'HEAD~1');
  f.git('commit', '-q', '--amend', '-m', 'the earlier item, its message amended');
  f.git('cherry-pick', own);
  assert.equal(startOf(f, block(review(f).out)), parent);
});

test("an item no signed dispatch names, or whose lineage the cache lost, reads from the intent's fork", (t) => {
  const f = afterEarlier(t);
  const fork = f.git('merge-base', 'HEAD', 'main');
  // Another intent's item of the same id was dispatched in this tree: its record is not this item's.
  recordDispatch(f.root, { intent: 'beta', items: ['a'], dispatch_id: 'beta-a', editable: ['a.cjs'] });
  acceptDispatch(f.root, { dispatch_id: 'beta-a', changed_paths: [] });
  f.write('a.cjs', 'module.exports = 2;\n');
  f.land('a.cjs');
  assert.equal(startOf(f, block(review(f).out)), fork, 'never dispatched');
  const lost = afterEarlier(t);
  const first = build(lost, ['--item', 'a'], { 'a.cjs': 'module.exports = 3;\n' }, { verify: false });
  build(lost, ['--item', 'a'], { 'a.cjs': 'module.exports = 4;\n' }, { verify: false });
  fs.rmSync(recordFile(lost.root, first));
  assert.equal(startOf(lost, block(review(lost).out)), lost.git('merge-base', 'HEAD', 'main'), 'the first attempt left the cache');
});

test('a delta review keeps the range from the commit the last review read and its paths, and names the proof of the fix', (t) => {
  const f = setup(t);
  build(f, ['--item', 'a'], { 'a.cjs': 'module.exports = 2;\n' });
  assert.equal(review(f).code, 3);
  f.write(ITEM_REVIEW('a'), 'item: a\nverdict: fix\nfiles: [a.cjs]\nfindings:\n  - criterion: AC1 it reads three\n    file: a.cjs\n' +
    '    line: 1\n    evidence: read a.cjs, it exports 2\n    fix: export 3\n    severity: major\n');
  // a.cjs is production code, so the quality lens was dispatched beside the contract lens and wrote its file too.
  f.write('.specs-inferno/intents/alpha/reviews/quality/a.yaml', 'item: a\nverdict: clean\nfiles: [a.cjs]\n');
  const read = f.git('rev-parse', 'HEAD');
  const recorded = f.human('review', '--item', 'a', '--tree', f.root, '--reviewer', 'rev-1', '--quality-reviewer', 'rev-q');
  assert.equal(recorded.code, 2, recorded.out);

  build(f, ['--item', 'a'], { 'a.cjs': 'module.exports = 3;\n' }, { verify: false });
  const stale = review(f);
  assert.equal(stale.code, 3, stale.out);
  assert.match(stale.out, /^verify-item owed for a before its review/m, 'the proof of the first round is not the fix');

  assert.equal(f.verify('a').code, 0);
  const delta = review(f);
  assert.equal(delta.code, 3, delta.out);
  const range = `${short(f, read)}..${short(f, 'HEAD')}`;
  assert.deepEqual(block(delta.out).slice(1, 4), [`  previous ${ITEM_REVIEW('a')}`, `  range ${range} paths a.cjs`, `  proof ${proofPath(f.root, 'alpha', 'a')}`]);
  const data = payload(f);
  assert.equal(data.range, range);
  assert.deepEqual(data.paths, ['a.cjs']);
  assert.equal(data.proof, proofPath(f.root, 'alpha', 'a'));
});

test("a batch's proof gives each item's review only that item's paths, and its stale stop verifies the batch", (t) => {
  const f = setup(t);
  const baseline = f.git('rev-parse', 'HEAD');
  build(f, ['--items', 'a,b'], { 'a.cjs': 'module.exports = 2;\n', 'b.cjs': 'module.exports = 2;\n' });
  const result = review(f);
  assert.equal(result.code, 3, result.out);
  assert.deepEqual(block(result.out).slice(1, 3), [`  range ${short(f, baseline)}..${short(f, 'HEAD')} paths a.cjs`, `  proof ${proofPath(f.root, 'alpha', 'a')}`]);
  const other = review(f, 'b');
  assert.equal(other.code, 3, other.out);
  assert.equal(block(other.out)[1], `  range ${short(f, baseline)}..${short(f, 'HEAD')} paths b.cjs`);

  f.write('b.cjs', 'module.exports = 3;\n');
  f.land('b.cjs');
  const stale = review(f);
  assert.equal(stale.code, 3, stale.out);
  assert.match(stale.out, new RegExp(`^then run\\.cjs verify-item --items a,b --detach --tree ${f.root}, then node \\S+/run\\.cjs verify-item --items a,b --wait --tree ${f.root}, then run\\.cjs review --item a --tree `, 'm'));
});

test('an item that owns a host config under .specs-inferno/ is reviewed: the config is outside its proof and its review, its code is not', (t) => {
  const f = setup(t, { a: { editable: [CONFIG, 'a.cjs'], check: 'node -e "0"' } });
  const baseline = f.git('rev-parse', 'HEAD');
  build(f, ['--item', 'a'], { [CONFIG]: `${HOST}verification:\n  finalize: []\n`, 'a.cjs': 'module.exports = 2;\n' });
  const file = proofPath(f.root, 'alpha', 'a');
  const first = review(f);
  assert.equal(first.code, 3, first.out);
  assert.deepEqual(block(first.out).slice(0, 3), ['dispatch specsmd-inferno-reviewer item a', `  range ${short(f, baseline)}..${short(f, 'HEAD')} paths a.cjs`, `  proof ${file}`]);
  assert.deepEqual(payload(f).paths, ['a.cjs']);

  // A later change of the config alone leaves the proof of the code current.
  f.write(CONFIG, `${HOST}verification:\n  finalize: [true]\n`);
  f.land(CONFIG);
  const config = review(f);
  assert.equal(config.code, 3, config.out);
  assert.equal(block(config.out)[2], `  proof ${file}`);

  // A source file it owns that changed after the proof still makes the proof one of an older state.
  f.write('a.cjs', 'module.exports = 3;\n');
  f.land('a.cjs');
  const stale = review(f);
  assert.equal(stale.code, 3, stale.out);
  assert.match(stale.out, /^verify-item owed for a before its review/m);
  assert.doesNotMatch(stale.out, /^dispatch /m);
});
