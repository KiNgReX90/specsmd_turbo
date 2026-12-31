'use strict';

/**
 * Whether what a file names is still what it was in a state (run-test-went.cjs): `same`, or one that says it in other `words` and does
 * all that it did. A function that takes away or steps over what it hands back (run-test-overs.cjs), that may skip or fail its test now,
 * or that calls what is not seen here is neither, nor is one that takes something of another file than it did. What that names in turn
 * counts with it.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { askedBy, asOften, givenIn, grown, lessens, within } = require('./run-test-often.cjs');
const { givenOver, says, stepsOver } = require('./run-test-overs.cjs');
const { hands, held, heldIn, isValue, opens, saidBy, stepsOf, wordsOf } = require('./run-test-states.cjs');
const { calledBy, SKIPS } = require('./run-test-steps.cjs');
const { codeOf, pairsOf } = require('./run-test-tokens.cjs');

const NONE = [];
/** Whether `was` is the step `now`, which waits for no more than that did. */
const alike = (was, now) => was.key === now.key && within(now.waits, was.waits);

/** Tells it over the states of an item's tree, as `statesOver` gives them, of which the item changed `files`. */
function stillOver({ load, filesBy, isProduct, sayingAt, fileAt, ownAt, takesAt }, files) {
  const [stills, tells, holds, sames, saids] = [new Map(), new Map(), new Map(), new Map(), new WeakMap()];

  /**
   * What `file` names `name` is beside what it was in a state: the `same`, one that calls as often what that did and does all else,
   * `words`, or null, also where it may skip or fail its test now, or calls what is not seen here, but where `near` is set and that is said in brackets.
   * Where it is `asked` for, by a condition or a loop, it takes nothing away either.
   */
  const madeAs = (state, file, name, { near, asked } = {}) => {
    const [then, now] = [state, ''].map((each) => (ownAt(each, file).get(name) || []).filter((step) => !hands(step)));
    const less = then.filter((step) => !opens(step, now) && !now.some((each) => alike(step, each)));
    const more = now.filter((step) => !then.some((each) => alike(step, each)));
    const said = new Set(then.flatMap(wordsOf));
    const seen = (call) => said.has(call) || call in globalThis || ownAt('', file).has(call) || takesAt('', file).has(call);
    const inBrackets = ({ said: tokens, calls }, name) => calls.every((call) => call.name !== name || call.text === null || [...pairsOf(tokens)].some(([open, end]) => open < call.at && call.at < end));
    const often = new Map();
    const callsStill = (call) => held(often, call, () => asOften(then, now, call, true, undefined, load));
    // It may hand back more beside what it did.
    const does = (step) => (step.calls.length > 0 && step.calls.every((call) => callsStill(call.name))) || more.some((each) => grown(step, each));
    // What gives `own` something in the file, or nothing where that is said by more than `name`, or by a test.
    const startOf = (own) => {
      const others = [...ownAt('', file)].flatMap(([by, steps]) => (by === name || by === own ? [] : steps)).concat(fileAt('', file).tests.flatMap(stepsOf));
      return others.some((step) => says(step, own)) ? NONE : ownAt('', file).get(own) || NONE;
    };
    if (stepsOver(then, now, said, startOf) || givenOver(...[state, ''].map((each) => ownAt(each, file).get('') || NONE), name)) return null;
    if (more.some((step) => SKIPS.test(codeOf(step.said)) || (near && asked && lessens(step, said)) || !calledBy(step).every((call) => seen(call) || (near && inBrackets(step, call)))) || !less.every(does)) return null;
    return { how: less.length + more.length === 0 ? 'same' : 'words', words: [...said, ...more.flatMap(wordsOf)] };
  };
  /** The same of what `file` names `name`, of all that names in turn, also in other files, and of what those run by themselves: `same`, `words` or null. */
  const stillAt = (state, file) => heldIn(tells, state, file, () => (name, made) => {
    // One that a test makes for itself is none of the file.
    if (made?.was && !(fileAt(state, file).keys.has(made.was) && fileAt('', file).keys.has(made.now))) return null;
    return stillOf(state, file, name, made);
  });
  const stillOf = (state, file, name, made = {}) => held(stills, `${state}:${file}:${name}:${made.near}:${made.asked}`, () => {
    const open = new Map();
    const add = (by, each) => open.set(`${by}\n${each}`, [by, each]);
    [name, ''].forEach((each) => add(file, each));
    let how = 'same';
    for (const [by, each] of open.values()) {
      const [was, takes] = [state, ''].map((when) => takesAt(when, by).get(each) || []);
      if (was.length > 0 && takes.length > 0 && JSON.stringify(was) !== JSON.stringify(takes)) return null;
      for (const { spec, own } of takes) for (const other of filesBy(spec, by)) [own, ''].forEach((one) => add(other, one));
      const is = madeAs(state, by, each, made);
      if (is === null) return null;
      if (is.how === 'words') how = is.how;
      for (const word of is.words) if (ownAt(state, by).has(word) || ownAt('', by).has(word) || takesAt('', by).has(word)) add(by, word);
    }
    return how;
  });
  /** The files that a file takes a name of now, none where it gives that itself. */
  const homesOf = (file, name) => (ownAt('', file).has(name) ? [] : (takesAt('', file).get(name) || []).flatMap(({ spec }) => filesBy(spec, file)));
  /** The same for a step that is said in the words it had: what it asks of the product is what it tests, and is the reviewer's to see. */
  const heldAt = (state, file) => heldIn(holds, state, file, () => (name, made) => {
    const homes = homesOf(file, name);
    return homes.length > 0 && homes.every(isProduct) ? 'same' : stillAt(state, file)(name, made);
  });
  /**
   * The first of the steps `now` that the first of the files `homes` runs, which takes something of the others, and that does not surely
   * do what it calls as often as in a state, or null: a condition or a loop asks there, as one of the steps `then` did, for a name that
   * is another now, one of `more` or one that such a file gives something, but one of the product. A function may say it in other words,
   * and a value may not.
   */
  const turnedIn = (state, homes, then, now, more = []) => {
    const before = new Set(then.flatMap((step) => [...askedBy(step)]));
    const isSame = (file, name) => held(heldIn(sames, state, file, () => new Map()), name, () => {
      const how = [state, ''].some((each) => ownAt(each, file).has(name) || takesAt(each, file).has(name)) ? heldAt(state, file)(name) : 'same';
      return how === 'same' || (how === 'words' && !(ownAt('', file).get(name) || []).some((step) => isValue(step, name)));
    });
    return now.find((step) => [...askedBy(step)].some((name) => before.has(name) && (more.includes(name) || !homes.every((file) => isSame(file, name) || isProduct(file))))) || null;
  };
  /** The names that what `file` holds beside its tests, or takes of a file the item changed, gives something and did not in a state. */
  const anewAt = (state, file) => held(stills, `anew ${state}:${file}`, () => {
    const changed = files.filter((each) => [...takesAt('', file).values()].flat().some(({ spec }) => filesBy(spec, file).includes(each)));
    const [then, now] = [state, ''].map((each) => {
      const { read, parts } = fileAt(each, file);
      return [...parts.filter(({ taken }) => !taken).flatMap((part) => saidBy(read, part)), ...changed.flatMap((one) => sayingAt(each, one).says())];
    });
    const given = new Set(then.flatMap(givenIn));
    return new Set(now.flatMap(givenIn).filter((name) => !given.has(name)));
  });
  /** What gives a name of a file something in a state: another file, or itself. */
  const sourceAt = (state, file, name) => JSON.stringify(takesAt(state, file).get(name) || ownAt(state, file).has(name));
  /** Whether the steps `now` of a test or a function of `file` call by `name` what another file gives than in a state and does something else, or call it on what the file gives and the steps `then` did not say. */
  const fromAnew = (state, file, then, now, name) => {
    const [was, is] = [state, ''].map((each) => (takesAt(each, file).get(name) || []).flatMap(({ spec, own }) => filesBy(spec, file).flatMap((other) => ownAt(each, other).get(own) || [])).map(({ key }) => key).join('\n'));
    if (sourceAt(state, file, name) !== sourceAt('', file, name) && was !== is) return true;
    const said = held(saids, then, () => new Set(then.flatMap((step) => step.said)));
    const isNew = (token) => !said.has(token) && (ownAt('', file).has(token) || takesAt('', file).has(token));
    return now.some((step) => step.calls.some((call) => call.name === name && step.said[call.at - 1] === '.' && isNew(step.said[call.at - 2])));
  };
  return { stillAt, heldAt, turnedIn, anewAt, sourceAt, fromAnew };
}

module.exports = { stillOver };
