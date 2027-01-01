'use strict';

/**
 * The round the breaker stands in (run-review-breaker.cjs), through `run.cjs review`: sent once, beside both lenses of an
 * item's first review in an intent under the new rules; recorded with them; its findings open until a correction was tried,
 * and then the contract reader's. What its file may say stands in run-review-breaker.test.cjs.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { ATTACK, BREAKER, breaking, broken } = require('./run-review-breaker-fixture.cjs');
const { LEDGER, OLD, QUALITY, REVIEW, SPEC: ITEM, commit, finding, linesOf, rules, say, shop } = require('./run-correction-fixture.cjs');
const { asYaml } = require('./run-review-decided-fixture.cjs');
const { QUALITY_CONFIG, block } = require('./run-review-quality-fixture.cjs');
const { TOLD, explain, found } = require('./run-review-explain-fixture.cjs');
const { git, write } = require('./review-fixture.cjs');
const { writeFile } = require('./test-write.cjs');
const lib = require('./run-lib.cjs');

const READER = 'specsmd-inferno-breaker';
const TARGETS = ['criterion 1', 'criterion 2', 'edge 1', 'input carrier list'];
const SPEC = { input: 'program', form: {} };
const PLAN = { ...SPEC, more: ' As decided.' };
const TESTS = 'src/a2.test.ts';
const contract = (more = '') => `item: a-one\nverdict: clean\nfiles: [src/a.ts]\n${more}`;
const fix = (findings) => `item: a-one\nverdict: fix\nfiles: [src/a.ts]\nfindings:\n${asYaml(findings)}`;
const quality = (more = '') => contract(`standards: [.specs-inferno/standards/code.md]\n${more}`);
const broke = (...findings) => breaking({ targets: TARGETS, findings });
const HELD = breaking({ targets: TARGETS });
const MINOR = broken({ severity: 'minor' });

const text = (h, rel) => fs.readFileSync(path.join(h.tree, rel), 'utf8');
const exists = (h, rel) => fs.existsSync(path.join(h.tree, rel));
const readers = (result) => result.out.split('\n').filter((line) => line.startsWith('dispatch ')).map((line) => line.split(' ')[1].replace('specsmd-inferno-', ''));
const head = (h) => git(h.tree, ['log', '-1', '--format=%s']);
const ids = (round, names = ['reviewer', 'quality-reviewer', 'breaker']) => names.flatMap((name) => [`--${name}`, `${name}-${round}`]);

/** The Acme Shop item of run-review-decided-fixture.cjs, built, its code judging the list of a carrier. */
const built = (options = {}) => shop({ editable: ['src/a.ts', TESTS], spec: SPEC, ...options });

/** What the readers of one round wrote, `null` for a file nobody did; the comment makes each round's file its own. */
function wrote(h, { round = 1, one = contract(), two = quality(), three = null }) {
  for (const [rel, body] of [[REVIEW, one], [QUALITY, two], [BREAKER, three]]) if (body !== null) write(h.tree, rel, `${body}# round ${round}\n`);
}

/** The first review printed, written by all three and recorded. */
function first(h, three, lenses = {}) {
  const sent = h.review();
  assert.equal(sent.code, 3, sent.all);
  wrote(h, { three, ...lenses });
  return h.review(...ids(1));
}
/** A later round of the two lenses alone. */
function later(h, round, lenses = {}) {
  const sent = h.review();
  assert.equal(sent.code, 3, sent.all);
  wrote(h, { round, ...lenses });
  return { sent, recorded: h.review(...ids(round, ['reviewer', 'quality-reviewer'])) };
}

// --- who is sent ------------------------------------------------------------------------------

