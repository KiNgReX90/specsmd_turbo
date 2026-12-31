'use strict';

/**
 * What an answer for a test that is put back under the base's skip is held against (run-test-answer.cjs): what stands under that very skip
 * and not in the base's own test there, and how the tests read that it is told with.
 *
 * Under the skip stands what its tests say, their hooks and their tables with them, and what they run in turn, also in other files. A step that a test
 * lost (run-test-lost.cjs) is held against that, in two ways:
 *
 *   refused   the step stands there in its very words, or in what they mean where the value of each name in it shows, `stands`: no answer opens that
 *   told      a step there only may be it: it says a part of it, holds a name whose value does not show, says it of another thing, or nothing shows that
 *             it is run, or that the step is lost. The reader of the answer gets each such place once, `may`, with the tests that lost it
 *
 * What the base's own test has as well, as often, is the base's. A step in other words is asked for in the ways that run-test-went.cjs asks it of all
 * that may not run, by a name that is said less often than it was and by a part of it, and told as run-test-may.cjs says.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { createHash } = require('node:crypto');
const { readCode } = require('./run-test-calls.cjs');
const { LITERAL, eitherWay, followedOver, namesOf, tokensOf } = require('./run-test-followed.cjs');
const { MAY, NOT, SURE, turnsOf } = require('./run-test-behind.cjs');
const { doneOver } = require('./run-test-done.cjs');
const { bare, lostOver, mayBeSaid, placeIn } = require('./run-test-lost.cjs');
const { isAnother, mayOver, openIn } = require('./run-test-may.cjs');
const { bodyOf, callOf, headOf, isAsSaid, isOpen, isVeryLine, movedOver } = require('./run-test-moved.cjs');
const { isDone } = require('./run-test-often.cjs');
const { allOf, everIn, hiddenIn, inOrder, meanOf, signsOf, stepsBy, tellingIn, toldIn } = require('./run-test-signs.cjs');
const { groupBy, held, heldIn, idles, opens, saidBy, stepsOf, wordsOf } = require('./run-test-states.cjs');
const { counts, recalls, weigh } = require('./run-test-limit.cjs');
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

/** What names a test to the reader of an answer: its `title`, or that as its code writes it, `written`, where it is no plain text, and its `row` of a table. */
const nameOf = ({ file, title, path, row = null, stood = {} }) => ({
  file, title, ...(title === null && { written: stood.written ?? (row === null ? JSON.parse(path).at(-1) : path) }), ...(row !== null && { row: stood.row ?? path }),
});
/** What skips a test by the runner itself. */
const SKIP = /(?:^| )(?:skip|fixme|todo|skipIf|runIf)(?: |$)/;
/** Whether an entry of what a test does says the lost one, `was`: in its words, each name that has a value there read as that, or in what those mean. */
const saysIt = (each, was) => each.full === was.full || each.words.some((text) => was.words.some((form) => placeIn(text, form) >= 0));
/**
 * The `states` with one list for the steps that say the same in many of them, where a commit changed what stands beside them: what is told of such a step
 * is told once. That holds for what `ownAt` gives a name, and for what `asOne` is given of a test. Those of now stay their own, since their lines are told.
 */
function alikeOver(states) {
  const [owns, lists] = [new Map(), new Map()];
  const asOne = (state, file, name, steps) => {
    if (steps.length === 0) return steps;
    const text = JSON.stringify([file, name, steps.map(({ from, mean, names, tokens, ...step }) => step)]);
    const one = held(lists, createHash('sha1').update(text).digest('hex'), () => steps);
    return state === '' ? steps : one;
  };
  const ownAt = (state, file) => heldIn(owns, state, file, () => {
    if (state !== '') ownAt('', file);
    return new Map([...states.ownAt(state, file)].map(([name, steps]) => [name, asOne(state, file, name, steps)]));
  });
  return { ...states, ownAt, asOne };
}

/**
 * Reads what stands under a skip, `now`, and in the tests of each of the `bases` that this is put back from: each a list of places, with a
 * `state`, a `file`, and `ranges`, where the tests and groups stand there. Gives `says`, where that says a lost step, and, by what a view of
 * run-test-went.cjs tells of the running tests, `like`, what that asks of all that may not run, asked of this alone: `named` and `inPart`,
 * which hand each place to `tell`. `shared` tells whether more than one test calls a name as often as it did, and `apart` which signs none of those
 * says with such a name.
 */
