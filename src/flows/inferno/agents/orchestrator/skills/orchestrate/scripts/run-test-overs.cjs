'use strict';

/**
 * Whether what a function does now steps over what it did (run-test-still.cjs): it sets anew or takes away what it had by a name. That
 * is `session.send = noop`, `Object.assign(session, stub)`, `delete session.send` and `session = stub`, the same in a loop over the
 * fields, a mock of a field, and an object with two fields by one name. A plain value is no such thing, nor is a mock of the clock, a
 * field it did not have, one that held nothing yet, or a name that is given what it had where nothing was lost by it. What stands in a
 * function that is made there is not read: nobody may call that.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { fieldOf, partsIn } = require('./run-test-often.cjs');
const { held } = require('./run-test-states.cjs');
const { UNSURE } = require('./run-test-steps.cjs');
const { NAME, WORD, pairsOf } = require('./run-test-tokens.cjs');

const BLOCK = /^(?:for|while|if|else|try|do)(?: |$)/;
/** The head of what a step stands in there: a block, or what a list runs for each of its own. */
const isAround = (text) => BLOCK.test(text) || / \. forEach \( .*=> \{$/.test(text);
/** The head of a function that a step stands in. */
const isWithin = (text) => /(?:=>|\)) \{$/.test(text) && !isAround(text);
/** What a loop runs over the fields of: `Object.keys(session)`, `key in session`. */
const OVER = /(?:Object \. (?:keys|entries|getOwnPropertyNames) \( | in )([\w$]+) \)/g;
/** What puts another in the place of a field: `vi.spyOn(session, 'send').mockReturnValue(1)`, `mock.method(session, 'send', noop)` and `sinon.stub(session, 'send')`. A spy that only looks does not. */
const MOCKS = /^(?:(?:(?:const|let|var) )?[\w$]+ = )?(?:[\w$]+ \. )*(?:spyOn \( ([\w$]+) , '([\w$]+)' \) \. mock(?:Impl|Return|Resol|Rej)|method \( ([\w$]+) , '([\w$]+)' ,|stub \( ([\w$]+) , '([\w$]+)' [,)])/;
/** What tells whether a test holds: another in its place is no check. */
const CHECKS = /^(?:assert|expect)$/;
/** Whether a name is one of the platform, `Date` and `console`, here or in a browser. */
const PLATFORM = (name) => name in globalThis || /^(?:window|document)$/.test(name);
const PLAIN = /^(?:true|false|\d[\w.]*|'.*'|`.*`)$/;
const [MAKES, NOTHING] = [/^(?:const|let|var)$/, /^(?:null|undefined)$/];
/** Any field. */
const ANY = '.';

/** What `tokens` name from `at` on, up to where that `ends`: the first `name`, and the last `field` of it, its tokens, or null where it has none, and whether that is `dotted`. */
function pathAt(tokens, at) {
  if (!NAME.test(tokens[at] ?? '') || WORD.test(tokens[at])) return null;
  let [ends, field, dotted] = [at + 1, null, false];
  while (tokens[ends] === '.' || tokens[ends] === '[') {
    dotted = tokens[ends] === '.';
    const to = dotted ? ends + 2 : pairsOf(tokens).get(ends);
    field = tokens.slice(ends + 1, to);
    ends = dotted ? to : to + 1;
  }
  return { name: tokens[at], field, dotted, ends };
}

/** The fields of an object that is written out, any where it is not or something is spread into it. */
const fieldsIn = (tokens) => (tokens[0] === '{' ? partsIn(tokens).parts.map(fieldOf) : [ANY]);

/** All that a step says, with what it is given to. */
const allOf = ({ gives, said }) => (gives.length > 0 ? [...gives, '=', ...said] : said);

const overs = new WeakMap();
/** What a step sets anew or takes away: each a `name` with its `field`, null where that is the name itself, which `lacks` a value there where the step waits for that. */
const oversIn = (step) => held(overs, step, () => oversOf(step));
function oversOf(step) {
  const { waits } = step;
  if (waits.some(isWithin)) return [];
  const all = allOf(step);
  const from = /^(?:for|while|if)$/.test(all[0]) ? (pairsOf(all).get(all.indexOf('(')) ?? 0) + 1 : 0;
  const tokens = all.slice(from);
  const around = [...waits.filter(isAround), all.slice(0, from).join(' ')].join('\n');
  const text = tokens.join(' ');
  // An object with two by one name holds the last.
  const object = tokens.slice(tokens[0] === 'return' ? 1 : tokens.findIndex((token) => /^[=({[]$/.test(token)) + 1);
  if (object[0] === '{') {
    const seen = new Set();
    const twice = fieldsIn(object).filter((field) => field !== ANY && (seen.has(field) || !seen.add(field)));
    if (twice.length > 0) return twice.map((name) => ({ name, field: null }));
  }
  const told = (name, fields) => fields.map((field) => ({ name, field }));
  const [on, mocked] = (MOCKS.exec(text) || []).slice(1).filter(Boolean);
  // The clock or the console is nothing a harness made.
  if (mocked) return PLATFORM(on) ? [] : [{ name: on, field: mocked, lacks: true }];
  /** The fields that stand in brackets there: one by its text, and by a name all that a loop runs over, or those it lists. */
  const named = (name, field) => {
    if (field.length === 1 && /^['\d]/.test(field[0])) return [field[0].replace(/'/g, '')];
    return [...around.matchAll(OVER)].some(([, over]) => over === name) ? [ANY] : [...around.matchAll(/'([\w$]+)'/g)].map(([, each]) => each);
  };
  const call = /^Object \. (assign|defineProperty|defineProperties) \(/.exec(text)?.[1];
  if (call) {
    const [on, ...others] = partsIn(tokens.slice(3)).parts;
    if (on === undefined || !NAME.test(on[0])) return [];
    return told(on[0], call === 'defineProperty' ? [others[0]?.[0]?.replace(/'/g, '') ?? ANY] : others.flatMap(fieldsIn));
  }
  const path = pathAt(tokens, tokens[0] === 'delete' ? 1 : 0);
  if (path === null) return [];
  const { name, field, dotted, ends } = path;
  if (tokens[0] !== 'delete') {
    const value = tokens.slice(ends + 1);
    if (tokens[ends] !== '=' || (value.length === 1 && PLAIN.test(value[0]))) return [];
    // `script = [...script, one]` holds what it did, and `session = { ...session, send: noop }` all but what stands behind that.
    if (field === null && value.includes(name)) {
      if (value[0] !== '{') return [];
      const { parts } = partsIn(value);
      const at = parts.findLastIndex((part) => part.join(' ') === `. . . ${name}`);
      // What stands before that, `{ deep: true, ...options }`, holds only where it has none.
      const before = told(name, parts.slice(0, Math.max(0, at)).map(fieldOf)).filter((each) => each.field !== ANY);
      return [...before.map((each) => ({ ...each, lacks: true })), ...told(name, parts.slice(at + 1).map(fieldOf))];
    }
    const without = `if ( ! ${name} )`;
    if (field === null && (all.slice(0, from).join(' ') === without || waits.includes(`${without} {`))) return [{ name, field, lacks: true }];
  }
  return told(name, field === null ? [null] : dotted ? field : named(name, field));
}

const tallies = new WeakMap();
/** How often the steps of a list set each anew or take it away, and how often of those where there is none. */
const tallyOf = (steps) => held(tallies, steps, () => {
  const by = new Map();
  for (const { name, field, lacks = false } of steps.flatMap(oversIn)) {
    const all = held(by, `${name} ${field}`, () => ({ name, field, times: 0, lacking: 0 }));
    all.times += 1;
    all.lacking += Number(lacks);
  }
  return by;
});
const timesOf = (steps, id) => tallyOf(steps).get(id)?.times ?? 0;
/** Whether a step gives `name` itself something else. */
const sets = (step, name) => oversIn(step).some((over) => over.name === name && over.field === null);

const ASKS = /^(?:\?\??|\?\.|&&|\|\||[!=]==?)$/;
/** How often the steps ask whether there is anything by `name`: `if (!script)` and `script ? one : two`, but not `script?: Step[]`. */
const asksFor = (steps, name) => steps.flatMap(({ said }) => said.filter((token, at) => {
  const [head, before, behind, next] = [-2, -1, 1, 2].map((to) => said[at + to] ?? '');
  return token === name && (before === '!' || ASKS.test(before) || (ASKS.test(behind) && next !== ':') || (/^(?:if|while)$/.test(head) && behind === ')'));
})).length;
const RUNS = /^(?:forEach|map|flatMap|filter|some|every|find|reduce)$/;
/** Whether one of the steps runs through what `name` holds, or asks for it in a loop or a condition. */
const runsOver = (steps, name) => asksFor(steps, name) > 0 || steps.some(({ said }) => said.some((token, at) => token === name && (RUNS.test(said[at + 2] ?? '') || (/^(?:for|while|if)$/.test(said[0]) && at < pairsOf(said).get(said.indexOf('('))))));

/** Whether a step says `name` by itself, and no field by it. */
const says = ({ gives, said }, name) => gives.includes(name) || said.some((token, at) => token === name && said[at - 1] !== '.');
/** Whether a step only reads fields of `name`, or gives one something, but `field`. */
function reads(step, name, field) {
  const all = allOf(step);
  const from = all[0] === name && all[1] === '.' && all[2] !== field && all[3] === '=' ? 4 : 0;
  return all.slice(from).every((token, at, rest) => token !== name || (rest[at + 1] === '.' && !/=$/.test(rest[at + 3] ?? '')));
}
/** The tokens a step gives `name`, `starts(1)` of `const server: Server = starts(1)`, or null, also where that is nothing yet, `let server = null`. */
function valueOf(step, name) {
  const all = allOf(step);
  const made = MAKES.test(all[0]);
  const value = all[Number(made)] === name && (made ? all.includes('=') : all[1] === '=') ? all.slice(all.indexOf('=') + 1) : null;
  return made && NOTHING.test(value?.join(' ')) ? null : value;
}

/** Whether all that the steps `now` give `name` the steps `then` gave it: `let server; server = starts(1)` for `const server = starts(1)`. */
function givesSame(then, now, name) {
  const left = then.map((step) => valueOf(step, name)?.join(' '));
  return now.every((step) => {
    const value = valueOf(step, name)?.join(' ');
    const at = value === undefined ? -1 : left.indexOf(value);
    if (at >= 0) left.splice(at, 1);
    return at >= 0 || (value === undefined && !sets(step, name));
  });
}
/** Whether the steps `now` give `name` more than `then` only where there is none, `if (!script) script = []`, before all else, and nothing else asks for that. */
function givesNone(then, now, name) {
  const [was, is] = [then, now].map((steps) => tallyOf(steps).get(`${name} null`) ?? { times: 0, lacking: 0 });
  return is.times - is.lacking <= was.times - was.lacking && asksFor(now, name) <= is.lacking && oversIn(now.find((step) => says(step, name))).some(({ lacks }) => lacks);
}
/**
 * Whether the steps `now` give `name` more than `then` only what the steps `start` of its file do, `log = []`, before all else. What an
 * opening before left there is gone, so they run through none of it.
 */
function startsAnew(then, now, name, start) {
  const first = now.find((step) => says(step, name));
  const value = first && sets(first, name) && !first.waits.some(isAround) ? valueOf(first, name)?.join(' ') : undefined;
  const [given = []] = start.map(allOf);
  return value !== undefined && given.slice(given.indexOf('=') + 1).join(' ') === value
    && timesOf(now, `${name} null`) === timesOf(then, `${name} null`) + 1 && !runsOver(now, name);
}
/** Whether a step makes `name` an object that holds nothing by `field`, `timer: null`. */
const lacksIn = (step, name, field) => partsIn(valueOf(step, name) ?? []).parts.some((part) => fieldOf(part) === field && NOTHING.test(part.slice(2).join(' ')));
/** Whether the steps `now` give a `field` of `name` something that held nothing until there, as in the steps `then`. */
function fillsEmpty(then, now, name, field) {
  const to = now.findLastIndex((step) => oversIn(step).some((over) => over.name === name && over.field === field));
  // Only the row that names it, `session.timer = starts()`: `Object.assign(session, more)` says less of what it holds.
  return allOf(now[to]).slice(0, 3).join(' ') === `${name} . ${field}` && then.some((step) => lacksIn(step, name, field)) && now.slice(0, to).every((step) => lacksIn(step, name, field) || reads(step, name, field));
}

/**
 * Whether the steps `now` only hand a `field` of `name` on, `counts(options.deep)`, but for those that give it something. One that asks
 * for it, or that gives it to another name, may go another way.
 */
const onlyHands = (now, name, field) => now.every((step) => {
  const all = allOf(step);
  if (sets(step, name) || oversIn(step).some((over) => over.name === name && over.field === field)) return true;
  if (step.waits.some((wait) => wait.split(' ').includes(field))) return false;
  return !all.includes(field) || (!all.some((token) => UNSURE.has(token) || token === '=') && all.every((token, at) => token !== field || (all[at - 1] === '.' && all[at - 2] === name)));
});
/** Whether the steps `now` give a `field` of `name` more than `then` only where it has none, `options = { deep: true, ...options }`, or mock again what was mocked, and only hand it on. */
function givesLacking(then, now, name, field) {
  const [was, is] = [then, now].map((steps) => tallyOf(steps).get(`${name} ${field}`) ?? { times: 0, lacking: 0 });
  const mocks = now.some((step) => step.said.includes(`'${field}'`) && MOCKS.test(allOf(step).join(' ')));
  return is.times - is.lacking <= was.times - was.lacking && (was.lacking > 0 || !mocks) && onlyHands(now, name, field);
}

/** Whether the steps `now` do no harm where they give `name`, or its `field`, something once more than `then`, as the functions above say. */
const isSound = (then, now, { name, field }, startOf) => (field === null ? givesSame(then, now, name) || givesNone(then, now, name) || startsAnew(then, now, name, startOf(name)) : fillsEmpty(then, now, name, field) || givesLacking(then, now, name, field));
/**
 * Whether the steps `now` of a function step over what one of `had`, the words of the steps `then`, names, more often than those did,
 * or over what checks. `startOf` tells the steps that give a name something where only its file and this function say it.
 */
const stepsOver = (then, now, had, startOf) => [...tallyOf(now)].some(([id, over]) => over.times > timesOf(then, id)
  && (CHECKS.test(over.name) || (had.has(over.name) && (over.field === null || over.field === ANY || had.has(over.field)) && !isSound(then, now, over, startOf))));
/** Whether what a file runs by itself, the steps `now`, gives `name` something else more often than the steps `then` did. */
const givenOver = (then, now, name) => timesOf(now, `${name} null`) > timesOf(then, `${name} null`);

module.exports = { givenOver, says, stepsOver };
