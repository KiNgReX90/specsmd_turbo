'use strict';

/**
 * What the record of an intent review asks of its file for an intent under the new rules: a ground under each heavy
 * finding, judged by the item that owns it, and an answer to each open note of its item reviews
 * (run-review-notes.cjs). An intent planned before the rules is reviewed as it was.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const lib = require('./run-lib.cjs');
const { rulesFor } = require('./run-review-asks.cjs');
const { reviewFollowUps } = require('./run-config-gates.cjs');
const { CONFIG, INTENT_TREE, RULED, STATE, formed, git, nextReviewer, repo, run, worktree, write } = require('./review-fixture.cjs');

const DIR = '.specs-inferno/intents/alpha';
const REVIEW = `${DIR}/review.yaml`;
const NOTES = `${DIR}/notes/a-one.yaml`;
const LATER = 'docs/FOLLOW-UPS.md';
const GATED = CONFIG.replace('verification:\n', 'verification:\n  finalize:\n    - echo final ran\n');
const LATER_CONFIG = CONFIG.replace('  model: model-review\n', `  model: model-review\n  follow_ups: ${LATER}\n`);

const entry = (keys) => Object.entries(keys).map(([key, value], index) => `  ${index === 0 ? '- ' : '  '}${key}: ${value}\n`).join('');
const note = (own = {}) => entry({ file: 'src/a.ts', line: 1, evidence: 'a card number of 99 digits passes', harm: 'low', ...own });
const HIGH = note({ evidence: 'two buyers can spend one card', harm: 'high' });
const answer = (id, kind, reason) => entry({ id, answer: kind, reason });
const finding = (own = {}) => entry({ criterion: 'SC-1 a card is spent once', file: 'src/a.ts', line: 1, evidence: 'it is spent twice', fix: 'spend it once', severity: 'major', owner: 'a-one', ...own });
const fix = (own) => `verdict: fix\nfindings:\n${finding(own)}`;
const STRUCK = `verdict: clean\nnotes:\n${answer('a-one:N1', 'struck', 'the till refuses it')}`;

const shown = (result) => result.out + result.err;
const read = (tree, rel) => fs.readFileSync(path.join(tree, rel), 'utf8');
const commit = (tree, message) => {
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', message]);
  return git(tree, ['rev-parse', 'HEAD']);
};

/** An intent with its work and an empty scan committed, and `notes` on the record of its item a-one. */
function host(notes = [], options = {}) {
  const fixture = repo({ state: RULED, ...options });
  const tree = worktree(fixture, INTENT_TREE);
  write(tree, 'src/a.ts', 'export const a = 3;\n');
  write(tree, `${DIR}/scan.yaml`, 'lines: []\n');
  commit(tree, 'the work');
  const h = {
    fixture, tree,
    at: (args) => run(fixture, [...args, '--tree', tree]),
    item: (body) => {
      write(tree, `${DIR}/reviews/a-one.yaml`, `item: a-one\nverdict: clean\nfiles: [src/a.ts]\n${body}`);
      const result = h.at(['review', '--item', 'a-one', '--reviewer', nextReviewer(tree)]);
      assert.equal(result.code, 0, shown(result));
    },
    /** The dispatch, and the record of `body` as the reader of the last one wrote it. */
    sent: () => {
      const result = h.at(['review']);
      h.range = (/^ {2}range (\S+)$/m.exec(result.out) || [])[1];
      return result;
    },
    record: (body) => {
      write(tree, REVIEW, `${body}read: ${h.range}\n`);
      return h.at(['review', '--reviewer', nextReviewer(tree)]);
    },
  };
  if (notes.length > 0) h.item(`notes:\n${notes.join('')}`);
  return h;
}
const refused = (result, why) => {
  assert.notEqual(result.code, 0, shown(result));
  assert.match(shown(result), why);
  assert.doesNotMatch(result.out, /, recorded at /);
};

