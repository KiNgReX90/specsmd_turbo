'use strict';

/**
 * The notes of an intent (run-review-notes.cjs): what a reviewer saw without a ground leaves its lens file for a file of its
 * own, and stays open there until an intent review answers it. What the two records do with them stands in
 * run-review-file.test.cjs and run-intent-review-file.test.cjs.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const lib = require('./run-lib.cjs');
const { git, repo, write } = require('./review-fixture.cjs');
const { NOTE_KEYS, answerNotes, keepNotes, noteAnswers, noteLines, notesOf, openNotes, takeNotes } = require('./run-review-notes.cjs');

const DIR = '.specs-inferno/intents/alpha';
const CONTRACT = `${DIR}/reviews/a-one.yaml`;
const QUALITY = `${DIR}/reviews/quality/a-one.yaml`;
const NOTES = `${DIR}/notes/a-one.yaml`;
const INTENT = `${DIR}/review.yaml`;
const LATER = 'docs/FOLLOW-UPS.md';
const READ = 'abc1234abc1234abc1234abc1234abc1234abc12';

const clean = (rest = '') => `item: a-one\nverdict: clean\nfiles: [src/a.ts]\n${rest}`;
/** One note as a reviewer writes it. */
const note = (own = {}) => Object.entries({ file: 'src/a.ts', line: '1', evidence: 'a card number of 99 digits passes', harm: 'low', ...own })
  .map(([key, value], index) => `  ${index === 0 ? '- ' : '  '}${key}: ${value}\n`).join('');
const SECRET = note({ evidence: 'a gift card code stands in the log', harm: 'high', where: 'new-place' });
const HIGH = note({ line: 2, evidence: 'two buyers can spend one card', harm: 'high' });

const read = (tree, rel) => fs.readFileSync(path.join(tree, rel), 'utf8');
const commit = (tree, files, message) => {
  for (const [rel, body] of Object.entries(files)) write(tree, rel, body);
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', message]);
  return git(tree, ['rev-parse', 'HEAD']);
};
const take = (tree, rels = [CONTRACT, QUALITY]) => takeNotes(tree, 'alpha', 'a-one', rels, READ);
/** A host whose item a-one has `notes` on record, each as the contract lens wrote it. */
function noted(...notes) {
  const tree = repo().root;
  write(tree, CONTRACT, clean(`notes:\n${notes.join('')}`));
  take(tree);
  commit(tree, {}, 'review a-one clean');
  return tree;
}
const answer = (id, kind, reason = 'the shop refuses it at the till') => `  - id: ${id}\n    answer: ${kind}\n    reason: ${reason}\n`;
/** The answers the intent review file holds, as its schema reads them. */
function answering(tree, answers, followUps = null) {
  write(tree, INTENT, `verdict: clean\n${answers ? `notes:\n${answers}` : ''}`);
  return noteAnswers(tree, INTENT, lib.parseYaml(read(tree, INTENT)), followUps);
}
const refused = (tree, answers, why, followUps) => assert.throws(() => answering(tree, answers, followUps), (error) => {
  assert.equal(error.code, 'BAD_REVIEW');
  assert.match(error.message, why);
  return true;
});

// --- a note in a lens file ---------------------------------------------------------------

test('a note is a file, a line, evidence and a harm, and where for a secret alone', () => {
  assert.deepEqual(NOTE_KEYS, ['file', 'line', 'evidence', 'harm', 'where']);
  const held = (own) => notesOf(CONTRACT, lib.parseYaml(clean(`notes:\n${note(own)}`)));
  assert.deepEqual(held({}), [{ file: 'src/a.ts', line: '1', evidence: 'a card number of 99 digits passes', harm: 'low' }]);
  assert.equal(held({ harm: 'high', where: 'new-place' })[0].where, 'new-place');
  assert.equal(held({ harm: 'high', where: 'name' })[0].where, 'name');
  assert.deepEqual(notesOf(CONTRACT, lib.parseYaml(clean())), []);
  for (const [own, why] of [
    [{ harm: 'medium' }, /notes entry 1 harm reads medium; it must be high.*or low/],
    [{ line: 'two' }, /notes entry 1 line must be a line number, not two/],
    [{ evidence: '""' }, /notes entry 1 has no evidence/],
    [{ harm: 'high', where: 'log' }, /notes entry 1 where reads log; for a secret it is name, release, address, new-place/],
    [{ where: 'name' }, /notes entry 1 is a secret, by its where, and its harm reads low; .*harm: high/],
    [{ file: '../other/a.ts' }, /a path outside the tree/],
    [{ severity: 'minor' }, /unknown key severity in notes entry 1/],
  ]) assert.throws(() => held(own), why);
});

