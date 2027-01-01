'use strict';

/**
 * The plan's cross-check across intents: a file an item of the plan owns and an item of another open intent owns or reads
 * gets a cross-checker of its own, beside the ones that read the plan's cuts.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const lib = require('./run-lib.cjs');
const { repo, run, write } = require('./review-fixture.cjs');
const { holdSpec, intentEntry, ledgerOf } = require('./state-holds-fixture.cjs');
const { overlapCuts, overlapsOf } = require('./run-scan-overlap.cjs');

const INSTALLED = Object.fromEntries(['cross-check', 'scanner'].map((role) =>
  [`.claude/agents/specsmd-inferno-${role}.md`, `---\nname: specsmd-inferno-${role}\n---\n`]));

/** An intent's entry as the planner writes it now, under the rules of this flow. */
const fresh = (entry) => entry.replace('    depends_on_intents:', '    flow: 0.1.86\n    depends_on_intents:');

/** The specs of `items`, `{ <intent>/<item>: { editable, reads, grade, words } }`, whose required context is `reads`, each `words` longer than it has to be. */
const specs = (items) => Object.fromEntries(Object.entries(items).map(([at, { editable, reads, grade = 'low', words = 0 }]) => {
  const [intent, item] = at.split('/');
  const text = holdSpec(item, { intent, editable: [editable].flat().join('\n    - ') }).replace('status: pending\n', `status: pending\ncomplexity: ${grade}\n`) + `\n## Notes\n\n${'word '.repeat(words)}\n`;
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
/** What the reader of an overlap leaves alone, which is how a repair in an item's own text settles one. */
const SETTLED = /^- not a finding either: .* one where either item's own text already says what it is written for when the other lands first\.$/m;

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
  assert.match(sent.text, SETTLED);
  assert.deepEqual(order({}, { after: ['page'] }), ['- order: cards waits for page already (cards -> page)']);
  const builds = [{ intent: 'cards', item: 'card-page', path: 'src/cards.ts' }];
  const files = { '.specs-inferno/intents/page/work-items/frame.md': holdSpec('frame', { editable: 'src/frame.ts', builds }) };
  const behind = sentBy(scan(host({ ...PAGE, ...CARDS }, [cards()], { after: ['cards'], files })).out);
  assert.deepEqual(lineOf(behind[1].text, 'order'), ['- order: page waits for cards already (page -> cards)']);
  // Through an intent between them it stands as well, and the line says which.
  const between = [cards({ after: ['mid'] }), intentEntry('mid', { after: ['page'], items: { 'mid-one': {} } })];
  const through = sentBy(scan(host({ ...PAGE, ...CARDS, 'mid/mid-one': { editable: 'src/mid.ts' } }, between)).out);
  assert.deepEqual(lineOf(through[1].text, 'order'), ['- order: cards waits for page already (cards -> mid -> page)']);
});

/** What `balance` of the plan, which owns `own`, shares with `card-store` of cards, which owns `other`. */
const pair = (own, other, reads) => overlapsOf(host({
  'page/frame': { editable: 'src/frame.ts' }, 'page/balance': { editable: own }, 'cards/card-store': { editable: other, reads }, 'cards/card-page': { editable: 'src/cards.ts' },
}, [cards()]).root, 'page').overlaps.filter((one) => one.item === 'balance').map((one) => [one.file, one.item, one.other.intent, one.other.item, one.how]);

test('an overlap is narrowed to the file both can name, told once per pair, and owning goes before reading', () => {
  assert.deepEqual(pair('src/pay/', 'src/pay/form.ts', 'src/pay/form.ts'), [['src/pay/form.ts', 'balance', 'cards', 'card-store', 'owns']]);
  assert.deepEqual(pair('src/pay/form*.ts', 'src/pay/form.ts'), [['src/pay/form.ts', 'balance', 'cards', 'card-store', 'owns']]);
  assert.deepEqual(pair('src/pay/form.ts', 'src/pay/'), [['src/pay/form.ts', 'balance', 'cards', 'card-store', 'owns']]);
  assert.deepEqual(pair('src/pay/f*.ts', 'src/pay/*.ts'), [['src/pay/f*.ts', 'balance', 'cards', 'card-store', 'owns']]);
});

test('the folder of a route is a name: what lies in it is narrower than a folder or a glob over it, and a file its class takes is narrower than it', () => {
  const ROUTE = 'src/app/[id]/page.tsx';
  const owned = (own, other) => pair(own, other).filter(([, , , item, how]) => item === 'card-store' && how === 'owns').map(([file]) => file);
  for (const wider of ['src/app/', 'src/app/[id]', 'src/app/**', 'src/*/[id]/page.tsx']) {
    for (const [own, other] of [[ROUTE, wider], [wider, ROUTE]]) assert.deepEqual(owned(own, other), [ROUTE], `${own} with ${other}`);
  }
  for (const [own, other] of [[ROUTE, 'src/app/i/page.tsx'], ['src/app/i/page.tsx', ROUTE]]) assert.deepEqual(owned(own, other), ['src/app/i/page.tsx']);
  assert.deepEqual(owned(ROUTE, 'src/app/[id]/form.tsx'), []);
});

test('the glob search runs only where the text cannot tell, and finds what it always found', (t) => {
  const entries = ['src/a.ts', 'src/pay', 'src/pay/form.ts', 'src/pay-two/form.ts', 'docs/pay/form.ts', 'src/pay/**', 'src/*/form.ts', 'src/*', 'src/*/deep/form.ts', 'src/**/form.ts',
    'src/**/x/form.ts', 'src/[a-z]ay/form.ts', 'src/pay/f?rm.ts', 'docs/**', '.'];
  const own = Object.fromEntries(entries.map((editable, at) => [`p-${at}`, { editable }]));
  const both = Object.fromEntries(['page', 'cards'].flatMap((intent) => Object.entries(own).map(([id, one]) => [`${intent}/${id}`, one])));
  const items = Object.fromEntries(Object.keys(own).map((id) => [id, {}]));
  const { root } = host(both, [intentEntry('cards', { items })], { pageItems: items });
  const expected = entries.flatMap((a, i) => entries.flatMap((b, j) => (lib.overlaps(a, b) ? [`${a} ${b} p-${i} p-${j}`] : [])));
  const search = t.mock.method(lib, 'overlaps');
  // Every item of the fixture reads src/a.ts besides, so what the two own is held apart.
  const met = overlapsOf(root, 'page').overlaps.filter((one) => one.how === 'owns').map((one) => [entries[one.item.slice(2)], entries[one.other.item.slice(2)], one.item, one.other.item].join(' '));
  assert.deepEqual(met, expected);
  const searched = search.mock.calls.map((call) => call.arguments);
  assert.ok(searched.length > 0);
  for (const [a, b] of searched) assert.match(`${a} ${b}`, /[*?[]/, `${a} with ${b} is told by its text`);
  // Two entries whose folders part before the first pattern share nothing either, and a plan has many of those.
  assert.ok(!searched.some((both) => both.includes('docs/**') && both.includes('src/pay/**')), 'two globs in two folders');
});

test('a file many items share is one line, with every item that owns or reads it', () => {
  const list = { editable: 'CHANGELOG.md' };
  const fixture = host({
    'page/frame': list, 'page/balance': list, 'cards/card-store': list, 'cards/card-page': { editable: 'src/cards.ts', reads: 'CHANGELOG.md' },
    'topup/one': list, 'topup/two': list,
  }, [cards(), intentEntry('topup', { items: { one: {}, two: {} } })]);
  const [, sent] = sentBy(scan(fixture).out);
  assert.deepEqual(lineOf(sent.text, 'shared'), ['- shared CHANGELOG.md: frame, balance of page own it, and card-store of cards (in_progress) owns it, ' +
    'and card-page of cards (pending) reads it, and one, two of topup (pending) own it']);
});

test('an item that owns a shared file by one pattern and reads it by name owns it, whichever pair says so first', () => {
  const [, sent] = sentBy(scan(host({
    'page/frame': { editable: 'src/pay/*.ts' }, 'page/balance': { editable: 'src/pay/form.ts' }, 'cards/card-store': { editable: 'src/pay/f*.ts', reads: 'src/pay/form.ts' }, 'cards/card-page': { editable: 'src/cards.ts' },
  }, [cards()])).out);
  assert.deepEqual(lineOf(sent.text, 'shared src/pay/form.ts'), ['- shared src/pay/form.ts: frame, balance of page own it, and card-store of cards (in_progress) owns it']);
});

/** Four high items of 5000 words, two a side, each of which owns what `files` gives it. */
const long = (files) => Object.fromEntries(Object.entries(files).map(([at, editable]) => [at, { editable, words: 5000, grade: 'high' }]));
const at = (intent, item) => `.specs-inferno/intents/${intent}/work-items/${item}.md`;

test('an overlap of more words than one reader holds is read by more of them, with each file whole with one', () => {
  const fixture = host(long({ 'page/frame': 'src/one.ts', 'page/balance': 'src/two.ts', 'cards/card-store': 'src/one.ts', 'cards/card-page': 'src/two.ts' }), [cards()]);
  const { out } = scan(fixture);
  assert.match(out, /^cross-check of page: the pass over its whole plan, 3 cross-checkers, 2 of them over what it shares with open intents$/m);
  const sent = sentBy(out);
  assert.deepEqual(sent.map((one) => one.id), ['cross-check', 'cross-check-overlap-1', 'cross-check-overlap-2']);
  const [, first, second] = sent;
  assert.match(first.text, /^# INFERNO cross-check: what the plan shares with open intents, part 1 of 2$/m);
  assert.deepEqual([first, second].map(({ text }) => [lineOf(text, 'read'), lineOf(text, 'shared').map((line) => line.split(':')[0])]), [
    [[`- read ${at('page', 'frame')}, ${at('cards', 'card-store')}`], ['- shared src/one.ts']],
    [[`- read ${at('page', 'balance')}, ${at('cards', 'card-page')}`], ['- shared src/two.ts']],
  ]);
  for (const one of sent) answer(one);
  assert.equal(scan(fixture, ['--collect']).code, 0);
});

test('a file more items share than one reader holds is a list they all add to, read by the parts that name it and never by the whole items', () => {
  const list = 'CHANGELOG.md';
  const beside = host(long({ 'page/frame': ['src/one.ts', list], 'page/balance': list, 'cards/card-store': ['src/one.ts', list], 'cards/card-page': list }), [cards()]);
  const [, sent, ...more] = sentBy(scan(beside).out);
  assert.deepEqual(more, []);
  assert.deepEqual(lineOf(sent.text, 'read '), [`- read ${at('page', 'frame')}, ${at('cards', 'card-store')}`]);
  assert.deepEqual(lineOf(sent.text, 'shared').map((line) => line.split(':')[0]), ['- shared src/one.ts', `- shared ${list}`]);
  assert.match(sent.text, /^- in part CHANGELOG\.md: more items share it than one reader holds\. Grep the spec of each item its line names, \.specs-inferno\/intents\/<intent>\/work-items\/<item>\.md, for it and read only the parts that name it\.$/m);

  const alone = sentBy(scan(host(long({ 'page/frame': list, 'page/balance': list, 'cards/card-store': list, 'cards/card-page': list }), [cards()])).out);
  assert.equal(alone.length, 2);
  assert.deepEqual([lineOf(alone[1].text, 'read '), lineOf(alone[1].text, 'shared').length, lineOf(alone[1].text, 'in part').length], [[], 1, 1]);
  // What an item claims of the code grows with its grade, and a line in a list claims nothing.
  assert.deepEqual([sent, alone[1]].map(({ text }) => /at most (\d+) tool calls on the code to check what each shared file holds/.exec(text)[1]), ['18', '12']);
});

test('whatever a reader holds, every shared file lands with one reader and no reader is handed more words of items', () => {
  const names = ['src/one.ts', 'src/two.ts', 'src/three.ts', 'src/four.ts'];
  const items = (intent, words) => Object.fromEntries(names.map((file, i) => [`${intent}/i-${i}`, { editable: i === 3 ? names : [file, names[(i + 1) % 4]], words: words * (i + 1) }]));
  const four = Object.fromEntries(names.map((_, i) => [`i-${i}`, {}]));
  const { root } = host({ ...items('page', 100), ...items('cards', 200) }, [intentEntry('cards', { items: four })], { pageItems: four });
  const { overlaps } = overlapsOf(root, 'page');
  const told = (files) => files.flatMap(({ file, items: own, others }) => own.flatMap((item) => others.map((other) => `${file} ${item} ${other.item} ${other.how}`)));
  const size = (intent, item) => fs.readFileSync(path.join(root, at(intent, item)), 'utf8').split(/\s+/).filter(Boolean).length;
  for (const budget of [1, 1500, 2200, 3000, 3500]) {
    const cuts = overlapCuts(root, 'page', overlaps, budget);
    assert.deepEqual(cuts.flatMap(({ whole, listed }) => told([...whole, ...listed])).sort(), overlaps.map((one) => `${one.file} ${one.item} ${one.other.item} ${one.how}`).sort(), `at ${budget}`);
    for (const { whole } of cuts) {
      const read = new Set(whole.flatMap(({ items: own, others }) => [...own.map((item) => size('page', item)), ...others.map((other) => size(other.intent, other.item))]));
      assert.ok([...read].reduce((sum, words) => sum + words, 0) <= budget, `at ${budget}`);
    }
  }
  assert.deepEqual([1, 3500].map((budget) => overlapCuts(root, 'page', overlaps, budget).map(({ whole, listed }) => [whole.length, listed.length])), [[[0, 4]], [[4, 0]]]);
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
  // So it is beside an overlap another reader has.
  const beside = sentBy(scan(host({ ...PAGE, 'cards/card-store': CARDS['cards/card-store'] }, [cards()])).out);
  assert.deepEqual(beside.map((one) => one.id), ['cross-check', 'cross-check-overlap']);
  assert.match(beside[0].text, /^- open intents: the spec of card-page of cards cannot be read, so whether it shares a file of this plan is open$/m);
  // An item of the plan itself without a spec is the plan lint's to refuse, and stops no reader.
  assert.equal(sentBy(scan(host({ 'page/balance': PAGE['page/balance'], ...CARDS }, [cards()])).out).length, 2);
});

test('an item that shares a file with two items of the plan is read once', () => {
  const [, sent] = sentBy(scan(host({ 'page/frame': { editable: 'src/pay/frame.ts' }, 'page/balance': { editable: 'src/pay/form.ts' }, ...CARDS }, [cards()])).out);
  assert.deepEqual(lineOf(sent.text, 'read'), [`- read ${at('page', 'frame')}, ${at('page', 'balance')}, ${at('cards', 'card-store')}`]);
  assert.equal(lineOf(sent.text, 'shared').length, 2);
});

const found = (kind, claim) => `\n  - file: src/pay/form.ts\n    line: 1\n    kind: ${kind}\n    claim: "${claim}"\n    proof: "rg -n submit src/pay/form.ts"`;
const OVERLAP = found('overlap', 'both rewrite submit, so balance has to be written for what card-store leaves of it');

/** The brief of the fix round after the pass over `page` found `lines`, and `repair` was made in the host. */
function repaired(lines, repair = () => {}) {
  const fixture = host({ ...PAGE, ...CARDS }, [cards()]);
  const [cut, overlap] = sentBy(scan(fixture).out);
  answer(cut);
  answer(overlap, lines);
  assert.equal(scan(fixture, ['--collect']).code, 2);
  repair(fixture.root);
  const [fix, ...more] = sentBy(scan(fixture).out);
  assert.deepEqual(more, []);
  return fix.text;
}

test('the round after an overlap is told how the two intents stand now, so it sees a repair no hunk shows', () => {
  const plain = repaired(OVERLAP);
  assert.deepEqual(lineOf(plain, 'order'), ['- order: none stands between page and cards']);
  assert.match(plain, SETTLED);
  const waits = repaired(OVERLAP, (root) => {
    write(root, '.specs-inferno/state.yaml', ledgerOf([fresh(intentEntry('page', { items: { frame: {}, balance: {} } })), cards({ after: ['page'] })]));
  });
  assert.match(waits, /^- changed: no plan file since the pass read it$/m);
  assert.deepEqual(lineOf(waits, 'order'), ['- order: cards waits for page already (cards -> page)']);
  // A repair that hands the file away leaves nothing to order.
  const away = repaired(OVERLAP, (root) => write(root, at('page', 'balance'), holdSpec('balance', { editable: 'src/balance.ts' })));
  assert.deepEqual([lineOf(away, 'order'), lineOf(away, 'open intents')], [[], ['- open intents: no item of one owns or reads a file of this plan, by its manifest']]);
  // A round over other findings reads nothing of the other intents.
  assert.doesNotMatch(repaired(found('gap', 'no item tests submit')), /^- (?:order|open intents|not a finding either)/m);
});

test('the extra reader\'s findings go to the planner with the others, its foreign item voids no collect, and no fix round sends it again', () => {
  const fixture = host({ ...PAGE, ...CARDS }, [cards()]);
  const [cut, overlap] = sentBy(scan(fixture).out);
  answer(cut);
  const waiting = scan(fixture, ['--collect']);
  assert.equal(waiting.code, 3, waiting.out);
  assert.match(waiting.out, /waiting on the cross-check-overlap /);
  answer(overlap, OVERLAP);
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

test('a round after an overlap the scanner reports of its own accord in such an intent reads as it did', () => {
  const fixture = host({ ...PAGE, ...CARDS }, [cards()], { entry: (text) => text });
  answer(sentBy(scan(fixture).out)[0], OVERLAP);
  assert.equal(scan(fixture, ['--collect']).code, 2);
  const [fix] = sentBy(scan(fixture).out);
  assert.match(fix.text, /^- earlier r1-1 overlap /m);
  assert.doesNotMatch(fix.text, /^- (?:order|open intents|not a finding either)/m);
});
