'use strict';

// Two items sent out as one batch: verify-item holds both to the union of their specs, so work for b
// in a file only a owns passes, and the signed claims give the file to a. The commit says whose work
// it is, so one under `Item: b` alone sends its files to the reviewers of b, in the first review and
// in the review of a correction, while the proof of b stays what the signed records claim. A commit
// that names both hides whose work it holds: it sends nothing more, and the print says so.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');
const { proofAtHead } = require('./run-item-proof.cjs');
const { committedFiles, mixedLine } = require('./run-review-commits.cjs');

/** Items a and b with one file each, b with `more` beside it, and the cache where proofAtHead reads it. */
function pair(t, ...more) {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs', ...more] });
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => { if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before; });
  return f;
}

/** Commit `files`, name to text or null to remove one, under the `Item:` trailers of `items`. */
function commit(f, files, ...items) {
  for (const [file, text] of Object.entries(files)) {
    if (text === null) fs.rmSync(path.join(f.root, file));
    else f.write(file, text);
  }
  f.git('add', '-A', '--', ...Object.keys(files));
  f.git('commit', '-qm', `the work of ${items.join(' and ')}`, '-m', ['Cases: none', ...items.map((id) => `Item: ${id}`)].join('\n'));
}

/** One batch of a and b, whose builder's commits `land` makes, accepted with `changed` and verified. */
function batch(f, changed, land) {
  const id = f.start('--items', 'a,b');
  land();
  f.accepted(id, changed);
  const result = f.verify('--items', 'a,b');
  assert.equal(result.code, 0, result.out);
}

/** The dispatch `review --item <id>` owes, as its payload. */
function sent(f, id) {
  const result = f.call('review', '--item', id, '--tree', f.root);
  assert.equal(result.code, 3, result.out);
  return result.data;
}

test('a commit of one item alone sends a sibling\'s file it changed to that item\'s reviewers, and the proof stays as signed', (t) => {
  const f = pair(t);
  batch(f, ['a.cjs', 'b.cjs'], () => {
    commit(f, { 'a.cjs': 'the work of a\n' }, 'a');
    commit(f, { 'a.cjs': 'the work of a, and of b\n', 'b.cjs': 'the work of b\n', '.specs-inferno/note.md': 'a note\n' }, 'b');
  });
  const review = sent(f, 'b');
  assert.deepEqual(review.paths, ['b.cjs', 'a.cjs']);
  assert.deepEqual(review.quality.paths, ['b.cjs', 'a.cjs']);
  assert.deepEqual(proofAtHead(f.root, 'alpha', 'b').paths, ['b.cjs']);
  assert.deepEqual(sent(f, 'a').paths, ['a.cjs']);
  assert.doesNotMatch(f.human('review', '--item', 'b', '--tree', f.root).out, /names? another item beside/);
});

test('a commit that names both items sends nothing more, and the print names what it left out', (t) => {
  const f = pair(t);
  batch(f, ['a.cjs', 'b.cjs'], () => commit(f, { 'a.cjs': 'the work of a, or of b\n', 'b.cjs': 'the work of b\n' }, 'a', 'b'));
  assert.deepEqual(sent(f, 'b').paths, ['b.cjs']);
  const printed = f.human('review', '--item', 'b', '--tree', f.root).out.split('\n');
  const line = `commit ${f.git('rev-parse', '--short', 'HEAD')} names another item beside b, so nobody can tell whose work it holds: ` +
    'the reviewers of b are not sent a.cjs, which b does not own. A commit under `Item: b` alone sends them';
  assert.ok(printed.includes(line), printed.join('\n'));
});

test('the reviewer of each item of a batch is shown the guards in that item\'s files alone', (t) => {
  const f = pair(t, 'b.test.cjs');
  batch(f, ['a.cjs', 'b.cjs', 'b.test.cjs'], () => {
    commit(f, { 'a.cjs': 'the work of a\n' }, 'a');
    commit(f, { 'b.cjs': 'the work of b\n', 'b.test.cjs': "test('sells a card', { skip: noTill }, () => {});\n" }, 'b');
  });
  const shown = (id) => f.human('review', '--item', id, '--tree', f.root).out.match(/^ {2}guard .*$/gm);
  assert.deepEqual([shown('a'), shown('b')], [null, ["  guard b.test.cjs:1: test('sells a card', { skip: noTill }, () => {});"]]);
});

