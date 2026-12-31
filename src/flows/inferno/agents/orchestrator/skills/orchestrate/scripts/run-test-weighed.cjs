'use strict';

/**
 * What an answer for a test put back under the base's skip (run-test-answer.cjs) asks beside what run-test-under.cjs weighs, of the states that
 * run-test-went.cjs reads:
 *
 *   helpers   the files, beside the test files, whose methods a call on a thing that shows no file may be, `page.close()`. The product has such
 *             methods for itself, so a file of it is none, but where the item put something there that the tests said, or what helps them
 *   goneOf    which of the tests told as gone are so for who compares them, and which of the places are told. A test whose title is no plain text is
 *             gone by its steps alone (run-test-gone.cjs), and the item may only have said one of those in other words. It runs on where as many are
 *             written so in its file as did, or in the one that the item made of that file, each behind no more than it stood. The product's code is no
 *             place of a lost step: the test put back runs it, and it says much that a test says too. But a step that the item put there is
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { OFF } = require('./run-test-calls.cjs');
const { moveSources } = require('./run-test-moves.cjs');
const { noMore } = require('./run-test-often.cjs');
const { held, stepsOf } = require('./run-test-states.cjs');

/**
 * Asks it over the `states` of an item's tree, by what run-test-went.cjs tells: the item's start, `from`, the fold `ranges` since, the `files` it changed and
 * `near`, those that hold code beside its test files, with `stillAt`, `allRan` and `cameBack`. `git` reads the tree.
 */
function weighedOver({ isOwnProduct, readAll, sayingAt, textAt, fileAt }, { git, from, ranges, files, near, stillAt, allRan, cameBack }) {
  const once = new Map();
  /** The item's start, and what each fold of the base brought. */
  const before = [from, ...ranges.map(({ tip }) => tip)];
  /** The files that the item changed, those of the product and the others. */
  const sides = () => held(once, 'sides', () => {
    const [product, others] = [true, false].map((is) => near.filter((file) => isOwnProduct(file) === is));
    if (product.length > 1) readAll(product, before);
    return { product, others };
  });
  /** By each file that the item made of another one, that one. */
  const sources = () => held(once, 'sources', () => moveSources(git, from, files));

  /** What a step says: its words, what those mean, and what it calls, each by its name and in its words. */
  const saysOf = ({ key, full, calls }) => [key, full, ...calls.flatMap(({ name, text }) => (text === null ? [name] : [name, text]))];
  const said = (state, some) => some.flatMap((file) => sayingAt(state, file).says());
  /** What the tests that ran said, and what helped them. */
  const tested = () => held(once, 'tested', () => new Set([...allRan(true).flatMap(({ one }) => stepsOf(one)), ...before.flatMap((state) => said(state, sides().others))].flatMap(saysOf)));
  /** What the product said before the item, in the files that the item changed or gave another name: what only went to another file was there. */
  const spoken = () => held(once, 'spoken', () => {
    const { product } = sides();
    const all = new Set([...product, ...product.map((file) => sources().get(file)).filter((file) => file && isOwnProduct(file))]);
    return new Set(before.flatMap((state) => said(state, [...all])).flatMap(saysOf));
  });
  /**
   * Whether a step of the product may be a lost one: it says what a test said and the product did not before the item, the step itself, a call in the same
   * words, or one by that name. What the product called for itself, `path.join`, it goes on calling.
   */
  const isPut = (step) => saysOf(step).some((each) => tested().has(each) && !spoken().has(each));
  /** Whether a step may be lost to where it stands `at`, by its file and line. */
  const isPlace = ({ at: { file, line } }) => {
    if (!isOwnProduct(file)) return true;
    const saying = sayingAt('', file);
    return near.includes(file) && saying.says().some((step) => saying.lineOf(step.from) === line && isPut(step));
  };
  const helpers = () => [...sides().others, ...sides().product.filter((file) => said('', [file]).some(isPut))];

  /** Where what stood in `file` at the item's start stands now: there, or in the file that the item made of it. */
  const movedTo = (file) => (textAt('', file) !== '' ? file : [...sources()].find(([, was]) => was === file)?.[0] ?? file);
  /** Whether a test of `live` runs on by its title as the code writes it. Which of two that are written alike went does not show, so there each has to have its own. */
  const runsOn = ({ file, title, path, state, open, row }) => {
    if (title !== null || row !== null) return false;
    const [then, free] = [(fileAt(state, file).by.get(path) || []).filter((one) => one.state < OFF), [...(fileAt('', movedTo(file)).by.get(path) || [])]];
    return then.some((one) => one.open === open) && then.every((was) => {
      // What skips it stands among its gates, a hook and a mark of its own as well.
      const at = free.findIndex((one) => noMore(one.gates, was.gates, stillAt(state, file)));
      return at >= 0 && free.splice(at, 1).length > 0;
    });
  };
  /**
   * Gives what `weighOver` of run-test-under.cjs `told` for the tests `live`, with those of them that are `gone`, `may`, the places of it where a lost step
   * may stand, and `rest`, how many tests beside those and the ones in `came` run on. One that runs on is told by a step of it where one came back, in
   * `came`, and a call by the rows of it that are gone.
   */
  const goneOf = (told, live) => {
    if (!told.came) return told;
    const nameOf = ({ file, path }) => JSON.stringify([file, path]);
    const on = live.filter(runsOn);
    const gone = live.filter((one) => !on.includes(one));
    const rest = new Set([...on, ...cameBack(Infinity).map(({ one }) => one).filter((one) => fileAt('', one.file).by.has(one.path))].map(nameOf));
    for (const one of [...gone, ...told.came.map((each) => each.one)]) rest.delete(nameOf(one));
    return { ...told, gone, may: told.may.filter(isPlace), rest: rest.size };
  };
  return { goneOf, helpers };
}

module.exports = { weighedOver };
