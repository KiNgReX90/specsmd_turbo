'use strict';

/**
 * A worked example of the test a criterion over facts owes (run-facts.cjs), for a builder to write again in the host's own language and test
 * runner. It is no library: a host's test never loads it. Its own test runs it over a small shop (facts-table-example.test.cjs).
 *
 *   SETS      every input the code reads, as `<table>.<column>`, with every value it can have: the present ones, taken from the code or the
 *             schema and never written out again, `absent`, and `failed` for a read that errors
 *   OUTCOMES  what must come out, by combination, written as `<value> + <value>` in the order of SETS
 *   plant     puts one combination into the real store and gives that store back. A read fails there by a real cause, as a dropped table, a
 *             closed handle, a file that is gone or, for one column alone, a column a migration has not added yet, and never by a double of the store
 *   says      the code under test, over that store
 *
 *   assert.deepEqual(problemsOf({ sets: SETS, outcomes: OUTCOMES, plant, says }), []);
 *
 * So the test is red on a combination without an outcome, on an outcome without a combination, on a wrong one, and on a read of an input the
 * table does not hold, which it names. On a database the record is made in the one function every query goes through.
 */

/** Every combination of `sets`, each a value per input. */
const combinations = (sets) => Object.entries(sets).reduce((rows, [input, values]) => rows.flatMap((row) => values.map((value) => ({ ...row, [input]: value }))), [{}]);

/**
 * What a proxy for `target` stands on: `target`, or an open copy where one of its values can never change, as in a frozen object,
 * since a proxy on that one may hand out nothing else in its place. Every read asks `target` all the same.
 */
function groundOf(target) {
  const own = Object.getOwnPropertyDescriptors(target);
  const names = Reflect.ownKeys(own);
  if (names.every((name) => own[name].configurable || own[name].writable !== false)) return target;
  if (Array.isArray(target)) return [...target];
  for (const name of names) own[name].configurable = true;
  return Object.create(Object.getPrototypeOf(target), own);
}

/**
 * `target` as it is, with the name of all that is read or asked of it given to `note`, `*` for a walk over the whole of it, and what it holds
 * passed through `inner`. A method works on `target` itself, as one of a Map or over a private field has to: its name is noted, and not what it reads there.
 */
function watched(target, note, inner = (value) => value) {
  const asked = (method) => new Proxy(method, { apply: (to, self, given) => Reflect.apply(to, self === seen ? target : self, given) });
  const seen = new Proxy(groundOf(target), {
    get: (_, name) => {
      note(String(name));
      const value = target[name];
      return typeof value === 'function' ? asked(value) : inner(value, String(name));
    },
    set: (_, name, value) => Reflect.set(target, name, value),
    has: (_, name) => {
      note(String(name));
      return name in target;
    },
    ownKeys: () => {
      note('*');
      return Reflect.ownKeys(target);
    },
  });
  return seen;
}

/** `store` as it is, with every table and every column the code reads of it added to `reads`, also one that `plant` never made. */
const recorded = (store, reads) => watched(store, (table) => reads.add(table), (columns, table) =>
  (columns === null || typeof columns !== 'object' ? columns : watched(columns, (column) => reads.add(`${table}.${column}`))));

/** What is wrong with the code under test or with its table, one line each. */
function problemsOf({ sets, outcomes, plant, says }) {
  const [reads, names] = [new Set(), new Set()];
  const rows = combinations(sets).flatMap((row) => {
    const name = Object.values(row).join(' + ');
    names.add(name);
    const store = recorded(plant(row), reads);
    let said;
    try {
      said = says(store);
    } catch (error) {
      return [`${name} throws ${error.message}`];
    }
    if (!Object.hasOwn(outcomes, name)) return [`${name} has no expected outcome`];
    return said === outcomes[name] ? [] : [`${name} gives ${said} and not ${outcomes[name]}`];
  });
  const held = (input) => Object.keys(sets).some((one) => one === input || one.startsWith(`${input}.`));
  return [
    ...rows,
    ...Object.keys(outcomes).filter((name) => !names.has(name)).map((name) => `${name} is no combination of the sets`),
    ...[...reads].filter((input) => !held(input)).map((input) => `the code reads ${input}, which the table does not hold`),
  ];
}

module.exports = { problemsOf };