function underOver(states, { walk, leads, valuesOf }, { callsIn, doneIn, paramsAt, lineOf }, { hinders, isDoneNow }, { shared, apart, sayers }, now, bases) {
  const { load, fileAt, takesAt } = states;
  const { mayBe, hiddenBy } = mayOver({ shared, apart, sayers });
  const [home] = now;
  const [ways, numbers, texts, stood, views] = Array.from({ length: 5 }, () => new Map());
  /** The steps of each test at a place, with what stands around it, and those that a group there does by itself. */
  const heldAt = (place) => held(stood, place, () => {
    const { state, file, ranges } = place;
    const { read, tests, parts } = fileAt(state, file);
    const within = (at) => ranges.some(([from, to]) => from <= at && at <= to);
    return [...tests.filter(({ open }) => within(open)).map((one) => {
      // What its function is given: `(t, card = waits(1)) => {`.
      const given = tokensIn(read, one.open + 1, Math.min(...one.steps.map(({ from }) => from), read.close.get(one.open)));
      const head = { ...saidIn(given), said: given, gives: NONE, waits: NONE, key: given.join(' '), from: one.open };
      return { one, heads: one.head.tokens.size > 0 ? [one.head, head] : [head], steps: stepsOf(one) };
    }),
    // What a group does by itself, and no test of it.
    { one: null, heads: parts.filter(({ from, names, taken }) => within(from) && names.length === 0 && !taken).flatMap((part) => saidBy(read, part)), steps: NONE }];
  });
  /** What may keep an entry from being done, but the skip that the tests here stand under. */
  const inWay = ({ step, key, behind }) => {
    const some = held(ways, behind, () => [...new Set(behind.all().filter((each) => !SKIP.test(each.text) && hinders(each) !== NOT).map(({ text }) => bare(text)))]);
    return isDone({ ...step, waits: NONE }) || some.includes(key) ? some : [...some, key];
  };
  /** All that stands in the way of an entry, each text once and by a number: many stand behind the same, and there is much of it. */
  const behindOf = ({ behind }) => held(numbers, behind, () => [...new Set(behind.all().map(({ text }) => held(texts, bare(text), () => texts.size)))].sort((one, two) => one - two).join(' '));
  /** What is done at a place, each step with its values, as run-test-done.cjs gives it: by the files of its state, or of another one. */
  const doneAt = (place, state = place.state) => heldAt(place).flatMap(({ one, heads, steps }) => {
    const { file } = place;
    const [cells, called] = [new Map(), new Map()];
    const run = [...doneIn(state, file, heads, { all: true, cells }), ...(one ? doneIn(state, file, steps, { gates: one.gates, params: paramsAt(place.state, one), all: true, cells }) : NONE)];
    return run.map((entry) => ({
      ...entry, by: inWay(entry), place: () => lineOf(entry, state), calls: () => held(called, entry, () => callsIn(run, cells, entry)),
      same: JSON.stringify([entry.file === file ? home.file : entry.file, entry.key, entry.full, behindOf(entry)]),
    }));
  });
  /** What of such an entry does not hang on the tests that it is held against: each view of the place has it in common. */
  const viewOf = (step, state, by, beside, around, file) => held(held(held(held(views, `${state}\n${by}\n${file}`, () => new Map()), step, () => new Map()), beside, () => new Map()), around.join('\n'), () => {
    // `import { waits as land }`: `land(1)` says it.
    const heads = step.waits.filter((text) => AROUND.test(text));
    const taken = wordsOf(step).flatMap((name) => (takesAt(state, by).get(name) || NONE).map(({ own }) => own).filter((own) => own !== name));
    // `ALL.forEach((what) => waits(what))` is a loop in itself.
    const loops = [...around, ...heads, step.said.slice(0, step.said.lastIndexOf('=>') + 1).join(' ')];
    const values = step.said.some((token) => TURNS.test(token)) ? meanOf(step).filter((token) => LITERAL.test(token)) : [];
    const open = openIn(step).filter((name) => !valuesOf(state, by, name, loops, beside, values));
    const wider = withMore(step, [...around.flatMap(tokensOf), ...heads.flatMap(tokensOf).filter((token) => LITERAL.test(token)), ...values.flatMap(eitherWay)], [...taken, ...inText(step.said)]);
    const hides = namesOf(meanOf(step)).filter((name) => open.includes(name) || !step.said.includes(name));
    return { wider, open, hides, done: isDone(step), place: () => lineOf({ step, file: by }, state),
      same: JSON.stringify([by === file ? home.file : by, step.key, step.full, isDone(step), step.waits.map(bare), around, values, open]) };
  });
  /**
   * All that is said at a place: each step with its `text`, the `names` in it, those that show no value, `open`, and all such in what it means, `hides`, its
   * `place`, whether it surely is done, `done`, what it runs, `far`, and `near`, what no running test does, and `same`, what tells it from a step that is not the
   * same. `made` tells of a call by its text whether a running test makes it, and `ran` holds the functions, by their file and name, that those surely run.
   */
  const saidAt = (made, ran = new Set()) => (at) => {
    const { state, file } = at;
    const isAlone = ({ step, file: by, name }) => !(ran.has(`${by}\n${name}`) && isDone(step));
    const entry = (step, by, does, beside, around = NONE, name = null) => {
      const { wider, ...view } = viewOf(step, state, by, beside, around, file);
      // A call that a running test makes as well is not this one's, nor is what that runs.
      const names = new Set([...step.calls.filter(({ text }) => text === null || !does(text)).map(({ name }) => name), ...wider.names]);
      let all = null;
      const far = () => {
        const found = all ? NONE : leads(state, by, [step], does);
        all ??= { far: allOf(found.map((one) => one.step)), near: allOf(found.filter(isAlone).map((one) => one.step)) };
        return all;
      };
      return { ...view, name, step: wider, base: step, made: does, names, far };
    };
    const own = heldAt(at).flatMap(({ one, heads, steps }) => {
      const around = one ? [one.head.said.join(' '), ...one.gates.filter((text) => AROUND.test(text))] : NONE;
      return [...heads.map((step) => [step, NONE]), ...steps.map((step) => [step, steps, around])];
    });
    return [...own.map(([step, beside, around]) => entry(step, file, made, beside, around)),
      ...walk(state, file, own.map(([step]) => step), made).filter(isAlone).map(({ step, file: by, name, beside }) => entry(step, by, () => false, beside, NONE, name ?? ''))];
  };
  /** Two lists of what is said without what stands in both, each as often: what the base's own test runs in the same words is the base's. */
  const besides = (here, theirs) => {
    const left = groupBy(theirs, ({ same }) => same);
    const rest = here.filter(({ same }) => !left.get(same)?.pop());
    return { here: rest, theirs: [...left.values()].flat() };
  };
  /**
   * Those that `tells` of a lost step, by the signs of it that it gives, for which a base has none that tells as much: each stands for one,
   * and one that may not be done for none that surely is. `among` gives those of a list that may tell anything, in its order: there is much of it.
   */
  const leftOf = (sides, among, tells, standsFor = (other, each) => other.done || !each.done) => {
    const telling = (some) => some.map((each) => ({ each, by: tells(each) })).filter(({ by }) => by !== null).sort((one, two) => two.by.length - one.by.length);
    return sides.flatMap((side) => {
      const here = among(side.here);
      weigh(load, here.length);
      const found = telling(here);
      const free = found.length > 0 ? telling(among(side.theirs)).reverse() : NONE;
      return found.filter(({ each, by }) => {
        const at = free.findIndex((other) => standsFor(other.each, each) && by.every((sign) => other.by.includes(sign)));
        if (at >= 0) free.splice(at, 1);
        return at < 0;
      }).map(({ each }) => each);
    });
  };
  const [all, asked, sayings, called, headed, moving, naming, tellings] = Array.from({ length: 8 }, () => new Map());
  /** Those of a list of what stands there by each of what `of` gives of them. */
  const groupedBy = (kept, some, of) => held(kept, some, () => {
    const by = new Map();
    for (const each of some) for (const one of new Set(of(each))) held(by, one, () => []).push(each);
    return by;
  });
  /** Those of it that may say the lost step `was` in its words, that say a name, and that may tell of the signs `went` of a lost step. */
  const wordingOf = (some, was) => inOrder(some, held(sayings, some, () => mayBeSaid(some))(was));
  const namingOf = (some, name) => groupedBy(naming, some, ({ names }) => names).get(name) || NONE;
  const tellingOf = (some, step, went) => held(tellings, some, () => tellingIn(some, hiddenBy, (many) => recalls(load, many)))(step, went);
  const hereOf = (key, read) => held(all, `here ${key}`, () => now.flatMap(read));
  const sidesOf = (key, read, theirs = read) => held(all, key, () => bases.map((places) => besides(hereOf(key, read), places.flatMap(theirs))));
  /** All that the tests there say themselves, whether or not the base's own say it too. */
  const ownOf = (key, read) => held(all, `own ${key}`, () => [{ here: hereOf(key, read).filter(({ name }) => name === null), theirs: NONE }]);
  /** What stands there and says the lost step `was`, and where `anew` is set, not what the base's own test does as well by the helpers of now. */
  const says = (was, anew = false) => held(held(all, `said ${anew}`, () => new Map()), was, () => {
    const sides = sidesOf(`done ${anew}`, (place) => doneAt(place), (place) => doneAt(place, anew ? '' : place.state));
    // Nearly no step has anything to do with what stands there.
    if (!sides.some(({ here }) => held(sayings, here, () => mayBeSaid(here))(was).length > 0)) return NONE;
    return leftOf(sides, (some) => wordingOf(some, was), (each) => (saysIt(each, was) ? NONE : null), (other, each) => other.by.every((text) => each.by.includes(text)));
  });
  /** What stands there and says it, also where the base's own test did. */
  const holds = (was) => held(held(all, 'holds', () => new Map()), was, () => wordingOf(hereOf('done false', (place) => doneAt(place)), was).filter((each) => saysIt(each, was)));
  /** What stands there in the words of the lost step `was` that a test said itself, and holds another value there: in a function that is handed that, or by other names. */
  const movingOf = (some, was) => groupedBy(moving, some, ({ step: { said } }) => [said.length, bodyOf(said).length]).get(was.step.said.length) || NONE;
  const movedOf = (was) => held(held(all, 'moved', () => new Map()), was, () => (was.name !== null ? NONE : leftOf(sidesOf('done false', (place) => doneAt(place)),
    (some) => movingOf(some, was), (each) => (isAsSaid(each, was.step) ? NONE : null), (other, each) => other.by.every((text) => each.by.includes(text)))));
  /** The same, also where the base's own test did. */
  const movedIn = (was) => held(held(all, 'moved in', () => new Map()), was, () => (was.name !== null ? NONE : movingOf(hereOf('done false', (place) => doneAt(place)), was).filter((each) => isAsSaid(each, was.step))));
  /**
   * What stands there and may be the lost step `was` that a list or a table gave its values: it says a name in the place of such a value, or a value where the
   * list shows none, unless a running test of the file `by` of that one does it. What a function does that those surely run, `surelyRun`, is told by its call,
   * but for that step itself in a loop of that function: its list may be another there.
   */
  const mayBeOf = (was, by, { surelyRun }, isWhole) => held(held(all, `open ${isWhole} ${by}`, () => new Map()), was, () => {
    const heads = was.behind.all();
    const [shown, hidden] = [heads.filter(({ rows }) => rows?.length > 0), heads.filter(({ text, rows }) => rows === null && turnsOf(text))];
    if (shown.length + hidden.length === 0) return NONE;
    const names = new Set(was.step.said.flatMap((token) => (/^`/.test(token) ? token.match(/[\w$]+/g) || NONE : [token])));
    const isBy = (lists) => lists.some(({ text }) => turnsOf(text)?.some((name) => names.has(name)));
    // By the name that the list gives it, or, in a function that is handed that, by a value of the list.
    const isGiven = (token) => isBy(shown) || shown.some(({ rows }) => rows.some((row) => [...row.values()].some((tokens) => tokens.includes(token))));
    const says = (text, form) => (shown.length > 0 && isOpen(text, form, isGiven)) || (hidden.length > 0 && isOpen(form, text) && !isDoneNow(by, text));
    const isApart = ({ step, file, name }) => name === null || !surelyRun().has(`${file}\n${name}`) || (file === was.file && step.key === was.step.key && isBy(heads));
    const sides = [...sidesOf('done false', (place) => doneAt(place)), ...(isWhole ? ownOf('done false', (place) => doneAt(place)) : NONE)];
    // Only what makes the same call may be it.
    const making = (kept, some, of) => was.words.flatMap((form) => groupedBy(kept, some, ({ words }) => words.map(of)).get(of(form)) || NONE);
    if (!sides.some(({ here }) => making(called, here, callOf).length > 0)) return NONE;
    return leftOf(sides, (some) => inOrder(some, making(headed, some, headOf)), (each) => (each.words.some((text) => was.words.some((form) => says(text, form))) && isApart(each) ? NONE : null));
  });
  /** What a running test may make as well of what is said there: each call by its text, and each function that this runs. */
  const alikeAt = () => held(all, 'alike', () => {
    const [texts, runs] = [new Set(), new Set()];
    for (const at of [...now, ...bases.flat()]) {
      const own = heldAt(at).flatMap(({ heads, steps }) => [...heads, ...steps]);
      for (const { text } of own.flatMap((step) => [...step.calls, ...saidIn(meanOf(step)).calls])) if (text !== null) texts.add(text);
      for (const { file, name } of walk(at.state, at.file, own)) runs.add(`${file}\n${name}`);
    }
    return { texts: [...texts], runs: [...runs] };
  });
  // The tests of most files make the same of it.
  const sidesBy = ({ surelyRun, sureIn }) => held(all, surelyRun, () => {
    const [{ texts, runs }, ran] = [alikeAt(), surelyRun()];
    const which = new Set(texts.filter((text) => sureIn(home.file, 'texts', text)));
    const does = (text) => which.has(text);
    const key = JSON.stringify([[...which], runs.filter((run) => ran.has(run))]);
    const [sides, own] = [sidesOf(key, saidAt(does, ran), saidAt(does)), ownOf(key, saidAt(does, ran))];
    return { sides, own, both: held(all, `both ${key}`, () => [...sides, ...own]) };
  });
  /** Whether `like` may tell anything of a lost `step`, whatever of it went: most of what a test does has nothing to do with what stands there. */
  const mayTell = ({ known, ...view }, step, isWhole = false) => {
    const { sides: beside, both } = sidesBy(view);
    const sides = isWhole ? both : beside;
    // What a running test says by itself is no name that a step is told by, but what it calls.
    const told = [...new Set([...step.calls.map(({ name }) => name), ...[...step.names].filter((name) => !known(step)(name))])];
    return held(held(asked, sides, () => new Map()), JSON.stringify([told, step.by, step.key, step.full, step.waits, step.head]), () => {
      const names = told.map((name) => [name, shared(name) ? mayBe(step, name) : () => true]);
      const signs = [...signsOf(step)];
      return sides.some(({ here }) => names.some(([name, may]) => namingOf(here, name).some(may))
        || tellingOf(here, step, signs).some((each) => everIn(step, each, each.far()) || hiddenIn(step, signs, each.step, hiddenBy(each))));
    });
  };
  const like = ({ left, ...view }, tell, isWhole = false) => {
    const { sides, own } = sidesBy(view);
    // Each place is told, so nothing is found that ends the asking.
    const ask = (step, among, tells) => {
      leftOf(sides, among, tells).forEach(tell);
      if (isWhole) leftOf(own, among, tells).filter((each) => !isAnother(step, each.base)).forEach(tell);
      return null;
    };
    return {
      whereIs: () => null,
      named: (step, names) => {
        for (const name of names) {
          const may = step && shared(name) ? mayBe(step, name) : () => true;
          ask(step, (some) => namingOf(some, name), (each) => (may(each) ? NONE : null));
        }
        return null;
      },
      inPart: (step, some, more) => {
        const went = apart(step, some, shared);
        // The same for each place that is asked, and most of what one costs.
        let still = null;
        const leftNow = () => (still ??= left(step, went, more));
        return went.length === 0 ? null : ask(step, (some) => tellingOf(some, step, went), (each) => toldIn(step, went, each, each.far(), leftNow) ?? hiddenIn(step, went, each.step, hiddenBy(each)));
      },
    };
  };
  return { says, holds, movedOf, movedIn, mayBeOf, like, mayTell };
}

/** Whether the test `one` of a file `then` stands under a skip that is written as one that `each` of the file `now` stands under. */
const sameSkip = (then, one, now, each) => {
  const [was, is] = [[then, one], [now, each]].map(([read, { open }]) => read.skipsOver(open).filter(({ state }) => state === read.state[open]).map(({ state, value, when }) => JSON.stringify([state, when, value && read.raw.slice(...value).replace(/\s+/g, '')])));
  return was.some((skip) => is.includes(skip));
};

/**
 * Weighs an answer over the states that it is to `read` of an item's tree, by what run-test-went.cjs tells: `seen`, `allRan`, `wholeOf`, `cameBack`,
 * `comesBack`, `shared`, `apart`, `sayers`, `likeOf`, `heirsOf`, `theirs`,
 * `heldAt`, `turnedIn` and `backIn`, where a step that is lost may have come back, and `near`, as `followedOver` takes it.
 */
function weighOver(read, { near, seen, allRan, wholeOf, cameBack, comesBack, backIn, theirs, likeOf, ...went }) {
  const states = alikeOver(read);
  const { load, endsAt, fileAt, testsAt } = states;
  const { walk: goes, ...others } = followedOver(states, near);
  const over = (weighs) => (...asked) => { const found = goes(...asked); weighs(load, found.length); return found; };
  const followed = { ...others, walk: over(weigh), leads: over(counts) };
  const done = doneOver(states, followed, wholeOf);
  const lost = lostOver(states, followed, done, { ...went, near });
  const { isAlone } = movedOver(states, done, lost);
  // How much was read for an answer: files a name was followed to, the steps there, and the weight of all texts.
  const loaded = () => ({ files: load.files ?? 0, steps: load.steps ?? 0, weight: Math.round(load.weight) });
  const [digests, bounds, beside, spots, led] = Array.from({ length: 5 }, () => new Map());
  /** What the test `one` of a state says and stands behind, `gates`, and what it runs beside the product, as one text. */
  const readOf = ({ one, state }, gates = one.gates) => held(digests, JSON.stringify([state, one.file, one.open, gates === one.gates]), () => {
    const steps = [one.head, ...stepsOf(one)];
    return JSON.stringify([one.state, gates, steps.map(({ key }) => key),
      followed.walk(state, one.file, steps).filter(({ file }) => file === one.file || !endsAt(file)).map(({ step: { key }, file }) => [file, key])]);
  });
  /**
   * Whether what stands at `found` under the skip, in the words of the lost entry `was` of a test, is that very step: one that the test says itself
   * is, and one of a helper where it stands there by itself, or where the call that led to it is said there too.
   */
  const isVery = (each, was, found) => {
    if (found.far) return false;
    if (was.name === null || found.name === null) return true;
    const calls = found.calls();
    return held(held(led, done.doneBy(each), () => new Map()), was, () => [...done.callsOf(each, was)]).some((text) => calls.has(text));
  };
  const testAt = ({ state, file, open }) => fileAt(state, file).tests.find((one) => one.open === open);
  /** The steps in whose place the lost entry `was` of a test may stand in other words: with the steps `then` beside it, and `nows`, each the steps in the place of those. */
  const askedOf = (each, was) => {
    const nows = lost.placeOf(each).some;
    if (was.name === null) return { step: boundOf(was), then: stepsOf(each.one), nows: nows.map(stepsOf) };
    const byIt = (some) => some.map((one) => besideOf({ one, state: '' }, was)).filter((steps) => steps.length > 0);
    // What a helper does since for the tests that run on is no loss of one that is gone.
    return { step: boundOf(was), then: besideOf(each, was), nows: nows.length > 0 ? byIt(nows) : byIt(fileAt('', each.one.file).tests.filter(({ state }) => state === 0)).slice(0, 1) };
  };
  /** An entry of what a test does as a step that says what it does there, with the values that its function is given. */
  const boundOf = (entry) => held(bounds, entry, () => ({ ...entry.step, ...saidIn(entry.tokens), by: `${entry.file}\n${entry.name}`, said: entry.tokens, key: entry.key, full: entry.full, mean: () => entry.mean }));
  /** What a test does by the function that does `was`, as such steps. */
  const besideOf = (each, { file, name }) => {
    const all = done.doneBy(each);
    return held(held(beside, all, () => groupBy(all.map(boundOf), (step) => step.by)), `${file}\n${name}`, () => NONE);
  };
  /** Hands to `tell` what stands under the skip that `under` reads where a row that is gone may stand: what it says, with a name of a step it was handed to. */
  const rowUnder = (row, under, tell) => {
    const tokens = tokensIn(readCode(row.path), 0, row.path.length);
    const one = testAt(row) ?? { file: row.file, gates: [], hooks: [], steps: [{ ...saidIn(NONE), said: NONE, gives: NONE, waits: NONE, key: '', full: '' }] };
    const steps = stepsOf(one).filter((step) => !idles(step)).map((step) => withMore(step, tokens));
    const { inPart } = under.like(seen(one, true), tell);
    steps.forEach((step) => inPart(step, [...signsOf({ said: tokens })], { then: steps }));
  };
  /** The lost entries of the table test of a row that is gone which that row gave its values. */
  const rowIn = (row) => {
    const one = testAt(row);
    const values = tokensIn(readCode(row.path), 0, row.path.length).filter((token) => LITERAL.test(token));
    return one ? lost.lostBy({ one, state: row.state }).filter(({ was, isLost }) => was.given.size > 0 && [...was.given.values()].flat().every((token) => !LITERAL.test(token) || values.includes(token))) : NONE;
  };
  /**
   * What an answer for the skip that stands `now` where the `bases` have it is held against, as `underOver` takes those, with the tests and rows `live` that are gone
   * beside it: `stands`, the first lost step or row that surely stands there, with its `place` and its test, `one`, or else `came`, each test a lost step of which came
   * back where it may not run, `rest`, how many more run on by their name that were read so and lost nothing, `may`, each place there where a step only may be a lost
   * one, with that `step` and the `tests`, first those that a test surely `lost`, though others do it or the base's own test says it there, and `read`, how the
   * tests under the skip read, with `readsOf`, how those by a path in a file that are told as gone do, as they ran and as they stand now.
   */
  return ({ now, bases, live }) => {
    const under = underOver(states, followed, done, lost, went, now, bases);
    const [{ file, ranges }] = now;
    const { read: text, tests } = fileAt('', file);
    // What stands before the test put back is no part of it: another test there may change.
    const mine = tests.filter(({ open }) => ranges.some(([from, to]) => from <= open && open <= to));
    /** Whether a test is one of those put back, in a state where it stood under that same skip already: what it did there it did as little as it does now. */
    const stood = ({ one, state }) => one.file === file && one.state !== 0 && mine.some((each) => each.path === one.path && sameSkip(fileAt(state, file).read, one, text, each));
    const told = { lost: new Map(), very: new Map(), may: new Map() };
    const has = (some, named) => some.some((other) => ['file', 'title', 'written', 'row'].every((key) => other[key] === named[key]));
    /** Tells of a place that it is a step that the test or the row `one` surely `lost`, that it says one in its `very` words that this may have lost, or that it only `may`. */
    const tellOf = (one, kind = 'may') => (each) => {
      const at = each.place();
      const { tests: some } = held(told[kind], `${at.file}\n${at.line}`, () => ({ at, step: each.step.key, tests: [], ...(kind !== 'may' && { [kind]: true }) }));
      const named = nameOf(one);
      if (!has(some, named)) some.push(named);
    };
    const byRow = new Map();
    /** Names a step that a test lost, by what it does there: one that a row gave its values is told of that, and not of its table. */
    const lineIn = ({ file: by, path }, was) => JSON.stringify([by, path, was.file, was.name, was.key]);
    for (const row of live.filter((each) => each.row !== null)) {
      for (const { was, isLost, sure } of rowIn(row)) {
        held(byRow, lineIn(testAt(row), was), () => []).push({ row, isLost });
        const there = under.says(was);
        if (there.length === 0 || !isLost()) continue;
        const place = there.find((found) => isVery({ one: testAt(row), state: row.state }, was, found));
        if (place && sure() === SURE) return { stands: { step: { key: row.path }, place: place.place(), one: row }, load: loaded() };
        there.forEach(tellOf(row));
      }
      rowUnder(row, under, tellOf(row));
    }
    // One that stands so now lost nothing.
    const still = new Set(testsAt('').filter((one) => fileAt('', one.file).by.get(one.path).length === 1).map((one) => wholeOf({ one, state: '' })));
    for (const each of allRan(true).filter((one) => !still.has(wholeOf(one)) && !stood(one))) {
      const { one, state } = each;
      const back = [];
      for (const { was, stays, isLost, gone, sure, fewer, isKept, isOther, isShut } of lost.lostBy(each)) {
        if (stays()) continue;
        const all = under.says(was);
        // Of the test put back itself, what the base's own test says is no lost step.
        const isPutBack = one.file === file && mine.some(({ path }) => path === one.path);
        // What a running test said itself is told there too where the base's own test says it: that may have been said so in both.
        const isWhole = was.name === null && !isPutBack;
        const open = all.length > 0 || lost.placeOf(each).some.length === 0 ? NONE : under.mayBeOf(was, one.file, seen(one, true), isWhole);
        const mayTell = () => under.mayTell(seen(one, true), boundOf(was), isWhole);
        // Whether it is lost is asked only of what has to do with what stands there.
        const old = all.length > 0 || isPutBack ? NONE : under.holds(was);
        const isThere = (found) => isVery(each, was, found) && !lost.isBehindSame(each, was, found);
        const [moved, based] = all.length > 0 || isPutBack ? [NONE, NONE] : [under.movedOf(was), under.movedIn(was)].map((some) => some.filter(isThere));
        if (all.length + open.length + old.length + moved.length + based.length === 0 && !mayTell()) continue;
        if (!isLost()) {
          // The test put back may be the one that says it by itself still.
          if (!isPutBack && isOther()) [...all, ...old].filter(({ name }) => name === null).forEach(tellOf(one));
          continue;
        }
        const by = byRow.get(lineIn(one, was))?.findLast((each) => each.isLost())?.row ?? one;
        const there = all.filter((found) => !lost.isBehindSame(each, was, found));
        // What a test put back did by a helper is that helper's own change where the base's test does it so too by now, and is told where no running test does it.
        if (there.length > 0 && was.name !== null && isPutBack && under.says(was, true).length === 0) {
          if (!seen(one, true).surelyRun().has(`${was.file}\n${was.name}`)) there.forEach(tellOf(by));
          continue;
        }
        const place = there.find((found) => isVery(each, was, found));
        const stands = (at, more) => ({ stands: { step: { key: was.key }, place: at.place(), one: by, ...more }, load: loaded() });
        // One test says it another way where the others of its file say it still: that is told by its place.
        if (place && sure() === SURE && !isKept()) return stands(place);
        if (place && fewer() && back.push(was.step) * 2 > stepsOf(one).length) return stands(place);
        // A function that no running test runs says it in its place. One that they run as well, or that has other names in it, is told first.
        const only = sure() !== SURE || isKept() ? null : moved.find((found) => found.name !== null && isVeryLine(found, was.step) && !seen(one, true).surelyRun().has(`${found.file}\n${found.name}`) && isAlone(each, was, found));
        if (only) return stands(only);
        if (sure() !== NOT) [...moved, ...based].forEach(tellOf(by, sure() === SURE ? 'lost' : 'very'));
        // One that is switched off where it stood is no other way to say it, whoever does it still, and whether or not the base's own test says it there too.
        // A helper may do it for some tests alone since, and then it is told first.
        const shut = isShut() ? [...there, ...old].filter(isThere) : NONE;
        if (shut.length > 0 && was.name === null) return stands(shut[0], { isShut: true });
        shut.forEach(tellOf(by, 'lost'));
        // What a test said itself and only may have lost is told next where it stands there in its very words.
        const kindOf = (found) => (!isVery(each, was, found) ? 'may' : sure() === SURE ? 'lost' : was.name === null ? 'very' : 'may');
        if (old.length > 0 && sure() !== NOT) old.filter((found) => kindOf(found) !== 'may' || found.name === null).forEach((found) => tellOf(by, kindOf(found))(found));
        const isLostThere = Boolean(place) && sure() === SURE;
        if (sure() !== NOT) [...there, ...open].forEach((found, at) => tellOf(by, isLostThere ? 'lost' : at < there.length ? kindOf(found) : 'may')(found));
        // What a helper does another way since is no step of the test, unless it surely does that no more.
        if (there.length < all.length || gone() < (was.name === null ? MAY : SURE) || !mayTell()) continue;
        const like = [];
        const { step, then, nows: some } = askedOf(each, was);
        // A step that only may be done still is asked for as if it stood there no more.
        const nows = gone() === SURE ? some : some.map((steps) => steps.filter(({ key }) => key !== was.step.key));
        backIn(step, then, nows, { ...seen(one, true), ...under.like(seen(one, true), (found) => like.push(found), isWhole) }, { state, file: was.file }, nows.length === 0 && theirs(one));
        // What the other tests of its file do is asked last: that is most to read.
        if (like.length === 0 || sure() < MAY) continue;
        // What runs one of them is no place of its own.
        const inner = stepsBy(like.map((found) => found.base));
        like.filter((found) => !found.far().far.steps.meets(inner, found.base)).forEach(tellOf(by));
      }
    }
    const came = [];
    const rest = new Set();
    for (const each of cameBack(Infinity)) {
      const { one, state } = each;
      if (still.has(wholeOf(each))) {
        rest.add(`${one.file}\n${one.path}`);
        continue;
      }
      const [gone, { some }] = [lost.lostBy({ one, state }), lost.placeOf(each)];
      // What runs on behind a hook that does something else now is in its place as well.
      const back = some.length === 0 || some.some(seen(one).runs) ? each : { ...each, step: null, ...comesBack(each, some.map(stepsOf)) };
      const { step } = back;
      // A step of a helper is the one that is told where it said that with the same values.
      const own = step && gone.some(({ was, isLost, sure }) => was.step.key === step.key && (was.name === null || was.key === step.key) && isLost() && sure() === SURE);
      const other = own ? null : gone.map(({ was, stays, isLost, sure }) => {
        if (stays()) return null;
        const [said, view] = [was.name === null ? was.step : { ...was.step, key: was.key, full: was.full }, seen(one)];
        const place = held(held(spots, view, () => new Map()), JSON.stringify([said.key, said.full, said.waits]), () => view.whereIs(said));
        return place && isLost() && sure() === SURE ? { step: said, place } : null;
      }).find(Boolean);
      if (own || other) came.push({ ...back, ...other });
      else if (fileAt('', one.file).by.has(one.path)) rest.add(`${one.file}\n${one.path}`);
    }
    const read = mine.map((one) => [one.path, readOf({ one, state: '' }, one.gates.filter((text) => AROUND.test(text)))]);
    const every = [...live, ...came.map(({ one: { path, open, file: by }, state }) => ({ state, file: by, path, open }))];
    const readsOf = (by, path) => {
      const then = every.filter((each) => each.file === by && each.path === path).map((each) => ({ one: testAt(each), state: each.state })).filter(({ one }) => one);
      const left = new Set(then.flatMap(({ one }) => fileAt('', by).by.get(one.path) || likeOf(one)));
      return [then.map((each) => readOf(each)), [...left].map((one) => readOf({ one, state: '' }))].map((some) => [...new Set(some)].sort());
    };
    // A test that surely lost the step of a place is told so there, and not once more as one that may have.
    const may = [told.lost, told.very, told.may].flatMap((places, at, kinds) => [...places].map(([key, place]) => ({ ...place, tests: place.tests.filter((named) => !kinds.slice(0, at).some((first) => has(first.get(key)?.tests ?? NONE, named))) }))
      .filter(({ tests: some }) => some.length > 0).sort((one, two) => (one.at.file === two.at.file ? one.at.line - two.at.line : one.at.file < two.at.file ? -1 : 1)));
    return { came, may, rest: rest.size, read, readsOf, load: loaded() };
  };
}

module.exports = { weighOver };
