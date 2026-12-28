'use strict';

/**
 * What a step says that tells it from another which calls the same (run-test-went.cjs): its signs. They are the values in it, how it
 * looks at one, the names in it that its test gives nothing, what it calls something on, and that it is waited for, each read with
 * what a name in it is given. What a lost step said and nothing in its place says any more is what went. Where a step that may not
 * run says that with a name of the lost one, that step came back, though in other words. What only stands in its place now is no sign.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { held, wordsOf } = require('./run-test-states.cjs');
const { LOOKS, NAME, WAITS, WORD, chainOf, looksIn, pairsOf, saidIn, wordsIn } = require('./run-test-tokens.cjs');

/** A value that many steps say, which is a sign only with all else that the lost step said. */
const COMMON = /^(?:[01]|true|false|null|undefined|'')$/;
const VALUE = /^(?:['`\d]|\/.|(?:true|false|null|undefined)$)/;
/** A sign that is no value and no name: `await`, and how a value is looked at, `. toBe`. */
const MANNER = /^(?:await$|\. )/;

const [signs, meant, places, labels, tolds, owns, fars] = [new WeakMap(), new WeakMap(), new WeakMap(), new Map(), new WeakMap(), new WeakMap(), new WeakMap()];
/** The names that the text of a step or of what stands around it makes for itself, in a loop or as what a function is given. */
const labelsIn = (text) => held(labels, text, () => [...text.matchAll(/(?:const|let|var) ([^=]*?) (?:=|of|in) |\(([^()]*)\) (?::[^=]*)?=>|([\w$]+) =>|function (?:[\w$]+ )?\(([^()]*)\)/g)].flatMap((found) => wordsIn(found.slice(1).join(' '))));
/** The tokens of a step, each name with one value as that. */
const meanOf = (step) => held(meant, step, () => (step.mean ? step.mean(step.said) : step.said || []));

/** The tokens of a step without each call that `made` tells of by its text, and its await: a running test makes that as well. */
function besides(step, made) {
  const tokens = meanOf(step);
  const spans = saidIn(tokens).calls.filter(({ text }) => text !== null && made(text)).map(({ at, text }) => {
    const to = pairsOf(tokens).get(tokens.indexOf('(', at));
    let from = to;
    for (let left = text.length - tokens[to].length; left > 0; left -= tokens[from].length + 1) from -= 1;
    return [tokens[from - 1] === 'await' ? from - 1 : from, to];
  });
  return spans.length === 0 ? null : tokens.filter((_, at) => !spans.some(([from, to]) => from <= at && at <= to));
}

/** The signs of a step, as the head of this file says. */
const signsOf = (step) => held(signs, step, () => signsIn(step, meanOf(step)));
/** Those that `tokens` of it say. */
function signsIn(step, tokens) {
  const pairs = pairsOf(tokens);
  const looks = looksIn(tokens, pairs);
  const own = new Set([tokens.join(' '), ...(step.head ? [step.head] : []), ...(step.waits || [])].flatMap(labelsIn));
  const found = new Set();
  tokens.forEach((token, at) => {
    if (VALUE.test(token) || token === 'await') found.add(token);
    else if (!NAME.test(token) || WORD.test(token) || WAITS.test(token) || LOOKS.test(token)) return;
    else if (looks.has(at)) found.add(`. ${token}`);
    else if (tokens[at - 1] === '.' || !own.has(token)) found.add(token);
  });
  for (const { at, text } of saidIn(tokens).calls) {
    const on = text !== null && tokens[at - 1] === '.' ? chainOf(tokens, pairs, at, at) : null;
    if (on !== null && !own.has(on.split(' ')[0])) found.add(on);
  }
  return found;
}
/** The words of a step, also of what its names mean. */
const saysOf = (step) => held(places, step, () => new Set([...wordsOf(step), ...wordsOf(saidIn(meanOf(step)))]));
/** The names a lost step is told by: `some` of what it or a name in it calls, or else `all` it says. */
const toldBy = (step) => held(tolds, step, () => {
  const calls = [step, saidIn(meanOf(step))].flatMap((said) => said.calls.map(({ name }) => name));
  return calls.length > 0 ? { names: [...new Set(calls)], by: 'some' } : { names: [...step.names], by: 'every' };
});

/** The `steps` that say a name, by that, and what one of them says with all that looks at what it gives, `still`. `waited` are the names whose value the test waits for. */
function saidAmong(steps, waited) {
  const [by, stills] = [new Map(), new Map()];
  for (const step of steps) for (const name of saysOf(step)) held(by, name, () => new Set()).add(step);
  const near = (names) => [...new Set(names.flatMap((name) => [...(by.get(name) || [])]))];
  const still = (like) => held(stills, like, () => {
    const all = new Set([like]);
    for (const each of all) near(each.gives).forEach((other) => all.add(other));
    return new Set([...all].flatMap((each) => [...signsOf(each), ...(each.awaited || each.handed || wordsOf(each).some((name) => waited.has(name)) ? ['await'] : [])]));
  });
  return { near, still };
}
const among = new WeakMap();
/** What the steps `now` say in the place of the steps `then`: all of them, `every`, and those that did not stand there in the same words, `fresh`. */
const placeFor = (then, now) => held(held(among, then, () => new Map()), now, () => {
  const stood = new Set(then.map(({ key, full }) => `${key}\n${full}`));
  const waited = new Set(now.filter(({ awaited }) => awaited).flatMap(({ gives }) => gives));
  return { every: saidAmong(now, waited), fresh: saidAmong(now.filter(({ key, full }) => !stood.has(`${key}\n${full}`)), waited) };
});

/** What `step`, one of the steps `then`, said and what is most like it among the steps `now` in its place, with all that looks at what that gives, does not say. */
function wentOf(step, then, now) {
  const [said, { names }, { every, fresh }] = [[...signsOf(step)], toldBy(step), placeFor(then, now)];
  const near = fresh.near(names);
  // Where all that says a name of it stood before, each of those may stand for it.
  if (near.length === 0) return said.filter((sign) => !every.near(names).some((each) => signsOf(each).has(sign)));
  const rests = near.map((like) => said.filter((sign) => !fresh.still(like).has(sign)));
  // Which of two that are as like it is meant does not show.
  const least = Math.min(...rests.map(({ length }) => length));
  return [...new Set(rests.filter(({ length }) => length === least).flat())];
}

/** The signs of what is `said`, one of `texts` of run-test-muted.cjs, beside what a running test says as well. */
const ownOf = (said) => held(owns, said, () => {
  const left = besides(said.step, said.made);
  return left === null ? signsOf(said.step) : signsIn(said.step, left);
});
/** The `words` and the `signs` of a list of steps: many a lost step is held against each. */
const farOf = (steps) => held(fars, steps, () => ({ words: new Set(steps.flatMap((one) => [...saysOf(one)])), signs: new Set(steps.flatMap((one) => [...signsOf(one)])) }));

/**
 * Tells of a step that may not run, one of `texts` of run-test-muted.cjs, whether it says a name of the lost `step` with one of the signs
 * `went` of it, a name that did not stand there where `fresh` is set. `behind` gives the steps that what a step of a file calls does, and
 * those in turn: `checks(5)` says 5 to all that `checks` does.
 */
const tellsOf = (step, went, behind, fresh) => (entry) => {
  const [{ names: all, by }, own, { step: each, place, stood }] = [toldBy(step), ownOf(entry), entry];
  const found = went.filter((sign) => own.has(sign));
  if (found.length === 0) return false;
  const names = fresh ? all.filter((name) => !stood(name)) : all;
  /** Whether that is so by the names in `words` and `some` of what went, `more` being all signs there. */
  const tells = (some, words, more) => {
    const said = names.filter((name) => words.has(name));
    if (by === 'every' && said.length < all.length) return false;
    // How a name was looked at is a sign where both say themselves what they call, and no value of that look went: at another it is another look.
    const looked = wordsOf(each).some((name) => said.includes(name)) && !went.some((sign) => VALUE.test(sign));
    return some.some((sign) => !COMMON.test(sign) && (looked || !MANNER.test(sign)) && (by === 'every' ? !all.includes(sign) : said.some((name) => name !== sign)))
      || (some.some((sign) => COMMON.test(sign)) && [...signsOf(step)].every((sign) => COMMON.test(sign) || MANNER.test(sign) || more.has(sign)));
  };
  if (tells(found, saysOf(each), signsOf(each))) return true;
  const far = farOf(behind(each, place.file));
  return tells(found, far.words, { has: (sign) => signsOf(each).has(sign) || far.signs.has(sign) });
};

module.exports = { signsOf, tellsOf, wentOf };