test('an intent review with an open note is refused, and recorded once the note is struck with a reason', () => {
  const h = host([note()]);
  const sent = h.sent();
  assert.match(sent.out, /^ {2}note a-one:N1 low src\/a\.ts:1: a card number of 99 digits passes$/m);
  assert.match(sent.out, /^ {2}answer each note under notes: with id, answer and reason/m);
  refused(h.record('verdict: clean\n'), /review\.yaml: note a-one:N1 has no answer; answer every note struck or follow-up/);
  refused(h.record('verdict: clean\nnotes:\n  - id: a-one:N1\n    answer: struck\n'), /notes entry 1 has no reason/);
  const result = h.record(STRUCK);
  assert.equal(result.code, 0, shown(result));
  assert.match(read(h.tree, NOTES), /answer: struck\n {4}reason: "?the till refuses it/);
  assert.equal(git(h.tree, ['status', '--porcelain']), '');
  assert.match(h.sent().out, /intent review clean for the current tree/);
});

test('a heavy finding names its ground here too, and form and plan follow the item that owns it', () => {
  const h = host();
  const lines = h.sent().out.split('\n').filter((line) => line.startsWith('  ground '));
  assert.match(lines[0], /check, form, plan, maker/);
  refused(h.record(fix()), /findings entry 1 has no ground, and a major names why it sends the item back/);
  refused(h.record(fix({ ground: 'form' })), /ground reads form, and the item has no closed form/);
  refused(h.record(fix({ ground: 'plan', file: `${DIR}/work-items/a-two.md` })), /ground reads plan and names /);
  refused(h.record(fix({ ground: 'maker', owner: 'a-six' })), /names owner a-six, which is no work item of this intent/);
  fs.rmSync(path.join(h.tree, REVIEW));
  write(h.tree, `${DIR}/work-items/a-two.md`, formed(read(h.tree, `${DIR}/work-items/a-two.md`)));
  commit(h.tree, 'the closed form of a-two');
  assert.equal(h.sent().code, 3);
  refused(h.record(fix({ ground: 'form' })), /ground reads form, and the item has no closed form/);
  const result = h.record(fix({ ground: 'form', owner: 'a-two' }));
  assert.equal(result.code, 2, shown(result));
  assert.match(result.out, /intent review fix, recorded at /);
});

test('a low note put off goes to the file the host names, in the commit of the record, which holds after it', () => {
  for (const [name, config] of [['bare', LATER_CONFIG], ['outside', LATER_CONFIG.replace('follow_ups:', 'outside: ["docs/**"]\n  follow_ups:')]]) {
    const h = host([note()], { config });
    assert.match(h.sent().out, /follow-up puts a low one in docs\/FOLLOW-UPS\.md/, name);
    const result = h.record(`verdict: clean\nnotes:\n${answer('a-one:N1', 'follow-up', 'the next plan asks it of the till')}`);
    assert.equal(result.code, 0, shown(result));
    assert.match(read(h.tree, LATER), /^- alpha a-one:N1 src\/a\.ts:1: a card number of 99 digits passes\. the next plan asks it of the till/);
    assert.equal(git(h.tree, ['status', '--porcelain']), '');
    assert.deepEqual(git(h.tree, ['show', '--name-only', '--format=', 'HEAD']).split('\n').sort(), [NOTES, REVIEW, LATER].sort());
    assert.match(h.sent().out, /intent review clean for the current tree/, name);
  }
});

test('a host that names no file for follow-ups takes a low note struck alone', () => {
  const h = host([note()]);
  h.sent();
  refused(h.record(`verdict: clean\nnotes:\n${answer('a-one:N1', 'follow-up', 'later')}`), /the host config names no file for one under review\.follow_ups/);
  assert.equal(h.record(STRUCK).code, 0);
});

test('the key for follow-ups is one path in the tree, a --config file inherits it, and the template shows it', () => {
  const load = (lines, name = 'config.yaml', fixture = repo()) => {
    write(fixture.root, `.specs-inferno/${name}`, lines);
    return reviewFollowUps(lib.readConfig(fixture.root, name === 'config.yaml' ? undefined : path.join(fixture.root, '.specs-inferno', name)));
  };
  assert.equal(load(LATER_CONFIG), LATER);
  assert.equal(load(CONFIG), null);
  for (const value of ['/tmp/later.md', '../later.md', '[docs/a.md]', 'true', '""', '.']) {
    assert.throws(() => load(LATER_CONFIG.replace(LATER, value)), (error) => error.code === 'BAD_CONFIG' &&
      /review\.follow_ups in .*config\.yaml must be one path of a file inside the tree: "follow_ups: docs\/FOLLOW-UPS\.md" under review:/.test(error.message), value);
  }
  const project = repo({ config: LATER_CONFIG });
  assert.equal(load('models:\n  strong: model-other\n', 'config.other.yaml', project), LATER);
  assert.equal(load('review:\n  follow_ups: docs/other.md\n', 'config.own.yaml', project), 'docs/other.md');
  const example = fs.readFileSync(path.join(__dirname, '../../../config.example.yaml'), 'utf8');
  assert.equal(load(example.replace(/^ {2}# (follow_ups: .*)$/m, '  $1')), LATER);
});

test('a high note is built in this run, and its answer names the commit', () => {
  const h = host([HIGH]);
  assert.match(h.sent().out, /^ {2}note a-one:N1 high /m);
  refused(h.record('verdict: clean\n'), /where a-one:N1 is not built yet, have it built and committed first/);
  refused(h.record(`verdict: clean\nnotes:\n${answer('a-one:N1', 'follow-up', 'the next plan does it')}`), /note a-one:N1 is harm: high, which is built in this run/);
  fs.rmSync(path.join(h.tree, REVIEW));
  write(h.tree, 'src/a.ts', 'export const a = 4;\n');
  const built = commit(h.tree, 'a card is spent once');
  h.sent();
  const result = h.record(`verdict: clean\nnotes:\n${answer('a-one:N1', 'follow-up', `built in ${built.slice(0, 9)}`)}`);
  assert.equal(result.code, 0, shown(result));
});

test('a note recorded after a clean intent review is owed an answer, by the gate and by a review that is a delta', () => {
  const h = host([], { config: GATED });
  h.sent();
  assert.equal(h.record('verdict: clean\n').code, 0);
  h.item(`# round two\nnotes:\n${note()}`);
  const gate = h.at(['gate']);
  assert.equal(gate.code, 3, shown(gate));
  assert.match(gate.out, /intent review owed: note a-one:N1 came after the review and has no answer/);
  const sent = h.sent();
  assert.equal(sent.code, 3, shown(sent));
  assert.match(sent.out, /^ {2}previous \.specs-inferno\/intents\/alpha\/review\.yaml$/m);
  assert.match(sent.out, /^ {2}note a-one:N1 low /m);
  const result = h.record(STRUCK);
  assert.equal(result.code, 0, shown(result));
  assert.match(h.sent().out, /intent review clean for the current tree/);
});

test('a secret in an address is judged by the closed form of its owner, and its fix names a line of Allowed', () => {
  const h = host();
  const spec = `${DIR}/work-items/a-one.md`;
  h.sent();
  const address = { ground: 'secret', where: 'address', fix: 'only the parcel name may stand there' };
  const refused = h.record(fix(address));
  assert.match(shown(refused), /findings entry 1 is a secret in an address, and the item has no closed form .* or write where: new-place, an item of its own/);
  write(h.tree, spec, formed(read(h.tree, spec)));
  commit(h.tree, 'its closed form');
  h.sent();
  assert.match(shown(h.record(fix({ ...address, fix: 'leave the key out' }))), /findings entry 1 is a secret in an address, and its fix names no line of Allowed in the closed form: .* Allowed holds parcel name/);
  assert.equal(h.record(fix(address)).code, 2, 'recorded');
  assert.match(git(h.tree, ['log', '-1', '--format=%s']), /review/);
  const old = host([], { state: STATE });
  old.sent();
  assert.equal(old.record(fix({ where: 'address', fix: 'leave the key out' })).code, 2, 'an intent planned before the rules is asked for neither');
});

test('a finding put after the release keeps its ground, and its review reads on with it', () => {
  const h = host();
  h.sent();
  assert.equal(h.record(fix({ ground: 'secret', where: 'new-place' })).code, 2);
  write(h.tree, '.specs-inferno/standards/defer-findings.yaml', 'severities: [major]\n');
  write(h.tree, `${DIR}/after-release.md`, 'src/a.ts:1 is for the next plan\n');
  commit(h.tree, 'after the release');
  const { deferFinding } = require('./state-defer-finding.cjs');
  deferFinding({ file: path.join(h.tree, '.specs-inferno/state.yaml'), intent: 'alpha', entry: 1, to: 'after-release.md', reason: 'the user put it after the release' });
  const [kept] = lib.parseYaml(read(h.tree, REVIEW)).deferred;
  assert.deepEqual([kept.ground, kept.where], ['secret', 'new-place']);
  if (git(h.tree, ['status', '--porcelain']) !== '') commit(h.tree, 'deferred');
  assert.match(h.sent().out, /^intent review clean for the current tree/);
});

test('an archived intent keeps its rules and its notes, also where the live ledger holds no intent any more', () => {
  const h = host([note()]);
  const state = read(h.tree, '.specs-inferno/state.yaml');
  const archived = () => {
    git(h.tree, ['add', '-A']);
    git(h.tree, ['commit', '-qm', 'archived']);
    return h.at(['review', '--intent', 'alpha']).out;
  };
  write(h.tree, '.specs-inferno/archive/state.yaml', state.slice(state.indexOf('intents:')));
  fs.mkdirSync(path.join(h.tree, '.specs-inferno/archive/intents'), { recursive: true });
  git(h.tree, ['mv', DIR, '.specs-inferno/archive/intents/alpha']);
  for (const live of ['project:\n  name: demo\nintents:\n', 'project:\n  name: demo\nintents: []\n']) {
    write(h.tree, '.specs-inferno/state.yaml', live);
    assert.equal(rulesFor(h.tree, 'alpha'), '0.1.86', live);
  }
  write(h.tree, '.specs-inferno/state.yaml', 'project:\n  name: demo\nintents:\n');
  const out = archived();
  assert.match(out, /^ {2}ground of every blocker and major/m);
  assert.match(out, /^ {2}note a-one:N1 low /m);
  fs.rmSync(path.join(h.tree, '.specs-inferno/archive/state.yaml'));
  assert.equal(rulesFor(h.tree, 'alpha'), 'old');
});

test('an intent planned before the rules is reviewed as it was', () => {
  const h = host([], { state: STATE, config: LATER_CONFIG });
  // A folder of the host's own under that name is none of ours.
  write(h.tree, NOTES, 'a page about gift cards\n');
  commit(h.tree, 'a page');
  assert.doesNotMatch(h.sent().out, /^ {2}(?:ground|note|answer) /m);
  refused(h.record(STRUCK), /unknown key notes: an intent review holds verdict, criteria, findings, scanner, mutants, pins, moved, withdrawn, deferred only/);
  const clean = h.record('verdict: clean\n');
  assert.equal(clean.code, 0, shown(clean));
  assert.match(h.sent().out, /intent review clean for the current tree/);
  write(h.tree, 'src/a.ts', 'export const a = 5;\n');
  commit(h.tree, 'more work');
  h.sent();
  const result = h.record(fix());
  assert.equal(result.code, 2, shown(result));
  assert.match(result.out, /FIX a-one: SC-1/);
});
