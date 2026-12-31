'use strict';

/**
 * What a step says that tells it from another which calls the same (run-test-went.cjs): its signs. They are the values in it, how it
 * looks at one, the names in it that its test gives nothing, what it calls something on, and that it is waited for, each read with
 * what a name in it is given. What a lost step said and nothing in its place says any more is what went. Where a step that may not
 * run says that with a name of the lost one, that step came back, though in other words. What only stands in its place now is no sign.
 * A name in the hole of a template is one that the step says, but for a name that the lost step said outside one: a message is no check.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { createHash } = require('node:crypto');

const { held, wordsOf } = require('./run-test-states.cjs');
const { LOOKS, NAME, WAITS, WORD, chainOf, codeOf, looksIn, pairsOf, saidIn, wordsIn } = require('./run-test-tokens.cjs');

/** A value that many steps say, which is a sign only with all else that the lost step said. */
const COMMON = /^(?:[01]|true|false|null|undefined|'')$/;
const VALUE = /^(?:['`\d]|\/.|(?:true|false|null|undefined)$)/;
/** A sign that is no value and no name: `await`, and how a value is looked at, `. toBe`. */
const MANNER = /^(?:await$|\. )/;

const [signs, meant, places, labels, tolds, owns, fars, handed, given, solids, values, spots] = [new WeakMap(), new WeakMap(), new WeakMap(), new Map(), ...Array.from({ length: 8 }, () => new WeakMap())];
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
/** Those that it says itself, and not in the hole of a template alone. */
const solidOf = (step) => held(solids, step, () => (meanOf(step).some((token) => token[0] === '`') ? signsIn(step, meanOf(step), false) : signsOf(step)));
/** What tells of another step whether it says `sign` as `step` did: a message that names what a check looked for does not look for it. */
const saysAs = (step, sign) => (solidOf(step).has(sign) ? solidOf : signsOf);
/** Those that `tokens` of a step say, what stands in the hole of a template by its name as well where `holes` is set. */
function signsIn(step, tokens, holes = true) {
  const pairs = pairsOf(tokens);
  const looks = looksIn(tokens, pairs);
  const own = new Set([tokens.join(' '), ...(step.head ? [step.head] : []), ...(step.waits || [])].flatMap(labelsIn));
  const found = new Set();
  tokens.forEach((token, at) => {
    if (VALUE.test(token) || token === 'await') {
      found.add(token);
      if (holes && token[0] === '`') wordsIn(codeOf([token])).filter((name) => !WORD.test(name) && !own.has(name)).forEach((name) => found.add(name));
    }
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
  const still = (like, signsBy) => held(held(stills, signsBy, () => new Map()), like, () => {
    const all = new Set([like]);
    for (const each of all) near(each.gives).forEach((other) => all.add(other));
    return new Set([...all].flatMap((each) => [...signsBy(each), ...(each.awaited || each.handed || wordsOf(each).some((name) => waited.has(name)) ? ['await'] : [])]));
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
  if (near.length === 0) return said.filter((sign) => !every.near(names).some((each) => saysAs(step, sign)(each).has(sign)));
  const rests = near.map((like) => said.filter((sign) => !fresh.still(like, saysAs(step, sign)).has(sign)));
  // Which of two that are as like it is meant does not show.
  const least = Math.min(...rests.map(({ length }) => length));
  return [...new Set(rests.filter(({ length }) => length === least).flat())];
}

/** The signs of what is `said`, one of `texts` of run-test-muted.cjs, beside what a running test says as well. */
const ownOf = (said) => held(owns, said, () => {
  const left = besides(said.step, said.made);
  return left === null ? signsOf(said.step) : signsIn(said.step, left);
});
/**
 * Gives of a list of steps what `of` gives of all of them: whether that `has` a thing, and whether another such list `meets` it in one that is not `but`.
 * Each thing has its number in `numbers`, so what thousands of steps say is a row of bits.
 */
function rowsOf(of, numbers) {
  const kept = new WeakMap();
  let many = 0;
  const numbersOf = (step) => held(kept, step, () => Uint32Array.from(of(step), (one) => held(numbers, one, () => (many += 1) - 1)));
  return (steps) => {
    const said = steps.map(numbersOf);
    const bits = new Uint32Array((many >> 5) + 1);
    for (const some of said) for (const number of some) bits[number >> 5] |= 1 << (number & 31);
    /** That row's bit for a thing in the place `at` of it, or none. */
    const bitOf = (number, at) => (number >> 5 === at ? 1 << (number & 31) : 0);
    return {
      bits,
      has: (one) => { const number = numbers.get(one) ?? -1; return number >= 0 && (bits[number >> 5] & bitOf(number, number >> 5)) !== 0; },
      meets: (other, but) => { const number = numbers.get(but) ?? -1; return bits.some((some, at) => (some & other.bits[at] & ~bitOf(number, at)) !== 0); },
    };
  };
}
const [wordsBy, signsBy, stepsBy] = [rowsOf(saysOf, new Map()), rowsOf(signsOf, new Map()), rowsOf((step) => [step], new WeakMap())];
const rows = new Map();
/** The `words` and the `signs` of all of `steps`, and those `steps` themselves: one for each list of the same ones, since many a step runs what another does. */
function allOf(steps) {
  const own = stepsBy(steps);
  // What was numbered since only makes the row longer.
  const end = own.bits.findLastIndex((some) => some !== 0) + 1;
  return held(rows, createHash('sha1').update(own.bits.subarray(0, end)).digest('base64'), () => ({ words: wordsBy(steps), signs: signsBy(steps), steps: own }));
}
/** The same of a list that many a lost step is held against. */
const farOf = (steps) => held(fars, steps, () => allOf(steps));
/** Whether a list of steps says one of `some` signs. */
const saysOne = (steps, some) => some.some((sign) => farOf(steps).signs.has(sign));

/** The calls that `tokens` say, each with its `text`, but one in the brackets of another, or that something is taken of, `opens(shop).total`. */
function outerIn(tokens) {
  const pairs = pairsOf(tokens);
  const calls = saidIn(tokens).calls.filter(({ text }) => text !== null).map((call) => ({ ...call, end: pairs.get(tokens.indexOf('(', call.at)) }));
  return calls.filter(({ at, end }) => tokens[end + 1] !== '.' && !calls.some((other) => other.at < at && at < other.end));
}
/** The names a lost step is told by where a function says the rest of it: what it calls itself, or else all it says, or what a name in it stands for. What gives it all it looks at, `opens(shop)`, is what every test drives. */
const handedBy = (step) => held(handed, step, () => (step.calls.length > 0 ? [{ names: step.calls.map(({ name }) => name), by: 'some' }]
  : [{ names: [...step.names], by: 'every' }, { names: outerIn(meanOf(step)).map(({ name }) => name), by: 'some' }].filter(({ names }) => names.length > 0)));
/** The names that `tokens` say outside every bracket: `Page` and `pays` of `Page(shop).pays(desk)`. */
function headsIn(tokens) {
  let depth = 0;
  return tokens.filter((token) => {
    if (/^[([]$/.test(token)) depth += 1;
    if (/^[)\]]$/.test(token)) depth -= 1;
    return depth === 0 && NAME.test(token) && !WORD.test(token);
  });
}
/** Each call in a step, also by what its names mean: the `name` of what is called, or of what that is taken of, and what it says up to its last bracket, `words`. */
const callsIn = (step) => held(given, step, () => [...new Set([step.said || [], meanOf(step)].flatMap((tokens) => saidIn(tokens).calls.flatMap(({ text }) => text ?? [])))].flatMap((text) => {
  const own = text.split(' ');
  const { calls, names } = saidIn(own);
  const words = new Set([...calls.map((call) => call.name), ...names]);
  return headsIn(own).map((name) => ({ name, words }));
}));

/**
 * Whether what may not run, one of `texts` of run-test-muted.cjs, says by its `words` a name that the lost `step` is `told` by, one that
 * did not stand there where `fresh` is set, with `some` of the signs `went` of it, `more` being all signs there. `itself` is set where
 * it says both itself.
 */
function tellsBy({ step, went, fresh, told: { names, by } }, { step: each, stood }, { some, words, more, itself }) {
  const said = names.filter((name) => words.has(name) && !(fresh && stood(name)));
  if (by === 'every' && said.length < names.length) return false;
  // How a name was looked at is a sign where both say themselves what they call, and no value of that look went: at another it is another look.
  const looked = itself && wordsOf(each).some((name) => said.includes(name)) && !went.some((sign) => VALUE.test(sign));
  return some.some((sign) => !COMMON.test(sign) && (looked || !MANNER.test(sign)) && (by === 'every' ? !names.includes(sign) : said.some((name) => name !== sign)))
    || (some.some((sign) => COMMON.test(sign)) && [...signsOf(step)].every((sign) => COMMON.test(sign) || MANNER.test(sign) || more(sign)));
}
/**
 * Tells of a step that may not run whether it says a name of the lost `step` with one of the signs `went` of it, as `tellsBy` does.
 * `behind` gives the steps that what a step of a file calls does, and those in turn: `checks(5)` says 5 to all that `checks` does.
 */
const tellsOf = (step, went, behind, fresh) => (entry) => {
  const [own, { step: each, place }, lost] = [ownOf(entry), entry, { step, went, fresh, told: toldBy(step) }];
  const some = went.filter((sign) => own.has(sign));
  if (some.length === 0) return false;
  if (tellsBy(lost, entry, { some, words: saysOf(each), more: (sign) => signsOf(each).has(sign), itself: true })) return true;
  const far = farOf(behind(each, place.file));
  return tellsBy(lost, entry, { some, words: far.words, more: (sign) => signsOf(each).has(sign) || far.signs.has(sign), itself: true });
};
/**
 * Gives of the `calls` of a function by `name` in `file`, each with what it says, the first that says a name of the lost `step` where that
 * function says one of the signs `went` of it: `checks(card)` says of the card what `checks` looks for. `alone` gives the steps of such
 * a function, and those in turn, that no running test calls: one harness says most values.
 */
const handsOf = (step, went, alone, fresh) => ({ name, file, calls }) => {
  if (!calls.some(({ words }) => handedBy(step).some(({ names }) => names.some((one) => words.has(one))))) return undefined;
  const { signs: does } = farOf(alone(name, file, went));
  const some = went.filter((sign) => does.has(sign));
  return some.length === 0 ? undefined : calls.find(({ said, words }) => handedBy(step)
    .some((told) => tellsBy({ step, went, fresh, told }, said, { some, words, more: (sign) => signsOf(said.step).has(sign) || does.has(sign), itself: false })))?.said;
};
/**
 * Those of the signs `went` of the lost `step` that what is `said` under a skip (run-test-under.cjs) tells of it, itself or by all that it runs, `far`,
 * or null where it tells nothing. A sign counts there that it says itself, or that is one of `left` and that what only it runs says, `near`.
 */
function toldIn(step, went, said, { near, far }, left) {
  const own = ownOf(said);
  const some = went.filter((sign) => own.has(sign) || (near.signs.has(sign) && left().includes(sign)));
  if (some.length === 0) return null;
  const more = (sign) => signsOf(said.step).has(sign) || far.signs.has(sign);
  const words = { has: (word) => saysOf(said.step).has(word) || far.words.has(word) };
  return [toldBy(step), ...handedBy(step)].some((told) => tellsBy({ step, went, told }, said, { some, words, more, itself: true })) ? some : null;
}
/** Whether `toldIn` may tell anything of `step`, whichever of its signs went: how a value was looked at tells more where no value did. */
const everIn = (step, said, far) => [() => true, (sign) => !VALUE.test(sign)].some((which) => {
  const went = [...signsOf(step)].filter(which);
  return toldIn(step, went, said, far, () => went) !== null;
});
/**
 * The values among the signs `went` of the lost `step` that `each` may say by one of the names `open`, whose values do not show: it says what tells of
 * the step, and fewer values. Null where it may not.
 */
function hiddenIn(step, went, each, open) {
  if (open.length === 0) return null;
  const [gone, [mine, theirs]] = [went.filter((sign) => VALUE.test(sign)), [step, each].map((one) => held(values, one, () => [...signsOf(one)].filter((sign) => VALUE.test(sign)).length))];
  const [{ names, by }, words] = [toldBy(step), saysOf(each)];
  return gone.length > 0 && theirs < mine && names[by]((name) => words.has(name)) ? gone : null;
}
/** Those `found` of the list `some`, each once and in the order of that. */
function inOrder(some, found) {
  if (found.length < 2) return found;
  const at = held(spots, some, () => new Map(some.map((each, index) => [each, index])));
  return [...new Set(found)].sort((one, two) => at.get(one) - at.get(two));
}
/**
 * Gives of `some` that is said under a skip what may tell of a step by the signs `went` of it, in that order: all else tells nothing by `toldIn` or `hiddenIn`,
 * whatever `left` is there. That says such a sign, or alone runs what says one, or it says a name of the step beside one whose value does not show, by `hiddenBy`.
 * There is much of it, and each lost step asks a few times. What is gone through for a sign is told to `looks`.
 */
function tellingIn(some, hiddenBy, looks) {
  const [own, runs, words, open, ran] = [new Map(), new Map(), new Map(), [], new Map()];
  for (const each of some) {
    for (const sign of ownOf(each)) held(own, sign, () => []).push(each);
    held(runs, each.far().near, () => []).push(each);
    if (hiddenBy(each).length === 0) continue;
    open.push(each);
    for (const word of saysOf(each.step)) held(words, word, () => []).push(each);
  }
  const ranBy = (sign) => held(ran, sign, () => {
    looks(runs.size);
    return [...runs].flatMap(([{ signs: said }, all]) => (said.has(sign) ? all : []));
  });
  return (step, went) => {
    const { names } = toldBy(step);
    const hides = !went.some((sign) => VALUE.test(sign)) ? [] : names.length === 0 ? open : names.flatMap((name) => words.get(name) || []);
    return inOrder(some, [...went.flatMap((sign) => [...(own.get(sign) || []), ...ranBy(sign)]), ...hides]);
  };
}
/**
 * Those of the signs `went` of `step`, one of the steps `then`, that no running test hands to a function which says them: neither what is
 * most like it among the steps `now` in its place, nor `more`, what tests do since. `surely` gives the steps that a function surely does.
 */
function unhanded(step, went, { then, now, more }, surely) {
  const [{ names }, { every, fresh }] = [toldBy(step), placeFor(then, now)];
  const near = (fresh.near(names).length > 0 ? fresh : every).near(names).filter(({ sure, waits }) => sure && waits.length === 0);
  const calls = [...near, ...more].flatMap((each) => callsIn(each).map(({ name, words }) => ({ each, name, words })));
  return went.filter((sign) => !calls.some(({ each, name, words }) => {
    const { signs: does } = farOf(surely(name));
    return does.has(sign) && handedBy(step).some((told) => tellsBy({ step, went: [sign], told }, { step: each }, { some: [sign], words, more: (other) => signsOf(each).has(other) || does.has(other), itself: false }));
  }));
}

module.exports = { allOf, callsIn, everIn, handsOf, hiddenIn, inOrder, labelsIn, meanOf, saysAs, saysOne, signsOf, stepsBy, tellingIn, tellsOf, toldIn, unhanded, wentOf };
