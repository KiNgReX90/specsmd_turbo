'use strict';

/**
 * The plan's cross-check across intents: a file an item of the plan owns and an item of another open intent owns or reads
 * gets a cross-checker of its own, beside the ones that read the plan's cuts.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { repo, run, write } = require('./review-fixture.cjs');
const { holdSpec, intentEntry, ledgerOf } = require('./state-holds-fixture.cjs');
const { overlapsOf } = require('./run-scan-overlap.cjs');

const INSTALLED = Object.fromEntries(['cross-check', 'scanner'].map((role) =>
  [`.claude/agents/specsmd-inferno-${role}.md`, `---\nname: specsmd-inferno-${role}\n---\n`]));

/** An intent's entry as the planner writes it now, under the rules of this flow. */
const fresh = (entry) => entry.replace('    depends_on_intents:', '    flow: 0.1.86\n    depends_on_intents:');

/** The specs of `items`, `{ <intent>/<item>: { editable, reads, grade } }`, whose required context is `reads`. */
const specs = (items) => Object.fromEntries(Object.entries(items).map(([at, { editable, reads, grade = 'low' }]) => {
  const [intent, item] = at.split('/');
  const text = holdSpec(item, { intent, editable }).replace('status: pending\n', `status: pending\ncomplexity: ${grade}\n`);
  return [`.specs-inferno/intents/${intent}/work-items/${item}.md`, reads ? text.replace('path: src/a.ts', `path: ${reads}`) : text];
}));

/** A host that holds the plan of `page`, two items of which share nothing with each other, beside the intents of `others`. */
function host(items, others, { entry = fresh, after = [], pageItems = { frame: {}, balance: {} }, files = {} } = {}) {
  return repo({
    files: { ...INSTALLED, '.specs-inferno/intents/page/brief.md': '# Intent: Page\n', ...specs(items), ...files },
    state: ledgerOf([entry(intentEntry('page', { after, items: pageItems })), ...others]),
  });
}

const PAGE = { 'page/frame': { editable: 'src/frame.ts' }, 'page/balance': { editable: 'src/pay/form.ts' } };
const CARDS = { 'cards/card-store': { editable: 'src/pay/**' }, 'cards/card-page': { editable: 'src/cards.ts' } };
const cards = (options = {}) => intentEntry('cards', { status: 'in_progress', items: { 'card-store': { status: 'in_progress' }, 'card-page': {} }, ...options });

const scan = (fixture, args = []) => run(fixture, ['scan', '--tree', fixture.root, '--plan', 'page', ...args]);
const sentBy = (out) => [...out.matchAll(/^dispatch (\S+)(?: model \S+)? scan cross-check brief (\S+)$/gm)]
  .map(([, agent, brief]) => ({ agent, id: path.basename(brief, '.md'), brief, text: fs.readFileSync(brief, 'utf8') }));
const answer = ({ brief }, lines = ' []') => write(path.dirname(brief), path.basename(brief).replace(/\.md$/, '.yaml'), `question: cross-check\nlines:${lines}\n`);
const lineOf = (text, name) => text.split('\n').filter((line) => line.startsWith(`- ${name}`));

test('a plan whose item owns a file an open intent\'s item owns gets one extra reader, with both items named', () => {
  const fixture = host({ ...PAGE, ...CARDS }, [cards()]);
  const { code, out, err } = scan(fixture);
  assert.equal(code, 3, out + err);
  const [cut, overlap, ...more] = sentBy(out);
  assert.deepEqual([cut.id, overlap.id, more.length], ['cross-check', 'cross-check-overlap', 0]);
  assert.match(out, /^spawn these 2 in one message$/m);
  assert.doesNotMatch(out, /runs on/, 'an agent file that pins no model says none');
  assert.match(out, /^cross-check of page: the pass over its whole plan, 2 cross-checkers, one of them over what it shares with open intents$/m);
  assert.deepEqual(lineOf(overlap.text, 'shared'), ['- shared src/pay/form.ts: balance of page owns it, and card-store of cards (in_progress) owns it']);
  assert.deepEqual(lineOf(overlap.text, 'read'), ['- read .specs-inferno/intents/page/work-items/balance.md, .specs-inferno/intents/cards/work-items/card-store.md']);
  assert.match(overlap.text, /^- overlap: a file an item owns that an item of another open intent owns or reads/m);
  assert.doesNotMatch(overlap.text, /frame|card-page|^- (?:gap|conflict|open_promise):/m);
  assert.match(overlap.text, new RegExp(`^- result ${overlap.brief.replace(/md$/, 'yaml')}$`, 'm'));
  // The reader of the cut leaves it alone, so no file is told twice.
  assert.match(cut.text, /^- open intents: another cross-checker reads the files this plan shares with them by its manifests, so report an overlap only for a file no manifest names$/m);
});

