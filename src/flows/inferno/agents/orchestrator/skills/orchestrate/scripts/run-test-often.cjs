'use strict';

/**
 * Whether what a test does, or a function it names, still calls something as often as it did (run-test-went.cjs). A step in other words
 * leaves the count as it was, and one that went under a skip takes one away. Each call that was made needs one of its own that is made
 * now, no less surely: behind the same heads and, where its statement has a condition, a loop or a function before it, behind the very
 * same words there. What is not counted for sure is fewer.
 *
 * What a step waits for is the same, too, where a call that gives a name something there is given another value, or its function says
 * something in other words: what that hands back is no less than it was. Where a condition or a loop asks for that name it may be.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { UNSURE, bareOf } = require('./run-test-steps.cjs');
const { held } = require('./run-test-states.cjs');
const { NAME, WORD, codeOf, namesIn, pairsOf, wordsIn } = require('./run-test-tokens.cjs');

/** What may run a call more than once, or no time at all. */
const LOOP = /(?:^| )(?:=>|function|for|while|do)(?: |$)/;
/** What gives one or more names something, what a file takes of another, and one that the item changed. */
const GIVES = /^(?:const|let|var) (.+?) = (.+)$/;
const TAKES = /^(?:(?:[\w$]+ as )?[\w$]+ )?from \S+(?: changed)?$/;
const TAKEN = /^(?:[\w$]+ as )?([\w$]+) from \S+ changed$/;
/** What the language itself makes of what it is given: nothing of nothing. */
const LANGUAGE = /(?<![.\w$] ?)(?:Array|Object|String|Number|Boolean|Math|JSON|Map|Set|new|Promise)(?![\w$])/;

/** The text of a value with `@` for what each call in it is given, or null where it calls the language. */
function callsOf(value) {
  let said = value.replace(/'[^']*'|`[^`]*`/g, (text) => text.replace(/[\s()]/g, '_'));
  for (let last = ''; last !== said;) [last, said] = [said, said.replace(/([\w$)\]@]) \([^()]*\)/g, '$1@')];
  return LANGUAGE.test(value) ? null : said;
}

/** Whether the text `now` gives the same names what another call of the same functions hands back. */
function givesAlike(now, then) {
  const [to, was] = [now, then].map((text) => (text.includes(' ; ') ? null : GIVES.exec(text)));
  return Boolean(to && was) && to[1] === was[1] && callsOf(to[2]) !== null && callsOf(to[2]) === callsOf(was[2]);
}