test('a first review sends the breaker beside both lenses, with its targets and its budget, and a delta sends two', () => {
  const h = built();
  const sent = h.review();
  assert.equal(sent.code, 3, sent.all);
  assert.deepEqual(readers(sent), ['reviewer', 'reviewer-quality', 'breaker'], sent.all);
  const own = block(sent.out, READER).map((line) => line.trim());
  assert.equal(own[0], `dispatch ${READER} item a-one`);
  assert.deepEqual(own.filter((line) => line.startsWith('target ')).map((line) => /^target (.*?) says "/.exec(line)[1]), TARGETS);
  assert.ok(own.some((line) => line.startsWith('attacks 3 on each target: ')), own.join('\n'));
  assert.ok(own.includes(`write ${path.join(h.tree, BREAKER)}`), own.join('\n'));
  assert.ok(own.some((line) => line.startsWith(`copy ${h.tree}-review-a-one-breaker: `)), own.join('\n'));
  assert.ok(own.some((line) => line.startsWith('ground of every finding: write ground: check, form, maker, program, outsider or secret ')));
  assert.ok(own.some((line) => line.includes('shown names the user\'s steps')));
  assert.equal(own.filter((line) => /^(?:proof|real-app|criteria|criterion|lint|standards|previous|read) /.test(line)).length, 0, own.join('\n'));
  assert.match(sent.out, /^send all three dispatches in one message: /m);
  assert.match(sent.out, /--reviewer <agent-id> --quality-reviewer <quality-agent-id> --breaker <breaker-agent-id> --detach .* records all three files /);
  const told = JSON.parse(h.review('--json').out).breaker;
  assert.deepEqual([told.targets, told.attacks, told.write], [TARGETS, 3, BREAKER]);

  wrote(h, { three: broke(broken()) });
  assert.equal(h.review(...ids(1)).code, 2);
  h.correct({ 'src/a.ts': 'export const a = 3;\n', [TESTS]: ATTACK });
  const delta = h.review();
  assert.deepEqual(readers(delta), ['reviewer', 'reviewer-quality'], delta.all);
  assert.match(delta.out, /^send both dispatches in one message: /m);
  assert.doesNotMatch(delta.out, /--breaker/);
});

test('an old intent gets its two dispatches and the calls it always got, and a breaker\'s file in its ledger counts for nothing', () => {
  const h = built({ state: OLD });
  const sent = h.review();
  assert.deepEqual(readers(sent), ['reviewer', 'reviewer-quality'], sent.all);
  assert.match(sent.out, /^send both dispatches in one message: the two lenses read the change side by side, and each writes its own file$/m);
  assert.match(sent.out, /review --item a-one --reviewer <agent-id> --quality-reviewer <quality-agent-id> --detach .* records both files as its own process/);
  assert.doesNotMatch(sent.out, /breaker/i);
  assert.equal(JSON.parse(h.review('--json').out).breaker, undefined);
  wrote(h, { three: broke(broken()) });
  const recorded = h.review(...ids(1, ['reviewer', 'quality-reviewer']));
  assert.equal(recorded.code, 0, recorded.all);
  assert.match(recorded.out, /^review a-one clean, recorded at /m);
});

test('an item without production code and a host without the role get no breaker', () => {
  const documents = shop({ spec: SPEC, editable: ['docs/b.md'] });
  git(documents.tree, ['reset', '-q', '--hard', 'HEAD~1']);
  write(documents.tree, 'docs/b.md', 'a page on parcels\n');
  commit(documents.tree, 'a-one built\n\nItem: a-one');
  const alone = documents.review();
  assert.deepEqual(readers(alone), ['reviewer'], alone.all);

  const codex = '.specs-inferno/config.codex.yaml';
  const h = built({ files: { [codex]: QUALITY_CONFIG } });
  const sent = h.review('--config', codex);
  assert.deepEqual(readers(sent), ['specsmd_inferno_reviewer', 'specsmd_inferno_reviewer_quality'], sent.all);
  assert.doesNotMatch(sent.out, /--breaker/);
});

test('an item whose spec names nothing to attack gets no breaker', () => {
  const h = built({ spec: { criteria: [], edges: [] } });
  const sent = h.review();
  assert.deepEqual(readers(sent), ['reviewer', 'reviewer-quality'], sent.all);
});

// --- the record of its round ----------------------------------------------------------------------

test('nothing is recorded before the breaker wrote its file, nor without its id', () => {
  const h = built();
  h.review();
  wrote(h, {});
  const waiting = h.review(...ids(1));
  assert.equal(waiting.code, 3, waiting.all);
  assert.match(waiting.out, new RegExp(`${BREAKER} is not written, and nothing is recorded before every lens dispatched has written its file`));
  assert.deepEqual(readers(waiting), ['breaker']);
  wrote(h, { three: HELD });
  const unsigned = h.review(...ids(1, ['reviewer', 'quality-reviewer']));
  assert.match(unsigned.err, /NO_REVIEWER\] refusing to record the review without the agent id of the breaker .* --breaker <breaker-agent-id> /);
  const recorded = h.review(...ids(1));
  assert.equal(recorded.code, 0, recorded.all);
  assert.match(recorded.out, /^review a-one clean, recorded at /m);
  assert.match(text(h, BREAKER), /\ncommit: [0-9a-f]{40}\nreviewer: breaker-1\n$/);
  assert.equal(fs.existsSync(`${h.tree}-review-a-one-breaker`), false, 'its copy goes at the record');
  assert.equal(git(h.tree, ['status', '--porcelain']), '');
});

test('a fault in its file sends the record back to it, and nothing of the round reaches the ledger before', () => {
  const h = built();
  const unnamed = first(h, broke(broken({ target: 'input parcel weight' })));
  assert.match(unnamed.err, /BAD_REVIEW\] .*breaker\/a-one\.yaml: findings entry 1 names input parcel weight as its target/);
  wrote(h, { three: broke(broken({ test: null })) });
  assert.match(h.review(...ids(1)).err, /BAD_REVIEW\] .*findings entry 1 has no test\b/);
  assert.doesNotMatch(text(h, LEDGER), /review: /);
  wrote(h, { three: HELD });
  const mended = h.review(...ids(1));
  assert.equal(mended.code, 0, mended.all);
});

