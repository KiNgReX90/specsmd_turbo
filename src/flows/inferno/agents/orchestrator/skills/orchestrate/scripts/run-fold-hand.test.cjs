'use strict';

// A fold of the base that conflicts in a path an item claims leaves bytes no builder wrote and no clean
// fold explains, so verify-item refuses them until a dispatch of the item holds them. Both refusals the
// orchestrator meets, integrate's over the conflict and verify-item's over the resolution, name the calls
// that carry it, and none of them starts a builder. A file under merge=union does not conflict at all.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { fixture, printedCalls } = require('./run-attribution-fixture.cjs');
const { handFolds } = require('./run-fold.cjs');
const { resolvedLines } = require('./run-fold-hand.cjs');
const { foldBase } = require('./run-gate.cjs');
const { writeFile } = require('./test-write.cjs');

const HELD = 'module.exports = 1;\n';
const STATE = '.specs-inferno/state.yaml';

/** Items `ids` built as one chain, each `files` holding `text`, accepted and committed. */
function built(f, ids, files, text = `${HELD}the item\n`) {
  const id = f.start(...(ids.length > 1 ? ['--items', ids.join(',')] : ['--item', ids[0]]));
  for (const file of files) f.write(file, text);
  f.accepted(id, files);
  f.land(...files);
}

/** integrate's own refusal over the fold, as printed. */
function refusedFold(f, ...args) {
  const result = f.human('integrate', ...args, '--tree', f.root);
  assert.equal(result.code, 2, result.out);
  assert.match(result.out, /ERROR \[FOLD_CONFLICT\] conflict folding main into intent: /);
  return result.out;
}

/** Finish the open fold with `files`, name to text, by hand; returns its short sha. */
function resolved(f, files) {
  for (const [file, text] of Object.entries(files)) f.write(file, text);
  f.git('add', '--', ...Object.keys(files));
  f.git('commit', '-qm', 'fold main, resolved by hand');
  return f.git('rev-parse', '--short', 'HEAD');
}

/** The way on from `line` run as printed, a dispatch id where it names one; `between` runs before the accept. Returns the last result. */
function followed(f, line, between = () => {}) {
  let id = null;
  let last = null;
  for (const call of printedCalls(line).filter((one) => !one.startsWith('review '))) {
    if (call.startsWith('accept-dispatch')) between();
    last = f.asPrinted(call.replace('<dispatch_id>', id));
    assert.equal(last.code, 0, `${call}\n${last.out}`);
    if (call.startsWith('dispatch-log')) id = last.data.dispatch_id;
  }
  return last;
}

/** The calls a way on names for `ids` over `paths`, in their order. */
const calls = (f, ids, paths, reviewed = ids) => {
  const items = ids.length > 1 ? `--items ${ids.join(',')}` : ids[0];
  return [
    `dispatch-log alpha --items ${ids.join(',')} --no-builder --tree ${f.root}`,
    `accept-dispatch <dispatch_id> --changed-paths '${JSON.stringify(paths)}' --tree ${f.root}`,
    `verify-item ${items} --detach --tree ${f.root}`, `verify-item ${items} --wait --tree ${f.root}`,
    ...reviewed.map((id) => `review --item ${id} --tree ${f.root} --intent alpha`),
  ];
};

const lineOf = (out, start) => out.split('\n').find((line) => line.startsWith(start));

test('integrate\'s refusal over a conflict in a path an item claims names the calls that carry the resolution, and they clear verify-item', (t) => {
  const f = fixture(t, { a: ['spec.cjs'], b: ['b.cjs'] });
  built(f, ['a'], ['spec.cjs']);
  built(f, ['b'], ['b.cjs']);
  f.moveBase('spec.cjs', `${HELD}the base\n`);
  const out = refusedFold(f);
  const line = lineOf(out, 'a claims spec.cjs: once the resolution is committed, run ');
  assert.ok(line, out);
  assert.deepEqual(printedCalls(line), calls(f, ['a'], ['spec.cjs']));
  assert.doesNotMatch(out, /^b claims/m);

  resolved(f, { 'spec.cjs': `${HELD}the item\nthe base\n` });
  followed(f, line);
  assert.equal(f.verify('a').code, 0);
  assert.equal(f.verify('b').code, 0);
  const log = fs.readFileSync(path.join(f.cache, 'specsmd-inferno', 'repo', 'dispatch', 'alpha.log'), 'utf8').trim().split('\n').pop();
  assert.match(log, /\tnone\torchestrator\t/, 'the log claims no builder');
});

