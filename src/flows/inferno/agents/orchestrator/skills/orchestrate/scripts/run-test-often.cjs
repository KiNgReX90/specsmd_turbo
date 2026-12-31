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

const { createHash } = require('node:crypto');

const { counts, recalls } = require('./run-test-limit.cjs');
const { UNSURE, bareOf } = require('./run-test-steps.cjs');
const { groupBy, held } = require('./run-test-states.cjs');
const { NAME, WORD, codeOf, namesIn, pairsOf, wordsIn } = require('./run-test-tokens.cjs');

/** What may run a call more than once, or no time at all. */
const LOOP = /(?:^| )(?:=>|function|for|while|do)(?: |$)/;
/** What gives one or more names something, what a file takes of another, and one that the item changed. */
const GIVES = /^(?:const|let|var) (.+?) = (.+)$/;
const TAKES = /^(?:(?:[\w$]+ as )?[\w$]+ )?from \S+(?: changed)?$/;
const TAKEN = /^(?:[\w$]+ as )?([\w$]+) from \S+?( changed)?$/;
/** What makes a name a function or a class. */
const MAKES = /^(?:(?:export|default|async) )*(?:(?:function(?: \*)?|class) ([\w$]+) |(?:const|let|var) ([\w$]+) = (?:async )?(?:function |[\w$]+ =>|\((?=.*?\) =>)))/;
/** What the language itself makes of what it is given: nothing of nothing. */
const LANGUAGE = /(?<![.\w$] ?)(?:Array|Object|String|Number|Boolean|Math|JSON|Map|Set|new|Promise)(?![\w$])/;

const [calling, heads, objects] = [new Map(), new Map(), new Map()];
/** The text of a value with `@` for what each call in it is given, or null where it calls the language. */
const callsOf = (value) => held(calling, value, () => {
  let said = value.replace(/'[^']*'|`[^`]*`/g, (text) => text.replace(/[\s()]/g, '_'));
  for (let last = ''; last !== said;) [last, said] = [said, said.replace(/([\w$)\]@]) \([^()]*\)/g, '$1@')];
  return LANGUAGE.test(value) ? null : said;
});