test('what the breaker alone broke is a fix with one miss, each test named, and every one of them printed', () => {
  const h = built();
  const many = Array.from({ length: 20 }, (_, index) => broken({ id: `B${index + 1}`, target: TARGETS[index % 4], line: 1 }));
  const recorded = first(h, broke(...many));
  assert.equal(recorded.code, 2, recorded.all);
  assert.match(recorded.out, /^review a-one fix, recorded at \S+ \(\w+, 1 miss\)$/m);
  assert.equal(linesOf(recorded, 'FINDING').length, 20, recorded.out);
  assert.equal(linesOf(recorded, 'FINDING')[3], 'FINDING B4 input carrier list src/a.ts:1: the name Van-Dam comes out as Van. fix: keep the whole name of the row');
  assert.deepEqual(linesOf(recorded, 'TEST').slice(0, 2), [`TEST B1 criterion 1: ${BREAKER}`, `TEST B2 criterion 2: ${BREAKER}`]);
  assert.equal(linesOf(recorded, 'TEST').length, 20);
  assert.match(recorded.out, /^take each TEST above into the item as it stands: /m);
  assert.deepEqual(linesOf(h.review(), 'TEST').length, 20, 'and as often as it is asked again');
});

test('its finding stands beside one of a lens on the same line, since it holds a test of its own', () => {
  const h = built();
  const recorded = first(h, broke(broken()), { one: fix([finding({ ground: 'form' })]) });
  assert.deepEqual(linesOf(recorded, 'FINDING').map((line) => line.split(' ').slice(1, 3).join(' ')), ['AC1 the', 'B1 criterion'], recorded.out);
});

test('a note of the breaker and its words for the owner leave its file for theirs, and its tests stay word for word', () => {
  const config = QUALITY_CONFIG.replace('review:\n', 'review:\n  explain:\n    language: English\n');
  const h = built({ config });
  const note = 'notes:\n  - file: src/a.ts\n    line: 1\n    evidence: a name nobody sends is cut\n    harm: low\n';
  const recorded = first(h, `${broke(broken())}${explain()}${note}`);
  assert.equal(recorded.code, 2, recorded.all);
  const held = text(h, BREAKER);
  assert.doesNotMatch(held, /^ *(?:explain|notes):/m);
  assert.equal(lib.parseYaml(held).findings[0].test, ATTACK.trimEnd());
  const [noted] = lib.parseYaml(text(h, '.specs-inferno/intents/alpha/notes/a-one.yaml')).notes;
  assert.deepEqual([noted.id, noted.lens, noted.evidence], ['a-one:N1', 'breaker', 'a name nobody sends is cut']);
  const [told] = found(h.tree).found;
  assert.deepEqual([told.lens, told.id, told.target, told.evidence, told.title], ['breaker', 'B1', 'criterion 1', 'the name Van-Dam comes out as Van', TOLD.title]);
  assert.equal(git(h.tree, ['status', '--porcelain']), '');
});

