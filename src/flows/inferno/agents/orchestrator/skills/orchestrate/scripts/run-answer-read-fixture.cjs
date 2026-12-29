'use strict';

// An intent whose item a puts tests of the base back under their skip beside a renamed one, with its proof, its reviews and its landing.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { fixture, write } = require('./run-attribution-fixture.cjs');
const { baseTree, onBase } = require('./run-fold-fixture.cjs');

const [CART, LIST, SHOP] = ['web/cart.test.js', 'web/list.test.js', 'web/shop.js'];
const DUTCH = 'the Dutch list';
const NAME = `${CART}: ${DUTCH}`;
const WHY = 'one step less, which the shop does itself';
const PLAIN = "test('plain', () => { plain(); });";
const text = (...rows) => `${rows.join('\n')}\n`;
const over = (head, ...rows) => [`${head} => {`, ...rows.map((row) => `  ${row}`), '});'];
const back = (...rows) => over(`test.skip('${DUTCH}', ()`, ...rows);
const answering = (because = WHY, name = NAME) => ['--put-back', name, '--because', because];
const [CONTRACT, QUALITY] = ['.specs-inferno/intents/alpha/reviews/a.yaml', '.specs-inferno/intents/alpha/reviews/quality/a.yaml'];
const finding = (key, value, file, severity) => `findings:\n  - ${key}: ${value}\n${key === 'id' ? '    check: correctness\n' : ''}    file: ${file}\n    line: 1\n` +
  `    evidence: the name says sells\n    fix: name it sells two\n    severity: ${severity}\n`;

/**
 * Item a beside item b, which has `doc/`, with `check` as its check, `kind` in the ledger and `config` after the host's base branch.
 * `works` leaves the renamed test, in a file of its own with `apart`, and the one put back, and commits nothing.
 */
function atWork(t, { apart = false, check = 'node -e "0"', kind = 'behavior', config = 'verification:\n  integrate:\n    - node -e "0"\n' } = {}) {
  const f = fixture(t, { a: { editable: ['web/'], check }, b: { editable: ['doc/'], check: 'node -e "0"' } });
  const state = path.join(f.root, '.specs-inferno/state.yaml');
  f.write('.specs-inferno/state.yaml', fs.readFileSync(state, 'utf8').replaceAll('        status: pending\n', `        status: pending\n        kind: ${kind}\n`));
  f.write('.specs-inferno/config.yaml', `delivery:\n  base_branch: main\n${config}`);
  f.write('.specs-inferno/intents/alpha/brief.md', '# Intent: Alpha\n');
  f.land('.specs-inferno');
  /** The base gets `files`, and the intent takes them in, by a merge with the flags `how`. */
  const moved = (files, ...how) => {
    for (const [file, body] of Object.entries(files)) write(baseTree(f), file, body);
    onBase(f, 'add', '-A');
    onBase(f, 'commit', '-qm', 'the base moved');
    f.git('merge', '-q', '--no-edit', ...how, 'main');
  };
  const w = {
    f,
    moved,
    /** Item `id` leaves `files`, on a dispatch of its own. */
    leaves(files, id = 'a') {
      const dispatch = f.start('--item', id);
      for (const [file, body] of Object.entries(files)) f.write(file, body);
      f.accepted(dispatch, Object.keys(files));
    },
    lands(id = 'a') {
      f.git('add', id === 'a' ? 'web' : 'doc');
      f.git('commit', '-qm', `item ${id}`, '-m', `Item: ${id}`);
    },
    works: () => {
      const sells = over("test('sells two', ()", 'opens(shop);');
      w.leaves({ [CART]: text(...(apart ? [] : sells), PLAIN, ...back('reads(desk);')), ...(apart ? { [LIST]: text(...sells) } : {}) });
    },
    /** The file of the run's cache whose path ends with `end`. */
    cached: (...end) => path.join(f.cache, fs.readdirSync(f.cache, { recursive: true }).find((file) => file.endsWith(path.join(...end)))),
    say: (step, ...args) => f.human(step, ...args, '--tree', f.root),
    verify: (...args) => w.say('verify-item', 'a', ...args),
    review: (id = 'a', ...args) => w.say('review', '--item', id, ...args),
    integrate: (...args) => w.say('integrate', ...(args.length > 0 ? args : ['--item', 'a'])),
    /** The readers of the review `print` write their files, each with the findings of its lens and the read line it was asked for; `lenses` says who does. */
    wrote(print, { files = [CART], contract = '', quality = '', lenses = ['contract', 'quality'], read = true } = {}) {
      const at = print.out.indexOf('dispatch specsmd-inferno-reviewer-quality');
      const parts = { contract: print.out.slice(0, at < 0 ? undefined : at), quality: at < 0 ? '' : print.out.slice(at) };
      for (const lens of lenses) {
        const [asked] = [...parts[lens].matchAll(/into the file/g)].length > 0 && read ? [/write (read: \S+) into the file/.exec(parts[lens])[1]] : [''];
        const more = lens === 'contract' ? contract : quality;
        f.write(lens === 'contract' ? CONTRACT : QUALITY, `item: a\nverdict: ${more ? 'fix' : 'clean'}\nfiles: [${files.join(', ')}]\n${asked ? `${asked}\n` : ''}${more}`);
      }
    },
    round: 0,
    /** The record of what the readers wrote, under ids of its own. */
    record(...args) {
      w.round += 1;
      return w.review('a', '--reviewer', `reader-${w.round}`, ...(fs.existsSync(path.join(f.root, QUALITY)) ? ['--quality-reviewer', `quality-${w.round}`] : []), ...args);
    },
    reviewed(more) {
      const print = w.review();
      w.wrote(print, more);
      return w.record();
    },
  };
  moved({ [CART]: text(PLAIN, ...back('read();')) });
  const sells = over("test('sells', ()", 'opens(shop);', 'waits(1);');
  f.write(CART, text(...(apart ? [] : sells), PLAIN));
  if (apart) f.write(LIST, text(...sells));
  f.write(SHOP, 'module.exports = 1;\n');
  f.land('web');
  return w;
}

/** How many readers the review print `out` gives an answer, `because` in its words. */
const given = ({ out }, because = WHY) => out.split('\n').filter((line) => line.includes(`not proven but answered: "${because}"`)).length;

/** What a step says of the item while a lens was not given the answer. */
const HELD = `its proof holds an answer for "${NAME}" that no recorded review of`;
const BOTH = `${HELD} the contract lens and the quality lens was given`;
/** `result`, which exits with `code` and says `said`. */
const exits = (result, code, said) => {
  assert.equal(result.code, code, result.out);
  if (said) assert.ok(result.out.includes(said), `${said}: ${result.out}`);
  return result;
};
const LANDS = 'review a clean, recorded at';

/** integrate refuses item a and prints the call of the review, and the review gives both readers the answer. */
function owed(w, said = BOTH) {
  const refused = exits(w.integrate(), 3, 'ITEM_REVIEW_OWED');
  assert.match(refused.out, new RegExp(`a: its proof holds an answer for .*, run .*run\\.cjs review --item a`));
  const print = exits(w.review(), 3, `review owed for a: ${said}`);
  assert.equal(given(print), 2, print.out);
  exits(w.integrate(), 3, said);
  return print;
}

module.exports = {
  BOTH, HELD, LANDS, exits, owed,
  CART, CONTRACT, DUTCH, LIST, NAME, PLAIN, QUALITY, SHOP, WHY, answering, atWork, back, finding, given, over, text };