/** What stands between the bracket that opens `tokens` and its end, up to each comma, and what follows it, `rest`. */
function partsIn(tokens) {
  const [pairs, parts] = [pairsOf(tokens), []];
  const end = pairs.get(0) ?? tokens.length;
  for (let [from, at] = [1, 1]; at <= end; at += 1) {
    if (tokens[at] === ',' || at === end) {
      if (at > from) parts.push(tokens.slice(from, at));
      from = at + 1;
    } else if (pairs.get(at) > at) at = pairs.get(at);
  }
  return { parts, rest: tokens.slice(end + 1).join(' ') };
}
/** The name that a part of an object goes by, `session` of `'session': stub` and of `get session() {`, or `.` where that may be any, as in `...stub` and `[key]: stub`. */
function fieldOf(part) {
  const at = part.findIndex((token, index) => !(/^(?:async|get|set|\*)$/.test(token) && /^(?:['[*]|[\w$]+$)/.test(part[index + 1] ?? '')));
  const name = part[at] !== '[' ? part[at] : part[at + 2] === ']' && part[at + 1][0] === "'" ? part[at + 1] : '.';
  return name.replace(/^'(.*)'$/, '$1');
}
/** Whether the list or object that begins the tokens `now` holds all that `then` does, in that order, and beside it only what goes by names of its own. */
function grows(now, then) {
  if (now.join(' ') === then.join(' ')) return true;
  if (now[0] !== then[0] || !/^[{(]$/.test(now[0])) return false;
  const [to, was] = [now, then].map(partsIn);
  const names = new Set(was.parts.map(fieldOf));
  let at = 0;
  const more = to.parts.filter((part) => at === was.parts.length || !grows(part, was.parts[at]) || (at += 1) === 0);
  return at === was.parts.length && to.rest === was.rest && more.map(fieldOf).every((name) => name !== '.' && !names.has(name));
}
/** The tokens of what a function is given, or of all the head of one that shows none in brackets, and of a class. */
const givenTo = (text) => held(heads, text, () => {
  const [made] = MAKES.exec(text);
  const tokens = text.slice(made.length).split(' ');
  return { made, given: tokens[0] === '(' ? tokens.slice(0, (pairsOf(tokens).get(0) ?? 0) + 1) : tokens.slice(0, tokens.indexOf('{') + 1) };
});
/** Whether the function or class of the text `now` has the head it had in `then`, and is given no less. */
function headsAlike(now, then) {
  const [to, was] = [now, then].map(givenTo);
  return to.made === was.made && grows(to.given, was.given);
}

/** The tokens of the object that a text says or gives something, or null where it does neither. */
const objectIn = (text) => held(objects, text, () => { const said = (GIVES.exec(text)?.[2] ?? text); return said[0] === '{' ? said.split(' ') : null; });
/** Whether the text `now` holds the object that `then` did, or one with more in it. */
const holdsAll = (now, then) => objectIn(then) !== null && objectIn(now) !== null && grows(objectIn(now), objectIn(then));

/**
 * Whether the text `now` gives the names that `then` did, or more beside them, what another call of the same functions hands back, or an
 * object that holds more. Where `near` is set a function that was named there may be called now.
 */
function givesAlike(now, then, near = false) {
  const [to, was] = [now, then].map((text) => (text.includes(' ; ') ? null : GIVES.exec(text)));
  if (!to || !was || (to[1] !== was[1] && !(was[1][0] === '{' && grows(...[to, was].map(([, names]) => names.split(' ')))))) return false;
  const [is, had] = [to, was].map(([, , value]) => (near ? callsOf(value)?.replace(/@/g, '') : callsOf(value)) ?? null);
  return (is !== null && is === had) || holdsAll(now, then);
}

/** The tokens of a head without what is spread into the object that its function stands in, `{ ...desk.session, open: () => {`: that has it whatever those say. */
function headOf(tokens) {
  const [pairs, around, left] = [pairsOf(tokens), [], []];
  for (let at = 0; at < tokens.length; at += 1) {
    const last = around[around.length - 1];
    if (tokens[last] === '{' && !pairs.has(last) && tokens.slice(at, at + 3).join('') === '...') {
      while (at < tokens.length && tokens[at] !== ',') at = (pairs.get(at) > at ? pairs.get(at) : at) + 1;
      continue;
    }
    if (/^[([{]$/.test(tokens[at])) around.push(at);
    else if (/^[)\]}]$/.test(tokens[at])) around.pop();
    left.push(tokens[at]);
  }
  return left;
}

const readings = new Map();
/** What a text says that a step waits for: the names in it, none that a text in it says, those it `gives` something, also a function or class that it `makes`, and what it `takes` of another file, in one that `changed`. */
const readingOf = (text) => held(readings, text, () => {
  const code = text.replace(/(?<![\w$])'[^']*'(?![\w$])/g, '');
  // What stands in a function is behind its head, `function later() {`.
  const [[, given], [, one, makes = one], [, takes, changed]] = [GIVES, MAKES, TAKEN].map((said) => (said === MAKES && text.endsWith('{') ? null : said.exec(text)) || []);
  const gives = given === undefined ? [makes || takes].filter(Boolean) : wordsIn(given);
  return { names: namesIn(gives.length > 0 ? code : headOf(code.split(' ')).join(' ')), gives, makes, takes: TAKES.test(text), taken: changed && takes };
});

const [sets, joins, asks, givers, askers, tables, conditions, listers, spots, sayers, namers, kinds, leads, turns, hushed] = Array.from({ length: 15 }, () => new WeakMap());
/** The texts of a list, to look one up in: a long test asks it of each of its steps. */
const setOf = (texts) => held(sets, texts, () => new Set(texts));
/** Whether each of the list `some` is in the list `all`. */
const within = (some, all) => some.every((each) => setOf(all).has(each));
/** Those of the texts that give something, by each name they give it. */
const givenAmong = (texts) => held(givers, texts, () => {
  const by = new Map();
  for (const text of texts) for (const name of readingOf(text).gives) held(by, name, () => []).push(text);
  return by;
});
/** Those of the texts that name something, by each name in them. */
const namersAmong = (texts) => held(namers, texts, () => {
  const by = new Map();
  for (const text of texts) for (const name of readingOf(text).names) held(by, name, () => []).push(text);
  return by;
});
const textOf = (texts) => held(joins, texts, () => texts.join('\n'));
/** The names `own`, those that a condition or a loop among the texts `now` asks for, and those that what gives them something asks for in turn. */
const askedOf = (now, own = []) => held(held(asks, now, () => new Map()), own.join(' '), () => askedAmong(now, own));
function askedAmong(now, own) {
  // What neither gives a name something nor takes one is a condition. A function of the file gives its own: what stands in it is asked for where that is.
  const asked = new Set([...own, ...now.filter((text) => !readingOf(text).takes && readingOf(text).gives.length === 0).flatMap((text) => readingOf(text).names)]);
  const gives = now.filter((text) => !readingOf(text).takes && readingOf(text).gives.length > 0);
  for (let size = -1; size !== asked.size;) {
    size = asked.size;
    for (const text of gives) if (readingOf(text).gives.some((name) => asked.has(name))) readingOf(text).names.forEach((name) => asked.add(name));
  }
  return asked;
}

/** The names in a condition of a step that a call stands behind and, where `lists` is set, those before a function in it, which a list may run. */
const askedIn = (step, lists = false) => held(lists ? listers : conditions, step, () => {
  const { said, calls } = step;
  const last = calls.reduce((most, { at = -1 }) => Math.max(most, at), -1);
  return said.flatMap((token, at) => {
    if (at >= last || !UNSURE.has(token) || (!lists && /^(?:=>|function)$/.test(token))) return [];
    return namesIn(codeOf(/^(?:if|for|while)$/.test(token) ? said.slice(at, pairsOf(said).get(said.indexOf('(', at))) : headOf(said.slice(0, at))));
  });
});
/** The names that whether a step does what it calls asks for. */
const askedBy = (step) => held(askers, step, () => askedOf(step.waits, askedIn(step, true)));

/**
 * Whether the texts `now` that a step or a test waits for say no more than `then` did. `still` tells of what a file takes of another,
 * or makes itself, whether that is the `same`, does what it did in other `words`, or null, and `own` are the names the step itself asks
 * for. `near` is set where the step stands in the place it stood in: a condition may then ask for what a function hands back beside more.
 */
function noMore(now, then, still = () => null, own = [], near = false) {
  const stood = setOf(then);
  const isAsked = (names) => names.some((name) => askedOf(now, own).has(name));
  const namesMore = ({ gives, takes }, some) => !takes && gives.length > 0 && !gives.some((name) => some.includes(name));
  const isMore = (text) => {
    const { gives, makes, taken } = readingOf(text);
    const was = gives.flatMap((name) => givenAmong(then).get(name) || []);
    // What a function or a call names more is told by that.
    if (gives.length > 0 && was.length === 0 && !text.endsWith('{') && !isAsked(gives) && gives.some((name) => (namersAmong(now).get(name) || []).some((each) => !stood.has(each) && namesMore(readingOf(each), gives)))) return false;
    if (taken) {
      if (!stood.has(text.slice(0, -' changed'.length))) return true;
      const how = still(taken, { near, asked: isAsked(gives) });
      return how !== 'same' && !(near && how === 'words') && !(how === 'words' && !askedOf(now, own).has(taken) && now.every((each) => readingOf(each).takes || !readingOf(each).names.includes(taken) || each.includes(`${taken} (`)));
    }
    if (makes && (near || !isAsked(gives))) return !was.some((each) => readingOf(each).makes && headsAlike(text, each) && still(makes, { was: each, now: text, near, asked: isAsked(gives) }) !== null);
    // A condition was waited for before.
    if (isAsked(gives)) return true;
    return !was.some((each) => !setOf(now).has(each) && givesAlike(text, each, near));
  };
  // What a test further down waits for beside this one stands last.
  return !now.some((_, at) => !stood.has(now[now.length - 1 - at]) && isMore(now[now.length - 1 - at]));
}

/** Whether `tokens` are a list or an object that is written out, with a row that shows. */
const isTable = (tokens) => /^[[{]$/.test(tokens[0]) && partsIn(tokens).rest === '' && partsIn(tokens).parts.some(([first]) => first !== '.');
/** What a loop runs over, `for (const row of ROWS) {`, or a test or group for each row, or null. It holds the test, or tests alone stand in it. */
const overOf = (text) => /^for \( (?:const|let|var) .+? of (.+) \) \{(?:(?: ;)* \})?$|^((?:(?! (?:=>|\?|&&|\|\||\?\?) ).)+?) \. forEach \( .*=> \{(?:(?: ;)* \} \))?$|^(?:test|it|describe) \. each \( (.+) \) \($/.exec(text)?.slice(1).find(Boolean) ?? null;
/** What of `gates` stands beside each loop over a table that is written out there: the conditions, and what gives something that those ask for. Null where that is all of them. */
const besideTables = (gates) => held(tables, gates, () => {
  const left = gates.filter((text) => {
    const over = (overOf(text) ?? '').replace(/^Object \. (?:entries|values|keys) \( (.+) \)$/, '$1').split(' ');
    return !isTable(over) && !(over.length === 1 && (givenAmong(gates).get(over[0]) || []).some((given) => isTable((GIVES.exec(given)?.[2] ?? '').split(' '))));
  });
  const [asked, gives] = [askedOf(left), (text) => readingOf(text).gives];
  const rest = left.filter((text) => (gives(text).length === 0 ? !readingOf(text).takes : gives(text).some((name) => asked.has(name))));
  return rest.length === gates.length ? null : rest;
});

/** Whether the step `now` says what `was` did, or the same object with more in it. */
const saysAll = (was, now) => was.key === now.key || (holdsAll(now.key, was.key) && holdsAll(now.full, was.full));
/** Whether it does all that `was` did, and as surely, in an object that holds more or behind a call for another value. */
const grown = (was, now) => saysAll(was, now) && noMore(now.waits, was.waits);

/** The text of a step without the name it gives something, or the head of the function it makes, `(rows = [])`. */
function bodyOf({ key }) {
  if (!MAKES.test(key)) return key.replace(GIVES, '$2');
  const { made, given } = givenTo(key);
  return key.slice(made.length).split(' ').slice(given.length).join(' ');
}
/** Whether a step takes something away, or gives anew what one of the names `some` holds: `rows.length = 0`. */
const lessens = (step, some) => /(?:^| )(?:splice|pop|shift|clear|delete|reset)(?: |$)/.test(step.key) || [...bodyOf(step).matchAll(/([\w$]+)(?: \])? = /g)].some(([, name]) => name === 'length' || some.has(name));

/** Whether a step says nothing of a call that fails, `clicks(shop).catch(later)`. */
const hushes = (step) => held(hushed, step, () => step.said.some((token, at) => /^(?:catch|allSettled|any|race)$/.test(token) && step.said[at - 1] === '.'));
/** For each of the tokens `said` whether one before it makes it `unsure`, and whether one runs it more than once, or no time at all, `loops`: what stands in quotes does neither. */
const turnsIn = (said) => held(turns, said, () => {
  const found = { unsure: [], loops: [] };
  let [unsure, loops] = [false, false];
  for (const token of said) {
    found.unsure.push(unsure);
    found.loops.push(loops);
    unsure ||= UNSURE.has(token) || token === 'break';
    loops ||= token[0] !== '\'' && LOOP.test(token);
  }
  return found;
});
/** The `tokens` as one text, or as a digest of it where that is long: a file of data is one step, and it is kept for each name in it. */
const leadBy = (tokens) => held(leads, tokens, () => ((text) => (text.length > 200 ? createHash('sha256').update(text).digest('base64') : text))(tokens.join(' ')));

/** Those of the steps that say a word, also in quotes, by each. */
const sayersAmong = (steps) => held(sayers, steps, () => {
  const by = new Map();
  for (const step of steps) for (const word of new Set([...step.calls.map(({ name }) => name), ...step.said.map((token) => token.replace(/^'(.*)'$/, '$1'))])) held(by, word, () => []).push(step);
  return by;
});
/** Where the steps `steps` say `name`, as what they call or, where `call` is not set, as any other word: each with the `step`, and what stands before it there, `lead`. */
function placesOf(steps, name, call, load) {
  return (sayersAmong(steps).get(name) || []).flatMap((step) => held(held(spots, step, () => new Map()), `${call} ${name}`, () => {
    const calls = step.calls.filter((each) => each.name === name).map(({ at }) => at);
    const found = call ? calls : step.said.flatMap((token, at) => ((token === name || token === `'${name}'`) && !calls.includes(at) ? [at] : []));
    return found.map((at) => {
      if (at === undefined) return { step, loops: false, lead: null, unsure: true };
      recalls(load, at);
      const before = bareOf(step.said.slice(0, at));
      const { unsure, loops } = turnsIn(step.said);
      // A list by its name is another where that is given another.
      return { step, loops: loops[at], lead: leadBy(step.mean ? step.mean(before) : before), unsure: unsure[at] || step.said[at + 1] === '?.' };
    });
  }));
}

/** Whether what a step waits for stands around it, and may run it more than once, or no time at all. */
const loops = (text) => LOOP.test(text) && (!GIVES.test(text) || text.endsWith('{'));

/** All of a place that tells whether it may stand for another one, or another for it, as one text. */
const kindOf = (place) => held(kinds, place, () => JSON.stringify([place.lead, textOf(place.step.waits), place.unsure, place.loops, hushes(place.step), askedIn(place.step)]));
/** What a place says before the name with all that it waits for, as one text. */
const standOf = ({ lead, step }) => JSON.stringify([lead, textOf(step.waits)]);

/** Whether the steps `now` say `name` as often as `then` did, `call` as in `placesOf`, and `still` as in `noMore`. What that reads and holds against each other counts for `load`. */
function asOften(then, now, name, call, still = () => null, load = {}) {
  const [stood, stands] = [then, now].map((steps) => placesOf(steps, name, call, load));
  /** Whether what is said at `place` runs at least as surely, and as often, as it did at `was`. */
  const standsFor = (place, was) => {
    const [to, from] = [place.step.waits, was.step.waits];
    // A loop it stood in is around it still.
    if ((hushes(place.step) && !hushes(was.step)) || !noMore(to, from, still, askedIn(place.step)) || !from.every((text) => !loops(text) || setOf(to).has(text))) return false;
    return place.lead !== null && ((!place.unsure && was.lead !== null && !was.loops) || (place.lead === was.lead && place.unsure === was.unsure));
  };
  // A helper that says a name for each row of a table does so in a hundred thousand places of a few kinds: those are held against each other, and not each place.
  const [byKind, told] = [new Map(), new Map()];
  stands.forEach((place, at) => held(byKind, kindOf(place), () => ({ place, at: [], next: 0 })).at.push(at));
  const all = [...byKind.values()];
  const [byStand, byLead] = [groupBy(all, ({ place }) => standOf(place)), groupBy(all, ({ place }) => place.lead)];
  /** Takes the first place that is left of those of `some` kinds that stand for `was`. */
  const take = (was, some = []) => {
    let first = null;
    for (const one of some) {
      if (one.next === one.at.length || (first !== null && first.at[first.next] < one.at[one.next])) continue;
      if (held(held(told, one, () => new Map()), kindOf(was), () => {
        counts(load, 1);
        return standsFor(one.place, was);
      })) first = one;
    }
    if (first !== null) first.next += 1;
    return first !== null;
  };
  // First what stands where it stood, then what is most like it, and then any: there the first that finds none tells it.
  return stood
    .filter((was) => !take(was, byStand.get(standOf(was))))
    .filter((was) => !take(was, byLead.get(was.lead)))
    .every((was) => take(was, all));
}

/** The names a step says for sure, whether it does all of it or not: those before a condition or a function in it. */
function surelyIn({ said }) {
  const at = said.findIndex((token) => UNSURE.has(token) || (token[0] === '`' && /\$\{.*(?:[?|&]|=>)/.test(token)));
  return wordsIn(codeOf(at < 0 ? said : said.slice(0, at))).filter((name) => !WORD.test(name));
}

/** Whether a function surely does a step of it: one that waits for nothing, also where that is all it hands back, `(sum) => checks(sum)`. */
const isDone = ({ key, sure, waits }) => waits.length === 0 && (sure || !key.replace(/^(?:(?:const|let|var) [\w$]+ = )?(?:async )?(?:\( [^()]*\)|[\w$]+) => (?!\{)/, '').split(' ').some((token) => UNSURE.has(token)));

/** The names a step gives something, or says as anything but a call. */
const givenIn = ({ said, gives, calls }) => [...gives, ...said.filter((token, at) => !calls.some((each) => each.at === at))].filter((token) => NAME.test(token) && !WORD.test(token));
/** Whether the steps `now` give `name` something that `then` did not, or not by the same calls: what they call by it is another thing. */
function givesAnew(then, now, name) {
  const keys = new Set(then.map(({ key }) => key));
  const said = ({ gives, key }) => `${gives.join(' ')} = ${key}`;
  return now.some((step) => !keys.has(step.key) && givenIn(step).includes(name) && (givenIn({ ...step, gives: [] }).includes(name) || !then.some((was) => was.gives.includes(name) && givesAlike(said(step), said(was)))));
}

module.exports = { asOften, askedBy, askedIn, besideTables, fieldOf, givenIn, givesAnew, grown, isDone, lessens, noMore, partsIn, saysAll, surelyIn, within };
