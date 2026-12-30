'use strict';

/**
 * What a test lost of what it did in a state of the files of an item (run-test-under.cjs), by what the tests in its place do now, themselves and
 * through the functions they surely call (run-test-done.cjs).
 *
 * A step is lost where none of those says it any more, in its words or in what they mean, or where it stands behind something new: a condition,
 * a loop or an early end that it did not stand behind before. What stands in other words around it, or asks for something that is another now, does
 * not show whether it is lost. Nor is a step lost that as many running tests of the file do as did. Of a test that is gone, with nothing in its place, that
 * is each that a running test does.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { MAY, NOT, OTHER, SURE, asksIn, handedTo, kindOf, paramsOf, skipsTest } = require('./run-test-behind.cjs');
const { OFF } = require('./run-test-calls.cjs');
const { LITERAL, tokensOf } = require('./run-test-followed.cjs');
const { askedIn, noMore, saysAll } = require('./run-test-often.cjs');
const { givenOver } = require('./run-test-overs.cjs');
const { groupBy, held, heldIn, opens } = require('./run-test-states.cjs');
const { SKIPPED, UNSURE } = require('./run-test-steps.cjs');
const { NAME, WORD, codeOf, saidIn } = require('./run-test-tokens.cjs');

const NONE = [];
const bare = (text) => text.replace(/ changed$/, '');
/** Whether the text of a step says `form` by itself, and not of another thing, `desk . opens ( shop )`: where that begins, or -1. */
const placeIn = (text, form) => {
  const [said, asked] = [` ${text} `, ` ${form} `];
  for (let at = said.indexOf(asked); at >= 0; at = said.indexOf(asked, at + 1)) if (!/ \??\.$/.test(said.slice(0, at))) return at;
  return -1;
};
const [LANGUAGE, shown, texts] = [new Set(Object.getOwnPropertyNames(globalThis)), new WeakMap(), new WeakMap()];
/** Whether an entry of what a test does tells it from any other code: a value or a name of the project is in it, and it is no list of names that are handed back. */
const tells = (entry) => held(shown, entry, () => entry.mean.some((token) => LITERAL.test(token))
  || (entry.tokens.some((token) => /^(?:\(|=|`.*)$/.test(token)) && entry.tokens.some((token, at) => NAME.test(token) && !WORD.test(token) && !LANGUAGE.has(token) && !/^\??\.$/.test(entry.tokens[at - 1] || ''))));
/** What an entry stands behind, each text once. */
const standsBehind = (entry) => held(texts, entry.behind, () => new Map(entry.behind.map((each) => [bare(each.text), each])));

/** Tells it over the states of an item's tree, by what is followed there, and by what of run-test-went.cjs tells what a test is now: `heirsOf`, `heldAt` and `turnedIn`. */
function lostOver(states, { leadsTo, walk }, { doneBy, standsAt }, { heirsOf, heldAt, turnedIn }) {
  const { fileAt, ownAt, testsAt } = states;
  const [exacts, kinds, crowds, worded, theirs, counts, overs, verdicts] = [new WeakMap(), new Map(), new Map(), new Map(), new WeakMap(), new Map(), new Map(), new WeakMap()];
  /** How surely a function that a step hands to the call `name`, as `at` of what it gives that, is run no more than now: one of a package may do so later. */
  const runsNot = (file, name, at) => {
    const said = [name, '(', ')'];
    const steps = leadsTo('', file, { ...saidIn(said), said, gives: NONE, waits: NONE, key: '' }, NONE, () => false).flatMap(([by, own]) => ownAt('', by).get(own) || NONE);
    if (steps.length === 0) return MAY;
    const [param] = paramsOf(steps[0].head ?? steps[0].key)[at] ?? NONE;
    const using = steps.filter((step) => !opens(step, NONE) && step.said.includes(param));
    const calls = using.filter(({ said: tokens }) => tokens.some((token, index) => token === param && tokens[index + 1] === '('));
    return using.length === 0 ? SURE : calls.some((step) => step.waits.every((text) => text === steps[0].head || kindOf(text) === NOT)) ? NOT : MAY;
  };
  /** How surely what an entry stands behind may keep it from being done. */
  const hinders = ({ text, file, rows }) => {
    const kind = kindOf(text);
    if (kind === MAY) return held(kinds, `${file}\n${text}`, () => { const { name, at } = handedTo(text) ?? {}; return name ? runsNot(file, name, at) : MAY; });
    if (kind !== null) return kind;
    if (rows !== null) return rows.length > 0 ? NOT : SURE;
    return held(kinds, `${file}\n${text}`, () => {
      const tokens = tokensOf(text);
      if (/[({]$/.test(text)) return SURE;
      const called = walk('', file, [{ ...saidIn(tokens), said: tokens, gives: NONE, waits: NONE, key: text }]).filter(({ far }) => !far).map(({ step }) => step.said);
      return called.some(skipsTest) ? SURE : Number(SKIPPED.test(codeOf(tokens)));
    });
  };
  /** Whether a function by `name` of `file` is given another way further down in it than it was in a state: that is not what it says. */
  const isOver = (state, file, name) => name !== null && name !== '' && held(heldIn(overs, state, file, () => new Map()), name, () => givenOver(...[state, ''].map((each) => ownAt(each, file).get('') || NONE), name));
  /** How surely the entry `now` stands behind something that `was` of a state did not. */
  const behindNew = (now, was, state) => {
    const had = standsBehind(was);
    /** How surely a condition that stood there keeps it so by the values that are given to it now. */
    const turned = ({ text, given }, before) => {
      const others = tokensOf(text).filter((token) => given.get(token)?.join(' ') !== before.given.get(token)?.join(' '));
      return others.length === 0 ? NOT : others.some((name) => asksIn(text).has(name)) ? MAY : OTHER;
    };
    let most = isOver(state, now.file, now.name) ? SURE : NOT;
    for (const each of standsBehind(now).values()) {
      const before = had.get(bare(each.text));
      most = Math.max(most, !before ? hinders(each) : Math.min(hinders(each), each.step !== now.step && isTurned(each, before, state) ? MAY : turned(each, before)));
      if (most === SURE) return SURE;
    }
    const same = now.file === was.file && now.name === was.name;
    // What is new there and keeps nothing from being done, `test.step('it', async () => {`, asks for nothing.
    const waits = now.step.waits.filter((text) => had.has(bare(text)) || !/[({]$/.test(text));
    return most < MAY && same && (!noMore(waits, was.step.waits, heldAt(state, now.file), askedIn(now.step, true), true) || isTurned(now, was, state)) ? MAY : most;
  };
  /** Whether a condition of a step asks for something that is another now. */
  const isTurned = (now, was, state) => now.step.waits?.length + askedIn(now.step, true).length > 0 && turnedIn(state, [now.file], [was.step], [now.step]) !== null;

  /** What the tests of a file do in a state: each entry once, since most is what many do by the same helpers, with the tests that do it, `testsOf`, and those that say a text, `by`. */
  const crowdAt = (state, file) => heldIn(crowds, state, file, () => {
    const [testsOf, by] = [new Map(), new Map()];
    for (const one of fileAt(state, file).tests) for (const entry of doneBy({ one, state })) held(testsOf, entry, () => new Set()).add(one);
    for (const entry of testsOf.keys()) for (const said of new Set([...entry.words, entry.full])) held(by, said, () => []).push(entry);
    return { testsOf, by };
  });
  /** The entries of the tests of a file now by each word they say. */
  const wordsAt = (file) => held(worded, file, () => {
    const by = new Map();
    for (const entry of crowdAt('', file).testsOf.keys()) for (const word of new Set([...entry.words, entry.full].flatMap((said) => said.split(' ')))) held(by, word, () => []).push(entry);
    return by;
  });
  /** Those entries that may say `form` of a step: they have the word of it that the fewest have. */
  const sayingIn = (file, form) => {
    const by = wordsAt(file);
    return form.split(' ').map((word) => by.get(word) || NONE).reduce((least, some) => (some.length < least.length ? some : least));
  };
  /** How surely the entry `now` does not do `was` of a state, or null where it says no such thing. */
  const lacks = (now, was, state) => {
    if (was.key[0] === '{' && saysAll(was, now)) return behindNew(now, was, state);
    let least = null;
    for (const [text, form] of [...now.words.flatMap((text) => was.words.map((form) => [text, form])), [now.full, was.full]]) {
      // What a name in it means is said where that is given.
      const at = text === form ? 0 : now.words.includes(text) ? placeIn(text, form) : -1;
      if (at < 0 || (text !== form && / \. (?:catch|allSettled)$/.test(` ${text} `.slice(at + form.length + 1).split(' ').slice(0, 3).join(' ')))) continue;
      const before = text === form ? NONE : ` ${text} `.slice(0, at).split(' ').filter((token) => UNSURE.has(token));
      const more = before.length === 0 ? NOT : before.every((token) => /^(?:=>|function)$/.test(token)) ? MAY : SURE;
      least = Math.min(least ?? SURE, Math.max(more, behindNew(now, was, state)));
      if (least === NOT) return NOT;
    }
    return least;
  };
  /** How surely each test of `file` that says `was` of a state now does it no more. One that is not told of says it nowhere. */
  const toldIn = (file, was, state) => held(held(verdicts, was, () => new Map()), file, () => {
    const [{ testsOf }, told] = [crowdAt('', file), new Map()];
    for (const now of was.key[0] === '{' ? testsOf.keys() : new Set([...was.words, was.full].flatMap((form) => sayingIn(file, form)))) {
      const least = lacks(now, was, state);
      if (least !== null) for (const one of testsOf.get(now)) told.set(one, Math.min(told.get(one) ?? SURE, least));
    }
    return told;
  });
  /** How surely the test `one` of now does `was` of a state no more. Most say it as they did, so those that say just that are asked first. */
  const goneFrom = (one, was, state) => {
    const all = doneBy({ one, state: '' });
    const by = held(exacts, all, () => groupBy(all, ({ key }) => key));
    let least = SURE;
    for (const some of [by.get(was.key) || NONE, all]) {
      for (const now of some) {
        least = Math.min(least, lacks(now, was, state) ?? SURE);
        if (least === NOT) return NOT;
      }
    }
    return least;
  };

  /** Whether a test runs now as surely as `one` of a state did. */
  const runsAs = (now, one) => now.state < OFF && (now.state === 0 || one.state !== 0) && standsAt({ one: now, state: '' }).every((each) => one.gates.some((text) => bare(text) === bare(each.text)) || hinders(each) !== SURE);
  /** The tests that are in the place of `one` now and run: each by its path, or else what it is told to run on as, or a test by that path in another file. */
  const placeOf = ({ one, state }) => held(held(theirs, one, () => new Map()), state, () => {
    const many = fileAt('', one.file).by.get(one.path) || NONE;
    // A test that stood beside it by its title is in no place but its own.
    const stood = fileAt(state, one.file).by;
    const near = (many.length > 1 ? many : heirsOf(one)).filter((now) => (now.path === one.path || !stood.has(now.path)) && runsAs(now, one));
    const some = near.length > 0 || one.title === null ? near : testsAt('').filter((now) => now.file !== one.file && now.path === one.path && runsAs(now, one));
    return { some, many: many.length > 1 };
  });
  /** How many tests of its file do `was` of the test `one`: `then`, in its state, and `now`, as surely. */
  const timesOf = (was, { one, state }) => held(held(counts, was, () => new Map()), JSON.stringify([one.state, one.gates]), () => {
    const { by, testsOf } = crowdAt(state, one.file);
    const then = new Set([...was.words, was.full].flatMap((said) => by.get(said) || NONE).flatMap((entry) => [...testsOf.get(entry)]).filter((each) => each.state < OFF));
    return { then: then.size, now: [...toldIn(one.file, was, state)].filter(([each, gone]) => gone < MAY && runsAs(each, one)).length };
  });

  /**
   * What the test `one` of a state may have lost, each with how surely what stands in its place says it no more, `gone`, and `sure`, which tells that with
   * what the other tests of its file do. A condition of a helper that asks it of another value is what the call of that says, which is lost itself.
   */
  const lostBy = (each) => {
    const { some, many } = placeOf(each);
    const isGone = (was) => Math.min(SURE, ...some.map((now) => goneFrom(now, was, each.state)));
    return doneBy(each).filter(tells).map((was) => ({ was, gone: isGone(was) })).map(({ was, gone }) => ({ was, gone: gone !== OTHER ? gone : was.name === null ? MAY : NOT })).filter(({ gone }) => gone !== NOT || many)
      .map((lost) => ({ ...lost, sure: () => {
        const { then, now: still } = timesOf(lost.was, each);
        if (still === 0) return lost.gone === NOT ? SURE : lost.gone;
        if (still >= then) return NOT;
        return some.length === 0 ? NOT : lost.was.name === null ? lost.gone || SURE : MAY;
      }, fewer: () => { const { then, now: still } = timesOf(lost.was, each); return some.length === 0 && lost.was.name === null && still < then; } }));
  };
  return { hinders, lostBy, placeOf };
}

module.exports = { lostOver, placeIn, tells };