test('a correction of the item in a sibling\'s file is read by its next review', (t) => {
  const f = pair(t);
  batch(f, ['b.cjs'], () => commit(f, { 'b.cjs': 'the work of b\n' }, 'b'));
  assert.deepEqual(sent(f, 'b').paths, ['b.cjs']);
  const reviews = '.specs-inferno/intents/alpha/reviews';
  f.write(`${reviews}/b.yaml`, 'item: b\nverdict: fix\nfiles: [b.cjs]\nfindings:\n  - criterion: AC1 the card is sold\n    file: b.cjs\n    line: 1\n' +
    '    evidence: read b.cjs, it sells no card\n    fix: sell the card\n    severity: major\n');
  f.write(`${reviews}/quality/b.yaml`, 'item: b\nverdict: clean\nfiles: [b.cjs]\n');
  const recorded = f.call('review', '--item', 'b', '--reviewer', 'rev-1', '--quality-reviewer', 'rev-2', '--tree', f.root);
  assert.equal(recorded.code, 2, recorded.out);
  batch(f, ['a.cjs'], () => commit(f, { 'a.cjs': 'the correction of b\n' }, 'b'));
  assert.deepEqual(sent(f, 'b').paths, ['b.cjs', 'a.cjs']);
});

test('a minor correction of the item in a sibling\'s file settles on a proof of both items, and the settle asks for that one', (t) => {
  const f = pair(t);
  batch(f, ['b.cjs'], () => commit(f, { 'b.cjs': 'the work of b\n' }, 'b'));
  sent(f, 'b');
  const reviews = '.specs-inferno/intents/alpha/reviews';
  f.write(`${reviews}/b.yaml`, 'item: b\nverdict: fix\nfiles: [a.cjs, b.cjs]\nfindings:\n  - criterion: AC1 the card is sold\n    file: a.cjs\n    line: 1\n' +
    '    evidence: a.cjs names no card\n    fix: name the card\n    severity: minor\n');
  f.write(`${reviews}/quality/b.yaml`, 'item: b\nverdict: clean\nfiles: [b.cjs]\n');
  const recorded = f.call('review', '--item', 'b', '--reviewer', 'rev-1', '--quality-reviewer', 'rev-2', '--tree', f.root);
  assert.equal(recorded.code, 2, recorded.out);
  batch(f, ['a.cjs'], () => commit(f, { 'a.cjs': 'the correction of b\n' }, 'b'));
  assert.equal(f.verify('b').code, 0);
  const owed = f.human('review', '--item', 'b', '--tree', f.root);
  assert.equal(owed.code, 3, owed.out);
  assert.match(owed.out, /^settle owed for b: .* its verify-item proof does not hold a\.cjs, which the correction changed$/m);
  assert.match(owed.out, /^run run\.cjs verify-item --items b,a --detach /m);
  assert.equal(f.verify('--items', 'b,a').code, 0);
  assert.equal(f.human('review', '--item', 'b', '--tree', f.root).code, 0);
});

test('a minor correction in a file granted for a sibling by name settles on a proof of both items as well', (t) => {
  const f = pair(t);
  const id = f.start('--items', 'a,b');
  assert.equal(f.call('grant', id, '--path', 'walk.cjs', '--item', 'a', '--tree', f.root).code, 0);
  commit(f, { 'b.cjs': 'the work of b\n' }, 'b');
  commit(f, { 'walk.cjs': 'the work of a\n' }, 'a');
  f.accepted(id, ['b.cjs', 'walk.cjs']);
  assert.equal(f.verify('--items', 'a,b').code, 0);
  assert.deepEqual(sent(f, 'b').paths, ['b.cjs']);
  const reviews = '.specs-inferno/intents/alpha/reviews';
  f.write(`${reviews}/b.yaml`, 'item: b\nverdict: fix\nfiles: [b.cjs, walk.cjs]\nfindings:\n  - criterion: AC1 the card is sold\n    file: walk.cjs\n    line: 1\n' +
    '    evidence: walk.cjs names no card\n    fix: name the card\n    severity: minor\n');
  f.write(`${reviews}/quality/b.yaml`, 'item: b\nverdict: clean\nfiles: [b.cjs]\n');
  assert.equal(f.call('review', '--item', 'b', '--reviewer', 'rev-1', '--quality-reviewer', 'rev-2', '--tree', f.root).code, 2);
  batch(f, ['walk.cjs'], () => commit(f, { 'walk.cjs': 'the correction of b\n' }, 'b'));
  assert.equal(f.verify('b').code, 0);
  const owed = f.human('review', '--item', 'b', '--tree', f.root);
  assert.match(owed.out, /^run run\.cjs verify-item --items b,a --detach /m, owed.out);
  assert.equal(f.verify('--items', 'b,a').code, 0);
  assert.equal(f.human('review', '--item', 'b', '--tree', f.root).code, 0);
});