// --- the rounds after it ----------------------------------------------------------------------------

test('the contract reader of the delta is told of its tests and of each the item does not hold, and then they are closed', () => {
  const h = built();
  first(h, broke(broken(), broken({ id: 'B2', target: 'criterion 2', test: '"test(\'no name\', () => {});"' })));
  h.correct({ 'src/a.ts': 'export const a = 3;\n', [TESTS]: `// taken in\n${ATTACK.replace(/ {2}/g, '    ')}` });
  const { sent, recorded } = later(h, 2);
  const told = block(sent.out, 'specsmd-inferno-reviewer').map((line) => line.trim()).filter((line) => line.startsWith('breaker '));
  assert.equal(told.length, 2, sent.out);
  assert.ok(told[0].startsWith(`breaker ${BREAKER}: each of its tests stands in the item and passes, else that is a finding`));
  assert.match(told[1], /not found word for word in the item's files: B2;/);
  assert.doesNotMatch(block(sent.out, 'specsmd-inferno-reviewer-quality').join('\n'), /breaker/);
  assert.equal(recorded.code, 0, recorded.all);
  assert.match(recorded.out, /^review a-one clean, recorded at /m);
  assert.doesNotMatch(recorded.out, /^(?:FINDING|TEST) /m);
  const asked = h.review();
  assert.equal(asked.code, 0, asked.all);
  assert.match(asked.out, /^review a-one clean for the current files /m, 'and they stay closed');

  const held = built();
  first(held, broke(broken()));
  held.correct({ [TESTS]: ATTACK });
  assert.equal(linesOf(held.review(), 'breaker').length, 1, 'nothing is missing');
});

test('a delta behind a breaker that broke nothing says nothing of it', () => {
  const h = built();
  first(h, HELD, { one: fix([finding({ ground: 'form' })]) });
  h.correct({ 'src/a.ts': 'export const a = 3;\n' });
  assert.equal(linesOf(h.review(), 'breaker').length, 0);
});

test('a reading of the plan alone sends no breaker, and what it broke stays open through it', () => {
  const h = built();
  first(h, broke(broken()), { one: fix([finding({ ground: 'form' })]) });
  const signed = text(h, BREAKER);
  for (const round of [2, 3]) {
    say(h.tree, { ...PLAN, more: ` As decided ${round}.` });
    commit(h.tree, 'the plan alone');
    write(h.tree, REVIEW, `${fix([finding({ ground: 'form' })])}# round ${round}\n`);
    write(h.tree, QUALITY, `${quality()}# round ${round}\n`);
    const recorded = h.review(...ids(round, ['reviewer', 'quality-reviewer']));
    assert.equal(recorded.code, 2, recorded.all);
    assert.match(recorded.out, /\(\w+, 1 miss\), plan reading, no miss$/m);
    assert.deepEqual(linesOf(recorded, 'TEST'), [`TEST B1 criterion 1: ${BREAKER}`], recorded.out);
    assert.equal(git(h.tree, ['status', '--porcelain']), '');
  }
  const at = (rel) => /^commit: (\S+)$/m.exec(text(h, rel))[1];
  assert.equal(at(BREAKER), at(REVIEW), 'its file goes with the round');
  assert.equal(text(h, BREAKER).replace(/^(?:tree|commit): .*\n/gm, ''), signed.replace(/^(?:tree|commit): .*\n/gm, ''), 'and nothing else of it changed');
  h.correct({ 'src/a.ts': 'export const a = 3;\n' });
  assert.equal(linesOf(h.review(), 'breaker').length, 2, 'a correction was tried, so its tests are told');
});

test('a reading both lenses call clean is a fix while what the breaker broke is open', () => {
  const h = built();
  first(h, broke(broken()));
  say(h.tree, PLAN);
  commit(h.tree, 'the plan alone');
  wrote(h, { round: 2 });
  const recorded = h.review(...ids(2, ['reviewer', 'quality-reviewer']));
  assert.equal(recorded.code, 2, recorded.all);
  assert.match(recorded.out, /^review a-one fix, recorded at /m);
  assert.match(text(h, LEDGER), /review: fix\n/);
});

test('what it broke stays open through a correction that came in after the contract reader was sent without it', () => {
  const h = built({ spec: {} });
  const line = text(h, ITEM).split('\n').indexOf('The page of a parcel.') + 1;
  const open = finding({ ground: 'plan', file: ITEM, line });
  first(h, breaking({ findings: [broken({ ground: 'check' })] }), { one: fix([open]) });
  say(h.tree, { more: ' As decided.' });
  commit(h.tree, 'the plan alone');
  const sent = h.review();
  assert.equal(sent.code, 3, sent.all);
  assert.equal(linesOf(sent, 'breaker').length, 0, sent.out);
  // A builder is sent past that reading before anybody wrote a word.
  h.correct({ 'src/a.ts': 'export const a = 3;\n' }, { send: ['--why', 'the user asked for it'] });
  wrote(h, { round: 2 });
  const recorded = h.review(...ids(2, ['reviewer', 'quality-reviewer']));
  assert.match(recorded.out, /^review a-one fix, recorded at /m, recorded.all);
  assert.deepEqual(linesOf(recorded, 'TEST'), [`TEST B1 criterion 1: ${BREAKER}`], recorded.out);
  // That record lies behind the correction, and the next reader is told of it all the same.
  const next = later(h, 3);
  assert.equal(linesOf(next.sent, 'breaker').length, 2, next.sent.out);
  assert.match(next.recorded.out, /^review a-one clean, recorded at /m, next.recorded.all);
  assert.equal(h.review().code, 0);
});

test('a commit of the item from before its record corrects nothing of what the breaker broke', () => {
  const h = built();
  h.review();
  write(h.tree, 'src/a.ts', 'export const a = 3;\n');
  commit(h.tree, 'one line more\n\nItem: a-one');
  wrote(h, { three: broke(broken()) });
  assert.match(h.review(...ids(1)).out, /^review a-one fix, recorded at /m);
  const { sent, recorded } = later(h, 2);
  assert.equal(linesOf(sent, 'breaker').length, 0, sent.out);
  assert.deepEqual(linesOf(recorded, 'TEST'), [`TEST B1 criterion 1: ${BREAKER}`], recorded.all);
});

test('a test the correction left out is a major on the file of its finding, also where nothing of that file changed', () => {
  const h = built();
  const plan = finding({ ground: 'check', file: ITEM, line: text(h, ITEM).split('\n').indexOf('The page of a parcel.') + 1 });
  first(h, broke(broken()), { one: fix([plan]) });
  const missing = (also = {}) => fix([finding({ ground: 'check', evidence: 'the test of B1 stands nowhere in the item', fix: 'take it in', ...also })]);
  say(h.tree, PLAN);
  commit(h.tree, 'the plan alone');
  const early = later(h, 2, { one: missing() });
  assert.match(early.recorded.err, /BAD_REVIEW\] .*findings entry 1 names src\/a\.ts, which the range \S+ did not change/, 'nobody was told of B1 yet');
  wrote(h, { round: 2 });
  assert.equal(h.review(...ids(2, ['reviewer', 'quality-reviewer'])).code, 2);

  h.correct({ [TESTS]: '// nothing of B1\n' });
  const sent = h.review();
  assert.match(linesOf(sent, 'breaker')[0], /, else that is a finding: a major of ground: check, on the file this one names for that test, its id and this file under evidence, and never a minor or a note\. /);
  for (const [also, pattern] of [[{ severity: 'minor' }, /findings entry 1 is new and minor/], [{ file: 'src/b.ts' }, /findings entry 1 names src\/b\.ts, which the range \S+ did not change: .* in src\/a2\.test\.ts, src\/a\.ts\./]]) {
    wrote(h, { round: 3, one: missing(also) });
    assert.match(h.review(...ids(3, ['reviewer', 'quality-reviewer'])).err, pattern);
  }
  const { criterion, ...own } = finding({ id: 'Q1', check: 'fit', ground: 'check' });
  wrote(h, { round: 3, two: `${fix([own])}standards: [.specs-inferno/standards/code.md]\n` });
  assert.match(h.review(...ids(3, ['reviewer', 'quality-reviewer'])).err, /quality\/a-one\.yaml: findings entry 1 names src\/a\.ts, which the range/, 'the quality reader was told of none');
  wrote(h, { round: 3, one: missing() });
  const recorded = h.review(...ids(3, ['reviewer', 'quality-reviewer']));
  assert.equal(recorded.code, 2, recorded.all);
  assert.deepEqual(linesOf(recorded, 'FINDING'), ['FINDING AC1 the page shows the name src/a.ts:1: the test of B1 stands nowhere in the item. fix: take it in']);
});