// --- the record of an item -------------------------------------------------------------------

test('the notes of both lenses go into one file under ids of their own, and leave their lens files as they were written otherwise', () => {
  const tree = repo().root;
  const quality = 'item: a-one\nverdict: clean\n# a word of its reviewer\nnotes:\n  - file: src/b.ts\n    line: 2\n    evidence: |\n      a price of\n\n      nothing passes\n    harm: high\n# and another\nfiles: [src/a.ts]\n';
  write(tree, CONTRACT, clean(`notes:\n${note()}read: aaa..bbb\n`));
  write(tree, QUALITY, quality);
  const added = take(tree);
  assert.deepEqual(added.map(({ id, lens, commit: at, harm }) => [id, lens, at, harm]), [['a-one:N1', 'contract', READ, 'low'], ['a-one:N2', 'quality', READ, 'high']]);
  assert.equal(read(tree, CONTRACT), clean('read: aaa..bbb\n'));
  assert.equal(read(tree, QUALITY), 'item: a-one\nverdict: clean\n# a word of its reviewer\n# and another\nfiles: [src/a.ts]\n');
  assert.deepEqual(lib.parseYaml(read(tree, NOTES)), { item: 'a-one', notes: [
    { id: 'a-one:N1', lens: 'contract', commit: READ, file: 'src/a.ts', line: '1', evidence: 'a card number of 99 digits passes', harm: 'low' },
    { id: 'a-one:N2', lens: 'quality', commit: READ, file: 'src/b.ts', line: '2', evidence: 'a price of nothing passes', harm: 'high' }] });
});

test('a lens file without notes, or with an empty list of them, makes no file', () => {
  const tree = repo().root;
  write(tree, CONTRACT, clean('"notes": []\n'));
  write(tree, QUALITY, clean());
  assert.deepEqual(take(tree), []);
  assert.equal(read(tree, CONTRACT), clean());
  assert.equal(fs.existsSync(path.join(tree, NOTES)), false);
  assert.deepEqual(keepNotes(tree, 'alpha', 'a-one'), { paths: [], out: [] });
});

test('a later round adds its notes behind the ones on record, and the same note goes in once', () => {
  const tree = noted(note(), HIGH);
  write(tree, CONTRACT, clean(`# round two\nnotes:\n${note({ line: 9 })}${note({ evidence: 'a card of no shop passes' })}`));
  assert.deepEqual(take(tree).map(({ id }) => id), ['a-one:N3']);
  assert.deepEqual(openNotes(tree, 'alpha').map(({ id, item, evidence }) => [id, item, evidence]), [
    ['a-one:N1', 'a-one', 'a card number of 99 digits passes'], ['a-one:N2', 'a-one', 'two buyers can spend one card'], ['a-one:N3', 'a-one', 'a card of no shop passes']]);
});

test('a record cut off in between loses no note and doubles none', () => {
  const tree = repo().root;
  write(tree, CONTRACT, clean(`notes:\n${note()}`));
  take(tree);
  // Cut off before the lens file was written: it holds its note still.
  write(tree, CONTRACT, clean(`notes:\n${note()}`));
  assert.deepEqual(take(tree), []);
  assert.equal(openNotes(tree, 'alpha').length, 1);
  // Cut off before the commit: the next record finds the file nobody committed.
  assert.deepEqual(take(tree), []);
  assert.deepEqual(keepNotes(tree, 'alpha', 'a-one').paths, [NOTES]);
});

test('the record commits the file of notes and names each high note once', () => {
  const tree = repo().root;
  write(tree, CONTRACT, clean(`notes:\n${note()}${HIGH}${SECRET}`));
  take(tree);
  const kept = keepNotes(tree, 'alpha', 'a-one');
  assert.deepEqual(kept.paths, [NOTES]);
  assert.deepEqual(kept.out, [
    'DIRECT a-one:N2: two buyers can spend one card, built in this run before the intent review',
    'DIRECT a-one:N3: a gift card code stands in the log, an item of its own at high, appended and built in this run before the intent review, whose answer names it']);
  commit(tree, {}, 'review a-one clean');
  assert.deepEqual(keepNotes(tree, 'alpha', 'a-one'), { paths: [], out: [] });
  write(tree, CONTRACT, clean(`# round two\nnotes:\n${note({ evidence: 'a third one', harm: 'high' })}`));
  take(tree);
  assert.deepEqual(keepNotes(tree, 'alpha', 'a-one').out, ['DIRECT a-one:N4: a third one, built in this run before the intent review']);
});

