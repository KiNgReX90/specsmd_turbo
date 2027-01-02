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
const { STATE, git, repo, write } = require('./review-fixture.cjs');
const { NOTE_KEYS, answerNotes, checkNotes, keepNotes, noteAnswers, noteLines, notesOf, openNotes, takeNotes } = require('./run-review-notes.cjs');

const DIR = '.specs-inferno/intents/alpha';
const CONTRACT = `${DIR}/reviews/a-one.yaml`;
const QUALITY = `${DIR}/reviews/quality/a-one.yaml`;
const NOTES = `${DIR}/notes/a-one.yaml`;
const INTENT = `${DIR}/review.yaml`;
const LATER = 'docs/FOLLOW-UPS.md';
const LEDGER = '.specs-inferno/state.yaml';
/** The commit a note was read at, which no repository here holds, as after a rebase. */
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
const take = (tree, rels = [CONTRACT, QUALITY], at = READ) => takeNotes(tree, 'alpha', 'a-one', rels, at);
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
  assert.deepEqual(NOTE_KEYS, ['file', 'line', 'evidence', 'harm', 'where', 'guard']);
  const held = (own) => notesOf(CONTRACT, lib.parseYaml(clean(`notes:\n${note(own)}`)));
  assert.deepEqual(held({}), [{ file: 'src/a.ts', line: '1', evidence: 'a card number of 99 digits passes', harm: 'low' }]);
  assert.equal(held({ harm: 'high', where: 'new-place' })[0].where, 'new-place');
  assert.equal(held({ harm: 'high', where: 'name' })[0].where, 'name');
  assert.equal(held({ guard: 'true' })[0].guard, 'true');
  assert.deepEqual(notesOf(CONTRACT, lib.parseYaml(clean())), []);
  for (const [own, why] of [
    [{ harm: 'medium' }, /notes entry 1 harm reads medium; it must be high.*or low/],
    [{ line: 'two' }, /notes entry 1 line must be a line number, not two/],
    [{ evidence: '""' }, /notes entry 1 has no evidence/],
    [{ harm: 'high', where: 'log' }, /notes entry 1 where reads log; for a secret it is name, release, address, new-place/],
    [{ where: 'name' }, /notes entry 1 is a secret, by its where, and its harm reads low; .*harm: high/],
    [{ guard: 'yes' }, /notes entry 1 guard reads yes; it is true on a note that asks for a stronger guard, and left out of any other/],
    ...['high', 'low'].map((harm) => [{ guard: 'true', where: 'new-place', harm }, /notes entry 1 is a secret, by its where, and carries guard; .*: leave guard out, and write harm: high/]),
    [{ guard: 'true', harm: 'high' }, /notes entry 1 asks for a stronger guard, and its harm reads high; where a run shows a wrong state it is a finding with guard: true and run, and else harm: low/],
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
    assert.throws(() => openNotes(tree, 'alpha'), (error) => error.code === 'BAD_NOTES' && error.message.includes(`(git checkout HEAD -- ${NOTES})`), JSON.stringify(body));
    assert.throws(() => checkNotes(tree, 'alpha', 'a-one'), (error) => error.code === 'BAD_NOTES');
  }
  assert.equal(checkNotes(tree, 'alpha', 'a-two'), undefined, 'an item without one');
});

test('where HEAD holds the broken copy too, the refusal names the last commit whose copy reads, and nothing read there is told anew', () => {
  const tree = noted(HIGH);
  const good = git(tree, ['rev-parse', 'HEAD']);
  const broken = `${read(tree, NOTES)}built in this run, see above\n`;
  const built = commit(tree, { [NOTES]: broken, 'src/b.ts': 'export const b = 5;\n' }, 'a card is spent once, and the note marked by hand');
  commit(tree, { [NOTES]: `${broken}- and more\n` }, 'marked again');
  const back = new RegExp(`put back the last copy that reads \\(git checkout ([0-9a-f]+) -- ${NOTES}\\), then run the same command again\\.$`);
  for (const body of [read(tree, NOTES), 'item: a-one\n']) {
    write(tree, NOTES, body);
    assert.throws(() => checkNotes(tree, 'alpha', 'a-one'), (error) => good.startsWith((back.exec(error.message) || [])[1]), body);
  }
  git(tree, ['checkout', good, '--', NOTES]);
  write(tree, CONTRACT, clean(`# round two\nnotes:\n${note({ evidence: 'a third one', harm: 'high' })}`));
  assert.deepEqual(take(tree).map(({ id }) => id), ['a-one:N2']);
  assert.deepEqual(keepNotes(tree, 'alpha', 'a-one'), { paths: [NOTES], out: ['DIRECT a-one:N2: a third one, built in this run before the intent review'] });
  // The commit that built the note broke the copy, and the note stood in the one before it.
  commit(tree, {}, 'review a-one clean');
  assert.equal(answering(tree, answer('a-one:N1', 'follow-up', `built in ${built}`) + answer('a-one:N2', 'struck')).length, 2);
  // A file taken out and written anew counts its ids from one, so its note is a new one.
  git(tree, ['rm', '-q', NOTES]);
  commit(tree, {}, 'the notes taken out');
  write(tree, CONTRACT, clean(`# round three\nnotes:\n${HIGH}`));
  take(tree);
  assert.equal(keepNotes(tree, 'alpha', 'a-one').out.length, 1);
});