test('verify-item names the fold a resolution came by and the same calls, and never a builder\'s correction', (t) => {
  const f = fixture(t, { a: ['spec.cjs'] });
  built(f, ['a'], ['spec.cjs']);
  f.moveBase('spec.cjs', `${HELD}the base\n`);
  refusedFold(f);
  const sha = resolved(f, { 'spec.cjs': `${HELD}the item\nthe base\n` });
  const refused = f.human('verify-item', 'a', '--tree', f.root);
  assert.equal(refused.code, 2, refused.out);
  assert.match(refused.out, new RegExp(`accepted dispatch bytes changed at spec\\.cjs: spec\\.cjs was resolved by hand in the fold ${sha}, and no accepted dispatch of a holds that\\. A dispatch no builder`));
  assert.doesNotMatch(refused.out, /resumes the builder|changed again/);
  assert.deepEqual(printedCalls(refused.out), calls(f, ['a'], ['spec.cjs']));
  followed(f, refused.out);
  assert.equal(f.verify('a').code, 0);
});

test('a chain takes one dispatch for all its items, and the review of those still to land', (t) => {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'], c: ['c.cjs'], d: ['d.cjs'] });
  built(f, ['c'], ['c.cjs']);
  built(f, ['d'], ['d.cjs']);
  built(f, ['a', 'b'], ['a.cjs', 'b.cjs']);
  const state = fs.readFileSync(path.join(f.root, STATE), 'utf8');
  f.write(STATE, state.replace(/(- id: [ac]\n\s+status: )pending/g, '$1completed'));
  f.land(STATE);
  f.start('--item', 'd');
  for (const file of ['a.cjs', 'b.cjs', 'c.cjs', 'd.cjs']) f.moveBase(file, `${HELD}the base\n`);
  const out = refusedFold(f);
  assert.deepEqual(printedCalls(lineOf(out, 'a, b claims ')), calls(f, ['a', 'b'], ['a.cjs', 'b.cjs'], ['b']));
  assert.doesNotMatch(out, /^c claims/m, 'no verify-item runs after an item\'s landing');
  assert.doesNotMatch(out, /^d claims/m, 'its builder is at work, and a dispatch-log over that one is refused');
});

test('a conflict in the ledger beside it hides no way on, and more than ten paths are all in the call', (t) => {
  const files = Array.from({ length: 12 }, (_, n) => `src/${String(n).padStart(2, '0')}${n === 11 ? ' é' : ''}.cjs`);
  const f = fixture(t, { a: files });
  built(f, ['a'], files);
  const state = fs.readFileSync(path.join(f.root, STATE), 'utf8');
  f.write(STATE, state.replace('status: in_progress', 'status: in_progress\n    title: ours'));
  f.land(STATE);
  f.moveBase(STATE, state.replace('status: in_progress', 'status: in_progress\n    title: theirs'));
  for (const file of files) f.moveBase(file, `${HELD}the base\n`);
  const out = refusedFold(f);
  assert.match(out, /conflict folding main into intent: \.specs-inferno\/state\.yaml, (?:src\/0\d\.cjs, ){8}src\/08\.cjs\. Resolve/);
  assert.deepEqual(printedCalls(lineOf(out, 'a claims ')), calls(f, ['a'], files));
});

test('a conflict in a path no item claims, and the gate\'s own fold, keep the refusal as it was', (t) => {
  const f = fixture(t, { a: ['spec.cjs'] });
  built(f, ['a'], ['spec.cjs']);
  f.write('other.cjs', 'ours\n');
  f.land('other.cjs');
  f.moveBase('other.cjs', 'theirs\n');
  const plain = (file) => `conflict folding main into intent: ${file}. Resolve them in the worktree so both sides' goals survive, commit, then run the step again.`;
  assert.ok(refusedFold(f).trimEnd().endsWith(plain('other.cjs')));
  resolved(f, { 'other.cjs': 'both\n' });
  f.moveBase('spec.cjs', `${HELD}the base\n`);
  assert.throws(() => foldBase(f.root, 'main'), { code: 'FOLD_CONFLICT', message: plain('spec.cjs') });
});

test('a fold git refuses over an uncommitted file keeps that refusal, and names no way on', (t) => {
  const f = fixture(t, { a: ['spec.cjs'] });
  built(f, ['a'], ['spec.cjs']);
  f.moveBase('other.cjs', 'theirs\n');
  f.write('other.cjs', 'ours\n');
  const refused = f.human('integrate', '--tree', f.root);
  assert.equal(refused.code, 2, refused.out);
  assert.match(refused.out, /ERROR \[DIRTY\] refusing to fold main into intent over .*: other\.cjs\. /);
  assert.doesNotMatch(refused.out, /a claims/);
});