test('the builder gets the rule files of what the breaker broke in its round, and of a later round none for it', () => {
  const h = built();
  first(h, broke(broken({ file: 'docs/b.md' })));
  assert.deepEqual(rules(h.correct({ 'src/a.ts': 'export const a = 3;\n', [TESTS]: ATTACK })), ['code.md', 'docs.md']);
  assert.equal(later(h, 2, { one: fix([finding({ ground: 'form' })]) }).recorded.code, 2);
  assert.ok(exists(h, BREAKER));
  assert.deepEqual(rules(h.passed(h.send())), ['code.md']);
});

test('a file the breaker writes again after its record is refused, so that no finding goes out of sight with it', () => {
  const h = built();
  first(h, broke(broken()));
  write(h.tree, BREAKER, HELD);
  const refused = h.review();
  assert.equal(refused.code, 2, refused.all);
  assert.match(refused.err, /BAD_REVIEW\] .*breaker\/a-one\.yaml: written again after its record, and no later round takes it in\. Put back what was recorded: git -C \S+ checkout HEAD -- /);
  git(h.tree, ['checkout', 'HEAD', '--', BREAKER]);
  assert.deepEqual(linesOf(h.review(), 'TEST'), [`TEST B1 criterion 1: ${BREAKER}`]);
});