test('what the other item only reads is an overlap too, and what an item of the plan only reads is none', () => {
  const reading = host({ ...PAGE, 'cards/card-store': { editable: 'src/store.ts', reads: 'src/pay/form.ts' }, 'cards/card-page': { editable: 'src/cards.ts' } }, [cards()]);
  const sent = sentBy(scan(reading).out);
  assert.deepEqual(lineOf(sent[1].text, 'shared'), ['- shared src/pay/form.ts: balance of page owns it, and card-store of cards (in_progress) reads it']);

  const read = host({
    ...PAGE, 'page/frame': { editable: 'src/frame.ts', reads: 'src/cards.ts' }, 'cards/card-store': { editable: 'src/store.ts' }, 'cards/card-page': { editable: 'src/cards.ts' },
  }, [cards()]);
  const alone = sentBy(scan(read).out);
  assert.equal(alone.length, 1);
  assert.match(alone[0].text, /^- open intents: no item of one owns or reads a file of this plan, by its manifest$/m);
});

test('an intent that shipped or that nobody builds shares nothing, and neither does an item that is done or deferred', () => {
  const both = { ...PAGE, ...CARDS };
  for (const status of ['completed', 'superseded']) assert.equal(sentBy(scan(host(both, [cards({ status })])).out).length, 1, status);
  assert.equal(sentBy(scan(host(both, [cards({ items: { 'card-store': { status: 'deferred' }, 'card-page': {} } })])).out).length, 1);
  // What the other intent built is not on the base before that intent ships, so its file is still to come.
  assert.equal(sentBy(scan(host(both, [cards({ items: { 'card-store': { status: 'completed' }, 'card-page': {} } })])).out).length, 2);
  assert.equal(sentBy(scan(host(both, [cards()], { pageItems: { frame: {}, balance: { status: 'completed' } } })).out).length, 1);
});

test('the extra reader is told the order that stands between the intents, either way, or that none does', () => {
  const order = (options, other = {}) => lineOf(sentBy(scan(host({ ...PAGE, ...CARDS }, [cards(other)], options)).out)[1].text, 'order');
  assert.deepEqual(order({}), ['- order: none stands between page and cards']);
  const [, sent] = sentBy(scan(host({ ...PAGE, ...CARDS }, [cards()])).out);
  assert.match(sent.text, /^- not a finding either: .* one whose order a line above settles, when the later item is written for what the earlier one leaves\.$/m);
  assert.deepEqual(order({}, { after: ['page'] }), ['- order: cards waits for page already (cards -> page)']);
  const builds = [{ intent: 'cards', item: 'card-page', path: 'src/cards.ts' }];
  const files = { '.specs-inferno/intents/page/work-items/frame.md': holdSpec('frame', { editable: 'src/frame.ts', builds }) };
  const behind = sentBy(scan(host({ ...PAGE, ...CARDS }, [cards()], { after: ['cards'], files })).out);
  assert.deepEqual(lineOf(behind[1].text, 'order'), ['- order: page waits for cards already (page -> cards)']);
});