test('a record nobody can read leaves the conflict the refusal', (t) => {
  const f = fixture(t, { a: ['spec.cjs'] });
  built(f, ['a'], ['spec.cjs']);
  built(f, ['a'], ['spec.cjs'], `${HELD}the item, again\n`);
  f.moveBase('spec.cjs', `${HELD}the base\n`);
  // The first of its two attempts leaves the cache, and with it what the record on hand is read through.
  const kept = fs.readdirSync(f.cache, { recursive: true }).map((name) => path.join(f.cache, name)).filter((file) => file.endsWith('.json') && !/current-/.test(file));
  const [first] = kept.filter((file) => (JSON.parse(fs.readFileSync(file, 'utf8')).previous || [1]).length === 0);
  fs.rmSync(first);
  assert.doesNotMatch(refusedFold(f), /missing from the cache|a claims/);
});

test('a resolution somebody changed again is set aside first, and the calls still clear verify-item', (t) => {
  const f = fixture(t, { a: ['spec.cjs'] });
  built(f, ['a'], ['spec.cjs']);
  f.moveBase('spec.cjs', `${HELD}the base\n`);
  refusedFold(f);
  const sha = resolved(f, { 'spec.cjs': `${HELD}the item\nthe base\n` });
  const later = `${HELD}the item\nthe base\nand a later hand\n`;
  f.write('spec.cjs', later);
  f.land('spec.cjs');
  const refused = f.human('verify-item', 'a', '--tree', f.root);
  const from = f.git('rev-parse', `${sha}^1`);
  assert.match(refused.out, new RegExp(`the fold ${sha}, and no accepted dispatch of a holds that\\. spec\\.cjs changed again after that: keep a copy and set it aside first, git checkout ${from} -- spec\\.cjs\\. `));
  assert.match(refused.out, /; then put your copy of spec\.cjs back; then /);
  f.git('checkout', from, '--', 'spec.cjs');
  followed(f, refused.out, () => f.write('spec.cjs', later));
  assert.equal(f.verify('a').code, 0);
});

test('a claimed path a commit that is no fold changed keeps its own refusal, beside a resolved one too', (t) => {
  const f = fixture(t, { a: ['spec.cjs', 'a.cjs'] });
  built(f, ['a'], ['spec.cjs', 'a.cjs']);
  f.write('a.cjs', 'by hand\n');
  f.land('a.cjs');
  const alone = f.human('verify-item', 'a', '--tree', f.root);
  assert.match(alone.out, /accepted dispatch bytes changed at a\.cjs: run dispatch-log before a correction resumes the builder/);
  assert.doesNotMatch(alone.out, /resolved by hand/);
  f.moveBase('spec.cjs', `${HELD}the base\n`);
  assert.throws(() => foldBase(f.root, 'main'), { code: 'FOLD_CONFLICT' });
  resolved(f, { 'spec.cjs': `${HELD}the item\nthe base\n` });
  const both = f.human('verify-item', 'a', '--tree', f.root).out;
  assert.match(both, /accepted dispatch bytes changed at a\.cjs: run dispatch-log before a correction/);
  assert.match(both, /^accepted dispatch bytes changed at spec\.cjs: spec\.cjs was resolved by hand in the fold /m);
});

/** Item a and the base both appended to the end of `ledger.jsonl`, under `attribute`, and the base was folded in: true when git merged it cleanly. */
function appended(f, attribute, ours = `${HELD}the item\n`, theirs = `${HELD}the base\n`) {
  if (attribute) {
    f.moveBase('.gitattributes', `ledger.jsonl ${attribute}\n`);
    f.git('merge', '-q', '--no-edit', 'main');
  }
  built(f, ['a'], ['ledger.jsonl'], ours);
  f.moveBase('ledger.jsonl', theirs);
  try {
    f.git('merge', '-q', '--no-edit', 'main');
    return true;
  } catch (error) {
    return false;
  }
}

test('a fold git merged under the file\'s merge=union is the base\'s, so verify-item asks no dispatch', (t) => {
  const f = fixture(t, { a: ['ledger.jsonl'] });
  assert.equal(appended(f, 'merge=union'), true);
  assert.match(f.git('show', 'HEAD:ledger.jsonl'), /the item\nthe base/);
  const result = f.verify('a');
  assert.equal(result.code, 0, result.out);
  assert.deepEqual(result.data.outside, []);
  f.write('ledger.jsonl', `${HELD}the item\nthe base\nby hand\n`);
  assert.equal(f.verify('a').code, 2, 'a line nobody\'s fold brought');
});

test('without the attribute the same two appends conflict, and the resolution still owes a dispatch', (t) => {
  const f = fixture(t, { a: ['ledger.jsonl'] });
  assert.equal(appended(f, null), false);
  resolved(f, { 'ledger.jsonl': `${HELD}the item\nthe base\n` });
  const refused = f.verify('a');
  assert.equal(refused.code, 2, refused.out);
  assert.match(refused.out, /accepted dispatch bytes changed at ledger\.jsonl/);
});

