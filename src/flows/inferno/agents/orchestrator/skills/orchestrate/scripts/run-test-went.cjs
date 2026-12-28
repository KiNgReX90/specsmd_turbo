'use strict';

/**
 * Whether a test that ran before an item and is gone by its title (run-test-gone.cjs) is accounted for, beside a test the item puts
 * back under a skip (run-test-put-back.cjs). It may be that one in other words, so it counts against it unless the code proves that
 * it is not. That takes one of these:
 *
 *   it runs on           a test of the same file under a title no test of the item's files had, which came by this item or by the
 *                        commit that took the old title out, has more than half of its steps
 *   another item's loss  every commit that took its title out of the file since it last came there names other items alone in its
 *                        `Item:` trailers, so the loss is told where those are proven. One without a trailer tells nobody
 *
 * And it takes that nothing comes back: no step (run-test-steps.cjs) that any test did which ran at the item's start, that a fold
 * brought or that a commit brought since, and that no test of its file surely does any more, stands in code that may not run
 * (run-test-muted.cjs). In its very words, or in what the names in them mean, it came back. By a name alone, of what it calls or of
 * its own, it came back where what is in the place of its test calls that less often than it did (run-test-often.cjs): as often is the
 * step in other words, since one harness is what many tests drive. Also then a part of it came back where a value, a look, a name or an
 * await of it that nothing in its place says any more stands there with a name of it (run-test-signs.cjs), also where one of the two
 * stands in a call and the other in a function that call runs, which no running test calls. The steps of what a test names in its
 * file, or takes of another, are read the same way, and where a condition or a loop asks for a value there that is another now, what
 * stands behind it is not surely done any more. What a step in the words it had asks of a file of the product is no such value, but
 * where that may skip or fail a test now: a function there that gives an empty list is the reviewer's to see. Of a test that other
 * items took out, with nothing in its place, a name or a part counts in what this item put there, and not where more than one test
 * beside it calls it as it did.
 *
 * What a function of the test file hands back beside more is what it was for a step that stands in its place in the same words, behind
 * the same heads: that runs as it did, and is no place where a lost step came back. Nor is a test in a loop over a table that is written
 * out in its file, where that table and that loop are as others left them.
 *
 * What is not read for sure counts as a step that came back, and a test is not proven where that is too much to judge or fails. A step
 * that was put nowhere is told by nothing here.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { OFF } = require('./run-test-calls.cjs');
const { commitsOver } = require('./run-test-commits.cjs');
const { holdsTests } = require('./run-test-files.cjs');
const { mutedIn } = require('./run-test-muted.cjs');
const { asOften, askedBy, askedIn, besideTables, givenIn, givesAnew, lessens, noMore, saysAll, surelyIn } = require('./run-test-often.cjs');
const { handsOf, saysOne, signsOf, tellsOf, wentOf } = require('./run-test-signs.cjs');
const { calledBy, SKIPS } = require('./run-test-steps.cjs');
const { codeOf, pairsOf } = require('./run-test-tokens.cjs');
const { givesOf, hands, held, heldIn, idles, isValue, opens, saidBy, statesOver, stepsOf, wordsOf } = require('./run-test-states.cjs');

/** Whether a test that runs does all of a step. */
const sureOf = ({ sure, waits }) => sure && waits.length === 0;

const [sets, texts] = [new WeakMap(), new WeakMap()];
/** A step with what it waits for, as one text. */
const textOf = (step) => held(texts, step, () => JSON.stringify([step.key, step.waits]));
/** Whether each of the list `some` is in the list `all`. */
function within(some, all) {
  const set = held(sets, all, () => new Set(all));
  return some.every((each) => set.has(each));
}
/** Whether `was` is the step `now`, which waits for no more than that did. */
const alike = (was, now) => was.key === now.key && within(now.waits, was.waits);
/** Whether it does all that `was` did, and as surely, in an object that holds more or behind a call for another value. */
const grown = (was, now) => saysAll(was, now) && noMore(now.waits, was.waits);

/**
 * Tells of a test that ran and is gone, as `gone` of run-test-gone.cjs gives it, whether it is accounted for, as the head of this file
 * says: null, or what stopped it, `by`. That is `step`, one that came back, with its words, `step`, where it stands, `at`, and the title
 * of the test that did it where that is another, `of`, or `half`, nothing in its place, or `size` or `unread`. `item` holds `at` of `codeOver` (run-test-changes.cjs), `from`, the item's start, `ran`, `git`, which reads the tree,
 * `files`, those the item changed, and `items`, the ids the proof is of.
 */
