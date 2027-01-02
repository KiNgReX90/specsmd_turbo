'use strict';

// `run.cjs review --items a,b,c` takes items of a new intent that owe their first review too, while one reader can carry them: one reader per lens reads them all at one
// commit, in one copy per lens whose note names them. Each item keeps its own lines, file and record, its breaker reads in a
// copy of its own, and the one id signs the first reviews of that print and no other.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { git, run, write } = require('./review-fixture.cjs');
const { jointCopy, recordedCopies, removeCopies } = require('./run-review-copy.cjs');
const { OWNS, deltas, detached, dispatches, itemLines, lensFile, noteFile, noteOf, recordedOnly } = require('./run-review-items-fixture.cjs');
const { FREE } = require('./test-disk.cjs');
const { writeFile } = require('./test-write.cjs');

const shown = (result) => result.out + result.err;
const THREE = ['a-one', 'a-three', 'a-two'];
const LENSES = ['contract', 'quality'];
const copyOf = (lines) => lines.filter((line) => line.startsWith('  copy ')).map((line) => /^ {2}copy (\S+): /.exec(line)[1]);
const readOf = (lines) => /^ {2}read (\S+): /.exec(lines.find((line) => line.startsWith('  read ')))[1];
const ruled = (text) => text.replace('    base_branch: main\n', '    flow: 0.1.86\n    base_branch: main\n');
const CONFIG_FILE = '.specs-inferno/config.yaml';
const specOf = (id) => `.specs-inferno/intents/alpha/work-items/${id}.md`;