/** What a text says that a step waits for: the names in it, none that a text in it says, and those it `gives` something, `takes` of another file, or takes so of one that changed, `taken`. */
const readings = new Map();
const readingOf = (text) => held(readings, text, () => {
  const [, given] = GIVES.exec(text) || [];
  return { names: namesIn(text.replace(/(?<![\w$])'[^']*'(?![\w$])/g, '')), gives: given === undefined ? null : wordsIn(given), takes: TAKES.test(text), taken: TAKEN.exec(text)?.[1] };
});

const [sets, joins, asks, givers] = [new WeakMap(), new WeakMap(), new WeakMap(), new WeakMap()];
/** The texts of a list, to look one up in: a long test asks it of each of its steps. */
const setOf = (texts) => held(sets, texts, () => new Set(texts));
/** Those of the texts that give something, by what each gives it to. */
const givenAmong = (texts) => held(givers, texts, () => {
  const by = new Map();
  for (const text of texts) held(by, GIVES.exec(text)?.[1], () => []).push(text);
  return by;
});
const textOf = (texts) => held(joins, texts, () => texts.join('\n'));
/** The names `own`, those that a condition or a loop among the texts `now` asks for, and those that what gives them something asks for in turn. */
const askedOf = (now, own = []) => held(held(asks, now, () => new Map()), own.join(' '), () => askedAmong(now, own));
function askedAmong(now, own) {
  // What neither gives a name something nor takes one is a condition.
  const asked = new Set([...own, ...now.filter((text) => !readingOf(text).takes && !readingOf(text).gives).flatMap((text) => readingOf(text).names)]);
  const gives = now.filter((text) => readingOf(text).gives);
  for (let size = -1; size !== asked.size;) {
    size = asked.size;
    for (const text of gives) if (readingOf(text).gives.some((name) => asked.has(name))) readingOf(text).names.forEach((name) => asked.add(name));
  }
  return asked;
}

/** The names in a condition of a step that a call stands behind and, where `lists` is set, those before a function in it, which a list may run. */
const askedIn = ({ said, calls }, lists = false) => said.flatMap((token, at) => {
  if (!UNSURE.has(token) || (!lists && /^(?:=>|function)$/.test(token)) || !calls.some((each) => each.at > at)) return [];
  return namesIn(codeOf(/^(?:if|for|while)$/.test(token) ? said.slice(at, pairsOf(said).get(said.indexOf('(', at))) : said.slice(0, at)));
});
/** The names that whether a step does what it calls asks for. */
const askedBy = (step) => askedOf(step.waits, askedIn(step, true));

/**
 * Whether the texts `now` that a step or a test waits for say no more than `then` did. `still` tells of what a file takes of another
 * whether that is the `same`, does what it did in other `words`, or null, and `own` are the names the step itself asks for.
 */
function noMore(now, then, still = () => null, own = []) {
  const stood = setOf(then);
  const isMore = (text) => {
    const { taken, gives } = readingOf(text);
    if (taken) {
      if (!stood.has(text.slice(0, -' changed'.length))) return true;
      const how = still(taken);
      return how !== 'same' && !(how === 'words' && !askedOf(now, own).has(taken) && now.every((each) => !readingOf(each).gives || !readingOf(each).names.includes(taken) || each.includes(`${taken} (`)));
    }
    // A condition was waited for before.
    return gives?.some((name) => askedOf(now, own).has(name)) || !(givenAmong(then).get(GIVES.exec(text)?.[1]) || []).some((was) => !setOf(now).has(was) && givesAlike(text, was));
  };
  // What a test further down waits for beside this one stands last.
  return !now.some((_, at) => !stood.has(now[now.length - 1 - at]) && isMore(now[now.length - 1 - at]));
}

/** Whether a step says nothing of a call that fails, `clicks(shop).catch(later)`. */
const hushes = ({ said }) => said.some((token, at) => /^(?:catch|allSettled|any|race)$/.test(token) && said[at - 1] === '.');

/** Where the steps `steps` say `name`, as what they call or, where `call` is not set, as any other word: each with the `step`, and what stands before it there, `lead`. */
function placesOf(steps, name, call) {
  return steps.flatMap((step) => {
    const calls = step.calls.filter((each) => each.name === name).map(({ at }) => at);
    const found = call ? calls : step.said.flatMap((token, at) => ((token === name || token === `'${name}'`) && !calls.includes(at) ? [at] : []));
    return found.map((at) => {
      const before = at === undefined ? null : bareOf(step.said.slice(0, at));
      // A list by its name is another where that is given another.
      return { step, loops: before !== null && LOOP.test(before.join(' ')), lead: before && (step.mean ? step.mean(before) : before).join(' '), unsure: before === null || step.said[at + 1] === '?.' || before.some((token) => UNSURE.has(token) || token === 'break') };
    });
  });
}

/** Whether what a step waits for stands around it, and may run it more than once, or no time at all. */
const loops = (text) => LOOP.test(text) && (!GIVES.test(text) || text.endsWith('{'));

/** Whether the steps `now` say `name` as often as `then` did, `call` as in `placesOf`, and `still` as in `noMore`. */
function asOften(then, now, name, call, still = () => null) {
  /** Whether what is said at `place` runs at least as surely, and as often, as it did at `was`. */
  const standsFor = (place, was) => {
    const [to, from] = [place.step.waits, was.step.waits];
    // A loop it stood in is around it still.
    if ((hushes(place.step) && !hushes(was.step)) || !noMore(to, from, still, askedIn(place.step)) || !from.every((text) => !loops(text) || setOf(to).has(text))) return false;
    return place.lead !== null && ((!place.unsure && was.lead !== null && !was.loops) || (place.lead === was.lead && place.unsure === was.unsure));
  };
  const left = placesOf(now, name, call);
  let open = placesOf(then, name, call);
  // First what stands where it stood, then what is most like it.
  const same = (place, was) => place.lead === was.lead;
  for (const near of [(place, was) => same(place, was) && textOf(place.step.waits) === textOf(was.step.waits), same, () => true]) {
    open = open.filter((was) => {
      const at = left.findIndex((place) => near(place, was) && standsFor(place, was));
      if (at >= 0) left.splice(at, 1);
      return at < 0;
    });
  }
  return open.length === 0;
}

/** The names a step says for sure, whether it does all of it or not: those before a condition or a function in it. */
function surelyIn({ said }) {
  const at = said.findIndex((token) => UNSURE.has(token) || (token[0] === '`' && /\$\{.*(?:[?|&]|=>)/.test(token)));
  return wordsIn(codeOf(at < 0 ? said : said.slice(0, at))).filter((name) => !WORD.test(name));
}

/** The names a step gives something, or says as anything but a call. */
const givenIn = ({ said, gives, calls }) => [...gives, ...said.filter((token, at) => !calls.some((each) => each.at === at))].filter((token) => NAME.test(token) && !WORD.test(token));
/** Whether the steps `now` give `name` something that `then` did not, or not by the same calls: what they call by it is another thing. */
function givesAnew(then, now, name) {
  const keys = new Set(then.map(({ key }) => key));
  const said = ({ gives, key }) => `${gives.join(' ')} = ${key}`;
  return now.some((step) => !keys.has(step.key) && givenIn(step).includes(name) && (givenIn({ ...step, gives: [] }).includes(name) || !then.some((was) => givesAlike(said(step), said(was)))));
}

module.exports = { asOften, askedBy, askedIn, givenIn, givesAnew, noMore, surelyIn };