test('an overlap is narrowed to the file both can name, told once per pair, and owning goes before reading', () => {
  const pair = (own, other, reads) => overlapsOf(host({
    'page/frame': { editable: 'src/frame.ts' }, 'page/balance': { editable: own }, 'cards/card-store': { editable: other, reads }, 'cards/card-page': { editable: 'src/cards.ts' },
  }, [cards()]).root, 'page').overlaps.map((one) => [one.file, one.item, one.other.intent, one.other.item, one.how]);
  assert.deepEqual(pair('src/pay/', 'src/pay/form.ts', 'src/pay/form.ts'), [['src/pay/form.ts', 'balance', 'cards', 'card-store', 'owns']]);
  assert.deepEqual(pair('src/pay/form*.ts', 'src/pay/form.ts'), [['src/pay/form.ts', 'balance', 'cards', 'card-store', 'owns']]);
  assert.deepEqual(pair('src/pay/form.ts', 'src/pay/'), [['src/pay/form.ts', 'balance', 'cards', 'card-store', 'owns']]);
  assert.deepEqual(pair('src/pay/f*.ts', 'src/pay/*.ts'), [['src/pay/f*.ts', 'balance', 'cards', 'card-store', 'owns']]);
});

test('the extra reader\'s budget grows with the grades of the items that share a file, and of no other', () => {
  const calls = (form, frame) => /at most (\d+) tool calls on the code to check what each shared file holds/.exec(
    sentBy(scan(host({ ...CARDS, 'page/frame': { editable: 'src/frame.ts', grade: frame }, 'page/balance': { editable: 'src/pay/form.ts', grade: form } }, [cards()])).out)[1].text)[1];
  assert.deepEqual([calls('low', 'high'), calls('high', 'low')], ['12', '18']);
});

test('an open item whose spec cannot be read is named to every reader of the plan, since nobody can say it shares nothing', () => {
  const fixture = host({ ...PAGE, 'cards/card-store': { editable: 'src/store.ts' } }, [cards()]);
  const [cut] = sentBy(scan(fixture).out);
  assert.match(cut.text, /^- open intents: the spec of card-page of cards cannot be read, so whether it shares a file of this plan is open$/m);
  assert.doesNotMatch(cut.text, /no item of one owns or reads/);
  // An item of the plan itself without a spec is the plan lint's to refuse, and stops no reader.
  assert.equal(sentBy(scan(host({ 'page/balance': PAGE['page/balance'], ...CARDS }, [cards()])).out).length, 2);
});

test('an item that shares a file with two items of the plan is read once', () => {
  const [, sent] = sentBy(scan(host({ 'page/frame': { editable: 'src/pay/frame.ts' }, 'page/balance': { editable: 'src/pay/form.ts' }, ...CARDS }, [cards()])).out);
  const at = (intent, item) => `.specs-inferno/intents/${intent}/work-items/${item}.md`;
  assert.deepEqual(lineOf(sent.text, 'read'), [`- read ${at('page', 'frame')}, ${at('page', 'balance')}, ${at('cards', 'card-store')}`]);
  assert.equal(lineOf(sent.text, 'shared').length, 2);
});

test('the extra reader\'s findings go to the planner with the others, its foreign item voids no collect, and no fix round sends it again', () => {
  const fixture = host({ ...PAGE, ...CARDS }, [cards()]);
  const [cut, overlap] = sentBy(scan(fixture).out);
  answer(cut);
  const waiting = scan(fixture, ['--collect']);
  assert.equal(waiting.code, 3, waiting.out);
  assert.match(waiting.out, /waiting on the cross-check-overlap /);
  answer(overlap, '\n  - file: src/pay/form.ts\n    line: 1\n    kind: overlap\n    claim: both rewrite submit, so page waits for cards by depends_on_intents\n' +
    '    proof: "rg -n submit src/pay/form.ts"');
  const collected = scan(fixture, ['--collect']);
  assert.equal(collected.code, 2, collected.out + collected.err);
  assert.match(collected.out, /^GAP r1-1 overlap src\/pay\/form\.ts:1: both rewrite submit/m);
  const fix = sentBy(scan(fixture).out);
  assert.deepEqual(fix.map((one) => one.id), ['cross-check']);
  assert.match(fix[0].text, /^- earlier r1-1 overlap src\/pay\/form\.ts:1: /m);
  assert.doesNotMatch(fix[0].text, /^- open intents: /m);
});

test('an intent planned before this rule is read by the scanner alone, whatever it shares', () => {
  const sent = sentBy(scan(host({ ...PAGE, ...CARDS }, [cards()], { entry: (text) => text })).out);
  assert.deepEqual(sent.map((one) => [one.agent, one.id]), [['specsmd-inferno-scanner', 'cross-check']]);
  assert.doesNotMatch(sent[0].text, /open intents|overlap|open_promise/);
});