test('one reader over three items that owe their first review reads in one copy per lens, whose note names the three, and signs them all', () => {
  const h = deltas({ reviewed: [], state: ruled });
  const printed = h.call('--items', THREE.join(','));
  assert.equal(printed.code, 3, shown(printed));
  const sent = dispatches(printed.out);
  assert.deepEqual(sent.map(([line]) => line), ['dispatch specsmd-inferno-reviewer model model-review items a-one,a-three,a-two',
    'dispatch specsmd-inferno-reviewer-quality items a-one,a-three,a-two']);
  const copies = sent.map(copyOf);
  assert.deepEqual(copies.map((one) => one.length), [1, 1]);
  assert.deepEqual(detached(h.tree), copies.flat().sort(), 'two copies for two lenses, and not six');
  for (const [at, [copy]] of copies.entries()) {
    assert.deepEqual([noteOf(copy).lens, noteOf(copy).for], [LENSES[at], THREE]);
    assert.match(sent[at][1], /^ {2}items 3, a first review each: the lines under an item line below are that item's alone/);
    assert.ok(!sent[at].some((line) => line.startsWith('  previous ')), 'none of them has an earlier one');
  }
  for (const id of THREE) assert.match(printed.out, new RegExp(`^review owed for ${id}: no review yet$`, 'm'));

  // Each item's lines are the ones its own call prints, but for the handle, the copy and the range it was sent before.
  const alone = dispatches(h.call('--item', 'a-two').out);
  sent.forEach((lines, at) => {
    const [own] = copyOf(alone[at]);
    const ground = alone[at].filter((line) => line.startsWith('  ground '));
    const expected = alone[at].slice(1).filter((line) => !/^ {2}(describe|copy|read|ground) /.test(line)).map((line) => line.replaceAll(own, copies[at][0]));
    assert.deepEqual(itemLines(lines, 'a-two'), expected);
    assert.ok(ground.length > 0);
    assert.deepEqual(lines.filter((line) => line.startsWith('  ground ')), ground, 'what a finding rests on is said once for the three');
  });
  assert.deepEqual(copies.map(([copy]) => noteOf(copy).for), [['a-one', 'a-three'], ['a-one', 'a-three']], 'another reader has it now');
  assert.equal(h.call('--items', THREE.join(',')).code, 3);

  for (const id of THREE) h.wrote(id);
  const left = [THREE.slice(1), THREE.slice(2), []];
  for (const [at, id] of THREE.entries()) {
    const recorded = h.record(id, 'joint');
    assert.equal(recorded.code, 0, shown(recorded));
    if (left[at].length > 0) assert.deepEqual(copies.map(([copy]) => noteOf(copy).for), [left[at], left[at]], `after ${id}`);
  }
  assert.deepEqual(detached(h.tree), []);
});

test('two readers of items at one commit keep a copy each', () => {
  const h = deltas({ reviewed: [], state: ruled });
  const copies = [['--items', 'a-one,a-two'], ['--items', 'a-three,a-five'], ['--item', 'a-four']].map((ask) => copyOf(dispatches(h.call(...ask).out)[0])[0]);
  assert.equal(new Set(copies).size, 3);
  assert.deepEqual(copies.slice(0, 2).map((copy) => noteOf(copy).for), [['a-one', 'a-two'], ['a-five', 'a-three']]);
  for (const copy of copies) assert.ok(fs.existsSync(path.join(copy, 'src/a.ts')), copy);
});

test('a first review beside deltas goes out to the same reader, whichever of them is recorded first', () => {
  const order = ['a-five', 'a-one', 'a-two'];
  for (const ids of [order, [...order].reverse()]) {
    const h = deltas({ reviewed: ['a-one', 'a-two'], state: ruled });
    const printed = h.call('--items', order.join(','));
    assert.equal(printed.code, 3, shown(printed));
    const sent = dispatches(printed.out);
    assert.match(sent[0][1], /^ {2}items 3, a first review of a-five and a delta review of the others: /);
    assert.ok(!itemLines(sent[0], 'a-five').some((line) => /^ {2}(previous|read) /.test(line)));
    for (const id of ['a-one', 'a-two']) assert.ok(itemLines(sent[1], id).includes(`  previous ${lensFile(id, 'quality')}`));
    for (const id of order) h.wrote(id, id === 'a-five' ? '' : `read: ${readOf(itemLines(sent[0], id))}\n`);
    for (const id of ids) {
      const recorded = h.record(id, 'joint');
      assert.equal(recorded.code, 0, shown(recorded));
    }
    assert.deepEqual(detached(h.tree), []);
  }
});

test('the id of such a reader signs the first reviews of that print alone: none it was not sent, and none it read after a record of its own', () => {
  const h = deltas({ reviewed: [], state: ruled });
  assert.equal(h.call('--items', 'a-one,a-two').code, 3);
  assert.equal(h.call('--item', 'a-three').code, 3);
  for (const id of THREE) h.wrote(id);
  assert.equal(h.record('a-one', 'joint').code, 0);
  const other = h.record('a-three', 'joint');
  assert.match(other.err, /WARM_REVIEWER/, shown(other));
  assert.match(other.err, /reviews\/a-three\.yaml under rev-joint, whose id record \S+ of \S+reviews\/a-one\.yaml carries/);

  // Its quality reader signed a-one too, and neither reads for the lens of the other.
  const crossed = h.call('--item', 'a-two', '--reviewer', 'revq-joint', '--quality-reviewer', 'rev-other');
  assert.match(crossed.err, /WARM_REVIEWER/, shown(crossed));

  // Printed anew at a commit that holds the record of a-one: who reads that range was resumed after it.
  fs.rmSync(path.join(h.tree, lensFile('a-two')));
  fs.rmSync(path.join(h.tree, lensFile('a-two', 'quality')));
  const anew = h.call('--item', 'a-two');
  assert.equal(anew.code, 3, shown(anew));
  h.wrote('a-two', `read: ${readOf(dispatches(anew.out)[0])}\n`);
  const resumed = h.record('a-two', 'joint');
  assert.match(resumed.err, /WARM_REVIEWER/, shown(resumed));
  const fresh = h.record('a-two', 'fresh');
  assert.equal(fresh.code, 0, shown(fresh));
});

test('two first reviews sent out apart are not signed by one id, though an older print sent the two together', () => {
  const h = deltas({ reviewed: [], state: ruled });
  assert.equal(h.call('--items', 'a-one,a-two').code, 3);
  h.changed(['a-five'], 'moved');
  for (const id of ['a-one', 'a-two']) h.wrote(id, `read: ${readOf(dispatches(h.call('--item', id).out)[0])}\n`);
  const first = h.record('a-one', 'apart');
  assert.equal(first.code, 0, shown(first));
  const second = h.record('a-two', 'apart');
  assert.match(second.err, /WARM_REVIEWER/, shown(second));
  assert.match(second.err, /reviews\/a-two\.yaml under rev-apart, whose id record \S+ of \S+reviews\/a-one\.yaml carries/);

  // Sent together once more at a later commit, the line of that print names both.
  const joint = deltas({ reviewed: [], state: ruled });
  assert.equal(joint.call('--item', 'a-one').code, 3);
  joint.changed(['a-five'], 'moved');
  const [lines] = dispatches(joint.call('--items', 'a-one,a-two').out);
  joint.wrote('a-one', `read: ${readOf(itemLines(lines, 'a-one'))}\n`);
  joint.wrote('a-two');
  for (const id of ['a-one', 'a-two']) {
    const recorded = joint.record(id, 'joint');
    assert.equal(recorded.code, 0, shown(recorded));
  }

  // A reader that left the line of a delta out answers the first print, as its record takes it.
  const mixed = deltas({ reviewed: ['a-two'], state: ruled });
  assert.equal(mixed.call('--items', 'a-one,a-two').code, 3);
  for (const id of ['a-one', 'a-two']) {
    mixed.wrote(id);
    const recorded = mixed.record(id, 'joint');
    assert.equal(recorded.code, 0, shown(recorded));
  }
});

test('each item of a new intent keeps a breaker of its own, in a copy of its own, and its record waits for it', () => {
  const h = deltas({ reviewed: [], state: ruled });
  const criteria = '\n## Acceptance Criteria\n\n- [ ] The page shows the name of the gift card (gate: npm test)\n';
  h.commit(Object.fromEntries(['a-one', 'a-two'].map((id) => [specOf(id), `${fs.readFileSync(path.join(h.tree, specOf(id)), 'utf8')}${criteria}`])), 'the criteria');
  process.env[FREE] = '10000004096';
  const full = h.call('--items', 'a-one,a-two,a-four');
  delete process.env[FREE];
  assert.match(full.out, /^no room for the 4 copies this review reads in: /m, shown(full));
  assert.deepEqual(detached(h.tree), []);
  const printed = h.call('--items', 'a-one,a-two,a-four');
  assert.equal(printed.code, 3, shown(printed));
  const sent = dispatches(printed.out);
  assert.deepEqual(sent.map(([line]) => line.replace(/^dispatch specsmd-inferno-(\S+)( model \S+)?/, '$1')),
    ['reviewer items a-one,a-two,a-four', 'reviewer-quality items a-one,a-two', 'breaker item a-one', 'breaker item a-two']);
  const copies = sent.flatMap(copyOf);
  assert.equal(new Set(copies).size, 4, 'who breaks things shares a copy with nobody');
  assert.deepEqual(detached(h.tree), [...copies].sort());
  assert.deepEqual(copies.slice(2).map((copy) => copy.replace(/.*-review-/, '')), ['a-one-breaker', 'a-two-breaker']);
  assert.match(printed.out, /^send all 4 dispatches in one message: /m);
  assert.match(printed.out, /^then record each item by its own call, .* all under the same two ids, those of these readers, and each breaker's file under its own id:$/m);
  assert.match(printed.out, /^then run\.cjs review --item a-one --reviewer <agent-id> --quality-reviewer <quality-agent-id> --breaker <breaker-agent-id> --detach .* records all three files of a-one, /m);
  assert.match(printed.out, /^then run\.cjs review --item a-four --reviewer <agent-id> --detach .* records the file of a-four, /m);
  const { dispatches: told } = JSON.parse(h.call('--items', 'a-one,a-two,a-four', '--json').out);
  assert.deepEqual(told.map(({ lens, items }) => [lens, items.map(({ item }) => item)]),
    [['contract', ['a-one', 'a-two', 'a-four']], ['quality', ['a-one', 'a-two']], ['breaker', ['a-one']], ['breaker', ['a-two']]]);
  h.wrote('a-one');
  const early = h.record('a-one', 'joint');
  assert.equal(early.code, 3, shown(early));
  assert.match(early.out, /refusing to record the review of a-one: \S+reviews\/breaker\/a-one\.yaml is not written/);
});

test('a first review that is cut for more readers, or whose sweep still hits, keeps its own call, and nothing is printed, made or noted', () => {
  const h = deltas({ reviewed: [], state: ruled, config: 'scan:\n  model: model-scan\n' });
  const config = '.specs-inferno/config.yaml';
  const lines = (name) => Array.from({ length: 250 }, (_, at) => `export const ${name}${at} = ${at};\n`).join('');
  const spec = (id) => fs.readFileSync(path.join(h.tree, specOf(id)), 'utf8');
  h.commit({
    [config]: fs.readFileSync(path.join(h.tree, config), 'utf8').replace('review:\n', 'review:\n  reader_lines: 300\n'),
    [specOf('a-two')]: spec('a-two').replace(`    - ${OWNS['a-two']}\n`, `    - ${OWNS['a-two']}\n    - src/z.ts\n`),
    [specOf('a-three')]: spec('a-three').replace('status: pending\n', 'status: pending\nsweep: voucher\n'),
    'src/b.ts': lines('b'), 'src/z.ts': lines('z'), 'docs/shop.md': 'a voucher\n',
  }, 'built further');
  const refused = h.call('--items', 'a-one,a-two,a-three,a-five');
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, /NO_DELTA.* and nothing is printed: a-two has a change for more than one reader per lens, which stays its own: run run\.cjs review --item a-two /);
  assert.match(refused.err, /; a-three holds 1 line its sweep hits and no hand-back names: run run\.cjs review --item a-three /);
  assert.match(refused.err, /; then run\.cjs review --items a-one,a-five --tree \S+ for a-one and a-five$/m);
  assert.deepEqual(detached(h.tree), []);
  process.env.XDG_CACHE_HOME = h.f.cache;
  assert.deepEqual(require('./run-review-quality.cjs').notedRanges(h.tree, 'alpha', 'a-one'), []);
});

test('an old intent keeps a reader per item for its first reviews, and still sends the deltas of several items to one', () => {
  const h = deltas({ reviewed: ['a-one', 'a-two'] });
  const first = (id) => `${id} owes its first review, which stays its own: run run\\.cjs review --item ${id} --tree \\S+`;
  const none = deltas({ reviewed: [] });
  const refused = none.call('--items', THREE.join(','));
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, new RegExp(`NO_DELTA.* and nothing is printed: ${THREE.map(first).join('; ')}$`, 'm'));
  const mixed = h.call('--items', 'a-one,a-five,a-two');
  assert.equal(mixed.code, 2, shown(mixed));
  assert.match(mixed.err, new RegExp(`NO_DELTA.* and nothing is printed: ${first('a-five')}; then run\\.cjs review --items a-one,a-two --tree \\S+ for a-one and a-two$`, 'm'));
  for (const { tree } of [none, h]) assert.deepEqual(detached(tree), []);
  const joint = h.call('--items', 'a-one,a-two');
  assert.equal(joint.code, 3, shown(joint));
  assert.equal(dispatches(joint.out).length, 2);
});