test('a late commit of the item in a sibling\'s file owes the delta at the review step and at the landing alike', (t) => {
  const f = pair(t);
  batch(f, ['b.cjs'], () => commit(f, { 'b.cjs': 'the work of b\n' }, 'b'));
  sent(f, 'b');
  const reviews = '.specs-inferno/intents/alpha/reviews';
  for (const file of ['b.yaml', 'quality/b.yaml']) f.write(`${reviews}/${file}`, 'item: b\nverdict: clean\nfiles: [b.cjs]\n');
  const recorded = f.call('review', '--item', 'b', '--reviewer', 'rev-1', '--quality-reviewer', 'rev-2', '--tree', f.root);
  assert.equal(recorded.code, 0, recorded.out);
  batch(f, ['a.cjs'], () => commit(f, { 'a.cjs': 'a late change of b\n' }, 'b'));
  assert.equal(sent(f, 'b').owed, 'a.cjs changed since the last review, which does not list it');
  const landing = f.human('integrate', '--item', 'b', '--tree', f.root);
  assert.equal(landing.code, 3, landing.out);
  assert.match(landing.out, /ITEM_REVIEW_OWED.* b: a\.cjs changed since its review, which does not list it, run /);
});

test('a move names both its paths, and a file the range no longer holds a change of is not named', (t) => {
  const f = pair(t);
  const from = f.git('rev-parse', 'HEAD');
  commit(f, { 'draft.cjs': 'a draft\n', 'é.cjs': 'a name git quotes\n' }, 'b');
  commit(f, { 'draft.cjs': null }, 'b');
  assert.deepEqual(committedFiles(f.root, 'b', from), ['é.cjs']);
  assert.deepEqual(committedFiles(f.root, 'a', from), []);
  commit(f, { 'other.cjs': null, 'moved.cjs': 'other\n' }, 'b');
  assert.deepEqual(committedFiles(f.root, 'b', from), ['moved.cjs', 'other.cjs', 'é.cjs']);
});

test('the line on mixed commits names each of them once and ten files at most, and says nothing of the item\'s own files or the ledger\'s', (t) => {
  const f = pair(t);
  const from = f.git('rev-parse', 'HEAD');
  commit(f, { 'b.cjs': 'the work of both\n', '.specs-inferno/note.md': 'a note\n' }, 'a', 'b');
  assert.deepEqual(mixedLine(f.root, 'b', from, ['b.cjs']), []);
  assert.equal(mixedLine(f.root, 'a', from, ['a.cjs']).length, 1);
  assert.match(mixedLine(f.root, 'a', from, ['a.cjs'])[0], / are not sent b\.cjs, which a does not own\./);
  commit(f, { 'c.cjs': 'the work of b\n' }, 'b');
  assert.deepEqual(mixedLine(f.root, 'b', from, ['b.cjs']), [], 'a commit of b alone hides nothing');
  const many = Array.from({ length: 12 }, (_, n) => `many/f${String(n).padStart(2, '0')}.cjs`);
  commit(f, Object.fromEntries(many.map((file) => [file, 'the work of both\n'])), 'a', 'b');
  const sha = (rev) => f.git('rev-parse', '--short', rev);
  assert.deepEqual(mixedLine(f.root, 'a', from, ['a.cjs']), [
    `commits ${sha('HEAD')}, ${sha('HEAD~2')} name another item beside a, so nobody can tell whose work they hold: the reviewers of a are not sent ` +
      `${['b.cjs', ...many.slice(0, 9)].join(', ')} and 3 more, which a does not own. A commit under \`Item: a\` alone sends them`]);
});
