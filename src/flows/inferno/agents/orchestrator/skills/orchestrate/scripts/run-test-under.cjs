'use strict';

/**
 * What an answer for a test that is put back under the base's skip is held against (run-test-answer.cjs): what stands under that very skip
 * and not in the base's own test there, and how the tests read that it is told with.
 *
 * A step that no test surely runs any more is muted where it stands there, and no answer opens that. Under the skip stands what its tests
 * say, their hooks and their tables with them, and what they run in turn, also in other files. What a running test surely runs as well is
 * not muted by it, but where that has a condition the skipped test may be the one that meets it. It is asked in the ways that
 * run-test-went.cjs asks it of all that may not run: in the very words of a step or in what they mean, by a name that is said less often
 * than it was, and by a part of it. A name that many tests drive tells of a step there only with a word of what that said, or with a name that
 * no running test gives it, which may stand for that: all else that is said by it is what each test drives, and the reader of the answer is told
 * of the step. What the base's own test has as well, as often, is the base's.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { readCode } = require('./run-test-calls.cjs');
const { isDone } = require('./run-test-often.cjs');
const { labelsIn, meanOf, signsOf, toldIn } = require('./run-test-signs.cjs');
const { held, heldIn, idles, opens, saidBy, stepsOf, wordsOf } = require('./run-test-states.cjs');
const { NAME, WORD, pairsOf, saidIn, tokensIn } = require('./run-test-tokens.cjs');

const NONE = [];
/** A path to a file as a step names it, `await import('./helpers')`. */
const SPEC = /^'(?:\.{1,2}|[@~#]\w*)\//;
const LITERAL = /^['`/\d]/;
/** Whether the head of a loop shows each value it gives its names: `for ( const [ kind , amount ] of [ [ 'card' , 5 ] ] ) {`. */
const shows = (head) => tokensOf(head).some((token) => LITERAL.test(token)) && tokensOf(head).every((token) => !NAME.test(token) || WORD.test(token) || token === 'forEach' || labelsIn(head).includes(token));
/** The names that a step behind the `heads` says, but for those that show a value. */
const unknownIn = (step, heads) => {
  const known = heads.filter(shows).flatMap(labelsIn);
  return step.said.filter((token) => NAME.test(token) && !WORD.test(token) && meanOf(step).includes(token) && !known.includes(token));
};
/** What a text calls that is read as code further on, `run('waits(1)')`. */
const inText = (tokens) => tokens.filter((token) => /^['`]/.test(token)).flatMap((token) => [...token.matchAll(/([\w$]+)\s*\(/g)].map(([, name]) => name));
/** The words and numbers in the texts of a step, also by what its names mean, that tell it from another: none is short, or stands in most. */
const spokenIn = (step) => [...(step.said || NONE), ...meanOf(step)].filter((token) => LITERAL.test(token)).flatMap((token) => token.toLowerCase().match(/\p{L}{4,}|\p{N}+/gu) || NONE).filter((word) => !/^[01]$/.test(word));
/** What stands around a test and not before it: the head of a loop, of a condition or of a table. */
const AROUND = /[({]$/;
/** The tokens of a text of tokens. */
const tokensOf = (text) => text.match(/'[^']*'|`[^`]*`|\S+/g) || NONE;
/** A step that says `tokens` as well, and by `names` also what it takes under another name: the row of a table is said by each step it is handed to. */
const withMore = (step, tokens, names = NONE) => (tokens.length + names.length === 0 ? step
  : { ...step, said: tokens.length === 0 ? step.said : [...step.said, ',', ...tokens], names: new Set([...step.names, ...wordsOf(saidIn(tokens)), ...names]) });

/** What a function begins with that something is given. */
const MADE = /^(?:async )?(?:function |\( .*=>|[\w$]+ =>)/;
/** Whether a step makes a function by `name` that is no name of its file: a method, a field, or what is left for all, `globalThis.dutch = () => {}`. */
const makes = ({ said: tokens, key, gives }, name) => (gives.includes(name) && MADE.test(key)) || tokens.some((token, at) => {
  if (token !== name) return false;
  const next = tokens[at + 1];
  if (next === '(') return /^[{:]$/.test(tokens[pairsOf(tokens).get(at + 1) + 1] || '');
  const from = tokens[at + 2] === 'async' ? at + 3 : at + 2;
  return /^[:=]$/.test(next || '') && (/^(?:function|\()$/.test(tokens[from] || '') || tokens[from + 1] === '=>');
});

/** Walks what the files of an item run in a state (run-test-states.cjs), `near` those that hold code beside the test files, of which a test may use what they leave behind. */
function walkOver({ ownAt, takesAt, filesBy }, near) {
  const taken = new Map();
  /** The files that a file takes something of in a state. */
  const takenBy = (state, file) => heldIn(taken, state, file, () => [...takesAt(state, file).values()].flat().flatMap(({ spec }) => filesBy(spec, file)));
  /**
   * What the steps `some` of `file` run in a state, and what that does in turn: each step once, `step`, with its `file`, and `alone`, whether it is
   * none that a function in `ran`, those by their file and name that running tests surely run, surely does.
   */
  return (state, file, some, ran = new Set()) => {
    const [names, wide, spoken, found] = [new Map(), new Set(), new Set(), []];
    const add = (by, name) => names.set(`${by}\n${name}`, [by, name]);
    const gives = (by, name) => ownAt(state, by).has(name) || takesAt(state, by).has(name);
    /** All of a file that is taken as a whole, by what is said of it, or by each name where `every` is set. */
    const widen = (other, every = false) => {
      wide.add(other);
      ['', ...(every ? ownAt(state, other).keys() : spoken)].forEach((name) => add(other, name));
    };
    const speak = (by, step) => {
      for (const word of wordsOf(step)) {
        spoken.add(word);
        [by, ...wide].forEach((each) => add(each, word));
      }
      // `Object.values(how)` and `how[name]` may be each thing in the file that `how` is the whole of, and `how.land` is one.
      step.said.forEach((token, at) => {
        const some = SPEC.test(token) ? filesBy(token.slice(1, -1), by) : /^\??\.$/.test(step.said[at + 1] || '') ? NONE
          : (takesAt(state, by).get(token) || NONE).flatMap(({ spec, own }) => filesBy(spec, by).filter((other) => !gives(other, own)));
        some.forEach((other) => widen(other, true));
      });
    };
    some.forEach((step) => speak(file, step));
    for (const [key, [by, name]] of names) {
      const [own, takes] = [ownAt(state, by).get(name) || NONE, takesAt(state, by).get(name) || NONE];
      for (const { spec, own: theirs } of takes) {
        for (const other of filesBy(spec, by)) if (gives(other, theirs)) add(other, theirs); else widen(other);
      }
      // `desk.dutch(1)` tells of no file: any that the item changed, or that this one takes something of, may make it.
      for (const other of own.length + takes.length > 0 || name === '' ? NONE : new Set([by, ...near, ...takenBy(state, by)])) {
        for (const [maker, steps] of ownAt(state, other)) if (steps.some((step) => makes(step, name))) add(other, maker);
      }
      for (const step of own) {
        found.push({ step, file: by, alone: !(ran.has(key) && isDone(step)) });
        speak(by, step);
      }
    }
    return found;
  };
}

/**
 * Reads what stands under a skip, `now`, and in the tests of each of the `bases` that this is put back from: each a list of places, with a
 * `state`, a `file`, and `ranges`, where the tests and groups stand there. Gives, by what a view of run-test-went.cjs tells of the running
 * tests, what that asks of all that may not run, asked of this alone: `whereIs`, `named` and `inPart`, each the place or null.
 * `shared` tells whether more than one test calls a name as often as it did, and `apart` which signs none of those says with such a name.
 */
function underOver({ fileAt, sayingAt, takesAt }, { walk, shared, apart }, now, bases) {
  /** All that is said at a place: each step with its `text`, the `names` in it, those that show no value, `open`, its `place`, whether it surely is done, `done`, and what it runs, `far`, and `near`, what no running test does. */
  const saidAt = (made, ran) => ({ state, file, ranges }) => {
    const { read, tests, parts } = fileAt(state, file);
    const within = (at) => ranges.some(([from, to]) => from <= at && at <= to);
    const entry = (step, by, does, around = NONE) => {
      // `import { waits as land }`: `land(1)` says it.
      const heads = step.waits.filter((text) => AROUND.test(text));
      const taken = wordsOf(step).flatMap((name) => (takesAt(state, by).get(name) || NONE).map(({ own }) => own).filter((own) => own !== name));
      const wider = withMore(step, [...around.flatMap(tokensOf), ...heads.flatMap(tokensOf).filter((token) => LITERAL.test(token))], [...taken, ...inText(step.said)]);
      // A call that a running test makes as well is not this one's, nor is what that runs.
      const names = new Set([...step.calls.filter(({ text }) => text === null || !does(text)).map(({ name }) => name), ...wider.names]);
      const runs = { said: wider.said, calls: [...names].map((name) => ({ name })), names: NONE };
      let all = null;
      const far = () => {
        const found = all ? NONE : walk(state, by, [runs], ran);
        all ??= { far: found.map((one) => one.step), near: found.filter(({ alone }) => alone).map((one) => one.step) };
        return all;
      };
      return { step: wider, open: unknownIn(step, [...around, ...heads]), made: does, names, runs, far, done: isDone(step), text: opens(step, NONE) ? '' : ` ${step.key} ; ${step.full ?? step.key} `, place: () => ({ file: by, line: sayingAt(state, by).lineOf(step.from) }) };
    };
    const own = [
      ...tests.filter(({ open }) => within(open)).flatMap((one) => {
        const around = [one.head.said.join(' '), ...one.gates.filter((text) => AROUND.test(text))];
        // What its function is given: `(t, card = waits(1)) => {`.
        const given = tokensIn(read, one.open + 1, Math.min(...one.steps.map(({ from }) => from), read.close.get(one.open)));
        const head = { ...saidIn(given), said: given, gives: NONE, waits: NONE, key: given.join(' '), from: one.open };
        return [...(one.head.tokens.size > 0 ? [entry(one.head, file, made)] : NONE), entry(head, file, made), ...stepsOf(one).map((step) => entry(step, file, made, around))];
      }),
      // What a group does by itself, and no test of it.
      ...parts.filter(({ from, names, taken }) => within(from) && names.length === 0 && !taken).flatMap((part) => saidBy(read, part)).map((step) => entry(step, file, made)),
    ];
    return [...own, ...walk(state, file, own.map(({ runs }) => runs), ran).filter(({ alone }) => alone).map(({ step, file: by }) => entry(step, by, () => false))];
  };
  /**
   * The place of the first that `tells` of a lost step, by the signs of it that it gives, for which a base has none that tells as much: each
   * stands for one, and one that may not be done for none that surely is.
   */
  const leftOf = ({ here, theirs }, tells) => {
    const telling = (some) => some.map((each) => ({ each, by: tells(each) })).filter(({ by }) => by !== null).sort((one, two) => two.by.length - one.by.length);
    const found = telling(here());
    for (const some of found.length > 0 ? theirs() : NONE) {
      const free = telling(some).reverse();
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
    const by = held(all, surelyRun, () => {
      const [found, made] = [new Map(), (text) => sureIn(now[0].file, 'texts', text)];
      return { here: () => held(found, 'here', () => now.flatMap(saidAt(made, surelyRun()))), theirs: () => held(found, 'theirs', () => bases.map((places) => places.flatMap(saidAt(made)))) };
    });
    return {
      whereIs: (step, meant = false) => leftOf(by, ({ text }) => ([meant ? step.full : step.key, step.full].some((each) => text.includes(` ${each} `)) ? NONE : null)),
      named: (step, names) => names.map((name) => {
        const words = step && shared(name) ? spokenIn(step) : NONE;
        const tells = (each) => words.length === 0 || apart(each.step, each.open, shared).length > 0 || spokenIn(each.step).some((word) => words.includes(word));
        return leftOf(by, (each) => (each.names.has(name) && tells(each) ? NONE : null));
      }).find(Boolean) ?? null,
      inPart: (step, all, more) => {
        const went = apart(step, all, shared);
        return went.length === 0 ? null : leftOf(by, (each) => toldIn(step, went, each, each.far(), () => left(step, went, more)));
      },
    };
  };
}

/** Weighs an answer over the `states` of an item's tree, by what run-test-went.cjs tells: `seen`, `comesBack`, `allRan`, `cameBack`, `shared`, `apart` and `likeOf`, and `near`, as `walkOver` takes it. */
function weighOver(states, { near, seen, comesBack, allRan, cameBack, shared, apart, likeOf }) {
  const { fileAt, isProduct } = states;
  const walk = walkOver(states, near);
  /** What the test `one` of a state says and stands behind, `gates`, and what it runs beside the product, as one text. */
  const readOf = ({ one, state }, gates = one.gates) => {
    const steps = [one.head, ...stepsOf(one)];
    return JSON.stringify([one.state, gates, steps.map(({ key }) => key),
      walk(state, one.file, steps).filter(({ file }) => file === one.file || !isProduct(file)).map(({ step: { key }, file }) => [file, key])]);
  };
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
    const under = underOver(states, { walk, shared, apart }, now, bases);
    const views = new Map();
    const viewOf = (one) => held(views, seen(one), () => ({ ...seen(one), ...under(seen(one)), less: new Map(), under: true }));
    for (const { one, state } of allRan()) {
      const back = comesBack({ one, state }, viewOf(one));
      if (back) return { stands: { ...back, one } };
    }
    for (const row of live.filter((each) => each.row !== null)) {
      const place = rowUnder(row, viewOf);
      if (place) return { stands: { step: { key: row.path }, place, one: row } };
    }
    const came = cameBack(Infinity);
    const [{ file, ranges }] = now;
    // What stands before the test put back is no part of it: another test there may change.
    const read = fileAt('', file).tests.filter(({ open }) => ranges.some(([from, to]) => from <= open && open <= to)).map((one) => [one.path, readOf({ one, state: '' }, one.gates.filter((text) => AROUND.test(text)))]);
    const every = [...live, ...came.map(({ one: { path, open, file: by }, state }) => ({ state, file: by, path, open }))];
    const readsOf = (by, path) => {
      const then = every.filter((each) => each.file === by && each.path === path).map((each) => ({ one: testAt(each), state: each.state })).filter(({ one }) => one);
      const left = new Set(then.flatMap(({ one }) => fileAt('', by).by.get(one.path) || likeOf(one)));
      return [then.map((each) => readOf(each)), [...left].map((one) => readOf({ one, state: '' }))].map((some) => [...new Set(some)].sort());
    };
    return { came, read, readsOf };
  };
}

module.exports = { weighOver };