/** What a file of `count` lines holds. */
const long = (name, count) => Array.from({ length: count }, (_, at) => `export const ${name}${at} = ${at};\n`).join('');
/** The config of the host `h` with a reader of `lines`. */
const withReader = (h, lines) => ({ [CONFIG_FILE]: fs.readFileSync(path.join(h.tree, CONFIG_FILE), 'utf8').replace(/review:\n(?: {2}reader_lines: .*\n)?/, `review:\n  reader_lines: ${lines}\n`) });

test('first reviews go to one reader only while it can carry them all, and the refusal names calls that each fit', () => {
  const h = deltas({ reviewed: [], state: ruled });
  const built = (lines, more = {}) => h.commit({ ...withReader(h, lines), 'src/a.ts': long('a', 90), 'src/b.ts': long('b', 90), 'src/c.ts': long('c', 90), ...more }, `built for ${lines}`);

  // Ninety lines each and a spec of some thirty words: two of them fit in 200, and three do not.
  built(200);
  const refused = h.call('--items', 'a-one,a-two,a-three');
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, /NO_DELTA.* and nothing is printed: together they are \d{3} lines of change and spec for one reader, and review\.reader_lines is 200: run run\.cjs review --items a-one,a-two --tree \S+ for a-one and a-two; then run\.cjs review --item a-three --tree \S+ for a-three$/m);
  assert.deepEqual(detached(h.tree), []);
  for (const ids of ['a-one,a-two', 'a-two,a-three']) assert.equal(h.call('--items', ids).code, 3);

  // The same three for a reader of 300.
  built(300);
  const printed = h.call('--items', 'a-one,a-two,a-three');
  assert.equal(printed.code, 3, shown(printed));
  const sent = dispatches(printed.out);
  assert.deepEqual(sent.map(([line]) => line.replace(/^.* items /, '')), ['a-one,a-two,a-three', 'a-one,a-two,a-three']);
  assert.deepEqual(sent.flatMap(copyOf).length, 2);

  // What stays its own goes out of the sum, and the rest is named as calls that fit too.
  built(200, { [specOf('a-five')]: fs.readFileSync(path.join(h.tree, specOf('a-five')), 'utf8').replace('status: pending\n', 'status: pending\nsweep: voucher\n'), 'docs/shop.md': 'a voucher\n' });
  const both = h.call('--items', 'a-one,a-five,a-two,a-three');
  assert.match(both.err, /nothing is printed: a-five holds 1 line its sweep hits [^;]*; then run\.cjs review --items a-one,a-two --tree \S+ for a-one and a-two; then run\.cjs review --item a-three --tree \S+ for a-three$/m);
});

