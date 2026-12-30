'use strict';

/**
 * What an answer for a test that is put back under the base's skip is held against (run-test-answer.cjs): what stands under that very skip
 * and not in the base's own test there, and how the tests read that it is told with.
 *
 * A step that no test surely runs any more is muted where it stands there, and no answer opens that. Under the skip stands what its tests
 * say, their hooks and their tables with them, and what they run in turn, also in other files. What a running test surely runs as well is
 * not muted by it, but where that has a condition the skipped test may be the one that meets it. It is asked in the ways that
 * run-test-went.cjs asks it of all that may not run: in the very words of a step or in what they mean, by a name that is said less often
 * than it was, and by a part of it. A name that many tests drive tells of a step there only with a text like what that said and no running test
 * hands to it, or with a name that no running test gives it, which may stand for that: all else that is said by it is what each test drives, the
 * words of a check and of a role with it, and the reader of the answer is told of the step. A name there is followed to the values it may have, in
 * a loop, a list and another file, and where those do not show it may stand for each. What the base's own test has as well, as often, is the base's.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { readCode } = require('./run-test-calls.cjs');
const { LITERAL, eitherWay, followedOver, namesOf, tokensOf } = require('./run-test-followed.cjs');
const { mayOver, openIn } = require('./run-test-may.cjs');
const { isDone } = require('./run-test-often.cjs');
const { hiddenIn, meanOf, signsOf, toldIn } = require('./run-test-signs.cjs');
const { groupBy, held, idles, opens, saidBy, stepsOf, wordsOf } = require('./run-test-states.cjs');
const { saidIn, tokensIn } = require('./run-test-tokens.cjs');

const NONE = [];
/** What reads a number out of a text, or makes a text of it. */
const TURNS = /^(?:Number|parseInt|parseFloat|BigInt|String|\+)$/;
/** What a text calls that is read as code further on, `run('waits(1)')`. */
const inText = (tokens) => tokens.filter((token) => /^['`]/.test(token)).flatMap((token) => [...token.matchAll(/([\w$]+)\s*\(/g)].map(([, name]) => name));
/** What stands around a test and not before it: the head of a loop, of a condition or of a table. */
const AROUND = /[({]$/;
/** A step that says `tokens` as well, and by `names` also what it takes under another name: the row of a table is said by each step it is handed to. */
const withMore = (step, tokens, names = NONE) => (tokens.length + names.length === 0 ? step
  : { ...step, said: tokens.length === 0 ? step.said : [...step.said, ',', ...tokens], names: new Set([...step.names, ...wordsOf(saidIn(tokens)), ...names]) });

/**
 * Reads what stands under a skip, `now`, and in the tests of each of the `bases` that this is put back from: each a list of places, with a
 * `state`, a `file`, and `ranges`, where the tests and groups stand there. Gives, by what a view of run-test-went.cjs tells of the running
 * tests, what that asks of all that may not run, asked of this alone: `whereIs`, `named` and `inPart`, each the place or null.
 * `shared` tells whether more than one test calls a name as often as it did, and `apart` which signs none of those says with such a name.
 */
function underOver(states, { walk, valuesOf }, { shared, apart, sayers }, now, bases) {
  const { fileAt, sayingAt, takesAt } = states;
  const { mayBe, hiddenBy } = mayOver({ shared, apart, sayers });
  const [home] = now;
  /**
   * All that is said at a place: each step with its `text`, the `names` in it, those that show no value, `open`, and all such in what it means, `hides`, its
   * `place`, whether it surely is done, `done`, what it runs, `far`, and `near`, what no running test does, and `same`, what tells it from a step that is not the
   * same. `made` tells of a call by its text whether a running test makes it, and `ran` holds the functions, by their file and name, that those surely run.
   */
  const saidAt = (made, ran = new Set()) => ({ state, file, ranges }) => {
    const { read, tests, parts } = fileAt(state, file);
    const within = (at) => ranges.some(([from, to]) => from <= at && at <= to);
    const isAlone = ({ step, file: by, name }) => !(ran.has(`${by}\n${name}`) && isDone(step));
    const entry = (step, by, does, beside, around = NONE, seen = true) => {
      // `import { waits as land }`: `land(1)` says it.
      const heads = step.waits.filter((text) => AROUND.test(text));
      const taken = wordsOf(step).flatMap((name) => (takesAt(state, by).get(name) || NONE).map(({ own }) => own).filter((own) => own !== name));
      // `ALL.forEach((what) => waits(what))` is a loop in itself.
      const loops = [...around, ...heads, step.said.slice(0, step.said.lastIndexOf('=>') + 1).join(' ')];
      const values = step.said.some((token) => TURNS.test(token)) ? meanOf(step).filter((token) => LITERAL.test(token)) : [];
      const open = openIn(step).filter((name) => !valuesOf(state, by, name, loops, beside, values));
      const wider = withMore(step, [...around.flatMap(tokensOf), ...heads.flatMap(tokensOf).filter((token) => LITERAL.test(token)), ...values.flatMap(eitherWay)], [...taken, ...inText(step.said)]);
      // A call that a running test makes as well is not this one's, nor is what that runs.
      const names = new Set([...step.calls.filter(({ text }) => text === null || !does(text)).map(({ name }) => name), ...wider.names]);
      let all = null;
      const far = () => {
        const found = all ? NONE : walk(state, by, [step], does);
        all ??= { far: found.map((one) => one.step), near: found.filter(isAlone).map((one) => one.step) };
        return all;
      };
      const hides = namesOf(meanOf(step)).filter((name) => open.includes(name) || !step.said.includes(name));
      return { step: wider, open, hides, made: does, names, far, done: isDone(step), seen, text: opens(step, NONE) ? '' : ` ${step.key} ; ${step.full ?? step.key} `, place: () => ({ file: by, line: sayingAt(state, by).lineOf(step.from) }),
        same: JSON.stringify([by === file ? home.file : by, step.key, step.full, isDone(step), step.waits.map((text) => text.replace(/ changed$/, '')), around, values, open]) };
    };
    const own = [
      ...tests.filter(({ open }) => within(open)).flatMap((one) => {
        const around = [one.head.said.join(' '), ...one.gates.filter((text) => AROUND.test(text))];
        // What its function is given: `(t, card = waits(1)) => {`.
        const given = tokensIn(read, one.open + 1, Math.min(...one.steps.map(({ from }) => from), read.close.get(one.open)));
        const head = { ...saidIn(given), said: given, gives: NONE, waits: NONE, key: given.join(' '), from: one.open };
        return [...(one.head.tokens.size > 0 ? [[one.head, NONE]] : NONE), [head, NONE], ...stepsOf(one).map((step) => [step, stepsOf(one), around])];
      }),
      // What a group does by itself, and no test of it.
      ...parts.filter(({ from, names, taken }) => within(from) && names.length === 0 && !taken).flatMap((part) => saidBy(read, part)).map((step) => [step, NONE]),
    ];
    return [...own.map(([step, beside, around]) => entry(step, file, made, beside, around)),
      ...walk(state, file, own.map(([step]) => step), made).filter(isAlone).map(({ step, file: by, beside, far }) => entry(step, by, () => false, beside, NONE, !far))];
  };
  /** Two lists of what is said without what stands in both, each as often: what the base's own test runs in the same words is the base's. */
  const besides = (here, theirs) => {
    const left = groupBy(theirs, ({ same }) => same);
    const rest = here.filter(({ same }) => !left.get(same)?.pop());
    return { here: rest, theirs: [...left.values()].flat() };
  };
  /**
   * The place of the first that `tells` of a lost step, by the signs of it that it gives, for which a base has none that tells as much: each
   * stands for one, and one that may not be done for none that surely is.
   */
  const leftOf = (sides, tells) => {
    const telling = (some) => some.map((each) => ({ each, by: tells(each) })).filter(({ by }) => by !== null).sort((one, two) => two.by.length - one.by.length);
    for (const { here, theirs } of sides()) {
      const found = telling(here);
      const free = found.length > 0 ? telling(theirs).reverse() : NONE;
      for (const { each, by } of found) {
        const at = free.findIndex((other) => (other.each.done || !each.done) && by.every((sign) => other.by.includes(sign)));
        if (at < 0) return each.place();
        free.splice(at, 1);
      }
    }
    return null;
  };
  const all = new Map();
  return ({ surelyRun, sureIn, left }) => {
    const sides = held(all, surelyRun, () => {
      let found = null;
      const made = (text) => sureIn(home.file, 'texts', text);
      return () => {
        const here = found ? NONE : now.flatMap(saidAt(made, surelyRun()));
        found ??= bases.map((places) => besides(here, places.flatMap(saidAt(made))));
        return found;
      };
    });
    return {
      whereIs: (step, meant = false) => leftOf(sides, ({ text }) => ([meant ? step.full : step.key, step.full].some((each) => text.includes(` ${each} `)) ? NONE : null)),
      named: (step, names) => names.map((name) => {
        const tells = step && shared(name) ? mayBe(step, name) : () => true;
        return leftOf(sides, (each) => (each.names.has(name) && tells(each) ? NONE : null));
      }).find(Boolean) ?? null,
      inPart: (step, some, more) => {
        const went = apart(step, some, shared);
        return went.length === 0 ? null : leftOf(sides, (each) => toldIn(step, went, each, each.far(), () => left(step, went, more)) ?? hiddenIn(step, went, each.step, hiddenBy(each)));
      },
    };
  };
}

/** Whether the test `one` of a file `then` stands under a skip that is written as one that `each` of the file `now` stands under. */
const sameSkip = (then, one, now, each) => {
  const [was, is] = [[then, one], [now, each]].map(([read, { open }]) => read.skipsOver(open).filter(({ state }) => state === read.state[open]).map(({ state, value, when }) => JSON.stringify([state, when, value && read.raw.slice(...value).replace(/\s+/g, '')])));
  return was.some((skip) => is.includes(skip));
};

/** Weighs an answer over the `states` of an item's tree, by what run-test-went.cjs tells: `seen`, `comesBack`, `allRan`, `cameBack`, `shared`, `apart` and `likeOf`, and `near`, as `followedOver` takes it. */
function weighOver(states, { near, seen, comesBack, allRan, cameBack, shared, apart, sayers, likeOf }) {
  const { fileAt, isProduct } = states;
  const followed = followedOver(states, near);
  // How much was read for an answer: files a name was followed to, the steps there, and the weight of all texts.
  const loaded = () => ({ files: 0, steps: 0, ...states.load });
  const digests = new Map();
  /** What the test `one` of a state says and stands behind, `gates`, and what it runs beside the product, as one text. */
  const readOf = ({ one, state }, gates = one.gates) => held(digests, JSON.stringify([state, one.file, one.open, gates === one.gates]), () => {
    const steps = [one.head, ...stepsOf(one)];
    return JSON.stringify([one.state, gates, steps.map(({ key }) => key),
      followed.walk(state, one.file, steps).filter(({ file }) => file === one.file || !isProduct(file)).map(({ step: { key }, file }) => [file, key])]);
  });
  const testAt = ({ state, file, open }) => fileAt(state, file).tests.find((one) => one.open === open);
  /** Where a row that is gone stands under the skip that `viewOf` reads: what it says, with a name of a step it was handed to, or null. */
  const rowUnder = (row, viewOf) => {
    const tokens = tokensIn(readCode(row.path), 0, row.path.length);
    const one = testAt(row) ?? { file: row.file, gates: [], hooks: [], steps: [{ ...saidIn(NONE), said: NONE, gives: NONE, waits: NONE, key: '', full: '' }] };
    const steps = stepsOf(one).filter((step) => !idles(step)).map((step) => withMore(step, tokens));
    const went = [...signsOf({ said: tokens })];
    return steps.map((step) => viewOf(one).inPart(step, went, { then: steps })).find(Boolean) ?? null;
  };
  /**
   * What an answer for the skip that stands `now` where the `bases` have it is held against, as `underOver` takes those, with the tests and rows `live` that are gone
   * beside it: `stands`, the first step or row that stands there, with its `place` and its test, `one`, or else `came`, each test a step of which comes back, and
   * `read`, how the tests under the skip read, with `readsOf`, how those by a path in a file that are told as gone do, as they ran and as they stand now.
   */
  return ({ now, bases, live }) => {
    const under = underOver(states, followed, { shared, apart, sayers }, now, bases);
    const views = new Map();
    const viewOf = (one) => held(views, seen(one, true), () => ({ ...seen(one, true), ...under(seen(one, true)), less: new Map(), under: true }));
    const [{ file, ranges }] = now;
    const { read: text, tests } = fileAt('', file);
    // What stands before the test put back is no part of it: another test there may change.
    const mine = tests.filter(({ open }) => ranges.some(([from, to]) => from <= open && open <= to));
    /** Whether a test is one of those put back, in a state where it stood under that same skip already: what it did there it did as little as it does now. */
    const stood = ({ one, state }) => one.file === file && one.state !== 0 && mine.some((each) => each.path === one.path && sameSkip(fileAt(state, file).read, one, text, each));
    for (const { one, state } of allRan()) {
      if (stood({ one, state })) continue;
      const back = comesBack({ one, state }, viewOf(one));
      if (back) return { stands: { ...back, one }, load: loaded() };
    }
    for (const row of live.filter((each) => each.row !== null)) {
      const place = rowUnder(row, viewOf);
      if (place) return { stands: { step: { key: row.path }, place, one: row }, load: loaded() };
    }
    const came = cameBack(Infinity);
    const read = mine.map((one) => [one.path, readOf({ one, state: '' }, one.gates.filter((text) => AROUND.test(text)))]);
    const every = [...live, ...came.map(({ one: { path, open, file: by }, state }) => ({ state, file: by, path, open }))];
    const readsOf = (by, path) => {
      const then = every.filter((each) => each.file === by && each.path === path).map((each) => ({ one: testAt(each), state: each.state })).filter(({ one }) => one);
      const left = new Set(then.flatMap(({ one }) => fileAt('', by).by.get(one.path) || likeOf(one)));
      return [then.map((each) => readOf(each)), [...left].map((one) => readOf({ one, state: '' }))].map((some) => [...new Set(some)].sort());
    };
    return { came, read, readsOf, load: loaded() };
  };
}

module.exports = { weighOver };