test('a file of notes that does not read is refused by name, never read as none', () => {
  const tree = noted(note());
  for (const body of ['item: a-one\nnotes:\n  - file: src/a.ts\n', 'item: a-one\n', '']) {
    write(tree, NOTES, body);
    assert.throws(() => openNotes(tree, 'alpha'), (error) => error.code === 'BAD_NOTES' && error.message.includes(`git checkout HEAD -- ${NOTES}`), JSON.stringify(body));
  }
});

// --- the intent review -------------------------------------------------------------------------

test('an intent review is told each open note, what answers it, and nothing where none is open', () => {
  assert.deepEqual(noteLines(repo().root, 'alpha', LATER), []);
  const tree = noted(note(), SECRET);
  const lines = noteLines(tree, 'alpha', LATER);
  assert.deepEqual(lines.slice(0, 2), ['  note a-one:N1 low src/a.ts:1: a card number of 99 digits passes',
    '  note a-one:N2 high src/a.ts:1: a gift card code stands in the log (a secret, where: new-place)']);
  assert.equal(lines.length, 3);
  assert.match(lines[2], /under notes: with id, answer and reason; .*puts a low one in docs\/FOLLOW-UPS\.md.*the commit that built it.*new-place is struck, with the id of the item appended/);
  assert.match(noteLines(noted(note()), 'alpha', null)[1], /a low one is struck, since this host names no file for follow-ups\. For a high one follow-up names in reason the commit that built it$/);
});

test('every open note is answered once, and no other', () => {
  const tree = noted(note(), HIGH);
  refused(tree, '', /note a-one:N1, a-one:N2 has no answer; answer every note struck or follow-up, and where a-one:N2 is not built yet, have it built/);
  refused(tree, answer('a-one:N2', 'struck'), /note a-one:N1 has no answer; answer every note struck or follow-up\./);
  refused(tree, answer('a-one:N1', 'confirmed'), /note a-one:N1 answer must be struck or follow-up/);
  refused(tree, answer('a-one:N7', 'struck'), /notes answers a-one:N7, a note this intent does not hold/);
  refused(tree, answer('a-one:N1', 'struck') + answer('a-one:N1', 'struck'), /note a-one:N1 is answered twice/);
  refused(tree, answer('a-one:N1', 'struck', '""'), /notes entry 1 has no reason/);
  assert.equal(answering(tree, answer('a-one:N1', 'struck') + answer('a-one:N2', 'struck')).length, 2);
});

test('a low note is a follow-up only on a host that names a file the tree can commit', () => {
  const tree = noted(note());
  const later = answer('a-one:N1', 'follow-up', 'the next plan asks it of the till');
  refused(tree, later, /note a-one:N1 is answered follow-up, and the host config names no file for one under review\.follow_ups: answer it struck/);
  assert.equal(answering(tree, later, LATER).length, 1);
  write(tree, '.gitignore', 'docs/FOLLOW-UPS.md\n');
  assert.throws(() => answering(tree, later, LATER), (error) => error.code === 'BAD_CONFIG' && /docs\/FOLLOW-UPS\.md, which git ignores/.test(error.message));
  assert.throws(() => answering(tree, later, 'docs'), (error) => error.code === 'BAD_CONFIG' && /names docs, which is no file/.test(error.message));
});

test('a high note is a follow-up only by a commit of this branch that built it since', () => {
  const tree = repo().root;
  const before = commit(tree, { 'src/b.ts': 'export const b = 3;\n' }, 'before the note');
  write(tree, CONTRACT, clean(`notes:\n${HIGH}`));
  take(tree);
  const record = commit(tree, {}, 'review a-one clean');
  const built = (sha) => answer('a-one:N1', 'follow-up', `built in ${sha}`);
  const why = /note a-one:N1 is harm: high, which is built in this run: a follow-up names in reason the commit of this branch that built it/;
  refused(tree, answer('a-one:N1', 'follow-up', 'the next plan does it'), why, LATER);
  for (const sha of [before, record, 'deadbeef1']) refused(tree, built(sha), why, LATER);
  refused(tree, built(commit(tree, { [`${DIR}/brief.md`]: '# Alpha, told anew\n' }, 'the ledger alone')), why, LATER);
  git(tree, ['checkout', '-qb', 'beside']);
  const beside = commit(tree, { 'src/b.ts': 'export const b = 4;\n' }, 'on another branch');
  git(tree, ['checkout', '-q', 'main']);
  refused(tree, built(beside), why, LATER);
  const sha = commit(tree, { 'src/b.ts': 'export const b = 5;\n' }, 'a card is spent once');
  for (const name of [sha, sha.slice(0, 7), sha.slice(0, 9).toUpperCase()]) assert.equal(answering(tree, built(name)).length, 1, name);
});