test('the sum is taken per lens, over what each item owes it, and deltas alone have no limit together', () => {
  // a-four is documents, which the quality lens never reads, and a-five is one file longer than a reader takes, which no cut makes less.
  const h = deltas({ reviewed: ['a-one', 'a-two'], state: ruled });
  h.commit({ ...withReader(h, 200), 'src/a.ts': long('a', 150), 'src/b.ts': long('b', 150), 'src/c.ts': long('c', 20), 'docs/d.md': 'a line\n'.repeat(150), 'src/e.ts': long('e', 250) }, 'built further');
  const fixes = h.call('--items', 'a-one,a-two');
  assert.equal(fixes.code, 3, shown(fixes));
  assert.equal(h.call('--items', 'a-three,a-four').code, 3);
  const refused = h.call('--items', 'a-one,a-three,a-two,a-four,a-five');
  assert.match(refused.err, /review\.reader_lines is 200: run run\.cjs review --items a-one,a-two --tree \S+ for a-one and a-two; then run\.cjs review --items a-three,a-four --tree \S+ for a-three and a-four; then run\.cjs review --item a-five --tree \S+ for a-five$/m);
  assert.equal(h.call('--item', 'a-five').code, 3);

  // A first review that fits beside one delta and not beside two.
  assert.equal(h.call('--items', 'a-one,a-three').code, 3);
  const beside = h.call('--items', 'a-one,a-two,a-three');
  assert.match(beside.err, /run run\.cjs review --items a-one,a-two --tree \S+ for a-one and a-two; then run\.cjs review --item a-three --tree \S+ for a-three$/m);
});

