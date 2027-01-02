'use strict';

/**
 * Test fixtures for the lines of a closed set that wait on a run (run-owed-runs.cjs): the host of run-correction-fixture.cjs, whose
 * item prints the name on a parcel, with a check that is red unless each line of its `.expect` file stands in the code, the
 * hand-back that says which lines could not run, and the files of a clean first review.
 */

const assert = require('node:assert/strict');

const { OLD, QUALITY, REVIEW, parcel, shop } = require('./run-correction-fixture.cjs');
const { BREAKER, breaking } = require('./run-review-breaker-fixture.cjs');
const { CHECK } = require('./run-review-mutants-fixture.cjs');
const { RULES_READ } = require('./run-review-quality-fixture.cjs');
const { git, write } = require('./review-fixture.cjs');
const dispatch = require('./run-dispatch.cjs');
const { withMore } = require('./run-owed-list.cjs');

/** The code of a-one: what the two criteria print, and the two lines of its closed form that wait on a run. */
const CODE = `export const shown = 'name';
export const empty = 'unknown';
export const cut = 30;
export const upper = false;
`;
const HAS = 'checks/has.test.cjs';
const expects = (name) => `node ${HAS} checks/${name}.expect`;
const BUILT = {
  'src/a.ts': CODE,
  'checks/shown.expect': "src/a.ts shown = 'name'\n",
  'checks/empty.expect': "src/a.ts empty = 'unknown'\n",
  'checks/cut.expect': 'src/a.ts cut = 30\n',
  'checks/upper.expect': 'src/a.ts upper = false\n',
};
/** Two lines no test ran when the builder handed back: each with the break that its check has to be red on. */
const CUT = { item: 'a-one', says: 'a name of more than 30 letters is cut', file: 'src/a.ts', line: 3, find: 'cut = 30', replace: 'cut = 60', test: expects('cut') };
const UPPER = { item: 'a-one', says: 'a name keeps its capitals', file: 'src/a.ts', line: 4, find: 'upper = false', replace: 'upper = true', test: expects('upper') };
const owing = (...entries) => ['--owed-runs', JSON.stringify(entries)];

const EDITABLE = ['src/a.ts', 'src/a2.test.ts', 'src/b.ts', 'checks/**'];

/** The host with a-one built, and handed back with `owes`. `first` is that dispatch, with its `id`. */
function handedBack({ owes = [CUT, UPPER], built = {}, ...options } = {}) {
  const h = shop({ spec: { form: {} }, files: { [HAS]: CHECK }, editable: EDITABLE, ...options });
  const first = h.correct({ ...BUILT, ...built }, { accept: owes === null ? [] : owing(...owes) });
  return { ...h, first };
}

/** The same host of an old intent, whose accept takes no list, with one on its record all the same. */
function listedByHand() {
  const h = handedBack({ state: OLD, owes: null });
  within(h, (tree) => dispatch.saveDispatch(tree, withMore(dispatch.readRecord(tree, h.first.id), [CUT, UPPER])));
  return h;
}

const mutant = (criterion, says, line, find, replace, name) =>
  `  - criterion: ${criterion}\n    says: ${says}\n    file: src/a.ts\n    line: ${line}\n    find: "${find}"\n    replace: "${replace}"\n    test: ${expects(name)}\n`;
const MUTANTS = `mutants:\n${mutant(1, 'The page shows the name on', 1, "shown = 'name'", "shown = ''", 'shown')}${mutant(2, 'A parcel without a name shows', 2, "empty = 'unknown'", "empty = ''", 'empty')}`;
const TARGETS = ['criterion 1', 'criterion 2', 'edge 1', 'input carrier list'];

/** Write the files of a first review of a-one that found nothing; `contract`, `quality` and `breaker` are the bodies of those that did. */
function wrote(tree, { contract = `item: a-one\nverdict: clean\nfiles: [src/a.ts]\n${MUTANTS}`, quality = `item: a-one\nverdict: clean\nfiles: [src/a.ts]\n${RULES_READ}`, breaker = breaking({ targets: TARGETS }) } = {}) {
  write(tree, REVIEW, contract);
  write(tree, QUALITY, quality);
  if (breaker !== null) write(tree, BREAKER, breaker);
}

/** The flags of a record, the readers' ids of round `n`. */
const signed = (n = 1, lenses = ['reviewer', 'quality-reviewer', 'breaker']) => lenses.flatMap((lens) => [`--${lens}`, `${lens}-${n}`]);
/** The lines of a result that start with `words` behind their indent. */
const lines = (result, words) => result.out.split('\n').filter((line) => line.trimStart().startsWith(words));
const item = (h) => require('./run-lib.cjs').readLedger(h.tree).intents[0].items[0];
const status = (h) => git(h.tree, ['status', '--porcelain']);
const passed = (result, code = 0) => {
  assert.equal(result.code, code, result.all);
  return result;
};

/** `act` on the tree of the host `h`, with its cache. */
function within(h, act) {
  const kept = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = h.fixture.cache;
  try {
    return act(h.tree);
  } finally {
    if (kept === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = kept;
  }
}
const recordOf = (h, id = h.first.id) => within(h, (tree) => dispatch.readRecord(tree, id));
const lastOf = (h, id = 'a-one') => within(h, (tree) => dispatch.lastRecord(tree, 'alpha', id));

module.exports = { BREAKER, BUILT, CODE, CUT, EDITABLE, HAS, MUTANTS, QUALITY, REVIEW, TARGETS, UPPER, breaking, expects, handedBack, item, lastOf, lines, listedByHand, owing, parcel, passed, recordOf, shop, signed, status, within, wrote };