test('a secret at a new place ends with an item of its own, by an id the ledger holds', () => {
  const tree = noted(SECRET);
  const why = /note a-one:N1 is a secret at a new place, which is an item of its own: append that item, then answer struck with its id in reason/;
  refused(tree, answer('a-one:N1', 'follow-up', 'the item a-two does it'), why, LATER);
  refused(tree, answer('a-one:N1', 'struck', 'it is no code of a card'), why);
  refused(tree, answer('a-one:N1', 'struck', 'the item a-one masks it'), why);
  for (const other of ['a-two-more', 'not-a-two']) refused(tree, answer('a-one:N1', 'struck', `the item ${other} masks it`), why);
  assert.equal(answering(tree, answer('a-one:N1', 'struck', 'the appended item a-two masks it')).length, 1);
});

test('an answer stands beside its note, closes it, and puts a low follow-up on a line of the host', () => {
  const tree = noted(note({ evidence: 'a card number of 99 digits passes.' }), HIGH, note({ evidence: 'a card of no shop passes' }));
  const older = '# Later\n\n- beta-alpha a-one:N1 src/a.ts:1: one of another intent';
  const at = commit(tree, { 'src/b.ts': 'export const b = 5;\n', [LATER]: older }, 'a card is spent once');
  const answers = answering(tree, answer('a-one:N1', 'follow-up', 'the next plan asks it of the till') + answer('a-one:N2', 'follow-up', `built in ${at}`) + answer('a-one:N3', 'struck'), LATER);
  assert.deepEqual(answerNotes(tree, 'alpha', { notes: answers }, LATER), [NOTES, LATER]);
  assert.equal(read(tree, LATER), `${older}\n` +
    '- alpha a-one:N1 src/a.ts:1: a card number of 99 digits passes. the next plan asks it of the till (contract review at abc1234)\n');
  assert.deepEqual(openNotes(tree, 'alpha'), []);
  assert.deepEqual(lib.parseYaml(read(tree, NOTES)).notes.map(({ id, answer: said, reason }) => [id, said, reason]), [
    ['a-one:N1', 'follow-up', 'the next plan asks it of the till'], ['a-one:N2', 'follow-up', `built in ${at}`], ['a-one:N3', 'struck', 'the shop refuses it at the till']]);
  assert.deepEqual(noteLines(tree, 'alpha', LATER), []);
  // The same answers in a later file are read past, and the host's line stands once.
  assert.equal(answering(tree, answer('a-one:N1', 'follow-up'), null).length, 1);
  assert.deepEqual(answerNotes(tree, 'alpha', { notes: answers }, LATER), []);
  assert.equal(read(tree, LATER).match(/- alpha a-one:N1/g).length, 1);
});

test('a host without the file gets it at the first follow-up, and a record cut off writes no second line', () => {
  const tree = noted(note());
  const answers = answering(tree, answer('a-one:N1', 'follow-up', 'the next plan asks it'), 'notes/later/list.md');
  const before = read(tree, NOTES);
  answerNotes(tree, 'alpha', { notes: answers }, 'notes/later/list.md');
  write(tree, NOTES, before);
  answerNotes(tree, 'alpha', { notes: answers }, 'notes/later/list.md');
  assert.equal(read(tree, 'notes/later/list.md'), '- alpha a-one:N1 src/a.ts:1: a card number of 99 digits passes. the next plan asks it (contract review at abc1234)\n');
});

test('another answer to a note on record is held like a first one, and takes its place', () => {
  const tree = noted(note());
  answerNotes(tree, 'alpha', { notes: answering(tree, answer('a-one:N1', 'struck')) });
  refused(tree, answer('a-one:N1', 'follow-up'), /names no file for one under review\.follow_ups/);
  assert.deepEqual(answerNotes(tree, 'alpha', { notes: answering(tree, answer('a-one:N1', 'follow-up', 'it is one after all'), LATER) }, LATER), [NOTES, LATER]);
  assert.match(read(tree, NOTES), /answer: follow-up\n {4}reason: it is one after all/);
});

test('an archived intent keeps its notes', () => {
  const tree = noted(note());
  fs.mkdirSync(path.join(tree, '.specs-inferno/archive/intents'), { recursive: true });
  git(tree, ['mv', DIR, '.specs-inferno/archive/intents/alpha']);
  assert.deepEqual(openNotes(tree, 'alpha').map(({ id }) => id), ['a-one:N1']);
});