test('a file of notes no commit holds as one that reads is mended by hand', () => {
  const tree = repo().root;
  write(tree, NOTES, 'item: a-one\n');
  const why = /no commit here holds a copy that reads, so write it as one by hand, item and under notes each note with its id, then run/;
  assert.throws(() => checkNotes(tree, 'alpha', 'a-one'), why);
  commit(tree, {}, 'broken from the start');
  assert.throws(() => checkNotes(tree, 'alpha', 'a-one'), why);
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

test('a note that asks for a stronger guard is a follow-up that names its facts, or untrue', () => {
  const tree = noted(note({ evidence: 'the list of what the page may read misses the courier', guard: 'true' }));
  const lines = noteLines(tree, 'alpha', LATER);
  assert.match(lines[0], /misses the courier \(asks for a stronger guard\)$/);
  assert.match(lines[1], /\. One that asks for a stronger guard is answered follow-up, unless it is untrue: reason is the criterion the next item on those facts owes, and names them, each as <table>\.<column> or by the file or the call that gives it$/);
  assert.doesNotMatch(noteLines(tree, 'alpha', null)[1], /stronger guard is answered/, 'a host without the file can only strike it');
  assert.doesNotMatch(noteLines(noted(note()), 'alpha', LATER)[1], /stronger guard/);
  for (const reason of ['a later plan does it', 'the list misses one member. The next item closes it', 'e.g. the next plan']) refused(tree, answer('a-one:N1', 'follow-up', `"${reason}"`), /note a-one:N1 asks for a stronger guard, and its answer names no fact: give in reason the criterion /, LATER);
  for (const fact of ['parcels.courier', 'src/page.ts', 'courierOf()', '`courier`']) assert.equal(answering(tree, answer('a-one:N1', 'follow-up', `"the page reads nothing but what ${fact} gives"`), LATER).length, 1, fact);
  assert.equal(answering(tree, answer('a-one:N1', 'struck', 'the list holds the courier'), LATER).length, 1);
  refused(tree, answer('a-one:N1', 'follow-up', 'over parcels.courier'), /names no file for one under review\.follow_ups/);
  assert.equal(answering(noted(note()), answer('a-one:N1', 'follow-up', 'a later plan does it'), LATER).length, 1, 'any other note as it was');
  answerNotes(tree, 'alpha', { notes: answering(tree, answer('a-one:N1', 'follow-up', 'the page reads nothing but parcels.courier'), LATER) }, LATER);
  assert.match(read(tree, LATER), /misses the courier\. the page reads nothing but parcels\.courier \(contract review at abc1234, asks for a stronger guard\)\n$/, 'by which a later plan knows it');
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
  // A note of a later round was not built by what came before it, though the file of notes stood there.
  write(tree, CONTRACT, clean(`# round two\nnotes:\n${note({ evidence: 'a card pays in two shops', harm: 'high' })}`));
  take(tree);
  commit(tree, {}, 'review a-one clean');
  refused(tree, built(sha) + built(sha).replace('N1', 'N2'), /note a-one:N2 is harm: high, which is built in this run/, LATER);
});

/** `ledger` with an item `id` appended to its intent alpha, which stands first. */
const appended = (ledger, id) => {
  const [alpha, ...others] = ledger.split(/^(?= {2}- id: )/m).slice(1);
  return `${ledger.slice(0, ledger.indexOf(alpha))}${alpha}      - id: ${id}\n        title: "More"\n        status: pending\n        depends_on: []\n${others.join('')}`;
};
const BETA = `${STATE}${STATE.slice(STATE.indexOf('  - id: alpha')).replace('alpha', 'beta').replace(/a-one/g, 'b-one').replace(/a-two/g, 'a-three')}`;

test('a secret at a new place ends with an item of its own, by an id the ledger took in since', () => {
  const tree = noted(SECRET);
  const why = /note a-one:N1 is a secret at a new place, which is an item of its own: append that item, then answer struck with its id in reason, and never with one the ledger held before the note/;
  refused(tree, answer('a-one:N1', 'struck', 'the item a-two masks it'), why);
  commit(tree, { [LEDGER]: appended(read(tree, LEDGER), 'a-three') }, 'the item for it');
  refused(tree, answer('a-one:N1', 'struck', 'no fault, a-two is docs'), why);
  refused(tree, answer('a-one:N1', 'follow-up', 'the item a-three does it'), why, LATER);
  refused(tree, answer('a-one:N1', 'struck', 'it is no code of a card'), why);
  refused(tree, answer('a-one:N1', 'struck', 'the item a-one masks it'), why);
  for (const other of ['a-three-more', 'not-a-three']) refused(tree, answer('a-one:N1', 'struck', `the item ${other} masks it`), why);
  assert.equal(answering(tree, answer('a-one:N1', 'struck', 'the appended item a-three masks it')).length, 1);
  // A later round writes the file of notes again, and the note is as old as it was.
  write(tree, CONTRACT, clean(`# round two\nnotes:\n${note()}`));
  take(tree);
  commit(tree, {}, 'review a-one clean');
  assert.equal(answering(tree, answer('a-one:N1', 'struck', 'the appended item a-three masks it') + answer('a-one:N2', 'struck')).length, 2);
});

test('one secret noted twice in other words ends with the one item appended for it, and both notes are shown to who judges that', () => {
  const { root: tree } = repo();
  const put = (id, ...notes) => {
    const at = git(tree, ['rev-parse', 'HEAD']);
    const rel = `${DIR}/reviews/${id}.yaml`;
    write(tree, rel, `item: ${id}\nverdict: clean\nfiles: [src/a.ts]\nnotes:\n${notes.join('')}`);
    takeNotes(tree, 'alpha', id, [rel], at);
    const { out } = keepNotes(tree, 'alpha', id);
    commit(tree, {}, `review ${id} clean`);
    return out;
  };
  const append = (id) => commit(tree, { [LEDGER]: appended(read(tree, LEDGER), id) }, `the item ${id}`);
  const again = note({ evidence: 'the log of the shop prints the code of a card', harm: 'high', where: 'new-place' });
  put('a-two', HIGH);
  append('a-three');
  const own = /^DIRECT a-\w+:N\d: [^,]*, an item of its own at high, appended and built in this run before the intent review, whose answer names it/;
  const [first] = put('a-one', SECRET);
  assert.match(first, new RegExp(`${own.source}$`));
  assert.match(noteLines(tree, 'alpha', LATER).at(-1), /with the id of the item appended for it in reason$/, 'one note, one item');
  const why = /note a-two:N2 is a secret at a new place, .*the ledger held before the note; where another note at a new place saw the same secret, the item appended for that one counts/;
  append('a-four');
  const [second] = put('a-two', again);
  assert.match(second, new RegExp(`${own.source}\\. Where it is the secret of a-one:N1, that note's item is its item too, and no second one is appended$`));
  const struck = (id, by) => answer(id, 'struck', `the appended item ${by} masks it`);
  const high = answer('a-two:N1', 'struck');
  refused(tree, high + struck('a-one:N1', 'a-four') + struck('a-two:N2', 'a-three'), why);
  assert.equal(answering(tree, high + struck('a-one:N1', 'a-four') + struck('a-two:N2', 'a-four')).length, 3);
  const both = noteLines(tree, 'alpha', LATER);
  assert.match(both.at(-1), /appended for it in reason, or of the one appended for another such note here, where you judge the two to be one secret$/);
  answerNotes(tree, 'alpha', { notes: answering(tree, high + struck('a-one:N1', 'a-four') + struck('a-two:N2', 'a-four')).slice(0, 2) });
  commit(tree, {}, 'the intent review answers two of them');
  assert.deepEqual(noteLines(tree, 'alpha', LATER).slice(0, -1), [
    '  note a-two:N2 high src/a.ts:1: the log of the shop prints the code of a card (a secret, where: new-place)',
    '  note a-one:N1 high src/a.ts:1: a gift card code stands in the log (a secret, where: new-place), answered struck: the appended item a-four masks it']);
  const shallow = path.join(path.dirname(tree), 'cut');
  git(path.dirname(tree), ['clone', '-q', '--depth', '3', `file://${tree}`, shallow]);
  refused(shallow, struck('a-two:N2', 'a-four'), /note a-two:N2 is a secret at a new place, and this clone does not hold the ledger it was found under: run git fetch --unshallow/);
});

test('the ledger before a secret is the one its reviewer read, and another intent\'s item of the same id is none of this one', () => {
  const { root: tree } = repo({ state: BETA });
  const at = git(tree, ['rev-parse', 'HEAD']);
  write(tree, CONTRACT, clean(`notes:\n${SECRET}`));
  take(tree, [CONTRACT], at);
  const struck = answer('a-one:N1', 'struck', 'the appended item a-three masks it');
  refused(tree, struck, /is a secret at a new place, which is an item of its own/);
  // Appended between the read and the record, in the commit that records the note.
  commit(tree, { [LEDGER]: appended(read(tree, LEDGER), 'a-three') }, 'review a-one clean');
  assert.equal(answering(tree, struck).length, 1);
  const shallow = path.join(path.dirname(tree), 'shallow');
  git(path.dirname(tree), ['clone', '-q', '--depth', '1', `file://${tree}`, shallow]);
  refused(shallow, struck, /note a-one:N1 is a secret at a new place, and this clone does not hold the ledger it was found under: run git fetch --unshallow, then/);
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