function wentOver({ at, from, ran, git, files, items }) {
  const [pasts, olds, kinds, homes, classes, crowds, views, heirs, stills, lasts, fars, said, doers, sames, surely, froms, wholes, told, once] = Array.from({ length: 19 }, () => new Map());
  const kept = new WeakMap();
  const states = statesOver({ at, git, files, every: ran.every });
  const { load, readAll, filesBy, isProduct, textAt, sayingAt, fileAt, ownAt, takesAt, madeAt, testsAt, indexAt, saidAt } = states;
  const { commitsOf, ours, broughtBy, theirs } = commitsOver({ git, from, items });

  /** The steps of a test of `file`, its head with them, that one of its path had at the item's start, where that ran no more than this does. */
  const pastOf = (file, one) => held(pasts, one, () => {
    const then = (fileAt(from, file).by.get(one.path) || []).filter((each) => noMore(one.gates, each.gates, stillAt(from, file))).flatMap((each) => [each.head, ...stepsOf(each)]);
    return new Set([one.head, ...stepsOf(one)].filter((step) => then.some((each) => does(each, step, from, file))));
  });
  /** Whether what `find` tells of a state of `file` was so before the item: at its start, at the tip of a fold, or first at a commit of other items. */
  const isMet = (file, find) => {
    const others = commitsOf(file).filter((commit) => commit.items.length > 0 && !ours(commit)).map(({ sha }) => sha);
    return firstOf(file, (state) => find(state) && [state])?.some((state) => state === from || ran.ranges.some(({ tip }) => tip === state) || others.includes(state)) ?? false;
  };
  /** Whether the test `one` was there and ran no more than it does, with `step` where that is given. */
  const metIn = (one, step) => isMet(one.file, (state) => (fileAt(state, one.file).by.get(one.path) || [])
    .some((each) => each.state === 0 && noMore(one.gates, each.gates, stillAt(state, one.file)) && (!step || stepsOf(each).some((was) => does(was, step, state, one.file)))));
  /** The tests that ran, or may have, at the item's start, at the tip of a fold, and after each commit since, each with its `state`. */
  const ranBefore = () => {
    const live = (state, tests) => tests.filter((one) => one.state < OFF).map((one) => ({ one, state }));
    return [...[from, ...ran.ranges.map(({ tip }) => tip)].flatMap((state) => live(state, testsAt(state))), ...ran.every.flatMap((file) => {
      const revs = commitsOf(file).map(({ sha }) => sha);
      if (revs.length > 1) readAll([file, ...[...takesAt('', file).values()].flat().flatMap(({ spec }) => filesBy(spec, file))], revs);
      return revs.flatMap((sha) => live(sha, fileAt(sha, file).tests));
    })];
  };
  /** The names more than one test said at the item's start. */
  const common = () => held(once, 'common', () => {
    const [said, twice] = [new Set(), new Set()];
    for (const one of testsAt(from)) for (const name of new Set(stepsOf(one).flatMap(wordsOf))) (said.has(name) ? twice : said).add(name);
    return twice;
  });
  const near = files.filter((file) => holdsTests(file) && !ran.every.includes(file));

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
    // It may hand back more beside what it did.
    const does = (step) => more.some((each) => grown(step, each)) || (step.calls.length > 0 && step.calls.every((call) => asOften(then, now, call.name, true)));
    if (more.some((step) => SKIPS.test(codeOf(step.said)) || (near && asked && lessens(step, said)) || !calledBy(step).every((call) => seen(call) || (near && inBrackets(step, call)))) || !less.every(does)) return null;
    return { how: less.length + more.length === 0 ? 'same' : 'words', words: [...said, ...more.flatMap(wordsOf)] };
  };
  /** The same of what `file` names `name`, of all that names in turn, also in other files, and of what those run by themselves: `same`, `words` or null. */
  const stillAt = (state, file) => held(stills, `still ${state}:${file}`, () => (name, made) => {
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
  const heldAt = (state, file) => held(stills, `held ${state}:${file}`, () => (name, made) => {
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
    const said = new Set(then.flatMap((step) => step.said));
    const isNew = (token) => !said.has(token) && (ownAt('', file).has(token) || takesAt('', file).has(token));
    return now.some((step) => step.calls.some((call) => call.name === name && step.said[call.at - 1] === '.' && isNew(step.said[call.at - 2])));
  };
  /** Whether the step `now` is `was` of a state, a test or a function of `file` does it, and waits for no more than that did, though in other words. */
  const does = (was, now, state, file) => was.key === now.key && noMore(now.waits, was.waits, heldAt(state, file), askedIn(now));
  /** Whether the step `now` of a test of `file` stands where `was` did, which runs as much as it did behind the same heads. */
  const standsIn = (was, now, state, file) => noMore(now.waits, was.waits, heldAt(state, file), askedIn(now, true), true);
  /** What `names` of `file` do now, and what those name in turn, also in the files those take it of, but none of `but`: each `reached`, as a line of its file and its name, and the `steps`. */
  const walkFrom = (file, names, but = new Set()) => {
    const [reached, steps] = [new Map(), []];
    const add = (by, name) => but.has(`${by}\n${name}`) || reached.set(`${by}\n${name}`, [by, name]);
    names.forEach((name) => add(file, name));
    for (const [by, name] of reached.values()) {
      for (const { spec, own } of takesAt('', by).get(name) || []) for (const other of filesBy(spec, by)) add(other, own);
      for (const each of ownAt('', by).get(name) || []) {
        steps.push(each);
        wordsOf(each).forEach((word) => add(by, word));
      }
    }
    return { reached: reached.keys(), steps };
  };
  /** The steps that what `step` of `file` calls or names does now, and those in turn. */
  const behind = (step, file) => held(held(fars, file, () => new Map()), step, () => walkFrom(file, wordsOf(step)).steps);
  /** What `find` gives of the first state of `file` that has it: the item's start, the tip of a fold, or a commit since, the oldest first. */
  const firstOf = (file, find) => {
    for (const state of [from, ...ran.ranges.map(({ tip }) => tip), ...commitsOf(file).map(({ sha }) => sha).reverse()]) {
      const found = find(state);
      if (found) return found;
    }
    return null;
  };
  /** Whether the steps `now` call `name` as often as the steps `then` of a test or a function of `file` did, and those did. */
  const callsStill = (then, now, name, file) => then.some(({ calls }) => calls.some((call) => call.name === name)) && asOften(then, now, name, true, stillAt(from, file));
  /** Whether the test `other` has more than half of the steps of `one`, and, where `still` is set, waits for each of those that one waited for. */
  const carries = (other, one, still = false) => {
    const by = (steps) => {
      const [keys, made] = [new Set(steps.map(({ key }) => key)), new Set(steps.flatMap(({ calls }) => calls.map(({ text }) => text)))];
      return ({ key, calls }) => keys.has(key) || (calls.length > 0 && calls.every(({ text }) => text !== null && made.has(text)));
    };
    const [any, awaited] = [stepsOf(other), stepsOf(other).filter((step) => step.awaited || step.handed)].map(by);
    return one.steps.filter((step) => (still && step.awaited ? awaited : any)(step)).length * 2 > one.steps.length;
  };
  /** The tests of its file that may be in the place of the test `one` now: that by its path, or by its title where none is, and each under a title nobody had that has more than half of its steps. */
  const heirsOf = (one) => held(heirs, one, () => {
    const { tests, by } = fileAt('', one.file);
    const kept = by.get(one.path) || tests.filter(({ title }) => title !== null && title === one.title);
    // Which of two by one name is meant does not show.
    return [...(kept.length === 1 ? kept : []), ...tests.filter((other) => !kept.includes(other) && other.title !== null && !ran.stood(other.title) && carries(other, one))];
  });

  /** Whether a step of the test `one` stood there at the item's start, in it or in one that is gone and that it runs on for. */
  const staysIn = (one, step) => held(lasts, one, () => {
    const [{ tests, by }, now] = [from, ''].map((state) => fileAt(state, one.file));
    return by.get(one.path) || tests.filter((each) => !now.by.has(each.path) && heirsOf(each).includes(one));
  }).some((was) => stepsOf(was).some((each) => each.key === step.key && standsIn(each, step, from, one.file)));
  /** Whether the test `one` calls `name` as often as it did in the first state that has it, by its path or as one that it runs on for. */
  const stillCalls = (one, name) => held(olds, one, () => firstOf(one.file, (state) => {
    const { tests, by } = fileAt(state, one.file);
    const was = by.get(one.path) || tests.filter((each) => heirsOf(each).includes(one));
    return was.length > 0 && was.map(stepsOf);
  }) || []).some((then) => callsStill(then, stepsOf(one), name, one.file));
  /** What `one` stands behind, as a number that tests which stand behind the same have in common: the text of it is long where much stands between the tests. */
  const kindOf = (one) => held(kinds, one, () => held(kinds, JSON.stringify([one.gates, one.hooks.map(({ key }) => key)]), () => kinds.size));
  /** What runs beside the test `gone`: `runs`, whether a test does as surely, and `times`, how many of its file do a step so. */
  const besideOf = (gone) => {
    const [sure, looped, counts, still, stood] = [new Map(), new Map(), new Map(), stillAt(from, gone.file), heldAt(from, gone.file)];
    const isBehind = (gates, hooks) => noMore(gates, gone.gates, still) && hooks.every(({ key }) => indexAt(from).has(key) || gone.hooks.some((hook) => hook.key === key));
    /** Whether `one` stands behind nothing that `gone` did not stand behind, and each hook around it did what it does before. */
    const runs = (one) => held(sure, kindOf(one), () => isBehind(one.gates, one.hooks));
    /** Whether that is so but for a loop over a table that is written out in its file, or such a table that nothing asks for. */
    const loops = (one) => held(looped, kindOf(one), () => besideTables(one.gates) !== null && !runs(one) && isBehind(besideTables(one.gates), one.hooks));
    /** How many tests of the file do `step` in a state, behind no more than it waited for. */
    const times = (state, was) => held(held(counts, state, () => new Map()), textOf(was), () => new Set((indexAt(state, gone.file).get(was.key) || [])
      .filter(({ one, step }) => runs(one) && noMore(step.waits, was.waits, stood, askedIn(step))).map(({ one }) => one)).size);
    return { runs, loops, times };
  };
  /** What the tests do that `runs` tells of, `stoodAt`, and what is said where none of them surely does it, `unsaid`. */
  const crowdOf = (runs, loops) => {
    const [stands, found] = [new Map(), new Map()];
    /** Whether no more tests do `step`, that of one now, behind no less than it waits for than did so at the item's start. */
    const stoodAt = (step) => held(stands, textOf(step), () => {
      const known = held(doers, textOf(step), () => new Map());
      const [then, now] = [from, ''].map((state) => new Set((indexAt(state).get(step.key) || []).filter((each) => runs(each.one) && held(known, each, () => does(each.step, step, from, each.one.file))).map(({ one }) => one)).size);
      return now <= then;
    });
    /** Whether a running test of `file` surely does what `by` of `saidAt` has under `said`. */
    const sureIn = (file, by, said) => (saidAt(file)[by].get(said) || []).some(({ one, step }) => sureOf(step) && runs(one));

    /** Whether a test that loops over a table of its file did so before the item. */
    const looped = (one) => loops(one) && held(found, one, () => metIn(one));
    const unsaid = () => held(found, 'muted', () => mutedIn(states, { every: ran.every, files, from, near }, { runs, does: sureIn, met: (file, { key }) => isMet(file, (state) => fileAt(state, file).keys.has(key)), stood: (one, step, on) => (on ? sureOf(step) || stoodAt(step) || staysIn(one, step) : pastOf(one.file, one).has(step) || (looped(one) && metIn(one, step))), looped }, said));
    /** What the running tests call or name, and what that does in turn, each as a line of its file and its name. */
    const calledOn = () => held(found, 'called', () => new Set(ran.every.flatMap((file) => [...walkFrom(file, new Set(fileAt('', file).tests.filter(runs).flatMap(stepsOf).flatMap(wordsOf))).reached])));
    /** The steps of what `file` names `name`, and those in turn, that no running test calls, where all of those say one of `signs`. */
    const alone = (name, file, signs) => {
      const all = held(heldIn(wholes, '', file, () => new Map()), name, () => walkFrom(file, [name]).steps);
      return !saysOne(all, signs) ? [] : held(held(found, `alone ${file}`, () => new Map()), name, () => walkFrom(file, [name], calledOn()).steps);
    };
    return { stoodAt, unsaid, alone };
  };
  /** What a function by `name` that `file` makes, or takes of another, says as surely as it did. */
  const surelyBy = (file, name) => held(heldIn(surely, '', file, () => new Map()), name, () => {
    const now = madeAt('', file).get(name) || [];
    const then = now.every(sureOf) ? [] : firstOf(file, (state) => madeAt(state, file).get(name)) || [];
    return now.flatMap((step) => {
      const said = sureOf(step) ? step : then.find((each) => grown(each, step));
      return said ? wordsOf(said) : [...(step.waits.length === 0 ? surelyIn(step) : []), ...step.calls.map((call) => call.name).filter((call) => callsStill(then, now, call, file))];
    });
  });
  /** What the tests of `file` say that run, as `runs` tells: `says`, whether one says a name, and what is said where that is not so. */
  const seenFrom = (file, runs, { stoodAt, unsaid, alone }) => {
    const [spoke, found] = [new Map(), new Map()];
    /** The names that a running test says for sure, or that a function does which one of them names, as surely as it did. */
    const reached = () => held(found, 'reached', () => {
      const names = new Set([...saidAt(file).names.keys()].filter(says));
      for (const name of names) surelyBy(file, name).forEach((word) => names.add(word));
      return names;
    });
    // What a running test of the file says, in a step it surely does or did at the item's start, is no name of a step of its own.
    const says = (name) => held(spoke, name, () => (saidAt(file).names.get(name) || []).some(({ one, step }) => runs(one) && (sureOf(step) || stoodAt(step) || staysIn(one, step) || stillCalls(one, name))));
    // Nor is, for one that calls something, what two tests said there.
    const known = ({ calls }) => (calls.length > 0 ? (name) => says(name) || common().has(name) : says);
    /** What `find` gives first of what is said where `step`, which no test surely runs any more, may not run: under a skip, and in a running test behind what it did not wait for, or null. */
    const beside = (step, find) => {
      const at = find(unsaid().muted);
      if (at) return at;
      for (const { waits, said } of unsaid().waiting) {
        const place = find(said);
        if (place && !within(waits, step.waits)) return place;
      }
      return null;
    };
    /** Where a step stands in code that may not run, in its very words or in what those mean, which alone counts where `meant` is set, or null. */
    const whereIs = (step, meant = false) => beside(step, (said) => said.whereIs([...new Set([meant ? step.full : step.key, step.full])]));
    /** Whether a running test does a step by the same key, and what that means is another now. */
    const other = ({ key, full }) => full !== key && !(indexAt('', file).get(key) || []).some(({ one, step }) => runs(one) && step.full === full);
    /** Where one of the `names` of a step stands there, in what the item put there alone where `fresh` is set, or null. */
    const named = (step, names, fresh = false) => beside(step, (said) => said.whereNamed(names, fresh));
    /** Where a step stands there that says a name of `step` with one of the signs `went` of it, or null. */
    const inPart = (step, went, fresh = false) => beside(step, (said) => said.whereSaid(went, tellsOf(step, went, behind, fresh), handsOf(step, went, alone, fresh)));
    return { says, reached, known, whereIs, other, named, inPart, less: new Map() };
  };
  const seen = (one) => held(classes, `${one.file}\n${kindOf(one)}`, () => {
    const { runs, loops, times } = besideOf(one);
    // Where the same tests run the same is said.
    const on = [from, ''].map((state) => testsAt(state).map((each) => (loops(each) ? 2 : Number(runs(each)))).join('')).join(' ');
    return { runs, times, ...held(views, `${one.file} ${on}`, () => seenFrom(one.file, runs, held(crowds, on, () => crowdOf(runs, loops)))) };
  });

  /** Whether more than one test calls `name` as often as it did: it is what the tests drive, and tells none from another. One that runs no more is told by itself. */
  const shared = (name) => held(once, `shared ${name}`, () => testsAt('').filter((one) => one.state < OFF && stillCalls(one, name)).length > 1);

  /** Whether one of `nows` says `name`, as a `call` or as any other word, as often as the steps `then` of what `home` names by its file and state, and means the same by it. */
  const keeps = (then, nows, name, call, { state, file }) => held(held(kept, then, () => new Map()), `${call} ${name}`, () => nows.some((now) => asOften(then, now, name, call, stillAt(state, file))
    && !(call && (givesAnew(then, now, name) || anewAt(state, file).has(name) || fromAnew(state, file, then, now, name)))));
  /** Where a call of `step` stands in code that may not run where none of `nows` makes it as often, or null. */
  const lessOf = (step, then, nows, { named }, home) => named(step, nows.length === 0 ? [] : step.calls.map(({ name }) => name).filter((name) => !keeps(then, nows, name, true, home)));
  /** Where a part of `step`, one of the steps `then`, that none of `nows` says any more stands in code that may not run, or null. */
  const partOf = (step, then, nows, inPart) => {
    if (nows.length === 0) return inPart(step, [...signsOf(step)].filter((sign) => !wordsOf(step).some((name) => driven(name).has(sign))), true);
    const found = nows.map((now) => inPart(step, wentOf(step, then, now)));
    return found.every(Boolean) ? found[0] : null;
  };
  /** The same of `step` as a whole, which stands in the same words and means something else now. */
  const elseOf = (step, then, nows, view, home) => view.whereIs(step, true) || partOf(step, then, nows, view.inPart) || lessOf(step, then, nows, view, home);
  /** The signs of what the running tests say with `name`. */
  const driven = (name) => held(once, `driven ${name}`, () => new Set(testsAt('').filter((one) => one.state < OFF).flatMap(stepsOf).filter((step) => sureOf(step) && wordsOf(step).includes(name)).flatMap((step) => [...signsOf(step)])));
  /**
   * Where `step`, one of the steps `then` that no test surely runs any more, came back in code that may not run, or null: its very words
   * always, and a name of it where none of `nows`, each the steps of what does it now, calls as often what it calls. Where nothing is in
   * the place of a test that is `lost`, to other items, a name the tests beside it share tells nothing.
   */
  const placeOf = (step, then, nows, { whereIs, named, known, inPart }, home, lost = false) => {
    const there = whereIs(step) || partOf(step, then, nows, inPart);
    if (there) return there;
    const calls = [...new Set(step.calls.map(({ name }) => name))];
    const own = [...step.names].filter((name) => !known(step)(name));
    const less = calls.filter((name) => !keeps(then, nows, name, true, home) && !(lost && shared(name)));
    if (calls.length > 0) return less.length === 0 ? null : named(step, [...less, ...own], lost);
    return named(step, own.filter((name) => !keeps(then, nows, name, false, home)), lost);
  };
  /**
   * What the steps of a function by `name`, as `file` of a state names it, are to those it has `now`: the steps themselves, `inner`, the
   * first of now that is `turned`, those that are `gone`, and those that say what they did and mean something else, `other`.
   */
  const madeFrom = (state, file, name, now) => held(heldIn(froms, state, file, () => new Map()), `${name} ${now.length > 0}`, () => {
    const inner = (madeAt(state, file).get(name) || []).filter((step) => !opens(step, now));
    const gone = inner.filter((step) => !now.some((each) => does(step, each, state, file) || (each.full === step.full && does({ ...step, key: each.key }, each, state, file) && wentOf(step, inner, now).length === 0)));
    const homes = [file, ...new Set([...takesAt('', file).values()].flat().flatMap(({ spec }) => filesBy(spec, file)))];
    const other = inner.filter(({ key, full }) => now.some((each) => each.key === key) && !now.some((each) => each.full === full));
    return { inner, gone, other, turned: turnedIn(state, homes, inner, now, gone.flatMap((step) => givesOf(step, now))) };
  });
  /** What a function by `name`, as the file of the test `one` of `state` names it, does no more where that came back, as `comesBack` gives it. */
  const lessBy = (name, { one, state }, view, away) => held(view.less, `${state}:${name}:${away}`, () => {
    const now = view.reached().has(name) ? madeAt('', one.file).get(name) || [] : [];
    const { inner, gone, other, turned } = madeFrom(state, one.file, name, now);
    if (turned) return { step: turned, place: null };
    for (const step of gone) {
      // What a name does may stand behind more now.
      if (now.some(({ key }) => key === step.key)) return { step, place: null };
      const place = view.times('', step) === 0 && placeOf(step, inner, now.length > 0 ? [now] : [], view, { state, file: one.file }, away);
      if (place) return { step, place };
    }
    for (const step of other) {
      const place = elseOf(step, inner, [now], view, { state, file: one.file });
      if (place) return { step, place };
    }
    // Or be done by another of that name.
    const isOther = (inner.length === 0 || gone.length > 0) && sourceAt(state, one.file, name) !== sourceAt('', one.file, name) && view.says(name);
    return isOther ? { step: { key: name }, place: null } : null;
  });
  /** The `step` that the test `one` of `state` ran and that comes back where it may not run, its own or one of what it names in its file, with its `place`, or null. */
  const comesBack = ({ one, state }) => {
    const view = seen(one);
    const { runs, times, whereIs, other } = view;
    const [steps, home] = [stepsOf(one), { state, file: one.file }];
    const nows = heirsOf(one).filter(runs).map(stepsOf);
    const away = nows.length === 0 && theirs(one);
    const turned = nows.map((now) => turnedIn(state, [one.file], steps, now)).find(Boolean);
    if (turned) return { step: turned, place: null };
    const found = (some) => some.map((step) => ({ step, place: placeOf(step, steps, nows, view, home, away) })).find(({ place }) => place);
    /** Whether what is in its place still does a step, and, for `more`, in an object with more in it. */
    const stays = (step, more) => nows.some((now) => now.some((each) => !(more && each.key === step.key) && saysAll(step, each) && standsIn(step, each, state, one.file)));
    const lost = found(steps.filter((step) => !idles(step) && times('', step) === 0 && !stays(step)));
    if (lost) return lost;
    for (const step of steps.filter((each) => other(each) && !stays(each, true))) {
      const place = elseOf(step, steps, nows, view, home);
      if (place) return { step, place };
    }
    // Where fewer tests do its steps than did, more than half of them back are a test like it that is muted, and one is where the test in its place has it no more.
    const fewer = steps.filter((step) => times('', step) < times(state, step));
    const again = fewer.filter((step) => whereIs(step));
    if (again.length * 2 > steps.length) return { step: again[0], place: whereIs(again[0]) };
    const others = fewer.length === 0 ? [] : fileAt('', one.file).tests.filter((other) => (other.title === one.title || !ran.stood(other.title)) && carries(other, one));
    const left = others.length > 0 && found(fewer.filter((was) => !stays(was) && !others.some((other) => stepsOf(other).some((step) => step.key === was.key))));
    if (left) return left;
    const open = new Set(steps.flatMap(wordsOf));
    for (const name of open) {
      if (away && shared(name)) continue;
      const less = lessBy(name, { one, state }, view, away);
      if (less) return less;
      for (const word of (madeAt(state, one.file).get(name) || []).flatMap(wordsOf)) open.add(word);
    }
    return null;
  };
  /** All that `comesBack` reads of a test and of its file in a state, as one text: a commit leaves most tests of a file as they were. */
  const sameAs = ({ one, state }) => {
    const { file, title, path } = one;
    const home = heldIn(homes, state, file, () => {
      const { parts } = fileAt(state, file);
      return JSON.stringify(parts.map(({ key, taken }) => [key, taken && filesBy(taken.spec, file).map((each) => textAt(state, each))]));
    });
    return JSON.stringify([file, title, path, home, kindOf(one), stepsOf(one).map(({ key, waits }) => [key, waits, indexAt(state, file).get(key).length])]);
  };
  /** The first that comes back, seen from each test that ran, or null. */
  const anyBack = () => held(once, 'back', () => {
    if (near.length > 1) readAll(near);
    const told = new Set();
    for (const each of ranBefore()) {
      const same = sameAs(each);
      if (told.has(same)) continue;
      told.add(same);
      const back = comesBack(each);
      if (back) return { ...back, one: each.one };
    }
    return null;
  });

  /** Whether `one` runs on under another title. */
  const runsOn = (one) => fileAt('', one.file).tests.some((other) => other.title !== null && !ran.stood(other.title) && carries(other, one, true) && broughtBy(one, other.title));

  const judged = ({ call, file, state }) => {
    const one = fileAt(state, file).tests.find(({ open }) => open === call.open);
    if (one?.made !== false) return { by: 'unread' };
    if (!runsOn(one) && !theirs(one)) return { by: 'half' };
    // What it did itself says more than what another did.
    const back = anyBack() && (comesBack({ one, state }) || anyBack());
    return back && { by: 'step', step: back.step.key, ...(back.place && { at: back.place }), ...(back.one && back.one.title !== one.title && { of: back.one.title }) };
  };
  return (gone) => held(told, `${gone.state}:${gone.file}:${gone.call.open}`, () => {
    try {
      return load.failed ? { by: load.failed } : judged(gone);
    } catch (error) {
      // What fails to be judged is not proven, and what else is gone is judged by the same files.
      load.failed = error instanceof RangeError ? 'size' : 'unread';
      return { by: load.failed };
    }
  });
}

module.exports = { wentOver };