test('a file under merge=binary or -merge that both sides changed owes a dispatch, though its lines would merge', (t) => {
  const lines = (top, bottom) => `${top}\n\n\n\n\n\n${bottom}\n`;
  for (const attribute of ['merge=binary', '-merge']) {
    const f = fixture(t, { a: ['ledger.jsonl'] });
    f.moveBase('ledger.jsonl', lines('one', 'two'));
    f.git('merge', '-q', '--no-edit', 'main');
    assert.equal(appended(f, attribute, lines('one', 'the item'), lines('the base', 'two')), false, attribute);
    resolved(f, { 'ledger.jsonl': lines('the base', 'the item') });
    const refused = f.verify('a');
    assert.equal(refused.code, 2, refused.out);
    assert.match(refused.out, /ledger\.jsonl was resolved by hand in the fold /);
  }
});

test('the reader names each fold a person finished, one of a base rewritten since too, and any other merge only when no base is named', (t) => {
  const f = fixture(t, { a: ['spec.cjs'] });
  const from = f.git('rev-parse', 'HEAD');
  const merged = (branch, text) => {
    try { f.git('merge', '-q', '--no-edit', branch); } catch (error) { resolved(f, { 'spec.cjs': text }); }
    return f.git('rev-parse', 'HEAD');
  };
  f.write('spec.cjs', `${HELD}the item\n`);
  f.land('spec.cjs');
  f.moveBase('spec.cjs', `${HELD}the base, early\n`);
  f.git('checkout', '-qb', 'side', from);
  f.write('spec.cjs', `${HELD}the side\n`);
  f.land('spec.cjs');
  // A fold the side branch finished is on no line of HEAD's own.
  merged('main', `${HELD}the side\n`);
  f.git('checkout', '-q', 'intent');
  const side = merged('side', `${HELD}the item\nthe side\n`);
  f.moveBase('other.cjs', 'the base, clean\n');
  merged('main', null);
  f.moveBase('spec.cjs', `${HELD}the base\n`);
  const fold = merged('main', `${HELD}the item\nthe side\nthe base\n`);
  const files = ['spec.cjs'];
  assert.deepEqual(handFolds(f.root, from, 'main'), [{ fold, files }]);
  assert.deepEqual(handFolds(f.root, from), [{ fold: side, files }, { fold, files }]);
  assert.deepEqual(handFolds(f.root, fold, 'main'), []);
  assert.deepEqual(handFolds(f.root, from, 'intent'), [], 'on the base itself nothing is a fold');
  const base = path.join(path.dirname(f.root), 'base');
  f.git('-C', base, 'commit', '-q', '--amend', '-m', 'the base moved, said better');
  assert.deepEqual(handFolds(f.root, from, 'main'), [{ fold, files }], 'the same patch, rewritten');

  // A git with no merge-tree --write-tree tells no conflict: nothing is named, and nothing fails.
  const bin = path.join(path.dirname(f.root), 'bin');
  fs.mkdirSync(bin);
  const real = process.env.PATH.split(path.delimiter).map((dir) => path.join(dir, 'git')).find((file) => fs.existsSync(file));
  writeFile(path.join(bin, 'git'), `#!/bin/sh\n[ "$1" = merge-tree ] && exit 129\nexec '${real}' "$@"\n`, { mode: 0o755 });
  const before = process.env.PATH;
  process.env.PATH = `${bin}${path.delimiter}${before}`;
  try {
    assert.deepEqual(handFolds(f.root, from, 'main'), []);
    assert.deepEqual(resolvedLines(f.root, from, 'main'), []);
  } finally {
    process.env.PATH = before;
  }
});

test('a landing a person resolved is one of those folds once the host names its branch, and the reviewer reads it', (t) => {
  const f = fixture(t, { a: ['spec.cjs'] });
  const from = f.git('rev-parse', 'HEAD');
  f.git('checkout', '-qb', 'direct/x', from);
  f.write('spec.cjs', `${HELD}the landing\n`);
  f.land('spec.cjs');
  f.git('checkout', '-q', 'intent');
  f.write('spec.cjs', `${HELD}the item\n`);
  f.land('spec.cjs');
  assert.throws(() => f.git('merge', '-q', '--no-edit', 'direct/x'));
  const fold = resolved(f, { 'spec.cjs': `${HELD}the item\nthe landing\n` });
  assert.deepEqual(resolvedLines(f.root, from, 'main'), [], 'a merge of a branch the key does not name is the run\'s own');
  f.write('.specs-inferno/config.yaml', 'delivery:\n  base_branch: main\n  landings: ["direct/**"]\n');
  assert.deepEqual(resolvedLines(f.root, from, 'main'), [`  fold ${fold} resolved spec.cjs by hand: read it as part of the change, and judge whether both sides' goals survive: ` +
    `git show --remerge-diff ${fold} -- spec.cjs`]);
  assert.deepEqual(handFolds(f.root, from, 'intent'), [], 'on the base itself a landing has landed');
});
