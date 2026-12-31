'use strict';

/**
 * What a step runs in a state of the files of an item, and what that runs in turn, by where run-test-followed.cjs says that each name leads.
 *
 * An answer asks this of thousands of steps, and in a harness whose files take each other nearly each of those runs nearly all of it. So what a name
 * gives, and what a step says, makes and leads to, is worked out once in a state, and a walk only marks by its own number what it met.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const path = require('node:path');

const { readTests } = require('./run-test-calls.cjs');
const { isTestFile } = require('./run-test-files.cjs');
const { recalls } = require('./run-test-limit.cjs');
const { held, heldIn } = require('./run-test-states.cjs');

const NONE = [];

/** Walks over the `states` of the files of an item, by what a name gives and leads to there, as `followedOver` reads it. */
function walkOver({ load, filesBy, textAt, ownAt, takesAt, wholesAt }, { defaultOf, insideOf, isStarted, leadsOf, leadsTo, madeIn, mayLeadTo, namesOn, runnersOf, runsAt, sourcesOf, stepsAt, takenOf }) {
  const [numbers, marks, order, spots, wholes, runners, alone, steps, begun, tested, turns] = [new Map(), [], [], ...Array.from({ length: 7 }, () => new Map()), new WeakMap()];
  let turn = 0;
  const numberOf = (name) => held(numbers, name, () => marks.push(0) - 1);
  /** A name of a file, with what stands there once it is asked for. */
  const spotOf = (state, file, name) => held(heldIn(spots, state, file, () => new Map()), name, () => ({ state, file, name, met: 0, there: null }));
  const spotsOf = (state, targets) => [...new Set(targets.map(([file, name]) => spotOf(state, file, name)))];
  /**
   * What a walk asks of a step of `file`: the names it says, `says`, where those lead, `leads`, and where they may, `may`. Files with one text have the same
   * steps, which lead elsewhere from each, and of which a walk does one: `last` holds the walk that met it. `starts` tells whether it stands in
   * what is done only where its file is started by itself. A line before it that ends there, `if (require.main === module) return;`, holds it on an import.
   */
  const partOf = (state, file, step) => held(heldIn(steps, state, file, () => new WeakMap()), step, () => {
    let [says, leads, may, starts] = [null, null, null, null];
    return {
      step, file, last: held(turns, step, () => ({ met: 0 })),
      says: () => (says ??= (({ names, fields }, made) => [...new Set([...names.keys(), ...fields])].filter((name) => !made.has(name)).map(numberOf))(leadsOf(step), new Set(madeIn(step)))),
      leads: (beside) => (leads ??= spotsOf(state, leadsTo(state, file, step, beside))),
      may: () => (may ??= spotsOf(state, mayLeadTo(state, file, step))),
      starts: () => (starts ??= [...step.waits.filter((text) => text.endsWith('{')), step.said.join(' ')].some(isStarted) && !isBegun(state, file)),
    };
  });
  /**
   * Whether a file holds tests: any in a file that is called a test, or one by a name of a runner with a title that shows, `test('sells', () => {`. A helper says
   * `t.wait('list', { element: true })` too, one that makes tests `test(name, run)`, and a script `yargs().describe('file', 'Loads it')`.
   */
  const hasTests = (state, file) => heldIn(tested, state, file, () => {
    const { text, calls, tests } = readTests(textAt(state, file));
    const isOwn = ({ start, parts: [title, ...more] }) => text[start - 1] !== '.' && /^\s*['"`]/.test(text.slice(...title)) && more.some((part) => !/^\s*['"`]/.test(text.slice(...part)));
    return [...tests].some(([open, { own }]) => isTestFile(path.posix.basename(file)) || (own && isOwn(calls.get(open))));
  });
  /** Whether a file may be what a run of the tests is started with: it holds tests, or takes a file that does, `require('./sells.test.js')` in a function as well. */
  const isBegun = (state, file) => heldIn(begun, state, file, () => {
    const said = [...ownAt(state, file).values()].flat().flatMap((step) => [...step.said.join(' ').matchAll(/\b(?:import|(?:import|require) \() '([^']+)'/g)]);
    return [file, ...[...[...takesAt(state, file).values()].flat().map(({ spec }) => spec), ...said.map(([, spec]) => spec)].flatMap((spec) => filesBy(spec, file))].some((each) => hasTests(state, each));
  });
  /** Steps that stand by a `name` of a file, each behind the functions it stands in, `inside`. */
  const placed = (state, file, name, some, beside) => some.map((step) => ({ part: partOf(state, file, step), name, beside, inside: insideOf(step, name).map(numberOf) }));
  /** What a file does by itself, which runs with all that is taken of it. */
  const aloneIn = (state, file) => heldIn(alone, state, file, () => placed(state, file, '', runsAt(state, file), NONE));
  /** A file that is taken as a whole: the `names` it gives by their numbers, what gives one of them, `of`, and what it gives by default, `rest`. */
  const wholeOf = (state, file) => heldIn(wholes, state, file, () => {
    const [names, by] = [new Map([...namesOn(state, file)].map((name) => [numberOf(name), name])), new Map()];
    const of = (number) => held(by, number, () => spotsOf(state, number === null ? defaultOf(state, file) : sourcesOf(state, file, names.get(number))));
    return { turn: 0, many: 0, any: false, names, of, rest: () => of(null) };
  });
  const opened = (spot) => {
    const { state, file, name } = spot;
    if (spot.there !== null) {
      load.steps += spot.there.some.length;
      return spot.there;
    }
    const some = stepsAt(state, file, name);
    const isWhole = wholesAt(state, file).has(name);
    const from = ownAt(state, file).has(name) ? NONE : takenOf(state, file, name).map(({ other, own }) => {
      if (isWhole) return { whole: wholeOf(state, other), give: null };
      const there = sourcesOf(state, other, own);
      // What does not show who gives it may be any of what the file does by itself.
      return { whole: null, give: spotsOf(state, there.length > 0 ? there : [[other, '']]) };
    });
    spot.there = { some, from, steps: placed(state, file, name, some, some) };
    return spot.there;
  };

  /**
   * What the steps `some` of `file` run in a state, and what that does in turn: each step once, `step`, with its `file`, the `name` it is done by and those
   * `beside` it, and `far`, whether nothing shows that it is run. A call that `made` tells of by its text is not followed from those steps, which stand
   * `beside` others where they are not all that their test does: what those say of a name tells what an import in the test takes by it. What only may be run
   * is left out where `sure` is set, and what a file does only where it is started by itself, `if (require.main === module) {`.
   */
  return (state, file, some, made = null, beside = some, sure = false) => {
    turn += 1;
    const mark = turn;
    const [found, met, open, said] = [[], [], [], []];
    let [waiting, far, looked] = [[], false, 0];
    const says = (names) => {
      for (const number of names) {
        if (marks[number] === mark) continue;
        marks[number] = mark;
        order[number] = said.push(number);
      }
    };
    const reach = (some) => {
      looked += some.length;
      for (const spot of some) {
        if (spot.met === mark) continue;
        spot.met = mark;
        open.push(spot);
      }
    };
    const enter = ({ part, name, beside: others }) => {
      found.push({ step: part.step, file: part.file, name, far, beside: others });
      met.push(part);
      says(part.says());
      reach(part.leads(others));
    };
    const isSaid = ({ inside }) => inside.every((number) => marks[number] === mark);
    /** What is said since `many` were, in that order, of the `names` that a file gives: found among the fewer. */
    const saidOf = (names, many) => {
      looked += Math.min(names.size, said.length - many);
      if (names.size >= said.length - many) return said.slice(many).filter((number) => names.has(number));
      return [...names.keys()].filter((number) => marks[number] === mark && order[number] > many).sort((one, two) => order[one] - order[two]);
    };
    const place = (one) => {
      if (one.part.last.met === mark || (sure && one.part.starts())) return;
      one.part.last.met = mark;
      if (isSaid(one)) enter(one); else waiting.push(one);
    };
    /** Reaches what a file that is taken as a whole gives of all that is said by now, or what it gives by default. */
    const ask = (whole) => {
      if (whole.turn !== mark) Object.assign(whole, { turn: mark, many: 0, any: false });
      for (const number of saidOf(whole.names, whole.many)) {
        const give = whole.of(number);
        if (give.length > 0) whole.any = true;
        reach(give);
      }
      whole.many = said.length;
      if (!whole.any) reach(whole.rest());
    };
    let at = 0;
    const follow = () => {
      for (let size = -1; size !== found.length;) {
        size = found.length;
        for (; at < open.length; at += 1) {
          looked += 1;
          const there = opened(open[at]);
          // What another file gives it there is followed with what is said of it here.
          for (const { whole, give } of there.from) if (whole === null) reach(give); else ask(whole);
          there.steps.forEach(place);
          // The file it stands in runs with it.
          if (open[at].file !== file) aloneIn(state, open[at].file).forEach(place);
        }
        looked += waiting.length;
        const [ready, left] = [[], []];
        for (const one of waiting) (isSaid(one) ? ready : left).push(one);
        waiting = left;
        ready.forEach(enter);
      }
      recalls(load, looked);
      looked = 0;
    };
    const own = some.map((step) => partOf(state, file, step));
    for (const part of own) {
      says(part.says());
      reach(made === null ? part.leads(beside) : spotsOf(state, leadsTo(state, file, part.step, beside, made)));
    }
    reach(heldIn(runners, state, file, () => spotsOf(state, runnersOf(state, file))));
    follow();
    if (sure) return found;
    // Then what may be run by a name that leads nowhere, and a method that nothing calls by its name.
    far = true;
    const seeds = [...own, ...met];
    waiting.splice(0).forEach(enter);
    for (const part of seeds) reach(part.may());
    follow();
    return [...found, ...waiting.map(({ part, name, beside: others }) => ({ step: part.step, file: part.file, name, far, beside: others }))];
  };
}

module.exports = { walkOver };