test('a file an item took away counts for its reader, and an item with a current proof counts for what that proof read', () => {
  const gone = deltas({ reviewed: [], state: ruled, files: { 'src/old.ts': long('old', 190) } });
  const spec = fs.readFileSync(path.join(gone.tree, specOf('a-one')), 'utf8');
  gone.commit({ ...withReader(gone, 200), [specOf('a-one')]: spec.replace('editable:\n', 'editable:\n    - src/old.ts\n') }, 'a-one owns one file more');
  assert.equal(gone.call('--items', 'a-one,a-two').code, 3);
  fs.rmSync(path.join(gone.tree, 'src/old.ts'));
  gone.commit({}, 'and takes it away');
  assert.match(gone.call('--items', 'a-one,a-two').err, /and review\.reader_lines is 200: run run\.cjs review --item a-one --tree \S+ for a-one; then run\.cjs review --item a-two --tree \S+ for a-two$/m);

  const h = deltas({ reviewed: [], state: ruled });
  h.commit({ ...withReader(h, 200), 'src/a.ts': long('a', 120), 'src/b.ts': long('b', 120) }, 'another item built on these files first');
  h.commit({ 'src/a.ts': long('a', 121) }, 'a-one');
  assert.match(h.call('--items', 'a-one,a-two').err, /together they are 2\d\d lines /);
  const proved = run(h.f, ['verify-item', 'a-one', '--since', 'HEAD~1', '--tree', h.tree]);
  assert.equal(proved.code, 0, shown(proved));
  const printed = h.call('--items', 'a-one,a-two');
  assert.equal(printed.code, 3, shown(printed));
});