test('a minor of the breaker settles once its test stands in the item, and not before', () => {
  const h = built();
  const recorded = first(h, broke(MINOR));
  assert.match(text(h, LEDGER), /review_weight: minor\n/, recorded.all);
  h.correct({ 'src/a.ts': 'export const a = 3;\n' });
  const left = h.review();
  assert.match(left.out, /^review owed for a-one: the correction leaves out the breaker's test of B1, or wrote it anew$/m, left.all);
  assert.deepEqual(readers(left), ['reviewer', 'reviewer-quality']);

  const taken = built({ files: { [TESTS]: '// proof\n' } });
  first(taken, broke(broken({ severity: 'minor', file: TESTS })));
  taken.correct({ [TESTS]: ATTACK });
  const settles = taken.review();
  assert.match(settles.out, /^settle owed for a-one: every finding was minor /m, settles.all);
});

// --- what stops it ------------------------------------------------------------------------------------

test('a file the breaker wrote is not recorded without its contract beside it, and a first review printed again sends it again', () => {
  const h = built();
  h.review();
  const again = h.review();
  assert.deepEqual(readers(again), ['reviewer', 'reviewer-quality', 'breaker']);
  assert.ok(block(again.out, READER).some((line) => /^ {2}read \S+: write read: /.test(line)), again.out);
  write(h.tree, BREAKER, HELD);
  const waiting = h.review(...ids(1));
  assert.equal(waiting.code, 3, waiting.all);
  assert.deepEqual(readers(waiting), ['reviewer', 'reviewer-quality'], waiting.all);
  assert.ok(exists(h, BREAKER));
});

test('a record in a job of its own signs the breaker\'s file too', () => {
  const h = built();
  h.review();
  wrote(h, { three: broke(broken()) });
  const started = h.review(...ids(1), '--detach', '--json');
  assert.equal(started.code, 0, started.all);
  const ended = h.review('--wait');
  assert.equal(ended.code, 2, ended.all);
  assert.match(ended.out, /^TEST B1 criterion 1: /m);
  assert.match(head(h), /review a-one fix$/);
  assert.match(text(h, BREAKER), /\nreviewer: breaker-1\n$/);
  writeFile(JSON.parse(started.out).result, '');
  const died = h.review('--wait');
  assert.match(died.out, /^start it again with: .* --reviewer <agent-id> --quality-reviewer <quality-agent-id> --breaker <breaker-agent-id> --detach /m, died.all);
});