test('the joint copy of first reviews lets an item go at its first record, also one a killed call left, and never where git cannot tell', () => {
  const h = deltas({ reviewed: [] });
  const [contract, quality] = LENSES.map((lens) => jointCopy(h.tree, {}, 'alpha', ['a-one', 'a-two'], lens, []).dir);
  const sweep = () => removeCopies(h.tree, ['intent']);
  sweep();
  assert.deepEqual([contract, quality].map((copy) => noteOf(copy).for), [['a-one', 'a-two'], ['a-one', 'a-two']], 'nothing of them is on record');
  h.wrote('a-one');
  sweep();
  assert.deepEqual(noteOf(contract).for, ['a-one', 'a-two'], 'a file nobody recorded is none');
  git(h.tree, ['add', '-A']);
  git(h.tree, ['commit', '-qm', 'a sibling commits all there is']);
  sweep();
  assert.deepEqual(noteOf(contract).for, ['a-one', 'a-two'], 'and neither is one somebody else committed');
  recordedOnly(h.tree, 'a-one');
  const whole = noteOf(contract);
  writeFile(noteFile(contract), JSON.stringify({ ...whole, at: 'd'.repeat(40) }));
  sweep();
  assert.deepEqual([contract, quality].map((copy) => noteOf(copy).for), [['a-one', 'a-two'], ['a-two']], 'a commit this clone lost tells nothing');
  writeFile(noteFile(contract), JSON.stringify(whole));
  // Its reader was asked for an answer, so it stays for that one's record.
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', true), []);
  assert.deepEqual(noteOf(contract).for, ['a-one', 'a-two']);
  write(h.tree, lensFile('a-one'), `# answered\n${fs.readFileSync(path.join(h.tree, lensFile('a-one')), 'utf8')}`);
  git(h.tree, ['commit', '-qam', 'half an answer, beside the work of a sibling']);
  sweep();
  assert.deepEqual(noteOf(contract).for, ['a-one', 'a-two']);
  recordedOnly(h.tree, 'a-one');
  sweep();
  assert.deepEqual(noteOf(contract).for, ['a-two']);
});
